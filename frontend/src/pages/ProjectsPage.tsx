import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Paper,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus } from 'lucide-react';
import { Link as RouterLink } from 'react-router-dom';
import { StatusBadge } from '../components/SeverityBadge';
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
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      setOpen(false);
      setName('');
      setBaseUrl('');
      setDescription('');
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create project'),
  });

  const [filter,setFilter]=useState('');
  const projects=(data?.projects||[]).filter(p=>(p.name+' '+p.base_url).toLowerCase().includes(filter.trim().toLowerCase())).sort((a,b)=>(b.latest_scan?.created_at||b.created_at).localeCompare(a.latest_scan?.created_at||a.created_at));

  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Stack direction={{xs:"column",sm:"row"}} justifyContent="space-between" alignItems={{sm:"center"}} spacing={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4">Projects</Typography>
          <Typography variant="body2" color="text.secondary">
            Manage your websites, excluded paths and scan history.
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<FolderPlus size={16} />} onClick={() => {setError('');setOpen(true)}}>
          New Project
        </Button>
      </Stack>

      {isLoading && <LinearProgress sx={{mb:2}}/>}
      {isError && <Alert severity="error" action={<Button onClick={()=>refetch()}>Retry</Button>}>Unable to load projects.</Alert>}
      <Paper sx={{borderRadius:2,overflow:'hidden'}}>
        <Box sx={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:2,p:2,flexWrap:'wrap'}}>
          <Typography fontWeight={600}>Websites · {projects.length}</Typography>
          <TextField size="small" label="Filter projects" value={filter} onChange={e=>setFilter(e.target.value)}/>
        </Box>
        {projects.map(p=><Box key={p.id} sx={{borderTop:1,borderColor:'divider',display:'grid',alignItems:'center',gridTemplateColumns:{xs:'minmax(0,1fr) auto',md:'minmax(0,2fr) 1fr 1fr 116px'},p:2,gap:2,'&:hover':{bgcolor:'action.hover'}}}>
          <Box component={RouterLink} to={'/app/projects/'+p.id} sx={{color:'inherit',textDecoration:'none',minWidth:0,'&:hover':{color:'primary.main'}}}>
            <Typography noWrap fontWeight={600}>{p.name}</Typography><Typography noWrap variant="body2" color="text.secondary">{p.base_url}</Typography></Box>
          <Box>{p.latest_scan?<StatusBadge status={p.latest_scan.status}/>: 'No scans'}</Box>
          <Typography variant="body2" color="text.secondary">{p.latest_scan?new Date(p.latest_scan.created_at).toLocaleString(undefined,{hour:'2-digit',minute:'2-digit',day:'numeric',month:'short',year:'numeric'}):'Awaiting first scan'}</Typography>
          <Button component={RouterLink} to={p.latest_scan?'/app/scans/'+p.latest_scan.id:'/app/projects/'+p.id}>{p.latest_scan?'View report':'Open project'} ↗</Button>
        </Box>)}
        {!isLoading&&!isError&&!projects.length&&<Typography sx={{p:3}}>{filter?'No matching projects.':'Add a website to organize its scans here.'}</Typography>}
      </Paper>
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
