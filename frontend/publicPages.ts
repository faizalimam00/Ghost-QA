import type {Plugin} from 'vite';
const pages=[
 ['','Website QA and technical SEO','Catch bugs before launch.','Deep website audits, technical SEO, security observations and AI-assisted repair prompts in one connected workspace.'],
 ['docs','Scanning guides','GhostQA documentation','Learn how to run a scan, review browser previews, interpret quality checks and verify fixes against a previous release.'],
 ['api-reference','API reference','GhostQA API reference','Use the GhostQA REST API to create projects, schedule a scan from your deployment workflow and export its findings.'],
 ['robots','robots.txt generator','Generate a robots.txt file','Create crawl rules for a public site and include your sitemap. Review the file before publishing it at the domain root.'],
 ['pricing','Pricing','Flexible scan plans','GhostQA pricing: ₹199 for 10 scans, ₹399 for 25 scans and ₹1,999 for unlimited scans. Email faizalimam001@gmail.com to confirm access terms.']
];
// Build snapshots from the final Vite entry so every route shares the same hashed scripts.
export function publicPages():Plugin{
 return {
  name:'ghostqa-public-pages',apply:'build',enforce:'post',
  generateBundle:{order:'post',handler(_,bundle){
   const index=bundle['index.html'];
   if(index?.type!=='asset'||typeof index.source!=='string')this.error('Missing site shell');
   const shell=index.source;
   this.emitFile({type:'asset',fileName:'shell.html',source:shell.replace('</head>','<meta name="robots" content="noindex"></head>')});
   for(const [path,title,h1,description] of pages){
    const links=pages.filter(([slug])=>slug!==path).map(([slug,name])=>'<a href="/'+slug+'">'+name+'</a>').join(' · ');
    const content='<main class="public-intro" style="max-width:64rem;margin:12vh auto;padding:32px;font:18px/1.6 system-ui"><h1>'+h1+'</h1><p>'+description+'</p><nav aria-label="GhostQA">'+links+'</nav></main>';
    const html=shell.replace(/<title>.*?<\/title>/,'<title>'+title+' · GhostQA</title>')
      .replace(/<meta name="description"[^>]*>/,'<meta name="description" content="'+description+'"><link rel="canonical" href="https://ghostqa.pages.dev/'+path+'">')
      .replace('</head>','<meta property="og:type" content="website"><meta property="og:site_name" content="GhostQA"><meta property="og:title" content="'+title+' · GhostQA"><meta property="og:description" content="'+description+'"><meta property="og:url" content="https://ghostqa.pages.dev/'+path+'"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="'+title+' · GhostQA"><meta name="twitter:description" content="'+description+'"></head>')
      .replace('<div id="root"></div>','<div id="root">'+content+'</div>');
    if(!html.includes('<h1>'))this.error('Missing static content');
    if(path)this.emitFile({type:'asset',fileName:path+'.html',source:html});
    else index.source=html;
   }
  }}
 };
}
