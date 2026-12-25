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
  FormControl,
  FormControlLabel,
  LinearProgress,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, RefreshCw, Star, Trash2, Zap } from 'lucide-react';
import { apiRequest } from '../services/api';
import type { AIProviderItem } from '../types/api';

const PRESETS: Record<string, { baseUrl: string; model: string; visionModel: string; vision: boolean }> = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', visionModel: 'gpt-4o', vision: true },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-3.5-sonnet', visionModel: 'anthropic/claude-3.5-sonnet', vision: true },
  deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', visionModel: '', vision: false },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash', visionModel: 'gemini-2.0-flash', vision: true },
  ollama: { baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:14b', visionModel: 'llava:13b', vision: false },
  openai_compatible: { baseUrl: '', model: '', visionModel: '', vision: false },
};

interface UsageLog {
  id: string;
  provider_id: string;
  scan_id: string | null;
  model_id: string;
  total_tokens: number;
  purpose: string;
  created_at: string;
}

export function AISettingsPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);

  const [name, setName] = useState('Primary Provider');
  const [providerType, setProviderType] = useState<AIProviderItem['provider_type']>('openai');
  const [baseUrl, setBaseUrl] = useState(PRESETS.openai.baseUrl);
  const [apiKey, setApiKey] = useState('');
  const [modelId, setModelId] = useState(PRESETS.openai.model);
  const [visionModelId, setVisionModelId] = useState(PRESETS.openai.visionModel);
  const [temperature, setTemperature] = useState(0.1);
  const [maxTokens, setMaxTokens] = useState(1600);
  const [timeoutSeconds, setTimeoutSeconds] = useState(30);
  const [maxRetries, setMaxRetries] = useState(2);
  const [supportsVision, setSupportsVision] = useState(true);
  const [supportsStructured, setSupportsStructured] = useState(true);
  const [scanTokenLimit, setScanTokenLimit] = useState(24000);
  const [isDefault, setIsDefault] = useState(true);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['ai-providers'],
    queryFn: () => apiRequest<{ providers: AIProviderItem[]; usage_logs: UsageLog[] }>('/api/v1/ai-providers'),
  });

  const resetForm = (type: AIProviderItem['provider_type'] = 'openai') => {
    const p = PRESETS[type];
    setEditingId(null);
    setName(`${type.toUpperCase()} Provider`);
    setProviderType(type);
    setBaseUrl(p.baseUrl);
    setApiKey('');
    setModelId(p.model);
    setVisionModelId(p.visionModel);
    setSupportsVision(p.vision);
    setSupportsStructured(true);
    setTemperature(0.1);
    setMaxTokens(1600);
    setTimeoutSeconds(30);
    setMaxRetries(2);
    setScanTokenLimit(24000);
    setIsDefault(true);
  };

  const openEdit = (p: AIProviderItem) => {
    setEditingId(p.id);
    setName(p.name);
    setProviderType(p.provider_type);
    setBaseUrl(p.base_url);
    setApiKey('');
    setModelId(p.model_id);
    setVisionModelId(p.vision_model_id);
    setTemperature(p.temperature);
    setMaxTokens(p.max_tokens);
    setTimeoutSeconds(p.timeout_seconds);
    setMaxRetries(p.max_retries);
    setSupportsVision(p.supports_vision);
    setSupportsStructured(p.supports_structured_output);
    setScanTokenLimit(p.scan_token_limit);
    setIsDefault(p.is_default);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        name,
        provider_type: providerType,
        base_url: baseUrl,
        model_id: modelId,
        vision_model_id: visionModelId,
        temperature,
        max_tokens: maxTokens,
        timeout_seconds: timeoutSeconds,
        max_retries: maxRetries,
        supports_vision: supportsVision,
        supports_structured_output: supportsStructured,
        scan_token_limit: scanTokenLimit,
        is_default: isDefault,
      };
      if (apiKey.trim()) payload.api_key = apiKey.trim();

      return editingId
        ? apiRequest(`/api/v1/ai-providers/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : apiRequest('/api/v1/ai-providers', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-providers'] });
      setModalOpen(false);
      setStatusMsg('AI provider configuration saved with encrypted credentials.');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Save failed'),
  });

  const testMutation = useMutation({
    mutationFn: (id: string) => apiRequest<{ ok: boolean; error?: string }>(`/api/v1/ai-providers/${id}/test`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-providers'] });
      setStatusMsg('Provider connection test succeeded.');
      setErrorMsg('');
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ['ai-providers'] });
      setErrorMsg(err instanceof Error ? err.message : 'Connection test failed');
    },
  });

  const fetchModelsMutation = useMutation({
    mutationFn: (id: string) => apiRequest<{ models: string[] }>(`/api/v1/ai-providers/${id}/models`, { method: 'POST' }),
    onSuccess: (res) => {
      setFetchedModels(res.models);
      setStatusMsg(`Fetched ${res.models.length} model(s) from provider endpoint.`);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to list models'),
  });

  const setDefaultMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/v1/ai-providers/${id}/set-default`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ai-providers'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/v1/ai-providers/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ai-providers'] }),
  });

  const providers = data?.providers || [];
  const logs = data?.usage_logs || [];

  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4">AI Providers</Typography>
          <Typography variant="body2" color="text.secondary">
            Optional bring-your-own inference configuration (OpenAI, DeepSeek, Gemini, OpenRouter, Ollama). Core scanning works 100% without AI.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<Plus size={16} />}
          onClick={() => {
            resetForm('openai');
            setModalOpen(true);
          }}
        >
          Add Provider
        </Button>
      </Stack>

      {statusMsg && <Alert severity="success" sx={{ mb: 2 }}>{statusMsg}</Alert>}
      {isLoading && <LinearProgress sx={{mb:2}}/>}
      {isError && <Alert severity="error" action={<Button onClick={()=>refetch()}>Retry</Button>}>Unable to load AI providers.</Alert>}
      {errorMsg && <Alert severity="error" sx={{ mb: 2 }}>{errorMsg}</Alert>}

      <Box sx={{ p: 2, mb: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Quick Connect Preset
        </Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {(
            [
              ['openai', 'OpenAI'],
              ['deepseek', 'DeepSeek'],
              ['gemini', 'Google Gemini'],
              ['openrouter', 'OpenRouter'],
              ['ollama', 'Local Ollama'],
              ['openai_compatible', 'Custom Endpoint'],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="small"
              variant="outlined"
              onClick={() => {
                resetForm(key);
                setModalOpen(true);
              }}
            >
              + {label}
            </Button>
          ))}
        </Stack>
      </Box>

      {fetchedModels.length > 0 && (
        <Box sx={{ p: 2, mb: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Discovered Models (click to copy ID)
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, maxHeight: 140, overflow: 'auto' }}>
            {fetchedModels.map((m) => (
              <Chip
                key={m}
                size="small"
                label={m}
                className="mono"
                variant="outlined"
                onClick={async () => {
                  await navigator.clipboard.writeText(m);
                  setStatusMsg(`Copied model ID '${m}' to clipboard.`);
                }}
              />
            ))}
          </Box>
        </Box>
      )}

      <Grid container spacing={2} sx={{ mb: 3.5 }}>
        {providers.length === 0 ? (
          <Grid item xs={12}>
            <Box sx={{ p: 4, textAlign: 'center', borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary">
                No AI providers configured yet. Add an endpoint to enable AI-assisted observations and natural-language journey planning.
              </Typography>
            </Box>
          </Grid>
        ) : (
          providers.map((p) => (
            <Grid item xs={12} md={6} key={p.id}>
              <Box
                sx={{
                  p: 2.5,
                  borderRadius: '8px',
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: p.is_default ? 'primary.main' : 'divider',
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 1.5 }}>
                  <Box>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="h6">{p.name}</Typography>
                      {p.is_default && <Chip size="small" label="Default" color="primary" />}
                      <Chip
                        size="small"
                        label={p.last_status}
                        color={p.last_status === 'connected' ? 'success' : p.last_status === 'error' ? 'error' : 'default'}
                        variant="outlined"
                      />
                    </Stack>
                    <Typography className="mono" variant="caption" color="text.secondary">
                      {p.provider_type} · {p.base_url}
                    </Typography>
                  </Box>
                  <Typography className="mono" variant="caption" color="text.secondary">
                    Key: {p.key_hint || 'None'}
                  </Typography>
                </Stack>

                <Stack spacing={0.5} sx={{ mb: 2 }}>
                  <Typography variant="body2">
                    Text model: <span className="mono">{p.model_id}</span>
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Vision model: <span className="mono">{p.supports_vision ? (p.vision_model_id || p.model_id) : 'Disabled (text-only)'}</span>
                  </Typography>
                  <Typography variant="caption" color="text.secondary" className="tabular mono">
                    Tokens used: {p.tokens_used_total.toLocaleString()} · Scan cap: {p.scan_token_limit.toLocaleString()}
                  </Typography>
                </Stack>

                <Stack direction="row" spacing={1} flexWrap="wrap">
                  <Button size="small" variant="outlined" startIcon={<Zap size={14} />} onClick={() => testMutation.mutate(p.id)}>
                    Test
                  </Button>
                  <Button size="small" variant="outlined" startIcon={<RefreshCw size={14} />} onClick={() => fetchModelsMutation.mutate(p.id)}>
                    Models
                  </Button>
                  {!p.is_default && (
                    <Button size="small" variant="outlined" startIcon={<Star size={14} />} onClick={() => setDefaultMutation.mutate(p.id)}>
                      Set Default
                    </Button>
                  )}
                  <Button size="small" variant="outlined" onClick={() => openEdit(p)}>
                    Edit
                  </Button>
                  <Button size="small" color="error" onClick={() => deleteMutation.mutate(p.id)} aria-label="Delete provider">
                    <Trash2 size={14} />
                  </Button>
                </Stack>
              </Box>
            </Grid>
          ))
        )}
      </Grid>

      {logs.length > 0 && (
        <Box sx={{ p: 2.5, borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
          <Typography variant="h6" sx={{ mb: 1.5 }}>Recent Token Consumption</Typography>
          <Stack spacing={1}>
            {logs.slice(0, 10).map((u) => (
              <Stack key={u.id} direction="row" justifyContent="space-between" sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography className="mono" variant="caption">{u.model_id} ({u.purpose})</Typography>
                <Typography className="mono tabular" variant="caption">{u.total_tokens} tokens</Typography>
              </Stack>
            ))}
          </Stack>
        </Box>
      )}

      <Dialog open={modalOpen} onClose={() => setModalOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit AI Provider' : 'Add AI Provider'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Provider Type</InputLabel>
              <Select
                label="Provider Type"
                value={providerType}
                onChange={(e) => {
                  const t = e.target.value as AIProviderItem['provider_type'];
                  setProviderType(t);
                  const preset = PRESETS[t];
                  if (preset && !editingId) {
                    setBaseUrl(preset.baseUrl);
                    setModelId(preset.model);
                    setVisionModelId(preset.visionModel);
                    setSupportsVision(preset.vision);
                  }
                }}
              >
                <MenuItem value="openai">OpenAI</MenuItem>
                <MenuItem value="deepseek">DeepSeek</MenuItem>
                <MenuItem value="gemini">Google Gemini</MenuItem>
                <MenuItem value="openrouter">OpenRouter</MenuItem>
                <MenuItem value="ollama">Local Ollama</MenuItem>
                <MenuItem value="openai_compatible">Custom OpenAI-Compatible</MenuItem>
              </Select>
            </FormControl>

            <TextField label="Display Name" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
            <TextField label="Base URL" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} fullWidth />
            <TextField
              label={editingId ? 'New API Key (leave blank to keep existing)' : 'API Key'}
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              fullWidth
            />
            <Grid container spacing={1.5}>
              <Grid item xs={6}>
                <TextField label="Text Model ID" value={modelId} onChange={(e) => setModelId(e.target.value)} fullWidth />
              </Grid>
              <Grid item xs={6}>
                <TextField label="Vision Model ID (optional)" value={visionModelId} onChange={(e) => setVisionModelId(e.target.value)} fullWidth />
              </Grid>
            </Grid>
            <Grid container spacing={1.5}>
              <Grid item xs={4}>
                <TextField label="Temperature" type="number" inputProps={{ step: 0.1, min: 0, max: 2 }} value={temperature} onChange={(e) => setTemperature(Number(e.target.value))} fullWidth />
              </Grid>
              <Grid item xs={4}>
                <TextField label="Max Tokens" type="number" value={maxTokens} onChange={(e) => setMaxTokens(Number(e.target.value))} fullWidth />
              </Grid>
              <Grid item xs={4}>
                <TextField label="Scan Token Cap" type="number" value={scanTokenLimit} onChange={(e) => setScanTokenLimit(Number(e.target.value))} fullWidth />
              </Grid>
            </Grid>
            <Stack direction="row" spacing={2} flexWrap="wrap">
              <FormControlLabel control={<Checkbox checked={supportsVision} onChange={(e) => setSupportsVision(e.target.checked)} />} label="Supports vision" />
              <FormControlLabel control={<Checkbox checked={supportsStructured} onChange={(e) => setSupportsStructured(e.target.checked)} />} label="Structured JSON" />
              <FormControlLabel control={<Checkbox checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />} label="Set default" />
            </Stack>
            <Stack direction="row" justifyContent="flex-end" spacing={1}>
              <Button onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button variant="contained" startIcon={<Check size={15} />} onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                Save Provider
              </Button>
            </Stack>
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
