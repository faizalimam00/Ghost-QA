import {useState} from 'react';
import {Button,Menu,MenuItem,Typography} from '@mui/material';
import {Download} from 'lucide-react';
import {csvReport,downloadText,fixPrompt,markdownReport} from './reportTools';
import type {ScanDetail} from '../types/api';
export function ReportActions({scan}:{scan:ScanDetail}){
 const [anchor,setAnchor]=useState<HTMLElement|null>(null),[message,setMessage]=useState('');
 const action=(fn:()=>void)=>{fn();setAnchor(null)};
 return <><Button variant="outlined" startIcon={<Download size={15}/>} onClick={e=>setAnchor(e.currentTarget)}>Developer exports</Button><Menu anchorEl={anchor} open={!!anchor} onClose={()=>setAnchor(null)}>
 <MenuItem onClick={()=>action(()=>downloadText('ghostqa-findings.csv',csvReport(scan),'text/csv;charset=utf-8'))}>Findings CSV</MenuItem>
 <MenuItem onClick={()=>action(()=>downloadText('ghostqa-report.md',markdownReport(scan)))}>Markdown report</MenuItem>
 <MenuItem onClick={()=>action(()=>downloadText('ghostqa-ai-prompt.txt',fixPrompt(scan,'Create a prioritized remediation plan')))}>AI fix prompt</MenuItem>
 <MenuItem onClick={()=>{setAnchor(null);navigator.clipboard.writeText(fixPrompt(scan,'Create a prioritized remediation plan')).then(()=>setMessage('Prompt copied.')).catch(()=>setMessage('Clipboard unavailable; download the prompt instead.'))}}>Copy AI fix prompt</MenuItem>
 </Menu>{message&&<Typography role="status" variant="caption">{message}</Typography>}</>
}
