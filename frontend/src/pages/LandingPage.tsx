import {lazy,Suspense,useLayoutEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {ArrowRight,ArrowUpRight,ArrowUp,Globe2,CheckCircle2,AlertCircle,Menu,X,ScanLine,Camera,FileCode2} from 'lucide-react';
import {Button} from '@mui/material';
import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {useAppStore} from '../stores/appStore';
import {GhostLogo} from '../components/GhostLogo';
import './studio.css';
gsap.registerPlugin(ScrollTrigger);
const Sculpture=lazy(()=>import('../components/Sculpture'));
const email='business@superagento.in';
function Header(){
 const {user}=useAppStore();const [open,set]=useState(false);
 return <header className="topline"><Link to="/" aria-label="GhostQA home"><GhostLogo/></Link>
 <nav className={open?'expanded':''} onClick={()=>set(false)}><a href="/#product">Product</a><a href="/#why">Why GhostQA</a><Link to="/robots">Tools</Link><Link to="/pricing">Pricing</Link><Link to="/docs">Docs</Link><Link to="/api-reference">API reference</Link></nav>
 <div>{!user&&<Link to="/login">Sign in</Link>}<Button className="ink" component={Link} to={user?'/app':'/register'}>{user?'Workspace':'Get started'} <ArrowUpRight size={17}/></Button><button className="hamb" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>set(!open)}>{open?<X/>:<Menu/>}</button></div></header>
}
export function PricingPage(){return <div className="studio"><Header/><main className="pricing"><Waves/><h1>Contact us at</h1><a href={'mailto:'+email}>{email} <ArrowUpRight/></a></main></div>}
function Waves(){
 const ref=useRef<HTMLCanvasElement>(null);
 useLayoutEffect(()=>{
 const el=ref.current!,ctx=el.getContext('2d');if(!ctx)return;
 let frame=0,visible=true,offset=0;
 const draw=()=>{
 const w=el.width,h=el.height;ctx.clearRect(0,0,w,h);
 for(let side=0;side<2;side++){
 ctx.save();if(side){ctx.translate(w,0);ctx.scale(-1,1)}
 const grad=ctx.createLinearGradient(0,0,w*.46,0);grad.addColorStop(0,'#1d48ff99');grad.addColorStop(.42,'#407bff70');grad.addColorStop(1,'#80acff00');ctx.strokeStyle=grad;ctx.lineWidth=w/1650;
 for(let i=0;i<106;i++){const f=i/105,a=f*3.8+side*.8+offset;
 ctx.beginPath();ctx.moveTo(-w*.06,h*(.19+.48*f+.065*Math.sin(a)));
 ctx.bezierCurveTo(w*(.17+.08*Math.sin(a)),h*(.1+.69*f),w*(.08+.1*Math.cos(a)),h*(.82-.42*f),w*.48,h*(.76+.1*Math.cos(a)));ctx.stroke()}
 ctx.restore()}
 };
 const resize=new ResizeObserver(()=>{el.width=Math.min(el.clientWidth*1.6,2400);el.height=el.clientHeight*1.6;draw()});resize.observe(el);
 const obs=new IntersectionObserver(([e])=>{visible=e.isIntersecting});obs.observe(el);
 const mm=gsap.matchMedia();mm.add('(prefers-reduced-motion: no-preference)',()=>{const st=ScrollTrigger.create({trigger:el,start:'top top',end:'bottom top',onUpdate:t=>{offset=t.progress*3;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(visible)draw()})}});return()=>st.kill()});
 return()=>{mm.revert();resize.disconnect();obs.disconnect();cancelAnimationFrame(frame)}
 },[]);return <canvas ref={ref} aria-hidden className="waves"/>
}
function Example(){
 const [fixed,set]=useState(false);
 return <section id="product" className="demo">
 <div className="demohead"><div><span className="dot"/> Example audit <b> / </b> studio.example</div><div className="switch">{['Before','After fixes'].map((l,i)=><button key={l} aria-pressed={fixed===!!i} onClick={()=>set(!!i)}>{l}</button>)}</div></div>
 <div className="demobody" key={String(fixed)}><div className="gauge"><div style={{background:'conic-gradient(#3856f5 '+(fixed?100:75)+'%,#e5eaff 0)'}}><span>{fixed?8:6}<small>/8</small></span></div><strong>SEO checks passed</strong></div>
 <div className="findings" aria-live="polite">{[['Page title','Studio — Independent design'],['Primary heading',fixed?'One H1':'Missing H1'],['Canonical URL',fixed?'https://studio.example/':'Not declared'],['Document language','English']].map(([k,v],i)=>{const pass=fixed||i===0||i===3;return <div key={k}>{pass?<CheckCircle2 color="#047759" size={19}/>:<AlertCircle color="#ac5407" size={19}/>}<strong>{k}</strong><span>{v}</span></div>})}</div></div></section>
}
export function LandingPage(){
 const root=useRef<HTMLDivElement>(null),nav=useNavigate(),{user,setPendingUrl}=useAppStore();const [url,setUrl]=useState('');
 useLayoutEffect(()=>{const mm=gsap.matchMedia();mm.add('(prefers-reduced-motion: no-preference)',()=>{
 const c=gsap.context(()=>{
 gsap.from('.introline',{y:24,opacity:0,stagger:.075,duration:.65,ease:'power3.out'});
 gsap.from('.demo',{rotationX:12,y:22,transformPerspective:1300,scrollTrigger:{trigger:'.demo',start:'top 92%',end:'center 64%',scrub:.6}});
 gsap.from('.service',{y:32,opacity:0,stagger:.12,scrollTrigger:{trigger:'.services',start:'top 85%',once:true}});
 root.current?.querySelectorAll('.editorial').forEach(section=>gsap.from(section,{y:24,opacity:0,duration:.55,scrollTrigger:{trigger:section,start:'top 92%',once:true}}));
 gsap.from('.outro h2 span',{yPercent:110,stagger:.04,duration:.7,ease:'power3.out',scrollTrigger:{trigger:'.outro',start:'top 76%',once:true}});
 gsap.from('.outro .ink',{scale:.8,scrollTrigger:{trigger:'.outro',start:'top bottom',end:'center 75%',scrub:.4}});
 },root);return()=>c.revert()});return()=>mm.revert()},[]);
 return <div ref={root} className="studio"><Header/><main>
 <div className="hero"><Waves/><div className="introline kicker"><ScanLine size={18}/> Visual QA and technical SEO</div>
 <h1 className="introline">Check your site<br/>before <em>launch.</em></h1>
 <p className="introline">Review desktop and mobile layouts, check search visibility and send specific fixes to your coding agent.</p>
 <form className="introline" onSubmit={e=>{e.preventDefault();if(!url.trim())return;setPendingUrl(url.trim());nav(user?'/app':'/register')}}><Globe2 size={20}/><input required aria-label="Website URL" placeholder="Enter your website URL" value={url} onChange={e=>setUrl(e.target.value)}/><Button type="submit" className="ink">Start audit <ArrowRight size={18}/></Button></form>
 <a className="introline examplelink" href="#product">Explore a sample report ↓</a></div>
 <Example/>
 <section className="services"><h2>What Deep Scan checks</h2><div>{[[ScanLine,'Check the source','See the title, canonical URL, indexing directives and other signals in the HTML your server returns.'],[Camera,'Capture the page','Compare desktop and mobile previews. Find small controls, missing image descriptions and pages that scroll sideways.'],[FileCode2,'Prepare the fix','Copy an evidence-based repair prompt and download drafts of robots.txt and llms.txt.']].map(([Icon,title,detail]:any)=><article key={title} className="service"><Icon size={32}/><h3>{title}</h3><p>{detail}</p></article>)}</div></section>
 <section className="editorial" id="why"><div><small>Why GhostQA</small><h2>Give your coding agent a better bug report.</h2><p>A desktop preview can hide a checkout button that slips off a phone screen. Test the deployed URL, copy the finding and compare the next release against the same page.</p><Link to="/docs">Read the scanning guide <ArrowUpRight size={17}/></Link></div>
 <div className="specimen"><small>Example repair prompt · Mobile</small><h3>Checkout overflows at 390 px</h3><p>At 390 × 844, the order summary extends 28 pixels past the right edge. Check the minimum width of the price columns. Keep the total visible without horizontal scrolling.</p><hr/><p>Verify at 390 px and 1280 px. Preserve the desktop layout.</p></div></section>
 <section className="editorial" id="tools"><div><small>Developer tools</small><h2>Get ready for crawlers.</h2></div><div className="toolbox">
 <Link to="/robots">robots.txt generator <ArrowUpRight/></Link>
 <Link to={user?'/app/seo':'/register'}>SEO audit and llms.txt drafts <ArrowUpRight/></Link>
 <Link to="/api-reference">Scan API reference <ArrowUpRight/></Link></div></section>
 <section className="editorial" id="about"><div><small>About us</small><h2>Built for developers who also do QA.</h2><p>We built GhostQA for solo developers and small teams who write code, review the interface and ship client sites themselves. Our goal is to make each finding easy to reproduce and each fix easy to verify.</p><a href={'mailto:'+email}>Talk to us <ArrowUpRight size={17}/></a></div>
 <div className="questions" id="faq"><h3>Common questions</h3>
 {[
 ['What can I scan?','Use a public HTTPS page you own or have permission to test. Deep Scan checks the page and up to four links found in its HTML.'],
 ['How is the search score calculated?','It’s the share of source HTML checks that passed across audited pages. Actual search rankings depend on many other factors.'],
 ['Are screenshots private?','Your account has 10 MB for compressed previews. They expire after four days. You can delete them earlier in the inspector.'],
 ['Why might a preview look different?','The browser loads resources from the same origin only. An external font or image may be missing. Confirm findings in your own browser before making changes.']
 ].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
 </main><footer className="outro"><Suspense fallback={null}><Sculpture/></Suspense><h2 aria-label="GhostQA">{Array.from('GhostQA').map((l,i)=><span aria-hidden key={i}>{l}</span>)}</h2><Button component={Link} to={user?'/app':'/register'} className="ink">Audit a website <ArrowUpRight size={18}/></Button>
 <nav className="directory" aria-label="Footer">
 <div><b>Product</b><a href="#product">Sample audit</a><a href="#why">Why GhostQA</a><Link to="/pricing">Pricing</Link></div>
 <div><b>Tools</b><Link to="/robots">robots.txt generator</Link><Link to="/app/seo">SEO &amp; discovery</Link><Link to="/app/scans">Scan history</Link></div>
 <div><b>Resources</b><Link to="/docs">Documentation</Link><Link to="/api-reference">API reference</Link><a href="#faq">FAQ</a></div>
 <div><b>Company</b><a href="#about">About us</a><a href={'mailto:'+email}>Contact us</a><Link to="/app">Workspace</Link></div></nav>
 <div className="footlinks"><a href={'mailto:'+email}>{email}</a><button aria-label="Back to top" onClick={()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}><ArrowUp/></button></div></footer></div>
}
