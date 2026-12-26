import {buildRobots} from './robots.ts';
const xml=(v:string)=>v.replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[x]!));
export function discoveryFiles(base:string,urls:string[],disallow:string,allow:string,includeMap:boolean,confirmed=false,trainingOptOut=false){
 let origin='';
 try{const u=new URL(base);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error();origin=u.origin;}catch{return {error:'Enter a valid HTTP(S) website URL.',robots:'',sitemap:'',llms:'',count:0};}
 if([disallow,allow].some(v=>v.length>5000||v.split(/\r?\n/).some(r=>r.length>300||(r.match(/\*/g)||[]).length>5)))return {error:'Keep rules under 300 characters and five wildcards per line.',robots:'',sitemap:'',llms:'',count:0};
 const rules=buildRobots(disallow,allow,'',confirmed);
 if(rules.pathError)return {error:rules.pathError,robots:'',sitemap:'',llms:'',count:0};
 const patterns=(s:string)=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const matches=(path:string,rule:string)=>new RegExp('^'+rule.replace(/[.+?^{}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*')).test(path);
 const eligible=[...new Set(urls.flatMap(raw=>{try{
  const u=new URL(raw.trim(),origin);if(u.origin!==origin||u.username||u.password||u.search||u.hash||/(?:^|\/)(admin|account|auth|api|checkout|cart|logout)(?:\/|$)/i.test(u.pathname))return [];
  const blocked=patterns(disallow).filter(r=>matches(u.pathname,r)).sort((a,b)=>b.length-a.length)[0];
  const permitted=patterns(allow).filter(r=>matches(u.pathname,r)).sort((a,b)=>b.length-a.length)[0];
  return !blocked||(permitted&&permitted.length>=blocked.length)?[u.href]:[];
 }catch{return []}}))].slice(0,1000);
 const robots=buildRobots(disallow,allow,includeMap&&eligible.length?origin+'/sitemap.xml':'',confirmed).file+(trainingOptOut?'\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: Google-Extended\nDisallow: /\n':'');
 return {error:'',robots,count:eligible.length,sitemap:eligible.length?'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+eligible.map(u=>'  <url><loc>'+xml(u)+'</loc></url>').join('\n')+'\n</urlset>\n':'',llms:eligible.length?'# '+new URL(origin).hostname+'\n\n> Public website pages. Review before publishing.\n\n## Pages\n\n'+eligible.map(u=>'- ['+new URL(u).pathname.replace(/[\[\]<>]/g,'')+']('+u.replace(/\(/g,'%28').replace(/\)/g,'%29')+')').join('\n')+'\n':''};
}
