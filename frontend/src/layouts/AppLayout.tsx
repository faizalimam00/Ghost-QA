import { Fragment, Suspense, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AppBar,
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  LinearProgress,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Activity,
  BookOpen,
  Code2,
  Search,
  Bot,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Sun,
  ShieldCheck,
} from 'lucide-react';
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { useAppStore } from '../stores/appStore';
import { DESIGN_TOKENS } from '../theme/theme';
import { GhostLogo } from '../components/GhostLogo';
import { NewScanDialog } from '../components/NewScanDialog';

const DRAWER_WIDTH = 236;

export function AppLayout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [logoutError,setLogoutError] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, setUser, themeMode, toggleTheme, htmlAudit, googleOAuth, googleOnly } = useAppStore();
  const tokens = DESIGN_TOKENS[themeMode];

  const navItems = [
    { label: 'Dashboard', path: '/app', icon: <LayoutDashboard size={17} strokeWidth={1.6} /> },
    { label: 'Projects', path: '/app/projects', icon: <FolderKanban size={17} strokeWidth={1.6} /> },
    { label: 'Scans', path: '/app/scans', icon: <Activity size={17} strokeWidth={1.6} /> },

    { label: 'Privacy policy generator', path: '/app/privacy', icon: <BookOpen size={17} /> },
    { label: 'Discovery toolkit', path: '/app/robots', icon: <Code2 size={17} /> },
    { label: 'Testing Lab', path: '/app/lab', icon: <FlaskConical size={17} strokeWidth={1.6} /> },
    { label: 'AI Providers', path: '/app/settings/ai', icon: <Bot size={17} strokeWidth={1.6} /> },
    { label: 'AI analysis', path: '/app/ai', icon: <Bot size={17} /> },
    { label: 'API & tokens', path: '/app/api-reference', icon: <Code2 size={17} /> },
    ...(user?.role==='superadmin'?[{label:'Superadmin',path:'/app/admin',icon:<ShieldCheck size={17}/>}]:[]),
    { label: 'Security', path: '/app/security', icon: <ShieldCheck size={17} /> },
    { label: 'SEO & discovery', path: '/app/seo', icon: <Search size={17} /> },
    { label: 'AI Studio', path: '/app/ai-studio', icon: <Bot size={17} strokeWidth={1.6} /> },
    { label: 'Docs & Guides', path: '/app/docs', icon: <BookOpen size={17} strokeWidth={1.6} /> },
  ];

  const handleLogout = async () => {
    try {
      await apiRequest('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      setLogoutError(true); return;
    }
    queryClient.clear();
    setUser(null);
    navigate('/login');
  };

  const sidebarContent = (
    <Box
      sx={{
        height: '100%',overflowY:'auto',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: tokens.sidebar,
        borderRight: `1px solid ${tokens.border}`,
      }}
    >
      <Box sx={{ px: 2.25, py: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box component={RouterLink} to="/" sx={{ textDecoration: 'none', color:'inherit' }}>
          <GhostLogo />
        </Box>
        <IconButton
          size="small"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          sx={{ color: 'text.secondary' }}
        >
          {themeMode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </IconButton>
      </Box>

      <Box sx={{ px: 2, pb: 1.5 }}>
        <Button
          fullWidth
          variant="contained"
          startIcon={<Plus size={16} />}
          onClick={() => {
            setMobileOpen(false);
            setScanModalOpen(true);
          }}
        >
          New Scan
        </Button>
      </Box>

      {googleOAuth&&!googleOnly&&user?.auth_provider==='password'&&<Box sx={{mx:2,mb:1,p:1.5,border:'1px solid',borderColor:'divider',borderRadius:2}}><Typography variant="caption" color="text.secondary">Keep your workspace when Google-only sign-in launches. Connect the same email using Google.</Typography><Button component="a" href="/api/v1/auth/google/start?link=1" size="small" fullWidth sx={{mt:.5}}>Connect Google</Button></Box>}
      <List sx={{ px: 1.25, flex: 1 }}>
        {navItems.filter(item => htmlAudit ? item.path!=="/app/settings/ai" : item.path!=="/app/ai").map((item) => {
          const active =
            item.path === '/app'
              ? location.pathname === '/app'
              : location.pathname === item.path || location.pathname.startsWith(item.path + '/') || (item.path==='/app/ai-studio'&&location.pathname==='/app/settings/ai');
          return (
            <Fragment key={item.path}>
            {['/app','/app/security','/app/api-reference'].includes(item.path)&&<Typography variant="caption" sx={{display:'block',px:1.5,pt:item.path==='/app'?0:2.5,pb:.75,color:'text.secondary',fontWeight:600}}>{item.path==='/app'?'Workspace':item.path==='/app/security'?'Tools':'Resources'}</Typography>}
            <ListItemButton
              aria-current={active ? 'page' : undefined}
              component={RouterLink}
              to={item.path}
              onClick={() => setMobileOpen(false)}
              sx={{
                borderRadius: '6px',
                mb: 0.25,
                py: 0.65,
                px: 1.5,
                bgcolor: active ? (themeMode === 'dark' ? '#1D1D21' : '#FFF0E9') : 'transparent',
                color: active ? 'text.primary' : 'text.secondary',
                '&:hover': {
                  bgcolor: themeMode === 'dark' ? '#19191D' : '#F6F4F0',
                  color: 'text.primary',
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 30, color: active ? 'primary.main' : 'inherit' }}>
                {item.icon}
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{ fontSize: '0.86rem', fontWeight: active ? 600 : 500 }}
              />
            </ListItemButton>
            </Fragment>
          );
        })}
      </List>

      {logoutError&&<Typography role="alert" color="error" sx={{p:2}}>Sign out failed. Please retry.</Typography>}
      <Divider />
      <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
            {user?.name || 'Workspace'}
          </Typography>
          <Typography noWrap sx={{ fontSize: '0.73rem', color: 'text.secondary' }}>
            {user?.email}
          </Typography>
        </Box>
        <IconButton size="small" onClick={handleLogout} aria-label="Sign out" sx={{ color: 'text.secondary' }}>
          <LogOut size={16} />
        </IconButton>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100dvh', bgcolor: 'background.default' }}>
      {isMobile ? (
        <>
          <AppBar
            position="fixed"
            elevation={0}
            sx={{
              bgcolor: tokens.sidebar,
              borderBottom: `1px solid ${tokens.border}`,
              color: 'text.primary',
            }}
          >
            <Toolbar sx={{ justifyContent: 'space-between', minHeight: 56 }}>
              <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
                <Menu size={20} />
              </IconButton>
              <GhostLogo />
              <IconButton onClick={toggleTheme} aria-label="Toggle theme">
                {themeMode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </IconButton>
            </Toolbar>
          </AppBar>
          <Drawer
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            PaperProps={{ sx: { width: DRAWER_WIDTH, border: 'none' } }}
          >
            {sidebarContent}
          </Drawer>
        </>
      ) : (
        <Box sx={{ width: DRAWER_WIDTH, flexShrink: 0, position: 'sticky', top: 0, height: '100dvh' }}>{sidebarContent}</Box>
      )}

      <Box
        component="main"
        id="main-content" className="workMain"
        sx={{
          flex: 1,
          minWidth: 0,
          pt: isMobile ? 9 : 3.5,
          pb: 5,
          px: { xs: 2, sm: 3, md: 4 },
        }}
      >
        {location.pathname!=="/app" && <StackHeader title={navItems.find(n => n.path !== '/app' && location.pathname.startsWith(n.path))?.label || 'Overview'} />}
        <Suspense fallback={<LinearProgress />}>
          <Outlet />
        </Suspense>
      </Box>

      <NewScanDialog open={scanModalOpen} onClose={() => setScanModalOpen(false)} />
    </Box>
  );
}

function StackHeader({ title }: { title: string }) { return <Box sx={{ display: { xs: "none", md: "flex" }, alignItems: "center", justifyContent: "space-between", pb: 2, mb: 3, borderBottom: "1px solid", borderColor: "divider" }}><Typography variant="body2" color="text.secondary">Workspace / {title}</Typography><Button component={RouterLink} to="/app/docs" size="small" startIcon={<BookOpen size={15}/>}>Help center</Button></Box>; }
