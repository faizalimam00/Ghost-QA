import {useState} from 'react';
import {Alert,Button,Paper,Stack,TextField,Typography} from '@mui/material';
import {useQuery} from '@tanstack/react-query';
import {apiRequest} from '../services/api';
import {CopyPrompt} from './CopyPrompt';
type Token={id:string;label:string;expires:number};
export function ApiTokens(){
 const [label,setLabel]=useState(''),[secret,setSecret]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const list=useQuery({queryKey:['api-tokens'],queryFn:()=>apiRequest<{tokens:Token[]}>('/api/v1/api-tokens')});
 async function change(id?:string){setBusy(true);setError('');setSecret('');try{if(id)await apiRequest('/api/v1/api-tokens/'+id,{method:'DELETE'});else{const data=await apiRequest<{token:string}>('/api/v1/api-tokens',{method:'POST',body:JSON.stringify({label})});setSecret(data.token);setLabel('')}await list.refetch()}catch(e){setError(e instanceof Error?e.message:'Token operation failed.')}finally{setBusy(false)}}
 return <Paper sx={{p:3}}><Stack spacing={2}><Typography variant="h6">Personal API tokens</Typography><Typography color="text.secondary">Create and read scans with a dedicated token, without sharing your password. Tokens expire in 30 days, are stored hashed, and cannot change account settings or delete scans. Max five active tokens.</Typography><TextField label="Token name" value={label} onChange={e=>setLabel(e.target.value)}/><Button variant="contained" disabled={busy||!label.trim()||list.isError} onClick={()=>change()}>Generate API token</Button>{error&&<Alert severity="error">{error}</Alert>}{list.isError&&<Alert severity="error">Unable to load API tokens.</Alert>}{secret&&<Alert severity="warning">Copy now; the full token is shown only once.<TextField fullWidth value={secret} InputProps={{readOnly:true}} sx={{my:1}}/><CopyPrompt value={secret} label="Copy API token"/><Button onClick={()=>setSecret('')}>Hide token</Button></Alert>}{(list.data?.tokens||[]).map(t=><Stack key={t.id} direction="row" justifyContent="space-between" alignItems="center"><Typography>{t.label} · expires {new Date(t.expires).toLocaleDateString()}</Typography><Button color="error" disabled={busy} onClick={()=>{if(window.confirm('Revoke this token?'))change(t.id)}}>Revoke</Button></Stack>)}</Stack></Paper>
}
