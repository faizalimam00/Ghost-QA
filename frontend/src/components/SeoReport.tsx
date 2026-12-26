import { useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, Divider, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { Download, Copy } from 'lucide-react';
import type { ScanDetail } from '../types/api';

type Check = { name: string; status: 'pass' | 'review'; evidence: string; recommendation: string };
type Seo = { checks?: Check[]; metadata?: { robots?: string }; error?: string; discovery_files?: Array<{ path: string; status: number | null; content_type?: string; available: boolean }> };
function getSeo(p: ScanDetail['pages'][number] | undefined) { return p?.dom_summary.seo as Seo | undefined; }
function download(name: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function safeText(text: string) { return text.replace(/[\r\n\[\]<>]/g, ' ').trim().slice(0, 150); }
export function SeoReport({ scan }: { scan: ScanDetail }) {
  const [pageId, setPageId] = useState('');
  const [feedback, setFeedback] = useState('');
  const [excluded, setExcluded] = useState('/admin/\n/account/');
  const [sitemap, setSitemap] = useState(false);
  const pages = scan.pages.filter(p => getSeo(p)?.checks?.length);
  const page = pages.find(p => p.id === pageId) || pages[0];
  const checks = page ? getSeo(page)?.checks || [] : [];
  const discovery = scan.pages.flatMap(p => getSeo(p)?.discovery_files || []);
  const files = useMemo(() => {
    let origin = '';
    try { origin = new URL(scan.target_url).origin; } catch { return { robots: '', llms: '', xml: '', meta: '', schema: '' }; }
    const paths = excluded.split(/\r?\n/).map(x => x.trim()).filter(x => /^\/[A-Za-z0-9_./*%-]*$/.test(x));
    const robots = ['User-agent: *', 'Allow: /', ...paths.map(p => 'Disallow: ' + p), ...(sitemap ? ['Sitemap: ' + origin + '/sitemap.xml'] : [])].join('\n') + '\n';
    const publicPages = scan.pages.filter(p => {
      try { const u = new URL(p.url); return u.origin === origin && !u.search && !u.hash && !paths.some(path => u.pathname.startsWith(path.replace(/\*.*$/, ''))) && p.status_code && p.status_code >= 200 && p.status_code < 300 && getSeo(p)?.checks?.some(c => c.name === 'Indexing directive' && c.status === 'pass'); } catch { return false; }
    });
    const links = [...new Map(publicPages.map(p => [p.url, p])).values()].map(p => '- [' + safeText(p.title || new URL(p.url).pathname) + '](' + encodeURI(p.url).replace(/\(/g,'%28').replace(/\)/g,'%29') + ')');
    const xmlEscape=(v:string)=>v.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]||c));
    const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...new Set(publicPages.map(p=>p.url))].map(u=>'  <url><loc>'+xmlEscape(u)+'</loc></url>').join('\n')+'\n</urlset>\n';
    const selected=publicPages.find(p=>p.id===pageId)||publicPages[0];
    const metadata=getSeo(selected||scan.pages[0])?.metadata as {title?:string;description?:string}|undefined;
    const title=metadata?.title||selected?.title||'';
    const desc=metadata?.description||'';
    const url=selected?.url||origin;
    const meta='<title>'+xmlEscape(title)+'</title>\n<meta name="description" content="'+xmlEscape(desc)+'">\n<link rel="canonical" href="'+xmlEscape(url)+'">\n<meta property="og:title" content="'+xmlEscape(title)+'">\n<meta property="og:description" content="'+xmlEscape(desc)+'">\n<meta property="og:url" content="'+xmlEscape(url)+'">\n<meta name="twitter:card" content="summary">';
    const schema=JSON.stringify({'@context':'https://schema.org','@type':'WebPage',url,name:title,description:desc},null,2).replace(/</g,'\\u003c');
    return { robots, xml, meta, schema, llms: '# ' + new URL(origin).hostname + '\n\n> Public pages observed during the website audit. Review before publishing.\n\n## Pages\n\n' + links.join('\n') + '\n' };
  }, [scan, excluded, sitemap, pageId]);
  if (scan.authenticated_mode || scan.mode === 'journey') return <Alert severity="info">Discovery files and SEO checks are available only for public quick and deep scans. Run a new public scan.</Alert>;
  if (!pages.length) return <Alert severity="info">No SEO observations are available yet. Run a new quick or deep scan with the updated worker.</Alert>;
  const copy = async (value: string) => { try { await navigator.clipboard.writeText(value); setFeedback('Copied to clipboard.'); } catch { setFeedback('Clipboard unavailable. Use Download instead.'); } };
  return <Stack spacing={3}>
    <Box><Typography variant="h5">Search readiness</Typography><Typography color="text.secondary" variant="body2">{scan.config?.audit_type === "http_html" ? "Source HTML observations only; JavaScript-rendered content is not measured." : "Rendered page observations, not a search ranking or index coverage report."}</Typography></Box>
    <Paper sx={{ p: 2.5 }}><Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between"><TextField select label="Audited page" value={page?.id || ''} onChange={e => setPageId(e.target.value)} sx={{ minWidth: 0, flex: 1 }}>{pages.map(p => <MenuItem key={p.id} value={p.id}>{p.url}</MenuItem>)}</TextField><Chip color="success" label={checks.filter(c=>c.status==='pass').length + ' of ' + checks.length + ' checks passed'}/></Stack>
      <TableContainer sx={{ mt: 2 }}><Table size="small"><TableHead><TableRow><TableCell>Check</TableCell><TableCell>Status</TableCell><TableCell>Evidence</TableCell><TableCell>Recommendation</TableCell></TableRow></TableHead><TableBody>{checks.map(c => <TableRow key={c.name}><TableCell>{c.name}</TableCell><TableCell><Chip size="small" color={c.status==='pass'?'success':'warning'} label={c.status==='pass'?'Pass':'Review'} variant="outlined"/></TableCell><TableCell sx={{ overflowWrap: 'anywhere', maxWidth: 300 }}>{c.evidence}</TableCell><TableCell>{c.status==='review'?c.recommendation:'—'}</TableCell></TableRow>)}</TableBody></Table></TableContainer>
    </Paper>
    <Paper sx={{p:2.5}}><Stack spacing={1}><Typography variant="h6">Repair prompt for your coding agent</Typography><Typography color="text.secondary" variant="body2">Copy the actual review findings and ask your coding agent to apply and verify the fixes.</Typography><Button startIcon={<Copy size={15}/>} onClick={()=>copy("Review the website "+scan.target_url+" and verify these source HTML SEO findings before fixing them.\n"+pages.flatMap(p=> (getSeo(p)?.checks || []).filter(c=>c.status==="review").map(c=>p.url+" — "+c.name+": "+c.evidence+". "+c.recommendation)).join("\n")+"\nDo not invent files, data, or search rankings. Re-run the audit after changes.")}>Copy SEO repair prompt</Button></Stack></Paper>
    <Box><Typography variant="h5">Discovery files</Typography><Typography color="text.secondary" variant="body2">Generate drafts from this scan. Review exclusions and deploy at the website root. robots.txt is not access control; llms.txt is an optional convention.</Typography></Box>
    {discovery.length > 0 && <Paper sx={{p:2.5}}><Typography variant="h6" sx={{mb:1.5}}>Live file checks</Typography><Stack spacing={1}>{discovery.map(f=><Stack key={f.path} direction="row" justifyContent="space-between" alignItems="center"><Typography className="mono">{f.path}</Typography><Chip size="small" variant="outlined" color={f.available?"success":"warning"} label={f.available?"Available":f.status?"HTTP "+f.status+(f.status===200?" · unexpected content type":""):"Not reachable"}/></Stack>)}</Stack></Paper>}
    <Paper sx={{ p: 2.5 }}><Stack spacing={2}><TextField multiline minRows={2} label="Disallowed path prefixes (one per line)" value={excluded} onChange={e => setExcluded(e.target.value)} helperText="Use ordinary URL paths beginning with /. Review all sensitive paths."/><label><input type="checkbox" checked={sitemap} onChange={e => setSitemap(e.target.checked)}/> Include /sitemap.xml (only if it exists)</label></Stack><Divider sx={{ my: 2 }}/>
      {([['robots.txt', files.robots], ['llms.txt', files.llms], ['sitemap.xml', files.xml], ['meta-tags.html',files.meta], ['webpage-schema.json',files.schema]] as const).map(([name, value]) => <Box key={name} sx={{ mb: 3 }}><Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap"><Typography variant="h6">{name}</Typography><Stack direction="row"><Button startIcon={<Copy size={15}/>} onClick={()=>copy(value)}>Copy</Button><Button startIcon={<Download size={15}/>} onClick={()=>download(name,value)}>Download</Button></Stack></Stack><Box component="pre" sx={{ p: 2, bgcolor: 'background.default', border: '1px solid', borderColor: 'divider', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '.82rem' }}>{value}</Box></Box>)}
      {feedback && <Alert severity="info">{feedback}</Alert>}
    </Paper>
  </Stack>;
}
