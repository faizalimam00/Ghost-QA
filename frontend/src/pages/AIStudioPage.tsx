import {useState} from 'react';
import {Alert,Button,Checkbox,FormControlLabel,LinearProgress,MenuItem,Paper,Stack,TextField,Typography} from '@mui/material';
import {useMutation,useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {useAppStore} from '../stores/appStore';
import {apiRequest} from '../services/api';
import {downloadText,fixPrompt} from '../components/reportTools';
import type {ScanDetail,ScanSummary} from '../types/api';
const tasks=['Prioritized remediation plan','QA test cases','Playwright regression tests','Accessibility improvement plan','SEO optimization plan','Security remediation plan','Explain issues for a non-technical user'];
const presets:Record<string,string>={openai:'gpt-4o-mini',anthropic:'claude-sonnet-4-6',gemini:'gemini-2.5-flash',openrouter:'',groq:'',deepseek:'deepseek-chat',together:''};
export function AIStudioPage(){
 const cloud=useAppStore(s=>s.htmlAudit);
 const list=useQuery({queryKey:['ai-studio-scans'],queryFn:()=>apiRequest<{scans:ScanSummary[]}>('/api/v1/scans')});
 const [selected,setSelected]=useState(''),[task,setTask]=useState(tasks[0]),[provider,setProvider]=useState('openai'),[model,setModel]=useState(presets.openai),[key,setKey]=useState(''),[temperature,setTemperature]=useState(0.1),[tokens,setTokens]=useState(1600),[consent,setConsent]=useState(false),[feedback,setFeedback]=useState(''),[output,setOutput]=useState('');
 const scans=(list.data?.scans||[]).filter(s=>s.status==='completed'&&s.mode==='deep');
 const id=scans.find(s=>s.id===selected)?.id||scans[0]?.id||'';
 const detail=useQuery({queryKey:['scan-detail',id],queryFn:()=>apiRequest<{scan:ScanDetail}>('/api/v1/scans/'+id),enabled:!!id});
 const scan=detail.data?.scan,prompt=scan?fixPrompt(scan,task):'';
 const send=useMutation({mutationFn:(test:boolean)=>apiRequest<{output:string}>('/api/v1/ai-studio',{method:'POST',body:JSON.stringify({test,scan_id:id,provider,model,key,prompt:test?'':prompt,temperature,maxTokens:tokens,confirmed:consent})}),onSuccess:r=>setOutput(r.output)});
 const copy=async(value:string)=>{try{await navigator.clipboard.writeText(value);setFeedback('Copied.')}catch{setFeedback('Clipboard unavailable; use Download.')}};
 return <Stack spacing={2.5} sx={{maxWidth:1180,mx:'auto'}}>
 <Typography component="h1" variant="h4">GhostQA AI Studio</Typography>
 <Typography color="text.secondary">Turn actual scan findings into actionable instructions for your coding assistant.</Typography>
 {!cloud&&<Alert severity="info" action={<Button component={Link} to="/app/settings/ai">Provider settings</Button>}>The browser scanner supports saved provider configurations. This studio also generates portable prompts without a model connection.</Alert>}
 {list.isLoading&&<LinearProgress/>}{list.isError&&<Alert severity="error" action={<Button onClick={()=>list.refetch()}>Retry</Button>}>Unable to load scans.</Alert>}
 {scans.length>0?<TextField select label="Scan" value={id} onChange={e=>{setSelected(e.target.value);setConsent(false);setOutput('')}}>{scans.map(s=><MenuItem key={s.id} value={s.id}>{s.target_url} · {new Date(s.created_at).toLocaleString()}</MenuItem>)}</TextField>:!list.isLoading&&!list.isError&&<Alert severity="info" action={<Button component={Link} to="/app">New scan</Button>}>Complete a scan to generate a brief.</Alert>}
 {detail.isLoading&&<LinearProgress/>}{detail.isError&&<Alert severity="error">Unable to retrieve scan evidence.</Alert>}
 <TextField select label="Task" value={task} onChange={e=>{setTask(e.target.value);setConsent(false);setOutput('')}}>{tasks.map(t=><MenuItem value={t} key={t}>{t}</MenuItem>)}</TextField>
 {scan&&<Paper sx={{p:2}}><Stack spacing={2}><Typography variant="h6">Prompt preview</Typography><TextField multiline minRows={8} maxRows={18} value={prompt} InputProps={{readOnly:true}} fullWidth/><Stack direction="row" gap={1} flexWrap="wrap"><Button variant="contained" onClick={()=>copy(prompt)}>Copy prompt</Button><Button onClick={()=>downloadText('ghostqa-fix-prompt.txt',prompt)}>Download</Button></Stack></Stack></Paper>}
 {cloud&&<Paper sx={{p:2.5}}><Stack spacing={2}><Typography variant="h6">Bring your own API key</Typography><Alert severity="info">The key is sent only for this request, never saved. Only fixed public provider endpoints are supported; providers may charge for requests. Review the prompt before sending.</Alert>
 <TextField select label="Provider" value={provider} onChange={e=>{setProvider(e.target.value);setModel(presets[e.target.value]);setKey('');setConsent(false)}}>{Object.keys(presets).map(p=><MenuItem value={p} key={p}>{p}</MenuItem>)}</TextField>
 <TextField label="Model ID" value={model} onChange={e=>setModel(e.target.value)}/><TextField type="password" autoComplete="off" label="API key (not saved)" value={key} onChange={e=>setKey(e.target.value)}/>
 <Stack direction={{xs:'column',sm:'row'}} gap={2}><TextField type="number" label="Temperature" value={temperature} onChange={e=>setTemperature(Number(e.target.value))} inputProps={{min:0,max:1,step:.1}}/><TextField type="number" label="Maximum output tokens" value={tokens} onChange={e=>setTokens(Number(e.target.value))} inputProps={{min:128,max:4096}}/></Stack>
 <FormControlLabel control={<Checkbox checked={consent} onChange={e=>setConsent(e.target.checked)}/>} label="I authorize sending the displayed report data to my selected AI provider."/>
 {prompt.length>22000&&<Alert severity="warning">This prompt exceeds the live provider limit. Download it instead.</Alert>}
 <Stack direction="row" gap={1} flexWrap="wrap"><Button variant="outlined" disabled={!key||!model||send.isPending} onClick={()=>send.mutate(true)}>Test connection</Button><Button variant="contained" disabled={!key||!model||!consent||!prompt||prompt.length>22000||send.isPending} onClick={()=>send.mutate(false)}>Generate with AI</Button><Button disabled={!key} onClick={()=>setKey('')}>Clear key</Button></Stack>
 {send.isPending&&<LinearProgress/>}{send.error&&<Alert severity="error">{send.error.message}</Alert>}
 {output&&<><TextField label="Provider response" multiline minRows={5} maxRows={20} value={output} InputProps={{readOnly:true}}/><Stack direction="row" gap={1}><Button onClick={()=>copy(output)}>Copy response</Button><Button onClick={()=>downloadText('ghostqa-ai-response.txt',output)}>Download</Button></Stack></>}
 </Stack></Paper>}{feedback&&<Alert role="status" severity="info">{feedback}</Alert>}</Stack>
}
