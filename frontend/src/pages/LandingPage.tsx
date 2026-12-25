import {useLayoutEffect,useRef,useState,lazy,Suspense} from 'react';
import {Button} from '@mui/material';
import {ArrowUpRight,ArrowRight,Globe,RotateCcw,ScanLine,FileText,Camera} from 'lucide-react';
import {Link,useNavigate} from 'react-router-dom';
import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {useAppStore} from '../stores/appStore';
import './studio.css';
gsap.registerPlugin(ScrollTrigger);
const Sculpture=lazy(()=>import('../components/Sculpture'));
const mark=<span className="word"><i><ScanLine size={23}/></i>GhostQA</span>;
export function LandingPage(){
 const root=useRef<HTMLDivElement>(null),nav=useNavigate();
 const {user,setPendingUrl}=useAppStore();
 const [url,setUrl]=useState(''),[replay,play]=useState(0);
 useLayoutEffect(()=>{
 const mm=gsap.matchMedia();
 mm.add('(prefers-reduced-motion: no-preference)',()=>{
 const ctx=gsap.context(()=>{
 gsap.from('.rise',{y:22,opacity:0,stagger:.09,duration:.72,ease:'power3.out'});
 gsap.to('.mast',{scrollTrigger:{trigger:'.intro',start:'top top',end:'+=160',scrub:true},height:64,backgroundColor:'rgba(250,250,247,.96)'});
 gsap.utils.toArray<HTMLElement>('.reveal').forEach(el=>gsap.from(el,{y:48,opacity:0,duration:.8,ease:'power3.out',scrollTrigger:{trigger:el,start:'top 94%',once:true}}));
 gsap.from('.last .go',{scale:.78,scrollTrigger:{trigger:'.last',start:'top 90%',end:'center 60%',scrub:.5}});
 },root);
 return ()=>ctx.revert();
 });return ()=>mm.revert();
 },[]);
 useLayoutEffect(()=>{
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const c=gsap.context(()=>{
 const t=gsap.timeline({defaults:{ease:'power3.inOut',duration:1.15}});
 t.fromTo('.sample',{rotationY:-18,rotationX:12,rotationZ:-6},{rotationY:-8,rotationX:4,rotationZ:2},.8)
 .from('.chart',{xPercent:-24,yPercent:38,rotation:9},.95).from('.mini',{xPercent:25,yPercent:-53,rotation:-15},1.05)
 .from('.sample h3',{xPercent:30,yPercent:78},1).from('.good',{opacity:0,scale:.7},1.8)
 .to('.bad',{opacity:0,y:-14,duration:.35},1.32);
 },root);return ()=>c.revert();
 },[replay]);
 return <div className="studio" ref={root}>
 <header className="mast"><div className="wrap"><Link to="/">{mark}</Link><nav><a href="#tools">Product</a><Link to="/docs">Docs</Link><Link to="/api-reference">API reference</Link></nav><div className="actions">{!user&&<Link to="/login">Sign in</Link>}<Button className="go" component={Link} to={user?'/app':'/register'}>{user?'Workspace':'Get started'} <ArrowUpRight size={17}/></Button></div></div></header>
 <main><section className="wrap intro"><div className="copy"><div className="rise eyebrow">Website QA &amp; SEO</div><h1 className="rise">Catch it<br/>before <em>they</em><br/><em>do.</em></h1>
 <p className="rise">Check your site’s search visibility, capture the page in a browser, and turn findings into fixes for your coding agent.</p>
 <form className="rise" onSubmit={e=>{e.preventDefault();if(!url.trim())return;setPendingUrl(url.trim());nav(user?'/app':'/register')}}><Globe size={20}/><input aria-label="Website URL" placeholder="yourwebsite.com" required value={url} onChange={e=>setUrl(e.target.value)}/><Button type="submit" className="go">Start audit <ArrowRight size={18}/></Button></form>
 <small className="rise">For public HTTPS sites you have permission to test.</small></div>
 <div className="stage"><div className="sample"><div className="chrome"><b>● ● ●</b> &nbsp; &nbsp; &nbsp; studio.example</div><div className="inside"><strong>✳ &nbsp;Forma</strong><h3>Weekly overview</h3><div className="chart"><small>Visitors</small><h2>24,806</h2><div className="bars">{[22,36,30,57,44,67,62,93,79,100,91,98].map((n,i)=><i key={i} style={{height:n+'%'}}/>)}</div></div>
 <div className="mini"><small>Traffic</small><div/><small>Direct · Search</small></div></div></div>
 <span className="bad">Layout overlap</span><span className="good">✓ &nbsp; Aligned</span>
 <button className="replay" onClick={()=>play(v=>v+1)}><RotateCcw size={14}/> Replay layout demo</button></div></section>
 <section className="wrap tools reveal" id="tools"><div className="eyebrow">From URL to report</div><h2>What’s on the page?</h2><div className="cols">{[[Globe,'Search readiness','Review eight checks per page, from HTTP status to headings, canonicals and image alt attributes.'],[Camera,'Browser capture','Save a private desktop screenshot from a completed audit. Captures expire after four days.'],[FileText,'Files for launch','Draft robots.txt and llms.txt, then copy a repair prompt with the evidence from your report.']].map(([Icon,title,desc]:any)=><article key={title}><Icon size={32} strokeWidth={1.5}/><h3>{title}</h3><p>{desc}</p></article>)}</div></section>
 <section className="wrap voices reveal"><div className="eyebrow">Illustrative testimonials · Sample copy</div><div className="cols">{['“I could see which pages were missing titles before I sent the site to my client.”','“The screenshot gave our designer and developer a shared starting point.”','“I pasted the SEO findings into my coding agent and knew what to check next.”'].map((q,i)=><blockquote key={q}>{q}<small>{['Freelance developer','Design studio','Solo founder'][i]} · Example</small></blockquote>)}</div></section>
 <footer className="last"><Suspense fallback={null}><Sculpture/></Suspense><div className="wrap"><h2>Ready to ship?</h2><Button className="go" component={Link} to={user?'/app':'/register'}>Audit your website <ArrowUpRight size={19}/></Button><div className="base">{mark}<Link to="/docs">Documentation</Link><Link to="/api-reference">API reference</Link></div></div></footer></main></div>
}
