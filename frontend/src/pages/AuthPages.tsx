import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  IconButton,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { GhostLogo } from '../components/GhostLogo';
import { apiRequest } from '../services/api';
import { useAppStore } from '../stores/appStore';
import type { User } from '../types/api';

function GoogleSignIn(){
 const {googleOAuth,googleOnly,authChecked}=useAppStore();
 const reason=new URLSearchParams(window.location.search).get('oauth');
 const messages:Record<string,string>={invalid_state:'Your sign-in session expired or was invalid. Please try again.',cancelled:'Google sign-in was cancelled or expired.',provider_error:'Google sign-in could not be completed. Please try again.',exchange_invalid_client:'Google rejected the application credentials. Contact support.',exchange_invalid_grant:'Google rejected or expired the sign-in code. Please retry.',exchange_unauthorized_client:'Google has not authorized this application. Contact support.',exchange_failed:'Google token exchange failed. Please retry.',profile_failed:'Unable to verify your Google profile. Please retry.',account_failed:'Unable to save your GhostQA account. Contact support.',session_failed:'Unable to establish your GhostQA session. Please retry.',unverified:'Google must verify your email before you can sign in.',legacy_account:'An existing password account uses this email. Contact support to securely migrate your existing workspace.'};
 if(!authChecked)return <Typography variant="body2" color="text.secondary">Checking sign-in options…</Typography>;
 if(!googleOAuth&&!googleOnly)return null;
 return <Stack spacing={2} sx={{mb:2.5}}>
  {reason&&<Alert severity="error">{messages[reason]||(/^exchange_http_[0-9]{3}$/.test(reason)?'Google token service returned HTTP '+reason.slice(-3)+'. Please retry.':reason==='exchange_network'?'The server could not connect to Google. Please retry.':reason==='exchange_timeout'?'Google token service timed out. Please retry.':'Unable to complete Google sign-in.')}</Alert>}
  {googleOAuth?<Button component="a" href="/api/v1/auth/google/start" variant="outlined" size="large" fullWidth sx={{textTransform:'none',minHeight:52,borderColor:'divider',color:'text.primary',bgcolor:'background.paper',fontWeight:600}} startIcon={<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.9 6.1-14.9z"/><path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.5-4.6l-6.6-5c-1.8 1.2-4.1 1.9-6.9 1.9-5.4 0-10-3.6-11.6-8.5H5.6v5.2A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.4 27.8a12 12 0 0 1 0-7.6V15H5.6a20 20 0 0 0 0 18z"/><path fill="#EA4335" d="M24 11.7c3.1 0 5.8 1.1 8 3.1l6-5.9A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.6 15l6.8 5.2C14 15.3 18.6 11.7 24 11.7z"/></svg>}>Continue with Google</Button>:<Alert severity="warning">Google sign-in is temporarily unavailable. Please try again later.</Alert>}
  <Stack direction="row" spacing={1} alignItems="center"><ShieldCheck size={16}/><Typography variant="caption" color="text.secondary">Secure sign-in. GhostQA never receives your Google password.</Typography></Stack>
  {googleOnly&&<Typography variant="caption" color="text.secondary">New accounts are created automatically when you sign in.</Typography>}
 </Stack>;
}

function PolicyLinks(){
 return <Typography variant="caption" color="text.secondary" component="div" sx={{textAlign:'center',mt:2,lineHeight:1.7}}>
  <Link href="/privacy-policy" color="inherit">Privacy Policy</Link>{' · '}
  <Link href="/terms-and-conditions" color="inherit">Terms &amp; Conditions</Link>
 </Typography>;
}

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(12, 'Password must be at least 12 characters').max(128),
});

export function LoginPage() {
  const navigate = useNavigate();
  const { setUser, pendingUrl, googleOnly, authChecked } = useAppStore();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setServerError('');
    try {
      const data = await apiRequest<{ user: User }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setUser(data.user);
      navigate(pendingUrl ? '/app?newScan=1' : '/app');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };

  return (
    <Box className="gAuth"><aside><img src="/ghost.svg" alt=""/><strong>Check your work<br/>before launch.</strong><RouterLink to="/docs">Read the scanning guide ↗</RouterLink></aside>
      <Box sx={{ width: '100%', maxWidth: 460, p: { xs: 3, sm: 4 }, borderRadius: '10px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ mb: 3 }}>
          <Box component={RouterLink} to="/" sx={{ textDecoration: 'none', color:'inherit', display: 'inline-block', mb: 2 }}>
            <GhostLogo />
          </Box>
          <Typography variant="h4" sx={{ mb: 0.5 }}>
            Sign in to GhostQA
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Access your scans, visual inspector, and regression diffs.
          </Typography>
        </Box>

        {serverError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {serverError}
          </Alert>
        )}

        <GoogleSignIn/>
        {authChecked&&!googleOnly&&<><Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Stack spacing={2}>
            <TextField
              label="Email address"
              type="email"
              autoComplete="email"
              fullWidth
              error={!!errors.email}
              helperText={errors.email?.message}
              {...register('email')}
            />
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              fullWidth
              error={!!errors.password}
              helperText={errors.password?.message}
              {...register('password')}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      type="button"
                      size="small"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Button type="submit" variant="contained" size="large" fullWidth disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </Stack>
        </Box>

        <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5, textAlign: 'center' }}>
          New to GhostQA?{' '}
          <Link component={RouterLink} to="/register" color="primary">
            Create an account
          </Link>
        </Typography></>}
        <PolicyLinks/>
      </Box>
    </Box>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { setUser, pendingUrl, googleOnly, authChecked } = useAppStore();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    mode: 'onBlur',
  });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setServerError('');
    try {
      const data = await apiRequest<{ user: User }>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setUser(data.user);
      navigate(pendingUrl ? '/app?newScan=1' : '/app');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <Box className="gAuth"><aside><img src="/ghost.svg" alt=""/><strong>Check your work<br/>before launch.</strong><RouterLink to="/docs">Read the scanning guide ↗</RouterLink></aside>
      <Box sx={{ width: '100%', maxWidth: 460, p: { xs: 3, sm: 4 }, borderRadius: '10px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ mb: 3 }}>
          <Box component={RouterLink} to="/" sx={{ textDecoration: 'none', color:'inherit', display: 'inline-block', mb: 2 }}>
            <GhostLogo />
          </Box>
          <Typography variant="h4" sx={{ mb: 0.5 }}>
            Create your GhostQA account
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {pendingUrl ? `Ready to scan ${pendingUrl}` : 'Save projects and compare your website across releases.'}
          </Typography>
        </Box>

        {serverError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {serverError}
          </Alert>
        )}

        <GoogleSignIn/>
        {authChecked&&!googleOnly&&<><Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Stack spacing={2}>
            <TextField
              label="Full name"
              autoComplete="name"
              fullWidth
              error={!!errors.name}
              helperText={errors.name?.message}
              {...register('name')}
            />
            <TextField
              label="Email address"
              type="email"
              autoComplete="email"
              fullWidth
              error={!!errors.email}
              helperText={errors.email?.message}
              {...register('email')}
            />
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              fullWidth
              error={!!errors.password}
              helperText={errors.password?.message || 'Minimum 12 characters'}
              {...register('password')}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      type="button"
                      size="small"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Button type="submit" variant="contained" size="large" fullWidth disabled={isSubmitting}>
              {isSubmitting ? 'Creating account...' : 'Create account'}
            </Button>
          </Stack>
        </Box>

        <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5, textAlign: 'center' }}>
          Already have an account?{' '}
          <Link component={RouterLink} to="/login" color="primary">
            Sign in
          </Link>
        </Typography></>}
        <PolicyLinks/>
      </Box>
    </Box>
  );
}
