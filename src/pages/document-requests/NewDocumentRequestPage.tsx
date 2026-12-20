import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  FormControl,
  Grid,
  InputLabel,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { fetchStudents } from '@/services/students/studentService';
import {
  fetchDocumentTypes,
  fetchRequestStatuses,
  fetchRequirementTemplates,
} from '@/services/documentTypes/documentTypeService';
import { createDocumentRequest } from '@/services/documentRequests/documentRequestService';
import { ACADEMIC_YEARS } from '@/config/constants';
import type {
  DocumentRequest,
  DocumentType,
  RequestStatus,
  RequirementTemplate,
  Student,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import { LoadingScreen } from '@/components/common/LoadingScreen';
import {
  formatDate,
  generateIdempotencyKey,
  getReadableErrorMessage,
} from '@/utils';

export const NewDocumentRequestPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { userProfile } = useAuth();
  const { enqueueSnackbar } = useSnackbar();

  const [students, setStudents] = useState<Student[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [templates, setTemplates] = useState<RequirementTemplate[]>([]);
  const [statuses, setStatuses] = useState<RequestStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [docTypeId, setDocTypeId] = useState('');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [copies, setCopies] = useState(1);
  const [purpose, setPurpose] = useState('');
  const [expectedCompletionDate, setExpectedCompletionDate] = useState('');
  const [internalRemarks, setInternalRemarks] = useState('');
  const [studentFacingMessage, setStudentFacingMessage] = useState('');
  const [idempotencyKey] = useState(() => generateIdempotencyKey());
  const [submitting, setSubmitting] = useState(false);

  const [createdRequest, setCreatedRequest] = useState<DocumentRequest | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [s, dt, tpl, st] = await Promise.all([
        fetchStudents(),
        fetchDocumentTypes(true),
        fetchRequirementTemplates(undefined, true),
        fetchRequestStatuses(true),
      ]);
      setStudents(s);
      setDocTypes(dt);
      setTemplates(tpl);
      setStatuses(st);

      const preselectedId = searchParams.get('studentId');
      if (preselectedId) {
        const match = s.find((item) => item.id === preselectedId);
        if (match) setSelectedStudent(match);
      }
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar, searchParams]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedDocType = useMemo(
    () => docTypes.find((d) => d.id === docTypeId) ?? null,
    [docTypes, docTypeId]
  );

  const matchingTemplates = useMemo(
    () => templates.filter((t) => t.documentTypeId === docTypeId),
    [templates, docTypeId]
  );

  const defaultStatus = useMemo(
    () => statuses.find((s) => s.isDefault) ?? statuses[0] ?? null,
    [statuses]
  );

  useEffect(() => {
    if (selectedDocType) {
      setExpectedCompletionDate(
        format(addDays(new Date(), selectedDocType.processingDays || 5), 'yyyy-MM-dd')
      );
    }
  }, [selectedDocType]);

  const isEligible = useMemo(() => {
    if (!selectedStudent || !selectedDocType) return true;
    if (
      !selectedDocType.allowedStudentStatusIds ||
      selectedDocType.allowedStudentStatusIds.length === 0
    ) {
      return true;
    }
    return selectedDocType.allowedStudentStatusIds.includes(
      selectedStudent.studentStatusId
    );
  }, [selectedStudent, selectedDocType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (!selectedStudent) {
      enqueueSnackbar('Please search and select an existing student.', {
        variant: 'warning',
      });
      return;
    }
    if (!selectedDocType) {
      enqueueSnackbar('Please select a document type.', { variant: 'warning' });
      return;
    }
    if (!defaultStatus) {
      enqueueSnackbar(
        'No active Request Statuses are configured. Please configure Request Statuses first.',
        { variant: 'error' }
      );
      return;
    }
    if (!isEligible) {
      enqueueSnackbar(
        `Students with status "${selectedStudent.studentStatusName}" are not eligible for this document type.`,
        { variant: 'error' }
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await createDocumentRequest(
        {
          student: selectedStudent,
          documentType: selectedDocType,
          initialStatus: defaultStatus,
          academicYear,
          purpose,
          copies,
          expectedCompletionDate,
          internalRemarks,
          studentFacingMessage,
          idempotencyKey,
        },
        userProfile
      );
      setCreatedRequest(result);
      enqueueSnackbar(
        `Request ${result.requestReferenceNumber} created with QR tracking.`,
        { variant: 'success' }
      );
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen message="Loading request form..." />;

  if (createdRequest) {
    return (
      <Box>
        <PageHeader
          title="Request Created Successfully"
          subtitle={`Reference Number: ${createdRequest.requestReferenceNumber}`}
          actions={
            <>
              <Button
                variant="outlined"
                startIcon={<VisibilityOutlinedIcon />}
                onClick={() => navigate(`/document-requests/${createdRequest.id}`)}
              >
                Open Request Details
              </Button>
              <Button
                variant="outlined"
                startIcon={<ChecklistOutlinedIcon />}
                onClick={() =>
                  navigate(`/document-requests/${createdRequest.id}/checklist`)
                }
              >
                Print Checklist
              </Button>
              <Button
                variant="contained"
                startIcon={<ReceiptLongOutlinedIcon />}
                onClick={() =>
                  navigate(`/document-requests/${createdRequest.id}/receipt`)
                }
              >
                Print Request Receipt
              </Button>
            </>
          }
        />

        <Grid container spacing={3}>
          <Grid item xs={12} md={7}>
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
                  <CheckCircleOutlineIcon color="success" fontSize="large" />
                  <Box>
                    <Typography variant="h6">
                      {createdRequest.requestReferenceNumber}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Document request logged and requirements generated automatically.
                    </Typography>
                  </Box>
                </Stack>
                <Divider sx={{ my: 2 }} />
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Student
                    </Typography>
                    <Typography variant="body1" fontWeight={600}>
                      {createdRequest.studentName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      ID: {createdRequest.studentId}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Document Type
                    </Typography>
                    <Typography variant="body1" fontWeight={600}>
                      {createdRequest.documentTypeNameSnapshot}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Copies: {createdRequest.copies}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Request Date
                    </Typography>
                    <Typography variant="body2">
                      {formatDate(createdRequest.requestDate)}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary" display="block">
                      Initial Status
                    </Typography>
                    <StatusChip
                      label={createdRequest.requestStatusNameSnapshot}
                      hexColor={createdRequest.requestStatusColorSnapshot}
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={5}>
            <QrCodeCard
              trackingToken={createdRequest.trackingToken}
              referenceNumber={createdRequest.requestReferenceNumber}
              isActive={createdRequest.trackingActive}
            />
          </Grid>
        </Grid>
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <PageHeader
        title="New Document Request"
        subtitle="Select an existing student from the Master List and configure the requested document."
        actions={
          <Button
            variant="outlined"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate('/document-requests')}
          >
            Back to Requests
          </Button>
        }
      />

      {(!defaultStatus || docTypes.length === 0) && (
        <Alert severity="warning" sx={{ mb: 2.5 }}>
          {docTypes.length === 0
            ? 'No active Document Types found. Please configure Document Types first.'
            : 'No active Request Statuses found. Please configure Request Statuses first.'}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle1" gutterBottom>
                1. Select Existing Student
              </Typography>
              <Autocomplete
                options={students}
                value={selectedStudent}
                onChange={(_e, val) => setSelectedStudent(val)}
                getOptionLabel={(option) =>
                  `${option.studentId} — ${option.fullName} (${option.programCode || option.programName || 'No Program'})`
                }
                isOptionEqualToValue={(opt, val) => opt.id === val.id}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    required
                    label="Search by Student ID or Full Name"
                    placeholder="Type Student ID or name..."
                    helperText="Students must already exist in the Student Master List."
                  />
                )}
              />

              {selectedStudent && (
                <Paper variant="outlined" sx={{ p: 2, mt: 2, bgcolor: 'action.hover' }}>
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={4}>
                      <Typography variant="caption" color="text.secondary">
                        Student ID
                      </Typography>
                      <Typography variant="body2" fontWeight={600}>
                        {selectedStudent.studentId}
                      </Typography>
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <Typography variant="caption" color="text.secondary">
                        Course / Program
                      </Typography>
                      <Typography variant="body2" fontWeight={500}>
                        {selectedStudent.programName || '—'}
                      </Typography>
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <Typography variant="caption" color="text.secondary">
                        Classification
                      </Typography>
                      <Typography variant="body2" fontWeight={600}>
                        {selectedStudent.studentStatusName}
                      </Typography>
                    </Grid>
                  </Grid>
                </Paper>
              )}

              <Divider sx={{ my: 3 }} />

              <Typography variant="subtitle1" gutterBottom>
                2. Document & Request Details
              </Typography>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={8}>
                  <FormControl fullWidth required>
                    <InputLabel>Document Type</InputLabel>
                    <Select
                      label="Document Type"
                      value={docTypeId}
                      onChange={(e) => setDocTypeId(e.target.value)}
                    >
                      {docTypes.map((dt) => (
                        <MenuItem key={dt.id} value={dt.id}>
                          {dt.code} — {dt.documentTypeName}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Copies"
                    inputProps={{ min: 1, max: 20 }}
                    value={copies}
                    onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                  />
                </Grid>

                {!isEligible && (
                  <Grid item xs={12}>
                    <Alert severity="error">
                      Students with status &quot;{selectedStudent?.studentStatusName}&quot;
                      are not eligible to request &quot;{selectedDocType?.documentTypeName}
                      &quot; based on current Document Type rules.
                    </Alert>
                  </Grid>
                )}

                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth>
                    <InputLabel>Academic Year</InputLabel>
                    <Select
                      label="Academic Year"
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                    >
                      {ACADEMIC_YEARS.map((y) => (
                        <MenuItem key={y} value={y}>
                          {y}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    type="date"
                    label="Expected Completion Date"
                    InputLabelProps={{ shrink: true }}
                    value={expectedCompletionDate}
                    onChange={(e) => setExpectedCompletionDate(e.target.value)}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Purpose of Request"
                    placeholder="e.g., Employment, Board Exam, Transfer, Scholarship"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    multiline
                    rows={2}
                    label="Student-Facing Message (Shown on Public QR Tracking)"
                    placeholder="Optional message visible to the student when scanning the QR code"
                    value={studentFacingMessage}
                    onChange={(e) => setStudentFacingMessage(e.target.value)}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    multiline
                    rows={2}
                    label="Internal Remarks (Staff Only — Never shown publicly)"
                    value={internalRemarks}
                    onChange={(e) => setInternalRemarks(e.target.value)}
                  />
                </Grid>
              </Grid>

              <Stack direction="row" justifyContent="flex-end" spacing={1.5} sx={{ mt: 3 }}>
                <Button
                  color="inherit"
                  onClick={() => navigate('/document-requests')}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={
                    submitting ||
                    !selectedStudent ||
                    !selectedDocType ||
                    !defaultStatus ||
                    !isEligible
                  }
                >
                  {submitting
                    ? 'Submitting Request...'
                    : 'Submit Request & Generate QR'}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} lg={4}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle1" gutterBottom>
                Automatic Requirements Preview
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
                These requirements will be snapshotted onto the request upon submission.
              </Typography>
              {!selectedDocType ? (
                <Typography variant="body2" color="text.secondary">
                  Select a document type to preview its configured requirements.
                </Typography>
              ) : matchingTemplates.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No active requirement templates configured for{' '}
                  {selectedDocType.documentTypeName}.
                </Typography>
              ) : (
                <List dense disablePadding>
                  {matchingTemplates.map((t) => (
                    <ListItem key={t.id} disableGutters>
                      <ListItemIcon sx={{ minWidth: 32 }}>
                        <RadioButtonUncheckedIcon fontSize="small" color="action" />
                      </ListItemIcon>
                      <ListItemText
                        primary={t.requirementName}
                        secondary={t.isMandatory ? 'Mandatory' : 'Optional'}
                      />
                    </ListItem>
                  ))}
                </List>
              )}

              {selectedDocType?.processingInstructions && (
                <Alert severity="info" sx={{ mt: 2 }}>
                  <Typography variant="caption" fontWeight={600} display="block">
                    Processing Instructions
                  </Typography>
                  <Typography variant="caption">
                    {selectedDocType.processingInstructions}
                  </Typography>
                </Alert>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};
