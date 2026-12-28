import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handle} from './api.js';
import {normalizeTarget,seoChecks} from './audit.js';
const sqlite=new DatabaseSync(':memory:');
const db={prepare(sql){return {bind(...args){return {first:async()=>sqlite.prepare(sql).get(...args),all:async()=>({results:sqlite.prepare(sql).all(...args)}),run:async()=>({meta:sqlite.prepare(sql).run(...args)})};}};},batch:async stmts=>Promise.all(stmts.map(s=>s.run?s.run():s.bind().run()))};
const env={GHOSTQA_DB:db};
const context={waitUntil(){}};
const origin='https://ghostqa.pages.dev';
async function req(path,method='GET',data,token,extra={}){
 return handle(new Request(origin+'/api/v1'+path,{method,headers:{origin,'content-type':'application/json','CF-Connecting-IP':'192.0.2.1',...(token?{authorization:'Bearer '+token}:{}),...extra},...(data?{body:JSON.stringify(data)}:{})}),env,context);
}
test('public URL validation and SEO checks',()=>{
 assert.equal(normalizeTarget('example.com').href,'https://example.com/');
 for(const url of ['http://example.com','https://127.0.0.1','https://[::1]','https://user:pass@example.com','https://example.com:8080','https://server.internal'])assert.throws(()=>normalizeTarget(url));
 const result=seoChecks({title:'Test',description:'',robots:'noindex',h1_count:1,canonical:'',language:'en',missing_alt:0},200);
 assert.equal(result.checks.find(c=>c.name==='Indexing directive').status,'review');
});
test('health, authentication, isolation, scan admission, CSRF',async()=>{
 assert.equal((await req('/health')).status,200);
 assert.equal((await req('/projects')).status,401);
 const a=await req('/auth/register','POST',{email:'a@example.com',name:'Test A',password:'long-password-123'});
 assert.equal(a.status,200);const {access_token:token}=await a.json();assert.match(token,/^[a-f0-9]{64}$/);
 const b=await req('/auth/register','POST',{email:'b@example.com',name:'Test B',password:'long-password-456'});
 assert.equal(b.status,200);const tokenB=(await b.json()).access_token;
 const p=await req('/projects','POST',{name:'Site',base_url:'example.com'},token);assert.equal(p.status,201);
 const project=(await p.json()).project;
 assert.equal((await req('/projects/'+project.id,'GET',undefined,tokenB)).status,404);
 assert.equal((await req('/scans','POST',{target_url:'example.com'},token)).status,403);
 assert.equal((await req('/scans','POST',{target_url:'example.com',authorized_confirmed:true,mode:'journey'},token)).status,501);
 assert.equal((await req('/scans','POST',{target_url:'https://127.0.0.1',authorized_confirmed:true},token)).status,400);
 assert.equal((await req('/projects','POST',{name:'bad',base_url:'example.com'},undefined,{origin:'https://evil.example'})).status,403);
 assert.equal((await req('/auth/login','POST',{email:'a@example.com',password:'wrong'})).status,401);
 assert.equal((await req('/auth/logout','POST',undefined,token)).status,200);
 assert.equal((await req('/projects','GET',undefined,token)).status,401);
});
test('private screenshot access, expiry and account quota', async()=>{
 const login=async email=>(await (await req('/auth/login','POST',{email,password:email==='a@example.com'?'long-password-123':'long-password-456'})).json());
 const a=await login('a@example.com'),b=await login('b@example.com');
 const {readFileSync}=await import('node:fs');
 const insert=readFileSync('../renderer/index.js','utf8').match(/\x60(INSERT OR IGNORE INTO captures[\s\S]*?)\x60/)[1];
 const add=(id,user,n,expires=Date.now()+60000,unlimited=0)=>{
 sqlite.prepare('INSERT INTO scans VALUES(?,?,?,?,?)').run(id,user,'p','2026',JSON.stringify({id,status:'completed',config:{}}));
 return sqlite.prepare(insert).run(id,user,expires,new Uint8Array(n),id,user,unlimited,user,Date.now(),n).changes;
 };
 assert.equal(add('s1',a.user.id,100),1);
 assert.equal(add('s2',a.user.id,9999900),1);
 assert.equal(add('s3',a.user.id,1),0);
 assert.equal(add('sDev',a.user.id,1,Date.now()+60000,1),1);
 sqlite.prepare('DELETE FROM captures WHERE scan=?').run('sDev');
 assert.equal(add('s4',b.user.id,150),1);
 assert.equal((await req('/scans/s1/capture','GET',undefined,b.access_token)).status,404);
 assert.equal((await req('/scans/s1/capture','GET',undefined,a.access_token)).status,200);
 sqlite.prepare('UPDATE captures SET expires=0 WHERE scan=?').run('s1');
 assert.equal((await req('/scans/s1/capture','GET',undefined,a.access_token)).status,404);
 assert.equal((await req('/scans/s4/capture','DELETE',undefined,b.access_token)).status,200);
 assert.equal((await req('/scans/s4/capture','GET',undefined,b.access_token)).status,404);
});
test('dashboard counts real checks, reviews and storage for this owner only',async()=>{
 const login=await req('/auth/login','POST',{email:'a@example.com',password:'long-password-123'});
 const {access_token,user}=await login.json();
 const data=JSON.stringify({id:'s1',status:'completed',summary:{quality:{reviews:3}},pages:[{dom_summary:{seo:{checks:[{status:'pass'},{status:'review'}]}}}]});
 sqlite.prepare('UPDATE scans SET data=? WHERE id=? AND user_id=?').run(data,'s1',user.id);
 const response=await req('/dashboard/summary','GET',undefined,access_token);
 const {metrics,recent_scans}=await response.json();
 assert.equal(metrics.quality_reviews,3);assert.equal(recent_scans.find(s=>s.id==="s1").quality_reviews,3);assert.equal(metrics.checks,2);assert.equal(metrics.reviews,1);assert.equal(metrics.storage,9999900);
 assert.equal(recent_scans.find(s=>s.id==='s1').reviews,1);
 assert.equal(recent_scans.some(s=>s.id==='s4'),false);
});
test('deep scan starts one render, quick skips it and mobile bytes stay separate',async t=>{
 const {access_token,user}=await (await req('/auth/login','POST',{email:'a@example.com',password:'long-password-123'})).json();
 const original=global.fetch;
 t.after(()=>{global.fetch=original;delete global.HTMLRewriter;delete env.RENDERER;context.waitUntil=()=>{}});
 global.HTMLRewriter=class{onDocument(){return this}on(){return this}transform(r){return r}};
 global.fetch=async url=>String(url).includes('dns-query')?Response.json({Status:0,Answer:[{type:1,data:'93.184.216.34'}]}):new Response('<p>Site</p>',{headers:{'content-type':'text/html'}});
 let job,calls=0;
 context.waitUntil=p=>job=p;
 env.RENDERER={async fetch(_,init){
   calls++;
   const {id,owner}=JSON.parse(init.body);
   assert.equal(owner,user.id);
   sqlite.prepare('INSERT INTO captures VALUES(?,?,?,?)').run(id,owner,Date.now()+60000,new Uint8Array([1,2,3,4,5]));
   sqlite.prepare('INSERT INTO visual_reports VALUES(?,?,?)').run(id,2,'{"mobile":{}}');
   return Response.json({});
 }};
 for(const mode of ['quick','deep']){
   const r=await req('/scans','POST',{target_url:'https://example.com',authorized_confirmed:true,mode},access_token);
   const {scan}=await r.json();
   await job;
   assert.equal(calls,mode==='quick'?0:1);
   if(mode==='quick')continue;
   const path='/scans/'+scan.id;
   assert.equal((await (await req(path,'GET',undefined,access_token)).json()).scan.config.renderState,'ready');
   const data=await (await req(path+'/export/json','GET',undefined,access_token)).json();
   assert.ok(data.pages[0].dom_summary.quality.some(c=>c.name==='HTML size'));
   assert.ok(data.summary.browser.mobile);
   assert.match(await (await req(path+'/export/html','GET',undefined,access_token)).text(),/Performance · Info HTML size/);
   for(const [suffix,expected] of [['',[1,2]],['?device=mobile',[3,4,5]]]){
     const res=await req(path+'/capture'+suffix,'GET',undefined,access_token);
     assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],expected);
   }
 }
 await t.test('AI Studio requires auth, ownership and sharing consent',async()=>{
 assert.equal((await req('/ai-studio','POST',{test:true,provider:'openai',key:'test',model:'test'})).status,401);
 const scan=sqlite.prepare("SELECT id FROM scans WHERE user_id=? AND json_extract(data,'$.status')='completed' AND json_extract(data,'$.mode')='deep'").get(user.id);
 assert.equal((await req('/ai-studio','POST',{scan_id:scan.id,confirmed:false},access_token)).status,403);
 assert.equal((await req('/ai-studio','POST',{scan_id:'s4',confirmed:true},access_token)).status,404);
 assert.equal((await req('/ai-studio','POST',{scan_id:scan.id,confirmed:true,provider:'http://localhost',key:'test',model:'x',prompt:'test'},access_token)).status,400);
});
});
test('release gate endpoint enforces ownership, matching targets and earlier baselines',async()=>{
 const login=async(email,password)=>(await (await req('/auth/login','POST',{email,password})).json());
 const a=await login('a@example.com','long-password-123'),b=await login('b@example.com','long-password-456');
 const insert=(id,owner,created,status)=>{const scan={id,project_id:'gate-project',target_url:'https://example.com/',created_at:created,status:'completed',mode:'deep',pages_tested:1,pages_discovered:1,pages:[{url:'https://example.com/',dom_summary:{quality:[{group:'Links',name:'Home',priority:'High',status}]}}]};sqlite.prepare('INSERT INTO scans VALUES(?,?,?,?,?)').run(id,owner,scan.project_id,created,JSON.stringify(scan));};
 insert('gate-old',a.user.id,'2026-01-01','pass');insert('gate-new',a.user.id,'2026-01-02','review');insert('gate-other',b.user.id,'2026-01-01','pass');
 const res=await req('/scans/gate-new/release-gate?baseline=gate-old','GET',undefined,a.access_token);
 assert.equal(res.status,200);assert.equal((await res.json()).status,'fail');
 assert.equal((await req('/scans/gate-new/release-gate?baseline=gate-other','GET',undefined,a.access_token)).status,400);
 assert.equal((await req('/scans/gate-new/release-gate?baseline=gate-old','GET',undefined,b.access_token)).status,404);
});
test('scoped API tokens are owner-bound, hashed, revocable and cannot mint tokens',async()=>{
 const a=await (await req('/auth/login','POST',{email:'a@example.com',password:'long-password-123'})).json();
 const b=await (await req('/auth/login','POST',{email:'b@example.com',password:'long-password-456'})).json();
 const res=await req('/api-tokens','POST',{label:'CI integration'},a.access_token);
 assert.equal(res.status,201);const {id,token}=await res.json();assert.match(token,/^gqa_[a-f0-9]{64}$/);
 assert.notEqual(sqlite.prepare('SELECT digest FROM api_tokens WHERE id=?').get(id).digest,token);
 assert.equal((await req('/scans','GET',undefined,token)).status,200);
 assert.equal((await req('/scans/s4','GET',undefined,token)).status,404);
 assert.equal((await req('/api-tokens','POST',{label:'nested'},token)).status,403);
 assert.equal((await req('/scans/s1','DELETE',undefined,token)).status,403);
 assert.equal((await req('/scans','POST',{target_url:'example.com'},token)).status,403);
 assert.equal((await req('/api-tokens/'+id,'DELETE',undefined,b.access_token)).status,200);
 assert.equal((await req('/scans','GET',undefined,token)).status,200);
 await req('/api-tokens/'+id,'DELETE',undefined,a.access_token);
 assert.equal((await req('/scans','GET',undefined,token)).status,401);
});
test('comparison history selects only earlier completed same-target scans in owned project',async()=>{
 const a=await (await req('/auth/login','POST',{email:'a@example.com',password:'long-password-123'})).json();
 const add=(id,date,target,status,project='cmp')=>sqlite.prepare('INSERT INTO scans VALUES(?,?,?,?,?)').run(id,a.user.id,project,date,JSON.stringify({id,created_at:date,target_url:target,status,project_id:project,config:{}}));
 add('cmp-old','2026-01-01','https://example.com/','completed');add('cmp-new','2026-01-02','https://example.com/','completed');add('cmp-other','2026-01-01','https://example.com/other','completed');add('cmp-run','2026-01-01','https://example.com/','running');add('cmp-proj','2026-01-01','https://example.com/','completed','other');
 const response=await req('/scans/cmp-new/comparison-history','GET',undefined,a.access_token);
 assert.equal(response.status,200);assert.deepEqual((await response.json()).scans.map(s=>s.id),['cmp-old']);
});
test('model discovery requires session auth, limits requests and never returns upstream credentials',async t=>{
 const original=global.fetch;t.after(()=>{global.fetch=original});
 const a=await (await req('/auth/login','POST',{email:'a@example.com',password:'long-password-123'})).json();
 const key='fixture-provider-key';let calls=0;
 global.fetch=async(url,init)=>{calls++;assert.equal(url,'https://api.openai.com/v1/models');assert.equal(init.headers.Authorization,'Bearer '+key);return Response.json({data:[{id:'chat-fixture',name:'Fixture Chat'},{id:key}]});};
 const payload={provider:'openai',key};
 assert.equal((await req('/scan-ai/models','POST',payload)).status,401);
 const apiToken=await (await req('/api-tokens','POST',{label:'restricted'},a.access_token)).json();
 assert.equal((await req('/scan-ai/models','POST',payload,apiToken.token)).status,403);
 const r=await req('/scan-ai/models','POST',payload,a.access_token);
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');const raw=await r.text();assert(!raw.includes(key));assert.deepEqual(JSON.parse(raw).models,[{id:'chat-fixture',name:'Fixture Chat'}]);
 for(let i=1;i<12;i++)assert.equal((await req('/scan-ai/models','POST',payload,a.access_token)).status,200);
 assert.equal((await req('/scan-ai/models','POST',payload,a.access_token)).status,429);assert.equal(calls,12);
});

test('Google OAuth authenticates verified identities, blocks replay and protects superadmin data',async t=>{
 const original=global.fetch;
 Object.assign(env,{GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'test-secret',GOOGLE_OAUTH_ORIGIN:origin,GHOSTQA_SUPERADMIN_EMAILS:'admin@gmail.com'});
 t.after(()=>{global.fetch=original;for(const key of ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_OAUTH_ORIGIN','GHOSTQA_SUPERADMIN_EMAILS','GHOSTQA_GOOGLE_ONLY'])delete env[key]});
 let identity={sub:'google-123',email:'admin@gmail.com',email_verified:true,name:'Admin'};
 let exchanges=0;
 global.fetch=async(url,init)=>{
   if(url==='https://oauth2.googleapis.com/token'){exchanges++;const form=new URLSearchParams(init.body);assert.equal(form.get('client_secret'),'test-secret');assert.equal(form.get('redirect_uri'),origin+'/api/v1/auth/google/callback');assert.ok(form.get('code_verifier').length>=43);return Response.json({access_token:'mock-access'});}
   if(url==='https://openidconnect.googleapis.com/v1/userinfo'){assert.equal(init.headers.Authorization,'Bearer mock-access');return Response.json(identity);}
   throw new Error('Unexpected outbound request');
 };
 const legacy=await (await req('/auth/register','POST',{email:'legacy@example.com',name:'Legacy',password:'long-password-123'})).json();
 assert.equal((await req('/admin/overview')).status,401);
 assert.equal((await req('/admin/overview','GET',undefined,legacy.access_token)).status,403);
 const start=async()=>{
   const r=await req('/auth/google/start');
   assert.equal(r.status,302);
   const target=new URL(r.headers.get('Location'));
   assert.equal(target.origin,'https://accounts.google.com');
   assert.equal(target.searchParams.get('code_challenge_method'),'S256');
   const state=target.searchParams.get('state');
   return {path:'/auth/google/callback?code=mock-code&state='+state,cookie:'ghostqa_oauth_state='+state};
 };
 const flow=await start();
 assert.match((await req(flow.path)).headers.get('Location'),/invalid_state/);
 assert.equal(exchanges,0);
 const result=await req(flow.path,'GET',undefined,undefined,{cookie:flow.cookie});
 assert.equal(result.status,303);assert.equal(result.headers.get('Location'),'/app');
 const session=result.headers.getSetCookie().find(x=>x.startsWith('ghostqa_session=')).split(';')[0];
 const auth=await (await req('/auth/session','GET',undefined,undefined,{cookie:session})).json();
 assert.equal(auth.user.role,'superadmin');assert.equal(auth.user.email,'admin@gmail.com');
 const overview=await req('/admin/overview','GET',undefined,undefined,{cookie:session});
 assert.equal(overview.status,200);assert.equal((await overview.json()).metrics.google_users,1);
 const directory=await req('/admin/users?search=admin','GET',undefined,undefined,{cookie:session});
 assert.equal(directory.status,200);
 const members=await directory.json();
 assert.equal(members.total,1);assert.equal(members.users[0].email,'admin@gmail.com');
 assert.equal('password' in members.users[0],false);
 assert.equal((await req('/admin/users?search=%25','GET',undefined,undefined,{cookie:session})).status,200);
 const replay=await req(flow.path,'GET',undefined,undefined,{cookie:flow.cookie});
 assert.notEqual(replay.headers.get('Location'),'/app');assert.equal(exchanges,1);
 identity={sub:'normal-user',email:'ordinary@gmail.com',email_verified:true,name:'User'};
 const normal=await start(),normalResponse=await req(normal.path,'GET',undefined,undefined,{cookie:normal.cookie});
 const normalCookie=normalResponse.headers.getSetCookie().find(x=>x.startsWith('ghostqa_session=')).split(';')[0];
 assert.equal((await req('/admin/users','GET',undefined,undefined,{cookie:normalCookie})).status,403);
 identity={sub:'unverified',email:'other@gmail.com',email_verified:false};
 const invalid=await start();
 assert.match((await req(invalid.path,'GET',undefined,undefined,{cookie:invalid.cookie})).headers.get('Location'),/unverified/);
 identity={sub:'legacy-collision',email:'a@example.com',email_verified:true};
 const conflict=await start();
 assert.match((await req(conflict.path,'GET',undefined,undefined,{cookie:conflict.cookie})).headers.get('Location'),/legacy_account/);
 identity={sub:'migrated-legacy',email:'legacy@example.com',email_verified:true,name:'Legacy'};
 const legacyCookie=legacy.access_token;
 const linkStart=await req('/auth/google/start?link=1','GET',undefined,undefined,{cookie:'ghostqa_session='+legacyCookie});
 assert.equal(linkStart.status,302);
 const linkState=new URL(linkStart.headers.get('Location')).searchParams.get('state');
 const linkResult=await req('/auth/google/callback?code=mock-code&state='+linkState,'GET',undefined,undefined,{cookie:'ghostqa_oauth_state='+linkState});
 assert.equal(linkResult.headers.get('Location'),'/app');
 const linkedCookie=linkResult.headers.getSetCookie().find(x=>x.startsWith('ghostqa_session=')).split(';')[0];
 const linked=await (await req('/auth/session','GET',undefined,undefined,{cookie:linkedCookie})).json();
 assert.equal(linked.user.id,legacy.user.id);
 assert.equal(linked.user.auth_provider,'google');
 assert.equal((await req('/projects','GET',undefined,legacy.access_token)).status,401);
 env.GHOSTQA_GOOGLE_ONLY='true';
 assert.equal((await req('/auth/login','POST',{email:'a@example.com',password:'long-password-123'})).status,403);
 assert.equal((await req('/auth/register','POST',{email:'new@example.com',name:'New',password:'long-password-123'})).status,403);
 assert.equal((await req('/projects','GET',undefined,legacy.access_token)).status,401);
 assert.equal((await req('/projects','GET',undefined,undefined,{cookie:session})).status,200);
 delete env.GHOSTQA_SUPERADMIN_EMAILS;
 assert.equal((await req('/admin/overview','GET',undefined,undefined,{cookie:session})).status,403);
});
