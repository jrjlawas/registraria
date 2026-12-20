import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  Grid,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import QrCodeScannerOutlinedIcon from '@mui/icons-material/QrCodeScannerOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import { useSettings } from '@/contexts/SettingsContext';
import { fetchPublicTrackingRecord } from '@/services/tracking/trackingService';
import type { PublicTrackingRecord } from '@/types';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';
import { StatusChip } from '@/components/common/StatusChip';
import { formatDate, formatDateTime } from '@/utils';

export const PublicTrackingPage: React.FC = () => {
  const { trackingToken } = useParams<{ trackingToken: string }>();
  const { settings } = useSettings();

  const [record, setRecord] = useState<PublicTrackingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trackingToken) {
      setError('Invalid tracking link.');
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchPublicTrackingRecord(trackingToken)
      .then((data) => {
        if (!data || !data.isActive) {
          setError(
            'This tracking link is unavailable or has been revoked. Please contact the Registrar\'s Office for assistance.'
          );
          setRecord(null);
        } else {
          setRecord(data);
          setError(null);
        }
      })
      .catch(() => {
        setError(
          'Unable to retrieve tracking status at this moment. Please try again later.'
        );
      })
      .finally(() => setLoading(false));
  }, [trackingToken]);

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: { xs: 2, sm: 3 },
        background: `radial-gradient(circle at top left, ${settings.primaryColor}1A 0%, transparent 45%), #F4F6F9`,
      }}
    >
      <Card
        sx={{
          width: '100%',
          maxWidth: 560,
          borderRadius: 3,
          boxShadow: '0 16px 40px rgba(15,23,42,0.1)',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            height: 6,
            background: `linear-gradient(90deg, ${settings.primaryColor}, ${settings.secondaryColor}, ${settings.accentColor})`,
          }}
        />
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2.5 }}>
            <SchoolBrandLogo size={52} />
            <Box>
              <Typography variant="h6" fontWeight={700} color="text.primary">
                {settings.schoolName}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {settings.registrarOfficeName} • Document Request Tracker
              </Typography>
            </Box>
          </Stack>

          <Divider sx={{ mb: 3 }} />

          {loading ? (
            <Stack alignItems="center" spacing={2} sx={{ py: 5 }}>
              <CircularProgress />
              <Typography variant="body2" color="text.secondary">
                Retrieving request status...
              </Typography>
            </Stack>
          ) : error || !record ? (
            <Stack alignItems="center" textAlign="center" spacing={1.5} sx={{ py: 4 }}>
              <ErrorOutlineIcon color="error" sx={{ fontSize: 48 }} />
              <Typography variant="h6">Tracking Unavailable</Typography>
              <Typography variant="body2" color="text.secondary">
                {error}
              </Typography>
            </Stack>
          ) : (
            <Stack spacing={2.5}>
              {record.isReadyForRelease && (
                <Alert
                  icon={<CheckCircleOutlinedIcon />}
                  severity="success"
                  sx={{ fontWeight: 600 }}
                >
                  Ready for Release — Your requested document is ready for pickup at{' '}
                  {settings.registrarOfficeName}.
                </Alert>
              )}

              <Paper variant="outlined" sx={{ p: 2.5, bgcolor: 'background.default' }}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  justifyContent="space-between"
                  alignItems={{ sm: 'center' }}
                  spacing={1.5}
                >
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Request Reference Number
                    </Typography>
                    <Typography variant="h5" fontWeight={700} color="primary">
                      {record.requestReferenceNumber}
                    </Typography>
                  </Box>
                  <StatusChip
                    label={record.statusName}
                    hexColor={record.statusColor}
                    size="medium"
                  />
                </Stack>
              </Paper>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <Typography variant="caption" color="text.secondary">
                    Requested Document Type
                  </Typography>
                  <Typography variant="body1" fontWeight={600}>
                    {record.documentTypeName}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="caption" color="text.secondary">
                    Request Date
                  </Typography>
                  <Typography variant="body2" fontWeight={500}>
                    {formatDate(record.requestDate)}
                  </Typography>
                </Grid>
                {record.expectedCompletionDate && (
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Expected Completion Date
                    </Typography>
                    <Typography variant="body2" fontWeight={500}>
                      {formatDate(record.expectedCompletionDate)}
                    </Typography>
                  </Grid>
                )}
                <Grid item xs={12} sm={6}>
                  <Typography variant="caption" color="text.secondary">
                    Last Updated
                  </Typography>
                  <Typography variant="body2" fontWeight={500}>
                    {formatDateTime(record.lastUpdatedAt)}
                  </Typography>
                </Grid>
              </Grid>

              {record.studentFacingMessage && (
                <Box
                  sx={{
                    p: 2,
                    borderRadius: 2,
                    bgcolor: 'action.hover',
                    borderLeft: `4px solid ${record.statusColor || settings.primaryColor}`,
                  }}
                >
                  <Typography variant="caption" color="text.secondary" display="block">
                    Status Notice
                  </Typography>
                  <Typography variant="body2" sx={{ mt: 0.4 }}>
                    {record.studentFacingMessage}
                  </Typography>
                </Box>
              )}

              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                justifyContent="center"
                sx={{ pt: 1 }}
              >
                <QrCodeScannerOutlinedIcon fontSize="small" color="disabled" />
                <Typography variant="caption" color="text.disabled">
                  Public status view — personal student details are protected.
                </Typography>
              </Stack>
            </Stack>
          )}
        </CardContent>
      </Card>
    </Box>
  );
};
