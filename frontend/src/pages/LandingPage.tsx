import {Header} from '../components/Header';
import {Fragment,lazy,Suspense,useLayoutEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {ArrowRight,ArrowUpRight,ArrowDown,ArrowUp,Globe2,ShieldCheck,Braces,Terminal,ScanLine,Search,Layers3,FileCode2,RefreshCw,Sparkles,Monitor,Smartphone,Route,CheckCircle2,LockKeyhole,Code2,Pause,Play} from 'lucide-react';
import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {useAppStore} from '../stores/appStore';
import {GhostLogo} from '../components/GhostLogo';
import './studio.css';

gsap.registerPlugin(ScrollTrigger);
const Sculpture=lazy(()=>import('../components/Sculpture').catch(()=>({default:()=><></>})));
const email='faizalimam001@gmail.com';
const policies=<nav className="gPolicyLinks" aria-label="Legal"><a href="/privacy-policy">Privacy Policy</a><a href="/terms-and-conditions">Terms &amp; Conditions</a><a href="/refund-policy">Refund &amp; Cancellation</a></nav>;
const planData=[
 {name:'Starter',price:'199',scans:'10 scans',description:'For individual sites and occasional release checks.',fit:['Audit before launch','Review technical SEO and quality findings','Rescan after applying fixes']},
 {name:'Pro',price:'399',scans:'25 scans',description:'For regular deployments and multiple website audits.',fit:['More room for regression checks','Compare releases across scan history','Review desktop and mobile evidence'],featured:true},
 {name:'Unlimited',price:'1,999',scans:'Unlimited scans',description:'For agencies, developers and frequent auditing.',fit:['Run ongoing website quality checks','Use API-based scan workflows','Discuss additional site access']}
];
const commonFeatures=['Deep website audits and page discovery','Desktop and mobile preview inspector','Technical SEO and discovery files','Security and technology observations','Scan comparison and HTML / JSON exports','AI-assisted analysis with your own provider key','API tokens and REST documentation','Actionable repair prompts'];
const contactPlan=(name:string,price:string,scans:string)=>'mailto:'+email+'?subject='+encodeURIComponent('GhostQA '+name+' plan inquiry')+'&body='+encodeURIComponent('Hi, I am interested in the '+name+' plan (₹'+price+' — '+scans+'). Please confirm the access period, account activation and payment details.');
export function PricingPage(){return <div className="studio"><Header/><main className="gPricing gWrap">
 <div className="gPricingIntro"><div className="gLabel">Pricing</div><h1>Better websites.<br/><em>Flexible scan plans.</em></h1><p>Choose a scan allowance that fits your workflow. Contact us to arrange account access and confirm the plan duration before purchase.</p></div>
 <div className="gPlans">{planData.map(plan=><article key={plan.name} className={'gPlan'+(plan.featured?' featured':'')}><div className="gPlanHead"><h2>{plan.name}</h2>{plan.featured&&<span className="gPlanTag">Best for regular releases</span>}</div><p>{plan.description}</p><div className="gPlanPrice">₹{plan.price}</div><div className="gPlanScans"><ScanLine size={19}/>{plan.scans}</div><a className="gBtn" href={contactPlan(plan.name,plan.price,plan.scans)}>Request {plan.name} <ArrowUpRight size={17}/></a><ul>{plan.fit.map(item=><li key={item}><CheckCircle2 size={17}/>{item}</li>)}</ul></article>)}</div>
 <section className="gPricingFeatures"><div><div className="gLabel">What's included</div><h2>Real tools for better releases.</h2><p>Explore the features available in GhostQA. The plans differ by scan allowance; AI provider fees and existing technical limits still apply.</p></div><ul>{commonFeatures.map(item=><li key={item}><CheckCircle2 size={18}/>{item}</li>)}</ul></section>
 <section className="gPricingContact"><div><h2>Need access for more sites?</h2><p>Tell us how many websites you manage and how often you scan. We'll discuss the right access and confirm the terms with you. Online checkout is not integrated yet.</p></div><a className="gBtn" href={'mailto:'+email+'?subject='+encodeURIComponent('GhostQA additional website access')}>Contact us <ArrowUpRight size={17}/></a><a className="gPricingEmail" href={'mailto:'+email}>{email}</a></section>
 <section className="gPricingFaq"><h2>Plan questions</h2><details><summary>How do I activate a plan?</summary><p>Choose a plan and email us. We will confirm availability, duration, payment details and activation before purchase.</p></details><details><summary>How does unlimited scanning work?</summary><p>Contact us to confirm the access period, fair use and service limits. Unlimited refers to scan allowance, not unlimited system resources or concurrent requests.</p></details><details><summary>Can I use my own AI model?</summary><p>Yes. GhostQA supports optional bring-your-own-key analysis with supported providers. The model provider may charge separately.</p></details><details><summary>What is the refund policy?</summary><p>See our <a className="gText" href="/refund-policy">Refund and Cancellation Policy</a>.</p></details></section>
 </main><footer className="gWrap gEnd"><span>© 2026 GhostQA</span>{policies}</footer></div>}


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
const chapters=[
 {id:'tour-viewport',tag:'About GhostQA',title:'One site, two screens.',detail:'We built GhostQA for people who ship their own sites. Deep Scan captures the first screen at desktop and phone widths, then flags layout problems you can inspect.',icon:Smartphone,link:'#product',label:'Explore scan capabilities'},
 {id:'source',tag:'Search readiness',title:'See the source.',detail:'A heading can appear in the browser and still be missing from the source. Check titles, headings and canonical URLs across up to 20 eligible discovered pages.',icon:ScanLine,link:'/robots',label:'Generate robots.txt'},
 {id:'privacy',tag:'Privacy',title:'Keep previews private.',detail:'Only your account can open its previews. GhostQA limits browser requests to the same origin, compresses each image and expires it after four days. Delete previews sooner from the inspector.',icon:ShieldCheck,link:'/docs#visual',label:'Read the capture guide'},
 {id:'handoff',tag:'AI coding workflow',title:'Send a better bug report.',detail:'Copy a repair prompt from the inspector into your coding assistant. It includes the URL, screen sizes and observed failures. You choose what to share.',icon:Terminal,link:'/docs#seo',label:'Explore repair prompts'},
 {id:'automation',tag:'API & automation',title:'Compare releases.',detail:'Start an authorized scan from your deployment workflow. Compare the same URL across releases and review each changed search check alongside saved desktop previews.',icon:Braces,link:'/api-reference',label:'Read the API reference'}
];
function SceneDetail({i}:{i:number}){
 if(i===0)return <div className="gWidths"><Monitor/>1280 × 800 <Smartphone/>390 × 844</div>;
 if(i===1)return <code>&lt;link rel="canonical" href="https://example.com/" /&gt;</code>;
 if(i===2)return <div className="gWidths">Account-scoped previews <span/> 4-day expiry</div>;
 if(i===3)return <code>“Reproduce the overflow at 390 px. Keep the total visible and retest at 1280 px.”</code>;
 return <code>POST /api/v1/scans<br/>{'{"mode":"deep", …}'}</code>
}
function Journey(){
 const track=useRef<HTMLDivElement>(null),progress=useRef(0);
 const [view,setView]=useState(0),[motion,setMotion]=useState(false),[compact,setCompact]=useState(false),[pause,setPause]=useState(false);
 const nav=useNavigate(),{user,setPendingUrl}=useAppStore(),[url,setUrl]=useState('');
 const jump=(index:number,behavior:ScrollBehavior='smooth')=>{
  const el=track.current;if(!el)return;
  const section=el.querySelectorAll<HTMLElement>('.gCopy section')[index];if(!section)return;
  if(el.classList.contains('flying'))window.scrollTo({top:el.getBoundingClientRect().top+scrollY+section.offsetTop,behavior});
  else section.scrollIntoView({behavior,block:'start'});
 };
 useLayoutEffect(()=>{
  const mq=matchMedia('(prefers-reduced-motion: no-preference)'),small=matchMedia('(max-width:899px)');
  const change=()=>{setMotion(mq.matches);setCompact(small.matches)};change();
  mq.addEventListener('change',change);small.addEventListener('change',change);
  return()=>{mq.removeEventListener('change',change);small.removeEventListener('change',change)}
 },[]);
 const flying=motion&&!pause;
 useLayoutEffect(()=>{
  if(!flying)return;
  const el=track.current!,sections=Array.from(el.querySelectorAll<HTMLElement>('.gCopy section'));
  const stage=el.querySelector<HTMLElement>('.gStage')!;
  const rings=Array.from(stage.querySelectorAll<HTMLElement>('.gPortal'));
  const ctx=gsap.context(()=>{
   const state={distance:0};
   const render=()=>{
    const y=state.distance;
    let i=0;
    while(i<4&&sections[i+1].offsetTop<=y)i++;
    const u=gsap.utils.clamp(0,1,(y-sections[i].offsetTop)/Math.max(1,sections[i+1].offsetTop-sections[i].offsetTop));
    const p=i+u,n=Math.round(p),gap=Math.abs(p-n);
    progress.current=p;setView(v=>v===n?v:n);
    if(!stage.querySelector('canvas[data-ready]')){
     rings.forEach((ring,index)=>{
      const depth=(index/8+p*.38)%1;
      ring.style.transform='translate(-50%,-50%) scale('+Math.pow(14,depth-1)*1.7+')';
      ring.style.opacity=String(Math.min(1,depth*9,(1-depth)*9));
     });
    }
    stage.style.setProperty('--veil',String(gsap.utils.clamp(0,1,(.5-gap)*4)));
    stage.style.setProperty('--travel',String(p/5));
    stage.style.setProperty('--side',String(Math.cos(p*Math.PI)));
    // Keep the original desktop camera and alternating text zoom. At phone and
    // tablet widths the same camera moves while text remains in native flow.
    if(!compact)sections.forEach((section,j)=>{
     const d=p-j,opacity=gsap.utils.clamp(0,1,(.47-Math.abs(d))*4.8);
     if(!opacity){gsap.set(section,{y:0,xPercent:0,scale:1,opacity:0,visibility:'hidden',pointerEvents:'none'});return}
     const hold=(y-section.offsetTop)*.78;
     gsap.set(section,{y:hold,xPercent:(j%2?1:-1)*d*38,scale:1+d*.46,opacity,visibility:'visible',pointerEvents:opacity>.2?'auto':'none'});
    });
   };
   gsap.to(state,{distance:()=>sections[5].offsetTop,ease:'none',onUpdate:render,
    scrollTrigger:{trigger:el,start:'top top',end:()=>'+='+sections[5].offsetTop,scrub:compact?.18:.28,invalidateOnRefresh:true}});
   render();
   const onHash=()=>{const i=sections.findIndex(section=>section.id&&'#'+section.id===location.hash);if(i>=0)jump(i,'instant')};
   onHash();window.addEventListener('hashchange',onHash);
   return()=>window.removeEventListener('hashchange',onHash);
  },el);
  return()=>ctx.revert()
 },[flying,compact]);
 return <div id="top" className={'gTrack'+(flying?' flying':'')+(compact?' compact':'')} ref={track}>
 <div className="gStage" data-scene={view}><div className="gLens">
 <div className="gPortalBackdrop" aria-hidden="true">{Array.from({length:8},(_,i)=><i className="gPortal" key={i} style={{transform:'translate(-50%,-50%) scale('+Math.pow(14,i/8-1)*1.7+')'}}/>)}</div>
 <img src="/ghost.svg" alt="" width="600" height="600"/>
 {flying&&<Suspense fallback={null}><Sculpture progress={progress}/></Suspense>}
 </div><div className="gCaption">
 <span>0{view+1} / 06 &nbsp; {view?chapters[view-1].tag:'GhostQA'}</span>
 {flying&&<nav aria-label="Tour chapters">{['Start',...chapters.map(c=>c.tag)].map((tag,i)=><button key={tag} title={tag} aria-label={tag} aria-current={view===i?'step':undefined} onClick={()=>jump(i)}/>)}</nav>}
 {motion&&<button onClick={()=>{const index=view;setPause(!pause);requestAnimationFrame(()=>jump(index,'instant'))}} aria-label={pause?'Play 3D animation':'Pause 3D animation'}>{pause?<Play size={15}/>:<Pause size={15}/>}</button>}</div></div>
 <div className="gCopy"><section className="gStart">
 <div className="gLabel"><span/>Website QA &amp; technical SEO</div>
 <h1>Catch bugs <br/>before <em>launch.</em></h1>
 <p>See how your site fits a phone, check what search engines can read and turn findings into fixes.</p>
 <form className="gAuditForm" onSubmit={e=>{e.preventDefault();if(!url.trim())return;setPendingUrl(url.trim());nav(user?'/app':'/register')}}>
 <Globe2 size={19}/><input aria-label="Website URL" inputMode="url" autoComplete="url" required placeholder="yourwebsite.com" value={url} onChange={e=>setUrl(e.target.value)}/>
 <button type="submit" className="gBtn">Start audit <ArrowRight size={17}/></button></form>
 <a href="#product" className="gText">Explore scan capabilities <ArrowDown size={16}/></a></section>
 {chapters.map(({tag,id,title,detail,icon:Icon,label,link},i)=><section key={id} className="gStop" id={id}><article>
 <div className="gLabel"><Icon size={18}/>{tag}</div><h2>{title}</h2><p>{detail}</p><SceneDetail i={i}/><a href={link} className="gText">{label} <ArrowUpRight size={16}/></a>
 </article></section>)}</div></div>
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
    gsap.utils.toArray<HTMLElement>('.gReveal').forEach(el=>gsap.fromTo(el,{y:28,opacity:.65},{y:0,opacity:1,duration:.65,ease:'power2.out',scrollTrigger:{trigger:el,start:'top 88%',once:true}}));
    gsap.utils.toArray<HTMLElement>('.gConnector').forEach(el=>{
     gsap.fromTo(el.querySelector('.gConnectorLine'),{scaleX:.12},{scaleX:1,ease:'none',scrollTrigger:{trigger:el,start:'top 92%',end:'bottom 35%',scrub:.3}});
     gsap.fromTo(el.querySelector('.gConnectorDot'),{left:'8%'},{left:'92%',ease:'none',scrollTrigger:{trigger:el,start:'top 92%',end:'bottom 35%',scrub:.3}});
    });
   },root);return()=>ctx.revert()
  });
  mm.add('(min-width: 900px) and (prefers-reduced-motion: no-preference)',()=>{
   const ctx=gsap.context(()=>{
    gsap.fromTo('.gAboutArt',{y:24,scale:.94},{y:-10,scale:1,scrollTrigger:{trigger:'.gAbout',start:'top bottom',end:'bottom 50%',scrub:.5}});
   },root);return()=>ctx.revert()
  });
  const target=document.getElementById(location.hash.slice(1));if(target)target.scrollIntoView();
  return()=>mm.revert()
 },[]);
 return <div className="studio" ref={root}><Header/><main><Journey/><Connector/>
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
