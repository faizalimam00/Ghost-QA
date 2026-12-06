import { Box, Chip, Stack, Typography } from '@mui/material';
import { Globe, GitBranch } from 'lucide-react';
import type { IssueItem, ScanPageItem } from '../types/api';

interface WebsiteMapProps {
  pages: ScanPageItem[];
  issues: IssueItem[];
  edges?: Array<{ from: string; to: string; source: string }>;
  onSelectPage?: (pageId: string) => void;
}

export function WebsiteMap({ pages, issues, edges = [], onSelectPage }: WebsiteMapProps) {
  const byDepth = new Map<number, ScanPageItem[]>();
  for (const p of pages) {
    const list = byDepth.get(p.depth) || [];
    list.push(p);
    byDepth.set(p.depth, list);
  }
  const depths = Array.from(byDepth.keys()).sort((a, b) => a - b);

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <GitBranch size={17} />
          <Typography variant="h6">Visual Website Map ({pages.length} Page(s))</Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary" className="mono">
          {edges.length} internal link edge(s) mapped
        </Typography>
      </Stack>

      <Stack spacing={2.5}>
        {depths.map((depth) => {
          const levelPages = byDepth.get(depth) || [];
          return (
            <Box key={depth}>
              <Typography
                variant="caption"
                color="text.secondary"
                className="mono"
                sx={{ display: 'block', mb: 1, textTransform: 'uppercase' }}
              >
                {depth === 0 ? 'Root Entry (Depth 0)' : `Discovered Depth ${depth}`}
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
                  gap: 1.5,
                }}
              >
                {levelPages.map((pg) => {
                  const pgIssues = issues.filter((i) => i.page_id === pg.id);
                  const criticals = pgIssues.filter((i) => i.severity === 'critical' || i.severity === 'high').length;
                  return (
                    <Box
                      key={pg.id}
                      onClick={() => onSelectPage?.(pg.id)}
                      sx={{
                        p: 1.75,
                        borderRadius: '8px',
                        border: '1px solid',
                        borderColor: criticals > 0 ? 'rgba(239, 68, 68, 0.45)' : 'divider',
                        bgcolor: 'background.default',
                        cursor: onSelectPage ? 'pointer' : 'default',
                        '&:hover': onSelectPage ? { borderColor: 'primary.main' } : undefined,
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                          <Globe size={14} />
                          <Chip size="small" label={pg.discovery_source} variant="outlined" />
                        </Stack>
                        <Chip
                          size="small"
                          label={`HTTP ${pg.status_code ?? '—'}`}
                          color={(pg.status_code || 200) >= 400 ? 'error' : 'success'}
                          variant="outlined"
                        />
                      </Stack>
                      <Typography noWrap className="mono" sx={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        {pg.url}
                      </Typography>
                      <Typography noWrap variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                        {pg.title || 'Untitled page'}
                      </Typography>
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <Typography variant="caption" color="text.secondary" className="mono tabular">
                          {pg.load_time_ms ?? 0} ms
                        </Typography>
                        <Typography
                          variant="caption"
                          className="mono tabular"
                          sx={{ color: pgIssues.length > 0 ? 'warning.main' : 'success.main', fontWeight: 600 }}
                        >
                          {pgIssues.length} issue(s)
                        </Typography>
                      </Stack>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}
