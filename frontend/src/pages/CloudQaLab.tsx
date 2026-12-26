import {useState} from 'react';
import {Alert,Box,Button,Checkbox,Chip,Divider,FormControlLabel,LinearProgress,MenuItem,Paper,Stack,TextField,Typography} from '@mui/material';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {Link,useSearchParams} from 'react-router-dom';
import {apiRequest} from '../services/api';

type Action='visit'|'click'|'visible'|'text'|'path'|'invalid'|'no-errors';
type Step={action:Action;path?:string;selector?:string;text?:string};
type Suite={id:string;name:string;device:string;steps:Step[]};
type ResultStep={index:number;action:Action;status:string;detail:string;ms:number};
type Report={status:string;steps:ResultStep[];total?:number;runtime?:Record<string,number>;limitations:string};
type Run={id:string;name:string;status:string;device:string;created:number;steps:Step[];report:Report|null};
type MonitorRun={id:string;checked:number;status:string;http:number|null;ms:number|null;detail:string};
type Lab={site:{challenge:string;verified:number;origin:string}|null;suites:Suite[];runs:Run[];monitor:{enabled:number;path:string;next_at:number}|null;history:MonitorRun[];capabilities:{browser:boolean}};
type Project={id:string;name:string;base_url:string};
const actions:Record<Action,string>={visit:'Visit path',click:'Click safe UI control',visible:'Assert visible',text:'Assert text',path:'Assert URL path',invalid:'Assert native invalid field / form','no-errors':'Assert no runtime errors'};
const starter:Step[]=[{action:'visit',path:'/'},{action:'visible',selector:'body'},{action:'no-errors'}];
const color=(s:string):'success'|'error'|'warning'|'default'=>['pass','passed','up'].includes(s)?'success':['failed','fail','down','error'].includes(s)?'error':['inconclusive','unchecked','unknown','unverified','redirect'].includes(s)?'warning':'default';
const statusChip=(s:string)=><Chip size="small" label={s} color={color(s)} variant="outlined"/>;
const section={p:{xs:2,md:3},minWidth:0};
export function CloudQaLab(){
 const [params,setParams]=useSearchParams(),projectId=params.get('project')||'';
 const qc=useQueryClient();
 const projects=useQuery({queryKey:['qa-projects'],queryFn:()=>apiRequest<{projects:Project[]}>('/api/v1/projects')});
 const chosen=(projects.data?.projects||[]).find(p=>p.id===projectId)||(projects.data?.projects||[])[0];
 const id=chosen?.id||'',path='/api/v1/qa/projects/'+id;
 const lab=useQuery({queryKey:['qa-lab',id],queryFn:()=>apiRequest<Lab>(path),enabled:!!id,refetchInterval:q=>q.state.data?.runs.some(r=>r.status==='running')?2500:q.state.data?.monitor?.enabled?30000:false});
 const data=lab.data;
 const [name,setName]=useState('Homepage smoke test'),[device,setDevice]=useState('desktop'),[steps,setSteps]=useState<Step[]>(starter);
 const [authorized,setAuthorized]=useState(false),[monitorPath,setMonitorPath]=useState('/'),[resultId,setResultId]=useState('');
 const [provider,setProvider]=useState('openai'),[model,setModel]=useState(''),[key,setKey]=useState(''),[consent,setConsent]=useState(false),[analysis,setAnalysis]=useState('');
 const [copy,setCopy]=useState(''),[objective,setObjective]=useState(''),[planMessage,setPlanMessage]=useState('');
 const mutation=useMutation({mutationFn:({url,method='POST',data}:{url:string;method?:string;data?:unknown})=>apiRequest(url,{method,...(data===undefined?{}:{body:JSON.stringify(data)})}),onSuccess:()=>qc.invalidateQueries({queryKey:['qa-lab']})});
 const [aiBusy,setAiBusy]=useState(false),[aiError,setAiError]=useState('');
 const busy=mutation.isPending||aiBusy;
 const askAI=async(mode:'analyze'|'plan',run:Run,url:string)=>{setAnalysis('');setAiError('');setPlanMessage('');setAiBusy(true);const requestKey=key;setKey('');try{const r=await apiRequest<{analysis?:string;steps?:Step[]}>(url+'/runs/'+run.id+'/'+mode,{method:'POST',body:JSON.stringify({provider,model,key:requestKey,objective,consent:true})});if(r.analysis)setAnalysis(r.analysis);if(r.steps){setName('AI-proposed journey');setDevice(run.device);setSteps(r.steps);setPlanMessage('Draft loaded in the journey builder above. Review and save it before running. Nothing was executed.')}}catch(e){setAiError(e instanceof Error?e.message:'AI request failed.')}finally{setAiBusy(false)}};
 const run=data?.runs.find(r=>r.id===resultId)||data?.runs[0];
 const update=(i:number,patch:Partial<Step>)=>setSteps(old=>old.map((s,n)=>n===i?{...s,...patch}:s));
 const submit=(url:string,body?:unknown,method='POST')=>mutation.mutate({url,method,data:body});
 const switchProject=(value:string)=>{setParams({project:value});setAuthorized(false);setResultId('');setAnalysis('');setKey('');setConsent(false);setCopy('');setPlanMessage('');mutation.reset();setAiError('');};
 return <Stack spacing={3} sx={{maxWidth:1180,mx:'auto'}}>
 <Box><Typography variant="h4" component="h1">Testing Lab</Typography><Typography color="text.secondary">Save repeatable browser journeys, check availability daily, and diagnose observed failures.</Typography></Box>
 {projects.isLoading&&<LinearProgress/>}{projects.isError&&<Alert severity="error">Could not load projects.</Alert>}
 {!chosen&&!projects.isLoading&&<Alert severity="info" action={<Button component={Link} to="/app/projects">Create project</Button>}>Add a website project first.</Alert>}
 {chosen&&<Paper sx={section}><TextField select fullWidth label="Website project" value={id} disabled={busy} onChange={e=>switchProject(e.target.value)}>
 {(projects.data?.projects||[]).map(p=><MenuItem key={p.id} value={p.id}>{p.name} · {p.base_url}</MenuItem>)}</TextField></Paper>}
 {lab.isLoading&&<LinearProgress/>}{lab.isError&&<Alert severity="error" action={<Button onClick={()=>lab.refetch()}>Retry</Button>}>Unable to load this lab.</Alert>}
 {mutation.isError&&<Alert severity="error" onClose={()=>mutation.reset()}>{mutation.error.message}</Alert>}
 {mutation.isPending&&<LinearProgress/>}
 {data&&<>
 <Paper sx={section}><Stack spacing={2}>
 <Box sx={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:1,flexWrap:'wrap'}}><Typography variant="h6">Website ownership</Typography>{statusChip(data.site?.verified?'verified':'unverified')}</Box>
 <Typography color="text.secondary">Interactive and recurring tests require control of the website. Publish the unique token as a plain-text file; GhostQA checks it again before every run.</Typography>
 {!data.site?<Button sx={{alignSelf:'flex-start'}} variant="contained" disabled={busy} onClick={()=>submit(path+'/challenge')}>Generate verification token</Button>:<>
 <TextField label="File URL" value={data.site.origin+'/.well-known/ghostqa-verification.txt'} fullWidth InputProps={{readOnly:true}}/>
 <TextField label="Exact file contents" value={data.site.challenge} fullWidth InputProps={{readOnly:true}}/>
 <Stack direction="row" flexWrap="wrap" gap={1}><Button onClick={async()=>{try{await navigator.clipboard.writeText(data.site!.challenge);setCopy('Token copied.')}catch{setCopy('Copy the token from the field.')}}}>Copy token</Button><Button variant="contained" disabled={busy} onClick={()=>submit(path+'/verify')}>Verify website</Button></Stack>
 {copy&&<Typography role="status">{copy}</Typography>}
 {data.site.verified>0&&<Typography color="success.main">Last verified {new Date(data.site.verified).toLocaleString()}</Typography>}</>}
 <FormControlLabel control={<Checkbox checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/>} label="I control this website and authorize these read-only tests and recurring HTTP checks."/>
 </Stack></Paper>
 <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',lg:'1.2fr 1fr'},gap:2.5,alignItems:'start'}}>
 <Paper sx={section}><Stack spacing={2}><Typography variant="h6">Build a journey</Typography>
 <Typography variant="body2" color="text.secondary">Create 2–8 steps. Start with Visit. Every click must be followed by an outcome assertion. Only same-origin GET/HEAD requests are allowed; forms are never submitted.</Typography>
 <TextField label="Suite name" value={name} onChange={e=>setName(e.target.value)} inputProps={{maxLength:80}}/>
 <TextField select label="Viewport" value={device} onChange={e=>setDevice(e.target.value)}><MenuItem value="desktop">Desktop · 1280 × 800</MenuItem><MenuItem value="mobile">Mobile · 390 × 844</MenuItem></TextField>
 {steps.map((step,i)=><Paper key={i} variant="outlined" sx={{p:1.5}}><Stack spacing={1.2}>
 <Stack direction="row" alignItems="center" justifyContent="space-between"><Typography variant="subtitle2">Step {i+1}</Typography><Button color="error" size="small" disabled={i===0||steps.length<=2} onClick={()=>setSteps(s=>s.filter((_,n)=>n!==i))}>Remove</Button></Stack>
 <TextField select label="Action" value={step.action} disabled={i===0} onChange={e=>setSteps(old=>old.map((s,n)=>n===i?{action:e.target.value as Action}:s))}>{Object.entries(actions).map(([a,label])=><MenuItem key={a} value={a}>{label}</MenuItem>)}</TextField>
 {['visit','path'].includes(step.action)&&<TextField label="Public path" placeholder="/about" value={step.path||''} onChange={e=>update(i,{path:e.target.value})}/>}
 {!['visit','path','no-errors'].includes(step.action)&&<TextField label="CSS selector" placeholder="#menu-toggle or .navigation" value={step.selector||''} onChange={e=>update(i,{selector:e.target.value})}/>}
 {step.action==='text'&&<TextField label="Expected visible text" helperText="Do not enter credentials or personal information." value={step.text||''} onChange={e=>update(i,{text:e.target.value})}/>}
 </Stack></Paper>)}
 <Stack direction="row" flexWrap="wrap" gap={1}><Button disabled={steps.length>=8} onClick={()=>setSteps(s=>[...s,{action:'visible',selector:''}])}>Add assertion</Button><Button variant="contained" disabled={busy||!name.trim()} onClick={()=>submit(path+'/suites',{name,device,steps})}>Save suite</Button></Stack>
 </Stack></Paper>
 <Stack spacing={2.5}>
 <Paper sx={section}><Stack spacing={2}><Typography variant="h6">Saved suites</Typography>
 {!data.capabilities.browser&&<Alert severity="warning">Browser rendering is unavailable.</Alert>}
 {data.suites.length===0&&<Typography color="text.secondary">Save your first journey to run it repeatedly.</Typography>}
 {data.suites.map(s=><Box key={s.id}><Stack spacing={1}><Box sx={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:1}}><Typography fontWeight={600}>{s.name}</Typography><Chip size="small" label={s.device}/></Box><Typography variant="body2">{s.steps.length} steps</Typography><Stack direction="row" flexWrap="wrap" gap={1}><Button variant="contained" disabled={busy||!authorized||!data.site?.verified||!data.capabilities.browser||data.runs.some(r=>r.status==='running')} onClick={()=>submit(path+'/suites/'+s.id+'/run',{authorized_confirmed:true})}>Run test</Button><Button onClick={()=>{setName(s.name+' copy');setSteps(s.steps);setDevice(s.device)}}>Duplicate</Button><Button color="error" disabled={busy} onClick={()=>submit(path+'/suites/'+s.id,undefined,'DELETE')}>Delete</Button></Stack></Stack><Divider sx={{mt:2}}/></Box>)}
 </Stack></Paper>
 <Paper sx={section}><Stack spacing={2}><Typography variant="h6">Daily availability monitor</Typography>
 <Typography variant="body2" color="text.secondary">Checks one public URL approximately every 24 hours. Stores up to 30 HTTP observations. This does not certify uptime or run a full website audit.</Typography>
 {data.monitor?.enabled?<><Alert severity="success">Monitoring {data.monitor.path} · next check after {new Date(data.monitor.next_at).toLocaleString()}</Alert><Button color="error" disabled={busy} onClick={()=>submit(path+'/monitor',undefined,'DELETE')}>Pause monitoring</Button></>:<><TextField label="Public path" value={monitorPath} onChange={e=>setMonitorPath(e.target.value)}/><Button variant="contained" disabled={busy||!data.site?.verified||!authorized} onClick={()=>submit(path+'/monitor',{path:monitorPath,authorized_confirmed:true})}>Enable daily monitor</Button></>}
 {data.history.map(r=><Box key={r.id} sx={{borderTop:1,borderColor:'divider',pt:1}}><Stack direction="row" alignItems="center" justifyContent="space-between"><Typography variant="body2">{new Date(r.checked).toLocaleString()}</Typography>{statusChip(r.status)}</Stack><Typography variant="body2">{r.http!==null?'HTTP '+r.http+' · ':''}{r.ms!==null?r.ms+' ms · ':''}{r.detail}</Typography></Box>)}
 </Stack></Paper></Stack>
 </Box>
 <Paper sx={section}><Stack spacing={2}><Typography variant="h6">Journey results</Typography>
 {data.runs.length===0?<Typography color="text.secondary">Completed journeys will appear here.</Typography>:<>
 <TextField select label="Test run" value={run?.id||''} disabled={aiBusy} onChange={e=>{setResultId(e.target.value);setAnalysis('');setConsent(false);setAiError('')}}>{data.runs.map(r=><MenuItem key={r.id} value={r.id}>{r.name} · {r.status} · {new Date(r.created).toLocaleString()}</MenuItem>)}</TextField>
 {run&&<><Stack direction="row" flexWrap="wrap" gap={1}>{statusChip(run.status)}<Chip label={run.device} size="small"/></Stack>
 {run.status==='running'&&<LinearProgress/>}
 {run.report&&<><Typography color="text.secondary">{run.report.limitations}</Typography>
 {run.steps.map((step,i)=>{const observed=run.report?.steps.find(s=>s.index===i+1);return <Box key={i} sx={{borderTop:1,borderColor:'divider',pt:1.5}}><Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}><Typography fontWeight={600}>{i+1}. {actions[step.action]}</Typography>{statusChip(observed?.status||'not run')}</Stack><Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{step.path||step.selector||''}</Typography><Typography variant="body2" color="text.secondary">{observed?.detail||'Not executed.'} {observed&&('· '+observed.ms+' ms')}</Typography></Box>})}
 {run.report.runtime&&<Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{Object.entries(run.report.runtime).map(([label,n])=>label+': '+n).join(' · ')}</Typography>}
 <Divider/><Typography variant="h6">AI repair brief</Typography><Typography variant="body2" color="text.secondary">Send only this journey's steps and measured results to your chosen provider. Your API key is not stored. The generated response is advisory; verify fixes and rerun the test.</Typography>
 <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'1fr 1fr 1fr'},gap:2}}>
 <TextField select label="Provider" value={provider} onChange={e=>{setProvider(e.target.value);setKey('')}}><MenuItem value="openai">OpenAI</MenuItem><MenuItem value="openrouter">OpenRouter</MenuItem><MenuItem value="groq">Groq</MenuItem></TextField>
 <TextField label="Model ID" value={model} onChange={e=>setModel(e.target.value)} placeholder="Your provider's model ID"/><TextField label="API key" type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)}/></Box>
 <FormControlLabel control={<Checkbox checked={consent} onChange={e=>setConsent(e.target.checked)}/>} label="I consent to sending this test evidence to the selected AI provider."/>
 <Button variant="contained" disabled={busy||!consent||!model.trim()||!key.trim()} onClick={()=>askAI('analyze',run,path)}>Generate AI repair brief</Button>
 <Divider/><Typography variant="subtitle1">Draft a new journey with AI</Typography><Typography variant="body2" color="text.secondary">Use the observed selectors and previous test steps to propose a new read-only journey. Review every proposed action before saving.</Typography><TextField label="Testing objective" multiline minRows={2} value={objective} onChange={e=>setObjective(e.target.value)} inputProps={{maxLength:500}} placeholder="Verify that opening the navigation reveals its links"/><Button variant="outlined" disabled={busy||!consent||!model.trim()||!key.trim()||!objective.trim()} onClick={()=>askAI('plan',run,path)}>Generate journey draft</Button>{planMessage&&<Alert severity="success">{planMessage}</Alert>}
 {aiBusy&&<LinearProgress/>}{aiError&&<Alert severity="error">{aiError}</Alert>}{analysis&&<><Box sx={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',p:2,bgcolor:'background.default'}}>{analysis}</Box><Button onClick={async()=>{try{await navigator.clipboard.writeText(analysis);setCopy('AI brief copied.')}catch{setCopy('Select the brief and copy it manually.')}}}>Copy repair brief</Button>{copy&&<Typography role="status">{copy}</Typography>}</>}
 </>}</>}
 </>}
 </Stack></Paper>
 </>}
 </Stack>
}
