import {one,all,write,q,safePath,validateSteps,verifySite,analyzeJourney,draftJourney,DAY} from './qa.js';
const fail=(m,status=400)=>{throw Object.assign(new Error(m),{status});};
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const id=()=>crypto.randomUUID();
const challenge=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
const decodeRun=r=>({...r,steps:JSON.parse(r.steps),report:r.report?JSON.parse(r.report):null});
export async function qaRoutes({request,env,context,db,owner,project,sub,body,limit}){
 const projectId=project.id,origin=project.base_url,method=request.method;
 const site=()=>one(db,'SELECT * FROM qa_sites WHERE project=? AND owner=? AND origin=?',projectId,owner,origin);
 const verified=async()=>{const s=await site();if(!s?.verified)fail('Verify website ownership first.',403);return s;};
 if(!sub&&method==='GET'){
  await write(db,"UPDATE qa_runs SET status='error',finished=?,report=? WHERE project=? AND owner=? AND status='running' AND created<?",Date.now(),JSON.stringify({status:'error',steps:[],limitations:'The browser job did not complete. Retry the test.'}),projectId,owner,Date.now()-90000);
  const [s,suites,runs,monitor,history]=await Promise.all([site(),all(db,'SELECT * FROM qa_suites WHERE project=? AND owner=? ORDER BY created DESC LIMIT 10',projectId,owner),all(db,'SELECT * FROM qa_runs WHERE project=? AND owner=? ORDER BY created DESC LIMIT 20',projectId,owner),one(db,'SELECT * FROM qa_monitors WHERE project=? AND owner=?',projectId,owner),all(db,'SELECT * FROM qa_monitor_runs WHERE project=? AND owner=? ORDER BY checked DESC LIMIT 30',projectId,owner)]);
  return json({site:s,suites:suites.map(r=>({...r,steps:JSON.parse(r.steps)})),runs:runs.map(decodeRun),monitor,history,capabilities:{browser:!!env.RENDERER}});
 }
 if(sub==='challenge'&&method==='POST'){
  await limit('qa-challenge:'+owner,10,DAY);
  await write(db,'INSERT OR IGNORE INTO qa_sites(project,owner,origin,challenge,verified) VALUES(?,?,?,?,0)',projectId,owner,origin,challenge());
  return json({site:await site()});
 }
 if(sub==='verify'&&method==='POST'){
  await limit('qa-verify:'+owner,12,DAY);const s=await site();
  if(!s)fail('Generate a verification challenge first.');
  const ok=await verifySite(origin,s.challenge);
  await write(db,'UPDATE qa_sites SET verified=? WHERE project=? AND owner=?',ok?Date.now():0,projectId,owner);
  if(!ok)fail('Verification file not observed. Publish the exact token at the specified path (no redirect).',409);
  return json({site:await site()});
 }
 if(sub==='suites'&&method==='POST'){
  const b=await body(request);const name=typeof b.name==='string'?b.name.trim().slice(0,80):'';
  if(!name)fail('Enter a suite name.');
  let steps;try{steps=validateSteps(b.steps)}catch(e){fail(e.message)}
  const device=b.device==='mobile'?'mobile':'desktop';
  const suite=id();
  const inserted=await write(db,'INSERT INTO qa_suites(id,project,owner,name,steps,device,created) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM qa_suites WHERE project=? AND owner=?)<10',suite,projectId,owner,name,JSON.stringify(steps),device,Date.now(),projectId,owner);
  if(!inserted.meta?.changes)fail('Up to 10 saved suites per project.',409);
  return json({id:suite},201);
 }
 const suiteMatch=sub?.match(/^suites\/([a-z0-9-]+)(\/run)?$/);
 if(suiteMatch){
  const suite=await one(db,'SELECT * FROM qa_suites WHERE id=? AND project=? AND owner=?',suiteMatch[1],projectId,owner);
  if(!suite)fail('Suite not found.',404);
  if(!suiteMatch[2]&&method==='DELETE'){
   await write(db,'DELETE FROM qa_suites WHERE id=? AND project=? AND owner=?',suite.id,projectId,owner);return json({ok:true});
  }
  if(suiteMatch[2]&&method==='POST'){
   if(!env.RENDERER)fail('Browser rendering is not available.',503);
   await verified();
   const b=await body(request);if(b.authorized_confirmed!==true)fail('Confirm permission and read-only scope.',403);
   await limit('qa-run:'+owner,6,DAY);await limit('qa-run-global',24,DAY);
   const run=id(),now=Date.now();
   const inserted=await write(db,"INSERT INTO qa_runs(id,project,owner,suite,name,steps,device,status,created) SELECT ?,?,?,?,?,?,?,'running',? WHERE NOT EXISTS(SELECT 1 FROM qa_runs WHERE project=? AND owner=? AND status='running' AND created>?)",run,projectId,owner,suite.id,suite.name,suite.steps,suite.device,now,projectId,owner,now-90000);
   if(!inserted.meta?.changes)fail('A journey is already running for this project.',409);
   await write(db,"DELETE FROM qa_runs WHERE project=? AND owner=? AND status<>'running' AND id NOT IN (SELECT id FROM qa_runs WHERE project=? AND owner=? ORDER BY created DESC LIMIT 40)",projectId,owner,projectId,owner);
   const job=async()=>{
    try{
     const response=await env.RENDERER.fetch('https://renderer.internal/journey',{method:'POST',body:JSON.stringify({id:run,owner})});
     if(response.ok)return;
    }catch{}
    await write(db,"UPDATE qa_runs SET status='error',finished=?,report=? WHERE id=? AND owner=? AND status='running'",Date.now(),JSON.stringify({status:'error',steps:[],limitations:'Browser service did not complete the journey. Retry after checking service status.'}),run,owner);
   };
   context.waitUntil(job().catch(()=>{}));return json({id:run,status:'running'},201);
  }
 }
 if(sub==='monitor'&&method==='POST'){
  await verified();const b=await body(request);if(b.authorized_confirmed!==true)fail('Confirm permission to schedule recurring checks.',403);
  let path;try{path=safePath(b.path)}catch(e){fail(e.message)}
  await limit('qa-monitor:'+owner,10,DAY);
  const changed=await write(db,'INSERT INTO qa_monitors(project,owner,origin,path,enabled,next_at) SELECT ?,?,?,?,1,? WHERE (SELECT COUNT(*) FROM qa_monitors WHERE owner=? AND enabled=1 AND project<>?)<3 AND (SELECT COUNT(*) FROM qa_monitors WHERE enabled=1 AND project<>?)<50 ON CONFLICT(project) DO UPDATE SET path=excluded.path, enabled=1,next_at=excluded.next_at WHERE owner=excluded.owner',projectId,owner,origin,path,Date.now(),owner,projectId,projectId);
  if(!changed.meta?.changes)fail('Daily monitor capacity reached (three per account; 50 service-wide).',409);
  return json({ok:true});
 }
 if(sub==='monitor'&&method==='DELETE'){
  await write(db,'UPDATE qa_monitors SET enabled=0 WHERE project=? AND owner=?',projectId,owner);return json({ok:true});
 }
 const aiMatch=sub?.match(/^runs\/([a-z0-9-]+)\/(analyze|plan)$/);
 if(aiMatch&&method==='POST'){
  const run=await one(db,'SELECT * FROM qa_runs WHERE id=? AND project=? AND owner=?',aiMatch[1],projectId,owner);
  if(!run)fail('Journey run not found.',404);
  if(!run.report||run.status==='running')fail('Wait for a completed journey.',409);
  const b=await body(request);if(b.consent!==true)fail('Confirm sending this test evidence to your selected AI provider.',403);
  await limit('qa-analysis:'+owner,12,DAY);
  try{const config={provider:b.provider,model:b.model,key:b.key,run};return aiMatch[2]==='plan'?json({steps:await draftJourney({...config,objective:b.objective})}):json({analysis:await analyzeJourney(config)});}
  catch(e){if(e.status)throw e;fail('AI analysis could not be completed. Check your provider connection.',502)}
 }
 return json({error:'QA endpoint not found.'},404);
}
export async function deleteProjectQA(db,project,owner){
 await db.batch(['qa_runs','qa_suites','qa_monitor_runs','qa_monitors','qa_sites'].map(table=>q(db,'DELETE FROM '+table+' WHERE project=? AND owner=?',project,owner)));
}
