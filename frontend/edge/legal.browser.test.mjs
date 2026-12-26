import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,join,extname} from 'node:path';
const dist=resolve(import.meta.dirname,'../dist');
const policies=['privacy-policy','terms-and-conditions','refund-policy'];
const labels=['Privacy Policy','Terms and Conditions','Refund and Cancellation Policy'];
test('public legal pages are responsive, readable and cross-linked',async t=>{
 const server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,'http://localhost').pathname.slice(1);
   const file=join(dist,policies.includes(path)?path+'.html':path);
   const type=extname(file);
   res.setHeader('content-type',type==='.html'?'text/html':type==='.css'?'text/css':'application/octet-stream');
   res.end(await readFile(file));
  }catch{res.statusCode=404;res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [i,policy] of policies.entries()){
  const result=await page.goto(origin+'/'+policy);
  assert.equal(result.status(),200);
  assert.equal(await page.locator('h1').innerText(),labels[i]);
  assert.equal(await page.locator('nav.related a[aria-current="page"]').getAttribute('href'),'/'+policy);
  assert.equal(await page.locator('nav.related a').count(),3);
  assert.equal(await page.locator('a[href="mailto:faizalimam001@gmail.com"]').count()>=2,true);
  assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('nav.toc a')).every(a=>document.querySelector(a.hash))),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  for(const width of [390,320]){
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,policy+' overflow at '+width);
  }
  await page.setViewportSize({width:1440,height:900});
  await page.locator('nav.related a').nth((i+1)%3).click();
  assert.equal(new URL(page.url()).pathname,'/'+policies[(i+1)%3]);
 }
});
