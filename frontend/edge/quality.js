// Keep this evidence separate from SEO scoring. Unknown coverage never counts as a pass.
export function result(group,name,pass,evidence,recommendation,priority='Medium'){
 return {group,name,status:pass==null?'unchecked':pass?'pass':'review',priority:pass===false?priority:'Info',evidence,recommendation};
}
export function sourceReview(){
 const labels=new Set(),fields=[],ids=new Set(),levels=[];
 let duplicate=0,frames=0,untitled=0,wrapped=0,scripts=0,blocking=0,emptyLinks=0;
 const present=(e,key)=>!!e.getAttribute(key)?.trim();
 return {
  attach(r){
   return r.on('[id]',{element(e){
    const id=e.getAttribute('id');if(!id)return;
    if(ids.has(id))duplicate++;ids.add(id);
   }}).on('h1,h2,h3,h4,h5,h6',{element(e){levels.push(Number(e.tagName[1]))}})
   .on('iframe',{element(e){frames++;if(!present(e,'title'))untitled++}})
   .on('label',{element(e){
    if(present(e,'for'))labels.add(e.getAttribute('for'));
    if(e.hasAttribute('for'))return;
    wrapped++;e.onEndTag(()=>{wrapped--});
   }})
   .on('input,select,textarea',{element(e){
    if(e.hasAttribute('hidden')||/^(hidden|submit|reset|button|image)$/i.test(e.getAttribute('type')||''))return;
    fields.push({id:e.getAttribute('id'),named:wrapped>0||present(e,'aria-label'),refs:(e.getAttribute('aria-labelledby')||'').trim().split(/\s+/)});
   }})
   .on('head script[src]',{element(e){
    scripts++;
    if(!e.hasAttribute('async')&&!e.hasAttribute('defer')&&!e.hasAttribute('nomodule')&&/^(|text\/javascript|application\/javascript)$/i.test(e.getAttribute('type')||''))blocking++;
   }})
   .on('a[href]',{element(e){if(!present(e,'href'))emptyLinks++}});
  },
  finish(ms,bytes){
   const skipped=levels.filter((h,i)=>i>0&&h>levels[i-1]+1).length;
   const missing=fields.filter(f=>!f.named&&!labels.has(f.id)&&!f.refs.some(ref=>ids.has(ref))).length;
   return [
    result('Accessibility','Unique IDs',!duplicate,duplicate+' repeated ID occurrences','Use distinct IDs and update label references.'),
    levels.length&&result('Accessibility','Heading order',!skipped,skipped+' heading level jumps across '+levels.length+' headings','Review the outline and avoid skipping levels.'),
    frames&&result('Accessibility','Frame titles',!untitled,untitled+' of '+frames+' frames lack a title','Give each iframe a descriptive title.'),
    fields.length&&result('Forms','Field labels',!missing,missing+' of '+fields.length+' fields lack a detected label','Use a visible label with a matching for attribute. Check the accessible name after rendering.'),
    result('Links','Empty destinations',!emptyLinks,emptyLinks+' links with an empty href','Set a destination or use a button for actions.','Low'),
    result('Performance','HTTP response time',ms<=800,ms+' ms to final response headers','Check cache behavior and server processing across repeated runs. GhostQA flags over 800 ms.'),
    result('Performance','HTML size',bytes<=102400,bytes+' decoded bytes','Review large inline data or duplicate markup. GhostQA flags over 100 KiB.','Low'),
    scripts&&result('Performance','Head scripts',!blocking,blocking+' of '+scripts+' external head scripts may block parsing','Consider defer for ordered scripts that can run after parsing.','Low')
   ].filter(Boolean);
  }
 };
}
export function discoveryCheck(path,body){
 const content=body.trim();
 if(path==='/robots.txt'){
  const lines=content.split(/\r?\n/).map(l=>l.split('#')[0].trim());
  const agent=lines.findIndex(l=>/^user-agent\s*:\s*\S/i.test(l));
  const rules=lines.slice(agent+1).some(l=>/^(dis)?allow\s*:/i.test(l));
  const ok=agent>=0&&rules&&!/^</.test(content);
  return result('Discovery',path,ok,ok?'Found a user-agent and crawl rule':'No recognizable user-agent group with rules','Check the intended user-agent and Allow or Disallow lines. An empty file can be intentional.','Low');
 }
 if(path==='/sitemap.xml'){
  const xml=content.replace(/<!--[\s\S]*?-->/g,'').replace(/^<\?xml[^>]*>/i,'').trim();
  const root=xml.match(/^<(urlset|sitemapindex)(?:\s|>)/i)?.[1];
  const loc=xml.match(/<loc>\s*https?:\/\/[^\s<>]+\s*<\/loc>/gi)?.length||0;
  const ok=!!root&&!!loc&&xml.endsWith('</'+root+'>');
  return result('Discovery',path,ok,(root||'No recognized sitemap root')+' · '+loc+' absolute locations','Use a complete urlset or sitemapindex with absolute loc entries.');
 }
 return result('Discovery',path,/^#\s+\S/.test(content),'Optional Markdown title check','Start the optional llms.txt file with a descriptive H1.','Low');
}
