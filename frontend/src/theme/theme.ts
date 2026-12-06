import { createTheme, Theme } from '@mui/material/styles';

export type ThemeMode = 'dark' | 'light';

export const DESIGN_TOKENS = {
  dark: {
    bg: '#0C0C0E',
    sidebar: '#101013',
    surface: '#151518',
    elevated: '#1D1D21',
    border: '#2A2A30',
    textPrimary: '#F5F5F7',
    textSecondary: '#A1A1AA',
    accent: '#C7F36B',
    accentText: '#0C0C0E',
    success: '#22C55E',
    warning: '#F59E0B',
    critical: '#EF4444',
  },
  light: {
    bg: '#F7F7F5',
    sidebar: '#F1F1EE',
    surface: '#FFFFFF',
    elevated: '#FFFFFF',
    border: '#E4E4E7',
    textPrimary: '#18181B',
    textSecondary: '#71717A',
    accent: '#496C16',
    accentText: '#FFFFFF',
    success: '#16A34A',
    warning: '#D97706',
    critical: '#DC2626',
  },
};

export function createGhostTheme(mode: ThemeMode): Theme {
  const t = DESIGN_TOKENS[mode];

  return createTheme({
    palette: {
      mode,
      primary: {
        main: t.accent,
        contrastText: t.accentText,
      },
      secondary: {
        main: t.textSecondary,
      },
      background: {
        default: t.bg,
        paper: t.surface,
      },
      text: {
        primary: t.textPrimary,
        secondary: t.textSecondary,
      },
      divider: t.border,
      success: { main: t.success },
      warning: { main: t.warning },
      error: { main: t.critical },
    },
    shape: {
      borderRadius: 6,
    },
    typography: {
      fontFamily: `'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`,
      h1: {
        fontFamily: `'Manrope', 'Geist', sans-serif`,
        fontWeight: 800,
        letterSpacing: '-0.03em',
      },
      h2: {
        fontFamily: `'Manrope', 'Geist', sans-serif`,
        fontWeight: 700,
        letterSpacing: '-0.025em',
      },
      h3: {
        fontFamily: `'Manrope', 'Geist', sans-serif`,
        fontWeight: 700,
        letterSpacing: '-0.02em',
      },
      h4: {
        fontFamily: `'Manrope', 'Geist', sans-serif`,
        fontWeight: 700,
        letterSpacing: '-0.015em',
      },
      h5: { fontWeight: 600, letterSpacing: '-0.01em' },
      h6: { fontWeight: 600, letterSpacing: '-0.01em' },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: t.bg,
            color: t.textPrimary,
            fontFeatureSettings: '"cv02", "cv03", "cv04", "cv11"',
            WebkitFontSmoothing: 'antialiased',
          },
          ':root': {
            colorScheme: mode,
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
          disableRipple: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 6,
            fontSize: '0.875rem',
            padding: '7px 14px',
            minHeight: 38,
            transition: 'background-color 140ms ease, border-color 140ms ease, color 140ms ease',
          },
          containedPrimary: {
            backgroundColor: t.accent,
            color: t.accentText,
            '&:hover': {
              backgroundColor: mode === 'dark' ? '#D6FA86' : '#3C5912',
            },
          },
          outlined: {
            borderColor: t.border,
            color: t.textPrimary,
            '&:hover': {
              borderColor: t.textSecondary,
              backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
            },
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            backgroundColor: t.surface,
            border: `1px solid ${t.border}`,
            borderRadius: 8,
          },
        },
      },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            backgroundColor: t.surface,
            border: `1px solid ${t.border}`,
            borderRadius: 8,
          },
        },
      },
      MuiTextField: {
        defaultProps: { size: 'small', variant: 'outlined' },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            backgroundColor: mode === 'dark' ? '#101013' : '#FFFFFF',
            '& fieldset': { borderColor: t.border },
            '&:hover fieldset': { borderColor: t.textSecondary },
            '&.Mui-focused fieldset': { borderColor: t.accent, borderWidth: 1.5 },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 4,
            fontWeight: 500,
            fontSize: '0.75rem',
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundColor: t.elevated,
            border: `1px solid ${t.border}`,
            borderRadius: 10,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottom: `1px solid ${t.border}`,
          },
        },
      },
    },
  });
}
