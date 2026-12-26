import {Header} from '../components/Header';
import {lazy,Suspense,useLayoutEffect,useRef,useState} from 'react';
import {Link,useNavigate,useLocation} from 'react-router-dom';
import {ArrowRight,ArrowUpRight,ArrowDown,ArrowUp,Globe2,Menu,X,Check,AlertCircle,Pause,Play,Monitor,Smartphone,ShieldCheck,Braces,Terminal,ScanLine,Copy} from 'lucide-react';
import {Button} from '@mui/material';
import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {useAppStore} from '../stores/appStore';
import {GhostLogo} from '../components/GhostLogo';
import './studio.css';
gsap.registerPlugin(ScrollTrigger);
const Sculpture=lazy(()=>import('../components/Sculpture'));
const email='business@superagento.in';
export function PricingPage(){return <div className="studio"><Header/><main className="gPrice"><h1>Contact us at</h1><a href={'mailto:'+email}>{email}<ArrowUpRight/></a></main></div>}
const chapters=[
 {id:'why',tag:'About GhostQA',title:'One URL. Two views.',detail:'We built GhostQA for people who ship their own sites. Deep Scan captures the first screen at desktop and phone widths, then flags layout problems you can inspect.',icon:Smartphone,link:'#product',label:'Explore a real report'},
 {id:'source',tag:'Search readiness',title:'Read the HTML your server sends.',detail:'A heading can appear in the browser and still be missing from the source. Check titles, headings and canonical URLs across up to five pages.',icon:ScanLine,link:'/robots',label:'Generate robots.txt'},
 {id:'privacy',tag:'Privacy',title:'Keep previews private.',detail:'Only your account can open its previews. GhostQA limits browser requests to the same origin, compresses each image and expires it after four days. Delete previews sooner from the inspector.',icon:ShieldCheck,link:'/docs#visual',label:'Read the capture guide'},
 {id:'handoff',tag:'AI coding workflow',title:'Give your agent a reproducible task.',detail:'Copy a repair prompt from the inspector into your coding assistant. It includes the URL, screen sizes and observed failures. You choose what to share.',icon:Terminal,link:'/docs#seo',label:'Explore repair prompts'},
 {id:'automation',tag:'API & automation',title:'Check the next release.',detail:'Start an authorized scan from your deployment workflow. Compare the same URL across releases and review each changed search check alongside saved desktop previews.',icon:Braces,link:'/api-reference',label:'Read the API reference'}
];
function Example(){
 const [mobile,setMobile]=useState(false),[fixed,setFixed]=useState(false);
 const [copied,setCopied]=useState('');
 const prompt='Review https://ghostqa.pages.dev/ at 1280 × 800. Seven of fourteen sampled controls were smaller than 24 × 24 CSS pixels. Inspect their spacing and enlarge cramped targets. Retest at 390 × 844.';
 return <section className="gReport" id="product">
 <div className="gWrap"><div className="gLabel">Product tour / 01</div><h2>Inside a real scan.</h2>
 <p>GhostQA’s own homepage on 26 December 2026, before this redesign.</p>
 <div className="gWindow">
 <div className="gWindowHead"><span><GhostLogo compact/>ghostqa.pages.dev</span>
 <div className="gTabs">{['Desktop','Mobile'].map((name,i)=><button key={name} aria-pressed={mobile===!!i} onClick={()=>setMobile(!!i)}>{i?<Smartphone size={16}/>:<Monitor size={16}/>}{name}</button>)}</div></div>
 <div className="gSample" key={String(mobile)}><div>
 <div className="gLabel">Layout checks</div><strong>{mobile?'4':'3'}<small> / 4</small></strong><p>{mobile?'390 × 844':'1280 × 800'} px</p>
 </div><div>{[['Responsive viewport','Device width'],['Horizontal overflow','0 px'],['Small controls',mobile?'0 of 8':'7 of 14'],['Small text',mobile?'0 of 7':'0 of 6']].map(([label,result],i)=><div className="gCheck" key={label}>{i===2&&!mobile?<AlertCircle color="#c74618" size={19}/>:<Check color="#10744e" size={19}/>}{label}<span>{result}</span></div>)}</div></div>
 <div className="gNote">Source HTML · 6 of 8 checks passed. Review the primary heading and canonical URL.</div></div>
 <div className="gSplit"><div><div className="gLabel">Interactive example / 02</div><h3>From finding to fix.</h3><p>Try the layout change, then copy the desktop finding for your coding agent.</p>
 <button className="gText" onClick={async()=>{try{await navigator.clipboard.writeText(prompt);setCopied('Prompt copied')}catch{setCopied(prompt)}}}><Copy size={16}/> Copy repair prompt</button><div role="status">{copied}</div></div>
 <div className="gMini"><div className="gTabs">{['Before','After fixes'].map((n,i)=><button key={n} aria-pressed={fixed===!!i} onClick={()=>setFixed(!!i)}>{n}</button>)}</div>
 <div className={'gTargets '+(fixed?'fixed':'')} aria-hidden>{['−','1','+'].map(t=><span key={t}>{t}</span>)}</div><div aria-live="polite">{fixed?'44 px controls with room to tap':'20 px controls with tight spacing'}</div></div></div>
 </div></section>
}
function SceneDetail({i}:{i:number}){
 if(i===0)return <div className="gWidths"><Monitor/>1280 × 800 <Smartphone/>390 × 844</div>;
 if(i===1)return <code>&lt;link rel="canonical" href="https://example.com/" /&gt;</code>;
 if(i===2)return <div className="gWidths">10 MB per account <span/> 4-day expiry</div>;
 if(i===3)return <code>“Reproduce the overflow at 390 px. Keep the total visible and retest at 1280 px.”</code>;
 return <code>POST /api/v1/scans<br/>{'{"mode":"deep", …}'}</code>
}
function Journey(){
 const track=useRef<HTMLDivElement>(null),progress=useRef(0);
 const [view,setView]=useState(0),[motion,setMotion]=useState(false),[pause,setPause]=useState(false);
 const nav=useNavigate(),{user,setPendingUrl}=useAppStore(),[url,setUrl]=useState('');
 useLayoutEffect(()=>{
  const el=track.current!,mq=matchMedia('(min-width: 761px) and (prefers-reduced-motion: no-preference)');
  const change=()=>setMotion(mq.matches);change();mq.addEventListener('change',change);
  const mm=gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)',()=>{
   const ctx=gsap.context(()=>{
    gsap.from('.gStart > *',{y:15,opacity:0,duration:.52,stagger:.055,ease:'power2.out'});
    el.querySelectorAll('.gStop article').forEach(article=>gsap.from(article,{scale:.89,y:38,transformOrigin:'left center',scrollTrigger:{trigger:article,start:'top bottom',end:'center 58%',scrub:.45}}));
    ScrollTrigger.create({trigger:el,start:'top top',end:'bottom bottom',onUpdate:self=>{progress.current=Math.min(5,5*self.progress);setView(Math.round(progress.current))}});
   },el);return()=>ctx.revert()
  });
  return()=>{mq.removeEventListener('change',change);mm.revert()};
 },[]);
 return <div className="gTrack" ref={track}>
 <div className="gStage" data-scene={view}><div className="gLens">
 <img src="/ghost.svg" alt="" width="600" height="600"/>
 {motion&&!pause&&<Suspense fallback={null}><Sculpture progress={progress}/></Suspense>}
 </div><div className="gCaption"><span>0{view+1} / 06 &nbsp; {view?chapters[view-1].tag:'GhostQA'}</span>
 {motion&&<button onClick={()=>setPause(!pause)} aria-label={pause?'Play 3D animation':'Pause 3D animation'}>{pause?<Play size={15}/>:<Pause size={15}/>}</button>}</div></div>
 <div className="gCopy"><section className="gStart">
 <div className="gLabel"><span/>Website QA &amp; technical SEO</div>
 <h1>Catch bugs<br/>before <em>launch.</em></h1>
 <p>See how your site fits a phone, check what search engines can read and turn findings into fixes.</p>
 <form onSubmit={e=>{e.preventDefault();if(!url.trim())return;setPendingUrl(url.trim());nav(user?'/app':'/register')}}>
 <Globe2 size={19}/><input aria-label="Website URL" inputMode="url" required placeholder="yourwebsite.com" value={url} onChange={e=>setUrl(e.target.value)}/>
 <Button type="submit" className="gBtn">Start audit <ArrowRight size={17}/></Button></form>
 <a href="#product" className="gText">Explore the scan report <ArrowDown size={16}/></a></section>
 {chapters.map(({tag,id,title,detail,icon:Icon,label,link},i)=><section key={id} className="gStop" id={id}><article>
 <div className="gLabel"><Icon size={18}/>0{i+1} / {tag}</div><h2>{title}</h2><p>{detail}</p><SceneDetail i={i}/><a href={link} className="gText">{label} <ArrowUpRight size={16}/></a>
 </article></section>)}</div></div>
}
const faq=[
 ['How does a scan work?','Enter a public HTTPS URL and confirm you have permission. Quick Scan checks one page. Deep Scan follows up to four additional links in the source HTML and captures the target page automatically.'],
 ['Does it test a real phone?','The inspector resizes the same Chromium page to 390 × 844. It checks responsive layout. Device hardware, other browsers and touch behavior need separate testing.'],
 ['What does the search score mean?','The score is the share of source HTML checks passed across the audited pages. It cannot predict rankings.'],
 ['Why might a screenshot look different?','The browser loads same-origin resources only. External images, fonts or scripts may be missing. Confirm findings in your browser before making changes.'],
 ['Does GhostQA send my site to an AI model?','The hosted version creates a prompt from your findings. You decide whether to paste it into a coding assistant.']
];
export function LandingPage(){
 const root=useRef<HTMLDivElement>(null),{user}=useAppStore();
 useLayoutEffect(()=>{
  const mm=gsap.matchMedia();mm.add('(prefers-reduced-motion: no-preference)',()=>{
   const ctx=gsap.context(()=>{
    gsap.from('.gWindow',{scale:.94,rotationX:9,transformPerspective:1100,scrollTrigger:{trigger:'.gWindow',start:'top bottom',end:'center 65%',scrub:.6}});
    gsap.from('.gFinal i',{x:0,y:0,rotate:0,scale:.3,scrollTrigger:{trigger:'.gFinal',start:'top bottom',end:'center 60%',scrub:.55}});
   },root);return()=>ctx.revert()
  });
  const target=document.getElementById(location.hash.slice(1));if(target)target.scrollIntoView();
  return()=>mm.revert()
 },[]);
 return <div className="studio" ref={root}><Header/><main><Journey/><Example/>
 <section className="gDark" id="tools"><div className="gWrap"><div className="gLabel">How it works</div><h2>From URL to release.</h2>
 <div className="gSteps">{[
 ['01','Scan a deployment','Inspect search signals and the first screen at two widths.','/docs#scan','Scan guide'],
 ['02','Prepare your files','Write crawl rules or build an llms.txt draft from your report.','/robots','robots.txt generator'],
 ['03','Verify the changes','Run the same URL again and compare the results with a previous scan.','/docs#compare','Comparison guide']
 ].map(([n,title,copy,link,label])=><a key={n} href={link}><b>{n}</b><h3>{title}</h3><p>{copy}</p><span>{label}<ArrowUpRight size={17}/></span></a>)}</div></div></section>
 <section className="gWrap gSplit" id="faq"><div><div className="gLabel">FAQ</div><h2>Good to know.</h2><Link to="/docs" className="gText">Browse the docs <ArrowUpRight size={17}/></Link></div><div>{faq.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
 </main><footer><section className="gFinal"><div><h2>Ready for<br/>one last check?</h2><Link className="gBtn" to={user?'/app':'/register'}>Audit your site <ArrowUpRight size={18}/></Link></div>
 <div className="gOrbit" aria-hidden>{Array.from({length:9},(_,i)=><i key={i} style={{transform:'rotate('+i*20+'deg) translateX('+i*4+'%)'}}/>)}<img src="/ghost.svg" loading="lazy" alt=""/></div></section>
 <div className="gWrap"><nav aria-label="Footer" className="gFoot">
 <div><GhostLogo/><a href={'mailto:'+email}>{email}</a></div>
 <div><b>Product</b><a href="#product">Scan report</a><a href="#why">About us</a><a href="#privacy">Privacy</a><Link to="/pricing">Pricing</Link></div>
 <div><b>Tools</b><Link to="/robots">robots.txt generator</Link><Link to="/app/seo">SEO &amp; discovery</Link><Link to="/app/scans">Scan history</Link></div>
 <div><b>Resources</b><Link to="/docs">Documentation</Link><Link to="/api-reference">API reference</Link><a href="#faq">FAQ</a><a href={'mailto:'+email}>Contact us</a></div></nav>
 <div className="gEnd">© 2026 GhostQA <a href="#top" onClick={e=>{e.preventDefault();window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}}>Back to top <ArrowUp size={16}/></a></div></div></footer></div>
}
