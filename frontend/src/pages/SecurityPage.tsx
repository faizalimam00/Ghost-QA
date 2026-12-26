import {useState} from 'react';
import {Alert,Box,Button,Chip,LinearProgress,MenuItem,Paper,Stack,TextField,Typography} from '@mui/material';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {reportFindings,fixPrompt,downloadText} from '../components/reportTools';
import {apiRequest} from '../services/api';
import type {ScanDetail,ScanSummary} from '../types/api';
export function SecurityPage(){
 const list=useQuery({queryKey:['security-scans'],queryFn:()=>apiRequest<{scans:ScanSummary[]}>('/api/v1/scans')});
 const [selected,setSelected]=useState(''),[severity,setSeverity]=useState('all'),[search,setSearch]=useState('');
 const scans=(list.data?.scans||[]).filter(s=>s.status==='completed'&&!s.authenticated_mode&&s.mode==='deep');
 const id=scans.find(s=>s.id===selected)?.id||scans[0]?.id||'';
 const detail=useQuery({queryKey:['scan-detail',id],queryFn:()=>apiRequest<{scan:ScanDetail}>('/api/v1/scans/'+id),enabled:!!id});
 const scan=detail.data?.scan;
 const rows=scan?reportFindings(scan).filter(r=>r.group.toLowerCase()==='security'):[];
 const visible=rows.filter(r=>(severity==='all'||r.priority.toLowerCase()===severity)&&(r.name+' '+r.url).toLowerCase().includes(search.toLowerCase()));
 return <Stack spacing={2.5} sx={{maxWidth:1180,mx:'auto'}}>
 <Typography variant="h4" component="h1">Security audit</Typography>
 <Alert severity="info">Passive observations only. Missing security controls are not proof of exploitable vulnerabilities. Active injection, authentication, rate-limit and access-control tests are not enabled.</Alert>
 <Paper sx={{p:2}}><Typography variant="h6">Check the release artifact</Typography><Typography variant="body2">From your GhostQA checkout, run this against the directory you publish. The check reports filenames for environment files and credential patterns. Review flagged files locally.</Typography><Box component="pre" sx={{whiteSpace:'pre-wrap'}}>python3 scripts/release_preflight.py /path/to/dist</Box></Paper>
 {list.isFetching&&!list.data&&<LinearProgress/>}{list.isError&&<Alert severity="error" action={<Button onClick={()=>list.refetch()}>Retry</Button>}>Unable to load scans.</Alert>}
 {!!scans.length&&<TextField select label="Completed scan" value={id} onChange={e=>setSelected(e.target.value)}>{scans.map(s=><MenuItem key={s.id} value={s.id}>{s.target_url} · {new Date(s.created_at).toLocaleString()}</MenuItem>)}</TextField>}
 {!id&&!list.isLoading&&!list.isError&&<Alert severity="info" action={<Button component={Link} to="/app">Start an audit</Button>}>No completed public scans.</Alert>}
 {detail.isFetching&&!scan&&<LinearProgress/>}{detail.isError&&<Alert severity="error" action={<Button onClick={()=>detail.refetch()}>Retry</Button>}>Could not load security evidence.</Alert>}
 {scan&&(!rows.length?<Alert severity="info">No passive security observations were collected by this scan engine or version. Run a new public HTML scan.</Alert>:<>
 <Paper sx={{p:2.5}}><Stack direction={{xs:'column',sm:'row'}} gap={2} justifyContent="space-between"><Typography variant="h6">{rows.filter(r=>r.status==='review').length} to review · {rows.filter(r=>r.status==='pass').length} passed · {rows.filter(r=>r.status==='unchecked').length} unverified</Typography><Button onClick={()=>downloadText('ghostqa-security-prompt.txt',fixPrompt(scan,'Review passive security observations',rows))}>Generate AI fix prompt</Button></Stack></Paper>
 <Stack direction={{xs:'column',sm:'row'}} gap={2}><TextField fullWidth label="Search findings" value={search} onChange={e=>setSearch(e.target.value)}/><TextField select label="Priority" value={severity} onChange={e=>setSeverity(e.target.value)} sx={{minWidth:150}}>{['all','high','medium','low','info'].map(s=><MenuItem key={s} value={s}>{s}</MenuItem>)}</TextField></Stack>
 {!visible.length&&<Alert severity="info">No findings match the filters.</Alert>}
 {visible.map((r,i)=><Paper key={i} sx={{p:2}}><Stack direction="row" gap={1} flexWrap="wrap"><Chip size="small" label={r.status==='review'?r.priority+' priority':r.status} color={r.status==='review'?'warning':r.status==='pass'?'success':'default'}/><Typography variant="caption">{r.confidence||'Observation'}</Typography></Stack><Typography variant="h6" sx={{mt:1}}>{r.name}</Typography><Typography variant="body2" color="text.secondary">{r.url}</Typography><Typography sx={{mt:1}}>{r.evidence}</Typography><Typography variant="body2" sx={{mt:1}}>{r.recommendation}</Typography><Stack direction="row" gap={1} flexWrap="wrap"><Button onClick={()=>downloadText('ghostqa-security-fix.txt',fixPrompt(scan,'Verify and remediate this finding',[r]))}>AI fix prompt</Button>{r.documentation&&<Button href={r.documentation} target="_blank" rel="noreferrer">Documentation</Button>}</Stack></Paper>)}
 </>)}</Stack>
}
