import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,resolve,extname} from 'node:path';
const dist=resolve(import.meta.dirname,'../dist');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
test('landing capabilities, mobile navigation and reduced motion',async t=>{
 const server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,'http://localhost').pathname;
   if(path==='/api/v1/auth/session'){res.setHeader('content-type','application/json');res.end(JSON.stringify({authenticated:false,user:null,capabilities:{http_audit:true}}));return;}
   const file=path==='/'||path==='/register'?join(dist,'index.html'):path==='/pricing'?join(dist,'pricing.html'):join(dist,path);
   const data=await readFile(file);res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(data);
  }catch{res.statusCode=404;res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const origin='http://127.0.0.1:'+server.address().port;
 await page.goto(origin);
 await page.getByRole('button',{name:'Deep website scan'}).waitFor();
 assert.equal(await page.locator('h1').count(),1);
 assert.equal(await page.getByText('Inside a real scan.').count(),0);
 assert.equal(await page.locator('canvas').count(),0);
 assert.equal(await page.locator('.gLens img').evaluate(e=>getComputedStyle(e).animationName),'none');
 for(const [name,heading] of [['SEO & discovery','Make your site easier to discover.'],['Security & technology','Understand your exposed surface.'],['AI-powered analysis','Turn findings into a plan.'],['API & release comparison','Keep every release accountable.']]){
  const button=page.getByRole('button',{name,exact:true});await button.click();
  assert.equal(await button.getAttribute('aria-pressed'),'true');
  assert.equal(await page.getByRole('heading',{name:heading,exact:true}).count(),1);
 }
 for(const width of [768,390,320]){
  await page.setViewportSize({width,height:844});await page.evaluate(()=>scrollTo(0,0));
  if(width<=760){await page.getByRole('button',{name:'SEO & discovery',exact:true}).click();assert.equal(await page.locator('.gFeatureGrid > button.selected + #capability-detail').count(),1);await page.evaluate(()=>scrollTo(0,0));}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'overflow at '+width);
  const open=page.getByRole('button',{name:'Open menu'});await open.click();
  assert.equal(await page.getByRole('button',{name:'Close menu'}).getAttribute('aria-expanded'),'true');
  const nav=page.getByRole('navigation',{name:'Main',exact:true});await nav.getByRole('link',{name:'Product',exact:true}).waitFor();
  await page.keyboard.press('Escape');assert.equal(await open.getAttribute('aria-expanded'),'false');
  assert.equal(await open.evaluate(e=>e===document.activeElement),true);
  await open.click();await nav.getByRole('link',{name:'Product',exact:true}).click();assert.equal(await open.getAttribute('aria-expanded'),'false');
  assert.equal(new URL(page.url()).hash,'#product');
  await page.evaluate(()=>scrollTo(0,0));
  await open.click();await page.mouse.click(5,700);assert.equal(await open.getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('.gNav').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}),true);
 }
 // Motion-enabled desktop retains the original three.js tunnel and its
 // chapter navigation. Reduced motion above must not allocate a canvas.
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.setViewportSize({width:1440,height:900});await page.goto(origin);
 await page.locator('.gTrack.flying .gLens canvas').waitFor({state:'attached'});
 await page.getByRole('navigation',{name:'Tour chapters'}).getByRole('button',{name:'Search readiness'}).click();
 await page.locator('.gStage[data-scene="2"]').waitFor();
 await page.getByRole('button',{name:'Pause 3D animation'}).click();
 await page.locator('.gTrack:not(.flying)').waitFor();
 assert.equal(await page.locator('canvas').count(),0);
 await page.setViewportSize({width:390,height:844});await page.goto(origin);
 await page.locator('.gTrack.flying.compact .gLens canvas').waitFor({state:'attached'});
 await page.getByRole('button',{name:'Open menu'}).click();await page.getByRole('navigation',{name:'Main',exact:true}).getByRole('link',{name:'Why GhostQA'}).click();
 assert.equal(new URL(page.url()).hash,'#why');
 await page.evaluate(()=>scrollTo(0,0));
 await page.locator('.gStage[data-scene="0"]').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.getByLabel('Website URL').fill('https://example.com/');await page.getByRole('button',{name:'Start audit'}).click();await page.waitForURL('**/register');
 await page.goto(origin+'/pricing');
 await page.getByRole('heading',{name:'Starter',exact:true}).waitFor();
 for(const price of ['₹199','₹399','₹1,999'])assert.equal(await page.getByText(price,{exact:true}).count(),1);
 for(const plan of ['Starter','Pro','Unlimited']){
  const href=await page.getByRole('link',{name:'Request '+plan,exact:true}).getAttribute('href');
  assert.match(href,/^mailto:faizalimam001@gmail\.com\?subject=/);
 }
 for(const width of [320,1440]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}
 assert.deepEqual(errors,[]);
});
