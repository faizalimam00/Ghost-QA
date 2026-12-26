import {Header} from '../components/Header';
import {useState} from 'react';
import {Alert,Button,Checkbox,Container,FormControlLabel,Paper,Stack,TextField,Typography,Box,Tab,Tabs} from '@mui/material';
import {Link} from 'react-router-dom';
import {discoveryFiles} from '../utils/discovery';
export function RobotsPage({standalone=false}:{standalone?:boolean}){
 const [base,setBase]=useState(''),[urls,setUrls]=useState('/'),[paths,setPaths]=useState(''),[allow,setAllow]=useState(''),[confirmed,setConfirmed]=useState(false),[training,setTraining]=useState(false),[map,setMap]=useState(true),[tab,setTab]=useState(0),[message,setMessage]=useState('');
 const files=discoveryFiles(base,urls.split(/\r?\n/).filter(x=>x.trim()),paths,allow,map,confirmed,training);
 const names=['robots.txt','sitemap.xml','llms.txt'],value=[files.robots,files.sitemap,files.llms][tab];
 return <>{standalone&&<Header/>}<Container className={standalone?'publicPanel':''} maxWidth="lg" sx={{py:standalone?5:1}}>
 <Stack spacing={3}><Box><Typography variant="h4">Website discovery toolkit</Typography><Typography color="text.secondary">Create three publish-ready drafts from your intended public pages. For evidence from a live website, open a completed scan.</Typography></Box>
 <Alert severity="info">Only list public, canonical, indexable pages. robots.txt controls crawling, not access. llms.txt is an optional convention, not a ranking signal.</Alert>
 <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'1fr 1fr'},gap:3}}>
 <Paper sx={{p:3}}><Stack spacing={2}><Typography variant="h6">Configure your website</Typography><TextField label="Website URL" placeholder="https://your-site.com" value={base} onChange={e=>setBase(e.target.value)}/><TextField label="Public URLs or paths (one per line)" multiline minRows={5} value={urls} onChange={e=>setUrls(e.target.value)} helperText="Include only pages you intend to index. Entries are not live-verified here."/>
 <TextField label="Disallow paths" multiline minRows={3} value={paths} onChange={e=>{setPaths(e.target.value);setConfirmed(false)}} helperText="Optional: /drafts/ or /search?*"/><TextField label="Allow exceptions" multiline minRows={2} value={allow} onChange={e=>setAllow(e.target.value)}/>
 {paths.split(/\r?\n/).some(p=>/^\/(?:\*+)?$/.test(p.trim()))&&<FormControlLabel control={<Checkbox checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>} label="I intend to block all crawling"/>}
 <FormControlLabel control={<Checkbox checked={map} onChange={e=>setMap(e.target.checked)}/>} label="Reference generated sitemap in robots.txt"/><FormControlLabel control={<Checkbox checked={training} onChange={e=>setTraining(e.target.checked)}/>} label="Opt out of GPTBot and Google-Extended crawling (where honored)"/></Stack></Paper>
 <Paper sx={{p:3,minWidth:0}}><Typography variant="h6">File preview</Typography><Typography color="text.secondary" variant="body2">{files.count} eligible URLs · manual draft, not an SEO audit</Typography><Tabs value={tab} onChange={(_,v)=>{setTab(v);setMessage('')}} variant="scrollable">{names.map(n=><Tab key={n} label={n}/>)}</Tabs>
 {files.error&&base&&<Alert severity="warning">{files.error}</Alert>}<Box component="pre" sx={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',bgcolor:'background.default',p:2,minHeight:140}}>{value||'Enter a website and eligible public URLs to generate this file.'}</Box>
 <Button variant="contained" disabled={!value} download={names[tab]} href={'data:text/plain;charset=utf-8,'+encodeURIComponent(value)}>Download {names[tab]}</Button><Button disabled={!value} onClick={async()=>{try{await navigator.clipboard.writeText(value);setMessage('Copied.')}catch{setMessage('Clipboard unavailable. Download the file instead.')}}}>Copy</Button><Typography role="status">{message}</Typography></Paper></Box>
 <Typography>Publish files at the website root, then run a GhostQA scan to verify availability and measure your SEO score.</Typography><Button component={Link} to={standalone?'/docs':'/app/scans'}>{standalone?'Read scanning guides':'Open scans'}</Button></Stack></Container></>
}
