import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Chip, CircularProgress, Divider, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { Activity, CreditCard, FolderKanban, KeyRound, Mail, RefreshCw, ShieldCheck, Users, UserRoundCheck } from 'lucide-react';
import { useAppStore } from '../stores/appStore';
import { apiRequest } from '../services/api';

type Overview={metrics:Record<string,number>;billing:{connected:boolean};email_delivery:{connected:boolean}};
type Member={id:string;email:string;name:string;created_at:string;last_login:string|null;provider:string;role:string;scans:number;projects:number};
type Directory={users:Member[];total:number;offset:number;limit:number};
const number=(n:number)=>n.toLocaleString();
const date=(value:string|null)=>value?new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'—';

export function AdminPage(){
 const {user}=useAppStore();
 const enabled=user?.role==='superadmin';
 const [input,setInput]=useState(''),[search,setSearch]=useState(''),[offset,setOffset]=useState(0);
 useEffect(()=>{const id=window.setTimeout(()=>{setSearch(input.trim());setOffset(0)},300);return ()=>window.clearTimeout(id)},[input]);
 const overview=useQuery({queryKey:['admin-overview'],queryFn:()=>apiRequest<Overview>('/api/v1/admin/overview'),enabled,retry:false,staleTime:0});
 const directory=useQuery({queryKey:['admin-users',search,offset],queryFn:()=>apiRequest<Directory>('/api/v1/admin/users?'+new URLSearchParams({search,offset:String(offset)})),enabled,retry:false});
 if(!enabled)return <Alert severity="error">This area is restricted to authorized superadmins.</Alert>;
 const metrics=overview.data?.metrics;
 const cards=[{label:'Total users',key:'total_users',Icon:Users,sub:metrics?number(metrics.new_users)+' joined in the last 7 days':''},{label:'Google accounts',key:'google_users',Icon:UserRoundCheck,sub:'Verified Google identities'},{label:'Users with active sessions',key:'active_sessions',Icon:ShieldCheck,sub:'Unexpired sessions'},{label:'Projects',key:'projects',Icon:FolderKanban,sub:'All customer workspaces'},{label:'Website scans',key:'scans',Icon:Activity,sub:metrics?number(metrics.scans_week)+' scans in the last 7 days':''},{label:'Active API tokens',key:'active_tokens',Icon:KeyRound,sub:'Unexpired tokens'}];
 return <Stack spacing={3}>
  <Stack direction={{xs:'column',sm:'row'}} justifyContent="space-between" alignItems={{sm:'center'}} spacing={2}>
   <Box><Stack direction="row" alignItems="center" spacing={1} sx={{mb:1}}><ShieldCheck size={18}/><Chip size="small" label="Superadmin" color="primary" variant="outlined"/></Stack><Typography variant="h4" fontWeight={750}>Platform overview</Typography><Typography color="text.secondary" sx={{mt:.5}}>Monitor GhostQA's users, site audits and account activity from one place.</Typography></Box>
   <Button variant="outlined" startIcon={<RefreshCw size={16}/>} onClick={()=>{void overview.refetch();void directory.refetch()}} disabled={overview.isFetching||directory.isFetching}>Refresh data</Button>
  </Stack>
  {overview.isError&&<Alert severity="error">Unable to load platform metrics. Refresh to try again.</Alert>}
  {overview.isPending&&<CircularProgress size={24}/>}
  {metrics&&<Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(2,1fr)',lg:'repeat(3,1fr)'},gap:2}}>
    {cards.map(({label,key,Icon,sub})=><Paper key={key} variant="outlined" sx={{p:2.5,borderRadius:3}}><Stack direction="row" justifyContent="space-between" alignItems="center"><Typography color="text.secondary" variant="body2">{label}</Typography><Box sx={{color:'primary.main',bgcolor:'action.hover',p:1,borderRadius:2,display:'flex'}}><Icon size={19}/></Box></Stack><Typography variant="h3" sx={{fontWeight:750,mt:1,mb:.5,fontVariantNumeric:'tabular-nums'}}>{number(metrics[key])}</Typography><Typography variant="caption" color="text.secondary">{sub}</Typography></Paper>)}
  </Box>}
  {overview.data&&<Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'1fr 1fr'},gap:2}}>
   <Paper variant="outlined" sx={{p:2.5,borderRadius:3}}><Stack direction="row" spacing={1.5} alignItems="center"><CreditCard size={21}/><Typography variant="h6">Transactions</Typography><Chip size="small" label="Not connected"/></Stack><Typography variant="body2" color="text.secondary" sx={{mt:1}}>GhostQA has no payment provider connected. Revenue, refunds and transaction history cannot be reported yet.</Typography></Paper>
   <Paper variant="outlined" sx={{p:2.5,borderRadius:3}}><Stack direction="row" spacing={1.5} alignItems="center"><Mail size={21}/><Typography variant="h6">Email delivery</Typography><Chip size="small" label="Not connected"/></Stack><Typography variant="body2" color="text.secondary" sx={{mt:1}}>Registered email addresses are in the directory below. No outbound email provider is connected.</Typography></Paper>
  </Box>}
  <Paper variant="outlined" sx={{borderRadius:3,overflow:'hidden'}}>
   <Stack sx={{p:2.5}} direction={{xs:'column',md:'row'}} justifyContent="space-between" alignItems={{md:'center'}} spacing={2}><Box><Typography variant="h6">User directory</Typography><Typography variant="body2" color="text.secondary">{directory.data?number(directory.data.total)+' matching accounts':'Find and review registered accounts'}</Typography></Box><TextField label="Search name or email" size="small" value={input} onChange={e=>setInput(e.target.value)} sx={{minWidth:{md:280}}}/></Stack>
   <Divider/>
   {directory.isPending?<Box sx={{p:3}}><CircularProgress size={24}/></Box>:directory.isError?<Alert severity="error">Unable to load directory.</Alert>:<>
   <TableContainer><Table size="small" sx={{minWidth:760}}><TableHead><TableRow>{['Account','Sign-in method','Joined','Last Google sign-in','Projects','Scans'].map(label=><TableCell key={label}>{label}</TableCell>)}</TableRow></TableHead><TableBody>
    {directory.data?.users.map(member=><TableRow hover key={member.id}><TableCell sx={{py:1.5}}><Typography fontWeight={600} variant="body2">{member.name} {member.role==='superadmin'&&<Chip label="Admin" size="small" color="primary"/>}</Typography><Typography variant="caption" color="text.secondary">{member.email}</Typography></TableCell><TableCell><Chip size="small" variant="outlined" label={member.provider==='google'?'Google':'Legacy password'}/></TableCell><TableCell>{date(member.created_at)}</TableCell><TableCell>{date(member.last_login)}</TableCell><TableCell>{member.projects}</TableCell><TableCell>{member.scans}</TableCell></TableRow>)}
    {!directory.data?.users.length&&<TableRow><TableCell colSpan={6} sx={{textAlign:'center',py:4}}>No matching accounts.</TableCell></TableRow>}
   </TableBody></Table></TableContainer><Divider/><Stack direction="row" alignItems="center" justifyContent="space-between" sx={{p:2}}><Typography variant="caption" color="text.secondary">{directory.data?.total?offset+1:0}–{Math.min(offset+25,directory.data?.total||0)} of {directory.data?.total||0}</Typography><Stack direction="row" spacing={1}><Button disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-25))}>Previous</Button><Button disabled={offset+25>=(directory.data?.total||0)} onClick={()=>setOffset(offset+25)}>Next</Button></Stack></Stack>
   </>}
  </Paper>
 </Stack>;
}
