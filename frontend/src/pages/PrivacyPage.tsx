import {useState} from 'react';
import {Alert,Box,Button,Container,Paper,Stack,TextField,Typography} from '@mui/material';
import {buildPrivacy,initialPrivacy,privacyFields} from '../utils/privacy';
export function PrivacyPage(){
 const [answers,setAnswers]=useState(initialPrivacy);
 const [feedback,setFeedback]=useState('');
 const [generated,setGenerated]=useState(false);
 const result=buildPrivacy(answers);
 const update=(key:keyof typeof answers,value:string)=>{setAnswers(a=>({...a,[key]:value}));setFeedback('');setGenerated(false)};
 const save=()=>{const url=URL.createObjectURL(new Blob([result.text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='privacy-policy.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 return <Container maxWidth="lg" disableGutters><Stack spacing={3}>
 <Box><Typography variant="h4" component="h1">Privacy policy generator</Typography><Typography color="text.secondary">Describe your actual website practices and generate a tailored policy draft. Answers stay in this browser session.</Typography></Box>
 <Alert severity="info">This is an editable drafting tool, not legal advice or a compliance certification. Verify your answers, applicable laws and vendor practices with qualified counsel before publishing. Do not enter secrets or actual customer data.</Alert>
 <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',lg:'1fr 1fr'},gap:3,alignItems:'start'}}>
 <Paper sx={{p:3}}><Stack component="form" spacing={2.5} onSubmit={e=>{e.preventDefault();setGenerated(true);setFeedback('')}}>
 <Typography variant="h6">Website and data practices</Typography>
 {privacyFields.map((f,i)=><TextField key={f.key} fullWidth required label={f.label} helperText={f.hint} value={answers[f.key]} onChange={e=>update(f.key,e.target.value)} multiline={i>=4} minRows={i>=4?2:undefined} inputProps={{maxLength:i>=4?3000:300}}/>)}
 <Button type="submit" variant="contained">Generate policy draft</Button></Stack></Paper>
 <Paper sx={{p:3,minWidth:0}}><Stack spacing={2}><Typography variant="h6">Policy preview</Typography>
 {!generated?<Typography color="text.secondary">Complete every field. State “none” where a practice does not apply. Your draft will use only your answers.</Typography>:result.missing.length?<Alert severity="warning">Complete: {result.missing.join(', ')}</Alert>:<>
 <Box component="pre" sx={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontFamily:'inherit',lineHeight:1.65,m:0}}>{result.text}</Box>
 <Stack direction="row" flexWrap="wrap"><Button variant="contained" onClick={save}>Download TXT</Button><Button onClick={async()=>{try{await navigator.clipboard.writeText(result.text);setFeedback('Copied.')}catch{setFeedback('Clipboard unavailable. Download instead.')}}}>Copy draft</Button></Stack></>}
 <Typography role="status">{feedback}</Typography></Stack></Paper></Box></Stack></Container>
}
