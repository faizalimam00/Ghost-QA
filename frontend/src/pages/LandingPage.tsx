import { useState, lazy, Suspense } from 'react';
import { Box, Button, Container, Grid, Stack, TextField, Typography, Paper } from '@mui/material';
import { ArrowRight, CheckCircle2, Code2, Globe, Search, ScanLine, Gauge, ShieldCheck, Workflow } from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { GhostLogo } from '../components/GhostLogo';
import { useAppStore } from '../stores/appStore';

const SiteGraph = lazy(() => import('../components/SiteGraph'));
const capabilities = [
  { icon: ScanLine, title: 'Visual QA', detail: 'Find overflow, overlapping controls and broken layouts across desktop and mobile.' },
  { icon: Search, title: 'Search readiness', detail: 'Inspect rendered metadata, headings, canonical URLs and indexing directives.' },
  { icon: Gauge, title: 'Performance', detail: 'Measure browser lab timings and accessibility, with evidence per route.' },
  { icon: Code2, title: 'AI-ready repairs', detail: 'Turn real findings into actionable prompts for your coding assistant.' },
  { icon: Globe, title: 'Site discovery', detail: 'Discover internal routes and prepare robots.txt and llms.txt drafts.' },
  { icon: Workflow, title: 'Regression checks', detail: 'Rescan after changes and compare before-and-after screenshots.' },
];
export function LandingPage() {
  const navigate = useNavigate();
  const { user, setPendingUrl, htmlAudit } = useAppStore();
  const [url, setUrl] = useState('');
  return <Box sx={{ bgcolor: 'background.paper', minHeight: '100dvh' }}>
    <Box component="header" sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider' }}>
      <Container maxWidth="lg"><Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ minHeight: 70 }} spacing={1}>
        <Box component={RouterLink} to="/" sx={{ textDecoration: 'none' }}><GhostLogo /></Box>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ display: { xs: 'none', md: 'flex' } }}>
          <Button href="#capabilities" color="inherit">Product</Button><Button href="#workflow" color="inherit">Workflow</Button>
          <Button component={RouterLink} to="/docs" color="inherit">Documentation</Button>
          <Button component={RouterLink} to="/api-reference" color="inherit">API</Button>
        </Stack>
        <Stack direction="row" spacing={1}><Button component={RouterLink} to="/docs" sx={{ display: { xs: 'inline-flex', md: 'none' } }}>Docs</Button>
          {!user && <Button component={RouterLink} to="/login" color="inherit" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>Sign in</Button>}
          <Button component={RouterLink} to={user ? '/app' : '/register'} variant="contained">{user ? 'Workspace' : 'Get started'}</Button>
        </Stack>
      </Stack></Container>
    </Box>
    <Container maxWidth="lg">
      <Grid container spacing={{ xs: 4, md: 7 }} alignItems="center" sx={{ py: { xs: 7, md: 11 } }}>
        <Grid item xs={12} md={6}>
          <Typography variant="body2" color="primary.main" fontWeight={650} sx={{ mb: 2 }}>Website quality assurance for modern builders</Typography>
          <Typography component="h1" sx={{ fontSize: { xs: '2.8rem', sm: '3.6rem', lg: '4.05rem' }, lineHeight: 1.07, fontWeight: 720, letterSpacing: '-.055em', mb: 2.5 }}>Build fast. Ship with confidence.</Typography>
          <Typography color="text.secondary" sx={{ fontSize: '1.12rem', lineHeight: 1.7, maxWidth: 510, mb: 4 }}>{htmlAudit ? "Audit public website HTML, check search readiness, and generate crawler discovery files." : "Find what is broken, understand why, and give your coding agent a precise fix. Test the website your customers actually see."}</Typography>
          <Stack component="form" direction={{ xs: 'column', sm: 'row' }} spacing={1} onSubmit={e => { e.preventDefault(); setPendingUrl(url.trim()); navigate(user ? '/app?newScan=1' : '/register'); }}>
            <TextField required fullWidth label="Website URL" placeholder="yourwebsite.com" value={url} onChange={e => setUrl(e.target.value)} />
            <Button type="submit" variant="contained" endIcon={<ArrowRight size={17}/>} sx={{ whiteSpace: 'nowrap', px: 2.5 }}>Start scan</Button>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1.5, display: 'block' }}>No source code required. Test websites you own or have permission to audit.</Typography>
        </Grid>
        <Grid item xs={12} md={6}>
          <Paper sx={{ overflow: 'hidden', borderRadius: 2, bgcolor: '#F7F9FC' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}><Stack direction="row" spacing={1} alignItems="center"><Globe size={17}/><Typography fontWeight={650} variant="body2">Website discovery</Typography></Stack><Typography variant="caption" color="text.secondary">Illustrative map</Typography></Stack>
            <Suspense fallback={<Box sx={{ height: 290, display: 'grid', placeItems: 'center' }}>Loading site map…</Box>}><SiteGraph /></Suspense>
            <Stack direction="row" justifyContent="space-between" sx={{ px: 2.5, py: 2, borderTop: '1px solid', borderColor: 'divider' }}><Typography variant="body2" color="text.secondary">Discover routes → inspect → repair</Typography><Typography variant="body2" fontWeight={600}>QA + SEO</Typography></Stack>
          </Paper>
        </Grid>
      </Grid>
      <Box id="capabilities" sx={{ borderTop: '1px solid', borderColor: 'divider', py: { xs: 5, md: 8 }, scrollMarginTop: 90 }}>
        <Typography variant="h3" sx={{ mb: 1 }}>{htmlAudit ? "Public website and SEO audits." : "A complete pre-launch review."}</Typography>
        <Typography color="text.secondary" sx={{ mb: 4 }}>One workspace for the checks that matter before going live.</Typography>
        <Grid container spacing={0} sx={{ borderTop: '1px solid', borderLeft: '1px solid', borderColor: 'divider' }}>
          {(htmlAudit ? [{icon:Search,title:"Search readiness",detail:"Inspect HTML titles, descriptions, headings, canonical URLs and indexing directives."},{icon:Globe,title:"Site discovery",detail:"Discover internal links and draft robots.txt and llms.txt."},{icon:Gauge,title:"HTTP diagnostics",detail:"Check response status and review public discovery files."}] : capabilities).map(({ icon: Icon, title, detail }) => <Grid item xs={12} sm={6} md={4} key={title} sx={{ p: 3, borderRight: '1px solid', borderBottom: '1px solid', borderColor: 'divider' }}>
            <Box sx={{ color: 'primary.main', mb: 2 }}><Icon size={25} strokeWidth={1.6}/></Box><Typography variant="h6" sx={{ mb: 1 }}>{title}</Typography><Typography color="text.secondary" variant="body2" lineHeight={1.65}>{detail}</Typography>
          </Grid>)}
        </Grid>
      </Box>
      <Box id="workflow" sx={{ py: { xs: 5, md: 8 }, scrollMarginTop: 90 }}>
        <Grid container spacing={4}><Grid item xs={12} md={5}><Typography variant="h3" sx={{ mb: 2 }}>From a URL to a fix.</Typography><Typography color="text.secondary" lineHeight={1.7}>Designed for builders shipping with Cursor, Claude Code, Codex, Lovable and other development tools.</Typography></Grid>
        <Grid item xs={12} md={7}><Stack spacing={2}>{[['Run a scan','Choose a quick check or deep crawl of public links.'],['Review evidence','Review HTML metadata, indexing directives and discovery files.'],['Repair and verify','Download discovery files and rescan your site after fixes.']].map(([title, detail]) => <Stack key={title} direction="row" spacing={2} alignItems="flex-start"><Box sx={{ color: 'primary.main', mt: .3 }}><CheckCircle2 size={24}/></Box><Box><Typography variant="h6">{title}</Typography><Typography color="text.secondary" variant="body2">{detail}</Typography></Box></Stack>)}</Stack></Grid></Grid>
      </Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center" justifyContent="space-between" sx={{ py: 4, borderTop: '1px solid', borderColor: 'divider' }}><Stack direction="row" alignItems="center" spacing={1}><ShieldCheck size={21}/><Typography variant="body2" color="text.secondary">Authorized, evidence-based testing.</Typography></Stack><Button component={RouterLink} to={user ? '/app' : '/register'} variant="contained" endIcon={<ArrowRight size={17}/>}>Open your workspace</Button></Stack>
    </Container>
    <Box component="footer" sx={{ borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.default' }}><Container maxWidth="lg"><Stack direction={{ xs: 'column', sm: 'row' }} alignItems="center" justifyContent="space-between" spacing={2} sx={{ py: 3 }}><GhostLogo/><Stack direction="row" spacing={1}><Button component={RouterLink} to="/docs">Documentation</Button><Button component={RouterLink} to="/api-reference">API reference</Button><Button component={RouterLink} to="/login">Sign in</Button></Stack></Stack></Container></Box>
  </Box>;
}
