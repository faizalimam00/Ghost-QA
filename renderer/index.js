import puppeteer from '@cloudflare/puppeteer';
import {normalizeTarget, checkPublicHost} from '../frontend/edge/audit.js';
const schema = 'CREATE TABLE IF NOT EXISTS captures (scan TEXT PRIMARY KEY REFERENCES scans(id) ON DELETE CASCADE, owner TEXT NOT NULL, expires INTEGER NOT NULL, jpeg BLOB NOT NULL)';
async function prepare(db){
 await db.batch([schema,'CREATE TABLE IF NOT EXISTS visual_reports (scan TEXT PRIMARY KEY REFERENCES captures(scan) ON DELETE CASCADE, split INTEGER NOT NULL, report TEXT NOT NULL)','CREATE INDEX IF NOT EXISTS capture_expiry ON captures(expires)','CREATE INDEX IF NOT EXISTS capture_owner ON captures(owner)'].map(s=>db.prepare(s)));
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
   const site=normalizeTarget(JSON.parse(row.data).pages?.[0]?.url || JSON.parse(row.data).target_url);
   await checkPublicHost(site.hostname);
   await prepare(db);
   const now=Date.now();
   await db.prepare('DELETE FROM captures WHERE scan=? AND expires<=?').bind(id,now).run();
   const used=await db.prepare('SELECT COALESCE(SUM(length(jpeg)),0) n FROM captures WHERE owner=? AND expires>?').bind(owner,now).first();
   if(used.n>=10000000)return Response.json({error:'10 MB storage limit reached.'},{status:409});
   let browser,stage='launch';
   try{
     browser=await puppeteer.launch(env.BROWSER);
     const page=await browser.newPage();
     await page.setViewport({width:1280,height:800,deviceScaleFactor:1});
     await page.setRequestInterception(true);
     // Persist counts only. Keep console text, stack traces and request URLs out of reports.
     const runtime={exceptions:0,consoleErrors:0,requests:0,blocked:0,failed:0,httpErrors:0};
     const permitted=new WeakSet();
     page.on('pageerror',()=>runtime.exceptions++);
     page.on('console',message=>{if(message.type()==='error')runtime.consoleErrors++});
     page.on('requestfailed',request=>{if(permitted.has(request))runtime.failed++});
     page.on('response',response=>{if(permitted.has(response.request())&&response.status()>=400)runtime.httpErrors++});
     page.on('request',r=>{
       let ok=false;
       try{const url=normalizeTarget(r.url());ok=url.origin===site.origin&&r.method()==='GET'&&(!r.isNavigationRequest()||r.frame()===page.mainFrame());}catch{}
       if(ok){runtime.requests++;permitted.add(r)}else runtime.blocked++;
       (ok?r.continue():r.abort()).catch(()=>{});
     });
     stage='desktop navigation';
       const response=await page.goto(site.href,{waitUntil:'domcontentloaded',timeout:8500});
     if(!response?.ok()||new URL(page.url()).origin!==site.origin)throw Error('Navigation failed');
     await page.waitForNetworkIdle({idleTime:350,timeout:1500}).catch(()=>{});
     async function inspect(mobile){
       if(mobile){
         stage='responsive resize';
         await page.setViewport({width:390,height:844,deviceScaleFactor:1});
         await page.waitForNetworkIdle({idleTime:500,timeout:1800}).catch(()=>{});
       }
       stage=mobile?'mobile measurements':'desktop measurements';
       const metrics=await page.evaluate(()=>{
         const root=document.documentElement,w=innerWidth,h=innerHeight;
         const checks=[];
         // Avoid Wrangler injecting a Worker-only __name helper into the browser callback.
         const [add]=[(name,pass,detail,fix,r)=>{
           const rect=r && {left:100*r.left/w,top:100*r.top/h,width:100*r.width/w,height:100*r.height/h};
           checks.push({name,pass,detail,fix,rect});
         }];
         const meta=document.querySelector('meta[name="viewport" i]')?.content||'';
         add('Responsive viewport',/width\s*=\s*device-width/i.test(meta),meta.slice(0,120)||'Missing viewport tag','Set width=device-width, initial-scale=1.');
         const extra=Math.max(0,root.scrollWidth-root.clientWidth);
         add('Page width',extra<=1,extra+' px horizontal overflow','Constrain wide content and allow flex items to shrink.');
         const groups=[
           ['Control size','button,a[href],input:not([type=hidden]),select,[role=button]',(el,r)=>r.width<24||r.height<24,'Review controls below 24 × 24 CSS pixels and their spacing.'],
           ['Text size','p,li,label,h1,h2,h3,button',el=>el.textContent.trim()&&parseFloat(getComputedStyle(el).fontSize)<14,'Review text below 14 CSS pixels.'],
           ['Image descriptions','img',el=>!el.hasAttribute('alt'),'Add meaningful alt text or empty alt for decorative images.']
         ];
         for(const [name,selector,test,fix] of groups){
           let total=0,count=0,first;
           for(const el of Array.from(document.querySelectorAll(selector)).slice(0,500)){
             const r=el.getBoundingClientRect();
             if(!r.width||!r.height||r.bottom<=0||r.right<=0||r.left>=w||r.top>=h||getComputedStyle(el).visibility==='hidden')continue;
             total++;
             if(test(el,r)){count++;first??=r}
           }
           if(total)add(name,!count,count+' of '+total+' visible elements flagged',fix,first);
         }
         const nav=performance.getEntriesByType('navigation')[0];
         const controls=Array.from(document.querySelectorAll('button,[role="button"]')).filter(el=>el.getClientRects().length>0);
         const disabled=controls.filter(el=>el.matches(':disabled,[aria-disabled="true"]')).length;
         const unnamed=controls.filter(el=>!el.textContent.trim()&&!el.getAttribute('aria-label')&&!el.getAttribute('aria-labelledby')&&!el.getAttribute('title')&&!el.querySelector('img[alt],svg title')).length;
         if(controls.length)add('Button names',unnamed===0,unnamed+' of '+controls.length+' visible buttons lack a detected name','Verify the accessibility tree and label unnamed controls.');
         const enabledOnscreen=controls.filter(el=>{
           const rect=el.getBoundingClientRect();
           return !el.matches(':disabled,[aria-disabled="true"]') && rect.width>0 && rect.height>0 && rect.left>=0 && rect.top>=0 && rect.right<=w && rect.bottom<=h;
         });
         const covered=enabledOnscreen.filter(el=>{
           const rect=el.getBoundingClientRect();
           const target=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
           return !target || !el.contains(target);
         });
         if(enabledOnscreen.length)add('Button pointer targets',covered.length===0,covered.length+' of '+enabledOnscreen.length+' enabled on-screen buttons miss the center hit test','Inspect overlapping layers, pointer-events and overlays. Retest the intended interaction at this viewport.',covered[0]?.getBoundingClientRect());
         const buttons={visible:controls.length,disabled,unnamed};
         return {buttons,checks,dom:Math.round(nav?.domContentLoadedEventEnd||0),width:w,height:h};
       });
       stage=mobile?'mobile screenshot':'desktop screenshot';
       const bytes=await page.screenshot({type:'jpeg',quality:65,fullPage:false});

       return {metrics,bytes};
     }
     const desktop=await inspect(false);
     const mobile=await inspect(true);
     const jpeg=new Uint8Array(desktop.bytes.length+mobile.bytes.length);
     jpeg.set(desktop.bytes);jpeg.set(mobile.bytes,desktop.bytes.length);
     const report=JSON.stringify({desktop:desktop.metrics,mobile:mobile.metrics,runtime});
     stage='saving screenshots';
     const expires=Date.now()+4*86400000;
     // A single SQLite statement serializes the quota check with the write.
     const [result]=await db.batch([db.prepare(`INSERT OR IGNORE INTO captures(scan,owner,expires,jpeg)
       SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM scans WHERE id=? AND user_id=?)
       AND (SELECT COALESCE(SUM(length(jpeg)),0) FROM captures WHERE owner=? AND expires>?) + ? <= 10000000`)
       .bind(id,owner,expires,jpeg.buffer.slice(jpeg.byteOffset,jpeg.byteOffset+jpeg.byteLength),id,owner,owner,Date.now(),jpeg.byteLength),
       db.prepare('INSERT OR IGNORE INTO visual_reports(scan,split,report) SELECT scan,?,? FROM captures WHERE scan=? AND owner=? AND expires=?')
         .bind(desktop.bytes.length,report,id,owner,expires)]);
     return result.meta.changes?Response.json({expires,bytes:jpeg.byteLength}):Response.json({error:'Capture already exists or 10 MB limit reached.'},{status:409});
   }catch{return Response.json({error:'Capture failed during '+stage+'. Try again later.'},{status:503});}
   finally{if(browser)await browser.close().catch(()=>{});}
 }
};
