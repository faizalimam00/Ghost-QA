import { Box, Typography } from '@mui/material';

export function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, { color: string; bg: string; label: string }> = {
    critical: { color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)', label: 'Critical' },
    high: { color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.12)', label: 'High' },
    medium: { color: '#EAB308', bg: 'rgba(234, 179, 8, 0.10)', label: 'Medium' },
    low: { color: '#A1A1AA', bg: 'rgba(161, 161, 170, 0.10)', label: 'Low' },
  };
  const cfg = map[severity] || map.medium;
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1,
        py: 0.25,
        borderRadius: '4px',
        bgcolor: cfg.bg,
        border: `1px solid ${cfg.color}33`,
      }}
    >
      <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: cfg.color }} />
      <Typography sx={{ fontSize: '0.72rem', fontWeight: 600, color: cfg.color, lineHeight: 1.4 }}>
        {cfg.label}
      </Typography>
    </Box>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { color: string; label: string }> = {
    queued: { color: '#A1A1AA', label: 'Queued' },
    running: { color: '#C7F36B', label: 'Running' },
    completed: { color: '#22C55E', label: 'Completed' },
    failed: { color: '#EF4444', label: 'Failed' },
    cancelled: { color: '#F59E0B', label: 'Cancelled' },
    open: { color: '#EF4444', label: 'Open' },
    fixed: { color: '#22C55E', label: 'Fixed' },
    false_positive: { color: '#A1A1AA', label: 'False positive' },
    accepted_risk: { color: '#F59E0B', label: 'Accepted risk' },
    ignored: { color: '#71717A', label: 'Ignored' },
  };
  const cfg = map[status] || { color: '#A1A1AA', label: status };
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.65,
        px: 1,
        py: 0.25,
        borderRadius: '4px',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: cfg.color }} />
      <Typography sx={{ fontSize: '0.72rem', fontWeight: 500, color: 'text.primary' }}>
        {cfg.label}
      </Typography>
    </Box>
  );
}

export function ScoreDisplay({ score }: { score: number | null }) {
  if (score === null || score === undefined) {
    return (
      <Typography className="tabular mono" sx={{ fontSize: '0.85rem', color: 'text.secondary' }}>
        —
      </Typography>
    );
  }
  const color = score >= 85 ? 'success.main' : score >= 60 ? 'warning.main' : 'error.main';
  return (
    <Typography className="tabular mono" sx={{ fontSize: '0.9rem', fontWeight: 700, color }}>
      {score.toFixed(0)}
      <Box component="span" sx={{ fontSize: '0.72rem', color: 'text.secondary', fontWeight: 400 }}>
        /100
      </Box>
    </Typography>
  );
}
