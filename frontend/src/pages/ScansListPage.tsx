import {NewScanDialog} from '../components/NewScanDialog';
import {useAppStore} from '../stores/appStore';
import { useMemo, useState } from 'react';
import {
  Alert,
  LinearProgress,
  Box,
  Button,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { ScoreDisplay, StatusBadge } from '../components/SeverityBadge';
import { apiRequest } from '../services/api';
import type { ScanSummary } from '../types/api';

export function ScansListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dialog,show]=useState(false);
  const cloud=useAppStore(s=>s.htmlAudit);
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['scans-list'],
    queryFn: () => apiRequest<{ scans: ScanSummary[] }>('/api/v1/scans'),
    refetchInterval: q => q.state.data?.scans.some(s => ['running','queued'].includes(s.status)) ? 4000 : false,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/v1/scans/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scans-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const scans = useMemo(() => {
    return (data?.scans || []).filter((s) => {
      if (modeFilter !== 'all' && s.mode !== modeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (search.trim() && !s.target_url.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [data?.scans, modeFilter, statusFilter, search]);

  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Stack direction={{xs:"column",sm:"row"}} justifyContent="space-between" alignItems={{sm:"center"}} spacing={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4">Scan History</Typography>
          <Typography variant="body2" color="text.secondary">
            Filter audits by website, mode or status.
          </Typography>
        </Box>
        <Button variant="contained" onClick={()=>show(true)} startIcon={<Plus size={16} />}>
          New Scan
        </Button>
      </Stack>

      {dialog&&<NewScanDialog open onClose={()=>show(false)}/>}
      {isLoading && <LinearProgress sx={{mb:2}}/>}
      {isError && <Alert severity="error" action={<Button onClick={()=>refetch()}>Retry</Button>}>Unable to load scan history.</Alert>}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2.5 }}>
        <TextField
          fullWidth
          label="Filter by website"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: <Search size={14} style={{ marginRight: 8, opacity: 0.6 }} />,
          }}
        />
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <InputLabel>Mode</InputLabel>
          <Select label="Mode" value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
            <MenuItem value="all">All modes</MenuItem>
            <MenuItem value="quick">Quick</MenuItem>
            <MenuItem value="deep">Deep</MenuItem>
            {!cloud&&<MenuItem value="journey">Journey</MenuItem>}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel>Status</InputLabel>
          <Select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <MenuItem value="all">All statuses</MenuItem>
            <MenuItem value="completed">Completed</MenuItem>
            <MenuItem value="running">Running</MenuItem>
            <MenuItem value="queued">Queued</MenuItem>
            <MenuItem value="cancelled">Cancelled</MenuItem>
            <MenuItem value="failed">Failed</MenuItem>
          </Select>
        </FormControl>
      </Stack>

      <Stack spacing={1.25}>
        {deleteMutation.error && <Alert severity="error">{deleteMutation.error.message}</Alert>}
        {!isLoading && !isError && scans.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center', borderRadius: '8px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary">
              No scans match the selected filters.
            </Typography>
          </Box>
        ) : (
          scans.map((s) => (
            <Box
              key={s.id}
              onClick={() => navigate(`/app/scans/${s.id}`)}
              sx={{
                p: 2,
                borderRadius: '8px',
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 2,
                cursor: 'pointer',
                '&:hover': { borderColor: 'text.secondary' },
              }}
            >
              <Box sx={{ minWidth: 0, flex: '1 1 240px',overflowWrap:'anywhere' }}>
                <Typography className="mono" sx={{ fontWeight: 600, fontSize: '0.88rem' }}>
                  <RouterLink style={{color:'inherit',textDecoration:'none'}} to={'/app/scans/'+s.id} onClick={e=>e.stopPropagation()}>{s.target_url}</RouterLink>
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {s.mode.toUpperCase()} · {s.pages_tested} page(s) · {s.checks_completed} checks · {new Date(s.created_at).toLocaleString()}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1.75} alignItems="center">
                <StatusBadge status={s.status} />
                <Typography className="mono tabular" variant="caption" color="text.secondary">
                  {s.status !== "completed" ? "" : s.issues_count+" issues"}
                </Typography>
                {s.quality_score!=null && <ScoreDisplay score={s.quality_score} />}
                {!['queued', 'running'].includes(s.status) && (
                  <IconButton
                    size="small"
                    aria-label="Delete scan"
                    onClick={(e) => {
                      e.stopPropagation();
                      if(window.confirm('Delete this scan and any saved previews?'))deleteMutation.mutate(s.id);
                    }}
                  >
                    <Trash2 size={15} />
                  </IconButton>
                )}
              </Stack>
            </Box>
          ))
        )}
      </Stack>
    </Box>
  );
}
