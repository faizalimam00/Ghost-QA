import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {Button,LinearProgress,Typography} from '@mui/material';
import {ArrowUpRight} from 'lucide-react';
import {apiRequest} from '../services/api';
import type {ScanDetail,ScanSummary} from '../types/api';
import {reportFindings} from './reportTools';

function useReport(id?:string){
  return useQuery({queryKey:['scan-detail',id],enabled:!!id,
    queryFn:()=>apiRequest<{scan:ScanDetail}>('/api/v1/scans/'+id)});
}
function findings(scan:ScanDetail){
  return new Map(reportFindings(scan).map(row=>[JSON.stringify([row.url,row.group,row.name]),row]));
}

export function ReleaseReview({runs,start}:{runs:ScanSummary[];start:()=>void}){
  const completed=runs.filter(s=>s.mode==='deep' && s.status==='completed');
  const current=completed[0];
  const previous=current && completed.slice(1).find(s=>s.target_url===current.target_url && s.project_id===current.project_id && s.authenticated_mode===current.authenticated_mode);
  const after=useReport(current?.id);
  const before=useReport(previous?.id);
  const issues=after.data ? findings(after.data.scan) : new Map();
  const baseline=before.data ? findings(before.data.scan) : new Map();
  const open=(status:string)=>['review','open'].includes(status);
  const regressions=[...issues.entries()].filter(([key,row])=>open(row.status)&&baseline.get(key)?.status==='pass');
  const resolved=[...issues.entries()].filter(([key,row])=>row.status==='pass'&&open(baseline.get(key)?.status||''));
  const outstanding=[...issues.values()].filter(row=>open(row.status));
  return <section className="release-review">
    <div className="overview-row"><h2>Release review</h2>{current&&<Link to={'/app/scans/'+current.id}>Inspect deep scan <ArrowUpRight size={15}/></Link>}</div>
    {!current?<Button onClick={start}>Run your first deep scan</Button>:<>
      <Typography variant="body2" sx={{my:1}}>{current.target_url} · {new Date(current.created_at).toLocaleString()}</Typography>
      {(after.isLoading||before.isLoading)&&<LinearProgress/>}
      {(after.isError||before.isError)&&<Button onClick={()=>{after.refetch();if(previous)before.refetch()}}>Retry release review</Button>}
      {after.data&&<div className="release-stats">{[[outstanding.length,'Open findings'],[before.data?regressions.length:'—','Passing → review'],[before.data?resolved.length:'—','Review → passing']].map(([n,label])=><div key={label}><strong>{n}</strong><small>{label}</small></div>)}</div>}
      <small>{previous?'Compared with '+new Date(previous.created_at).toLocaleString()+'. Transitions require the same observed check on both runs.':'A second deep scan of this URL enables comparison.'}</small>
      {regressions.slice(0,3).map(([key,row])=><Link className="release-finding" key={key} to={'/app/scans/'+current.id}>{row.name} · {row.url}</Link>)}
    </>}
  </section>;
}
