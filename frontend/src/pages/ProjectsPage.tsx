import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Grid,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus } from 'lucide-react';
import { Link as RouterLink } from 'react-router-dom';
import { ScoreDisplay, StatusBadge } from '../components/SeverityBadge';
import { apiRequest } from '../services/api';
import type { Project } from '../types/api';

export function ProjectsPage() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiRequest<{ projects: Project[] }>('/api/v1/projects'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({ name, base_url: baseUrl, description }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setOpen(false);
      setName('');
      setBaseUrl('');
      setDescription('');
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create project'),
  });

  const projects = data?.projects || [];

  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Stack direction={{xs:"column",sm:"row"}} justifyContent="space-between" alignItems={{sm:"center"}} spacing={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4">Projects</Typography>
          <Typography variant="body2" color="text.secondary">
            Manage your websites, excluded paths and scan history.
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<FolderPlus size={16} />} onClick={() => setOpen(true)}>
          New Project
        </Button>
      </Stack>

      {isLoading && <LinearProgress sx={{mb:2}}/>}
      {isError && <Alert severity="error" action={<Button onClick={()=>refetch()}>Retry</Button>}>Unable to load projects.</Alert>}
      <Grid container spacing={2}>
        {projects.map((p) => (
          <Grid item xs={12} md={6} key={p.id}>
            <Box
              component={RouterLink}
              to={`/app/projects/${p.id}`}
              sx={{
                display: 'block',
                p: 2.5,
                borderRadius: '8px',
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                textDecoration: 'none',
                color: 'inherit',
                '&:hover': { borderColor: 'text.secondary' },
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 1 }}>
                <Box sx={{ minWidth: 0, pr: 1 }}>
                  <Typography variant="h6">{p.name}</Typography>
                  <Typography noWrap className="mono" variant="caption" color="text.secondary">
                    {p.base_url}
                  </Typography>
                </Box>
                {p.latest_scan?.quality_score != null && <ScoreDisplay score={p.latest_scan.quality_score} />}
              </Stack>
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 1.5 }}>
                {p.latest_scan ? <StatusBadge status={p.latest_scan.status} /> : <Typography variant="caption" color="text.secondary">No scans yet</Typography>}
                {p.auth_profile?.enabled && (
                  <Typography variant="caption" color="primary.main">
                    Auth profile active
                  </Typography>
                )}
              </Stack>
            </Box>
          </Grid>
        ))}
      </Grid>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Website Project</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="Project name" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
            <TextField label="Base URL" placeholder="https://your-site.com" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} fullWidth />
            <TextField label="Notes (optional)" value={description} onChange={(e) => setDescription(e.target.value)} fullWidth multiline minRows={2} />
            <Stack direction="row" justifyContent="flex-end" spacing={1}>
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="contained" onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
                Create Project
              </Button>
            </Stack>
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
