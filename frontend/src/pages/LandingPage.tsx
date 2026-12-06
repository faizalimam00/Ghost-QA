import { useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Chip,
  Container,
  Grid,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Code2,
  Eye,
  Gauge,
  Layers,
  Monitor,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Tablet,
} from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { GhostLogo } from '../components/GhostLogo';
import { useAppStore } from '../stores/appStore';

const EXAMPLE_ISSUES = [
  {
    id: 'ex-1',
    num: 1,
    device: 'mobile',
    title: 'Mobile navigation overflows viewport by 84px',
    severity: 'critical',
    selector: 'header > nav.primary-nav',
    box: { left: '10%', top: '6%', width: '86%', height: '10%' },
    observed: 'Horizontal scrollWidth (474px) exceeds 390px mobile viewport.',
    fixPrompt:
      'The mobile navigation on /pricing overflows horizontally at 390px by 84px (`header > nav.primary-nav`). Replace fixed width with flex-wrap or a responsive mobile drawer and verify at 390x844 and 1440x900.',
  },
  {
    id: 'ex-2',
    num: 2,
    device: 'desktop',
    title: 'Secondary CTA overlaps primary trial button',
    severity: 'high',
    selector: '.hero-actions > .btn-demo',
    box: { left: '14%', top: '54%', width: '34%', height: '12%' },
    observed: 'Negative left margin (-48px) causes 38% bounding-box collision on interactive buttons.',
    fixPrompt:
      'Remove the negative margin on `.hero-actions > .btn-demo` and use `gap: 12px` in the flex row so the two CTA buttons never collide.',
  },
  {
    id: 'ex-3',
    num: 3,
    device: 'tablet',
    title: 'Pricing tier API returns HTTP 500 on tab switch',
    severity: 'critical',
    selector: 'fetch(/api/pricing-tier)',
    box: { left: '12%', top: '36%', width: '76%', height: '24%' },
    observed: 'Clicking Yearly billing triggered GET /api/pricing-tier -> 500 Internal Server Error.',
    fixPrompt:
      'Inspect the `/api/pricing-tier` route handler and ensure yearly billing parameters return HTTP 200 JSON without throwing.',
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const { user, themeMode, toggleTheme, setPendingUrl } = useAppStore();
  const [heroUrl, setHeroUrl] = useState('');
  const [demoDevice, setDemoDevice] = useState<'desktop' | 'tablet' | 'mobile'>('mobile');
  const [selectedExampleId, setSelectedExampleId] = useState<string>('ex-1');
  const [copiedEx, setCopiedEx] = useState(false);

  const activeExample = EXAMPLE_ISSUES.find((e) => e.id === selectedExampleId) || EXAMPLE_ISSUES[0];

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = heroUrl.trim();
    if (!trimmed) return;
    setPendingUrl(trimmed);
    navigate(user ? '/app?newScan=1' : '/register');
  };

  const handleCopyDemoPrompt = () => {
    navigator.clipboard.writeText(activeExample.fixPrompt);
    setCopiedEx(true);
    setTimeout(() => setCopiedEx(false), 1800);
  };

  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'background.default', color: 'text.primary' }}>
      {/* Top Navigation */}
      <Box
        component="header"
        sx={{
          borderBottom: '1px solid',
          borderColor: 'divider',
          position: 'sticky',
          top: 0,
          zIndex: 30,
          bgcolor: 'background.default',
        }}
      >
        <Container maxWidth="lg" sx={{ py: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <GhostLogo />
          <Stack direction="row" spacing={3} sx={{ display: { xs: 'none', md: 'flex' } }}>
            <Typography component="a" href="#how-it-works" sx={{ fontSize: '0.88rem', color: 'text.secondary', textDecoration: 'none', '&:hover': { color: 'text.primary' } }}>
              How it works
            </Typography>
            <Typography component="a" href="#capabilities" sx={{ fontSize: '0.88rem', color: 'text.secondary', textDecoration: 'none', '&:hover': { color: 'text.primary' } }}>
              Capabilities
            </Typography>
            <Typography component="a" href="#pricing" sx={{ fontSize: '0.88rem', color: 'text.secondary', textDecoration: 'none', '&:hover': { color: 'text.primary' } }}>
              Pricing
            </Typography>
            <Typography component="a" href="#faq" sx={{ fontSize: '0.88rem', color: 'text.secondary', textDecoration: 'none', '&:hover': { color: 'text.primary' } }}>
              FAQ
            </Typography>
            <Typography component={RouterLink} to="/docs" sx={{ fontSize: '0.88rem', color: 'text.secondary', textDecoration: 'none', '&:hover': { color: 'text.primary' } }}>
              Docs
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <IconButton size="small" onClick={toggleTheme} aria-label="Toggle color theme" sx={{ color: 'text.secondary' }}>
              {themeMode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </IconButton>
            {user ? (
              <Button variant="contained" component={RouterLink} to="/app">
                Open Workspace
              </Button>
            ) : (
              <>
                <Button variant="outlined" component={RouterLink} to="/login">
                  Sign in
                </Button>
                <Button variant="contained" component={RouterLink} to="/register">
                  Get started
                </Button>
              </>
            )}
          </Stack>
        </Container>
      </Box>

      {/* Hero Section */}
      <Container maxWidth="lg" sx={{ pt: { xs: 7, md: 11 }, pb: { xs: 6, md: 9 } }}>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <Box sx={{ maxWidth: 760, mx: 'auto', textAlign: 'center' }}>
            <Chip
              label="You vibe code it. We make sure it works."
              size="small"
              sx={{
                mb: 2.5,
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                color: 'primary.main',
                fontWeight: 600,
              }}
            />
            <Typography
              variant="h1"
              sx={{
                fontSize: { xs: '2.35rem', sm: '3.25rem', md: '3.85rem' },
                lineHeight: 1.08,
                mb: 2.25,
              }}
            >
              Your AI built it. Did anyone test it?
            </Typography>
            <Typography
              sx={{
                fontSize: { xs: '1.02rem', md: '1.18rem' },
                color: 'text.secondary',
                maxWidth: 620,
                mx: 'auto',
                lineHeight: 1.6,
                mb: 4,
              }}
            >
              GhostQA launches a real browser, explores your pages across desktop and mobile, catches broken interfaces and console crashes, and generates exact fix prompts for your AI coding assistant.
            </Typography>

            <Box
              component="form"
              onSubmit={handleHeroSubmit}
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                gap: 1.25,
                maxWidth: 620,
                mx: 'auto',
                p: 1,
                borderRadius: '8px',
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              <TextField
                fullWidth
                placeholder="https://your-app.vercel.app"
                aria-label="Website URL to scan"
                value={heroUrl}
                onChange={(e) => setHeroUrl(e.target.value)}
                InputProps={{
                  sx: {
                    fontFamily: `'JetBrains Mono', monospace`,
                    fontSize: '0.92rem',
                    border: 'none',
                    '& fieldset': { border: 'none' },
                  },
                }}
              />
              <Button
                type="submit"
                variant="contained"
                size="large"
                endIcon={<ArrowRight size={16} />}
                sx={{ whiteSpace: 'nowrap', px: 3 }}
              >
                Scan my website
              </Button>
            </Box>

            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              No SDK required. No GitHub repo access needed. Safe non-destructive browser testing.
            </Typography>
          </Box>
        </motion.div>

        {/* Interactive Product Demonstration (Clearly labeled Example Data) */}
        <Box
          sx={{
            mt: { xs: 6, md: 8 },
            borderRadius: '10px',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              px: 2.5,
              py: 1.5,
              borderBottom: '1px solid',
              borderColor: 'divider',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
            }}
          >
            <Stack direction="row" spacing={1.25} alignItems="center">
              <Chip label="EXAMPLE AUDIT PREVIEW" size="small" color="primary" variant="outlined" />
              <Typography className="mono" sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>
                https://pulseflow-demo.example/pricing
              </Typography>
            </Stack>

            <Stack direction="row" spacing={0.75} alignItems="center">
              <Button
                size="small"
                variant={demoDevice === 'desktop' ? 'contained' : 'outlined'}
                startIcon={<Monitor size={14} />}
                onClick={() => {
                  setDemoDevice('desktop');
                  setSelectedExampleId('ex-2');
                }}
              >
                1440px
              </Button>
              <Button
                size="small"
                variant={demoDevice === 'tablet' ? 'contained' : 'outlined'}
                startIcon={<Tablet size={14} />}
                onClick={() => {
                  setDemoDevice('tablet');
                  setSelectedExampleId('ex-3');
                }}
              >
                768px
              </Button>
              <Button
                size="small"
                variant={demoDevice === 'mobile' ? 'contained' : 'outlined'}
                startIcon={<Smartphone size={14} />}
                onClick={() => {
                  setDemoDevice('mobile');
                  setSelectedExampleId('ex-1');
                }}
              >
                390px
              </Button>
            </Stack>
          </Box>

          <Grid container>
            {/* Left Issues List */}
            <Grid item xs={12} md={4} sx={{ borderRight: { md: '1px solid' }, borderColor: 'divider', p: 2 }}>
              <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1.25 }}>
                Detected Findings (Example)
              </Typography>
              <Stack spacing={1}>
                {EXAMPLE_ISSUES.map((ex) => {
                  const selected = ex.id === activeExample.id;
                  return (
                    <Box
                      key={ex.id}
                      onClick={() => {
                        setSelectedExampleId(ex.id);
                        setDemoDevice(ex.device as 'desktop' | 'tablet' | 'mobile');
                      }}
                      sx={{
                        p: 1.5,
                        borderRadius: '6px',
                        border: '1px solid',
                        borderColor: selected ? 'primary.main' : 'divider',
                        bgcolor: selected ? 'action.hover' : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                        <Typography className="mono" sx={{ fontSize: '0.72rem', color: 'primary.main', fontWeight: 700 }}>
                          #{ex.num} · {ex.device.toUpperCase()}
                        </Typography>
                        <Typography
                          sx={{
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            color: ex.severity === 'critical' ? 'error.main' : 'warning.main',
                            textTransform: 'uppercase',
                          }}
                        >
                          {ex.severity}
                        </Typography>
                      </Stack>
                      <Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{ex.title}</Typography>
                    </Box>
                  );
                })}
              </Stack>
            </Grid>

            {/* Center Visual Viewport Preview */}
            <Grid item xs={12} md={4} sx={{ p: 2.5, display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: { md: '1px solid' }, borderColor: 'divider' }}>
              <Box
                sx={{
                  width: demoDevice === 'mobile' ? 230 : demoDevice === 'tablet' ? 290 : '100%',
                  height: 310,
                  borderRadius: '8px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: '#101013',
                  position: 'relative',
                  p: 2,
                  transition: 'width 200ms ease',
                  overflow: 'hidden',
                }}
              >
                {/* Realistic wireframe UI representing captured website */}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1.5, borderBottom: '1px solid #2A2A30' }}>
                  <Box sx={{ width: 54, height: 10, borderRadius: 1, bgcolor: '#F5F5F7' }} />
                  <Stack direction="row" spacing={1}>
                    <Box sx={{ width: 32, height: 8, borderRadius: 1, bgcolor: '#52525B' }} />
                    <Box sx={{ width: 32, height: 8, borderRadius: 1, bgcolor: '#52525B' }} />
                    <Box sx={{ width: 40, height: 8, borderRadius: 1, bgcolor: '#52525B' }} />
                  </Stack>
                </Box>
                <Box sx={{ mt: 3 }}>
                  <Box sx={{ width: '75%', height: 14, borderRadius: 1, bgcolor: '#F5F5F7', mb: 1 }} />
                  <Box sx={{ width: '55%', height: 10, borderRadius: 1, bgcolor: '#71717A', mb: 3 }} />
                  <Box sx={{ p: 1.5, borderRadius: '6px', border: '1px solid #2A2A30', mb: 2.5 }}>
                    <Box sx={{ width: '40%', height: 10, bgcolor: '#A1A1AA', borderRadius: 1, mb: 1 }} />
                    <Box sx={{ width: '85%', height: 8, bgcolor: '#3F3F46', borderRadius: 1 }} />
                  </Box>
                  <Stack direction="row" spacing={1}>
                    <Box sx={{ width: 88, height: 28, borderRadius: '4px', bgcolor: '#C7F36B' }} />
                    <Box sx={{ width: 76, height: 28, borderRadius: '4px', border: '1px solid #52525B', ml: demoDevice === 'desktop' ? '-18px !important' : 0 }} />
                  </Stack>
                </Box>

                {/* Highlighted bounding box */}
                <Box
                  sx={{
                    position: 'absolute',
                    ...activeExample.box,
                    border: '2px solid #EF4444',
                    bgcolor: 'rgba(239, 68, 68, 0.14)',
                    borderRadius: '4px',
                  }}
                >
                  <Box
                    sx={{
                      position: 'absolute',
                      top: -11,
                      left: -2,
                      px: 0.75,
                      height: 18,
                      borderRadius: '3px',
                      bgcolor: '#EF4444',
                      color: '#fff',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    #{activeExample.num}
                  </Box>
                </Box>
              </Box>
            </Grid>

            {/* Right Evidence & Prompt */}
            <Grid item xs={12} md={4} sx={{ p: 2.5 }}>
              <Typography variant="overline" color="text.secondary">
                Evidence &amp; Fix Prompt
              </Typography>
              <Typography sx={{ fontWeight: 600, fontSize: '0.95rem', mt: 0.5, mb: 1 }}>
                {activeExample.title}
              </Typography>
              <Typography className="mono" sx={{ fontSize: '0.76rem', color: 'primary.main', mb: 1 }}>
                {activeExample.selector}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {activeExample.observed}
              </Typography>
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: '6px',
                  bgcolor: 'background.default',
                  border: '1px solid',
                  borderColor: 'divider',
                  mb: 1.5,
                }}
              >
                <Typography className="mono" sx={{ fontSize: '0.75rem', color: 'text.primary', whiteSpace: 'pre-wrap' }}>
                  {activeExample.fixPrompt}
                </Typography>
              </Box>
              <Button size="small" variant="contained" onClick={handleCopyDemoPrompt} startIcon={copiedEx ? <Check size={14} /> : <Code2 size={14} />}>
                {copiedEx ? 'Copied AI Fix Prompt' : 'Copy AI Fix Prompt'}
              </Button>
            </Grid>
          </Grid>
        </Box>
      </Container>

      {/* How It Works */}
      <Box id="how-it-works" sx={{ borderTop: '1px solid', borderColor: 'divider', py: 8 }}>
        <Container maxWidth="lg">
          <Typography variant="h2" sx={{ fontSize: { xs: '1.75rem', md: '2.2rem' }, mb: 1 }}>
            Built for speed without test scripts
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 4, maxWidth: 600 }}>
            No Playwright boilerplate, no brittle selectors to maintain. Paste your deployed or local preview URL and review visual evidence.
          </Typography>

          <Grid container spacing={2.5}>
            {[
              {
                step: '01',
                title: 'Paste your URL & choose depth',
                body: 'Run a 30-second Quick Scan on your homepage, a multi-page Deep Scan across desktop and mobile, or describe a User Journey in plain English.',
              },
              {
                step: '02',
                title: 'Real browser inspection',
                body: 'An isolated Chromium worker visits your pages, tests dropdowns, tabs, and modals, checks axe-core accessibility, and captures pixel-accurate screenshots.',
              },
              {
                step: '03',
                title: 'Copy prompts & rescan to verify',
                body: 'Paste individual or consolidated prompts directly into Cline, Cursor, Claude Code, Lovable, or Bolt—then rescan to compare before-and-after diffs.',
              },
            ].map((item) => (
              <Grid item xs={12} md={4} key={item.step}>
                <Box sx={{ p: 3, height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: '8px', bgcolor: 'background.paper' }}>
                  <Typography className="mono" sx={{ color: 'primary.main', fontWeight: 700, fontSize: '0.82rem', mb: 1 }}>
                    STEP {item.step}
                  </Typography>
                  <Typography variant="h6" sx={{ mb: 1 }}>
                    {item.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                    {item.body}
                  </Typography>
                </Box>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* Capabilities */}
      <Box id="capabilities" sx={{ borderTop: '1px solid', borderColor: 'divider', py: 8 }}>
        <Container maxWidth="lg">
          <Typography variant="h2" sx={{ fontSize: { xs: '1.75rem', md: '2.2rem' }, mb: 4 }}>
            Deterministic detection meets AI clarity
          </Typography>
          <Grid container spacing={2.5}>
            {[
              { icon: <Layers size={18} />, title: 'Layout & Overflow', desc: 'Detects horizontal scrollbars, clipped text, overlapping interactive controls, sticky header occlusions, and offscreen modals.' },
              { icon: <Smartphone size={18} />, title: 'Multi-Device Matrix', desc: 'Tests 1440px Desktop, 1280px Laptop, 768px Tablet, 390px Mobile, and 360px Small Mobile—plus custom viewports.' },
              { icon: <Eye size={18} />, title: 'Visual & Asset Health', desc: 'Flags broken images, low WCAG text contrast, invisible text, blank pages, and failed network assets.' },
              { icon: <ShieldCheck size={18} />, title: 'Accessibility (axe-core)', desc: 'Audits missing form labels, alt attributes, heading hierarchy, ARIA misuse, and mobile touch target sizes.' },
              { icon: <Gauge size={18} />, title: 'Synthetic Lab Metrics', desc: 'Measures TTFB, load timing, Cumulative Layout Shift (CLS), oversized images, and slow requests.' },
              { icon: <Code2 size={18} />, title: 'Bring Your Own AI Key', desc: 'Works 100% deterministically without AI—or connect OpenAI, DeepSeek, Gemini, OpenRouter, or local Ollama.' },
            ].map((cap) => (
              <Grid item xs={12} sm={6} md={4} key={cap.title}>
                <Box sx={{ p: 2.5, height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: '8px', bgcolor: 'background.paper' }}>
                  <Box sx={{ color: 'primary.main', mb: 1.25 }}>{cap.icon}</Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.75 }}>
                    {cap.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55 }}>
                    {cap.desc}
                  </Typography>
                </Box>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* Before & After + Benefits for Vibe Coders */}
      <Box sx={{ borderTop: '1px solid', borderColor: 'divider', py: 8 }}>
        <Container maxWidth="lg">
          <Grid container spacing={3} alignItems="stretch">
            <Grid item xs={12} md={6}>
              <Box sx={{ p: 3, height: '100%', borderRadius: '8px', border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Chip size="small" label="EXAMPLE BEFORE & AFTER" variant="outlined" color="primary" sx={{ mb: 1.5 }} />
                <Typography variant="h5" sx={{ mb: 1 }}>
                  Verify every fix with a rescan
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                  After pasting a GhostQA prompt into Cline, Cursor, or Claude Code, click Rescan to compare quality score deltas, resolved bugs, and visual diffs side-by-side.
                </Typography>
                <Grid container spacing={1.5}>
                  <Grid item xs={6}>
                    <Box sx={{ p: 2, borderRadius: '6px', border: '1px solid rgba(239, 68, 68, 0.35)', bgcolor: 'background.default' }}>
                      <Typography variant="caption" color="error.main" sx={{ fontWeight: 700 }}>BEFORE FIX (EXAMPLE)</Typography>
                      <Typography variant="h4" className="mono tabular" sx={{ my: 0.5, color: 'error.main' }}>54/100</Typography>
                      <Typography variant="caption" color="text.secondary">84px mobile nav overflow · 2 overlapping CTAs · 1 failed API call</Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={6}>
                    <Box sx={{ p: 2, borderRadius: '6px', border: '1px solid rgba(34, 197, 94, 0.35)', bgcolor: 'background.default' }}>
                      <Typography variant="caption" color="success.main" sx={{ fontWeight: 700 }}>AFTER RESCAN (EXAMPLE)</Typography>
                      <Typography variant="h4" className="mono tabular" sx={{ my: 0.5, color: 'success.main' }}>96/100</Typography>
                      <Typography variant="caption" color="text.secondary">0px overflow · All routes 200 OK · 0 regressions introduced</Typography>
                    </Box>
                  </Grid>
                </Grid>
              </Box>
            </Grid>
            <Grid item xs={12} md={6}>
              <Box sx={{ p: 3, height: '100%', borderRadius: '8px', border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Typography variant="overline" color="text.secondary">
                  Built for Vibe Coders
                </Typography>
                <Typography variant="h5" sx={{ mt: 0.5, mb: 1.5 }}>
                  Works with your favorite AI coding assistant
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Because GhostQA never guesses source file paths, every prompt packages exact DOM selectors, viewport dimensions, expected vs. observed behavior, and rendered markup.
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {['Cline', 'Cursor', 'Claude Code', 'Codex', 'Lovable', 'Bolt', 'Windsurf'].map((tool) => (
                    <Chip key={tool} label={tool} variant="outlined" className="mono" size="small" />
                  ))}
                </Stack>
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Pricing */}
      <Box id="pricing" sx={{ borderTop: '1px solid', borderColor: 'divider', py: 8 }}>
        <Container maxWidth="lg">
          <Typography variant="h2" sx={{ fontSize: { xs: '1.75rem', md: '2.2rem' }, mb: 1 }}>
            Simple, predictable pricing
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 4 }}>
            Self-host locally for free or run managed autonomous scans for your team.
          </Typography>
          <Grid container spacing={2.5}>
            {[
              {
                name: 'Starter',
                price: '$0',
                desc: 'For solo vibe coders & local testing.',
                features: ['Unlimited Quick & Deep local scans', '5 responsive viewports', 'Visual Issue Inspector + Fix Prompts', 'Bring your own AI provider key'],
                cta: 'Start Free',
              },
              {
                name: 'Pro',
                price: '$29/mo',
                desc: 'For indie founders shipping weekly.',
                features: ['Scheduled & regression rescans', 'Before/after visual diff slider', 'Authenticated staging app profiles', 'PDF, HTML & JSON report exports'],
                cta: 'Start Pro Trial',
                highlighted: true,
              },
              {
                name: 'Agency',
                price: '$79/mo',
                desc: 'For studios auditing client launches.',
                features: ['Multi-project workspaces', 'Custom viewport matrices', 'Priority worker queue', 'Client-ready white-label HTML/PDF'],
                cta: 'Create Agency Account',
              },
            ].map((tier) => (
              <Grid item xs={12} md={4} key={tier.name}>
                <Box
                  sx={{
                    p: 3,
                    height: '100%',
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: tier.highlighted ? 'primary.main' : 'divider',
                    bgcolor: 'background.paper',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <Typography variant="overline" color="text.secondary">
                    {tier.name}
                  </Typography>
                  <Typography variant="h3" sx={{ my: 1 }}>
                    {tier.price}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                    {tier.desc}
                  </Typography>
                  <Stack spacing={1} sx={{ flex: 1, mb: 3 }}>
                    {tier.features.map((f) => (
                      <Stack direction="row" spacing={1} alignItems="center" key={f}>
                        <Check size={15} color="#22C55E" />
                        <Typography variant="body2">{f}</Typography>
                      </Stack>
                    ))}
                  </Stack>
                  <Button
                    variant={tier.highlighted ? 'contained' : 'outlined'}
                    fullWidth
                    component={RouterLink}
                    to="/register"
                  >
                    {tier.cta}
                  </Button>
                </Box>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* FAQ */}
      <Box id="faq" sx={{ borderTop: '1px solid', borderColor: 'divider', py: 8 }}>
        <Container maxWidth="md">
          <Typography variant="h2" sx={{ fontSize: { xs: '1.75rem', md: '2rem' }, mb: 3 }}>
            Frequently asked questions
          </Typography>
          {[
            {
              q: 'Does GhostQA need access to my GitHub repository or source code?',
              a: 'No. GhostQA inspects your live rendered website in a real Chromium browser. Generated fix prompts include exact DOM selectors, viewport dimensions, and rendered HTML snippets so your AI coding assistant can locate the right files.',
            },
            {
              q: 'Do I have to configure an AI API key to run scans?',
              a: 'No. Every layout, responsive, broken-asset, console, functional, accessibility (axe-core), and performance detector runs deterministically without any AI provider.',
            },
            {
              q: 'Will GhostQA submit payments or delete data on my site?',
              a: 'No. Ordinary scans strictly enforce non-destructive interaction rules—avoiding checkout, payment, delete, and irreversible form submissions.',
            },
            {
              q: 'Can I test dashboards behind a login screen?',
              a: 'Yes. Projects support encrypted test credentials in an isolated ephemeral browser session. Login credentials are never exposed to external AI providers or frontend responses.',
            },
          ].map((item) => (
            <Accordion key={item.q} disableGutters elevation={0} sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', mb: 1, '&:before': { display: 'none' } }}>
              <AccordionSummary expandIcon={<ChevronDown size={16} />}>
                <Typography sx={{ fontWeight: 600, fontSize: '0.95rem' }}>{item.q}</Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                  {item.a}
                </Typography>
              </AccordionDetails>
            </Accordion>
          ))}
        </Container>
      </Box>

      {/* Footer */}
      <Box component="footer" sx={{ borderTop: '1px solid', borderColor: 'divider', py: 4 }}>
        <Container maxWidth="lg" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
          <GhostLogo />
          <Typography variant="caption" color="text.secondary">
            GhostQA — Autonomous Website Quality Assurance. Built for vibe coders &amp; product teams.
          </Typography>
        </Container>
      </Box>
    </Box>
  );
}
