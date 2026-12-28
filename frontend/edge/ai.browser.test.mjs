import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,resolve,extname} from 'node:path';
const dist=resolve(import.meta.dirname,'../dist');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
test('AI workspace lists provider models and analyzes selected scan; clears key and handles mobile',async t=>{
 const server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,'http://localhost').pathname;
   if(path.startsWith('/api/v1/')){
    res.setHeader('content-type','application/json');
    if(path.endsWith('/auth/session'))return res.end(JSON.stringify({authenticated:true,user:{id:'a',name:'Fixture',email:'fixture@example.com',role:'user'},capabilities:{http_audit:true}}));
    if(path.endsWith('/scans'))return res.end(JSON.stringify({scans:[{id:'scan-a',target_url:'https://example.com/',created_at:'2026-01-01T12:00:00Z',status:'completed',mode:'deep',authenticated_mode:false,pages_tested:4,issues_count:3}]}));
    if(path.endsWith('/system'))return res.end(JSON.stringify({prompt:'Fixture read-only prompt'}));
    if(path.endsWith('/models')||path.endsWith('/ai-analysis')){
      let raw='';for await(const chunk of req)raw+=chunk;const b=JSON.parse(raw);
      assert.equal(b.key,'fixture-key-123');assert.equal(b.provider,'openai');
      if(path.endsWith('/models'))return res.end(JSON.stringify({models:[{id:'chat-one',name:'Chat One'},{id:'chat-two',name:'Chat Two'}],truncated:false}));
      assert.equal(b.model,'chat-two');assert.equal(b.consent,true);
      return res.end(JSON.stringify({analysis:'Fixture prioritized findings'}));
    }
    res.statusCode=404;return res.end('{}');
   }
   const file=path.startsWith('/assets/')?join(dist,path):join(dist,'index.html');
   res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file));
  }catch(e){res.statusCode=500;res.end(JSON.stringify({error:'Fixture request failed'}));}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await page.goto('http://127.0.0.1:'+server.address().port+'/app/ai?scan=scan-a');
 await page.getByLabel('Provider API key',{exact:true}).fill('fixture-key-123');
 await page.getByRole('button',{name:'Check models'}).click();
 await page.getByText('2 models returned by OpenAI.',{exact:false}).waitFor();
 const model=page.getByLabel('Model ID',{exact:true});await model.fill('Chat Two');
 await page.getByRole('option',{name:/Chat Two/}).click();
 assert.equal(await model.inputValue(),'chat-two');
 await page.getByRole('checkbox',{name:/Send this scan/}).check();
 await page.getByRole('button',{name:'Analyze website'}).click();
 await page.getByText('Fixture prioritized findings',{exact:true}).waitFor();
 assert.equal(await page.getByLabel('Provider API key',{exact:true}).inputValue(),'');
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 await page.getByRole('button',{name:/Groq/}).click();
 assert.equal(await model.inputValue(),'');
 assert.equal(await page.getByRole('button',{name:'Check models'}).isDisabled(),true);
});
