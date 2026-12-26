// Optional real-browser fixture: requires Playwright and a local Chromium executable.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {runSteps} from './journey.js';
import {canRequest} from '../frontend/edge/qa.js';
const origin='https://qa.example.com';
const fixture='<html><body><button type="button" id="menu" onclick="document.getElementById(\'navigation\').hidden=false">Menu</button><nav id="navigation" hidden>Browse products</nav><form id="contact"><input required id="email" type="email"><button id="send">Send</button></form><button type="button" id="write" onclick="fetch(\'/api/write\',{method:\'POST\'}).catch(()=>{})">Write</button><p id="state">Ready</p></body></html>';
for(const device of ['desktop','mobile'])test('actual Chromium fixture: '+device,async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:device==='mobile'?{width:390,height:844}:{width:1280,height:800}});
  const runtime={exceptions:0,consoleErrors:0,failed:0,httpErrors:0,blocked:0,blockedWrites:0,blockedNavigations:0};
  page.on('pageerror',()=>runtime.exceptions++);
  await page.route('**/*',async route=>{
   const r=route.request();
   if(!canRequest(r.url(),origin,r.method(),r.isNavigationRequest())){runtime.blocked++;if(!['GET','HEAD'].includes(r.method()))runtime.blockedWrites++;await route.abort();return;}
   await route.fulfill({status:200,contentType:'text/html',body:fixture});
  });
  const result=await runSteps(page,origin,[{action:'visit',path:'/'},{action:'click',selector:'#menu'},{action:'text',selector:'#navigation',text:'Browse products'},{action:'invalid',selector:'#contact'}],runtime);
  assert.equal(result.status,'passed',JSON.stringify(result));assert.equal(result.steps.length,4);
  const broken=await runSteps(page,origin,[{action:'visit',path:'/'},{action:'visible',selector:'#missing'}],runtime);
  assert.equal(broken.status,'failed');
  const blocked=await runSteps(page,origin,[{action:'visit',path:'/'},{action:'click',selector:'#write'},{action:'visible',selector:'#state'}],runtime);
  assert.equal(blocked.status,'inconclusive');assert(runtime.blockedWrites>0);
  const prevented=await runSteps(page,origin,[{action:'visit',path:'/'},{action:'click',selector:'#send'},{action:'visible',selector:'#state'}],runtime);
  assert.equal(prevented.status,'failed');
 }finally{await browser.close()}
});
