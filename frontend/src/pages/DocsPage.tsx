import {Header} from '../components/Header';
import {useEffect} from 'react';
import { useMemo, useState } from 'react';
import { Box, Button, Chip, Container, Divider, Grid, Stack, TextField, Typography } from '@mui/material';
import { BookOpen, Check, Copy, Search, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import { Link as RouterLink } from 'react-router-dom';
import { GhostLogo } from '../components/GhostLogo';
import { useAppStore } from '../stores/appStore';

interface DocSection {
  id: string;
  category: string;
  title: string;
  summary: string;
  bullets: string[];
  snippet?: string;
}

const DOC_SECTIONS: DocSection[] = [
  {id:'scan',category:'Scanning',title:'Choose a scan',summary:'Enter a public HTTPS URL you have permission to test.',bullets:['Quick checks the source HTML of one page. Open Visual inspector for optional screenshots.','Deep recursively follows eligible same-origin source links and sitemap URLs within a 20-page and time budget. Excluded, query and private-action paths are not crawled.','Deep automatically starts browser capture on the target page. The SEO results remain available if the browser fails.']},
  {id:'visual',category:'Browser',title:'Inspect desktop and mobile',summary:'Open Visual inspector and switch between 1280 × 800 and 390 × 844 previews.',bullets:['Only same-origin GET resources load. External scripts, fonts and images may be missing.','Review overflow, viewport settings and visible samples of controls, images and text. Locate the first flagged element where available.','Private JPEGs expire after four days. Production accounts share 10 MB across scans unless development mode is enabled. Delete old previews to free space.','Production browser capture has account and service quotas; development deployments can disable those application quotas.']},
  {id:'seo',category:'SEO',title:'Search readiness and discovery',summary:'The score is the percentage of passing source HTML checks across audited pages.',bullets:['Review each page in SEO & discovery and copy the repair prompt. A pass does not guarantee indexing or rankings.','Generate robots.txt and llms.txt drafts from the report. Review exclusions and sitemap availability before publishing at the domain root.','Use access controls for private content. robots.txt is public.']},
  {id:'quality',category:'Reports',title:'Review source quality',summary:'Open Quality checks on a new scan. Filter by category and copy a repair brief.',bullets:['Quick and Deep review labels, IDs, heading order, frame titles, scripts and HTML size where applicable. These are source checks, not a full accessibility audit.','Deep records HTTP status and redirect evidence for attempted eligible linked pages. A 404 or 410 has high priority. Unverified links need manual review.','Discovery checks sample the structure of robots.txt, sitemap.xml and optional llms.txt up to 128 KiB. Inspect larger files separately.','Performance & site map includes browser error and request counts when captured by the updated renderer. External resources are blocked.']},
  {id:'compare',category:'Reports',title:'Verify a fix',summary:'Rescan the same URL after deploying your changes.',bullets:['Open Compare scans on the new report to select an earlier result from the project.','Review the old and new search checks and compare matching desktop or mobile previews while both are available. Adjust the RGB threshold to ignore small changes in JPEGs. Missing coverage is shown separately from fixes.','Performance & site map shows HTTP response timings and discovered links. Browser timings describe one run.']},
];

export function DocsPage({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAppStore();
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.bullets.some((b) => b.toLowerCase().includes(q))
    );
  }, [query]);

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  const content = (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={2} sx={{ mb: 3.5 }}>
        <Box>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
            <BookOpen size={20} />
            <Typography variant="h4">Documentation</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Learn how to scan a site, inspect mobile layouts and verify your changes.
          </Typography>
        </Box>
        <TextField
          size="small"
          placeholder="Search docs..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ minWidth: { sm: 260 } }}
          InputProps={{
            startAdornment: <Search size={14} style={{ marginRight: 8, opacity: 0.6 }} />,
          }}
        />
      </Stack>

      <Grid container spacing={3}>
        <Grid item xs={12} md={3}>
          <Box sx={{ p: 2, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', position: { md: 'sticky' }, top: 24 }}>
            <Typography variant="overline" color="text.secondary">
              Contents
            </Typography>
            <Stack spacing={0.75} sx={{ mt: 1 }}>
              {DOC_SECTIONS.map((s) => (
                <Typography
                  key={s.id}
                  component="a"
                  href={`#${s.id}`}
                  sx={{
                    fontSize: '0.84rem',
                    color: 'text.secondary',
                    textDecoration: 'none',
                    py: 0.35,
                    '&:hover': { color: 'primary.main' },
                  }}
                >
                  {s.title}
                </Typography>
              ))}
            </Stack>
            <Divider sx={{ my: 2 }} />
            <Stack spacing={1}>
              <Button component={RouterLink} to={standalone ? "/api-reference" : "/app/api-reference"} variant="outlined">API reference</Button>
              <Button size="small" variant="contained" component={RouterLink} to={user ? '/app' : '/register'}>
                {user ? 'Open Scan Workspace' : 'Start Scanning'}
              </Button>
              {user && (
                <Button size="small" variant="outlined" component={RouterLink} to="/robots">
                  Generate robots.txt
                </Button>
              )}
            </Stack>
          </Box>
        </Grid>

        <Grid item xs={12} md={9}>
          <Stack spacing={2.5}>
            {filtered.length === 0 && <Typography color="text.secondary">No matching guides. Try a different search.</Typography>}
            {filtered.map((sec) => (
              <Box
                key={sec.id}
                id={sec.id}
                sx={{
                  p: 3,
                  borderRadius: '8px',
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                  <Chip
                    size="small"
                    label={sec.category}
                    variant="outlined"
                    icon={
                      sec.category === 'Security' ? (
                        <ShieldCheck size={13} />
                      ) : sec.category === 'AI & Prompts' ? (
                        <Sparkles size={13} />
                      ) : (
                        <Terminal size={13} />
                      )
                    }
                  />
                </Stack>
                <Typography variant="h5" sx={{ mb: 1 }}>
                  {sec.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.65 }}>
                  {sec.summary}
                </Typography>
                <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                  {sec.bullets.map((b, i) => (
                    <li key={i}>
                      <Typography variant="body2" sx={{ mb: 0.75, lineHeight: 1.55 }}>
                        {b}
                      </Typography>
                    </li>
                  ))}
                </Box>
                {sec.snippet && (
                  <Box sx={{ mt: 2, p: 1.5, borderRadius: '6px', bgcolor: 'background.default', border: '1px solid', borderColor: 'divider', position: 'relative' }}>
                    <Button
                      size="small"
                      onClick={() => copyText(sec.id, sec.snippet!)}
                      startIcon={copiedId === sec.id ? <Check size={13} /> : <Copy size={13} />}
                      sx={{ position: 'absolute', top: 8, right: 8 }}
                    >
                      {copiedId === sec.id ? 'Copied' : 'Copy'}
                    </Button>
                    <Typography className="mono" sx={{ fontSize: '0.76rem', whiteSpace: 'pre-wrap', pr: 8 }}>
                      {sec.snippet}
                    </Typography>
                  </Box>
                )}
              </Box>
            ))}
          </Stack>
        </Grid>
      </Grid>
    </Box>
  );

  useEffect(()=>{if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView()},[]);
  if (!standalone) return content;
  return <><Header/><Container component="main" className="publicPanel" maxWidth="lg">{content}</Container></>
}
