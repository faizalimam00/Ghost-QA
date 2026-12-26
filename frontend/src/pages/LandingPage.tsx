import {Header} from '../components/Header';
import {Fragment,useLayoutEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {ArrowRight,ArrowUpRight,ArrowDown,ArrowUp,Globe2,ShieldCheck,Braces,Terminal,ScanLine,Search,Layers3,FileCode2,RefreshCw,Sparkles,Monitor,Smartphone,Route,CheckCircle2,LockKeyhole,Code2} from 'lucide-react';
import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {useAppStore} from '../stores/appStore';
import {GhostLogo} from '../components/GhostLogo';
import './studio.css';

gsap.registerPlugin(ScrollTrigger);
const email='contact@flazetech.in';
const policies=<nav className="gPolicyLinks" aria-label="Legal"><a href="/privacy-policy">Privacy Policy</a><a href="/terms-and-conditions">Terms &amp; Conditions</a><a href="/refund-policy">Refund &amp; Cancellation</a></nav>;
export function PricingPage(){return <div className="studio"><Header/><main className="gPrice"><h1>Contact us at</h1><a href={'mailto:'+email}>{email}<ArrowUpRight/></a></main><footer className="gWrap gEnd"><span>© 2026 GhostQA</span>{policies}</footer></div>}

const features=[
 {id:'scan',label:'Deep website scan',title:'Know what needs fixing.',description:'Reveal broken links, layout issues, source quality and browser errors. Review evidence from the pages GhostQA discovers and audits.',icon:ScanLine,items:[['Visual inspector','Desktop and mobile previews'],['Page discovery','Internal links and sitemaps'],['Quality checks','Accessibility, links and runtime evidence']],link:'/docs#scan',action:'Explore scanning'},
 {id:'source',label:'SEO & discovery',title:'Make your site easier to discover.',description:'Review technical search signals, metadata and canonical URLs, then prepare the discovery files your site needs.',icon:Search,items:[['Technical SEO','Headings, titles and indexing'],['Discovery toolkit','robots.txt, sitemap.xml and llms.txt'],['Repair prompts','Specific findings for your coding agent']],link:'/robots',action:'Open discovery toolkit'},
 {id:'security',label:'Security & technology',title:'Understand your exposed surface.',description:'Inspect observable security headers, DNS and technology signals. Identify configurations worth investigating without claiming a full penetration test.',icon:ShieldCheck,items:[['Security headers','CSP and related HTTP controls'],['Domain signals','DNS and observable technology'],['Evidence','Observed issues with recommendations']],link:'/app/scans',action:'View scan workspace'},
 {id:'handoff',label:'AI-powered analysis',title:'Turn findings into a plan.',description:'Bring your own API key, check available models and analyze completed scan evidence. Copy actionable repair prompts for your coding workflow.',icon:Sparkles,items:[['Your model','Choose a supported provider'],['Evidence-led review','Analyze completed scan findings'],['Repair brief','Copy the prompt and verify fixes']],link:'/app/ai',action:'Explore AI analysis'},
 {id:'automation',label:'API & release comparison',title:'Keep every release accountable.',description:'Create scans from your workflow using API tokens, compare completed scans, and revisit findings after making changes.',icon:Braces,items:[['REST API','Create and retrieve scans'],['Scan comparison','Review changes between releases'],['Export reports','HTML and JSON findings']],link:'/api-reference',action:'Read API documentation'}
];
const steps=[
 {icon:Globe2,title:'Add your website',text:'Enter an authorized public URL.'},
 {icon:Route,title:'Discover & scan',text:'Review pages and browser evidence.'},
 {icon:Layers3,title:'Prioritize findings',text:'Understand issues and their impact.'},
 {icon:Terminal,title:'Apply fixes',text:'Use repair prompts in your workflow.'},
 {icon:RefreshCw,title:'Scan again',text:'Compare the results after your changes.'}
];
const faq=[
 ['How does a scan work?','Enter a public HTTPS URL and confirm you have permission. Quick Scan checks one page. Deep Scan follows eligible source links and sitemaps within its scan budget and captures the target page.'],
 ['Does GhostQA test physical devices?','The inspector resizes a Chromium page for desktop and phone viewports. Device hardware, other browsers and touch behavior need separate testing.'],
 ['What does the SEO score mean?','The score is the share of applicable checks passed on audited pages. It does not predict search rankings.'],
 ['Why might a screenshot look different?','Browser rendering may restrict requests, so some external resources may be missing. Confirm findings in your own browser before making changes.'],
 ['Do I need an AI subscription?','Ordinary scans do not require an AI provider. Optional AI analysis uses your own provider API key; provider charges may apply. You decide when to share scan evidence.']
];
function Hero(){
 const {user,setPendingUrl}=useAppStore(),nav=useNavigate(),[url,setUrl]=useState('');
 return <section className="gHero gWrap" id="top">
 <div className="gHeroCopy"><div className="gLabel"><span/>Website QA &amp; technical SEO</div>
 <h1>Catch bugs.<br/>Build better.<br/><em>Ship confidently.</em></h1>
 <p>Deep website audits, technical SEO, security observations and AI-assisted repair prompts — in one connected workspace.</p>
 <form className="gAuditForm" onSubmit={e=>{e.preventDefault();if(!url.trim())return;setPendingUrl(url.trim());nav(user?'/app':'/register')}}><Globe2 size={19}/><input aria-label="Website URL" inputMode="url" autoComplete="url" required placeholder="yourwebsite.com" value={url} onChange={e=>setUrl(e.target.value)}/><button className="gBtn" type="submit">Start audit <ArrowRight size={17}/></button></form>
 <a href="#product" className="gText">Explore GhostQA <ArrowDown size={16}/></a></div>
 <div className="gHeroVisual" aria-hidden="true"><div className="gHeroHalo"/><div className="gOrbitRing gOrbitRingOne"/><div className="gOrbitRing gOrbitRingTwo"/><div className="gGhostFloat"><img src="/ghost.svg" alt="" width="600" height="600"/></div>
 <div className="gFloatChip gChipOne"><ScanLine/>Deep scan</div><div className="gFloatChip gChipTwo"><Search/>Technical SEO</div><div className="gFloatChip gChipThree"><ShieldCheck/>Security</div><div className="gFloatChip gChipFour"><Sparkles/>AI analysis</div></div>
 </section>
}
function FeatureExplorer(){
 const [active,setActive]=useState(0);const feature=features[active],Icon=feature.icon;
 return <section id="product" className="gFeatureSection gWrap">
 <div className="gSectionHeading gReveal"><div><div className="gLabel">What GhostQA does</div><h2>Find the issue.<br/><em>Know the next step.</em></h2></div><p>Go beyond a single score. Explore the tools that help you understand your website, from its source to its next release.</p></div>
 <div className="gFeatureGrid" aria-label="Audit capabilities">
 {features.map(({id,label,icon:FeatureIcon},i)=><Fragment key={id}><button type="button" style={{gridRow:i+1}} aria-pressed={i===active} aria-controls={i===active?'capability-detail':undefined} onClick={()=>setActive(i)} className={i===active?'selected':''}><FeatureIcon size={24}/><span>{label}</span><ArrowUpRight size={19}/></button>
 {i===active&&<article id="capability-detail" className="gFeaturePanel" aria-live="polite"><div key={feature.id} className="gPanelContent"><div className="gFeatureArt"><div className="gArtOrbit"/><div className="gArtOrbit second"/><Icon size={76} strokeWidth={1.2}/></div><h3>{feature.title}</h3><p>{feature.description}</p><ul>{feature.items.map(([name,value])=><li key={name}><CheckCircle2 size={17}/><span><b>{name}</b><small>{value}</small></span></li>)}</ul><Link className="gText" to={feature.link}>{feature.action}<ArrowUpRight size={17}/></Link></div></article>}</Fragment>)}
 </div></section>
}
function Connector(){return <div className="gConnector" aria-hidden="true"><div className="gConnectorLine"/><div className="gConnectorDot"/></div>}
export function LandingPage(){
 const root=useRef<HTMLDivElement>(null),{user}=useAppStore();
 useLayoutEffect(()=>{
  const mm=gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)',()=>{
   const ctx=gsap.context(()=>{
    gsap.fromTo('.gHeroCopy',{y:15,opacity:.75},{y:0,opacity:1,duration:.65,ease:'power2.out'});
    gsap.utils.toArray<HTMLElement>('.gReveal').forEach(el=>gsap.fromTo(el,{y:28,opacity:.65},{y:0,opacity:1,duration:.65,ease:'power2.out',scrollTrigger:{trigger:el,start:'top 88%',once:true}}));
    gsap.utils.toArray<HTMLElement>('.gConnector').forEach(el=>{
     gsap.fromTo(el.querySelector('.gConnectorLine'),{scaleX:.12},{scaleX:1,ease:'none',scrollTrigger:{trigger:el,start:'top 92%',end:'bottom 35%',scrub:.3}});
     gsap.fromTo(el.querySelector('.gConnectorDot'),{left:'8%'},{left:'92%',ease:'none',scrollTrigger:{trigger:el,start:'top 92%',end:'bottom 35%',scrub:.3}});
    });
   },root);return()=>ctx.revert()
  });
  mm.add('(min-width: 900px) and (prefers-reduced-motion: no-preference)',()=>{
   const ctx=gsap.context(()=>{
    gsap.to('.gHeroVisual',{y:70,scale:.91,scrollTrigger:{trigger:'.gHero',start:'top top',end:'bottom top',scrub:.5}});
    gsap.fromTo('.gAboutArt',{y:24,scale:.94},{y:-10,scale:1,scrollTrigger:{trigger:'.gAbout',start:'top bottom',end:'bottom 50%',scrub:.5}});
   },root);return()=>ctx.revert()
  });
  const target=document.getElementById(location.hash.slice(1));if(target)target.scrollIntoView();
  return()=>mm.revert()
 },[]);
 return <div className="studio" ref={root}><Header/><main><Hero/><Connector/>
 <section className="gAbout gWrap" id="why"><div className="gAboutArt" aria-hidden="true"><div className="gAboutOrb"><GhostLogo compact/></div><div className="gAboutLine"/><div className="gAboutBadge"><Monitor/>Browser evidence</div><div className="gAboutBadge second"><Smartphone/>Responsive checks</div><div className="gAboutBadge third"><FileCode2/>Source quality</div></div><div className="gReveal"><div className="gLabel">About GhostQA</div><h2>Built for the way<br/>you <em>build websites.</em></h2><p>Whether you ship with an AI website builder or write your own code, GhostQA helps you find defects, understand the evidence and decide what to fix next.</p><p>Put visual checks, technical SEO, security observations and release comparisons in the same workflow.</p><Link className="gText" to="/docs">Discover how it works <ArrowUpRight size={17}/></Link></div></section>
 <Connector/><FeatureExplorer/><Connector/>
 <section className="gSystem" id="tools"><div className="gWrap"><div className="gSectionHeading gReveal"><div><div className="gLabel">One connected workspace</div><h2>Quality is more than<br/><em>a screenshot.</em></h2></div><p>Move from discovery to meaningful evidence, then use the same findings to guide your fixes.</p></div><div className="gSystemMap">
 <div className="gSystemCenter"><img src="/ghost.svg" loading="lazy" alt="" width="600" height="600"/><strong>GhostQA</strong></div>
 {[[ScanLine,'Website audits','/app/scans'],[Search,'Discovery toolkit','/robots'],[ShieldCheck,'Privacy & security','/privacy-policy'],[Sparkles,'AI analysis','/app/ai'],[Code2,'REST API','/api-reference'],[LockKeyhole,'Privacy generator','/app/privacy']].map(([I,label,path],i)=>{const Icon=I as typeof ScanLine;return <Link className={'gSystemNode gNode'+i} key={String(label)} to={String(path)}><Icon size={22}/>{String(label)}<ArrowUpRight size={15}/></Link>})}
 </div></div></section>
 <section className="gWorkflow gWrap" id="workflow"><div className="gReveal gCentered"><div className="gLabel">How it works</div><h2>From first scan<br/>to <em>verified changes.</em></h2></div><div className="gSteps">{steps.map(({icon:Icon,title,text})=><article key={title} className="gReveal"><div className="gStepNode"/><Icon size={29} strokeWidth={1.5}/><h3>{title}</h3><p>{text}</p></article>)}</div></section>
 <Connector/><section className="gWrap gFaq" id="faq"><div className="gReveal"><div className="gLabel">FAQ</div><h2>Good to know.</h2><Link to="/docs" className="gText">Browse the docs <ArrowUpRight size={17}/></Link></div><div>{faq.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
 </main><footer><section className="gFinal"><div className="gReveal"><h2>Ship your next<br/>release with clarity.</h2><Link className="gBtn" to={user?'/app':'/register'}>Audit your site <ArrowUpRight size={18}/></Link></div><div className="gFinalVisual" aria-hidden="true"><img src="/ghost.svg" loading="lazy" alt="" width="600" height="600"/></div></section>
 <div className="gWrap"><nav aria-label="Footer" className="gFoot"><div><GhostLogo/><a href={'mailto:'+email}>{email}</a></div><div><b>Product</b><a href="#product">Capabilities</a><a href="#why">About us</a><Link to="/pricing">Pricing</Link></div><div><b>Tools</b><Link to="/robots">Discovery toolkit</Link><Link to="/app/ai">AI analysis</Link><Link to="/app/scans">Scan history</Link></div><div><b>Resources</b><Link to="/docs">Documentation</Link><Link to="/api-reference">API reference</Link><a href="#faq">FAQ</a><a href={'mailto:'+email}>Contact us</a></div><div><b>Legal</b><a href="/privacy-policy">Privacy Policy</a><a href="/terms-and-conditions">Terms &amp; Conditions</a><a href="/refund-policy">Refund &amp; Cancellation</a></div></nav><div className="gEnd">© 2026 GhostQA <a href="#top" onClick={e=>{e.preventDefault();window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}}>Back to top <ArrowUp size={16}/></a></div></div></footer></div>
}
