import {useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {ArrowUpRight,Menu,X} from 'lucide-react';
import {GhostLogo} from './GhostLogo';
import {useAppStore} from '../stores/appStore';
import '../pages/studio.css';
const links=[['/#product','Product'],['/#why','Why GhostQA'],['/robots','Tools'],['/pricing','Pricing'],['/docs','Docs'],['/api-reference','API']];
export function Header(){
 const {user}=useAppStore(),[open,setOpen]=useState(false);
 const {pathname,hash}=useLocation(),ref=useRef<HTMLElement>(null),toggle=useRef<HTMLButtonElement>(null);
 useEffect(()=>setOpen(false),[pathname,hash]);
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false)};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);toggle.current?.focus()}};
  const mq=matchMedia('(min-width: 1001px)'),resize=()=>{if(mq.matches)setOpen(false)};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);mq.addEventListener('change',resize);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);mq.removeEventListener('change',resize)};
 },[open]);
 return <header ref={ref} className={'gNav'+(open?' gNavOpen':'')}>
 <Link to="/" aria-label="GhostQA home" onClick={()=>setOpen(false)}><GhostLogo/></Link>
 <nav id="site-nav" aria-label="Main" className={open?'expanded':''}>
 {links.map(([to,name])=><a key={to} href={to} onClick={()=>setOpen(false)} aria-current={pathname+hash===to?'page':undefined}>{name}<ArrowUpRight className="gMobileArrow" size={16}/></a>)}
 {!user&&<Link to="/login" onClick={()=>setOpen(false)}>Sign in<ArrowUpRight className="gMobileArrow" size={16}/></Link>}
 </nav>
 <Link className="gBtn" to={user?'/app':'/register'} onClick={()=>setOpen(false)}>{user?'Workspace':'Get started'} <ArrowUpRight size={16}/></Link>
 <button ref={toggle} className="hamb" aria-label={open?'Close menu':'Open menu'} aria-controls="site-nav" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?<X size={22}/>:<Menu size={22}/>}</button></header>
}
