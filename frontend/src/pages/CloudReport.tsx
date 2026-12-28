import {CopyPrompt} from '../components/CopyPrompt';
import {repairPrompt} from '../utils/repairPrompt';
import {ReportActions} from '../components/ReportActions';
import {QualityReport,QualityChanges} from '../components/QualityReport';
import {VisualChanges} from '../components/VisualChanges';
import {useState} from 'react';
import {Alert,Box,Button,LinearProgress,MenuItem,Paper,Stack,Tab,Tabs,TextField,Typography} from '@mui/material';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {Link,useNavigate} from 'react-router-dom';
import {apiRequest} from '../services/api';
import {SeoReport} from '../components/SeoReport';
import type {ScanDetail,ScanSummary} from '../types/api';

type ResultStatus={status:string};
type Finding={name:string;pass:boolean;detail:string;fix:string;rect?:Record<string,number>};
type Device='desktop'|'mobile';
type Shot={expires:number;report?:{runtime?:Record<string,number>}&Record<Device,{buttons?:{visible:number;disabled:number;unnamed:number};dom:number;checks:Finding[];width:number;height:number}>};
function checks(s:ScanDetail){
 return s.pages.flatMap(p=>((p.dom_summary.seo as {checks?:{name:string;status:string}[]})?.checks||[]).map(c=>({...c,url:p.url})));
}
function score(values:boolean[]){
 return values.length?Math.round(100*values.filter(Boolean).length/values.length)+'%':'—';
}
const row={display:'flex',alignItems:'center',gap:1.5,flexWrap:'wrap',justifyContent:'space-between'};
export function CloudReport({scan,others}:{scan:ScanDetail;others:ScanSummary[]}){
 const [tab,setTab]=useState(scan.mode==='deep'||scan.config.capture?0:3);
 const [device,setDevice]=useState<Device>('desktop');
 const [selected,select]=useState('');
 const [message,notify]=useState('');
 const [baseline,setBaseline]=useState('');
 const client=useQueryClient(),navigate=useNavigate();
 const path='/api/v1/scans/'+scan.id;
 const shot=scan.config.capture as Shot|null;
 const runtime=shot?.report?.runtime;
 const state=String(scan.config.renderState||'');
 const action=useMutation({mutationFn:()=>apiRequest(path+'/capture',{method:shot?'DELETE':'POST'}),onSuccess:async()=>{
   setDevice('desktop');select('');notify('');
   await Promise.all(['scan-detail','dashboard-summary'].map(key=>client.invalidateQueries({queryKey:[key]})));
 }});
 const cancel=useMutation({mutationFn:()=>apiRequest(path+'/cancel',{method:'POST'}),onSuccess:()=>client.invalidateQueries({queryKey:['scan-detail',scan.id]})});
 const rescan=useMutation({mutationFn:()=>apiRequest<{scan:ScanSummary}>(path+'/rescan',{method:'POST'}),onSuccess:r=>navigate('/app/scans/'+r.scan.id)});
 const history=useQuery({queryKey:['scan-comparison-history',scan.id],queryFn:()=>apiRequest<{scans:ScanSummary[]}>(path+'/comparison-history'),enabled:tab===2});
 const candidates=(history.data?.scans||others).filter(s=>s.status==='completed'&&s.target_url===scan.target_url&&s.created_at<scan.created_at);
 const id=candidates.some(s=>s.id===baseline)?baseline:candidates.find(s=>s.id===scan.baseline_scan_id)?.id||candidates[0]?.id;
 const previous=useQuery({queryKey:['scan-detail',id],queryFn:()=>apiRequest<{scan:ScanDetail}>('/api/v1/scans/'+id),enabled:tab===2&&!!id});
 const old=previous.data?.scan;
 const gate=useQuery({queryKey:['release-gate',scan.id,id],queryFn:()=>apiRequest<{status:string;scope:string;new_findings:unknown[];fixed:unknown[];unverified:unknown[];unchecked:number}>(path+'/release-gate?baseline='+encodeURIComponent(id!)),enabled:tab===2&&!!id});
 const current=checks(scan);
 const before=old?checks(old):[];
 const metrics=shot?.report?.[device];
 const items=metrics?.checks||[];
 const rect=items.find(i=>i.name===selected)?.rect;
 const image=path+'/capture?device='+device+'&v='+shot?.expires;
 const waiting=state==='pending'||action.isPending;
 const copy=async()=>{
   const lines=(['desktop','mobile'] as const).flatMap(d=>shot?.report?.[d]?.checks?.filter(c=>!c.pass).map(c=>d+' — '+c.name+' · '+c.detail+'. '+c.fix)||[]);
   try{await navigator.clipboard.writeText(['Verify these visual findings on '+scan.target_url+' at 1280×800 and 390×844. Fix confirmed issues and test both widths.',...lines].join('\n'));notify('Repair prompt copied.')}catch{notify('Clipboard unavailable. Select the findings below.')}
 };
 if(scan.status!=='completed')return <Stack spacing={2}><Typography component="h1" variant="h5">{scan.target_url}</Typography>
 {scan.status==='running'?<><LinearProgress/><Typography>Checking source HTML and discovery files…</Typography><Button disabled={cancel.isPending} onClick={()=>cancel.mutate()}>Cancel scan</Button>{cancel.error&&<Alert severity="error">{cancel.error.message}</Alert>}</>:<Alert severity="warning">{scan.error_message||scan.status}</Alert>}
 <Button component={Link} to="/app/scans">Scan history</Button></Stack>;
 if(scan.mode==='quick')return <Paper sx={{p:3}}><Stack spacing={2}><Typography variant="h5" component="h1">Availability report</Typography><Typography>{scan.target_url}</Typography><Typography>HTTP {scan.pages[0]?.status_code??'unknown'} · {scan.pages[0]?.load_time_ms??'—'} ms to response headers</Typography><Typography color="text.secondary">Choose Deep Scan for SEO, visual inspection and repair instructions.</Typography><Button component={Link} to="/app">Open workspace</Button></Stack></Paper>;
 return <Stack spacing={2.5} sx={{maxWidth:1180,mx:'auto',minWidth:0,overflowWrap:'anywhere'}}>
 <Box sx={row}><Box><Typography component="h1" variant="h5">{scan.target_url}</Typography><Typography variant="body2" color="text.secondary">{scan.mode==='deep'?'Deep':'Quick'} scan · {new Date(scan.created_at).toLocaleString()}</Typography></Box>
 <Box sx={row}><ReportActions scan={scan}/><Button href={path+'/export/html'}>Export HTML</Button><Button href={path+'/export/json'}>Export JSON</Button><Button variant="contained" disabled={rescan.isPending} onClick={()=>rescan.mutate()}>Rescan</Button></Box></Box>
 <Paper sx={{p:2.5}}><Typography variant="h6">Turn findings into fixes</Typography><Typography variant="body2" color="text.secondary" sx={{mb:1}}>Copy a detailed, evidence-based prompt for Cursor, Codex, Lovable or your preferred coding agent. Includes coverage limits and a verification checklist.</Typography><CopyPrompt value={repairPrompt(scan)} label="Copy full repair prompt"/><Button component={Link} to={'/app/ai?scan='+scan.id}>Analyze with AI</Button></Paper>
 {rescan.error&&<Alert severity="error">{rescan.error.message}</Alert>}
 <Paper className="gScores" sx={{display:"grid",gridTemplateColumns:{xs:"1fr 1fr",md:"repeat(4,1fr)"},p:2.5,gap:2}}>
 {Object.entries({'SEO score':score(current.map(c=>c.status==='pass')),'Mobile checks passed':score(shot?.report?.mobile?.checks?.map(c=>c.pass)||[]),'Pages checked':scan.pages.length+' / '+scan.pages_discovered,'SEO items to review':current.filter(c=>c.status==='review').length}).map(([k,v])=><Box key={k}><Typography variant="body2" color="text.secondary">{k}</Typography><Typography variant="h5">{v}</Typography></Box>)}</Paper>
 {scan.pages.some(p=>p.dom_summary.quality!=null)&&tab!==4&&<Box sx={row}><Typography variant="body2">Source quality · {scan.pages.flatMap(p=>(p.dom_summary.quality||[]) as ResultStatus[]).filter(c=>c.status==='review').length} to review</Typography><Button onClick={()=>setTab(4)}>View quality checks</Button></Box>}
 <Tabs variant="scrollable"  allowScrollButtonsMobile value={tab} onChange={(_,v)=>setTab(v)} sx={{borderBottom:1,borderColor:'divider'}}>
 {['Visual inspector','Performance & site map','Compare scans','SEO & discovery','Quality checks'].map(l=><Tab key={l} label={l}/>)}</Tabs>
 {waiting&&<><LinearProgress/><Typography role="status">{shot?'Updating storage…':'Capturing desktop and mobile previews…'}</Typography></>}
 {tab===0&&<>
 {action.error&&<Alert severity="error">{action.error.message}</Alert>}
 {!shot&&!waiting&&<Alert severity="info">{!scan.config.renderer?'Browser rendering is unavailable.':state&&state!=='ready'?state:'No current preview. Capture both screen sizes to inspect this page.'}</Alert>}
 {shot&&<Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'minmax(0,1fr) 330px'},gap:2}}>
 <Paper sx={{p:2,minWidth:0}}><Box sx={{...row,mb:2}}>
 <Box>{(['desktop','mobile'] as const).filter(d=>shot.report||d==='desktop').map(d=><Button key={d} aria-pressed={device===d} variant={device===d?'contained':'text'} onClick={()=>{setDevice(d);select('')}}>{d==='desktop'?'Desktop':'Mobile'}</Button>)}</Box>
 <Button href={image} download={'ghostqa-'+device+'.jpg'}>Download JPEG</Button></Box>
 <Box sx={{position:'relative',overflow:'hidden',maxWidth:device==='mobile'?320:1280,mx:'auto',border:1,borderColor:'divider'}}>
 <img key={image} width={device==='desktop'?1280:390} height={device==='desktop'?800:844} src={image} alt={device+' preview of '+scan.target_url} style={{width:'100%',height:'auto',display:'block'}} onError={()=>client.invalidateQueries({queryKey:['scan-detail',scan.id]})}/>
 {rect&&<Box sx={{position:'absolute',outline:'3px solid #f05222',background:'#ff870033',...Object.fromEntries(Object.entries(rect).map(([k,v])=>[k,v+'%']))}}/>}</Box>
 <Typography variant="body2" color="text.secondary" sx={{mt:2}}>{device==='mobile'?'390 × 844 responsive preview':'1280 × 800'} · Third-party resources blocked. Only the first screen of the target URL is captured.</Typography></Paper>
 <Paper sx={{p:2}}><Typography variant="h6">Layout checks</Typography>
 {!metrics&&<Typography>This older preview has no measurements. Delete it and capture again to check both widths.</Typography>}
 {items.map(c=><Box key={c.name} sx={{py:1.5,borderBottom:1,borderColor:'divider'}}><Box sx={row}><b>{c.name}</b><Typography variant="body2" color={c.pass?'success.main':'warning.main'}>{c.pass?'Pass':'Review'}</Typography></Box>
 <Typography variant="body2" color="text.secondary">{c.detail}</Typography>{!c.pass&&<Typography variant="body2">{c.fix}</Typography>}
 {c.rect&&<Button size="small" onClick={()=>select(selected===c.name?'':c.name)}>{selected===c.name?'Hide highlight':'Locate first example'}</Button>}</Box>)}
 {metrics&&<Button onClick={copy}>Copy visual QA prompt</Button>}<Typography role="status" variant="body2">{message}</Typography></Paper></Box>}
 <Box sx={row}><Typography variant="body2">{(Number(scan.config.storage||0)/1e6).toFixed(2)} {scan.config.capture_unlimited?'MB (development mode)':'/ 10 MB'} · {shot?'Expires '+new Date(shot.expires).toLocaleString():'Private previews expire in four days'}</Typography>
 {!!scan.config.renderer&&<Button disabled={waiting} color={shot?'error':'primary'} variant="outlined" onClick={()=>{if(!shot||window.confirm('Delete this scan’s saved previews?'))action.mutate()}}>{shot?'Delete previews':'Capture screenshots'}</Button>}</Box></>}
 {tab===4&&<><QualityReport scan={scan}/><Paper sx={{p:3}}><Typography variant="h6">Security & technology evidence</Typography><Typography color="text.secondary" variant="body2">Observed HTTP headers and HTML signatures may be hidden or misleading. SQL injection, CVE exploitability, authentication and database access are not tested. Review source code and authorized staging tests for these.</Typography>{scan.pages.flatMap(p=>((p.dom_summary.technology||[]) as {source:string;value:string}[]).map((t,i)=><Box key={p.id+i} sx={{py:1,borderBottom:1,borderColor:'divider'}}><b>{t.source}</b> · {t.value}<Typography variant="caption" display="block">{p.url}</Typography></Box>))}{!scan.pages.some(p=>(p.dom_summary.technology as unknown[]|undefined)?.length)&&<Typography sx={{mt:1}}>No technology signatures stored. Rescan for the new checks.</Typography>}</Paper></>}
 {tab===1&&<Paper sx={{p:3}}>
 <Typography variant="h6">Domain & DNS</Typography><Typography variant="body2" color="text.secondary">Public DNS answers from Cloudflare's resolver, sampled during the scan. Not an internal network or DNS security audit.</Typography>
 {scan.summary.domain?.length?scan.summary.domain.map(d=><Box key={d.type} sx={{py:1,borderBottom:1,borderColor:'divider'}}><b>{d.type}</b> · {d.status}<Typography variant="body2">{d.records.join(' · ')||'No observed records'}</Typography></Box>):<Alert severity="info" sx={{my:2}}>Run a new deep scan for DNS records.</Alert>}
 <Typography variant="h6" sx={{mt:3}}>HTTP outcomes</Typography><Typography variant="body2" color="text.secondary">Includes failed and non-HTML requests, not just successful pages. A missing response is not a 404.</Typography>
 {scan.summary.http_outcomes?.map(o=><Box key={o.url} sx={{...row,py:.75,borderBottom:1,borderColor:'divider'}}><Typography variant="body2">{o.url}</Typography><Typography color={o.status&&o.status>=400?'error.main':'text.secondary'}>{o.status??'Unverified'}{o.redirects?' · '+o.redirects+' redirects':''}</Typography></Box>)}

 {runtime&&<Box sx={{mb:3}}><Typography variant="h6">Browser diagnostics</Typography>
 <Typography variant="body2">Counts cover one Chromium session at both widths. Intentional blocks can cause console errors. No log messages are stored.</Typography>
 <Box sx={{...row,mt:2}}>{Object.entries({exceptions:'Page exceptions',consoleErrors:'Console errors',requests:'Allowed requests',blocked:'Blocked by policy',failed:'Network failures',httpErrors:'HTTP errors'}).map(([key,label])=><Box key={key}><Typography variant="body2">{label}</Typography><b>{runtime[key]}</b></Box>)}</Box></Box>}<Typography variant="h6">Navigation timing</Typography>
 <Typography>HTTP timings measure the response to the audit request. Browser timings measure DOMContentLoaded on a single run.</Typography>
 {shot?.report&&<Typography sx={{my:2}}>Initial desktop load {shot.report.desktop.dom} ms · Mobile uses the same page resized to 390 px.</Typography>}
 <Typography variant="h6" sx={{mt:3}}>Site map · {scan.pages_discovered} discovered</Typography>
 {scan.pages.map(p=><Box key={p.id} sx={{py:2,borderBottom:1,borderColor:'divider'}}><Box sx={row}><b>{p.title||p.url}</b><span>HTTP {p.status_code} · {p.load_time_ms} ms</span></Box>
 {p.title&&<Typography variant="body2">{p.url}</Typography>}
 {!!p.internal_links?.length&&<details><summary>{p.internal_links.length} internal links</summary>{p.internal_links.map((l,i)=><div key={i}>{l.url}</div>)}</details>}</Box>)}
 {scan.limitations.map((l,i)=><Typography key={i} variant="body2" color="text.secondary" sx={{mt:2}}>{l}</Typography>)}</Paper>}
 {tab===2&&(history.isLoading?<LinearProgress/>:history.isError?<Alert severity="error" action={<Button onClick={()=>history.refetch()}>Retry</Button>}>Could not load scan history.</Alert>:!id?<Alert severity="info" action={<Button disabled={rescan.isPending} onClick={()=>rescan.mutate()}>Rescan now</Button>}>No earlier completed scan of this exact URL is available. Run a second scan, then compare in its report.</Alert>:<>
 <Typography variant="h6">Compare against an earlier scan</Typography><Typography variant="body2" color="text.secondary">Choose a completed audit of the same URL. Results compare actual observations; missing coverage is not a fix.</Typography><TextField select label="Earlier audit" value={id} onChange={e=>setBaseline(e.target.value)}>{candidates.map(c=><MenuItem key={c.id} value={c.id}>{new Date(c.created_at).toLocaleString()} · {c.mode}</MenuItem>)}</TextField>
 {previous.isLoading&&<LinearProgress/>}{previous.isError&&<Alert severity="error">Earlier report unavailable.</Alert>}
 {old&&<Paper sx={{p:2}}>
 {gate.isLoading&&<LinearProgress/>}
 {gate.isError&&<Alert severity="warning">Release gate unavailable for this comparison.</Alert>}
 {gate.data&&<Alert sx={{mb:2}} severity={gate.data.status==='pass'?'success':gate.data.status==='fail'?'error':'warning'}>
 <Typography fontWeight={700}>Release gate: {gate.data.status}</Typography>
 {gate.data.new_findings.length} newly detected · {gate.data.fixed.length} verified passes · {gate.data.unverified.length+gate.data.unchecked} coverage gaps. {gate.data.scope}
 </Alert>}
 {(['desktop','mobile'] as const).map(view=>{
 const earlier=(old.config.capture as Shot|undefined)?.report?.[view]?.buttons;
 const latest=shot?.report?.[view]?.buttons;
 if(!earlier||!latest)return null;
 return <Box key={view} sx={{mb:2}}><Typography variant="h6">{view} button regression review</Typography><Typography>Visible {earlier.visible} → {latest.visible} · Disabled {earlier.disabled} → {latest.disabled} · Unnamed {earlier.unnamed} → {latest.unnamed}</Typography><Typography variant="caption">Compare the same page state before treating a count change as a regression.</Typography></Box>
 })}
 <QualityChanges old={old} scan={scan}/>
 {old.config.capture&&shot?<VisualChanges key={old.id+scan.id} before={old.id} after={scan.id} mobile={!!(old.config.capture as Shot).report?.mobile&&!!shot.report?.mobile}/>:<Alert severity="info" sx={{mb:2}}>Visual comparison requires two unexpired captures. Open each report to capture missing previews.</Alert>}<Typography variant="h6">Search checks · earlier → current</Typography>
 {current.map(c=>{const prior=before.find(b=>b.name===c.name&&b.url===c.url);return <Box key={c.url+c.name} sx={{...row,py:1,borderBottom:1,borderColor:'divider'}}><Box>{c.name}<Typography variant="caption" display="block">{c.url}</Typography></Box><Typography color={!prior||prior.status===c.status?'text.secondary':c.status==='pass'?'success.main':'warning.main'}>{prior?.status||'Unchecked'} → {c.status}</Typography></Box>})}
</Paper>}</>)}
 {tab===3&&<SeoReport scan={scan}/>}
 <Typography variant="caption" color="text.secondary">Scores are the percentage of applicable checks passed. Search readiness uses source HTML across audited pages. Mobile uses the target page’s viewport and sampled visible elements. These checks cannot predict rankings.</Typography>
 </Stack>
}
