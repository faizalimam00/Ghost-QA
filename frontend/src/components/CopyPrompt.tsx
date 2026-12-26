import {useState} from 'react';
import {Alert,Button,Dialog,DialogTitle,DialogContent,DialogActions,TextField} from '@mui/material';
import {Copy} from 'lucide-react';
export function CopyPrompt({value,label='Copy repair prompt'}:{value:string;label?:string}){
 const [open,setOpen]=useState(false),[status,setStatus]=useState('');
 const copy=async()=>{try{await navigator.clipboard.writeText(value);setStatus('Copied to clipboard.')}catch{setOpen(true);setStatus('Select and copy the prompt manually.')}};
 return <><Button variant="outlined" startIcon={<Copy size={16}/>} onClick={copy}>{label}</Button><Button size="small" onClick={()=>setOpen(true)}>Preview</Button>{status&&<Alert severity="info" role="status">{status}</Alert>}<Dialog open={open} onClose={()=>setOpen(false)} fullWidth maxWidth="md"><DialogTitle>Repair prompt</DialogTitle><DialogContent><TextField multiline fullWidth minRows={12} maxRows={24} value={value} InputProps={{readOnly:true}}/></DialogContent><DialogActions><Button onClick={()=>setOpen(false)}>Close</Button><Button variant="contained" onClick={copy}>Copy prompt</Button></DialogActions></Dialog></>;
}
