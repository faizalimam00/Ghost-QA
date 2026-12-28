import {useState} from 'react';
import {Alert,Autocomplete,Box,Button,Checkbox,Chip,CircularProgress,FormControlLabel,IconButton,InputAdornment,LinearProgress,MenuItem,Paper,Stack,TextField,Typography} from '@mui/material';
import {ArrowRight,CheckCircle2,ChevronRight,Eye,EyeOff,FileSearch,KeyRound,Layers3,LockKeyhole,Search,Sparkles} from 'lucide-react';
import {useQuery} from '@tanstack/react-query';
import {useSearchParams,Link} from 'react-router-dom';
import {apiRequest} from '../services/api';
import {CopyPrompt} from '../components/CopyPrompt';
import type {ScanSummary} from '../types/api';
import './cloud-ai.css';
const providers=[
 {id:'openai',name:'OpenAI',mark:'O',url:'https://api.openai.com/v1'},
 {id:'openrouter',name:'OpenRouter',mark:'R',url:'https://openrouter.ai/api/v1'},
 {id:'groq',name:'Groq',mark:'G',url:'https://api.groq.com/openai/v1'},
 {id:'deepseek',name:'DeepSeek',mark:'D',url:'https://api.deepseek.com/v1'},
 {id:'gemini',name:'Gemini',mark:'✦',url:'https://generativelanguage.googleapis.com/v1beta/openai'}
] as const;
type ModelOption={id:string;name:string};
type Catalog={models:ModelOption[];truncated:boolean};
const validModel=(v:string)=>/^[-A-Za-z0-9_.:/]{1,128}$/.test(v);
export function CloudAiPage(){
 const [params]=useSearchParams(),[id,setId]=useState(params.get('scan')||''),[provider,setProvider]=useState<string>('openai'),[model,setModel]=useState(''),[key,setKey]=useState(''),[showKey,setShowKey]=useState(false),[consent,setConsent]=useState(false),[result,setResult]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [catalog,setCatalog]=useState<Catalog|null>(null),[catalogError,setCatalogError]=useState(''),[checking,setChecking]=useState(false);
 const list=useQuery({queryKey:['ai-scan-list'],queryFn:()=>apiRequest<{scans:ScanSummary[]}>('/api/v1/scans')});
 const system=useQuery({queryKey:['scan-ai-system'],queryFn:()=>apiRequest<{prompt:string}>('/api/v1/scan-ai/system')});
 const scans=(list.data?.scans||[]).filter(s=>s.status==='completed'&&!s.authenticated_mode&&s.mode!=='journey'),selected=scans.find(s=>s.id===id);
 const active=providers.find(p=>p.id===provider)!;
 const working=busy||checking;
 const keyValid=/^[\x21-\x7e]{8,512}$/.test(key);
 const ready=!!selected&&validModel(model)&&keyValid&&consent&&!working;
 const resetCatalog=()=>{setCatalog(null);setCatalogError('');setModel('');};
 function changeProvider(next:string){if(next===provider)return;setProvider(next);setKey('');setShowKey(false);setConsent(false);setResult('');setError('');resetCatalog();}
 async function checkModels(){
  if(working||!keyValid)return;
  setChecking(true);setCatalogError('');setCatalog(null);setModel('');setResult('');setError('');
  try{const res=await apiRequest<Catalog>('/api/v1/scan-ai/models',{method:'POST',body:JSON.stringify({provider,key})});setCatalog(res);}catch(e){setCatalogError(e instanceof Error?e.message:'Unable to check models.');}finally{setChecking(false);}
 }
 async function run(){
  if(!ready)return;setBusy(true);setError('');setResult('');const secret=key;setKey('');setShowKey(false);setCatalog(null);setCatalogError('');
  try{const r=await apiRequest<{analysis:string}>('/api/v1/scans/'+id+'/ai-analysis',{method:'POST',body:JSON.stringify({provider,model,key:secret,consent})});setResult(r.analysis);}catch(e){setError(e instanceof Error?e.message:'Unable to analyze scan.');}finally{setBusy(false);}
 }
 const stage=(ok:boolean,label:string)=><Box className="ai-stage"><Box className="ai-stage-icon" sx={{color:ok?'success.main':'text.disabled'}}>{ok?<CheckCircle2 size={18}/>:<span className="ai-stage-dot"/>}</Box><Typography variant="body2" color={ok?'text.primary':'text.secondary'}>{label}</Typography></Box>;
 return <Stack spacing={2.5} className="ai-workspace" sx={{maxWidth:1220,mx:'auto',minWidth:0}}>
 <Box className="ai-title"><Box><Typography variant="h4" component="h1">AI website analysis</Typography><Typography color="text.secondary" variant="body2" sx={{mt:.6}}>Turn real scan findings into a prioritized repair plan with your own AI model.</Typography></Box><Chip icon={<LockKeyhole size={15}/>} label="Read-only · BYOK" variant="outlined" size="small"/></Box>
 <Box className="ai-grid"><Stack spacing={2} sx={{minWidth:0}}>
 <Paper className="ai-panel" sx={{p:{xs:2,md:2.5}}}><Stack spacing={1.5}>
 <Box className="ai-section"><Box className="ai-section-icon" sx={{color:'primary.main',bgcolor:'action.hover'}}><FileSearch size={20}/></Box><Box><Typography variant="h6">Website evidence</Typography><Typography color="text.secondary" variant="caption">Select a completed scan to analyze.</Typography></Box></Box>
 {list.isLoading?<LinearProgress/>:list.isError?<Alert severity="error" action={<Button onClick={()=>list.refetch()}>Retry</Button>}>Unable to load scans.</Alert>:scans.length?<TextField size="small" select label="Completed website scan" value={selected?id:''} onChange={e=>{setId(e.target.value);setResult('');setError('');setConsent(false)}} disabled={working} fullWidth SelectProps={{MenuProps:{PaperProps:{sx:{maxWidth:'min(90vw, 650px)'}}}}}>{scans.map(s=><MenuItem key={s.id} value={s.id} sx={{whiteSpace:'normal',overflowWrap:'anywhere'}}>{s.target_url} · {new Date(s.created_at).toLocaleString()}</MenuItem>)}</TextField>:<Alert severity="info">Run a website scan to get started.</Alert>}
 <Box className="ai-between">{selected?<Typography variant="caption" color="text.secondary">{selected.pages_tested} pages tested · {selected.issues_count} findings</Typography>:<Typography variant="caption" color="text.secondary">No scan selected</Typography>}<Button size="small" component={Link} to="/app/scans" endIcon={<ChevronRight size={15}/>}>View scans</Button></Box>
 </Stack></Paper>
 <Paper className="ai-panel" sx={{p:{xs:2,md:2.5}}}><Stack spacing={2}>
 <Box className="ai-section"><Box className="ai-section-icon" sx={{color:'primary.main',bgcolor:'action.hover'}}><KeyRound size={20}/></Box><Box><Typography variant="h6">Connect your AI provider</Typography><Typography variant="caption" color="text.secondary">Your key is used only for requested provider calls.</Typography></Box></Box>
 <Box className="ai-provider-grid" role="group" aria-label="AI provider">{providers.map(p=><Button key={p.id} className={'ai-provider'+(provider===p.id?' active':'')} variant="outlined" color={provider===p.id?'primary':'inherit'} aria-pressed={provider===p.id} disabled={working} onClick={()=>changeProvider(p.id)}><span className="ai-provider-mark">{p.mark}</span><span>{p.name}</span>{provider===p.id&&<CheckCircle2 className="ai-provider-check" size={14}/>}</Button>)}</Box>
 <Typography variant="caption" color="text.secondary" sx={{overflowWrap:'anywhere'}}>Provider endpoint: <Box component="span" sx={{fontFamily:'monospace',color:'text.primary'}}>{active.url}</Box></Typography>
 <Box className="ai-key-row"><TextField size="small" type={showKey?'text':'password'} label="Provider API key" name="ghostqa-inference-secret" autoComplete="new-password" value={key} onChange={e=>{setKey(e.target.value);resetCatalog();setConsent(false);setResult('');setError('')}} disabled={working} fullWidth inputProps={{spellCheck:false,autoCapitalize:'none',maxLength:512}} InputProps={{endAdornment:<InputAdornment position="end"><IconButton aria-label={showKey?'Hide API key':'Show API key'} onClick={()=>setShowKey(!showKey)} size="small" edge="end">{showKey?<EyeOff size={18}/>:<Eye size={18}/>}</IconButton></InputAdornment>}}/>
 <Button variant="contained" disabled={!keyValid||working} startIcon={checking?<CircularProgress size={15} color="inherit"/>:<Search size={17}/>} onClick={checkModels} sx={{whiteSpace:'nowrap'}}>{checking?'Checking…':'Check models'}</Button></Box>
 {catalogError&&<Alert severity="error">{catalogError} You can still enter a model ID manually.</Alert>}
 {catalog&&<Alert severity={catalog.models.length?'success':'info'} icon={catalog.models.length?<CheckCircle2 size={19}/>:undefined}>{catalog.models.length?catalog.models.length+' models returned by '+active.name+'. Choose one below.':'No compatible-looking text models returned. Enter a model manually.'}{catalog.truncated?' Results are limited.':''}</Alert>}
 <Autocomplete freeSolo disableClearable options={catalog?.models.map(m=>m.id)||[]} inputValue={model} onInputChange={(_,v)=>{setModel(v);setResult('');setError('')}} onChange={(_,v)=>{setModel(v||'');setResult('');setError('')}} disabled={working} openOnFocus filterOptions={(items,{inputValue})=>{const term=inputValue.toLowerCase();return items.filter(x=>x.toLowerCase().includes(term)||(catalog?.models.find(m=>m.id===x)?.name||'').toLowerCase().includes(term)).slice(0,100)}} renderOption={(props,option)=><li {...props} key={option}><Box sx={{minWidth:0}}><Typography variant="body2" fontWeight={600} sx={{overflowWrap:'anywhere'}}>{catalog?.models.find(m=>m.id===option)?.name||option}</Typography><Typography variant="caption" color="text.secondary" sx={{overflowWrap:'anywhere'}}>{option}</Typography></Box></li>} renderInput={p=><TextField {...p} size="small" label="Model ID" placeholder={catalog?.models.length?'Search or select a model':'Check models or enter an ID'} name="ghostqa-model-choice" autoComplete="off" inputProps={{...p.inputProps,autoComplete:'off',spellCheck:false,autoCapitalize:'none',maxLength:128}} error={!!model&&!validModel(model)} helperText={model&&!validModel(model)?'Enter a valid model identifier (not an email address).':'Listing does not guarantee inference access or quota.'}/>}/>
 <FormControlLabel control={<Checkbox checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={working}/>} label={<Typography variant="body2">Send this scan’s bounded audit evidence to {active.name} for analysis.</Typography>}/>
 <Button variant="contained" size="large" disabled={!ready} startIcon={busy?<CircularProgress size={18} color="inherit"/>:<Sparkles size={18}/>} endIcon={!busy?<ArrowRight size={16}/>:undefined} onClick={run}>{busy?'Analyzing website…':'Analyze website'}</Button>
 </Stack></Paper>
 </Stack>
 <Stack spacing={2} sx={{minWidth:0}}>
 <Paper className="ai-panel" sx={{p:{xs:2,md:2.5}}}><Stack spacing={1.5}><Box className="ai-section"><Box className="ai-section-icon" sx={{color:'primary.main',bgcolor:'action.hover'}}><Layers3 size={20}/></Box><Box><Typography variant="h6">Analysis setup</Typography><Typography variant="caption" color="text.secondary">Complete the steps to start.</Typography></Box></Box>
 {stage(!!selected,'Completed scan selected')}{stage(keyValid,'Provider key entered')}{stage(validModel(model),'Model selected')}{stage(consent,'Evidence sharing approved')}
 <Box sx={{borderTop:1,borderColor:'divider',pt:1.5}}><Typography variant="subtitle2">Selected model</Typography><Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{model||'Choose a model to begin'}</Typography><Typography variant="caption" color="text.secondary">{active.name}</Typography></Box></Stack></Paper>
 <Paper className="ai-panel" sx={{p:{xs:2,md:2.5}}}><Stack spacing={1}><Typography variant="h6">Analysis output</Typography>{busy?<><LinearProgress/><Typography role="status" variant="body2" color="text.secondary">Reviewing the scan evidence with {active.name}…</Typography></>:error?<Alert severity="error">{error}</Alert>:result?<><Chip size="small" label="Analysis complete" color="success" variant="outlined" sx={{alignSelf:'flex-start'}}/><Typography sx={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:'.9rem'}}>{result}</Typography><CopyPrompt value={result} label="Copy analysis"/></>:<Box className="ai-empty" sx={{borderColor:'divider',color:'text.secondary'}}><Sparkles size={28}/><Typography variant="body2" sx={{textAlign:'center'}}>Your prioritized findings and validation checklist will appear here.</Typography></Box>}</Stack></Paper>
 <Paper className="ai-panel" sx={{p:{xs:2,md:2.5}}}><Stack spacing={1}><Typography variant="h6">Analysis safeguards</Typography><Typography variant="body2" color="text.secondary">The model receives limited scan evidence, not account credentials or screenshots. No execution tools are provided. Provider charges may apply. Verify AI findings before acting.</Typography>{system.data&&<Box className="ai-between"><CopyPrompt value={system.data.prompt} label="Copy system prompt"/></Box>}{system.isError&&<Alert severity="warning">Unable to load system prompt.</Alert>}</Stack></Paper>
 </Stack></Box></Stack>
}
