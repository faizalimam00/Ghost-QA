import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,resolve,extname} from 'node:path';
const dist=resolve(import.meta.dirname,'../dist');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
test('discovery toolkit selects crawlers and downloads responsive generated files',async t=>{
 const server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,'http://localhost').pathname;
   if(path==='/api/v1/auth/session'){res.setHeader('content-type','application/json');res.end(JSON.stringify({authenticated:false,user:null,capabilities:{http_audit:true}}));return;}
   const file=path.startsWith('/assets/')?join(dist,path):path==='/robots'?join(dist,'index.html'):join(dist,path);
   const data=await readFile(file);res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(data);
  }catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await page.goto('http://127.0.0.1:'+server.address().port+'/robots');
 await page.getByLabel('Website URL').fill('https://example.com');
 await page.getByRole('button',{name:'AI crawlers'}).click();
 await page.getByRole('checkbox',{name:'Block OpenAI training'}).check();
 assert.match(await page.locator('.robot-preview-code').innerText(),/User-agent: GPTBot\nDisallow: \//);
 await page.getByRole('checkbox',{name:'Block OpenAI training'}).uncheck();
 assert.doesNotMatch(await page.locator('.robot-preview-code').innerText(),/GPTBot/);
 await page.getByRole('button',{name:'Block common AI training crawlers'}).click();
 assert.match(await page.locator('.robot-preview-code').innerText(),/User-agent: Google-Extended/);
 assert.doesNotMatch(await page.locator('.robot-preview-code').innerText(),/OAI-SearchBot/);
 await page.getByRole('checkbox',{name:'/drafts/',exact:true}).check();
 assert.match(await page.locator('.robot-preview-code').innerText(),/Disallow: \/drafts\//);
 await page.getByRole('tab',{name:'sitemap.xml'}).click();
 assert.match(await page.locator('.robot-preview-code').innerText(),/<loc>https:\/\/example.com\/<\/loc>/);
 const downloadPromise=page.waitForEvent('download');await page.getByRole('link',{name:'Download',exact:true}).click();
 const download=await downloadPromise;assert.equal(download.suggestedFilename(),'sitemap.xml');
 await page.getByRole('tab',{name:'llms.txt'}).click();
 assert.match(await page.locator('.robot-preview-code').innerText(),/# example.com/);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 await page.getByRole('button',{name:'Reset rules'}).click();
 await page.getByRole('tab',{name:'robots.txt'}).click();
 assert.doesNotMatch(await page.locator('.robot-preview-code').innerText(),/GPTBot|\/drafts\//);
});
