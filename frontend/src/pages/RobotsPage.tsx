import {Header} from '../components/Header';
import {useState} from 'react';
import {Alert,Button,Checkbox,Container,FormControlLabel,Paper,Stack,TextField,Typography,Box} from '@mui/material';
import {Link} from 'react-router-dom';
import {buildRobots} from '../utils/robots';
export function RobotsPage({standalone=false}:{standalone?:boolean}){
 const [paths,setPaths]=useState('');
 const [allow,setAllow]=useState('');
 const [maps,setMaps]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [message,setMessage]=useState('');
 const {file,pathError,sitemapError}=buildRobots(paths,allow,maps,confirmed);
 const blocked=paths.split(/\r?\n/).some(p=>/^\/(?:\*+)?$/.test(p.trim()));
 return <>{standalone&&<Header/>}<Container className={standalone?"publicPanel":""} maxWidth="md" sx={{py:standalone?5:1}}>
 <Stack spacing={3} onChange={()=>setMessage('')}><Typography variant="h4">robots.txt generator</Typography>
 <Typography color="text.secondary">Create explicit crawl rules. An empty rule list allows crawling. robots.txt is public, not a security control.</Typography>
 <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'1fr 1fr'},gap:3}}>
 <Stack spacing={2}><TextField label="Disallowed paths" multiline minRows={4} value={paths} onChange={e=>{setPaths(e.target.value);setConfirmed(false)}} error={!!pathError} helperText={pathError||'One path per line, e.g. /drafts/ or /search?*'}/>
 <TextField label="Allowed exceptions" multiline minRows={2} value={allow} onChange={e=>setAllow(e.target.value)} helperText="One path per line. Longer matching paths can override broader rules."/>
 {blocked&&<Alert severity="warning"><FormControlLabel control={<Checkbox checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>} label="I intend to block crawling of the site."/></Alert>}
 <TextField label="Sitemap URLs (optional)" multiline minRows={2} value={maps} error={!!sitemapError} helperText={sitemapError||'One published sitemap URL per line.'} placeholder="https://example.com/sitemap.xml" onChange={e=>setMaps(e.target.value)}/></Stack>
 <Paper sx={{p:3,minWidth:0}}><b>robots.txt</b><Box component="pre" sx={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',my:3}}>{file||'Resolve the field errors to preview.'}</Box>
 <Button variant="contained" disabled={!file} download="robots.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(file)}>Download</Button>
 <Button disabled={!file} onClick={async()=>{try{await navigator.clipboard.writeText(file);setMessage('Copied.')}catch{setMessage('Clipboard unavailable. Download the file instead.')}}}>Copy</Button><div role="status">{message}</div></Paper></Box>
 <Typography>Publish at /robots.txt in your site root, then run an audit to verify availability.</Typography>
 <Button component={Link} to={standalone?'/docs':'/app/seo'}>{standalone?'Read scanning guides':'Open SEO & discovery'}</Button></Stack></Container></>
}
