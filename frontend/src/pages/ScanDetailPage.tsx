import {ReportActions} from '../components/ReportActions';
import {CloudReport} from './CloudReport';
import { SeoReport } from '../components/SeoReport';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Columns2,
  Copy,
  Download,
  Maximize2,
  RefreshCw,
  Search,
  Sparkles,
  StopCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { AuthenticatedScreenshot } from '../components/AuthenticatedScreenshot';
import { ScreenshotCompareSlider } from '../components/ScreenshotCompareSlider';
import { ScoreDisplay, SeverityBadge, StatusBadge } from '../components/SeverityBadge';
import { WebsiteMap } from '../components/WebsiteMap';
import { apiRequest } from '../services/api';
import type { IssueItem, RegressionComparison, ScanDetail, ScanEventItem, ScanSummary } from '../types/api';

const MonacoEditor = lazy(() => import('@monaco-editor/react'));

const ASSISTANTS = [
  { id: 'generic', label: 'Universal AI Prompt' },
  { id: 'cline', label: 'Cline' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'claude_code', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'lovable', label: 'Lovable' },
  { id: 'bolt', label: 'Bolt' },
  { id: 'windsurf', label: 'Windsurf' },
];

function CapturePanel({scan}:{scan:ScanDetail}){
 const client=useQueryClient();
 const shot=scan.config.capture as {expires:number;bytes:number}|null;
 const action=useMutation({mutationFn:()=>apiRequest('/api/v1/scans/'+scan.id+'/capture',{method:shot?'DELETE':'POST'}),onSuccess:()=>client.invalidateQueries({queryKey:['scan-detail',scan.id]})});
 return <Box sx={{mb:4,p:3,border:'1px solid',borderColor:'divider',borderRadius:3}}>
 <Stack direction={{xs:'column',sm:'row'}} justifyContent="space-between" gap={2}><Box><Typography variant="h6">Browser screenshot</Typography>
 <Typography variant="body2" color="text.secondary">Desktop · 1280 × 800 · JPEG · {(Number(scan.config.storage)/1000000).toFixed(2)} / 10 MB used</Typography>
 <Typography variant="caption">{shot?'Expires '+new Date(shot.expires).toLocaleString():'Private to your account for four days. Third-party content may be missing.'}</Typography></Box>
 <Button disabled={action.isPending} onClick={()=>action.mutate()} variant="outlined">{action.isPending?'Working…':shot?'Delete screenshot':'Capture screenshot'}</Button></Stack>
 {action.isError&&<Alert severity="error">{action.error.message}</Alert>}
 {shot&&<Box sx={{mt:2}}><AuthenticatedScreenshot key={shot.expires} imageUrl={'/api/v1/scans/'+scan.id+'/capture'} alt={'Browser preview of '+scan.target_url}/></Box>}</Box>
}
export function ScanDetailPage() {
  const { scanId } = useParams<{ scanId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState(0);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [selectedPageId, setSelectedPageId] = useState<string>('all');
  const [selectedDevice, setSelectedDevice] = useState<string>('all');
  const [sideBySideDevices, setSideBySideDevices] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [zoom, setZoom] = useState(1);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const [assistantTarget, setAssistantTarget] = useState('cline');
  const [copiedIssueId, setCopiedIssueId] = useState<string | null>(null);
  const [aiError, setAiError] = useState('');

  const [consolidatedOpen, setConsolidatedOpen] = useState(false);
  const [selectedPromptIds, setSelectedPromptIds] = useState<string[]>([]);
  const [consolidatedPrompt, setConsolidatedPrompt] = useState('');
  const [copiedConsolidated, setCopiedConsolidated] = useState(false);

  const [liveEvents, setLiveEvents] = useState<ScanEventItem[]>([]);
  const [baselineCompareId, setBaselineCompareId] = useState<string>('');

  const { data: scanResp, isLoading, error } = useQuery({
    queryKey: ['scan-detail', scanId],
    queryFn: () => apiRequest<{ scan: ScanDetail }>(`/api/v1/scans/${scanId}`),
    enabled: Boolean(scanId),
    refetchInterval: (q) => {
      const st = q.state.data?.scan?.status;
      return q.state.data?.scan.config?.renderState === 'pending' || st === 'queued' || st === 'running' ? 2000 : false;
    },
  });

  const scan = scanResp?.scan;
  const isActive = scan?.status === 'queued' || scan?.status === 'running';

  // Stream live SSE events while active
  useEffect(() => {
    if (!scanId || !isActive || scan?.config?.audit_type==='http_html') return;
    const es = new EventSource(`/api/v1/scans/${scanId}/stream`, { withCredentials: true });
    const handleMsg = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed.seq) {
          setLiveEvents((prev) => (prev.some((p) => p.seq === parsed.seq) ? prev : [...prev, parsed]));
        }
        queryClient.invalidateQueries({ queryKey: ['scan-detail', scanId] });
      } catch {
        // ignore
      }
    };
    es.onmessage = handleMsg;
    es.addEventListener('done', () => {
      queryClient.invalidateQueries({ queryKey: ['scan-detail', scanId] });
      es.close();
    });
    return () => es.close();
  }, [scanId, isActive, queryClient]);

  useEffect(() => {
    if (scan?.baseline_scan_id && !baselineCompareId) {
      setBaselineCompareId(scan.baseline_scan_id);
    }
  }, [scan?.baseline_scan_id, baselineCompareId]);

  const { data: projectScansData } = useQuery({
    queryKey: ['project-scans', scan?.project_id],
    queryFn: () => apiRequest<{ scans: ScanSummary[] }>(`/api/v1/scans?project_id=${scan?.project_id}`),
    enabled: Boolean(scan?.project_id),
  });

  const { data: comparisonData } = useQuery({
    queryKey: ['scan-compare', scanId, baselineCompareId],
    queryFn: () => apiRequest<{ comparison: RegressionComparison }>(`/api/v1/scans/${scanId}/compare/${baselineCompareId}`),
    enabled: Boolean(scanId && baselineCompareId && scan?.config?.audit_type!=='http_html' && !isActive),
  });

  const cancelMutation = useMutation({
    mutationFn: () => apiRequest(`/api/v1/scans/${scanId}/cancel`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['scan-detail', scanId] }),
  });

  const rescanMutation = useMutation({
    mutationFn: () => apiRequest<{ scan: ScanSummary }>(`/api/v1/scans/${scanId}/rescan`, { method: 'POST' }),
    onSuccess: (res) => navigate(`/app/scans/${res.scan.id}`),
  });

  const updateIssueStatusMutation = useMutation({
    mutationFn: ({ issueId, status }: { issueId: string; status: string }) =>
      apiRequest(`/api/v1/issues/${issueId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['scan-detail', scanId] }),
  });

  const aiAnalyzeIssueMutation = useMutation({
    mutationFn: (issueId: string) =>
      apiRequest(`/api/v1/issues/${issueId}/ai-analyze`, {
        method: 'POST',
        body: JSON.stringify({ assistant_target: assistantTarget }),
      }),
    onSuccess: () => {
      setAiError('');
      queryClient.invalidateQueries({ queryKey: ['scan-detail', scanId] });
    },
    onError: (err) => setAiError(err instanceof Error ? err.message : 'AI analysis failed'),
  });

  const filteredIssues = useMemo(() => {
    if (!scan?.issues) return [];
    return scan.issues.filter((i) => {
      if (selectedPageId !== 'all' && i.page_id !== selectedPageId) return false;
      if (selectedDevice !== 'all' && i.device_name !== selectedDevice) return false;
      if (severityFilter !== 'all' && i.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && i.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          i.title.toLowerCase().includes(q) ||
          i.selector.toLowerCase().includes(q) ||
          i.page_url.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scan?.issues, selectedPageId, selectedDevice, severityFilter, categoryFilter, searchQuery]);

  const activeIssue: IssueItem | null = useMemo(() => {
    if (filteredIssues.length === 0) return null;
    return filteredIssues.find((i) => i.id === selectedIssueId) || filteredIssues[0];
  }, [filteredIssues, selectedIssueId]);

  const activeScreenshot = useMemo(() => {
    if (!scan?.screenshots?.length) return null;
    if (activeIssue?.screenshot_id && selectedPageId === 'all' && selectedDevice === 'all') {
      const match = scan.screenshots.find((s) => s.id === activeIssue.screenshot_id);
      if (match) return match;
    }
    const candidates = scan.screenshots.filter((s) => {
      if (selectedPageId !== 'all' && s.page_id !== selectedPageId) return false;
      if (selectedDevice !== 'all' && s.device_name !== selectedDevice) return false;
      return true;
    });
    if (candidates.length > 0) {
      if (activeIssue?.screenshot_id) {
        const exact = candidates.find((c) => c.id === activeIssue.screenshot_id);
        if (exact) return exact;
      }
      return candidates[0];
    }
    return scan.screenshots[0];
  }, [scan?.screenshots, activeIssue, selectedDevice, selectedPageId]);

  const screenshotIssues = useMemo(() => {
    if (!scan?.issues || !activeScreenshot) return [];
    return scan.issues.filter(
      (i) => i.screenshot_id === activeScreenshot.id || (i.page_id === activeScreenshot.page_id && i.device_name === activeScreenshot.device_name)
    );
  }, [scan?.issues, activeScreenshot]);

  const handleCopyIssuePrompt = async (issue: IssueItem) => {
    try {
      const res = await apiRequest<{ prompt: string }>(`/api/v1/issues/${issue.id}/prompt?target=${assistantTarget}`);
      await navigator.clipboard.writeText(res.prompt);
      setCopiedIssueId(issue.id);
      setTimeout(() => setCopiedIssueId(null), 1800);
    } catch {
      await navigator.clipboard.writeText(issue.ai_fix_prompt);
      setCopiedIssueId(issue.id);
      setTimeout(() => setCopiedIssueId(null), 1800);
    }
  };

  const openConsolidatedModal = async () => {
    if (!scan) return;
    const openIds = scan.issues.filter((i) => i.status === 'open').map((i) => i.id);
    setSelectedPromptIds(openIds);
    setConsolidatedOpen(true);
    const res = await apiRequest<{ prompt: string }>(`/api/v1/scans/${scan.id}/consolidated-prompt`, {
      method: 'POST',
      body: JSON.stringify({ issue_ids: openIds, assistant_target: assistantTarget }),
    });
    setConsolidatedPrompt(res.prompt);
  };

  const regenerateConsolidated = async (ids: string[], target: string) => {
    if (!scan) return;
    const res = await apiRequest<{ prompt: string }>(`/api/v1/scans/${scan.id}/consolidated-prompt`, {
      method: 'POST',
      body: JSON.stringify({ issue_ids: ids, assistant_target: target }),
    });
    setConsolidatedPrompt(res.prompt);
  };

  if (isLoading) {
    return (
      <Box sx={{ maxWidth: 1200, mx: 'auto', py: 4 }}>
        <LinearProgress />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Loading scan workspace...
        </Typography>
      </Box>
    );
  }

  if (error || !scan) {
    return <Alert severity="error">Failed to load scan details.</Alert>;
  }

  const eventsToRender = liveEvents.length > (scan.events?.length || 0) ? liveEvents : scan.events || [];
  const latestShot = scan.screenshots?.[scan.screenshots.length - 1];

  if(scan.config?.audit_type==='http_html')return <CloudReport key={scan.id} scan={scan} others={(projectScansData?.scans||[]).filter(s=>s.id!==scan.id&&s.status==='completed')}/>;
  // LIVE SCANNING INTERFACE
  if (isActive) {
    return (
      <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={2} sx={{ mb: 3 }}>
          <Box>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 0.5 }}>
              <StatusBadge status={scan.status} />
              <Typography variant="caption" color="text.secondary" className="mono">
                {scan.mode.toUpperCase()} SCAN
              </Typography>
            </Stack>
            <Typography variant="h4" className="mono" sx={{ fontSize: { xs: '1.1rem', md: '1.35rem' } }}>
              {scan.target_url}
            </Typography>
          </Box>
          <Button
            variant="outlined"
            color="error"
            startIcon={<StopCircle size={16} />}
            onClick={() => cancelMutation.mutate()}
            disabled={cancelMutation.isPending}
          >
            Cancel Scan
          </Button>
        </Stack>

        <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2.5 }}>
          {[
            { key: 'launch', label: '1. Launch Browser', done: eventsToRender.some((e) => e.event_type === 'scan_started') },
            { key: 'crawl', label: '2. Discover Routes', done: scan.pages_discovered > 0 },
            { key: 'audit', label: '3. Multi-Device & DOM Audit', done: scan.checks_completed > 0 },
            { key: 'ai', label: '4. AI Synthesis', done: eventsToRender.some((e) => e.event_type === 'ai_analysis') },
          ].map((stage) => (
            <Chip
              key={stage.key}
              size="small"
              label={stage.label}
              color={stage.done ? 'primary' : 'default'}
              variant={stage.done ? 'filled' : 'outlined'}
            />
          ))}
        </Stack>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          {[
            { label: 'Pages Discovered', val: scan.pages_discovered },
            { label: 'Pages Tested', val: scan.pages_tested },
            { label: 'Checks Completed', val: scan.checks_completed },
            { label: 'Issues Found', val: scan.issues_count },
          ].map((stat) => (
            <Grid item xs={6} md={3} key={stat.label}>
              <Box sx={{ p: 2, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="caption" color="text.secondary">
                  {stat.label}
                </Typography>
                <Typography variant="h4" className="tabular mono" sx={{ mt: 0.5 }}>
                  {stat.val}
                </Typography>
              </Box>
            </Grid>
          ))}
        </Grid>

        <Grid container spacing={2.5}>
          <Grid item xs={12} md={5}>
            <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', height: 420, overflow: 'auto' }}>
              <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                Live Worker Activity
              </Typography>
              <Stack spacing={1.25}>
                {eventsToRender.map((ev) => (
                  <Box key={ev.seq} sx={{ pb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
                    <Typography className="mono" sx={{ fontSize: '0.72rem', color: 'primary.main' }}>
                      [{ev.seq}] {ev.event_type}
                    </Typography>
                    <Typography variant="body2">{ev.message}</Typography>
                  </Box>
                ))}
              </Stack>
            </Box>
          </Grid>
          <Grid item xs={12} md={7}>
            <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', minHeight: 420 }}>
              <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                Latest Browser Capture {latestShot ? `(${latestShot.device_name} · ${latestShot.viewport_width}x${latestShot.viewport_height})` : ''}
              </Typography>
              {latestShot ? (
                <AuthenticatedScreenshot imageUrl={latestShot.image_url} alt="Live scan preview" />
              ) : (
                <Box sx={{ height: 320, display: 'grid', placeItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary">
                    Waiting for initial Chromium page capture...
                  </Typography>
                </Box>
              )}
            </Box>
          </Grid>
        </Grid>
      </Box>
    );
  }

  const isHtmlAudit = scan.config?.audit_type === "http_html";
  const otherScans = (projectScansData?.scans || []).filter((s) => s.id !== scan.id && s.status === 'completed');

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto' }}>
      {/* Report Header */}
      <Stack direction={{ xs: 'column', lg: 'row' }} justifyContent="space-between" alignItems={{ lg: 'center' }} gap={2} sx={{ mb: 2.5 }}>
        <Box>
          <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 0.75, flexWrap: 'wrap' }}>
            <StatusBadge status={scan.status} />
            <Chip size="small" label={`${scan.mode.toUpperCase()} MODE`} variant="outlined" />
            {!isHtmlAudit && <ScoreDisplay score={scan.quality_score} />}
            <Typography variant="caption" color="text.secondary">
              {scan.pages_tested} page(s) · {scan.checks_completed} checks · {scan.summary?.duration_seconds ?? '—'}s
            </Typography>
          </Stack>
          <Typography variant="h4" className="mono" sx={{ fontSize: { xs: '1.05rem', md: '1.3rem' }, wordBreak: 'break-all' }}>
            {scan.target_url}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} flexWrap="wrap">
          <Button disabled={isHtmlAudit||scan.mode!=="deep"} variant="contained" startIcon={<Sparkles size={15} />} onClick={openConsolidatedModal}>
            Fix My Website Prompt
          </Button>
          <Button variant="outlined" startIcon={<RefreshCw size={15} />} onClick={() => rescanMutation.mutate()}>
            Rescan
          </Button>
          {scan.mode==="deep"&&<ReportActions scan={scan}/>}<Button disabled={isHtmlAudit} variant="outlined" startIcon={<Download size={15} />} component="a" href={isHtmlAudit ? undefined : `/api/v1/scans/${scan.id}/export/pdf`}>
            PDF
          </Button>
          <Button variant="outlined" component="a" href={`/api/v1/scans/${scan.id}/export/html`}>
            HTML
          </Button>
          <Button variant="outlined" component="a" href={`/api/v1/scans/${scan.id}/export/json`}>
            JSON
          </Button>
        </Stack>
      </Stack>

      {scan.error_message && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {scan.error_message}
        </Alert>
      )}

      {scan.summary?.ai_executive_summary && (
        <Box sx={{ p: 2.25, mb: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'primary.main' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Sparkles size={16} color="#2449A8" />
              <Typography variant="subtitle2">AI Executive Diagnosis</Typography>
            </Stack>
            <Stack direction="row" spacing={0.75}>
              {scan.summary.ai_model && <Chip size="small" label={scan.summary.ai_model} className="mono" variant="outlined" />}
              {scan.summary.ai_vision_used && <Chip size="small" label="Vision Critique" color="primary" variant="outlined" />}
            </Stack>
          </Stack>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            {scan.summary.ai_executive_summary}
          </Typography>
          {(scan.summary.ai_top_priorities?.length || 0) > 0 && (
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {scan.summary.ai_top_priorities!.map((p, idx) => (
                <Chip key={idx} size="small" label={`Priority ${idx + 1}: ${p}`} variant="outlined" />
              ))}
            </Stack>
          )}
        </Box>
      )}

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 2.5 }}>
        <Tabs value={isHtmlAudit ? 3 : tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab disabled={isHtmlAudit} label={`Visual Issue Inspector (${scan.issues.length})`} />
          <Tab disabled={isHtmlAudit} label="Report, Performance & Site Map" />
          <Tab disabled={isHtmlAudit} label="Regression Diff" />
          <Tab disabled={scan.mode!=="deep"} label="SEO & discovery" />
        </Tabs>
      </Box>

      {/* TAB 0: 3-PANEL VISUAL ISSUE INSPECTOR */}
      {isHtmlAudit && !!scan.config.renderer && scan.status==='completed' && <CapturePanel scan={scan}/>}
      {(isHtmlAudit || tab === 3) && <SeoReport scan={scan} />}
      {!isHtmlAudit && tab === 0 && (
        <Grid container spacing={2}>
          {/* LEFT PANEL: Issues List & Filters */}
          <Grid item xs={12} lg={3}>
            <Box sx={{ p: 2, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <TextField
                fullWidth
                placeholder="Search issues or selectors..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: <Search size={14} style={{ marginRight: 8, opacity: 0.6 }} />,
                }}
                sx={{ mb: 1.5 }}
              />
              <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
                <FormControl size="small" fullWidth>
                  <InputLabel>Severity</InputLabel>
                  <Select value={severityFilter} label="Severity" onChange={(e) => setSeverityFilter(e.target.value)}>
                    <MenuItem value="all">All</MenuItem>
                    <MenuItem value="critical">Critical</MenuItem>
                    <MenuItem value="high">High</MenuItem>
                    <MenuItem value="medium">Medium</MenuItem>
                    <MenuItem value="low">Low</MenuItem>
                  </Select>
                </FormControl>
                <FormControl size="small" fullWidth>
                  <InputLabel>Category</InputLabel>
                  <Select value={categoryFilter} label="Category" onChange={(e) => setCategoryFilter(e.target.value)}>
                    <MenuItem value="all">All</MenuItem>
                    <MenuItem value="layout">Layout</MenuItem>
                    <MenuItem value="responsive">Responsive</MenuItem>
                    <MenuItem value="visual">Visual</MenuItem>
                    <MenuItem value="functional">Functional</MenuItem>
                    <MenuItem value="accessibility">Accessibility</MenuItem>
                    <MenuItem value="performance">Performance</MenuItem>
                  </Select>
                </FormControl>
              </Stack>

              <Stack spacing={1} sx={{ maxHeight: 580, overflowY: 'auto' }}>
                {filteredIssues.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                    No issues match the current filters.
                  </Typography>
                ) : (
                  filteredIssues.map((issue) => {
                    const selected = activeIssue?.id === issue.id;
                    return (
                      <Box
                        key={issue.id}
                        onClick={() => setSelectedIssueId(issue.id)}
                        sx={{
                          p: 1.5,
                          borderRadius: '6px',
                          border: '1px solid',
                          borderColor: selected ? 'primary.main' : 'divider',
                          bgcolor: selected ? 'action.hover' : 'transparent',
                          cursor: 'pointer',
                        }}
                      >
                        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                          <SeverityBadge severity={issue.severity} />
                          <Typography className="mono" sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>
                            {issue.device_name}
                          </Typography>
                        </Stack>
                        <Typography sx={{ fontSize: '0.84rem', fontWeight: 600, mb: 0.4 }}>
                          {issue.title}
                        </Typography>
                        <Typography noWrap className="mono" sx={{ fontSize: '0.72rem', color: 'text.secondary' }}>
                          {issue.selector}
                        </Typography>
                      </Box>
                    );
                  })
                )}
              </Stack>
            </Box>
          </Grid>

          {/* CENTER PANEL: Screenshot Canvas + Bounding Boxes + Side-by-Side Mode */}
          <Grid item xs={12} lg={5}>
            <Box sx={{ p: 2, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              {scan.pages.length > 1 && (
                <FormControl size="small" fullWidth sx={{ mb: 1.5 }}>
                  <InputLabel>Inspected Page</InputLabel>
                  <Select
                    label="Inspected Page"
                    value={selectedPageId}
                    onChange={(e) => setSelectedPageId(e.target.value)}
                  >
                    <MenuItem value="all">All discovered pages ({scan.pages.length})</MenuItem>
                    {scan.pages.map((pg) => (
                      <MenuItem key={pg.id} value={pg.id}>
                        {pg.url}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}

              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
                <Stack direction="row" spacing={0.75} flexWrap="wrap">
                  <Chip
                    size="small"
                    label="All devices"
                    variant={selectedDevice === 'all' ? 'filled' : 'outlined'}
                    onClick={() => setSelectedDevice('all')}
                  />
                  {Array.from(new Set(scan.screenshots.map((s) => s.device_name))).map((dev) => (
                    <Chip
                      key={dev}
                      size="small"
                      label={dev}
                      color={selectedDevice === dev ? 'primary' : 'default'}
                      variant={selectedDevice === dev ? 'filled' : 'outlined'}
                      onClick={() => setSelectedDevice(dev)}
                    />
                  ))}
                </Stack>
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <Button
                    size="small"
                    variant={sideBySideDevices ? 'contained' : 'outlined'}
                    startIcon={<Columns2 size={14} />}
                    onClick={() => setSideBySideDevices((v) => !v)}
                    sx={{ mr: 0.5, minHeight: 30, py: 0.25 }}
                  >
                    Compare
                  </Button>
                  {!sideBySideDevices && (
                    <>
                      <IconButton size="small" onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))} aria-label="Zoom out">
                        <ZoomOut size={15} />
                      </IconButton>
                      <Typography className="mono tabular" sx={{ fontSize: '0.75rem', px: 0.5 }}>
                        {Math.round(zoom * 100)}%
                      </Typography>
                      <IconButton size="small" onClick={() => setZoom((z) => Math.min(2, z + 0.15))} aria-label="Zoom in">
                        <ZoomIn size={15} />
                      </IconButton>
                      <IconButton size="small" onClick={() => setFullscreenOpen(true)} aria-label="Fullscreen screenshot">
                        <Maximize2 size={15} />
                      </IconButton>
                    </>
                  )}
                </Stack>
              </Stack>

              <Box sx={{ overflow: 'auto', maxHeight: 620 }}>
                {sideBySideDevices ? (
                  <Grid container spacing={1.5}>
                    {scan.screenshots
                      .filter((s) => selectedPageId === 'all' || s.page_id === selectedPageId)
                      .slice(0, 6)
                      .map((shot) => {
                        const shotIssues = scan.issues.filter(
                          (i) => i.screenshot_id === shot.id || (i.page_id === shot.page_id && i.device_name === shot.device_name)
                        );
                        return (
                          <Grid item xs={12} sm={6} key={shot.id}>
                            <Box sx={{ p: 1, borderRadius: '6px', border: '1px solid', borderColor: 'divider' }}>
                              <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.75 }}>
                                <Typography className="mono" variant="caption" sx={{ fontWeight: 600 }}>
                                  {shot.device_name} ({shot.viewport_width}×{shot.viewport_height})
                                </Typography>
                                <Typography className="mono" variant="caption" color="text.secondary">
                                  {shotIssues.length} issue(s)
                                </Typography>
                              </Stack>
                              <AuthenticatedScreenshot
                                imageUrl={shot.image_url}
                                alt={`${shot.device_name} screenshot`}
                                issues={shotIssues}
                                selectedIssueId={activeIssue?.id}
                                onSelectIssue={(iss) => {
                                  setSelectedIssueId(iss.id);
                                  setSideBySideDevices(false);
                                }}
                              />
                            </Box>
                          </Grid>
                        );
                      })}
                  </Grid>
                ) : activeScreenshot ? (
                  <AuthenticatedScreenshot
                    imageUrl={activeScreenshot.image_url}
                    alt={`Screenshot for ${activeScreenshot.device_name}`}
                    issues={screenshotIssues}
                    selectedIssueId={activeIssue?.id}
                    onSelectIssue={(iss) => setSelectedIssueId(iss.id)}
                    zoom={zoom}
                  />
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>
                    No screenshots captured for this scan.
                  </Typography>
                )}
              </Box>
            </Box>
          </Grid>

          {/* RIGHT PANEL: Issue Explanation, Evidence & Copy Fix Prompt */}
          <Grid item xs={12} lg={4}>
            <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              {activeIssue ? (
                <Stack spacing={2}>
                  <Box>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{ mb: 1 }}>
                      <SeverityBadge severity={activeIssue.severity} />
                      <Chip size="small" label={activeIssue.category} variant="outlined" />
                      <Chip size="small" label={`${activeIssue.confidence} (${activeIssue.detection_source})`} variant="outlined" />
                    </Stack>
                    <Typography variant="h6" sx={{ lineHeight: 1.3 }}>
                      {activeIssue.title}
                    </Typography>
                    <Typography className="mono" sx={{ fontSize: '0.75rem', color: 'primary.main', mt: 0.75, wordBreak: 'break-all' }}>
                      {activeIssue.selector}{' '}
                      <Box component="span" sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>
                        · {activeIssue.device_name} ({activeIssue.viewport_width}×{activeIssue.viewport_height})
                      </Box>
                    </Typography>
                  </Box>

                  <FormControl size="small" fullWidth>
                    <InputLabel>Issue Status</InputLabel>
                    <Select
                      label="Issue Status"
                      value={activeIssue.status}
                      onChange={(e) => updateIssueStatusMutation.mutate({ issueId: activeIssue.id, status: e.target.value })}
                    >
                      <MenuItem value="open">Open</MenuItem>
                      <MenuItem value="fixed">Fixed</MenuItem>
                      <MenuItem value="false_positive">False positive</MenuItem>
                      <MenuItem value="accepted_risk">Accepted risk</MenuItem>
                      <MenuItem value="ignored">Ignored</MenuItem>
                    </Select>
                  </FormControl>

                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase' }}>
                      Explanation
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 0.4 }}>
                      {activeIssue.explanation}
                    </Typography>
                  </Box>

                  {activeIssue.why_it_matters && (
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase' }}>
                        Why it matters
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.4 }}>
                        {activeIssue.why_it_matters}
                      </Typography>
                    </Box>
                  )}

                  <Grid container spacing={1.5}>
                    <Grid item xs={6}>
                      <Box sx={{ p: 1.25, borderRadius: '6px', bgcolor: 'background.default', border: '1px solid', borderColor: 'divider', height: '100%' }}>
                        <Typography variant="caption" color="text.secondary">
                          Expected
                        </Typography>
                        <Typography variant="caption" sx={{ display: 'block', mt: 0.4 }}>
                          {activeIssue.expected_behavior}
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={6}>
                      <Box sx={{ p: 1.25, borderRadius: '6px', bgcolor: 'background.default', border: '1px solid', borderColor: 'divider', height: '100%' }}>
                        <Typography variant="caption" color="text.secondary">
                          Observed
                        </Typography>
                        <Typography variant="caption" sx={{ display: 'block', mt: 0.4 }}>
                          {activeIssue.observed_behavior}
                        </Typography>
                      </Box>
                    </Grid>
                  </Grid>

                  {activeIssue.reproduction_steps?.length > 0 && (
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase' }}>
                        Steps to reproduce
                      </Typography>
                      <Box component="ol" sx={{ m: 0, pl: 2.25, mt: 0.5 }}>
                        {activeIssue.reproduction_steps.map((st, idx) => (
                          <li key={idx}>
                            <Typography variant="body2">{st}</Typography>
                          </li>
                        ))}
                      </Box>
                    </Box>
                  )}

                  {activeIssue.suggested_fix && (
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase' }}>
                        Suggested Fix
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.4 }}>
                        {activeIssue.suggested_fix}
                      </Typography>
                    </Box>
                  )}

                  <Divider />

                  {aiError && <Alert severity="error">{aiError}</Alert>}

                  {Boolean((activeIssue.evidence as Record<string, unknown>)?.ai_deep_dive) && (
                    <Box sx={{ p: 1.5, borderRadius: '6px', border: '1px solid', borderColor: 'primary.main', bgcolor: 'background.default' }}>
                      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.75 }}>
                        <Sparkles size={14} color="#2449A8" />
                        <Typography variant="caption" sx={{ fontWeight: 700, color: 'primary.main' }}>
                          AI ROOT-CAUSE DEEP DIVE
                        </Typography>
                      </Stack>
                      <Typography variant="body2" sx={{ mb: 0.75 }}>
                        {String(((activeIssue.evidence as Record<string, unknown>).ai_deep_dive as Record<string, unknown>).root_cause_explanation || '')}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Strategy: {String(((activeIssue.evidence as Record<string, unknown>).ai_deep_dive as Record<string, unknown>).fix_strategy || '')}
                      </Typography>
                    </Box>
                  )}

                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<Sparkles size={14} />}
                    onClick={() => aiAnalyzeIssueMutation.mutate(activeIssue.id)}
                    disabled={scan.mode!=="deep"||aiAnalyzeIssueMutation.isPending}
                  >
                    {aiAnalyzeIssueMutation.isPending ? 'Analyzing with AI...' : 'Analyze Root Cause & Enhance Prompt with AI'}
                  </Button>

                  <Stack direction="row" spacing={1} alignItems="center">
                    <FormControl size="small" sx={{ minWidth: 150 }}>
                      <InputLabel>AI Assistant</InputLabel>
                      <Select label="AI Assistant" value={assistantTarget} onChange={(e) => setAssistantTarget(e.target.value)}>
                        {ASSISTANTS.map((a) => (
                          <MenuItem key={a.id} value={a.id}>
                            {a.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <Button
                      fullWidth
                      variant="contained"
                      startIcon={copiedIssueId === activeIssue.id ? <Check size={15} /> : <Copy size={15} />}
                      disabled={scan.mode!=="deep"} onClick={() => handleCopyIssuePrompt(activeIssue)}
                    >
                      {copiedIssueId === activeIssue.id ? 'Copied Prompt' : 'Copy AI Fix Prompt'}
                    </Button>
                  </Stack>
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Select an issue from the left panel or click a bounding box on the screenshot.
                </Typography>
              )}
            </Box>
          </Grid>
        </Grid>
      )}

      {/* TAB 1: REPORT, PERFORMANCE, JOURNEY & SITE MAP */}
      {!isHtmlAudit && tab === 1 && (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={6}>
            <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', height: '100%' }}>
              <Typography variant="h6" sx={{ mb: 1.5 }}>
                Scoring Methodology
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {scan.score_breakdown?.methodology}
              </Typography>
              <Stack direction="row" spacing={2} flexWrap="wrap">
                {Object.entries(scan.score_breakdown?.severity_counts || {}).map(([sev, cnt]) => (
                  <Box key={sev} sx={{ px: 1.5, py: 1, borderRadius: '6px', border: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase' }}>
                      {sev}
                    </Typography>
                    <Typography variant="h6" className="mono tabular">
                      {cnt}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            </Box>
          </Grid>

          <Grid item xs={12} md={6}>
            <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', height: '100%' }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography variant="h6">Performance (Synthetic Lab)</Typography>
                <Chip size="small" label="Lab Measurement" variant="outlined" />
              </Stack>
              <Grid container spacing={1.5}>
                <Grid item xs={4}>
                  <Typography variant="caption" color="text.secondary">Avg TTFB</Typography>
                  <Typography variant="h6" className="mono tabular">{scan.performance_summary?.avg_ttfb_ms ?? '—'} ms</Typography>
                </Grid>
                <Grid item xs={4}>
                  <Typography variant="caption" color="text.secondary">Avg Load</Typography>
                  <Typography variant="h6" className="mono tabular">{scan.performance_summary?.avg_load_ms ?? '—'} ms</Typography>
                </Grid>
                <Grid item xs={4}>
                  <Typography variant="caption" color="text.secondary">Max CLS</Typography>
                  <Typography variant="h6" className="mono tabular">{scan.performance_summary?.max_cls ?? '0'}</Typography>
                </Grid>
              </Grid>
            </Box>
          </Grid>

          {scan.journey_results?.length > 0 && (
            <Grid item xs={12}>
              <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="h6" sx={{ mb: 1.5 }}>
                  User Journey Execution Steps
                </Typography>
                <Stack spacing={1}>
                  {scan.journey_results.map((st, idx) => (
                    <Box key={idx} sx={{ p: 1.5, borderRadius: '6px', border: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
                      <Box>
                        <Typography sx={{ fontWeight: 600, fontSize: '0.88rem' }}>
                          Step {st.step_number} ({st.device}): {st.description}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">{st.detail}</Typography>
                      </Box>
                      <Chip
                        size="small"
                        label={st.status.toUpperCase()}
                        color={st.status === 'passed' ? 'success' : st.status === 'failed' ? 'error' : 'warning'}
                        variant="outlined"
                      />
                    </Box>
                  ))}
                </Stack>
              </Box>
            </Grid>
          )}

          <Grid item xs={12}>
            <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <WebsiteMap
                pages={scan.pages}
                issues={scan.issues}
                edges={scan.summary?.site_map_edges || []}
                onSelectPage={(pid) => {
                  setSelectedPageId(pid);
                  setTab(0);
                }}
              />
            </Box>
          </Grid>

          <Grid item xs={12}>
            <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <Typography variant="h6" sx={{ mb: 1 }}>
                Testing Scope &amp; Limitations
              </Typography>
              <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                {(scan.limitations || []).map((l, idx) => (
                  <li key={idx}>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                      {l}
                    </Typography>
                  </li>
                ))}
              </Box>
            </Box>
          </Grid>
        </Grid>
      )}

      {/* TAB 2: REGRESSION DIFF & SCREENSHOT SLIDER */}
      {!isHtmlAudit && tab === 2 && (
        <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={2} sx={{ mb: 3 }}>
            <Box>
              <Typography variant="h6">Before &amp; After Regression Comparison</Typography>
              <Typography variant="body2" color="text.secondary">
                Compare this scan against any earlier baseline scan for the same project.
              </Typography>
            </Box>
            <FormControl size="small" sx={{ minWidth: 260 }}>
              <InputLabel>Baseline Scan</InputLabel>
              <Select label="Baseline Scan" value={baselineCompareId} onChange={(e) => setBaselineCompareId(e.target.value)}>
                {otherScans.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {new Date(s.created_at).toLocaleString()} (Score {s.quality_score ?? '—'})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>

          {!baselineCompareId ? (
            <Typography variant="body2" color="text.secondary">
              {otherScans.length === 0
                ? 'Run a Rescan after fixing issues to unlock side-by-side regression diffs.'
                : 'Select a baseline scan above to compare resolved, persistent, and newly introduced issues.'}
            </Typography>
          ) : comparisonData?.comparison ? (
            <Stack spacing={3}>
              <Grid container spacing={2}>
                {[
                  { label: 'Score Delta', val: `${comparisonData.comparison.score_delta >= 0 ? '+' : ''}${comparisonData.comparison.score_delta}` },
                  { label: 'Resolved Issues', val: comparisonData.comparison.resolved_count },
                  { label: 'Persistent Issues', val: comparisonData.comparison.persistent_count },
                  { label: 'New Regressions', val: comparisonData.comparison.introduced_count },
                ].map((m) => (
                  <Grid item xs={6} md={3} key={m.label}>
                    <Box sx={{ p: 2, borderRadius: '6px', border: '1px solid', borderColor: 'divider' }}>
                      <Typography variant="caption" color="text.secondary">{m.label}</Typography>
                      <Typography variant="h5" className="mono tabular">{m.val}</Typography>
                    </Box>
                  </Grid>
                ))}
              </Grid>

              {comparisonData.comparison.screenshot_diffs.map((sd, idx) => (
                <Box key={idx} sx={{ p: 2, borderRadius: '8px', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                    {sd.page_path} · {sd.device_name} ({sd.diff_percent}% pixel delta)
                  </Typography>
                  <ScreenshotCompareSlider
                    baselineUrl={sd.baseline_url}
                    currentUrl={sd.current_url}
                    label={`${sd.page_path} (${sd.device_name})`}
                  />
                </Box>
              ))}

              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Box sx={{ p: 2, borderRadius: '8px', border: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="subtitle2" color="success.main" sx={{ mb: 1 }}>
                      Resolved Since Baseline ({comparisonData.comparison.resolved_issues.length})
                    </Typography>
                    <Stack spacing={0.75}>
                      {comparisonData.comparison.resolved_issues.length === 0 ? (
                        <Typography variant="caption" color="text.secondary">No resolved issues yet.</Typography>
                      ) : (
                        comparisonData.comparison.resolved_issues.map((ri) => (
                          <Typography key={ri.id} variant="body2">· {ri.title}</Typography>
                        ))
                      )}
                    </Stack>
                  </Box>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Box sx={{ p: 2, borderRadius: '8px', border: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="subtitle2" color="error.main" sx={{ mb: 1 }}>
                      Newly Introduced Regressions ({comparisonData.comparison.introduced_issues.length})
                    </Typography>
                    <Stack spacing={0.75}>
                      {comparisonData.comparison.introduced_issues.length === 0 ? (
                        <Typography variant="caption" color="text.secondary">Zero new regressions introduced.</Typography>
                      ) : (
                        comparisonData.comparison.introduced_issues.map((ii) => (
                          <Typography key={ii.id} variant="body2">· [{ii.device_name}] {ii.title}</Typography>
                        ))
                      )}
                    </Stack>
                  </Box>
                </Grid>
              </Grid>
            </Stack>
          ) : (
            <LinearProgress />
          )}
        </Box>
      )}

      {/* Fullscreen Screenshot Dialog */}
      <Dialog open={fullscreenOpen} onClose={() => setFullscreenOpen(false)} maxWidth="xl" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography className="mono" variant="subtitle2">
            {activeScreenshot?.device_name} ({activeScreenshot?.viewport_width}x{activeScreenshot?.viewport_height})
          </Typography>
          <Button size="small" onClick={() => setFullscreenOpen(false)}>Close</Button>
        </DialogTitle>
        <DialogContent>
          {activeScreenshot && (
            <AuthenticatedScreenshot
              imageUrl={activeScreenshot.image_url}
              alt="Fullscreen capture"
              issues={screenshotIssues}
              selectedIssueId={activeIssue?.id}
              onSelectIssue={(iss) => setSelectedIssueId(iss.id)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Consolidated "Fix My Entire Website" Prompt Modal (with Monaco Editor) */}
      <Dialog open={consolidatedOpen} onClose={() => setConsolidatedOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>Fix My Entire Website — Consolidated AI Prompt</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} md={4}>
              <FormControl size="small" fullWidth sx={{ mb: 1.5 }}>
                <InputLabel>Target Coding Assistant</InputLabel>
                <Select
                  label="Target Coding Assistant"
                  value={assistantTarget}
                  onChange={(e) => {
                    setAssistantTarget(e.target.value);
                    regenerateConsolidated(selectedPromptIds, e.target.value);
                  }}
                >
                  {ASSISTANTS.map((a) => (
                    <MenuItem key={a.id} value={a.id}>{a.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                Select issues to include:
              </Typography>
              <Stack spacing={0.75} sx={{ maxHeight: 360, overflow: 'auto' }}>
                {scan.issues.map((iss) => {
                  const checked = selectedPromptIds.includes(iss.id);
                  return (
                    <Box
                      key={iss.id}
                      onClick={() => {
                        const next = checked
                          ? selectedPromptIds.filter((id) => id !== iss.id)
                          : [...selectedPromptIds, iss.id];
                        setSelectedPromptIds(next);
                        regenerateConsolidated(next, assistantTarget);
                      }}
                      sx={{ p: 1, borderRadius: '6px', border: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer' }}
                    >
                      <Checkbox size="small" checked={checked} />
                      <Typography variant="caption" sx={{ fontWeight: 500 }}>{iss.title}</Typography>
                    </Box>
                  );
                })}
              </Stack>
            </Grid>
            <Grid item xs={12} md={8}>
              <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '6px', overflow: 'hidden', mb: 1.5 }}>
                <Suspense fallback={<Box sx={{ p: 3 }}><LinearProgress /></Box>}>
                  <MonacoEditor
                    height="380px"
                    defaultLanguage="markdown"
                    theme="vs-dark"
                    value={consolidatedPrompt}
                    options={{ readOnly: true, minimap: { enabled: false }, wordWrap: 'on', fontSize: 13 }}
                  />
                </Suspense>
              </Box>
              <Stack direction="row" justifyContent="flex-end" spacing={1}>
                <Button onClick={() => setConsolidatedOpen(false)}>Close</Button>
                <Button
                  variant="contained"
                  startIcon={copiedConsolidated ? <Check size={15} /> : <Copy size={15} />}
                  onClick={async () => {
                    await navigator.clipboard.writeText(consolidatedPrompt);
                    setCopiedConsolidated(true);
                    setTimeout(() => setCopiedConsolidated(false), 1800);
                  }}
                >
                  {copiedConsolidated ? 'Copied Prompt' : 'Copy Consolidated Prompt'}
                </Button>
              </Stack>
            </Grid>
          </Grid>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
