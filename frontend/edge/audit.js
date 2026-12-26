import {securityChecks} from './security.js';
import {sourceReview,result,discoveryCheck} from './quality.js';
// Bounded public HTTPS HTML audit. No browser automation or JavaScript execution.
export function normalizeTarget(input) {
  const raw=String(input||'').trim();
  const u=new URL(raw.includes('://')?raw:'https://'+raw);
  if(u.protocol!=='https:' || u.username || u.password || u.port || u.hostname.length>253 ||
    !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i.test(u.hostname) ||
    /(?:^|\.)(localhost|local|internal|test|invalid|onion|example)$/i.test(u.hostname)) throw new Error('Enter a public HTTPS website hostname (no IP addresses or custom ports).');
  u.hash=''; if(u.href.length>1800) throw new Error('URL is too long.');
  return u;
}
function publicIPv4(ip) {
  const nums=ip.split('.').map(Number);
  if(nums.length!==4 || nums.some(x=>!Number.isInteger(x)||x<0||x>255))return false;
  const [a,b,c]=nums;
  return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}
export async function checkPublicHost(host) {
  // Reject private/non-routable answers. Cloudflare fetch also enforces its own network restrictions.
  for(const type of ['A','AAAA']){
    const res=await fetch('https://cloudflare-dns.com/dns-query?name='+encodeURIComponent(host)+'&type='+type,{headers:{accept:'application/dns-json'},signal:AbortSignal.timeout(3500)});
    if(!res.ok) throw new Error('DNS verification unavailable.');
    const data=await res.json();
    if(data.Status!==0) throw new Error('Website DNS could not be verified.');
    const answers=(data.Answer||[]).filter(a=>a.type===(type==='A'?1:28));
    if(type==='A'&&!answers.length) throw new Error('Website needs a public IPv4 address.');
    if(answers.some(a=>type==='A'?!publicIPv4(a.data):!/^[23][0-9a-f]{3}:/i.test(a.data)||/^2001:(?:db8|0):/i.test(a.data))) throw new Error('Non-public DNS answer rejected.');
  }
}
async function boundedText(response,limit=512*1024) {
  if(!response.body)return '';
  const reader=response.body.getReader(); const dec=new TextDecoder(); let size=0,text='';
  try {while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw new Error('HTML exceeds audit size limit.');text+=dec.decode(value,{stream:true});}return text+dec.decode();}
  finally{await reader.cancel().catch(()=>{});}
}
async function requestPublic(url,{accept='text/html',redirects=2}={}) {
  let u=normalizeTarget(url),origin=u.origin;
  for(let i=0;i<=redirects;i++){
    // No cookies, authorization, arbitrary ports, or cross-origin redirects.
    const started=Date.now();
    const res=await fetch(u.href,{redirect:'manual',headers:{accept,'User-Agent':'GhostQA-PublicAudit/1.0'},signal:AbortSignal.timeout(4500)});
    if(res.status>=300&&res.status<400&&res.headers.get('location')){
      const next=normalizeTarget(new URL(res.headers.get('location'),u).href);
      await res.body?.cancel(); if(next.origin!==origin)throw new Error('Redirected to another hostname; scan its final HTTPS URL directly.');u=next;continue;
    }
    return {res,url:u.href,ttfb:Date.now()-started,redirectCount:i};
  }
  throw new Error('Too many redirects.');
}
export function seoChecks(m,status,header=''){
  const robots=(m.robots+' '+header).trim(); const make=(name,pass,evidence,recommendation)=>({name,status:pass?'pass':'review',evidence:String(evidence).slice(0,1000),recommendation});
  return {metadata:m,checks:[
    make('HTTP status',status>=200&&status<300,status,'Ensure public pages return a successful HTTP status.'),
    make('Page title',!!m.title,m.title||'Missing','Add a unique descriptive title.'),
    make('Meta description',!!m.description,m.description||'Missing','Add a concise accurate description.'),
    make('Primary heading',m.h1_count===1,m.h1_count+' H1 elements','Use one clear primary heading.'),
    make('Canonical URL',!!m.canonical,m.canonical||'Not declared','Review the canonical URL.'),
    make('Indexing directive',!/(?:^|[\s,:])(?:noindex|none)(?:$|[\s,])/i.test(robots),robots||'No explicit restriction','Review unintended noindex directives.'),
    make('Language',!!m.language,m.language||'Missing','Set the document language.'),
    make('Image alt attributes',m.missing_alt===0,m.missing_alt+' missing','Add meaningful alt text or empty alt for decorative images.'),
    ...(m.og_title!==undefined?[
      make('Open Graph metadata',!!m.og_title&&!!m.og_description&&!!m.og_image,'Title: '+(m.og_title?'present':'missing')+' · description: '+(m.og_description?'present':'missing')+' · image: '+(m.og_image?'present':'missing'),'Declare accurate og:title, og:description and og:image for sharing.'),
      make('Twitter card',!!m.twitter_card,m.twitter_card||'Missing','Declare twitter:card where social previews are useful.'),
      make('Mobile viewport',!!m.viewport,m.viewport||'Missing','Declare an appropriate responsive viewport.'),
      make('Title length',m.title.length>0&&m.title.length<=65,m.title.length+' characters','Review concise, descriptive titles; 65 is a heuristic, not a ranking rule.'),
      make('Description length',m.description.length>0&&m.description.length<=170,m.description.length+' characters','Review concise page-specific descriptions; 170 is a heuristic.'),
    ]:[]),
  ]};
}
async function inspect(url,depth,observation={}) {
  const {res,url:finalUrl,ttfb,redirectCount}=await requestPublic(url);
  observation.status=res.status;
  const type=res.headers.get('content-type')||'';
  const m={title:'',description:'',robots:'',canonical:'',language:'',h1_count:0,missing_alt:0,structured_data_count:0,og_title:'',og_description:'',og_image:'',twitter_card:'',viewport:''};
  const links=new Map(); const root=new URL(finalUrl);
  if(!/text\/html|application\/xhtml\+xml/i.test(type)){await res.body?.cancel();throw new Error('Target did not return HTML.');}
  const html=await boundedText(res);
  let maintenanceComments=0, environmentReferences=0;
  // Only retain category counts. Never store comment text, paths or credential values.
  const review=sourceReview();
  await review.attach(new HTMLRewriter())
    .onDocument({comments(comment){
      if(/\b(?:TODO|FIXME|HACK)\b/i.test(comment.text))maintenanceComments++;
      if(/(?:^|[\s/'"])\.env(?:\b|$)/i.test(comment.text))environmentReferences++;
    }})
    .on('html',{element(e){m.language=(e.getAttribute('lang')||'').slice(0,40);}})
    .on('title',{text(t){m.title=(m.title+t.text).slice(0,500);}})
    .on('meta',{element(e){const n=(e.getAttribute('name')||'').toLowerCase(),v=(e.getAttribute('content')||'').slice(0,1000);const property=(e.getAttribute('property')||'').toLowerCase();if(property==='og:title')m.og_title=v;if(property==='og:description')m.og_description=v;if(property==='og:image')m.og_image=v;if(n==='twitter:card')m.twitter_card=v;if(n==='viewport')m.viewport=v;if(n==='description')m.description=v;if(n==='robots'||n==='googlebot')m.robots=(m.robots+' '+v).slice(0,500);}})
    .on('link[rel]',{element(e){if((e.getAttribute('rel')||'').split(/\s+/).includes('canonical'))try{m.canonical=new URL(e.getAttribute('href'),root).href.slice(0,1024);}catch{}}})
    .on('h1',{element(){m.h1_count++;}})
    .on('img',{element(e){if(!e.hasAttribute('alt'))m.missing_alt++;}})
    .on('script[type="application/ld+json"]',{element(){m.structured_data_count++;}})
    .on('a[href]',{element(e){if(links.size>=100)return;try{const u=new URL(e.getAttribute('href'),root);u.hash='';if(u.origin===root.origin&&!u.search&&u.href!==root.href&&u.href.length<=1800&&!/\.(pdf|zip|png|jpg|jpeg|svg|webp|mp4|css|js|xml|txt)$/i.test(u.pathname)&&!/(?:^|\/)(logout|signout|delete|remove|admin|account|checkout|cart|api|auth)(?:\/|$)/i.test(u.pathname))links.set(u.href,{url:u.href,text:'',source:'link'});}catch{}}})
    .transform(new Response(html,{headers:{'content-type':'text/html'}})).text();
  m.title=m.title.trim();m.description=m.description.trim();
  return {id:crypto.randomUUID(),url:finalUrl,title:m.title,status_code:res.status,load_time_ms:ttfb,depth,discovery_source:depth?'link':'target',tested_devices:[],console_errors:[],page_errors:[],failed_requests:[],internal_links:[...links.values()],performance:{http_response_ms:ttfb},dom_summary:{quality:[...review.finish(ttfb,new TextEncoder().encode(html).length),result('Links','Redirect hops',redirectCount<=1,redirectCount+' same-origin redirect hops','Use final destination URLs and avoid unnecessary redirect chains.','Low'),...securityChecks(res.headers,finalUrl,html),
      ...(maintenanceComments?[result('Release hygiene','Public maintenance comments',false,maintenanceComments+' source comments contain maintenance markers','Inspect the original template. Remove obsolete notes before publishing.','Low')]:[]),
      ...(environmentReferences?[result('Security','Environment file references in comments',false,environmentReferences+' comments mention an environment filename','Review the build output locally. Remove internal notes and exclude environment files from public artifacts. A reference alone does not establish exposure.')]:[])],seo:seoChecks(m,res.status,res.headers.get('x-robots-tag')||'')}};
}
export async function auditSite(target,maxPages,excluded=[],mode="deep") {
  const root=normalizeTarget(target); await checkPublicHost(root.hostname);
  if(mode==='quick'){
    const {res,url,ttfb}=await requestPublic(root.href);
    await res.body?.cancel();
    const check=result('Availability','HTTP response',res.ok,'HTTP '+res.status,'Review the public entry point and its redirect configuration.');
    return {discovered:1,errors:[],pages:[{id:crypto.randomUUID(),url,status_code:res.status,load_time_ms:ttfb,title:'',internal_links:[],performance:{http_response_ms:ttfb},dom_summary:{seo:{checks:[]},quality:[check]}}]};
  }
  const first=await inspect(root.href,0); const pages=[first]; const visited=new Set([first.url]);const errors=[];
  const paths=first.internal_links.filter(l=>!excluded.some(x=>new URL(l.url).pathname.startsWith(x))).slice(0,maxPages-1);
  const observed=paths.map(()=>({}));
  const rest=await Promise.allSettled(paths.map((l,i)=>inspect(l.url,1,observed[i])));
  observed.forEach(({status},i)=>{
    const verdict=status>=400?false:status>=200&&status<300?true:null;
    first.dom_summary.quality.push(result('Links',paths[i].url,verdict,status?'HTTP '+status:'No verified response','Check the destination and update or remove the source link.',status===404||status===410?'High':'Medium'));
  });
  for(const r of rest){if(r.status==='fulfilled'&&!visited.has(r.value.url)){visited.add(r.value.url);pages.push(r.value);}else if(r.status==='rejected')errors.push('A discovered page could not be audited.');}
  first.dom_summary.seo.discovery_files=await Promise.all(['/robots.txt','/llms.txt','/sitemap.xml'].map(async path=>{
    const file={path,status:null,available:false};
    try{
      const {res}=await requestPublic(root.origin+path,{accept:'text/plain,application/xml,text/xml',redirects:0});
      file.status=res.status;
      const mime=file.content_type=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
      file.available=res.status===200&&(path.endsWith('.xml')?/^(application|text)\/xml$/.test(mime):/^text\/(plain|markdown)$/.test(mime));
      if(file.available)file.check=discoveryCheck(path,await boundedText(res,128*1024));
      else {
        await res.body?.cancel();
        if(path!=='/llms.txt')file.check=result('Discovery',path,false,'HTTP '+res.status+' · '+(mime||'no content type'),'Check the root path and content type. Verify whether this file is needed.','Low');
      }
    }catch{
      file.check=result('Discovery',path,null,file.available?'Could not read within 128 KiB':'Could not fetch','Review the file manually.');
    }
    return file;
  }));
  for(const f of first.dom_summary.seo.discovery_files)if(f.check)first.dom_summary.quality.push(f.check);
  for(const field of ['title','description']){
    const seen=new Map();
    for(const page of pages){
      const value=page.dom_summary.seo.metadata[field]?.trim().toLowerCase();
      if(!value)continue;
      const prior=seen.get(value);
      if(prior)page.dom_summary.quality.push(result('SEO quality','Duplicate '+field,false,'Matches another sampled page: '+prior,'Use unique metadata where the pages serve different purposes.','Low'));
      else seen.set(value,page.url);
    }
  }
  return {pages,discovered:1+first.internal_links.length,errors};
}
