import {domainProfile,passiveSecurity} from './domain.js';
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
  let u=normalizeTarget(url),origin=u.origin; const chain=[];
  for(let i=0;i<=redirects;i++){
    // No cookies, authorization, arbitrary ports, or cross-origin redirects.
    const started=Date.now();
    const res=await fetch(u.href,{redirect:'manual',headers:{accept,'User-Agent':'GhostQA-PublicAudit/1.0'},signal:AbortSignal.timeout(4500)});
    if(res.status>=300&&res.status<400&&res.headers.get('location')){
      const next=normalizeTarget(new URL(res.headers.get('location'),u).href);
      chain.push({status:res.status,url:u.href}); await res.body?.cancel(); if(next.origin!==origin)throw new Error('Redirected to another hostname; scan its final HTTPS URL directly.');u=next;continue;
    }
    return {res,url:u.href,ttfb:Date.now()-started,chain};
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
    make('Canonical URL',!!m.canonical&&/^https?:\/\//i.test(m.canonical)&&!m.canonical.includes('#'),m.canonical||'Not declared','Declare an absolute HTTP(S) canonical URL with no fragment.'),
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
  const {res,url:finalUrl,ttfb,chain}=await requestPublic(url);
  observation.status=res.status; observation.chain=chain; observation.finalUrl=finalUrl;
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
    .on('link[rel]',{element(e){if((e.getAttribute('rel')||'').toLowerCase().split(/\s+/).includes('canonical')){const href=e.getAttribute('href')?.trim();if(href)try{m.canonical=new URL(href,root).href.slice(0,1024);}catch{}}}})
    .on('h1',{element(){m.h1_count++;}})
    .on('img',{element(e){if(!e.hasAttribute('alt'))m.missing_alt++;}})
    .on('script[type="application/ld+json"]',{element(){m.structured_data_count++;}})
    .on('a[href]',{element(e){if(links.size>=100)return;try{const u=new URL(e.getAttribute('href'),root);u.hash='';if(isCrawlCandidate(u,root)&&u.href!==root.href)links.set(u.href,{url:u.href,text:'',source:'link'});}catch{}}})
    .transform(new Response(html,{headers:{'content-type':'text/html'}})).text();
  m.title=m.title.trim();m.description=m.description.trim();
  const quality=review.finish(ttfb,new TextEncoder().encode(html).length);
  const headers=res.headers;
  const {technology,databaseError}=passiveSecurity(headers,html);
  if(databaseError)quality.push(result('Security','Database error disclosure',false,'Database error signature in public HTML','Review server-side error handling and parameterized queries in your authorized codebase. This is not proof of SQL injection.','High'));
  for(const [name,header,fix] of [['Referrer policy','referrer-policy','Set a suitable privacy-preserving Referrer-Policy.'],['Permissions policy','permissions-policy','Restrict unneeded browser capabilities using Permissions-Policy.']])quality.push(result('Security',name,!!headers.get(header),headers.get(header)?.slice(0,240)||'Header not observed',fix,'Low'));

  for(const [name,header,fix] of [
    ['Content Security Policy','content-security-policy','Define and test a restrictive CSP appropriate to the application.'],
    ['MIME sniffing protection','x-content-type-options','Set X-Content-Type-Options: nosniff.'],
    ['HTTPS enforcement','strict-transport-security','Consider HSTS after confirming all intended traffic supports HTTPS.']
  ])quality.push(result('Security',name,header==='x-content-type-options'?headers.get(header)?.toLowerCase()==='nosniff':!!headers.get(header),headers.get(header)?.slice(0,300)||'Header not observed',fix,'Medium'));
  quality.push(result('Security','Framing protection',!!headers.get('x-frame-options')||/(?:^|;)\s*frame-ancestors\s+/i.test(headers.get('content-security-policy')||''),'Response header check only','Configure appropriate frame-ancestors or X-Frame-Options.','Medium'));
  quality.push(...securityChecks(headers,finalUrl,html).filter(check=>!quality.some(existing=>existing.name===check.name)&&!['Clickjacking protection','Strict Transport Security'].includes(check.name)));
  quality.push(...(maintenanceComments?[result('Release hygiene','Public maintenance comments',false,maintenanceComments+' source comments contain maintenance markers','Inspect the original template. Remove obsolete notes before publishing.','Low')]:[]),
      ...(environmentReferences?[result('Security','Environment file references in comments',false,environmentReferences+' comments mention an environment filename','Review the build output locally. Remove internal notes and exclude environment files from public artifacts. A reference alone does not establish exposure.')]:[]));
  if(res.status===200&&/^(?:404(?:\b|\s)|page not found\b|not found$)/i.test(m.title))quality.push(result('SEO','Possible soft 404',false,'HTTP 200 with a not-found page title','Verify rendered content and route intent; return 404 or 410 for removed or nonexistent pages.','Medium'));
  if(chain.length)quality.push(result('Links','Redirect chain',false,chain.map(x=>x.status+' '+x.url).join(' → ')+' → '+finalUrl,'Update internal links and sitemap entries to the intended final URL.','Low'));
  return {id:crypto.randomUUID(),url:finalUrl,title:m.title,status_code:res.status,load_time_ms:ttfb,depth,discovery_source:depth?'link':'target',tested_devices:[],console_errors:[],page_errors:[],failed_requests:[],internal_links:[...links.values()],performance:{http_response_ms:ttfb},dom_summary:{quality,technology,seo:seoChecks(m,res.status,res.headers.get('x-robots-tag')||'')}};
}
// Avoid query traps and routes likely to mutate state or expose private areas.
function isCrawlCandidate(u,root){
  return u.origin===root.origin&&!u.username&&!u.password&&!u.search&&u.href.length<=1800
    && !/\.(pdf|zip|png|jpg|jpeg|svg|webp|mp4|css|js|xml|txt)$/i.test(u.pathname)
    && !/(?:^|\/)(logout|signout|delete|remove|admin|account|checkout|cart|api|auth)(?:\/|$)/i.test(u.pathname);
}
export function sitemapLocations(xml){
  const raw=xml.replace(/<!--[\s\S]*?-->/g,'').replace(/^\s*<\?xml[^>]*>/i,'').trim();
  const root=raw.match(/^<(urlset|sitemapindex)(?:\s|>)/i)?.[1];
  if(!root||!raw.endsWith('</'+root+'>'))return {index:false,urls:[]};
  return {index:root==='sitemapindex',urls:[...raw.matchAll(/<loc>\s*([^<>]+?)\s*<\/loc>/gi)].map(m=>m[1].replace(/&amp;/g,'&')).slice(0,300)};
}
export async function auditSite(target,maxPages,excluded=[],mode=false) {
  const root=normalizeTarget(target); await checkPublicHost(root.hostname);
  const max=Math.max(1,Math.min(20,Math.floor(Number(maxPages)||1)));
  if(mode==='quick'){
    const {res,url,ttfb}=await requestPublic(root.href);
    await res.body?.cancel();
    const check=result('Availability','HTTP response',res.ok,'HTTP '+res.status,'Review the public entry point and its redirect configuration.');
    return {attempted:1,httpOutcomes:[{url:root.href,finalUrl:url,status:res.status}],domain:null,discovered:1,errors:[],pages:[{id:crypto.randomUUID(),url,status_code:res.status,load_time_ms:ttfb,title:'',internal_links:[],performance:{http_response_ms:ttfb},dom_summary:{seo:{checks:[]},quality:[check]}}]};
  }
  const domainPromise=(mode===true||mode==='deep')?domainProfile(root.hostname):Promise.resolve(null);
  const first=await inspect(root.href,0); const pages=[first],errors=[];
  const seen=new Set([root.href,first.url]),outcomes=new Map([[root.href,{status:first.status_code,finalUrl:first.url}],[first.url,{status:first.status_code,finalUrl:first.url}]]);
  const queue=[],discovered=new Set([root.href]);
  const allowed=url=>{try{const u=new URL(url);return isCrawlCandidate(u,root)&&!excluded.some(x=>u.pathname.startsWith(x));}catch{return false;}};
  function enqueue(url,depth,source){
    if(!allowed(url)||discovered.size>=1000)return;
    discovered.add(url);
    if(seen.has(url))return;
    seen.add(url);queue.push({url,depth,source});
  }
  for(const link of first.internal_links)enqueue(link.url,1,'link');
  const sitemaps=[];let sitemapFiles=0;
  const filePaths=['/robots.txt','/llms.txt','/sitemap.xml'];
  first.dom_summary.seo.discovery_files=await Promise.all(filePaths.map(async path=>{
    const file={path,status:null,available:false};
    try{
      const {res}=await requestPublic(root.origin+path,{accept:'text/plain,application/xml,text/xml',redirects:0});
      file.status=res.status;
      const mime=file.content_type=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
      file.available=res.status===200&&(path.endsWith('.xml')?/^(application|text)\/xml$/.test(mime):/^text\/(plain|markdown)$/.test(mime));
      if(file.available){
        const content=await boundedText(res,128*1024);
        file.check=discoveryCheck(path,content);
        if(path==='/sitemap.xml')sitemaps.push(sitemapLocations(content));
        if(path==='/robots.txt')for(const line of content.split(/\r?\n/)){const m=line.match(/^\s*Sitemap:\s*(https:\/\/[^\s#]+)/i);if(m)sitemaps.push({index:true,urls:[m[1]]});}
      }else{
        await res.body?.cancel();
        if(path!=='/llms.txt')file.check=result('Discovery',path,false,'HTTP '+res.status+' · '+(mime||'no content type'),'Check the root path and content type. Verify whether this file is needed.','Low');
      }
    }catch{file.check=result('Discovery',path,null,file.available?'Could not read within 128 KiB':'Could not fetch','Review the file manually.');}
    return file;
  }));
  if(max>1){
    const sitemapSeen=new Set([root.origin+'/sitemap.xml']);
    for(const map of sitemaps){
      for(const loc of map.urls){
        if(!map.index){enqueue(loc,1,'sitemap');continue;}
        try{
          const u=normalizeTarget(loc);if(u.origin!==root.origin||u.search||sitemapSeen.has(u.href)||sitemapFiles>=3||/(?:^|\/)(logout|signout|delete|remove|admin|account|checkout|cart|api|auth)(?:\/|$)/i.test(u.pathname))continue;
          sitemapSeen.add(u.href);sitemapFiles++;
          const {res}=await requestPublic(u.href,{accept:'application/xml,text/xml',redirects:0});
          if(res.ok)sitemaps.push(sitemapLocations(await boundedText(res,128*1024)));else await res.body?.cancel();
        }catch{errors.push('A sitemap could not be read.');}
      }
    }
  }
  let attempted=1;
  const deadline=Date.now()+18000;
  while(queue.length&&attempted<max&&Date.now()<deadline){
    const wave=queue.splice(0,Math.min(4,max-attempted));attempted+=wave.length;
    const results=await Promise.allSettled(wave.map(async item=>{
      const observation={};
      try {const page=await inspect(item.url,item.depth,observation);page.discovery_source=item.source;return page;}
      finally{outcomes.set(item.url,observation);}
    }));
    for(let i=0;i<results.length;i++){
      const r=results[i],item=wave[i];
      if(r.status==='fulfilled'){
        const page=r.value;outcomes.set(page.url,{status:page.status_code,finalUrl:page.url});
        if(!pages.some(p=>p.url===page.url))pages.push(page);
        seen.add(page.url);
        for(const l of page.internal_links)enqueue(l.url,item.depth+1,'link');
      }else errors.push('Could not audit '+item.url+' ('+(outcomes.get(item.url)?.status||'no verified response')+').');
    }
  }
  if(queue.length)errors.push(queue.length+' discovered eligible URLs remain unaudited (page or time budget).');
  const byTitle=new Map(),byDescription=new Map();
  for(const p of pages){
    for(const [key,map] of [['title',byTitle],['description',byDescription]]){
      const value=p.dom_summary.seo.metadata[key]?.trim().toLowerCase();if(value){if(!map.has(value))map.set(value,[]);map.get(value).push(p);}
    }
  }
  for(const [field,map] of [['title',byTitle],['description',byDescription]])for(const group of map.values())if(group.length>1)for(const p of group)p.dom_summary.quality.push(result('SEO','Duplicate '+field,false,'Also found on '+group.filter(x=>x!==p).map(x=>x.url).join(', ').slice(0,600),'Review duplicate metadata and canonical intent. Use unique metadata for distinct indexable pages.','Medium'));
  for(const p of pages)for(const l of p.internal_links){
    if(!allowed(l.url))continue;
    const o=outcomes.get(l.url);if(!o)continue;
    const verdict=o.status>=400?false:o.status>=200&&o.status<300?!o.chain?.length:null;
    p.dom_summary.quality.push(result('Links',l.url,verdict,(o.status?'HTTP '+o.status:'No verified response')+(o.chain?.length?' via '+o.chain.length+' redirect(s) to '+o.finalUrl:''),'Check the destination and update or remove the source link.',o.status===404||o.status===410?'High':'Medium'));
  }
  for(const f of first.dom_summary.seo.discovery_files)if(f.check)first.dom_summary.quality.push(f.check);
  return {pages,discovered:discovered.size,attempted,errors,domain:await domainPromise,httpOutcomes:[...outcomes].map(([url,o])=>({url,status:o.status||null,finalUrl:o.finalUrl||null,redirects:o.chain?.length||0}))};
}
