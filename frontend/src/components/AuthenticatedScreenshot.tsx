import { useEffect, useState } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import { fetchAuthenticatedImageUrl } from '../services/api';
import type { IssueItem } from '../types/api';

interface Props {
  imageUrl: string;
  alt: string;
  issues?: IssueItem[];
  selectedIssueId?: string | null;
  onSelectIssue?: (issue: IssueItem) => void;
  zoom?: number;
}

export function AuthenticatedScreenshot({
  imageUrl,
  alt,
  issues = [],
  selectedIssueId,
  onSelectIssue,
  zoom = 1,
}: Props) {
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let created = '';
    setLoading(true);
    setError(false);

    fetchAuthenticatedImageUrl(imageUrl)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        created = url;
        setBlobUrl(url);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [imageUrl]);

  if (loading) {
    return (
      <Box sx={{ minHeight: 320, display: 'grid', placeItems: 'center' }}>
        <CircularProgress size={24} />
      </Box>
    );
  }

  if (error || !blobUrl) {
    return (
      <Box sx={{ minHeight: 240, display: 'grid', placeItems: 'center', p: 3 }}>
        <Typography color="text.secondary" variant="body2">
          Screenshot preview unavailable.
        </Typography>
      </Box>
    );
  }

  const annotated = issues.filter((i) => i.bounding_box && i.bounding_box.norm_w > 0);

  return (
    <Box
      sx={{
        position: 'relative',
        display: 'inline-block',
        width: `${zoom * 100}%`,
        maxWidth: zoom === 1 ? '100%' : 'none',
        borderRadius: '6px',
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: '#09090B',
      }}
    >
      <Box
        component="img"
        src={blobUrl}
        alt={alt}
        sx={{ display: 'block', width: '100%', height: 'auto', userSelect: 'none' }}
      />

      {annotated.map((issue, idx) => {
        const box = issue.bounding_box!;
        const isSelected = issue.id === selectedIssueId;
        const sevColor =
          issue.severity === 'critical'
            ? '#EF4444'
            : issue.severity === 'high'
            ? '#F59E0B'
            : '#C7F36B';

        return (
          <Box
            key={issue.id}
            onClick={() => onSelectIssue?.(issue)}
            role="button"
            tabIndex={0}
            aria-label={`Issue ${idx + 1}: ${issue.title}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectIssue?.(issue);
              }
            }}
            sx={{
              position: 'absolute',
              left: `${box.norm_x * 100}%`,
              top: `${box.norm_y * 100}%`,
              width: `${Math.max(box.norm_w * 100, 1.5)}%`,
              height: `${Math.max(box.norm_h * 100, 1.5)}%`,
              border: isSelected ? `2.5px solid ${sevColor}` : `1.5px solid ${sevColor}`,
              bgcolor: isSelected ? `${sevColor}28` : `${sevColor}0C`,
              opacity: selectedIssueId && !isSelected ? 0.55 : 1,
              cursor: 'pointer',
              transition: 'all 140ms ease',
              zIndex: isSelected ? 5 : 2,
            }}
          >
            <Box
              sx={{
                position: 'absolute',
                top: -11,
                left: -1,
                minWidth: 20,
                height: 20,
                px: 0.5,
                borderRadius: '4px',
                bgcolor: sevColor,
                color: '#0C0C0E',
                fontSize: '0.68rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: `'JetBrains Mono', monospace`,
              }}
            >
              {idx + 1}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
