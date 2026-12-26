import {useEffect,useState} from 'react';
import {Alert,Button,LinearProgress,TextField} from '@mui/material';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {ArrowUpRight,Camera,Globe2,ScanLine,Search} from 'lucide-react';
import {apiRequest} from '../services/api';
import {useAppStore} from '../stores/appStore';
import {NewScanDialog} from '../components/NewScanDialog';
import type {ScanSummary} from '../types/api';
import './overview.css';
type Row=ScanSummary & {quality_reviews:number;reviews:number};
type Summary={metrics:{total_websites:number;completed_scans:number;checks:number;quality_reviews:number;reviews:number;storage:number;captures:number;capture_unlimited?:boolean};recent_scans:Row[]};
const date=(d:string)=>new Date(d).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
export function DashboardPage(){
 const {pendingUrl,setPendingUrl,themeMode}=useAppStore();
 const [initial]=useState(pendingUrl),[open,setOpen]=useState(!!initial),[search,setSearch]=useState('');
 useEffect(()=>{if(pendingUrl)setPendingUrl('')},[pendingUrl,setPendingUrl]);
 const {data,isError,refetch,isFetching}=useQuery({queryKey:['dashboard-summary'],queryFn:()=>apiRequest<Summary>('/api/v1/dashboard/summary'),refetchOnMount:'always',refetchInterval:q=>q.state.data?.recent_scans.some(s=>['running','queued'].includes(s.status))?4000:false});
 const m=data?.metrics,rows=data?.recent_scans||[],recent=rows.filter(s=>s.target_url.toLowerCase().includes(search.trim().toLowerCase()));
 const pct=m?.checks?Math.round(100*(m.checks-m.reviews)/m.checks):null;
 return <div className={'overview '+themeMode}>
 <div className="oheader"><h1>Workspace overview</h1><Link to="/app/robots">Generate robots.txt <ArrowUpRight size={16}/></Link></div>
 {isFetching&&!data&&<LinearProgress/>}{isError&&<Alert severity="error" action={<Button onClick={()=>refetch()}>Retry</Button>}>Unable to load your audits.</Alert>}
 {m&&<><div className="metrics">
 <section className="primarymetric"><div>SEO checks passed</div><strong>{pct===null?'—':pct+'%'}</strong><span>{m.checks? (m.checks-m.reviews).toLocaleString()+' of '+m.checks.toLocaleString()+' checks passed':'Run a scan to get your first result'}</span>
 <div className="meter"><i style={{width:(pct||0)+'%'}}/></div></section>
 <section><div><ScanLine size={19}/>Completed audits</div><strong>{m.completed_scans}</strong><Link to="/app/projects">{m.total_websites} {m.total_websites===1?'website':'websites'} <ArrowUpRight size={16}/></Link></section>
 <section><div><Camera size={19}/>Screenshot storage</div><strong>{(m.storage/1000000).toFixed(2)} <small>{m.capture_unlimited?"MB · dev":"/ 10 MB"}</small></strong><span>{m.captures} sets · 4-day retention</span>{!m.capture_unlimited&&<div className="meter"><i style={{width:Math.min(100,m.storage/100000)+'%'}}/></div>}</section>
 </div>
 <div className="breakdown"><section><div className="oheader"><h2>Recent source checks</h2><Link to="/app/seo">Open SEO report <ArrowUpRight size={16}/></Link></div>
 {rows.some(s=>s.checks_completed)?<div className="runs">{rows.filter(s=>s.checks_completed).slice(0,5).map(s=><Link key={s.id} to={'/app/scans/'+s.id} title={s.target_url+' · '+(s.reviews+s.quality_reviews)+' to review'}><b>{new URL(s.target_url).hostname}<time>{new Date(s.created_at).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})}</time></b><div><i style={{width:(1-(s.reviews+s.quality_reviews)/s.checks_completed)*100+'%'}}/></div><span>{s.checks_completed-s.reviews-s.quality_reviews} / {s.checks_completed}</span></Link>)}</div>:<p className="empty">Completed audits will show how many checks passed on each run.</p>}
 <div className="legend"><i/> Passed <i/> Review</div></section>
 <section><h2>Needs review</h2><strong>{m.reviews+m.quality_reviews}</strong><span>{m.reviews} SEO · {m.quality_reviews} source quality</span>{rows.filter(s=>s.reviews+s.quality_reviews>0).slice(0,3).map(s=><Link className="review" key={s.id} to={'/app/scans/'+s.id}><Globe2 size={16}/><b>{new URL(s.target_url).hostname}</b>{s.reviews+s.quality_reviews}<ArrowUpRight size={15}/></Link>)}</section></div>
 <section className="history"><div className="oheader"><h2>Recent scans</h2><TextField size="small" label="Filter by website" value={search} onChange={e=>setSearch(e.target.value)} InputProps={{endAdornment:<Search size={17}/>}}/></div>
 {recent.slice(0,8).map(s=><Link className="auditrow" key={s.id} to={'/app/scans/'+s.id}><Globe2 size={19}/><b>{s.target_url.replace(/^https?:\/\//,'')}</b><span>{date(s.created_at)}</span><span>{s.pages_tested} {s.pages_tested===1?'page':'pages'}</span><span className={'state '+s.status}>{s.status}</span><ArrowUpRight size={17}/></Link>)}
 {!recent.length&&<p className="empty">{rows.length?'No matching scans.':'Start a scan to see your first report here.'}</p>}<Link to="/app/scans">All scans <ArrowUpRight size={16}/></Link></section></>}
 {open&&<NewScanDialog open onClose={()=>setOpen(false)} initialUrl={initial} initialMode="deep"/>}</div>
}
