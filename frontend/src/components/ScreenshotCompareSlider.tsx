import { useEffect, useState } from 'react';
import { Box, Slider, Stack, Typography } from '@mui/material';
import { fetchAuthenticatedImageUrl } from '../services/api';

interface Props {
  baselineUrl: string;
  currentUrl: string;
  label?: string;
}

export function ScreenshotCompareSlider({ baselineUrl, currentUrl, label }: Props) {
  const [pos, setPos] = useState<number>(50);
  const [baseImg, setBaseImg] = useState('');
  const [currImg, setCurrImg] = useState('');

  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    Promise.all([
      fetchAuthenticatedImageUrl(baselineUrl),
      fetchAuthenticatedImageUrl(currentUrl),
    ])
      .then(([b, c]) => {
        if (!active) {
          URL.revokeObjectURL(b);
          URL.revokeObjectURL(c);
          return;
        }
        urls.push(b, c);
        setBaseImg(b);
        setCurrImg(c);
      })
      .catch(() => {});

    return () => {
      active = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [baselineUrl, currentUrl]);

  if (!baseImg || !currImg) {
    return (
      <Box sx={{ p: 4, textAlign: 'center', border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
        <Typography variant="body2" color="text.secondary">
          Loading comparison screenshots...
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="caption" color="text.secondary" className="mono">
          Before (Baseline) vs After (Current){label ? ` · ${label}` : ''}
        </Typography>
        <Typography variant="caption" color="text.secondary" className="mono tabular">
          Split {pos}%
        </Typography>
      </Stack>

      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '8px',
          border: '1px solid',
          borderColor: 'divider',
          userSelect: 'none',
        }}
      >
        <Box component="img" src={currImg} alt="Current scan capture" sx={{ width: '100%', display: 'block' }} />
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            width: `${pos}%`,
            overflow: 'hidden',
            borderRight: '2px solid',
            borderColor: 'primary.main',
          }}
        >
          <Box
            component="img"
            src={baseImg}
            alt="Baseline scan capture"
            sx={{ width: `${10000 / Math.max(pos, 1)}%`, maxWidth: 'none', display: 'block' }}
          />
        </Box>
      </Box>

      <Slider
        aria-label="Before and after comparison split"
        value={pos}
        min={5}
        max={95}
        onChange={(_, val) => setPos(val as number)}
        sx={{ mt: 1 }}
      />
    </Box>
  );
}
