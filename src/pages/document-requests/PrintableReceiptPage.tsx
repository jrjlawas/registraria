import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Box,
  Button,
  Divider,
  Grid,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { useSettings } from '@/contexts/SettingsContext';
import { fetchDocumentRequestById } from '@/services/documentRequests/documentRequestService';
import type { DocumentRequest } from '@/types';
import { LoadingScreen } from '@/components/common/LoadingScreen';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';
import { buildPublicTrackingUrl, formatDate } from '@/utils';

export const PrintableReceiptPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [request, setRequest] = useState<DocumentRequest | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    fetchDocumentRequestById(id)
      .then(setRequest)
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingScreen message="Preparing printable receipt..." />;
  if (!request) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6">Request not found.</Typography>
        <Button onClick={() => navigate('/document-requests')}>Back</Button>
      </Box>
    );
  }

  const trackingUrl = buildPublicTrackingUrl(request.trackingToken);

  return (
    <Box>
      <Stack
        direction="row"
        justifyContent="space-between"
        className="no-print"
        sx={{ mb: 3 }}
      >
        <Button
          variant="outlined"
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate(`/document-requests/${request.id}`)}
        >
          Back to Request
        </Button>
        <Button
          variant="contained"
          startIcon={<PrintOutlinedIcon />}
          onClick={() => window.print()}
        >
          Print Request Receipt (A4)
        </Button>
      </Stack>

      <Paper
        className="print-page"
        sx={{
          maxWidth: 794,
          mx: 'auto',
          p: { xs: 3, sm: 5 },
          bgcolor: '#FFFFFF',
          color: '#111827',
        }}
      >
        <Stack
          direction="row"
          spacing={2.5}
          alignItems="center"
          sx={{ pb: 2.5, borderBottom: `3px solid ${settings.primaryColor}` }}
        >
          <SchoolBrandLogo size={64} />
          <Box sx={{ flex: 1 }}>
            <Typography variant="h5" fontWeight={700} color="#111827">
              {settings.schoolName}
            </Typography>
            <Typography variant="subtitle1" fontWeight={600} color={settings.primaryColor}>
              {settings.registrarOfficeName}
            </Typography>
            <Typography variant="caption" color="#4B5563" display="block">
              {settings.schoolAddress}
              {settings.contactNumber ? ` • ${settings.contactNumber}` : ''}
              {settings.officialEmail ? ` • ${settings.officialEmail}` : ''}
            </Typography>
          </Box>
          {settings.secondaryLogoUrl && (
            <SchoolBrandLogo size={56} variant="secondary" />
          )}
        </Stack>

        <Box sx={{ textAlign: 'center', my: 3 }}>
          <Typography variant="h6" fontWeight={700} letterSpacing="0.06em">
            DOCUMENT REQUEST RECEIPT
          </Typography>
          <Typography variant="body2" color="#4B5563">
            Official Claim Stub &amp; Request Tracking Slip
          </Typography>
        </Box>

        <Grid container spacing={3} alignItems="center">
          <Grid item xs={12} sm={8}>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <Typography variant="caption" color="#6B7280">
                  Request Reference Number
                </Typography>
                <Typography variant="h6" fontWeight={700} color={settings.primaryColor}>
                  {request.requestReferenceNumber}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" color="#6B7280">
                  Request Date
                </Typography>
                <Typography variant="body1" fontWeight={600}>
                  {formatDate(request.requestDate)}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" color="#6B7280">
                  Student Name
                </Typography>
                <Typography variant="body1" fontWeight={600}>
                  {request.studentSnapshot?.fullName || request.studentName}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" color="#6B7280">
                  Student ID
                </Typography>
                <Typography variant="body1" fontWeight={600}>
                  {request.studentId}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" color="#6B7280">
                  Requested Document Type
                </Typography>
                <Typography variant="body1" fontWeight={600}>
                  {request.documentTypeNameSnapshot}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" color="#6B7280">
                  Status
                </Typography>
                <Typography variant="body1" fontWeight={600}>
                  {request.requestStatusNameSnapshot}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" color="#6B7280">
                  Number of Copies
                </Typography>
                <Typography variant="body2">{request.copies}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" color="#6B7280">
                  Expected Completion Date
                </Typography>
                <Typography variant="body2">
                  {formatDate(request.expectedCompletionDate)}
                </Typography>
              </Grid>
            </Grid>
          </Grid>

          <Grid item xs={12} sm={4} sx={{ textAlign: 'center' }}>
            <Box
              sx={{
                p: 1.5,
                border: '1px solid #D1D5DB',
                borderRadius: 2,
                display: 'inline-block',
                bgcolor: '#FFFFFF',
              }}
            >
              <QRCodeCanvas value={trackingUrl} size={156} level="M" includeMargin />
            </Box>
            <Typography variant="caption" display="block" color="#4B5563" sx={{ mt: 1 }}>
              Scan to Track Status
            </Typography>
          </Grid>
        </Grid>

        <Divider sx={{ my: 3 }} />

        <Box
          sx={{
            p: 2,
            bgcolor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: 2,
            mb: 3,
          }}
        >
          <Typography variant="subtitle2" fontWeight={700} gutterBottom>
            Student Instructions
          </Typography>
          <Typography variant="body2" color="#334155" sx={{ mb: 1 }}>
            Scan the QR Code to monitor the current status of your document request. You
            may check whether your requested document is ready for release without
            logging in.
          </Typography>
          <Typography
            variant="caption"
            color="#475569"
            sx={{ wordBreak: 'break-all', fontFamily: 'monospace' }}
          >
            Tracking URL: {trackingUrl}
          </Typography>
        </Box>

        <Grid container spacing={4} sx={{ mt: 2 }}>
          <Grid item xs={6}>
            <Box sx={{ borderTop: '1px solid #9CA3AF', pt: 1, textAlign: 'center' }}>
              <Typography variant="caption" color="#4B5563">
                Processed By: {request.createdByName}
              </Typography>
            </Box>
          </Grid>
          <Grid item xs={6}>
            <Box sx={{ borderTop: '1px solid #9CA3AF', pt: 1, textAlign: 'center' }}>
              <Typography variant="caption" color="#4B5563">
                Student / Representative Signature &amp; Date
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Paper>
    </Box>
  );
};
