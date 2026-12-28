export function buildRobots(disallow:string,allow:string,sitemaps:string,confirmBlock=false){
  const lines=(value:string)=>[...new Set(value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
  const blocked=lines(disallow),allowed=lines(allow),maps=lines(sitemaps);
  // Crawl patterns may include query strings, Unicode, wildcards, and a terminal $.
  const invalidPath=(x:string)=>!x.startsWith('/')||/[\s#\u0000-\u001f\u007f]/u.test(x)||/\$(?!$)/.test(x)||/%(?![0-9a-f]{2})/i.test(x);
  const pathError=[...blocked,...allowed].some(invalidPath)?'Use paths beginning with /, without spaces or # comments. Percent escapes must contain two hex digits.':blocked.some(x=>/^\/(?:\*+)?$/.test(x))&&!confirmBlock?'Confirm the site-wide disallow rule before exporting.':'';
  const sitemapError=maps.some(x=>{try{const u=new URL(x);return !['http:','https:'].includes(u.protocol)||!!(u.username||u.password||u.hash)||/\s/.test(x)}catch{return true}})?'Enter absolute HTTP(S) sitemap URLs without credentials or fragments.':'';
  return {pathError,sitemapError,file:pathError||sitemapError?'':['User-agent: *',...allowed.map(x=>'Allow: '+x),...blocked.map(x=>'Disallow: '+x),...(!allowed.length&&!blocked.length?['Disallow:']:[]),...(maps.length?['',...maps.map(x=>'Sitemap: '+x)]:[])].join('\n')+'\n'};
}
