import { Box, Typography } from '@mui/material';

interface GhostLogoProps {
  compact?: boolean;
}

export function GhostLogo({ compact = false }: GhostLogoProps) {
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25 }}>
      <Box
        sx={{
          width: 28,
          height: 28,
          borderRadius: '6px',
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 9V5.5C4 4.67 4.67 4 5.5 4H9M15 4H18.5C19.33 4 20 4.67 20 5.5V9M20 15V18.5C20 19.33 19.33 20 18.5 20H15M9 20H5.5C4.67 20 4 19.33 4 18.5V15"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="3" fill="currentColor" />
        </svg>
      </Box>
      {!compact && (
        <Typography
          sx={{
            fontFamily: `'Manrope', sans-serif`,
            fontWeight: 800,
            fontSize: '1.05rem',
            letterSpacing: '-0.025em',
            color: 'text.primary',
          }}
        >
          GhostQA
        </Typography>
      )}
    </Box>
  );
}
