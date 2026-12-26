import {NewScanDialog} from '../components/NewScanDialog';
import { useState } from 'react';
import { Alert, Box, Button, LinearProgress, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router-dom';
import { SeoReport } from '../components/SeoReport';
import { apiRequest } from '../services/api';
import type { ScanDetail, ScanSummary } from '../types/api';
export function SeoPage() {
  const [open,show]=useState(false);
  const [selected,setSelected] = useState('');
  const list = useQuery({queryKey:['seo-scans'],queryFn:()=>apiRequest<{scans:ScanSummary[]}>('/api/v1/scans')});
  const scans = (list.data?.scans || []).filter(s=>!s.authenticated_mode && s.mode!=='journey' && s.status==='completed');
  const id = scans.find(s=>s.id===selected)?.id || scans[0]?.id || '';
  const detail = useQuery({queryKey:['scan-detail',id],queryFn:()=>apiRequest<{scan:ScanDetail}>('/api/v1/scans/'+id),enabled:!!id});
  return <Stack spacing={3} sx={{maxWidth:1160,mx:'auto'}}><Box><Typography variant="h4">SEO & discovery</Typography><Typography color="text.secondary">Inspect public pages and create crawler configuration files from actual scan evidence.</Typography></Box>
    {open&&<NewScanDialog open onClose={()=>show(false)}/>}
    {list.isLoading && <LinearProgress/>}{list.isError && <Alert severity="error">Could not load scans. <Button onClick={()=>list.refetch()}>Retry</Button></Alert>}
    {scans.length>0 ? <Paper sx={{p:2}}><TextField fullWidth select label="Completed public scan" value={id} onChange={e=>setSelected(e.target.value)}>{scans.map(s=><MenuItem key={s.id} value={s.id}>{s.target_url} · {new Date(s.created_at).toLocaleString()}</MenuItem>)}</TextField></Paper> : !list.isLoading && !list.isError && <Alert severity="info" action={<Button onClick={()=>show(true)}>Run a scan</Button>}>Run a public quick or deep scan to get started.</Alert>}
    {id && detail.isLoading && <LinearProgress/>}{detail.isError && <Alert severity="error">Unable to load scan evidence.</Alert>}{detail.data && <SeoReport scan={detail.data.scan}/>}
  </Stack>;
}
