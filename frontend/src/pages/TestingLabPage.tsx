import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Grid,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { Bug, CheckCircle2, Globe, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import type { ScanSummary } from '../types/api';

export function TestingLabPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [authorized,setAuthorized] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [customMode, setCustomMode] = useState<'quick' | 'deep' | 'journey'>('deep');
  const [journeyPrompt, setJourneyPrompt] = useState('');
  const [maxPages, setMaxPages] = useState(8);

  const runScanMutation = useMutation({
    mutationFn: (payload: {
      target_url: string;
      mode: 'quick' | 'deep' | 'journey';
      journey_prompt?: string;
      max_pages?: number;
    }) =>
      apiRequest<{ scan: ScanSummary }>('/api/v1/scans', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          authorized_confirmed: authorized,
          enable_ai_analysis: true,
        }),
      }),
    onSuccess: (res) => navigate(`/app/scans/${res.scan.id}`),
    onError: (err) => setError(err instanceof Error ? err.message : 'Unable to start scan'),
  });

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!customUrl.trim()) {
      setError('Enter any external or local URL to test.');
      return;
    }
    if (customMode === 'journey' && journeyPrompt.trim().length < 5) {
      setError('Describe the user journey to test.');
      return;
    }
    if (!authorized) { setError("Confirm authorization before scanning."); return; }
    runScanMutation.mutate({
      target_url: customUrl.trim(),
      mode: customMode,
      journey_prompt: customMode === 'journey' ? journeyPrompt.trim() : '',
      max_pages: maxPages,
    });
  };

  return (
    <Box sx={{ maxWidth: 1080, mx: 'auto' }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ mb: 0.5 }}>
          Testing Laboratory
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Run a live Deep Scan on any external website URL or benchmark GhostQA against our local buggy and healthy reference fixtures.
        </Typography>
      </Box>

      <FormControlLabel control={<Checkbox checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/>} label="I own or have permission to test these websites" sx={{mb:2}}/>
      {error && <Alert severity="error" sx={{ mb: 2.5 }}>{error}</Alert>}

      {/* External or Custom URL Deep Scan Launcher */}
      <Box
        component="form"
        onSubmit={handleCustomSubmit}
        sx={{
          p: 3,
          mb: 3,
          borderRadius: '8px',
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'primary.main',
        }}
      >
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1.5} sx={{ mb: 2 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Globe size={18} />
            <Typography variant="h6">Test Any External or Local Website</Typography>
          </Stack>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={customMode}
            onChange={(_, val) => val && setCustomMode(val)}
          >
            <ToggleButton value="quick">Quick Scan</ToggleButton>
            <ToggleButton value="deep">Deep Scan</ToggleButton>
            <ToggleButton value="journey">User Journey</ToggleButton>
          </ToggleButtonGroup>
        </Stack>

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <TextField
            fullWidth
            label="Website URL"
            placeholder="https://example.com or https://your-app.vercel.app"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            InputProps={{
              sx: { fontFamily: `'JetBrains Mono', monospace`, fontSize: '0.9rem' },
            }}
          />
          {customMode === 'deep' && (
            <TextField
              type="number"
              label="Max pages"
              value={maxPages}
              inputProps={{ min: 1, max: 25 }}
              onChange={(e) => setMaxPages(Number(e.target.value) || 8)}
              sx={{ width: { md: 130 } }}
            />
          )}
          <Button
            type="submit"
            variant="contained"
            startIcon={<Play size={15} />}
            disabled={runScanMutation.isPending || !authorized}
            sx={{ minWidth: 170 }}
          >
            {runScanMutation.isPending ? 'Starting...' : `Run ${customMode === 'deep' ? 'Deep Scan' : customMode === 'journey' ? 'Journey' : 'Quick Scan'}`}
          </Button>
        </Stack>

        {customMode === 'journey' && (
          <TextField
            fullWidth
            multiline
            minRows={2}
            label="Plain-English User Journey"
            placeholder="Open pricing, switch between monthly and yearly, open FAQ and verify mobile layout."
            value={journeyPrompt}
            onChange={(e) => setJourneyPrompt(e.target.value)}
            sx={{ mt: 1.5 }}
          />
        )}
      </Box>

      <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
        Built-in Reference Fixtures (Port 5055)
      </Typography>

      <Grid container spacing={2.5}>
        <Grid item xs={12} md={6}>
          <Box sx={{ p: 3, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', height: '100%' }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
              <Bug size={18} color="#EF4444" />
              <Typography variant="h6">Buggy Reference App</Typography>
            </Stack>
            <Typography className="mono" variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
              http://127.0.0.1:5055/buggy/
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
              Contains 14 intentional defects: mobile nav overflow, overlapping buttons, broken image, low contrast, uncaught JS error, HTTP 500 API error, clipped text, dead dropdown, missing label, broken link, CLS layout shift, offscreen modal, and sticky occlusion.
            </Typography>
            <Stack direction="row" spacing={1.25} flexWrap="wrap">
              <Button
                variant="contained"
                startIcon={<Play size={15} />}
                onClick={() => runScanMutation.mutate({ target_url: 'http://127.0.0.1:5055/buggy/', mode: 'deep' })}
                disabled={runScanMutation.isPending || !authorized}
              >
                Run Deep Scan
              </Button>
              <Button
                variant="outlined"
                onClick={() =>
                  runScanMutation.mutate({
                    target_url: 'http://127.0.0.1:5055/buggy/pricing',
                    mode: 'journey',
                    journey_prompt: 'Click Yearly then open /buggy/faq and check mobile',
                  })
                }
                disabled={runScanMutation.isPending || !authorized}
              >
                Run Journey Test
              </Button>
            </Stack>
          </Box>
        </Grid>

        <Grid item xs={12} md={6}>
          <Box sx={{ p: 3, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', height: '100%' }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
              <CheckCircle2 size={18} color="#22C55E" />
              <Typography variant="h6">Healthy Reference App</Typography>
            </Stack>
            <Typography className="mono" variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
              http://127.0.0.1:5055/healthy/
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
              Includes legitimate decorative overlays (pointer-events: none), visually hidden skip links, intentional ellipsis truncation, and accessible modals to verify GhostQA avoids false positives.
            </Typography>
            <Button
              variant="outlined"
              startIcon={<Play size={15} />}
              onClick={() => runScanMutation.mutate({ target_url: 'http://127.0.0.1:5055/healthy/', mode: 'deep' })}
              disabled={runScanMutation.isPending || !authorized}
            >
              Run False-Positive Check
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
