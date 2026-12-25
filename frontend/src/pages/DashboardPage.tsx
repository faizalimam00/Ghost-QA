import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Collapse,
  FormControlLabel,
  Grid,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ChevronDown, ChevronUp, Play, RefreshCw, ShieldAlert } from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ScoreDisplay, StatusBadge } from '../components/SeverityBadge';
import { apiRequest } from '../services/api';
import { useAppStore } from '../stores/appStore';
import type { Project, ScanSummary } from '../types/api';

interface DashboardSummaryResponse {
  metrics: {
    total_websites: number;
    completed_scans: number;
    open_issues: number;
    critical_issues: number;
  };
  quality_trends: Array<{
    scan_id: string;
    label: string;
    score: number;
    issues: number;
    created_at: string;
  }>;
  recent_scans: ScanSummary[];
}

export function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pendingUrl, setPendingUrl, htmlAudit } = useAppStore();

  const [targetUrl, setTargetUrl] = useState(pendingUrl || '');
  const [mode, setMode] = useState<'quick' | 'deep' | 'journey'>('quick');
  const [journeyPrompt, setJourneyPrompt] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [authenticatedMode, setAuthenticatedMode] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxPages, setMaxPages] = useState(8);
  const [excludedPaths, setExcludedPaths] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (pendingUrl) {
      setTargetUrl(pendingUrl);
      setPendingUrl('');
    }
  }, [pendingUrl, setPendingUrl]);

  const { data: summary, isError: summaryError, isLoading: summaryLoading, refetch: refetchSummary } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiRequest<DashboardSummaryResponse>('/api/v1/dashboard/summary'),
  });

  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiRequest<{ projects: Project[] }>('/api/v1/projects'),
  });

  const createScanMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest<{ scan: ScanSummary }>('/api/v1/scans', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate(`/app/scans/${res.scan.id}`);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to start scan');
    },
  });

  const handleStartScan = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!targetUrl.trim()) {
      setFormError('Enter a website URL to test.');
      return;
    }
    if (mode === 'journey' && journeyPrompt.trim().length < 5) {
      setFormError('Describe the user journey you want GhostQA to test.');
      return;
    }
    createScanMutation.mutate({
      target_url: targetUrl.trim(),
      mode,
      journey_prompt: mode === 'journey' ? journeyPrompt.trim() : '',
      authorized_confirmed: authorized,
      authenticated_mode: authenticatedMode,
      max_pages: maxPages,
      excluded_paths: excludedPaths
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };

  const metrics = summary?.metrics;
  const recentScans = summary?.recent_scans || [];
  const trends = summary?.quality_trends || [];
  const projects = projectsData?.projects || [];
  const isNewUser = (metrics?.completed_scans || 0) === 0 && recentScans.length === 0;

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      <Box sx={{ mb: 3.5 }}>
        <Typography variant="h4" sx={{ mb: 0.5 }}>
          Website QA Workspace
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {htmlAudit ? "Enter a public HTTPS URL to audit source HTML and search readiness." : "Paste any URL to launch an autonomous browser audit across desktop and mobile."}
        </Typography>
      </Box>

      {/* Primary Scan Launcher */}
      <Box
        component="form"
        onSubmit={handleStartScan}
        sx={{
          p: { xs: 2.5, md: 3 },
          mb: 3.5,
          borderRadius: '10px',
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1.5} sx={{ mb: 2 }}>
          <Typography variant="h6">New Website Scan</Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={mode}
            onChange={(_, val) => val && setMode(val)}
            aria-label="Scan mode"
          >
            <ToggleButton value="quick">Quick Scan</ToggleButton>
            <ToggleButton value="deep">Deep Scan</ToggleButton>
            <ToggleButton value="journey" disabled={htmlAudit}>User Journey</ToggleButton>
          </ToggleButtonGroup>
        </Stack>

        {summaryLoading && <Typography color="text.secondary">Loading workspace…</Typography>}
      {summaryError && <Alert severity="error" action={<Button onClick={()=>refetchSummary()}>Retry</Button>}>Could not load workspace metrics.</Alert>}
      {formError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {formError}
          </Alert>
        )}

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <TextField
            fullWidth
            label="Website URL"
            placeholder={htmlAudit ? "https://your-app.com" : "https://your-app.com or http://127.0.0.1:5055/buggy/"}
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            InputProps={{
              sx: { fontFamily: `'JetBrains Mono', monospace`, fontSize: '0.9rem' },
            }}
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={createScanMutation.isPending}
            startIcon={<Play size={16} />}
            sx={{ minWidth: 180 }}
          >
            {createScanMutation.isPending ? 'Starting...' : 'Run Scan'}
          </Button>
        </Stack>

        {mode === 'journey' && (
          <TextField
            fullWidth
            multiline
            minRows={2}
            label="Describe what to test in plain English"
            placeholder="Example: Open the pricing page, switch between monthly and yearly pricing, open the FAQ section and check mobile layout."
            value={journeyPrompt}
            onChange={(e) => setJourneyPrompt(e.target.value)}
            sx={{ mt: 2 }}
          />
        )}

        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ mt: 1.5 }} gap={1}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <FormControlLabel
              control={<Checkbox size="small" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />}
              label={<Typography variant="caption">I am authorized to test this website</Typography>}
            />
            <FormControlLabel
              control={<Checkbox size="small" disabled={htmlAudit} checked={authenticatedMode} onChange={(e) => setAuthenticatedMode(e.target.checked)} />}
              label={<Typography variant="caption">Use saved project login profile</Typography>}
            />
          </Stack>

          <Button
            type="button"
            size="small"
            variant="text"
            onClick={() => setShowAdvanced((v) => !v)}
            endIcon={showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          >
            Scan limits
          </Button>
        </Stack>

        <Collapse in={showAdvanced}>
          <Grid container spacing={2} sx={{ mt: 0.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                type="number"
                label="Max pages (Deep Scan)"
                value={maxPages}
                inputProps={{ min: 1, max: htmlAudit ? 5 : 25 }}
                onChange={(e) => setMaxPages(Number(e.target.value) || 8)}
              />
            </Grid>
            <Grid item xs={12} sm={8}>
              <TextField
                fullWidth
                label="Excluded path prefixes (comma-separated)"
                placeholder="/admin, /logout, /billing"
                value={excludedPaths}
                onChange={(e) => setExcludedPaths(e.target.value)}
              />
            </Grid>
          </Grid>
        </Collapse>
      </Box>

      {isNewUser ? (
        <Box sx={{ p: 3.5, borderRadius: '10px', border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="h6" sx={{ mb: 1 }}>
            Ready for your first automated audit
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, maxWidth: 680 }}>
            {htmlAudit ? "Enter your public website URL above to check SEO metadata, HTTP status and discovery files." : "Paste your live website URL above—or open the built-in Testing Laboratory to run a real Playwright scan against intentionally buggy and healthy reference sites."}
          </Typography>
          <Stack direction="row" spacing={1.5}>
            <Button disabled={htmlAudit} variant="outlined" component={RouterLink} to="/app/lab" endIcon={<ArrowRight size={15} />}>
              Open Testing Laboratory
            </Button>
            <Button disabled={htmlAudit} variant="outlined" component={RouterLink} to="/app/settings/ai">
              Configure AI Provider (Optional)
            </Button>
          </Stack>
        </Box>
      ) : (
        <>
          {/* Real Metrics Strip */}
          <Grid container spacing={2} sx={{ mb: 3.5 }}>
            {[
              { label: 'Total Websites', value: metrics?.total_websites ?? 0 },
              { label: 'Completed Scans', value: metrics?.completed_scans ?? 0 },
              { label: 'Open Issues', value: metrics?.open_issues ?? 0 },
              { label: 'Critical Issues', value: metrics?.critical_issues ?? 0, critical: (metrics?.critical_issues ?? 0) > 0 },
            ].map((m) => (
              <Grid item xs={6} md={3} key={m.label}>
                <Box sx={{ p: 2.25, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {m.label}
                  </Typography>
                  <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 0.75 }}>
                    <Typography variant="h4" className="tabular mono" sx={{ color: m.critical ? 'error.main' : 'text.primary' }}>
                      {m.value}
                    </Typography>
                    {m.critical && <ShieldAlert size={16} color="#EF4444" />}
                  </Stack>
                </Box>
              </Grid>
            ))}
          </Grid>

          <Grid container spacing={2.5}>
            {/* Quality Trends */}
            <Grid item xs={12} lg={7}>
              <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', height: '100%' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                  Website Quality Score Trend
                </Typography>
                {trends.length >= 1 ? (
                  <Box sx={{ width: '100%', height: 220 }}>
                    <ResponsiveContainer>
                      <AreaChart data={trends}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#DDE3EB" />
                        <XAxis dataKey="label" stroke="#526174" fontSize={11} />
                        <YAxis domain={[0, 100]} stroke="#526174" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#FFFFFF',
                            border: '1px solid #DDE3EB',
                            borderRadius: 6,
                            fontSize: 12,
                          }}
                        />
                        <Area type="monotone" dataKey="score" stroke="#2449A8" fill="#2449A8" fillOpacity={0.14} strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    Complete a scan to plot quality score history.
                  </Typography>
                )}
              </Box>
            </Grid>

            {/* Saved Projects */}
            <Grid item xs={12} lg={5}>
              <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', height: '100%' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Saved Projects
                  </Typography>
                  <Button size="small" component={RouterLink} to="/app/projects">
                    Manage
                  </Button>
                </Stack>
                <Stack spacing={1.25}>
                  {projects.slice(0, 4).map((p) => (
                    <Box
                      key={p.id}
                      component={RouterLink}
                      to={`/app/projects/${p.id}`}
                      sx={{
                        p: 1.5,
                        borderRadius: '6px',
                        border: '1px solid',
                        borderColor: 'divider',
                        textDecoration: 'none',
                        color: 'inherit',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        '&:hover': { borderColor: 'text.secondary' },
                      }}
                    >
                      <Box sx={{ minWidth: 0, pr: 1 }}>
                        <Typography noWrap sx={{ fontWeight: 600, fontSize: '0.88rem' }}>
                          {p.name}
                        </Typography>
                        <Typography noWrap className="mono" sx={{ fontSize: '0.74rem', color: 'text.secondary' }}>
                          {p.base_url}
                        </Typography>
                      </Box>
                      <ScoreDisplay score={p.latest_scan?.quality_score ?? null} />
                    </Box>
                  ))}
                </Stack>
              </Box>
            </Grid>

            {/* Recent Scans */}
            <Grid item xs={12}>
              <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Recent Scans
                  </Typography>
                  <Button size="small" component={RouterLink} to="/app/scans">
                    View all
                  </Button>
                </Stack>
                <Stack spacing={1}>
                  {recent_scans_list(recentScans, navigate)}
                </Stack>
              </Box>
            </Grid>
          </Grid>
        </>
      )}
    </Box>
  );
}

function recent_scans_list(scans: ScanSummary[], navigate: ReturnType<typeof useNavigate>) {
  return scans.map((s) => (
    <Box
      key={s.id}
      onClick={() => navigate(`/app/scans/${s.id}`)}
      sx={{
        p: 1.5,
        borderRadius: '6px',
        border: '1px solid',
        borderColor: 'divider',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 1.5,
        cursor: 'pointer',
        '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      <Box sx={{ minWidth: 220, flex: 1 }}>
        <Typography noWrap className="mono" sx={{ fontSize: '0.84rem', fontWeight: 600 }}>
          {s.target_url}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {s.mode.toUpperCase()} · {s.pages_tested} page(s) · {new Date(s.created_at).toLocaleString()}
        </Typography>
      </Box>
      <Stack direction="row" spacing={2} alignItems="center">
        <StatusBadge status={s.status} />
        <Typography className="tabular mono" variant="caption" color="text.secondary">
          {s.issues_count} issue(s)
        </Typography>
        <ScoreDisplay score={s.quality_score} />
        {s.baseline_scan_id && <RefreshCw size={14} color="#526174" />}
      </Stack>
    </Box>
  ));
}
