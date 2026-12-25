import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handle} from './api.js';
import {normalizeTarget,seoChecks} from './audit.js';
const sqlite=new DatabaseSync(':memory:');
const db={prepare(sql){return {bind(...args){return {first:async()=>sqlite.prepare(sql).get(...args),all:async()=>({results:sqlite.prepare(sql).all(...args)}),run:async()=>sqlite.prepare(sql).run(...args)};}};},batch:async stmts=>Promise.all(stmts.map(s=>s.bind().run()))};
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
