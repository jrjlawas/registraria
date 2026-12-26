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
import ContentCutOutlinedIcon from '@mui/icons-material/ContentCutOutlined';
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
          Print Request Receipt (Half A4)
        </Button>
      </Stack>

      <Paper
        className="print-page"
        sx={{
          maxWidth: 794,
          mx: 'auto',
          p: { xs: 2.5, sm: 3.5 },
          bgcolor: '#FFFFFF',
          color: '#111827',
        }}
      >
        {/* Top Half of A4 (~132mm printable height inside 14mm top margin) */}
        <Box
          className="print-break-inside-avoid"
          sx={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: { sm: '130mm' },
            maxHeight: { sm: '133mm' },
            pb: 1.5,
          }}
        >
          <Box>
            <Stack
              direction="row"
              spacing={2}
              alignItems="center"
              sx={{ pb: 1.25, borderBottom: `2.5px solid ${settings.primaryColor}` }}
            >
              <SchoolBrandLogo size={46} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="subtitle1" fontWeight={700} color="#111827" lineHeight={1.2}>
                  {settings.schoolName}
                </Typography>
                <Typography variant="body2" fontWeight={600} color={settings.primaryColor} lineHeight={1.2}>
                  {settings.registrarOfficeName}
                </Typography>
                <Typography variant="caption" color="#4B5563" display="block" noWrap>
                  {settings.schoolAddress}
                  {settings.contactNumber ? ` • ${settings.contactNumber}` : ''}
                  {settings.officialEmail ? ` • ${settings.officialEmail}` : ''}
                </Typography>
              </Box>
              {settings.secondaryLogoUrl && (
                <SchoolBrandLogo size={42} variant="secondary" />
              )}
            </Stack>

            <Box sx={{ textAlign: 'center', my: 1.25 }}>
              <Typography variant="subtitle1" fontWeight={700} letterSpacing="0.06em" lineHeight={1.2}>
                DOCUMENT REQUEST RECEIPT
              </Typography>
              <Typography variant="caption" color="#4B5563">
                Official Claim Stub &amp; Request Tracking Slip
              </Typography>
            </Box>

            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={8.5}>
                <Grid container spacing={1}>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="#6B7280" display="block" lineHeight={1.1}>
                      Request Reference Number
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700} color={settings.primaryColor}>
                      {request.requestReferenceNumber}
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="#6B7280" display="block" lineHeight={1.1}>
                      Request Date
                    </Typography>
                    <Typography variant="body2" fontWeight={600}>
                      {formatDate(request.requestDate)}
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="#6B7280" display="block" lineHeight={1.1}>
                      Student Name
                    </Typography>
                    <Typography variant="body2" fontWeight={600}>
                      {request.studentSnapshot?.fullName || request.studentName}
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="#6B7280" display="block" lineHeight={1.1}>
                      Student ID
                    </Typography>
                    <Typography variant="body2" fontWeight={600}>
                      {request.studentId}
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="#6B7280" display="block" lineHeight={1.1}>
                      Requested Document(s)
                    </Typography>
                    {request.requestedItems && request.requestedItems.length > 1 ? (
                      <Box>
                        {request.requestedItems.map((item) => (
                          <Typography key={item.itemId} variant="caption" fontWeight={600} display="block" lineHeight={1.25}>
                            • {item.documentTypeNameSnapshot} ({item.copies})
                          </Typography>
                        ))}
                      </Box>
                    ) : (
                      <Typography variant="body2" fontWeight={600}>
                        {request.documentTypeNameSnapshot}
                      </Typography>
                    )}
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="#6B7280" display="block" lineHeight={1.1}>
                      Initial Status
                    </Typography>
                    <Typography variant="body2" fontWeight={600}>
                      {request.requestStatusNameSnapshot}
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="#6B7280" display="block" lineHeight={1.1}>
                      Number of Copies
                    </Typography>
                    <Typography variant="body2">{request.copies}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="#6B7280" display="block" lineHeight={1.1}>
                      Expected Completion Date
                    </Typography>
                    <Typography variant="body2">
                      {formatDate(request.expectedCompletionDate)}
                    </Typography>
                  </Grid>
                </Grid>
              </Grid>

              <Grid item xs={12} sm={3.5} sx={{ textAlign: 'center' }}>
                <Box
                  sx={{
                    p: 1,
                    border: '1px solid #D1D5DB',
                    borderRadius: 1.5,
                    display: 'inline-block',
                    bgcolor: '#FFFFFF',
                  }}
                >
                  <QRCodeCanvas value={trackingUrl} size={116} level="M" includeMargin={false} />
                </Box>
                <Typography variant="caption" display="block" color="#4B5563" sx={{ mt: 0.5, fontSize: 10.5 }}>
                  Scan to Track Status
                </Typography>
              </Grid>
            </Grid>

            <Divider sx={{ my: 1.25 }} />

            <Box
              sx={{
                px: 1.5,
                py: 1,
                bgcolor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 1.5,
              }}
            >
              <Typography variant="caption" fontWeight={700} display="block" color="#1E293B">
                Student Instructions
              </Typography>
              <Typography variant="caption" color="#334155" display="block" lineHeight={1.35}>
                Scan the QR Code to monitor the current status of your document request. You
                may check whether your requested document is ready for release without
                logging in.
              </Typography>
              <Typography
                variant="caption"
                color="#475569"
                sx={{ wordBreak: 'break-all', fontFamily: 'monospace', fontSize: 10 }}
              >
                Tracking URL: {trackingUrl}
              </Typography>
            </Box>
          </Box>

          <Grid container spacing={4} sx={{ mt: 2 }}>
            <Grid item xs={6}>
              <Box sx={{ borderTop: '1px solid #9CA3AF', pt: 0.5, textAlign: 'center' }}>
                <Typography variant="caption" color="#4B5563" fontSize={11}>
                  Processed By: {request.createdByName}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={6}>
              <Box sx={{ borderTop: '1px solid #9CA3AF', pt: 0.5, textAlign: 'center' }}>
                <Typography variant="caption" color="#4B5563" fontSize={11}>
                  Student / Representative Signature &amp; Date
                </Typography>
              </Box>
            </Grid>
          </Grid>
        </Box>

        {/* Dotted Cut Line at Half-A4 Boundary */}
        <Box
          sx={{
            position: 'relative',
            mt: 1,
            pt: 0.5,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <ContentCutOutlinedIcon sx={{ fontSize: 16, color: '#64748B' }} />
          <Box
            sx={{
              flex: 1,
              borderBottom: '2px dotted #64748B',
            }}
          />
          <Typography
            variant="caption"
            sx={{
              color: '#64748B',
              fontSize: 10,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              px: 0.75,
            }}
          >
            Cut along dotted line (Half A4)
          </Typography>
          <Box
            sx={{
              flex: 1,
              borderBottom: '2px dotted #64748B',
            }}
          />
        </Box>
      </Paper>
    </Box>
  );
};
