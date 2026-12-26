import {useState} from 'react';
import {Button,Container,Paper,Stack,TextField,Typography,Box} from '@mui/material';
import {Link} from 'react-router-dom';
import {GhostLogo} from '../components/GhostLogo';
export function RobotsPage({standalone=false}:{standalone?:boolean}){
 const [paths,setPaths]=useState('/admin/\n/account/');
 const [map,setMap]=useState('');
 const [message,setMessage]=useState('');
 const rules=[...new Set(paths.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))];
 const bad=rules.some(p=>!/^\/[A-Za-z0-9_./*%$-]+$/.test(p)||/^\/\*+$/.test(p));
 let invalid=false;
 if(map)try{const u=new URL(map);invalid=!['http:','https:'].includes(u.protocol)||!!(u.username||u.password||u.hash)||/\s/.test(map)}catch{invalid=true}
 const file=['User-agent: *',...rules.map(p=>'Disallow: '+p),...(!rules.length?['Allow: /']:[]),...(map?['','Sitemap: '+map]:[])].join('\n')+'\n';
 return <Container maxWidth="md" sx={{py:standalone?5:1}}>
 {standalone&&<Box sx={{display:'flex',justifyContent:'space-between',mb:6}}><Link to="/"><GhostLogo/></Link><Button component={Link} to="/docs">Docs</Button></Box>}
 <Stack spacing={3} onChange={()=>setMessage('')}><Typography variant="h4">robots.txt generator</Typography>
 <Typography color="text.secondary">Choose which paths crawlers should skip. Leave the list empty to allow all paths. Anyone can read this file. Protect private pages with authentication.</Typography>
 <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'1fr 1fr'},gap:3}}>
 <Stack spacing={3}><TextField label="Excluded paths" multiline minRows={5} value={paths} onChange={e=>setPaths(e.target.value)} error={bad} helperText={bad?'Start each path with / and avoid blocking the whole site.':'One path per line, such as /drafts/'}/>
 <TextField label="Sitemap URL (optional)" value={map} error={invalid} helperText={invalid?'Enter a complete public URL.':'Include only a published sitemap.'} placeholder="https://example.com/sitemap.xml" onChange={e=>setMap(e.target.value)}/></Stack>
 <Paper sx={{p:3,minWidth:0}}><b>robots.txt</b><Box component="pre" sx={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',my:3}}>{bad||invalid?'Resolve the field errors to preview.':file}</Box>
 <Button variant="contained" disabled={bad||invalid} download="robots.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(file)}>Download</Button>
 <Button disabled={bad||invalid} onClick={async()=>{try{await navigator.clipboard.writeText(file);setMessage('Copied.')}catch{setMessage('Clipboard unavailable. Download the file instead.')}}}>Copy</Button><div role="status">{message}</div></Paper></Box>
 <Typography>Publish at /robots.txt in your site root, then run a scan to check the response and content type.</Typography>
 <Button component={Link} to="/app/seo">Open SEO & discovery</Button></Stack></Container>
}
