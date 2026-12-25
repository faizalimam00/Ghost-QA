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
  { id: "seo", category: "SEO", title: "Search readiness and discovery files", summary: "Run a public quick or deep scan, open SEO & discovery, and review metadata and indexing directives. The SEO checks read source HTML. Open a completed scan and select Capture screenshot to render its public URL in a desktop browser. Private JPEGs expire after four days and share a 10 MB account limit. Third-party assets are blocked. Automated visual comparisons, AI and journeys below require the original scanner.", bullets: ["Download robots.txt and llms.txt drafts from the observed pages. Review private paths before publishing.", "SEO observations are not verified search index coverage, rankings, or an accessibility certification.", "Use the API reference for programmatic scan creation and status retrieval."] },
  {
    id: 'getting-started',
    category: 'Core Workflow',
    title: 'Scanning Any External or Local Website',
    summary:
      'Enter any http:// or https:// website URL from the Dashboard, the global + New Scan modal, or Testing Lab. No SDK, source code, or GitHub access is required.',
    bullets: [
      'Quick Scan: Audits the primary URL across Desktop (1440x900) and Mobile (390x844) in seconds.',
      'Deep Scan: Discovers internal routes via sitemap.xml and navigation links (up to 25 pages) across up to 5 responsive viewports, running interactive probing, axe-core accessibility, and lab performance checks.',
      'User Journey Test: Converts plain-English instructions (e.g., "Open /pricing, switch to yearly, check FAQ on mobile") into a bounded, non-destructive browser action plan.',
    ],
  },
  {
    id: 'ai-engine',
    category: 'AI & Prompts',
    title: 'Configuring Top-Notch AI Analysis (Optional)',
    summary:
      'GhostQA runs 100% deterministically without an API key. Connecting OpenAI, DeepSeek, Google Gemini, OpenRouter, or local Ollama unlocks root-cause clustering, vision layout critique, autonomous exploration, and per-issue AI deep dives.',
    bullets: [
      'Text-Only Providers (e.g., DeepSeek): Automatically receive structured DOM summaries, bounding boxes, and CSS telemetry without image payloads.',
      'Vision-Capable Models (e.g., GPT-4o, Gemini Flash, Claude): Receive actual viewport screenshots alongside DOM metrics to catch visual hierarchy and spacing flaws.',
      'Per-Issue AI Deep Dive: Inside the Visual Issue Inspector, click "Analyze Root Cause with AI" to generate a tailored fix strategy and refined prompt.',
    ],
  },
  {
    id: 'vibe-prompts',
    category: 'AI & Prompts',
    title: 'Copy AI Fix Prompts & Consolidated Website Prompts',
    summary:
      'Every issue includes a Copy AI Fix Prompt tailored for Cline, Cursor, Claude Code, Codex, Lovable, Bolt, or Windsurf.',
    bullets: [
      'GhostQA never invents repository file paths—it supplies exact CSS selectors, viewport widths, expected vs. observed behavior, and rendered HTML.',
      'Use "Fix My Website Prompt" to bundle selected issues into a single prioritized prompt for full-site repair.',
    ],
  },
  {
    id: 'inspector-regression',
    category: 'Workflows',
    title: 'Visual Issue Inspector, Website Map & Regression Diffs',
    summary:
      'Inspect screenshots with normalized bounding boxes, switch across discovered pages and devices side-by-side, and verify fixes via Rescan.',
    bullets: [
      'Compare Mode: View Desktop, Laptop, Tablet, and Mobile captures side-by-side with per-device issue counts.',
      'Visual Website Map: See discovered routes grouped by crawl depth, HTTP status, load time, and issue density.',
      'Regression Slider: Compare before/after screenshots with a draggable split slider and configure Ignored Dynamic Regions for live banners or timestamps.',
    ],
  },
  {
    id: 'authenticated-ssrf',
    category: 'Security',
    title: 'Authenticated Testing & SSRF Protection',
    summary:
      'Test logged-in dashboards safely with Fernet-encrypted credentials while protecting internal infrastructure from SSRF.',
    bullets: [
      'All URLs, redirects, and Playwright subrequests are validated against private RFC1918, loopback, link-local, and cloud metadata IP ranges.',
      'Localhost scanning works only when ALLOW_LOCAL_TESTING=true is explicitly enabled for local development and Testing Lab fixtures.',
      'Login credentials are encrypted at rest, never returned in API responses, and never forwarded to external AI providers. GhostQA never bypasses CAPTCHA or MFA.',
    ],
  },
  {
    id: 'deployment',
    category: 'Operations',
    title: 'Production Deployment & API Reference',
    summary:
      'Deploy GhostQA on any Linux VPS or macOS machine using PostgreSQL 14+, Gunicorn, Nginx, and the standalone Playwright worker—no Docker or Redis needed.',
    bullets: [
      'API Server: gunicorn -w 2 --threads 4 -b 127.0.0.1:5050 wsgi:app',
      'Browser Worker: backend/.venv/bin/python backend/app/workers/worker.py (uses PostgreSQL FOR UPDATE SKIP LOCKED)',
      'Scheduled Cleanup: scripts/cleanup_screenshots.py prunes expired screenshots according to SCREENSHOT_RETENTION_DAYS.',
    ],
    snippet: `curl -X POST http://127.0.0.1:5050/api/v1/scans \\
  -H "Authorization: Bearer <TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{"target_url":"https://your-site.com","mode":"deep","max_pages":8,"authorized_confirmed":true}'`,
  },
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
            <Typography variant="h4">GhostQA Documentation</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Guides for external Deep Scans, AI provider setup, fix prompts, security boundaries, and VPS deployment.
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
                <Button size="small" variant="outlined" component={RouterLink} to="/app/settings/ai">
                  Configure AI Provider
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

  if (!standalone) return content;

  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'background.default', color: 'text.primary' }}>
      <Box component="header" sx={{ borderBottom: '1px solid', borderColor: 'divider', py: 1.5 }}>
        <Container maxWidth="lg" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box component={RouterLink} to="/" sx={{ textDecoration: 'none' }}>
            <GhostLogo />
          </Box>
          <Stack direction="row" spacing={1.25}>
            <Button variant="outlined" component={RouterLink} to="/">
              Home
            </Button>
            <Button variant="contained" component={RouterLink} to={user ? '/app' : '/register'}>
              {user ? 'Workspace' : 'Get started'}
            </Button>
          </Stack>
        </Container>
      </Box>
      <Container maxWidth="lg" sx={{ py: 5 }}>
        {content}
      </Container>
    </Box>
  );
}
