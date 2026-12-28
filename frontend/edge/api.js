import {listProviderModels} from './modelCatalog.js';
import {analyzeScan,SCAN_SYSTEM_PROMPT} from './scanAi.js';
import {runAI} from './ai.js';
import {auditSite,normalizeTarget} from './audit.js';
import {releaseGate} from './releaseGate.js';
import {QA_SCHEMA} from './qa.js';
import {qaRoutes,deleteProjectQA} from './qaRoutes.js';
const schema=[
 ...QA_SCHEMA,
 'CREATE TABLE IF NOT EXISTS api_tokens(id TEXT PRIMARY KEY,owner TEXT NOT NULL,digest TEXT UNIQUE NOT NULL,label TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS api_tokens_owner ON api_tokens(owner)',
 'CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,password TEXT NOT NULL,created_at TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL,csrf TEXT NOT NULL,expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS google_identities(sub TEXT PRIMARY KEY,user_id TEXT UNIQUE NOT NULL REFERENCES users(id),verified_email TEXT NOT NULL,last_login TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS google_sessions(token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE)',
 'CREATE TABLE IF NOT EXISTS oauth_states(state TEXT PRIMARY KEY,verifier TEXT NOT NULL,expires INTEGER NOT NULL,link_user TEXT)',
 'CREATE INDEX IF NOT EXISTS oauth_state_expiry ON oauth_states(expires)',
 'CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires)',
 'CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,data TEXT NOT NULL)',
 'CREATE INDEX IF NOT EXISTS projects_owner ON projects(user_id)',
 'CREATE TABLE IF NOT EXISTS scans(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,project_id TEXT NOT NULL,created_at TEXT NOT NULL,data TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS captures (scan TEXT PRIMARY KEY REFERENCES scans(id) ON DELETE CASCADE, owner TEXT NOT NULL, expires INTEGER NOT NULL, jpeg BLOB NOT NULL)',
 'CREATE TABLE IF NOT EXISTS visual_reports (scan TEXT PRIMARY KEY REFERENCES captures(scan) ON DELETE CASCADE, split INTEGER NOT NULL, report TEXT NOT NULL)',
 'CREATE INDEX IF NOT EXISTS scans_owner ON scans(user_id,created_at)',
 'CREATE INDEX IF NOT EXISTS scans_project ON scans(project_id,user_id)',
 'CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS limits_expiry ON limits(expires)'
];
let initialized;
const now=()=>new Date().toISOString();
const uuid=()=>crypto.randomUUID();
const rand=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async x=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x)));
async function passwordHash(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256));
}
function constantEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store',...headers}});
const error=(message,status=400)=>json({error:message},status);
const cookie=(req,key)=>req.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(key+'='))?.slice(key.length+1)||'';
const publicUser=u=>({id:u.id,email:u.email,name:u.name,role:u.superadmin?'superadmin':'user',auth_provider:u.google_session?'google':'password',created_at:u.created_at});
const scanSummary=s=>{const {devices,config,score_breakdown,summary,performance_summary,limitations,journey_plan,journey_results,pages,screenshots,issues,events,...rest}=s;return rest;};
const parse=row=>row?JSON.parse(row.data):null;
const defaults=[{name:'Desktop',width:1440,height:900,is_mobile:false},{name:'Mobile',width:390,height:844,is_mobile:true}];
const capabilities={http_audit:true,browser_rendering:false,authenticated_scans:false,ai_providers:false};
function fail(message,status=400){throw Object.assign(new Error(message),{status});}
async function body(req){
 if(!req.headers.get('content-type')?.includes('application/json'))fail('JSON request required.',415);
 const reader=req.body?.getReader();if(!reader)fail('Request body required.');
 const dec=new TextDecoder();let length=0,str='';
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>32768)fail('Request too large.',413);str+=dec.decode(value,{stream:true});}str+=dec.decode();}
 finally{await reader.cancel().catch(()=>{});}
 let data;try{data=JSON.parse(str);}catch{fail('Invalid JSON.');}if(!data||typeof data!=='object'||Array.isArray(data))fail('JSON object required.');return data;
}
const text=(value,max=500)=>typeof value==='string'?value.trim().slice(0,max):'';
function target(input){try{return normalizeTarget(input);}catch(e){fail(e instanceof TypeError?'Enter a valid HTTPS website URL.':e.message);}}
function projectData(b,base,id=uuid()){return {id,name:text(b.name,100)||base.hostname,base_url:base.origin,description:text(b.description,1000),default_devices:defaults,custom_viewports:[],excluded_paths:[],ignored_regions:[],auth_profile:null,latest_scan:null,created_at:now(),updated_at:now()};}
async function initialize(db){if(!initialized)initialized=db.batch(schema.map(s=>db.prepare(s))).catch(e=>{initialized=null;throw e;});await initialized;}
export async function handle(request,env,context){
 if(!env.GHOSTQA_DB)return error('GhostQA database binding is not configured.',503);
 const db=env.GHOSTQA_DB;
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=(sql,...args)=>q(sql,...args).first();
 const rows=async(sql,...args)=>(await q(sql,...args).all()).results||[];
 const run=(sql,...args)=>q(sql,...args).run();
 const u=new URL(request.url);const path=u.pathname.replace(/^\/api\/v1/,'');const method=request.method;
 try{
  if(!u.pathname.startsWith('/api/v1/'))return error('Endpoint not found',404);
  await initialize(db);
  const googleReady=!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET&&env.GOOGLE_OAUTH_ORIGIN);
  // Google-only can deliberately fail closed, even if credentials are misconfigured.
  const googleOnly=env.GHOSTQA_GOOGLE_ONLY==='true';
  const adminEmails=new Set(String(env.GHOSTQA_SUPERADMIN_EMAILS||'').split(',').map(email=>email.trim().toLowerCase()).filter(Boolean));
  const capabilities={google_oauth:googleReady&&u.origin===env.GOOGLE_OAUTH_ORIGIN,google_only:googleOnly,http_audit:true,browser_rendering:!!env.RENDERER,authenticated_scans:false,ai_providers:false,qa_lab:true,qa_journeys:!!env.RENDERER};
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  const authorization=request.headers.get('Authorization')||'';
  const bearer=authorization.startsWith('Bearer ')?authorization.slice(7):'';
  const token=bearer||cookie(request,'ghostqa_session');
  const tokenHash=/^[0-9a-f]{64}$/.test(token)?await hash(token):'';
  const apiDigest=/^gqa_[a-f0-9]{64}$/.test(bearer)?await hash(bearer):'';
  let apiToken=apiDigest?await first('SELECT t.id token_id,u.* FROM api_tokens t JOIN users u ON u.id=t.owner WHERE t.digest=? AND t.expires>?',apiDigest,Date.now()):null;
  if(googleOnly&&apiToken&&!await first('SELECT sub FROM google_identities WHERE user_id=?',apiToken.id))apiToken=null;
  let session=tokenHash?await first('SELECT s.csrf,u.*,g.token AS google_session,i.verified_email FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN google_sessions g ON g.token=s.token LEFT JOIN google_identities i ON i.user_id=u.id WHERE s.token=? AND s.expires>?',tokenHash,Date.now()):null;
  if(googleOnly&&!session?.google_session)session=null;
  if(session)session.superadmin=!!session.google_session&&adminEmails.has(session.verified_email);
  const mutation=!['GET','HEAD','OPTIONS'].includes(method);
  if(mutation&&!bearer&&(request.headers.has('Origin')||token)&&request.headers.get('Origin')!==u.origin)return error('Same-origin request required.',403);
  if(mutation&&session&&!bearer&&!constantEqual(request.headers.get('X-CSRF-Token')||'',session.csrf))return error('CSRF verification failed.',403);
  async function limit(key,max,window){
    const time=Date.now(),bucket=Math.floor(time/window),id=key+':'+bucket;
    const hit=await first('INSERT INTO limits(id,count,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count',id,(bucket+1)*window);
    if(hit.count>max)fail('Rate limit reached. Try again later.',429);
    // Expired data is removed in bounded batches.
    await run('DELETE FROM limits WHERE id IN (SELECT id FROM limits WHERE expires<? LIMIT 50)',time);
  }
  async function signIn(user,google=false){
    const key=rand(),csrf=rand(),expiry=Date.now()+7*86400000;
    const digest=await hash(key);
    if(google)await db.batch([q('INSERT INTO sessions(token,user_id,csrf,expires) VALUES(?,?,?,?)',digest,user.id,csrf,expiry),q('INSERT INTO google_sessions(token) VALUES(?)',digest)]);
    else await run('INSERT INTO sessions(token,user_id,csrf,expires) VALUES(?,?,?,?)',digest,user.id,csrf,expiry);
    await run('DELETE FROM sessions WHERE token IN (SELECT token FROM sessions WHERE expires<? LIMIT 50)',Date.now());
    const response=google?new Response(null,{status:303,headers:{Location:'/app','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}}):json({authenticated:true,user:publicUser(user),access_token:key});
    response.headers.append('Set-Cookie','ghostqa_session='+key+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800');
    response.headers.append('Set-Cookie','ghostqa_csrf_token='+csrf+'; Path=/; Secure; SameSite=Strict; Max-Age=604800');
    return response;
  }
  if(path==='/health'&&method==='GET')return json({status:'ok',runtime:'cloudflare-workers',capabilities});
  if(path==='/auth/session'&&method==='GET')return json({authenticated:!!session,user:session?publicUser(session):null,capabilities});
  const oauthCookie='ghostqa_oauth_state';
  const oauthRedirect=env.GOOGLE_OAUTH_ORIGIN+'/api/v1/auth/google/callback';
  const oauthFailure=reason=>new Response(null,{status:303,headers:{Location:'/login?oauth='+reason,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':oauthCookie+'=; Path=/api/v1/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=0'}});
  if(path==='/auth/google/start'&&method==='GET'){
    if(!capabilities.google_oauth)return error('Google sign-in is not configured for this origin.',503);
    await limit('oauth-start:'+await hash(ip),30,600000);
    const link=u.searchParams.get('link')==='1';
    if(link&&(!session||bearer||session.google_session||googleOnly))return error('Sign in to your existing password account first.',403);
    const state=rand(),verifier=rand()+rand().slice(0,32);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
    const challenge=btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
    await run('DELETE FROM oauth_states WHERE state IN (SELECT state FROM oauth_states WHERE expires<? LIMIT 100)',Date.now());
    await run('INSERT INTO oauth_states VALUES(?,?,?,?)',await hash(state),verifier,Date.now()+600000,link?session.id:null);
    const params=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:oauthRedirect,response_type:'code',scope:'openid email profile',state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'});
    return new Response(null,{status:302,headers:{Location:'https://accounts.google.com/o/oauth2/v2/auth?'+params,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':oauthCookie+'='+state+'; Path=/api/v1/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600'}});
  }
  if(path==='/auth/google/callback'&&method==='GET'){
    if(!capabilities.google_oauth)return error('Google sign-in is not configured for this origin.',503);
    await limit('oauth-callback:'+await hash(ip),30,600000);
    const state=u.searchParams.get('state')||'',code=u.searchParams.get('code')||'';
    if(!/^[a-f0-9]{64}$/.test(state)||!constantEqual(state,cookie(request,oauthCookie)))return oauthFailure('invalid_state');
    const saved=await first('DELETE FROM oauth_states WHERE state=? AND expires>? RETURNING verifier,link_user',await hash(state),Date.now());
    if(!saved||!code||code.length>4096||u.searchParams.has('error'))return oauthFailure('cancelled');
    let stage='exchange';
    try {
      const exchange=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:oauthRedirect,grant_type:'authorization_code',code_verifier:saved.verifier}).toString(),redirect:'manual',signal:AbortSignal.timeout(10000)});
      if(!exchange.ok){
        let code='';try{code=(await exchange.json()).error;}catch{}
        return oauthFailure(['invalid_client','invalid_grant','unauthorized_client','invalid_request','unsupported_grant_type','access_denied'].includes(code)?'exchange_'+code:'exchange_http_'+exchange.status);
      }
      const {access_token}=await exchange.json();
      if(typeof access_token!=='string'||!access_token)return oauthFailure('provider_error');
      stage='profile';
      const profile=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access_token},redirect:'manual',signal:AbortSignal.timeout(10000)});
      if(!profile.ok)return oauthFailure('profile_http_'+profile.status);
      const info=await profile.json(),sub=text(info.sub,255),email=text(info.email,254).toLowerCase();
      if(!sub||!email||info.email_verified!==true||!/^\S+@\S+\.\S+$/.test(email))return oauthFailure('unverified');
      stage='account';
      let user=await first('SELECT u.* FROM google_identities g JOIN users u ON u.id=g.user_id WHERE g.sub=?',sub);
      if(saved.link_user){
        // Start was bound to a valid legacy session, and Google proves mailbox ownership.
        const legacy=await first('SELECT * FROM users WHERE id=? AND email=?',saved.link_user,email);
        if(!legacy||user||await first('SELECT sub FROM google_identities WHERE user_id=?',saved.link_user))return oauthFailure('legacy_account');
        await db.batch([q('INSERT INTO google_identities(sub,user_id,verified_email,last_login) VALUES(?,?,?,?)',sub,legacy.id,email,now()),q('UPDATE users SET salt=?,password=? WHERE id=?',rand(),'google-only:'+rand(),legacy.id),q('DELETE FROM sessions WHERE user_id=?',legacy.id),q('DELETE FROM api_tokens WHERE owner=?',legacy.id)]);
        user=legacy;
      }else if(!user){
        // Existing password accounts were never email-verified. Do not silently link them.
        if(await first('SELECT id FROM users WHERE email=?',email))return oauthFailure('legacy_account');
        user={id:uuid(),email,name:text(info.name,100)||email,created_at:now()};
        await db.batch([q('INSERT INTO users(id,email,name,salt,password,created_at) VALUES(?,?,?,?,?,?)',user.id,user.email,user.name,rand(),'google-only:'+rand(),user.created_at),q('INSERT INTO google_identities(sub,user_id,verified_email,last_login) VALUES(?,?,?,?)',sub,user.id,email,now())]);
      }else{
        await db.batch([q('UPDATE users SET email=?,name=? WHERE id=?',email,text(info.name,100)||user.name,user.id),q('UPDATE google_identities SET verified_email=?,last_login=? WHERE sub=?',email,now(),sub)]);
      }
      stage='session';
      const response=await signIn(user,true);
      response.headers.append('Set-Cookie',oauthCookie+'=; Path=/api/v1/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
      return response;
    }catch(e){return oauthFailure(stage+'_'+(e?.name==='TypeError'?'network':e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'failed'));}
  }
  if(path==='/auth/register'&&method==='POST'){
    if(googleOnly)return error('Sign in with Google to create an account.',403);
    await limit('register:'+await hash(ip),5,3600000);
    const b=await body(request),email=text(b.email,254).toLowerCase(),name=text(b.name,100),pw=b.password;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!name||typeof pw!=='string'||pw.length<12||pw.length>128)fail('Provide a valid email, name and password of 12–128 characters.');
    const user={id:uuid(),email,name,created_at:now()},salt=rand(),digest=await passwordHash(pw,salt);
    try{await run('INSERT INTO users(id,email,name,salt,password,created_at) VALUES(?,?,?,?,?,?)',user.id,email,name,salt,digest,user.created_at);}catch(e){if(String(e).includes('UNIQUE'))fail('Account already exists. Sign in instead.',409);throw e;}
    return signIn(user);
  }
  if(path==='/auth/login'&&method==='POST'){
    if(googleOnly)return error('Sign in with Google.',403);
    const b=await body(request),email=text(b.email,254).toLowerCase(),pw=b.password;
    await limit('loginip:'+await hash(ip),15,900000);await limit('loginemail:'+await hash(email),8,900000);
    if(typeof pw!=='string'||pw.length>128)fail('Invalid credentials.',401);
    const user=await first('SELECT * FROM users WHERE email=?',email);
    const digest=await passwordHash(pw,user?.salt||'0'.repeat(64));
    if(!user||!constantEqual(digest,user.password))fail('Invalid credentials.',401);
    return signIn(user);
  }
  if(!session&&!apiToken)return error('Authentication required.',401);
  const owner=(session||apiToken).id;
  if(apiToken){
    if(!((method==='GET'&&(/^\/scans(?:\/[^/]+(?:\/(?:comparison-history|release-gate|export\/json|export\/html))?)?$/.test(path)||/^\/projects(?:\/[^/]+)?$/.test(path)))||(method==='POST'&&path==='/scans')))return error('API token scope permits scan creation and reading scans/projects only.',403);
    await limit('api-token:'+apiToken.token_id,60,60000);
    await limit('api-owner:'+owner,120,60000);
  }
  if(path.startsWith('/admin/')){
    if(!session?.superadmin||bearer)return error('Superadmin Google session required.',403);
    await limit('admin:'+owner,60,60000);
    if(method!=='GET')return error('Admin endpoint is read-only.',405);
    if(path==='/admin/overview'){
      const since=new Date(Date.now()-7*86400000).toISOString();
      const metrics=await first(`SELECT (SELECT COUNT(*) FROM users) total_users,(SELECT COUNT(*) FROM users WHERE created_at>=?) new_users,(SELECT COUNT(*) FROM google_identities) google_users,(SELECT COUNT(DISTINCT user_id) FROM sessions WHERE expires>?) active_sessions,(SELECT COUNT(*) FROM projects) projects,(SELECT COUNT(*) FROM scans) scans,(SELECT COUNT(*) FROM scans WHERE created_at>=?) scans_week,(SELECT COUNT(*) FROM api_tokens WHERE expires>?) active_tokens,(SELECT COUNT(*) FROM captures WHERE expires>?) captures`,since,Date.now(),since,Date.now(),Date.now());
      return json({metrics,billing:{connected:false},email_delivery:{connected:false}});
    }
    if(path==='/admin/users'){
      const offset=Math.min(1000000,Math.max(0,Number.parseInt(u.searchParams.get('offset')||'0',10)||0)),search=text(u.searchParams.get('search'),200).toLowerCase();
      const match='%'+search.replace(/[\\%_]/g,'\\$&')+'%';
      const where="WHERE (lower(u.email) LIKE ? ESCAPE '\\' OR lower(u.name) LIKE ? ESCAPE '\\')";
      const users=await rows('SELECT u.id,u.email,u.name,u.created_at,g.last_login,g.verified_email,(SELECT COUNT(*) FROM projects p WHERE p.user_id=u.id) projects,(SELECT COUNT(*) FROM scans s WHERE s.user_id=u.id) scans FROM users u LEFT JOIN google_identities g ON g.user_id=u.id '+where+' ORDER BY u.created_at DESC,u.id LIMIT 25 OFFSET ?',match,match,offset);
      const total=(await first('SELECT COUNT(*) total FROM users u '+where,match,match)).total;
      return json({users:users.map(({verified_email,...user})=>({...user,provider:verified_email?'google':'legacy',role:verified_email&&adminEmails.has(verified_email)?'superadmin':'user'})),total,offset,limit:25});
    }
    return error('Admin endpoint not found.',404);
  }
  if(path==='/api-tokens'&&method==='GET')return json({tokens:await rows('SELECT id,label,created,expires FROM api_tokens WHERE owner=? AND expires>? ORDER BY created DESC',owner,Date.now())});
  if(path==='/api-tokens'&&method==='POST'){
    await limit('api-token-create:'+owner,10,86400000);
    const b=await body(request),label=text(b.label,80);
    if(!label)fail('Enter a token label.');
    const secret='gqa_'+rand(),id=uuid(),created=Date.now(),expires=created+30*86400000;
    const insert=await run('INSERT INTO api_tokens(id,owner,digest,label,created,expires) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM api_tokens WHERE owner=? AND expires>?)<5',id,owner,await hash(secret),label,created,expires,owner,created);
    if(!insert.meta?.changes)fail('Revoke a token before creating another (maximum five active).',409);
    await run('DELETE FROM api_tokens WHERE owner=? AND expires<=?',owner,created);
    return json({id,token:secret,expires},201);
  }
  const tokenMatch=path.match(/^\/api-tokens\/([a-f0-9-]+)$/);
  if(tokenMatch&&method==='DELETE'){await run('DELETE FROM api_tokens WHERE id=? AND owner=?',tokenMatch[1],owner);return json({ok:true});}
  if(path==='/scan-ai/system'&&method==='GET')return json({prompt:SCAN_SYSTEM_PROMPT});
  if(path==='/scan-ai/models'&&method==='POST'){
    const b=await body(request);
    await limit('scan-ai-models:'+owner,12,600000);
    return json(await listProviderModels({provider:b.provider,key:b.key}));
  }

  if(path==='/auth/logout'&&method==='POST'){
    await run('DELETE FROM google_sessions WHERE token=?',tokenHash);
    await run('DELETE FROM sessions WHERE token=?',tokenHash);
    const r=json({ok:true});for(const k of ['ghostqa_session','ghostqa_csrf_token'])r.headers.append('Set-Cookie',k+'=; Path=/; Secure; SameSite=Strict; Max-Age=0');return r;
  }
  const ownedProject=async id=>parse(await first('SELECT data FROM projects WHERE id=? AND user_id=?',id,owner));
  const ownedScan=async id=>parse(await first('SELECT data FROM scans WHERE id=? AND user_id=?',id,owner));
  const scanRows=async project=>(await rows('SELECT data FROM scans WHERE user_id=?'+(project?' AND project_id=?':'')+' ORDER BY created_at DESC LIMIT 100',...(project?[owner,project]:[owner]))).map(parse);
  const hydrateProject=async p=>{const s=parse(await first('SELECT data FROM scans WHERE user_id=? AND project_id=? ORDER BY created_at DESC LIMIT 1',owner,p.id));return {...p,latest_scan:s?scanSummary(s):null};};
  const saveProject=async p=>run('INSERT INTO projects(id,user_id,data) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE user_id=excluded.user_id',p.id,owner,JSON.stringify(p));
  const saveScan=async s=>run('INSERT INTO scans(id,user_id,project_id,created_at,data) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE user_id=excluded.user_id',s.id,owner,s.project_id,s.created_at,JSON.stringify(s));
  async function render(id){
      if(env.GHOSTQA_DEV_UNLIMITED_CAPTURES!=='true'){
        await limit('capture:'+owner,8,86400000);
        await limit('capture-global',28,86400000);
      }
      return await env.RENDERER.fetch('https://renderer.internal/capture',{method:'POST',body:JSON.stringify({id,owner})});
  }
  async function createScan(b,baseline=null){
    if(b.authorized_confirmed!==true&&!baseline)fail('Confirm permission to audit this website.',403);
    if(b.authenticated_mode||b.mode==='journey')fail('Cloudflare public HTML audits do not support authenticated or journey testing yet.',501);
    const site=target(b.target_url),mode=b.mode==='deep'?'deep':'quick';
    await limit('scanuser:'+owner,12,86400000);await limit('scanip:'+await hash(ip),20,86400000);
    let project=b.project_id?await ownedProject(b.project_id):null;
    if(b.project_id&&!project)fail('Project not found.',404);
    if(project&&new URL(project.base_url).origin!==site.origin)fail('Target must match the project origin.');
    if(!project){const candidates=(await rows('SELECT data FROM projects WHERE user_id=? LIMIT 100',owner)).map(parse);project=candidates.find(p=>p.base_url===site.origin);if(!project){project=projectData({},site);await saveProject(project);}}
    const created=now(),id=uuid(),scan={id,project_id:project.id,baseline_scan_id:baseline?.id||null,target_url:site.href,mode,status:'running',authenticated_mode:false,journey_prompt:'',quality_score:null,pages_discovered:0,pages_tested:0,checks_completed:0,issues_count:0,critical_count:0,ai_tokens_used:0,error_message:'',started_at:created,completed_at:null,created_at:created,devices:[],config:{audit_type:'http_html',max_pages:mode==='deep'?Math.max(1,Math.min(20,Math.floor(Number(b.max_pages)||20))):1},score_breakdown:{methodology:'No overall quality score: browser layout, accessibility and runtime checks are not measured by the HTML audit.'},summary:{},performance_summary:{measurement_type:'HTTP response timing only'},limitations:['SEO uses source HTML. Browser previews load same-origin GET resources only. External fonts, images and scripts may be missing.','Deep scan follows eligible same-origin links recursively and samples sitemaps, up to 20 attempted pages or the time budget. Query URLs and sensitive routes are excluded. It does not establish search engine ranking or indexing coverage.'],journey_plan:[],journey_results:[],pages:[],screenshots:[],issues:[],events:[]};
    await saveScan(scan);
    const job=async()=>{
      try{
        const max=mode==='deep'?Math.max(1,Math.min(20,Math.floor(Number(b.max_pages)||20))):1;
        const excluded=[...(project.excluded_paths||[]),...(Array.isArray(b.excluded_paths)?b.excluded_paths:[])].filter(x=>typeof x==='string'&&x.startsWith('/')).slice(0,50);
        const audit=await auditSite(site.href,max,excluded,mode);
        scan.summary.domain=audit.domain;scan.summary.http_outcomes=audit.httpOutcomes;scan.config.pages_attempted=audit.attempted;scan.pages=audit.pages;scan.pages_tested=audit.pages.length;scan.pages_discovered=audit.discovered;scan.checks_completed=audit.pages.reduce((n,p)=>n+p.dom_summary.seo.checks.length,0);
        const quality=audit.pages.flatMap(p=>p.dom_summary.quality);
        scan.checks_completed+=quality.filter(c=>c.status!=='unchecked').length;
        scan.summary.quality={reviews:quality.filter(c=>c.status==='review').length,unchecked:quality.filter(c=>c.status==='unchecked').length};
        scan.issues_count=scan.summary.quality.reviews+scan.pages.reduce((n,p)=>n+p.dom_summary.seo.checks.filter(c=>c.status==='review').length,0);
        scan.limitations.push('Security checks are passive response and source observations; no exploitability, TLS grade, authenticated access rules or internal backend configuration were tested.');
        scan.limitations.push('Quality checks sample source HTML. Link results cover attempted destinations only. Discovery checks inspect up to 128 KiB per file and do not validate the complete syntax.');
        scan.summary.site_map_edges=audit.pages.flatMap(p=>p.internal_links.map(l=>({from:p.url,to:l.url,source:'link'}))).slice(0,150);
        scan.limitations.push(...audit.errors);scan.status='completed';
      }catch(e){scan.status='failed';scan.error_message=text(e.message,300)||'Audit failed.';}
      scan.completed_at=now();scan.events=[{seq:1,event_type:scan.status,message:scan.status==='completed'?'Public HTML audit completed.':scan.error_message,payload:{},created_at:scan.completed_at}];
      const auto=mode==='deep'&&env.RENDERER&&scan.status==='completed';
      if(auto)scan.config.renderState='pending';
      // A cancelled/deleted job cannot resurrect or overwrite the user's state.
      const saved=await run('UPDATE scans SET data=? WHERE id=? AND user_id=? AND json_extract(data,\'$.status\')=\'running\'',JSON.stringify(scan),id,owner);
      if(auto&&saved.meta?.changes){
        let state='ready';
        try{
          const result=await render(id);
          if(!result.ok)state=(await result.json()).error||'Capture failed.';
        }catch(e){state=e.status===429?'Daily capture limit reached.':'Browser unavailable. Retry capture.'}
        await run("UPDATE scans SET data=json_set(data,'$.config.renderState',?) WHERE id=? AND user_id=?",state,id,owner);
      }
    };
    context.waitUntil(job().catch(()=>{}));return json({scan:scanSummary(scan)},201);
  }
  if(path==='/dashboard/summary'&&method==='GET'){
    await run('DELETE FROM captures WHERE owner=? AND expires<=?',owner,Date.now());
    const metrics=await first(`SELECT
      (SELECT COUNT(*) FROM projects WHERE user_id=?) total_websites,
      (SELECT COUNT(*) FROM scans WHERE user_id=? AND json_extract(data,'$.status')='completed') completed_scans,
      (SELECT COUNT(*) FROM captures WHERE owner=? AND expires>?) captures,
      (SELECT COALESCE(SUM(length(jpeg)),0) FROM captures WHERE owner=? AND expires>?) storage`,owner,owner,owner,Date.now(),owner,Date.now());
    const results=await rows(`SELECT s.id, COUNT(c.value) checks,
      COALESCE(json_extract(s.data,'$.summary.quality.reviews'),0) quality_reviews,
      SUM(CASE WHEN json_extract(c.value,'$.status')='review' THEN 1 ELSE 0 END) reviews
      FROM scans s LEFT JOIN json_each(s.data,'$.pages') p
      LEFT JOIN json_each(p.value,'$.dom_summary.seo.checks') c
      WHERE s.user_id=? GROUP BY s.id`,owner);
    metrics.capture_unlimited=env.GHOSTQA_DEV_UNLIMITED_CAPTURES==='true';
    metrics.checks=results.reduce((n,r)=>n+r.checks,0);
    metrics.reviews=results.reduce((n,r)=>n+r.reviews,0);
    metrics.quality_reviews=results.reduce((n,r)=>n+r.quality_reviews,0);
    const recent=(await rows('SELECT data FROM scans WHERE user_id=? ORDER BY created_at DESC LIMIT 20',owner)).map(parse);
    return json({metrics,recent_scans:recent.map(s=>({...scanSummary(s),reviews:results.find(r=>r.id===s.id)?.reviews||0,quality_reviews:s.summary?.quality?.reviews||0}))});
  }
  if(path==='/projects'){
    if(method==='GET')return json({projects:await Promise.all((await rows('SELECT data FROM projects WHERE user_id=? LIMIT 20',owner)).map(parse).map(hydrateProject))});
    if(method==='POST'){await limit('projects:'+owner,30,86400000);const b=await body(request),p=projectData(b,target(b.base_url));await saveProject(p);return json({project:p},201);}
  }
  if(path==='/scans'){
    if(method==='GET')return json({scans:(await scanRows(u.searchParams.get('project_id'))).map(scanSummary)});
    if(method==='POST')return await createScan(await body(request));
  }
  const qaMatch=path.match(/^\/qa\/projects\/([^/]+)(?:\/(.*))?$/);
  if(qaMatch){
    const project=await ownedProject(qaMatch[1]);if(!project)return error('Project not found.',404);
    return await qaRoutes({request,env,context,db,owner,project,sub:qaMatch[2],body,limit});
  }
  const projectMatch=path.match(/^\/projects\/([^/]+)(?:\/(.*))?$/);
  if(projectMatch){
    const [,id,sub]=projectMatch,p=await ownedProject(id);if(!p)return error('Project not found.',404);
    if(sub)return error('Test login and browser profiles require Browser Rendering.',501);
    if(method==='GET')return json({project:await hydrateProject(p),scans:(await scanRows(id)).map(scanSummary)});
    if(method==='PATCH'){const b=await body(request);p.name=text(b.name,100)||p.name;p.description=typeof b.description==='string'?text(b.description,1000):p.description;p.excluded_paths=Array.isArray(b.excluded_paths)?b.excluded_paths.filter(x=>typeof x==='string'&&x.startsWith('/')).slice(0,25):p.excluded_paths;p.updated_at=now();await saveProject(p);return json({project:p});}
    if(method==='DELETE'){await deleteProjectQA(db,id,owner);await db.batch([q('DELETE FROM visual_reports WHERE scan IN (SELECT id FROM scans WHERE project_id=? AND user_id=?)',id,owner),q('DELETE FROM captures WHERE scan IN (SELECT id FROM scans WHERE project_id=? AND user_id=?) AND owner=?',id,owner,owner),q('DELETE FROM scans WHERE project_id=? AND user_id=?',id,owner),q('DELETE FROM projects WHERE id=? AND user_id=?',id,owner)]);return json({ok:true});}
  }
  const scanMatch=path.match(/^\/scans\/([^/]+)(?:\/(.*))?$/);
  if(scanMatch){
    const [,id,sub]=scanMatch,s=await ownedScan(id);if(!s)return error('Scan not found.',404);
    if(s.status==='running'&&Date.now()-Date.parse(s.created_at)>90000){s.status='failed';s.error_message='Audit timed out; try again.';s.completed_at=now();await run('UPDATE scans SET data=? WHERE id=? AND user_id=? AND json_extract(data,\'$.status\')=\'running\'',JSON.stringify(s),id,owner);}
    if(sub==='capture'&&method==='POST'){
      if(s.mode!=='deep')return error('Visual inspection requires a deep scan.',409);
      if(!env.RENDERER||s.status!=='completed')return error('A completed audit and renderer are required.',409);
      const response=await render(id);
      return json(await response.json(),response.status);
    }
    if(sub==='capture'&&method==='GET'){
      const shot=await first('SELECT jpeg,split FROM captures LEFT JOIN visual_reports USING(scan) WHERE scan=? AND owner=? AND expires>?',id,owner,Date.now());
      if(!shot)return error('Capture unavailable or expired.',404);
      const mobile=u.searchParams.get('device')==='mobile';
      if(mobile&&!shot.split)return error('Mobile capture unavailable.',404);
      const bytes=new Uint8Array(shot.jpeg);
      return new Response(mobile?bytes.subarray(shot.split):bytes.subarray(0,shot.split||bytes.length),{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
    }
    if(sub==='capture'&&method==='DELETE'){
      await run('DELETE FROM captures WHERE scan=? AND owner=?',id,owner);
      return json({ok:true});
    }
    if(!sub&&method==='GET'){
      const shot=await first('SELECT expires,length(jpeg) bytes,report FROM captures LEFT JOIN visual_reports USING(scan) WHERE scan=? AND owner=? AND expires>?',id,owner,Date.now());
      const usage=await first('SELECT COALESCE(SUM(length(jpeg)),0) bytes FROM captures WHERE owner=? AND expires>?',owner,Date.now());
      if(shot?.report)shot.report=JSON.parse(shot.report);
      if(s.config?.renderState==='pending'&&(shot||Date.now()-Date.parse(s.completed_at)>40000))s.config.renderState=shot?'ready':'Capture timed out. Retry capture.';
      s.config={...s.config,renderer:!!env.RENDERER,storage:usage.bytes,capture_unlimited:env.GHOSTQA_DEV_UNLIMITED_CAPTURES==='true',capture:shot||null};
      return json({scan:s});
    }
    if(!sub&&method==='DELETE'){await db.batch([q('DELETE FROM visual_reports WHERE scan=?',id),q('DELETE FROM captures WHERE scan=? AND owner=?',id,owner),q('DELETE FROM scans WHERE id=? AND user_id=?',id,owner)]);return json({ok:true});}
    if(sub==='cancel'&&method==='POST'){if(s.status==='running'){s.status='cancelled';s.completed_at=now();await run('UPDATE scans SET data=? WHERE id=? AND user_id=? AND json_extract(data,\'$.status\')=\'running\'',JSON.stringify(s),id,owner);}return json({ok:true});}
    if(sub==='comparison-history'&&method==='GET'){
      const matches=await rows("SELECT data FROM scans WHERE user_id=? AND project_id=? AND created_at<? AND json_extract(data,'$.target_url')=? AND json_extract(data,'$.status')='completed' ORDER BY created_at DESC LIMIT 100",owner,s.project_id,s.created_at,s.target_url);
      return json({scans:matches.map(parse).map(scanSummary)});
    }
    if(sub==='ai-analysis'&&method==='POST'){
      if(s.status!=='completed')fail('Choose a completed scan.',409);
      const b=await body(request);if(b.consent!==true)fail('Confirm sending audit findings to the selected provider.',403);
      await limit('scan-ai:'+owner,10,86400000);
      const capture=await first('SELECT report FROM visual_reports JOIN captures USING(scan) WHERE scan=? AND owner=? AND expires>?',id,owner,Date.now());
      try{return json({analysis:await analyzeScan({provider:b.provider,model:b.model,key:b.key,scan:s,browser:capture?.report?JSON.parse(capture.report):null})});}catch(e){if(e.status)throw e;fail('AI analysis failed. Check the selected provider and model.',502);}
    }
    if(sub==='release-gate'&&method==='GET'){
      const baseline=await ownedScan(u.searchParams.get('baseline')||s.baseline_scan_id||'');
      if(!baseline||baseline.id===s.id||baseline.project_id!==s.project_id||baseline.target_url!==s.target_url||baseline.created_at>=s.created_at)return error('Choose an earlier scan of the same target in this project.',400);
      const gate=releaseGate(s,baseline);
      return json(gate);
    }
    if(sub==='rescan'&&method==='POST')return await createScan({target_url:s.target_url,mode:s.mode,project_id:s.project_id,max_pages:s.config?.max_pages},s);
    if(sub==='stream'&&method==='GET')return new Response(s.events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')+(s.status==='running'?': polling\n\n':'event: done\ndata: {}\n\n'),{headers:{'Content-Type':'text/event-stream','Cache-Control':'no-store'}});
    if(sub==='export/json'&&method==='GET'){
      const row=await first('SELECT report FROM visual_reports JOIN captures USING(scan) WHERE scan=? AND owner=? AND expires>?',id,owner,Date.now());
      if(row?.report)s.summary.browser=JSON.parse(row.report);
      return new Response(JSON.stringify(s,null,2),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="ghostqa-audit.json"','Cache-Control':'private, no-store'}});
    }
    if(sub==='export/html'&&method==='GET'){const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));return new Response('<!doctype html><meta charset=utf-8><title>GhostQA public HTML audit</title><h1>GhostQA public HTML audit</h1><p>'+esc(s.target_url)+'</p>'+s.limitations.map(x=>'<p>'+esc(x)+'</p>').join('')+s.pages.map(p=>'<h2>'+esc(p.url)+'</h2><ul>'+[...p.dom_summary.seo.checks,...(p.dom_summary.quality||[])].map(c=>'<li>'+esc(c.group||'SEO')+' · '+esc(c.priority||'')+' '+esc(c.name)+': '+esc(c.status)+' — '+esc(c.evidence)+'; '+esc(c.recommendation)+'</li>').join('')+'</ul>').join(''),{headers:{'Content-Type':'text/html; charset=utf-8','Content-Disposition':'attachment; filename="ghostqa-audit.html"','Content-Security-Policy':"default-src 'none'",'Cache-Control':'private, no-store'}});}
    return error('This feature requires the browser scanner or additional integration.',501);
  }
  if(path==='/ai-studio'&&method==='POST'){
    await limit('ai:'+owner,15,3600000);
    const b=await body(request);
    if(b.test!==true){const scan=await ownedScan(b.scan_id);if(!scan||scan.status!=='completed')return error('Completed scan not found.',404);if(scan.mode!=='deep')return error('Repair plans require a deep scan.',409);if(b.confirmed!==true)return error('Confirm sharing the prompt with your provider.',403);}
    return json(await runAI({...b,test:b.test===true}));
  }
  if(path==='/ai-providers'&&method==='GET')return json({providers:[],usage_logs:[],capabilities});
  return error('Endpoint not available in Cloudflare HTML audit mode.',501);
 }catch(e){if(e.status)return error(e.message,e.status);console.error('GhostQA request error',e.name);return error('Service temporarily unavailable.',503);}
}
export default {fetch:handle};
