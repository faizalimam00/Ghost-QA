
import { Component, Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, CssBaseline, LinearProgress, ThemeProvider, Typography } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';


import { apiRequest } from './services/api';
import { useAppStore } from './stores/appStore';
import { createGhostTheme } from './theme/theme';
import type { User } from './types/api';

import {LandingPage, PricingPage} from './pages/LandingPage';
const AdminPage=lazy(()=>import('./pages/AdminPage').then(m=>({default:m.AdminPage})));
const LoginPage=lazy(()=>import('./pages/AuthPages').then(m=>({default:m.LoginPage})));
const RegisterPage=lazy(()=>import('./pages/AuthPages').then(m=>({default:m.RegisterPage})));
const PrivacyPage=lazy(()=>import("./pages/PrivacyPage").then(m=>({default:m.PrivacyPage})));
const RobotsPage=lazy(()=>import('./pages/RobotsPage').then(m=>({default:m.RobotsPage})));
function RouteTitle(){
 const {pathname,hash}=useLocation();
 useEffect(()=>{
  const names:Record<string,string>={'/':'Visual QA & technical SEO','/pricing':'Pricing','/docs':'Scanning guides','/api-reference':'API reference','/robots':'robots.txt generator','/login':'Sign in','/register':'Create account','/app':'Workspace','/app/scans':'Scan history','/app/projects':'Projects','/app/seo':'SEO & discovery','/app/privacy':'Privacy policy generator'};
  document.title=(names[pathname]||names[pathname.slice(4)]||(pathname.startsWith('/app/scans/')?'Scan report':'Workspace'))+' · GhostQA';
  const isPublic=['/','/pricing','/docs','/robots','/api-reference'].includes(pathname);
  const canonical=document.querySelector<HTMLLinkElement>('link[rel=canonical]')||document.createElement('link');
  const robots=document.querySelector<HTMLMetaElement>('meta[name=robots]')||document.createElement('meta');
  if(isPublic){
   robots.remove();canonical.rel='canonical';canonical.href='https://ghostqa.pages.dev'+pathname;document.head.append(canonical);
  }else{
   canonical.remove();robots.name='robots';robots.content='noindex';document.head.append(robots);
  }
  if(!hash)window.scrollTo(0,0);
 },[pathname,hash]);
 return null;
}
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));
const ProjectDetailPage = lazy(() => import('./pages/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage })));
const ScansListPage = lazy(() => import('./pages/ScansListPage').then((m) => ({ default: m.ScansListPage })));
const ScanDetailPage = lazy(() => import('./pages/ScanDetailPage').then((m) => ({ default: m.ScanDetailPage })));
const CloudQaLab = lazy(() => import('./pages/CloudQaLab').then(m => ({default:m.CloudQaLab})));
const TestingLabPage = lazy(() => import('./pages/TestingLabPage').then((m) => ({ default: m.TestingLabPage })));
const SeoPage = lazy(()=>import('./pages/SeoPage').then(m=>({default:m.SeoPage})));
const SecurityPage = lazy(()=>import('./pages/SecurityPage').then(m=>({default:m.SecurityPage})));
const AIStudioPage = lazy(()=>import('./pages/AIStudioPage').then(m=>({default:m.AIStudioPage})));
const AISettingsPage = lazy(() => import('./pages/AISettingsPage').then((m) => ({ default: m.AISettingsPage })));
const CloudAiPage = lazy(() => import('./pages/CloudAiPage').then(m => ({ default: m.CloudAiPage })));
const ApiReferencePage = lazy(() => import('./pages/ApiReferencePage').then(m => ({ default: m.ApiReferencePage })));
const DocsPage = lazy(() => import('./pages/DocsPage').then((m) => ({ default: m.DocsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

class AppErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 4, textAlign: 'center' }}>
          <Box>
            <Typography variant="h5" sx={{ mb: 1 }}>
              Something rendered unexpectedly
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Reload the application to recover your workspace state.
            </Typography>
            <Button variant="contained" onClick={() => window.location.reload()}>
              Reload GhostQA
            </Button>
          </Box>
        </Box>
      );
    }
    return this.props.children;
  }
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, authChecked } = useAppStore();
  if (!authChecked) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RouteFallback() {
  return (
    <Box sx={{ p: 4 }}>
      <LinearProgress />
    </Box>
  );
}

export function App() {
  const { themeMode, setUser, setAuthChecked, htmlAudit, setHtmlAudit, setGoogleAuth } = useAppStore();
  const theme = useMemo(() => createGhostTheme(themeMode), [themeMode]);
  const [apiUnavailable, setApiUnavailable] = useState(false);

  useEffect(() => {
    apiRequest<{ authenticated: boolean; user: User | null; capabilities?: { http_audit?: boolean; browser_rendering?: boolean; google_oauth?: boolean; google_only?: boolean } }>('/api/v1/auth/session')
      .then((res) => { setApiUnavailable(false); setHtmlAudit(!!res.capabilities?.http_audit); setGoogleAuth(!!res.capabilities?.google_oauth,!!res.capabilities?.google_only); setUser(res.user); })
      .catch(() => { setApiUnavailable(true); setUser(null); })
      .finally(() => setAuthChecked(true));
  }, [setUser, setAuthChecked, setHtmlAudit, setGoogleAuth]);

  return (
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          {apiUnavailable && <Alert severity="warning" role="status" sx={{ borderRadius: 0 }}>The scanning service is currently unavailable. You can review public documentation, but sign-in and live scans require a connected API.</Alert>}
          <MotionConfig reducedMotion="user">
            <BrowserRouter><RouteTitle/>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/api-reference" element={<ApiReferencePage standalone />} />
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/robots" element={<RobotsPage standalone />} />
                  <Route path="/docs" element={<DocsPage standalone />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route
                    path="/app"
                    element={
                      <ProtectedRoute>
                        <AppLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<DashboardPage />} />
                    <Route path="admin" element={<AdminPage />} />
                    <Route path="projects" element={<ProjectsPage />} />
                    <Route path="projects/:projectId" element={<ProjectDetailPage />} />
                    <Route path="scans" element={<ScansListPage />} />
                    <Route path="scans/:scanId" element={<ScanDetailPage />} />
                    <Route path="lab" element={htmlAudit?<CloudQaLab />:<TestingLabPage />} />
                    <Route path="ai" element={htmlAudit?<CloudAiPage/>:<Navigate to="/app/settings/ai" replace/>} />
                    <Route path="seo" element={<SeoPage />} />
                    <Route path="security" element={<SecurityPage />} />
                    <Route path="ai-studio" element={<AIStudioPage />} />
                    <Route path="robots" element={<RobotsPage />} />
                    <Route path="privacy" element={<PrivacyPage />} />
                    <Route path="api-reference" element={<ApiReferencePage />} />
                    <Route path="docs" element={<DocsPage />} />
                    <Route path="settings/ai" element={htmlAudit?<Navigate to="/app" replace/>:<AISettingsPage />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </MotionConfig>
        </ThemeProvider>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}

export default App;
