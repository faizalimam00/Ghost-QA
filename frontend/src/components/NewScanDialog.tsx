import { useAppStore } from '../stores/appStore';
import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Play, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import type { ScanSummary, ViewportConfig } from '../types/api';

const PRESET_DEVICES: ViewportConfig[] = [
  { name: 'desktop', width: 1440, height: 900, is_mobile: false },
  { name: 'laptop', width: 1280, height: 800, is_mobile: false },
  { name: 'tablet', width: 768, height: 1024, is_mobile: true },
  { name: 'mobile', width: 390, height: 844, is_mobile: true },
  { name: 'small_mobile', width: 360, height: 800, is_mobile: true },
];

interface NewScanDialogProps {
  open: boolean;
  onClose: () => void;
  initialUrl?: string;
  initialMode?: 'quick' | 'deep' | 'journey';
}

export function NewScanDialog({
  open,
  onClose,
  initialUrl = '',
  initialMode = 'deep',
}: NewScanDialogProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [targetUrl, setTargetUrl] = useState(initialUrl);
  const htmlAudit = useAppStore(s => s.htmlAudit);
  const [mode, setMode] = useState<'quick' | 'deep' | 'journey'>(initialMode);
  const [journeyPrompt, setJourneyPrompt] = useState('');
  const [selectedDevices, setSelectedDevices] = useState<string[]>(PRESET_DEVICES.map((d) => d.name));
  const [maxPages, setMaxPages] = useState(htmlAudit?20:5);
  const [crawlDepth, setCrawlDepth] = useState(2);
  const [excludedPaths, setExcludedPaths] = useState('');
  const [enableAi, setEnableAi] = useState(true);
  const [authenticatedMode, setAuthenticatedMode] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => {
      const devices = PRESET_DEVICES.filter((d) => selectedDevices.includes(d.name));
      return apiRequest<{ scan: ScanSummary }>('/api/v1/scans', {
        method: 'POST',
        body: JSON.stringify({
          target_url: targetUrl.trim(),
          mode,
          journey_prompt: mode === 'journey' ? journeyPrompt.trim() : '',
          max_pages: maxPages,
          crawl_depth: crawlDepth,
          excluded_paths: excludedPaths
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          devices: devices.length > 0 ? devices : PRESET_DEVICES,
          enable_ai_analysis: enableAi,
          authenticated_mode: authenticatedMode,
          authorized_confirmed: authorized,
        }),
      });
    },
    onSuccess: (res) => {
      onClose();
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['scans-list'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setTimeout(() => navigate(`/app/scans/${res.scan.id}`), 10);
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Unable to launch scan'),
  });

  const toggleDevice = (name: string) => {
    setSelectedDevices((prev) =>
      prev.includes(name) ? (prev.length > 1 ? prev.filter((d) => d !== name) : prev) : [...prev, name]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!targetUrl.trim()) {
      setError('Enter a public HTTPS website URL (e.g. https://example.com).');
      return;
    }
    if (mode === 'journey' && journeyPrompt.trim().length < 5) {
      setError('Describe the user journey you want GhostQA to test.');
      return;
    }
    if(!authorized){setError('Confirm that you have permission to test this website.');return;}
    mutation.mutate();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Launch New Website Scan</DialogTitle>
      <DialogContent>
        <Box component="form" onSubmit={handleSubmit} sx={{ mt: 1 }}>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}

            <TextField
              autoFocus
              fullWidth
              label="Target Website URL"
              placeholder={htmlAudit ? "https://your-site.com" : "https://your-site.com or http://127.0.0.1:5055/buggy/"}
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              InputProps={{
                sx: { fontFamily: `'JetBrains Mono', monospace`, fontSize: '0.9rem' },
              }}
            />

            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                Scan Mode
              </Typography>
              <ToggleButtonGroup
                fullWidth
                size="small"
                exclusive
                value={mode}
                onChange={(_, val) => val && setMode(val)}
              >
                <ToggleButton value="quick">Quick Scan</ToggleButton>
                <ToggleButton value="deep">Deep Scan</ToggleButton>
                {!htmlAudit && <ToggleButton value="journey">User Journey</ToggleButton>}
              </ToggleButtonGroup>
            </Box>

            {mode === 'journey' && (
              <TextField
                fullWidth
                multiline
                minRows={2}
                label="Plain-English User Journey"
                placeholder="Open pricing, switch to yearly billing, open FAQ, verify mobile layout"
                value={journeyPrompt}
                onChange={(e) => setJourneyPrompt(e.target.value)}
              />
            )}

            {htmlAudit && <Typography variant="body2" color="text.secondary">{mode==="deep"?"Recursively checks up to 20 eligible URLs and automatically captures desktop and mobile previews of the target URL. Private previews expire after four days.":"Checks one page of source HTML. Screenshots are optional."}</Typography>}
            {mode === 'deep' && (
              <Grid container spacing={1.5}>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Max pages"
                    value={maxPages}
                    inputProps={{ min: 1, max: htmlAudit ? 20 : 25 }}
                    onChange={(e) => setMaxPages(Number(e.target.value) || 5)}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    type={htmlAudit?"text":"number"}
                    label="Crawl depth" disabled={htmlAudit}
                    value={htmlAudit?'Auto':crawlDepth}
                    inputProps={{ min: 0, max: 4 }}
                    onChange={(e) => setCrawlDepth(Number(e.target.value) || 2)}
                  />
                </Grid>
              </Grid>
            )}

            {!htmlAudit && (            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                {htmlAudit ? "Browser devices (not used for HTML audits)" : "Target Devices"}
              </Typography>
              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                {PRESET_DEVICES.map((d) => {
                  const active = selectedDevices.includes(d.name);
                  return (
                    <Chip
                      key={d.name}
                      size="small"
                      label={`${d.name} (${d.width}px)`}
                      color={active ? 'primary' : 'default'}
                      variant={active ? 'filled' : 'outlined'}
                      onClick={htmlAudit ? undefined : () => toggleDevice(d.name)}
                    />
                  );
                })}
              </Stack>
            </Box>

)}
            <TextField
              fullWidth
              label="Excluded path prefixes (optional)"
              placeholder="/admin, /logout"
              value={excludedPaths}
              onChange={(e) => setExcludedPaths(e.target.value)}
            />

            <Stack spacing={0.25}>
{!htmlAudit && <>              <FormControlLabel
                control={<Checkbox size="small" disabled={htmlAudit} checked={!htmlAudit && enableAi} onChange={(e) => setEnableAi(e.target.checked)} />}
                label={
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    <Sparkles size={14} />
                    <Typography variant="caption">Enable AI root-cause analysis &amp; autonomous exploration (uses configured provider)</Typography>
                  </Stack>
                }
              />
              <FormControlLabel
                control={<Checkbox size="small" disabled={htmlAudit} checked={authenticatedMode} onChange={(e) => setAuthenticatedMode(e.target.checked)} />}
                label={<Typography variant="caption">Sign in first using saved project login profile</Typography>}
              />
</>}              <FormControlLabel
                control={<Checkbox size="small" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />}
                label={<Typography variant="caption">I am authorized to test this target website</Typography>}
              />
            </Stack>

            <Stack direction="row" justifyContent="flex-end" spacing={1}>
              <Button onClick={onClose}>Cancel</Button>
              <Button
                type="submit"
                variant="contained"
                startIcon={<Play size={15} />}
                disabled={mutation.isPending}
              >
                {mutation.isPending ? 'Launching...' : 'Start Scan'}
              </Button>
            </Stack>
          </Stack>
        </Box>
      </DialogContent>
    </Dialog>
  );
}
