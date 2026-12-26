import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Button,
  Divider,
  Grid,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import CheckBoxOutlinedIcon from '@mui/icons-material/CheckBoxOutlined';
import { useSettings } from '@/contexts/SettingsContext';
import {
  fetchDocumentRequestById,
  fetchRequestRequirements,
} from '@/services/documentRequests/documentRequestService';
import type { DocumentRequest, RequestRequirement } from '@/types';
import { LoadingScreen } from '@/components/common/LoadingScreen';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';
import { formatDate } from '@/utils';

export const PrintableChecklistPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [request, setRequest] = useState<DocumentRequest | null>(null);
  const [requirements, setRequirements] = useState<RequestRequirement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    Promise.all([fetchDocumentRequestById(id), fetchRequestRequirements(id)])
      .then(([req, reqs]) => {
        setRequest(req);
        setRequirements(reqs);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingScreen message="Preparing requirements checklist..." />;
  if (!request) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6">Request not found.</Typography>
        <Button onClick={() => navigate('/document-requests')}>Back</Button>
      </Box>
    );
  }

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
          Print Requirements Checklist (A4)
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
          sx={{ pb: 2, borderBottom: `3px solid ${settings.primaryColor}` }}
        >
          <SchoolBrandLogo size={60} />
          <Box sx={{ flex: 1 }}>
            <Typography variant="h5" fontWeight={700} color="#111827">
              {settings.schoolName}
            </Typography>
            <Typography variant="subtitle1" fontWeight={600} color={settings.primaryColor}>
              {settings.registrarOfficeName}
            </Typography>
            <Typography variant="caption" color="#4B5563">
              {settings.schoolAddress}
            </Typography>
          </Box>
        </Stack>

        <Box sx={{ textAlign: 'center', my: 2.5 }}>
          <Typography variant="h6" fontWeight={700} letterSpacing="0.05em">
            DOCUMENT REQUIREMENTS CHECKLIST
          </Typography>
        </Box>

        <Grid container spacing={2} sx={{ mb: 3 }}>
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
              Course / Program
            </Typography>
            <Typography variant="body2" fontWeight={500}>
              {request.studentSnapshot?.programName || '—'}
            </Typography>
          </Grid>
          <Grid item xs={6}>
            <Typography variant="caption" color="#6B7280">
              Requested Document Type
            </Typography>
            <Typography variant="body2" fontWeight={600}>
              {request.documentTypeNameSnapshot}
            </Typography>
          </Grid>
          <Grid item xs={6}>
            <Typography variant="caption" color="#6B7280">
              Request Reference Number
            </Typography>
            <Typography variant="body1" fontWeight={700} color={settings.primaryColor}>
              {request.requestReferenceNumber}
            </Typography>
          </Grid>
          <Grid item xs={6}>
            <Typography variant="caption" color="#6B7280">
              Request Date
            </Typography>
            <Typography variant="body2">{formatDate(request.requestDate)}</Typography>
          </Grid>
        </Grid>

        <TableContainer sx={{ border: '1px solid #CBD5E1', borderRadius: 1, mb: 3 }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: '#F1F5F9' }}>
                <TableCell width={46} align="center">
                  Check
                </TableCell>
                <TableCell>Document</TableCell>
                <TableCell>Requirement</TableCell>
                <TableCell width={95}>Required</TableCell>
                <TableCell width={105}>Status</TableCell>
                <TableCell>Remarks</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {requirements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 3 }}>
                    No requirements configured for this request.
                  </TableCell>
                </TableRow>
              ) : (
                requirements.map((req) => {
                  const isDone =
                    req.requirementStatus === 'Verified' ||
                    req.requirementStatus === 'Waived';
                  return (
                    <TableRow key={req.id}>
                      <TableCell align="center">
                        {isDone ? (
                          <CheckBoxOutlinedIcon fontSize="small" />
                        ) : (
                          <CheckBoxOutlineBlankIcon fontSize="small" />
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" fontWeight={600}>
                          {req.documentTypeNameSnapshot || request.documentTypeNameSnapshot}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {req.requirementNameSnapshot}
                        </Typography>
                        {req.descriptionSnapshot && (
                          <Typography variant="caption" color="#4B5563">
                            {req.descriptionSnapshot}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {req.isMandatorySnapshot ? 'Mandatory' : 'Optional'}
                      </TableCell>
                      <TableCell>{req.requirementStatus}</TableCell>
                      <TableCell>{req.remarks || ''}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <Box
          sx={{
            p: 2,
            border: '1px solid #E2E8F0',
            borderRadius: 1,
            bgcolor: '#F8FAFC',
            mb: 4,
          }}
        >
          <Typography variant="subtitle2" fontWeight={700} gutterBottom>
            Student Acknowledgment
          </Typography>
          <Typography variant="caption" color="#334155">
            I acknowledge the requirements listed above for my document request and
            understand that processing will proceed upon verification of all mandatory
            items.
          </Typography>
        </Box>

        <Divider sx={{ mb: 4 }} />

        <Grid container spacing={4}>
          <Grid item xs={4}>
            <Box sx={{ borderTop: '1px solid #6B7280', pt: 1, textAlign: 'center' }}>
              <Typography variant="caption" color="#4B5563">
                Student Signature
              </Typography>
            </Box>
          </Grid>
          <Grid item xs={4}>
            <Box sx={{ borderTop: '1px solid #6B7280', pt: 1, textAlign: 'center' }}>
              <Typography variant="caption" color="#4B5563">
                Registrar Staff Signature
              </Typography>
            </Box>
          </Grid>
          <Grid item xs={4}>
            <Box sx={{ borderTop: '1px solid #6B7280', pt: 1, textAlign: 'center' }}>
              <Typography variant="caption" color="#4B5563">
                Submission Date
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Paper>
    </Box>
  );
};
