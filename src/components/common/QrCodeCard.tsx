import React, { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Box, Button, Stack, Typography, Paper } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useSnackbar } from 'notistack';
import { downloadCanvasAsPng, buildPublicTrackingUrl } from '@/utils';

export const QrCodeCard: React.FC<{
  trackingToken: string;
  referenceNumber: string;
  size?: number;
  isActive?: boolean;
  showActions?: boolean;
}> = ({ trackingToken, referenceNumber, size = 180, isActive = true, showActions = true }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { enqueueSnackbar } = useSnackbar();
  const trackingUrl = buildPublicTrackingUrl(trackingToken);

  const handleDownload = () => {
    const canvas = containerRef.current?.querySelector('canvas');
    if (!canvas) {
      enqueueSnackbar('Could not generate QR code image.', { variant: 'error' });
      return;
    }
    downloadCanvasAsPng(canvas, `QR-${referenceNumber}.png`);
    enqueueSnackbar('QR code downloaded as PNG.', { variant: 'success' });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trackingUrl);
      enqueueSnackbar('Public tracking URL copied to clipboard.', { variant: 'success' });
    } catch {
      enqueueSnackbar('Failed to copy URL. Please copy it manually.', { variant: 'warning' });
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2.5, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 1.5, opacity: isActive ? 1 : 0.65 }}>
      <Box ref={containerRef} sx={{ p: 1.5, bgcolor: '#FFFFFF', borderRadius: 2, border: '1px solid #E2E8F0', display: 'inline-flex' }}>
        <QRCodeCanvas value={trackingUrl} size={size} level="M" includeMargin />
      </Box>
      <Box>
        <Typography variant="subtitle2" color="text.primary">{referenceNumber}</Typography>
        <Typography variant="caption" color={isActive ? 'text.secondary' : 'error.main'} sx={{ wordBreak: 'break-all', display: 'block', maxWidth: 280, mt: 0.4 }}>
          {isActive ? trackingUrl : 'Tracking token revoked'}
        </Typography>
      </Box>
      {showActions && isActive && (
        <Stack direction="row" spacing={1} flexWrap="wrap" justifyContent="center" className="no-print">
          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={handleDownload}>Download PNG</Button>
          <Button size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={handleCopy}>Copy URL</Button>
          <Button size="small" variant="text" startIcon={<OpenInNewIcon />} component="a" href={trackingUrl} target="_blank" rel="noopener noreferrer">Open</Button>
        </Stack>
      )}
    </Paper>
  );
};
