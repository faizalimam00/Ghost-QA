import {useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {ArrowUpRight,Menu,X} from 'lucide-react';
import {GhostLogo} from './GhostLogo';
import {useAppStore} from '../stores/appStore';
import '../pages/studio.css';
export function Header(){
 const {user}=useAppStore();const [open,set]=useState(false);
 const {pathname}=useLocation();
 return <header className="gNav" onKeyDown={e=>{if(e.key==='Escape')set(false)}}>
 <Link to="/" aria-label="GhostQA home" onClick={()=>set(false)}><GhostLogo/></Link>
 <nav id="site-nav" aria-label="Main" className={open?'expanded':''} onClick={()=>set(false)}>
 {Object.entries({'/#product':'Product','/#why':'Why GhostQA','/robots':'Tools','/pricing':'Pricing','/docs':'Docs','/api-reference':'API'}).map(([to,name])=><a key={to} href={to} aria-current={pathname===to?'page':undefined}>{name}</a>)}
 {!user&&<Link to="/login">Sign in</Link>}</nav>
 <Link className="gBtn" to={user?'/app':'/register'}>{user?'Workspace':'Get started'} <ArrowUpRight size={16}/></Link>
 <button className="hamb" aria-label="Toggle menu" aria-controls="site-nav" aria-expanded={open} onClick={()=>set(!open)}>{open?<X/>:<Menu/>}</button></header>
}
