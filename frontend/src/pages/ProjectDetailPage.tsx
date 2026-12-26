import {useAppStore} from '../stores/appStore';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  Grid,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, Play, Plus, Trash2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { ScoreDisplay, StatusBadge } from '../components/SeverityBadge';
import { apiRequest } from '../services/api';
import type { Project, ScanSummary, ViewportConfig } from '../types/api';

export function ProjectDetailPage() {
  const cloud=useAppStore(s=>s.htmlAudit);
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['project-detail', projectId],
    queryFn: () => apiRequest<{ project: Project; scans: ScanSummary[] }>(`/api/v1/projects/${projectId}`),
    enabled: Boolean(projectId),
  });

  const project = data?.project;
  const scans = data?.scans || [];

  const [excludedText, setExcludedText] = useState('');
  const [customViewports, setCustomViewports] = useState<ViewportConfig[]>([]);
  const [ignoredRegions, setIgnoredRegions] = useState<Array<{ x: number; y: number; width: number; height: number; label: string }>>([]);
  const [regLabel, setRegLabel] = useState('');
  const [regX, setRegX] = useState(0);
  const [regY, setRegY] = useState(0);
  const [regW, setRegW] = useState(0.25);
  const [regH, setRegH] = useState(0.1);
  const [vpName, setVpName] = useState('');
  const [vpW, setVpW] = useState(1024);
  const [vpH, setVpH] = useState(768);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const [authEnabled, setAuthEnabled] = useState(true);
  const [loginUrl, setLoginUrl] = useState('');
  const [authUser, setAuthUser] = useState('');
  const [authPass, setAuthPass] = useState('');
  const [successInd, setSuccessInd] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (!project) return;
    setExcludedText((project.excluded_paths || []).join(', '));
    setCustomViewports(project.custom_viewports || []);
    setIgnoredRegions(project.ignored_regions || []);
    if (project.auth_profile) {
      setAuthEnabled(project.auth_profile.enabled);
      setLoginUrl(project.auth_profile.login_url);
      setSuccessInd(project.auth_profile.success_indicator);
    }
  }, [project]);

  const updateProjectMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/v1/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          excluded_paths: excludedText.split(',').map((s) => s.trim()).filter(Boolean),
          custom_viewports: customViewports,
          ignored_regions: ignoredRegions,
        }),
      }),
    onSuccess: () => {
      setSaveMsg('Project settings updated.');
      setErrMsg('');
      queryClient.invalidateQueries({ queryKey: ['project-detail', projectId] });
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Save failed'),
  });

  const testAuthMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; message: string }>(`/api/v1/projects/${projectId}/auth-profile/test`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setSaveMsg(res.message || 'Authentication verified.');
      setErrMsg('');
      queryClient.invalidateQueries({ queryKey: ['project-detail', projectId] });
    },
    onError: (e) => {
      setErrMsg(e instanceof Error ? e.message : 'Authentication test failed');
      queryClient.invalidateQueries({ queryKey: ['project-detail', projectId] });
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: () => apiRequest(`/api/v1/projects/${projectId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate('/app/projects');
    },
  });

  const saveAuthMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/v1/projects/${projectId}/auth-profile`, {
        method: 'PUT',
        body: JSON.stringify({
          enabled: authEnabled,
          login_url: loginUrl,
          username: authUser.trim(),
          password: authPass,
          success_indicator: successInd,
        }),
      }),
    onSuccess: () => {
      setSaveMsg('Encrypted login profile saved. Credentials are never exposed to external AI models.');
      setErrMsg('');
      setAuthPass('');
      queryClient.invalidateQueries({ queryKey: ['project-detail', projectId] });
    },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : 'Failed to save auth profile'),
  });

  const runAuthScanMutation = useMutation({
    mutationFn: (authenticated: boolean) => {
      if (!window.confirm("Confirm you have permission to test this website.")) throw new Error("Scan not authorized.");
      return apiRequest<{ scan: ScanSummary }>('/api/v1/scans', {
        method: 'POST',
        body: JSON.stringify({
          target_url: project?.base_url,
          project_id: project?.id,
          mode: 'deep',
          authenticated_mode: authenticated,
          authorized_confirmed: true,
        }),
      }); },
    onError: (e) => setErrMsg(e instanceof Error ? e.message : "Scan failed"),
    onSuccess: (res) => navigate(`/app/scans/${res.scan.id}`),
  });

  if (isLoading) return <Typography color="text.secondary">Loading project…</Typography>;
  if (isError || !project) return <Alert severity="error" action={<Button onClick={()=>refetch()}>Retry</Button>}>Unable to load this project.</Alert>;

  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4">{project.name}</Typography>
          <Typography className="mono" variant="body2" color="text.secondary">
            {project.base_url}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="contained" disabled={runAuthScanMutation.isPending} startIcon={<Play size={15} />} onClick={() => runAuthScanMutation.mutate(false)}>
            Deep Scan
          </Button>
          {project.auth_profile?.enabled && (
            <Button variant="contained" startIcon={<Lock size={15} />} onClick={() => runAuthScanMutation.mutate(true)}>
              Run Authenticated Scan
            </Button>
          )}
          <Button variant="outlined" color="error" startIcon={<Trash2 size={15} />} onClick={() => deleteDialogRef.current?.showModal()}>
            Delete
          </Button>
        </Stack>
      </Stack>

      {saveMsg && <Alert severity="success" sx={{ mb: 2 }}>{saveMsg}</Alert>}
      {errMsg && <Alert severity="error" sx={{ mb: 2 }}>{errMsg}</Alert>}

      <Grid container spacing={2.5}>
        {cloud ? <Grid item xs={12}><Stack spacing={2} sx={{bgcolor:'background.paper',p:3,borderRadius:3}}>
          <Typography variant="h6">Scan scope</Typography><TextField label="Exclude linked paths" value={excludedText} onChange={e=>setExcludedText(e.target.value)} helperText="Separate path prefixes with commas, for example /account, /admin"/>
          <Button sx={{alignSelf:'start'}} variant="contained" disabled={updateProjectMutation.isPending} onClick={()=>updateProjectMutation.mutate()}>Save changes</Button>
        </Stack></Grid> : <>        {/* Custom Viewports & Excluded Paths */}
        <Grid item xs={12} md={6}>
          <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h6" sx={{ mb: 2 }}>
              Scan Scope &amp; Custom Viewports
            </Typography>
            <TextField
              fullWidth
              label="Excluded path prefixes"
              placeholder="/admin, /logout"
              value={excludedText}
              onChange={(e) => setExcludedText(e.target.value)}
              sx={{ mb: 2 }}
            />

            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              Custom viewports (added alongside the 5 default devices)
            </Typography>
            <Stack spacing={1} sx={{ mb: 1.5 }}>
              {customViewports.map((vp, idx) => (
                <Stack key={idx} direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1.5, py: 0.75, border: '1px solid', borderColor: 'divider', borderRadius: '6px' }}>
                  <Typography className="mono" variant="caption">
                    {vp.name} ({vp.width}x{vp.height})
                  </Typography>
                  <Button size="small" color="error" onClick={() => setCustomViewports(customViewports.filter((_, i) => i !== idx))}>
                    <Trash2 size={14} />
                  </Button>
                </Stack>
              ))}
            </Stack>

            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
              <TextField label="Name" size="small" value={vpName} onChange={(e) => setVpName(e.target.value)} />
              <TextField label="Width" size="small" type="number" value={vpW} onChange={(e) => setVpW(Number(e.target.value))} sx={{ width: 95 }} />
              <TextField label="Height" size="small" type="number" value={vpH} onChange={(e) => setVpH(Number(e.target.value))} sx={{ width: 95 }} />
              <Button
                variant="outlined"
                onClick={() => {
                  if (!vpName.trim()) return;
                  setCustomViewports([...customViewports, { name: vpName.trim(), width: vpW, height: vpH, is_mobile: vpW < 600 }]);
                  setVpName('');
                }}
              >
                <Plus size={15} />
              </Button>
            </Stack>

            <Button variant="contained" onClick={() => updateProjectMutation.mutate()}>
              Save Scope &amp; Viewports
            </Button>

            <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
              Ignored Dynamic Regions (Regression Diffs)
            </Typography>
            <Stack spacing={0.75} sx={{ mb: 1.5 }}>
              {ignoredRegions.map((reg, idx) => (
                <Stack key={idx} direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1.5, py: 0.75, border: '1px solid', borderColor: 'divider', borderRadius: '6px' }}>
                  <Typography className="mono" variant="caption">
                    {reg.label} ({reg.x}, {reg.y}, {reg.width}×{reg.height})
                  </Typography>
                  <Button size="small" color="error" onClick={() => setIgnoredRegions(ignoredRegions.filter((_, i) => i !== idx))}>
                    <Trash2 size={14} />
                  </Button>
                </Stack>
              ))}
            </Stack>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <TextField label="Label" size="small" value={regLabel} onChange={(e) => setRegLabel(e.target.value)} sx={{ width: 130 }} />
              <TextField label="X (0-1)" size="small" type="number" inputProps={{ step: 0.05, min: 0, max: 1 }} value={regX} onChange={(e) => setRegX(Number(e.target.value))} sx={{ width: 78 }} />
              <TextField label="Y (0-1)" size="small" type="number" inputProps={{ step: 0.05, min: 0, max: 1 }} value={regY} onChange={(e) => setRegY(Number(e.target.value))} sx={{ width: 78 }} />
              <TextField label="W" size="small" type="number" inputProps={{ step: 0.05, min: 0.05, max: 1 }} value={regW} onChange={(e) => setRegW(Number(e.target.value))} sx={{ width: 70 }} />
              <TextField label="H" size="small" type="number" inputProps={{ step: 0.05, min: 0.05, max: 1 }} value={regH} onChange={(e) => setRegH(Number(e.target.value))} sx={{ width: 70 }} />
              <Button
                variant="outlined"
                onClick={() => {
                  if (!regLabel.trim()) return;
                  setIgnoredRegions([...ignoredRegions, { label: regLabel.trim(), x: regX, y: regY, width: regW, height: regH }]);
                  setRegLabel('');
                }}
              >
                <Plus size={15} />
              </Button>
            </Stack>
          </Box>
        </Grid>

        {/* Authenticated Testing Profile */}
        <Grid item xs={12} md={6}>
          <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h6" sx={{ mb: 0.5 }}>
              Authenticated Website Testing
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
              Credentials are Fernet-encrypted at rest and never sent to AI providers. GhostQA will not bypass CAPTCHA or MFA.
            </Typography>

            <Stack spacing={1.5}>
              <FormControlLabel
                control={<Checkbox checked={authEnabled} onChange={(e) => setAuthEnabled(e.target.checked)} />}
                label="Enable authenticated test login"
              />
              <TextField label="Login URL" placeholder="https://your-app.com/login" value={loginUrl} onChange={(e) => setLoginUrl(e.target.value)} fullWidth />
              <TextField
                label={project.auth_profile?.has_credentials ? 'New test username / email (leave blank to keep stored)' : 'Test username / email'}
                value={authUser}
                onChange={(e) => setAuthUser(e.target.value)}
                fullWidth
              />
              <TextField
                label={project.auth_profile?.has_credentials ? 'New test password (leave blank to keep stored)' : 'Test password'}
                type="password"
                value={authPass}
                onChange={(e) => setAuthPass(e.target.value)}
                fullWidth
              />
              <TextField
                label="Success indicator (URL fragment or selector)"
                placeholder="/dashboard or #welcome-banner"
                value={successInd}
                onChange={(e) => setSuccessInd(e.target.value)}
                fullWidth
              />
              <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center">
                <Button variant="contained" onClick={() => saveAuthMutation.mutate()} disabled={saveAuthMutation.isPending}>
                  Save Encrypted Login Profile
                </Button>
                {project.auth_profile?.has_credentials && (
                  <Button
                    variant="outlined"
                    startIcon={<CheckCircle2 size={15} />}
                    onClick={() => testAuthMutation.mutate()}
                    disabled={testAuthMutation.isPending}
                  >
                    {testAuthMutation.isPending ? 'Verifying...' : 'Verify Login'}
                  </Button>
                )}
                {project.auth_profile?.last_status && (
                  <Chip size="small" label={`Status: ${project.auth_profile.last_status}`} variant="outlined" />
                )}
              </Stack>
            </Stack>
          </Box>
        </Grid>

</>}
        {/* Project Scan History */}
        <Grid item xs={12}>
          <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h6" sx={{ mb: 1.5 }}>
              Project Scans ({scans.length})
            </Typography>
            <Stack spacing={1}>
              {!scans.length&&<Typography color="text.secondary">Run a deep scan to start this project’s history.</Typography>}
              {scans.map((s) => (
                <Box
                  key={s.id}
                  component="a" href={'/app/scans/'+s.id}
                  sx={{
                    p: 1.5,color:'inherit',textDecoration:'none',gap:2,flexWrap:'wrap',
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: 'divider',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Box>
                    <Typography className="mono" variant="body2">{s.target_url}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {s.mode.toUpperCase()} · {new Date(s.created_at).toLocaleString()}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={2} alignItems="center">
                    <StatusBadge status={s.status} />
                    {!cloud && <ScoreDisplay score={s.quality_score} />}
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Box>
        </Grid>
      </Grid>

      <dialog
        ref={deleteDialogRef}
        aria-labelledby="del-proj-title"
        style={{
          background: '#FFFFFF',
          color: '#172334',
          border: '1px solid #DDE3EB',
          borderRadius: 10,
          padding: 24,
          maxWidth: 420,
        }}
      >
        <h2 id="del-proj-title" style={{ marginTop: 0, fontSize: '1.1rem' }}>
          Delete project &ldquo;{project.name}&rdquo;?
        </h2>
        <p style={{ color: '#526174', fontSize: '0.88rem', marginBottom: 20 }}>
          This permanently deletes the project, saved scan history, and encrypted credentials.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="outlined" autoFocus onClick={() => deleteDialogRef.current?.close()}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => deleteProjectMutation.mutate()}
            disabled={deleteProjectMutation.isPending}
          >
            Delete Project
          </Button>
        </div>
      </dialog>
    </Box>
  );
}
