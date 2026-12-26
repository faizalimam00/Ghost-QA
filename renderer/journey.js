import {canRequest,safePath,validateSteps} from '../frontend/edge/qa.js';
export function journeyStatus(results,total){
 if(results.some(s=>s.status==='fail'))return 'failed';
 if(results.length!==total||results.some(s=>s.status!=='pass'))return 'inconclusive';
 return 'passed';
}
export async function runSteps(page,origin,rawSteps,runtime,clock=Date.now){
 const steps=validateSteps(rawSteps),results=[],start=clock();
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 for(let i=0;i<steps.length;i++){
  const step=steps[i],begin=clock();let status='pass',detail='';
  if(clock()-start>22000){results.push({index:i+1,action:step.action,status:'unchecked',detail:'Journey time budget reached.',ms:0});break;}
  try{
   if(step.action==='visit'){
    const response=await page.goto(new URL(safePath(step.path),origin).href,{waitUntil:'domcontentloaded',timeout:6000});
    const code=response?.status();
    if(!code||code<200||code>=300||new URL(page.url()).origin!==origin){status='fail';detail='Unexpected navigation response (HTTP '+(code||'unknown')+').';}
    else {detail='Navigation returned HTTP '+code+'.';await pause(350);}
   }else if(step.action==='path'){
    const u=new URL(page.url());status=u.origin===origin&&u.pathname===step.path?'pass':'fail';detail=status==='pass'?'Expected path observed.':'Expected path not observed.';
   }else if(step.action==='no-errors'){
    status=runtime.exceptions||runtime.failed||runtime.httpErrors?'fail':runtime.blocked?'unchecked':runtime.consoleErrors?'fail':'pass';
    detail=runtime.exceptions+' page exceptions, '+(runtime.consoleErrors||0)+' console errors, '+runtime.failed+' failed requests, '+runtime.httpErrors+' HTTP errors, '+runtime.blocked+' blocked requests.';
   }else{
    await page.waitForSelector(step.selector,{timeout:2500}).catch(()=>{});
    const found=await page.evaluate(({selector,action,text,origin})=>{
     const matches=document.querySelectorAll(selector);
     if(matches.length!==1)return {ok:false,detail:matches.length===0?'No matching element.':'Selector matched multiple elements.'};
     const el=matches[0],rect=el.getBoundingClientRect(),css=getComputedStyle(el);
     if(!rect.width||!rect.height||css.visibility==='hidden'||css.display==='none')return {ok:false,detail:'Element is not visible.'};
     if(action==='visible')return {ok:true,detail:'One visible element observed.'};
     if(action==='text')return {ok:(el.innerText||el.textContent||'').includes(text),detail:'Expected visible text comparison.'};
     if(action==='invalid'){
      const fields=el.matches('form')?Array.from(el.elements):[el];
      const candidates=fields.filter(f=>f.willValidate&&f.validity);
      return {ok:candidates.some(f=>!f.validity.valid),detail:candidates.length?'Native validity state checked without submission.':'No native validation fields found.'};
     }
     if(action==='click'){
      if(el.matches(':disabled,[aria-disabled=true]')||el.closest('form'))return {ok:false,detail:'Disabled or form-contained action is not permitted.'};
      if(el.matches('a[href]')){
       const u=new URL(el.href,location.href);
       const dangerous=/(?:^|\/)(?:logout|signout|delete|remove|checkout|purchase|payment|billing|admin|auth|reset|unsubscribe)(?:\/|$)/i;
       if(u.origin!==origin||u.search||dangerous.test(decodeURIComponent(u.pathname))||(el.target&&el.target!=='_self')||el.hasAttribute('download'))return {ok:false,detail:'External, sensitive or download navigation is not permitted.'};
      }else if(!el.matches('button[type=button],button:not([type]),[role=button]')||el.matches('input,textarea,select'))return {ok:false,detail:'Only explicit non-form UI buttons and same-origin links may be clicked.'};
      return {ok:true,detail:'Permitted UI control located.'};
     }
     return {ok:false,detail:'Unknown action.'};
    },{selector:step.selector,action:step.action,text:step.text,origin});
    status=found.ok?'pass':'fail';detail=found.detail;
    if(found.ok&&step.action==='click'){await page.click(step.selector);await pause(350);detail='Browser click dispatched; the next assertion verifies its result.';}
   }
   if(!canRequest(page.url(),origin,'GET',true)){status='unchecked';detail='Browser left the permitted public path.';}
  }catch{status='fail';detail='Step could not be completed within the permitted browser session.';}
  results.push({index:i+1,action:step.action,status,detail,ms:clock()-begin});
  if(status!=='pass')break;
 }
 // A blocked write attempt must never be described as a successful journey.
 const status=runtime.blockedWrites||runtime.blockedNavigations?journeyStatus(results,steps.length)==='failed'?'failed':'inconclusive':journeyStatus(results,steps.length);
 let inventory=[],observed_path=null;
 // Stable identifiers only, never element values, page text or screenshots.
 try{
  const current=new URL(page.url());
  if(current.origin===origin){
   observed_path=safePath(current.pathname);
   const sample=await page.evaluate(()=>{
    const out=[];
    for(const el of document.querySelectorAll('[id],[data-testid]')){
     if(out.length>=30)break;
     const r=el.getBoundingClientRect();if(!r.width||!r.height||getComputedStyle(el).visibility==='hidden')continue;
     const id=el.id,test=el.getAttribute('data-testid');
     const selector=/^[A-Za-z_][A-Za-z0-9_-]{0,50}$/.test(id)?'#'+id:/^[A-Za-z_][A-Za-z0-9_-]{0,50}$/.test(test||'')?'[data-testid="'+test+'"]':'';
     if(!selector||document.querySelectorAll(selector).length!==1||out.some(x=>x.selector===selector))continue;
     const kind=el.matches('a[href],button,[role=button]')&&!el.closest('form')?'control':el.matches('form,input,textarea,select')?'validation':'visible';
     out.push({selector,kind});
    }
    return out;
   });
   if(Array.isArray(sample))inventory=sample.slice(0,30);
  }
 }catch{}
 return {status,steps:results,total:steps.length,runtime,inventory,observed_path,limitations:'Unauthenticated browser. Same-origin read-only HTTP requests. External resources, submissions, credentials and mutations are not tested.'};
}
