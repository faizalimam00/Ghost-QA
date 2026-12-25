import puppeteer from '@cloudflare/puppeteer';
import {normalizeTarget, checkPublicHost} from '../frontend/edge/audit.js';
const schema = 'CREATE TABLE IF NOT EXISTS captures (scan TEXT PRIMARY KEY REFERENCES scans(id) ON DELETE CASCADE, owner TEXT NOT NULL, expires INTEGER NOT NULL, jpeg BLOB NOT NULL)';
async function prepare(db){
 await db.batch([schema,'CREATE INDEX IF NOT EXISTS capture_expiry ON captures(expires)','CREATE INDEX IF NOT EXISTS capture_owner ON captures(owner)'].map(s=>db.prepare(s)));
}
export default {
 async scheduled(_,env){
   await prepare(env.DB);
   await env.DB.prepare('DELETE FROM captures WHERE expires<=?').bind(Date.now()).run();
 },
 async fetch(req,env){
   // Private service binding only. The Pages Function supplies a previously authorized scan ID.
   if(req.method!=='POST')return new Response(null,{status:405});
   const {id,owner}=await req.json(),db=env.DB;
   const row=await db.prepare("SELECT data FROM scans WHERE id=? AND user_id=? AND json_extract(data,'$.status')='completed'").bind(id,owner).first();
   if(!row)return new Response(null,{status:404});
   const site=normalizeTarget(JSON.parse(row.data).target_url);
   await checkPublicHost(site.hostname);
   await prepare(db);
   const now=Date.now();
   const used=await db.prepare('SELECT COALESCE(SUM(length(jpeg)),0) n FROM captures WHERE owner=? AND expires>?').bind(owner,now).first();
   if(used.n>=10000000)return Response.json({error:'10 MB storage limit reached.'},{status:409});
   let browser;
   try{
     browser=await puppeteer.launch(env.BROWSER);
     const page=await browser.newPage();
     await page.setViewport({width:1280,height:800,deviceScaleFactor:1});
     await page.setRequestInterception(true);
     page.on('request',r=>{
       let ok=false;
       try{const url=normalizeTarget(r.url());ok=url.origin===site.origin&&r.method()==='GET'&&(!r.isNavigationRequest()||r.frame()===page.mainFrame());}catch{}
       (ok?r.continue():r.abort()).catch(()=>{});
     });
     const response=await page.goto(site.href,{waitUntil:'domcontentloaded',timeout:11000});
     if(!response?.ok()||new URL(page.url()).origin!==site.origin)throw Error('Navigation failed');
     await page.waitForNetworkIdle({idleTime:400,timeout:2200}).catch(()=>{});
     const jpeg=await page.screenshot({type:'jpeg',quality:65,fullPage:false});
     const expires=Date.now()+4*86400000;
     // A single SQLite statement serializes the quota check with the write.
     const result=await db.prepare(`INSERT OR IGNORE INTO captures(scan,owner,expires,jpeg)
       SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM scans WHERE id=? AND user_id=?)
       AND (SELECT COALESCE(SUM(length(jpeg)),0) FROM captures WHERE owner=? AND expires>?) + ? <= 10000000`)
       .bind(id,owner,expires,jpeg.buffer.slice(jpeg.byteOffset,jpeg.byteOffset+jpeg.byteLength),id,owner,owner,Date.now(),jpeg.byteLength).run();
     return result.meta.changes?Response.json({expires,bytes:jpeg.byteLength}):Response.json({error:'Capture already exists or 10 MB limit reached.'},{status:409});
   }catch{return Response.json({error:'Browser unavailable or page could not be rendered. Try again later.'},{status:503});}
   finally{if(browser)await browser.close().catch(()=>{});}
 }
};
