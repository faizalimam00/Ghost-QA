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
import { Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { GhostLogo } from '../components/GhostLogo';
import { apiRequest } from '../services/api';
import { useAppStore } from '../stores/appStore';
import type { User } from '../types/api';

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
  const { setUser, pendingUrl } = useAppStore();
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

        <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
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
        </Typography>
      </Box>
    </Box>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { setUser, pendingUrl } = useAppStore();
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

        <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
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
        </Typography>
      </Box>
    </Box>
  );
}
