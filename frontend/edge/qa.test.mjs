import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handle} from './api.js';
import {safePath,validateSteps,canRequest,verifySite,monitorProbe,runDueMonitors,analyzeJourney,draftJourney,DAY} from './qa.js';
import {journeyStatus,runSteps} from '../../renderer/journey.js';
const sqlite=new DatabaseSync(':memory:');
const db={prepare(sql){return {bind(...args){return {bind(){return this},first:async()=>sqlite.prepare(sql).get(...args),all:async()=>({results:sqlite.prepare(sql).all(...args)}),run:async()=>({meta:sqlite.prepare(sql).run(...args)})};}};},batch:async stmts=>Promise.all(stmts.map(s=>s.bind().run()))};
const env={GHOSTQA_DB:db},ctx={waitUntil(){}};
const origin='https://qa.example.com',app='https://ghostqa.pages.dev';
const steps=[{action:'visit',path:'/'},{action:'visible',selector:'#menu'},{action:'no-errors'}];
async function req(path,method='GET',data,token){
 return handle(new Request(app+'/api/v1'+path,{method,headers:{origin:app,'content-type':'application/json','CF-Connecting-IP':'192.0.2.3',...(token?{authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})}),env,ctx);
}
test('journey plan rejects external, private-action, query and unasserted clicks',()=>{
 for(const s of ['//other.example.com','/logout','/checkout','/a/../b','/foo%2fbar','/?a=b','/\\internal'])assert.throws(()=>safePath(s));
 assert.equal(validateSteps(steps).length,3);
 assert.throws(()=>validateSteps([{action:'visit',path:'/'},{action:'click',selector:'#submit'}]));
 assert.throws(()=>validateSteps([{action:'visit',path:'/'},{action:'eval',code:'anything'}]));
 assert.equal(canRequest(origin+'/styles.css?v=3',origin,'GET',false),true);
 for(const [url,method,nav] of [[origin+'/delete','GET',false],[origin+'/api','POST',false],['https://external.example.com/a','GET',false],[origin+'/?x=1','GET',true]])assert.equal(canRequest(url,origin,method,nav),false);
});
test('verification exact token, no redirects, bounded body',async()=>{
 const dns=async()=>{};
 const fetcher=async(url,init)=>{assert.equal(url,origin+'/.well-known/ghostqa-verification.txt');assert.equal(init.redirect,'manual');return new Response('token\n')};
 assert.equal(await verifySite(origin,'token',fetcher,dns),true);
 assert.equal(await verifySite(origin,'wrong',fetcher,dns),false);
 assert.equal(await verifySite(origin,'x',async()=>new Response('x'.repeat(129)),dns),false);
 assert.equal(await verifySite(origin,'x',async()=>Response.redirect(origin+'/other'),dns),false);
 assert.equal(await verifySite(origin,'x',async()=>{throw Error('must not fetch')},async()=>{throw Error('private DNS')}),false);
});
test('authenticated lab, verification, suite execution, AI isolation and monitor schedule',async t=>{
 const a=await (await req('/auth/register','POST',{name:'Alpha',email:'qa-a@example.com',password:'test-password-1234'})).json(),b=await (await req('/auth/register','POST',{name:'Beta',email:'qa-b@example.com',password:'test-password-1234'})).json();
 const project=(await (await req('/projects','POST',{name:'Site',base_url:origin},a.access_token)).json()).project;
 const base='/qa/projects/'+project.id,token=a.access_token;
 assert.equal((await req(base,'GET',undefined,b.access_token)).status,404);
 assert.equal((await req(base,'GET')).status,401);
 const challenge=(await (await req(base+'/challenge','POST',{},token)).json()).site.challenge;
 const suite=(await (await req(base+'/suites','POST',{name:'Menu',device:'mobile',steps},token)).json()).id;
 assert.equal((await req(base+'/monitor','POST',{path:'/',authorized_confirmed:true},token)).status,403);
 assert.equal((await req(base+'/suites/'+suite+'/run','POST',{authorized_confirmed:true},token)).status,503);
 const original=global.fetch;let providerCalls=0;
 t.after(()=>{global.fetch=original;delete env.RENDERER;ctx.waitUntil=()=>{}});
 global.fetch=async (url,init)=>{
  if(String(url).includes('dns-query'))return Response.json({Status:0,Answer:[{type:1,data:'93.184.216.34'}]});
  if(String(url).endsWith('ghostqa-verification.txt'))return new Response(challenge);
  assert.equal(url,'https://api.openai.com/v1/chat/completions');assert.equal(init.redirect,'error');providerCalls++;return Response.json({choices:[{message:{content:'Review observed results'}}]});
 };
 assert.equal((await req(base+'/verify','POST',{},token)).status,200);
 let job;
 ctx.waitUntil=p=>{job=p};
 env.RENDERER={fetch:async (url,{body})=>{assert.match(url,/\/journey$/);const input=JSON.parse(body);sqlite.prepare("UPDATE qa_runs SET status='passed',finished=?,report=? WHERE id=? AND owner=?").run(Date.now(),JSON.stringify({status:'passed',steps:[{index:1,status:'pass'}],limitations:'Read-only'}),input.id,input.owner);return Response.json({ok:true})}};
 assert.equal((await req(base+'/suites/'+suite+'/run','POST',{authorized_confirmed:false},token)).status,403);
 const run=(await (await req(base+'/suites/'+suite+'/run','POST',{authorized_confirmed:true},token)).json()).id;await job;
 assert.equal((await (await req(base,'GET',undefined,token)).json()).runs[0].status,'passed');
 assert.equal((await req(base+'/runs/'+run+'/analyze','POST',{provider:'openai',key:'secret-key-test',model:'model',consent:false},token)).status,403);
 assert.equal((await req(base+'/runs/'+run+'/analyze','POST',{provider:'openai',key:'secret-key-test',model:'model',consent:true},b.access_token)).status,404);
 const ai=await req(base+'/runs/'+run+'/analyze','POST',{provider:'openai',key:'secret-key-test',model:'model',consent:true},token);
 assert.equal(ai.status,200);assert.equal(providerCalls,1);assert.equal((await ai.json()).analysis,'Review observed results');
 assert(!JSON.stringify(sqlite.prepare('SELECT * FROM qa_runs').all()).includes('secret-key-test'));
 assert.equal((await req(base+'/monitor','POST',{path:'/',authorized_confirmed:true},token)).status,200);
 let checks=0;
 await runDueMonitors(db,3,async()=>true,async()=>{checks++;return {status:'up',http:200,ms:44,detail:'Fixture'}});
 await runDueMonitors(db,3,async()=>true,async()=>{checks++;return {status:'up',http:200,ms:44,detail:'Fixture'}});
 assert.equal(checks,1);
 const state=await (await req(base,'GET',undefined,token)).json();
 assert.equal(state.history[0].http,200);assert(state.monitor.next_at>Date.now()+DAY-10000);
 await req(base+'/monitor','DELETE',undefined,token);
 sqlite.prepare('UPDATE qa_monitors SET next_at=0').run();
 await runDueMonitors(db,3,async()=>true,async()=>{checks++;return {status:'up',http:200,ms:44,detail:'Fixture'}});
 assert.equal(checks,1);
 assert.equal((await req('/projects/'+project.id,'DELETE',undefined,token)).status,200);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM qa_runs').get().n,0);
});
test('monitor reports redirect, timeout and successful response distinctly',async()=>{
 assert.equal((await monitorProbe(origin,'/',async()=>Response.redirect(origin+'/about'))).status,'redirect');
 assert.equal((await monitorProbe(origin,'/',async()=>new Response('',{status:503}))).status,'down');
 assert.equal((await monitorProbe(origin,'/',async()=>{throw Error('timeout')})).status,'unknown');
});
test('AI rejects unapproved provider and malformed credentials',async()=>{
 for(const provider of ['https://external.example.com','constructor','__proto__'])await assert.rejects(analyzeJourney({provider,model:'model',key:'secret-test',run:{steps:'[]',report:'{}'}},async()=>{throw Error('must not fetch')}),/supported provider/);
});
test('runner short circuits failed assertions and marks missing evidence',async()=>{
 const page={goto:async()=>({status:()=>200}),url:()=>origin+'/',waitForSelector:async()=>{},evaluate:async()=>({ok:false,detail:'No matching element.'})};
 const runtime={exceptions:0,consoleErrors:0,failed:0,httpErrors:0,blocked:0,blockedWrites:0,blockedNavigations:0};
 const result=await runSteps(page,origin,steps,runtime);
 assert.equal(result.status,'failed');assert.equal(result.steps.length,2);assert.equal(result.total,3);
 assert.equal(journeyStatus([{status:'pass'}],2),'inconclusive');
 assert.equal(journeyStatus([{status:'pass'},{status:'pass'}],2),'passed');
});

test('AI planning keeps only observed paths and selectors, rejects fabricated actions',async()=>{
 const run={name:'Nav',steps:JSON.stringify(steps),report:JSON.stringify({steps:[],observed_path:'/',inventory:[{selector:'#nav-panel',kind:'visible'}]})};
 const config={provider:'openai',model:'model',key:'secret-test',run,objective:'Check navigation'};
 const output=plan=>async()=>Response.json({choices:[{message:{content:JSON.stringify(plan)}}]});
 const valid=[{action:'visit',path:'/'},{action:'visible',selector:'#nav-panel'}];
 assert.deepEqual(await draftJourney(config,output(valid)),valid);
 await assert.rejects(draftJourney(config,output([{action:'visit',path:'/invented'},{action:'visible',selector:'#nav-panel'}])),/unobserved/);
 await assert.rejects(draftJourney(config,output([{action:'visit',path:'/'},{action:'click',selector:'#nav-panel'}])),/invalid or unsupported/);
});
