import {ReleaseReview} from '../components/ReleaseReview';
import {useEffect,useState} from 'react';
import {Alert,Box,Button,LinearProgress,MenuItem,Paper,Stack,TextField,Typography} from '@mui/material';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {Activity,ArrowUpRight,Camera,Globe2,Plus,RefreshCw,ScanLine,Search,ShieldAlert} from 'lucide-react';
import {apiRequest} from '../services/api';
import {useAppStore} from '../stores/appStore';
import {NewScanDialog} from '../components/NewScanDialog';
import {ScoreDisplay,StatusBadge} from '../components/SeverityBadge';
import type {ScanSummary,ScanDetail} from '../types/api';
import './overview.css';

type Row=ScanSummary & {quality_reviews?:number;reviews?:number};
type Summary={metrics:{total_websites:number;completed_scans:number;checks?:number;quality_reviews?:number;reviews?:number;capture_unlimited?:boolean;storage?:number;captures?:number;open_issues?:number;critical_issues?:number};recent_scans:Row[]};
const active=(s:Row)=>s.status==='running'||s.status==='queued';
const date=(d:string)=>new Date(d).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const clamp=(n:number)=>Math.max(0,Math.min(100,n));

export function DashboardPage(){
 const {pendingUrl,setPendingUrl,themeMode,htmlAudit}=useAppStore();
 const [initial]=useState(pendingUrl),[open,setOpen]=useState(!!initial),[search,setSearch]=useState(''),[status,setStatus]=useState('all');
 useEffect(()=>{if(pendingUrl)setPendingUrl('')},[pendingUrl,setPendingUrl]);
 const {data,isError,refetch,isFetching}=useQuery({queryKey:['dashboard-summary'],queryFn:()=>apiRequest<Summary>('/api/v1/dashboard/summary'),refetchOnMount:'always',refetchInterval:q=>q.state.data?.recent_scans.some(active)?4000:30000});
 const m=data?.metrics,rows=data?.recent_scans||[],recent=rows.filter(s=>s.target_url.toLowerCase().includes(search.trim().toLowerCase())&&(status==='all'||s.status===status));
 const pct=m?.checks?clamp(Math.round(100*(m.checks-(m.reviews||0))/m.checks)):null;
 const completed=rows.filter(s=>s.status==='completed');
 const scores=completed.filter(s=>s.quality_score!=null);
 const average=scores.length?Math.round(scores.reduce((n,s)=>n+s.quality_score!,0)/scores.length):null;
 const reviewCount=(s:Row)=>htmlAudit?(s.reviews||0)+(s.quality_reviews||0):s.issues_count;
 const latest=completed.find(s=>s.mode==='deep');
 const preview=useQuery({queryKey:['scan-detail',latest?.id],queryFn:()=>apiRequest<{scan:ScanDetail}>('/api/v1/scans/'+latest?.id),enabled:!!latest?.id});
 const report=preview.data?.scan;
 const cloudCapture=report?.config.capture as {expires?:number}|undefined;
 const screenshot=report?.screenshots?.[0];
 const image=report&&cloudCapture?.expires?'/api/v1/scans/'+report.id+'/capture?device=desktop&v='+cloudCapture.expires:screenshot?.image_url;
 const reviewing=completed.filter(s=>reviewCount(s)>0);
 const format=(n:number|undefined)=>n===undefined?'—':n.toLocaleString();
 return <div className={'overview '+themeMode}>
 <header className="overview-title">
 <div><Typography variant="body2" color="text.secondary">Workspace</Typography><h1>Overview</h1><Typography variant="body2" color="text.secondary">Monitor website quality, recent audits and findings.</Typography></div>
 <Stack direction="row" gap={1} flexWrap="wrap"><Button variant="outlined" disabled={isFetching} onClick={()=>refetch()} startIcon={<RefreshCw size={15}/>}>Refresh</Button><Button variant="contained" onClick={()=>setOpen(true)} startIcon={<Plus size={17}/>}>New scan</Button></Stack>
 </header>
 {isFetching&&!data&&<LinearProgress aria-label="Loading workspace"/>}
 {isError&&<Alert severity="error" action={<Button onClick={()=>refetch()}>Retry</Button>}>Unable to refresh your workspace.</Alert>}
 {m&&<>
 <div className="overview-metrics">
 <section className="overview-health"><span>{htmlAudit?'SEO checks passed':'Recent average quality score'}</span><strong>{htmlAudit?(pct===null?'—':pct+'%'):(average===null?'—':average+'/100')}</strong><div className="meter"><i style={{width:(htmlAudit?pct||0:average||0)+'%'}}/></div><small>{htmlAudit?(m.checks?format(m.checks-(m.reviews||0))+' of '+format(m.checks)+' checks passed':'No completed SEO checks'):(scores.length?scores.length+' scored recent audits':'No scored audits')}</small></section>
 <section><span><Globe2 size={16}/> Websites</span><strong>{format(m.total_websites)}</strong><Link to="/app/projects">Manage projects <ArrowUpRight size={14}/></Link></section>
 <section><span><ScanLine size={16}/> Completed audits</span><strong>{format(m.completed_scans)}</strong><Link to="/app/scans">Scan history <ArrowUpRight size={14}/></Link></section>
 <section><span>{htmlAudit?<Camera size={16}/>:<ShieldAlert size={16}/>} {htmlAudit?'Preview storage':'Open issues'}</span><strong>{htmlAudit?(m.storage===undefined?'—':(m.storage/1000000).toFixed(2)+' MB'):format(m.open_issues)}</strong><small>{htmlAudit?format(m.captures)+(m.capture_unlimited?' sets · development':' sets · 10 MB limit'):format(m.critical_issues)+' critical issues'}</small></section>
 </div>
 {rows.some(active)&&<Paper className="active-scans" sx={{p:2}}><Stack direction="row" alignItems="center" gap={1}><Activity size={18}/><h2>Active scans</h2></Stack>{rows.filter(active).map(s=><Box key={s.id} sx={{mt:2}}><div className="overview-row"><Link to={'/app/scans/'+s.id}>{s.target_url}</Link><StatusBadge status={s.status}/></div><LinearProgress aria-label={'Scan '+s.status} sx={{mt:1}}/><Typography variant="caption" color="text.secondary">{s.pages_tested} pages tested · {s.checks_completed} checks recorded</Typography></Box>)}</Paper>}
 <ReleaseReview runs={rows} start={()=>setOpen(true)}/>
 <div className="overview-grid">
 <section><div className="overview-row"><h2>{htmlAudit?'Recent check results':'Recent quality scores'}</h2><Link to={htmlAudit?'/app/seo':'/app/scans'}>Explore reports <ArrowUpRight size={14}/></Link></div>
 {completed.filter(s=>htmlAudit?s.checks_completed>0:s.quality_score!=null).slice(0,6).map(s=>{
 const value=htmlAudit?clamp(100*(s.checks_completed-reviewCount(s))/s.checks_completed):s.quality_score!;
 return <Link className="overview-chart-row" key={s.id} to={'/app/scans/'+s.id}><div><b>{s.target_url}</b><small>{date(s.created_at)}</small></div><div className="meter"><i style={{width:value+'%'}}/></div><span>{htmlAudit?Math.max(0,s.checks_completed-reviewCount(s))+'/'+s.checks_completed:Math.round(value)+'/100'}</span></Link>})}
 {!completed.some(s=>htmlAudit?s.checks_completed>0:s.quality_score!=null)&&<p className="overview-empty">Results appear after a completed audit.</p>}
 </section>
 <section><div className="overview-row"><h2>Needs review</h2><ShieldAlert size={18}/></div><strong>{htmlAudit?format((m.reviews||0)+(m.quality_reviews||0)):format(m.open_issues)}</strong><small>{htmlAudit?format(m.reviews)+' SEO · '+format(m.quality_reviews)+' source checks':'Open findings across your workspace'}</small>
 {reviewing.slice(0,4).map(s=><Link className="overview-review" key={s.id} to={'/app/scans/'+s.id}><Globe2 size={15}/><b>{s.target_url}</b><span>{reviewCount(s)}</span><ArrowUpRight size={14}/></Link>)}
 {!reviewing.length&&<p className="overview-empty">No findings in recent completed audits.</p>}
 </section></div>
 {latest&&<section className="overview-preview"><div className="overview-row"><h2>Latest deep scan</h2><Link to={'/app/scans/'+latest.id}>Open visual inspector <ArrowUpRight size={14}/></Link></div><div className="overview-preview-grid"><div><b>{latest.target_url}</b><small>{date(latest.created_at)} · {latest.mode} scan</small><p>{latest.pages_tested} pages tested · {latest.checks_completed} checks recorded</p>{report?.pages[0]?.load_time_ms!=null&&<p>First audited page response: <b>{report.pages[0].load_time_ms} ms</b></p>}<Link to={'/app/scans/'+latest.id}>View evidence and recommendations <ArrowUpRight size={14}/></Link></div>{image?<Link to={'/app/scans/'+latest.id} className="overview-preview-image"><img src={image} alt={'Saved screenshot of '+latest.target_url} loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/></Link>:<div className="overview-empty">{preview.isFetching?'Loading report…':preview.isError?'Preview unavailable.':'No saved screenshot for this audit.'}</div>}</div></section>}
 <section><div className="overview-row overview-history-header"><h2>Recent scans</h2><Stack direction={{xs:'column',sm:'row'}} gap={1} sx={{width:{xs:'100%',sm:'auto'}}}><TextField label="Search websites" size="small" value={search} onChange={e=>setSearch(e.target.value)} InputProps={{endAdornment:<Search size={16}/>}}/><TextField select label="Status" size="small" value={status} onChange={e=>setStatus(e.target.value)} sx={{minWidth:125}}>{['all','completed','running','queued','failed','cancelled'].map(s=><MenuItem key={s} value={s}>{s==='all'?'All statuses':s[0].toUpperCase()+s.slice(1)}</MenuItem>)}</TextField></Stack></div>
 <div className="overview-table"><div className="overview-table-head"><span>Website</span><span>Last activity</span><span>Mode</span><span>Status</span><span>{htmlAudit?'Reviews':'Score'}</span><span/></div>
 {recent.slice(0,8).map(s=><Link className="overview-table-row" key={s.id} to={'/app/scans/'+s.id}><div><b>{s.target_url}</b><small>{s.pages_tested} pages · {s.checks_completed} checks</small></div><span>{date(s.created_at)}</span><span className="scan-mode">{s.mode}</span><StatusBadge status={s.status}/><span>{htmlAudit?(s.status==='completed'?reviewCount(s):'—'):<ScoreDisplay score={s.quality_score}/>}</span><ArrowUpRight size={16}/></Link>)}</div>
 {!recent.length&&<div className="overview-empty">{rows.length?'No scans match these filters.':'Run your first scan to see findings here.'}{!rows.length&&<Button onClick={()=>setOpen(true)}>Start a scan</Button>}</div>}
 <Link className="overview-all" to="/app/scans">View all scans <ArrowUpRight size={15}/></Link></section></>}
 {open&&<NewScanDialog open onClose={()=>setOpen(false)} initialUrl={initial} initialMode="deep"/>}</div>
}
