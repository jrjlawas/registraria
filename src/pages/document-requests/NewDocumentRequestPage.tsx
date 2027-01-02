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
  Chip,
  Divider,
  FormControl,
  Grid,
  IconButton,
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
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { fetchStudents } from '@/services/students/studentService';
import {
  fetchDocumentTypes,
  fetchRequestStatuses,
  fetchRequirementTemplates,
  templateAppliesToDocumentType,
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
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import {
  formatDate,
  generateIdempotencyKey,
  getReadableErrorMessage,
} from '@/utils';

interface DraftDocumentItem {
  key: string;
  documentTypeId: string;
  copies: number;
  purpose: string;
}

const createDraftItem = (defaultDocTypeId = ''): DraftDocumentItem => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  documentTypeId: defaultDocTypeId,
  copies: 1,
  purpose: '',
});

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
  const [draftItems, setDraftItems] = useState<DraftDocumentItem[]>([
    createDraftItem(),
  ]);
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [expectedCompletionDate, setExpectedCompletionDate] = useState('');
  const [dateManuallyEdited, setDateManuallyEdited] = useState(false);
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

  const docTypeMap = useMemo(() => {
    const map = new Map<string, DocumentType>();
    for (const dt of docTypes) map.set(dt.id, dt);
    return map;
  }, [docTypes]);

  const defaultStatus = useMemo(
    () => statuses.find((s) => s.isDefault) ?? statuses[0] ?? null,
    [statuses]
  );

  const resolvedItems = useMemo(
    () =>
      draftItems.map((item) => {
        const dt = docTypeMap.get(item.documentTypeId) ?? null;
        const reqs = dt
          ? templates.filter((t) => templateAppliesToDocumentType(t, dt.id))
          : [];
        const eligible =
          !selectedStudent ||
          !dt ||
          !dt.allowedStudentStatusIds ||
          dt.allowedStudentStatusIds.length === 0 ||
          dt.allowedStudentStatusIds.includes(selectedStudent.studentStatusId);
        return { ...item, documentType: dt, requirements: reqs, eligible };
      }),
    [draftItems, docTypeMap, templates, selectedStudent]
  );

  useEffect(() => {
    if (dateManuallyEdited) return;
    const selectedTypes = resolvedItems
      .map((i) => i.documentType)
      .filter((d): d is DocumentType => Boolean(d));
    if (selectedTypes.length === 0) return;
    const maxDays = Math.max(...selectedTypes.map((d) => d.processingDays || 5));
    setExpectedCompletionDate(format(addDays(new Date(), maxDays), 'yyyy-MM-dd'));
  }, [resolvedItems, dateManuallyEdited]);

  const hasIneligibleItem = resolvedItems.some((i) => i.documentType && !i.eligible);
  const allItemsSelected =
    resolvedItems.length > 0 && resolvedItems.every((i) => Boolean(i.documentType));

  const updateItem = (key: string, patch: Partial<DraftDocumentItem>) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item))
    );
  };

  const addItem = () => {
    setDraftItems((prev) => [...prev, createDraftItem()]);
  };

  const removeItem = (key: string) => {
    setDraftItems((prev) =>
      prev.length > 1 ? prev.filter((item) => item.key !== key) : prev
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (!selectedStudent) {
      enqueueSnackbar('Please search and select an existing student.', {
        variant: 'warning',
      });
      return;
    }
    if (!allItemsSelected) {
      enqueueSnackbar('Please select a document type for every requested item.', {
        variant: 'warning',
      });
      return;
    }
    if (!defaultStatus) {
      enqueueSnackbar(
        'No active Request Statuses are configured. Please configure Request Statuses first.',
        { variant: 'error' }
      );
      return;
    }
    if (hasIneligibleItem) {
      enqueueSnackbar(
        `One or more selected documents are not eligible for student status "${selectedStudent.studentStatusName}".`,
        { variant: 'error' }
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await createDocumentRequest(
        {
          student: selectedStudent,
          items: resolvedItems.map((i) => ({
            documentType: i.documentType!,
            copies: i.copies,
            purpose: i.purpose,
          })),
          initialStatus: defaultStatus,
          academicYear,
          expectedCompletionDate,
          internalRemarks,
          studentFacingMessage,
          idempotencyKey,
        },
        userProfile
      );
      setCreatedRequest(result);
      enqueueSnackbar(
        `Request ${result.requestReferenceNumber} created with ${resolvedItems.length} document(s) and QR tracking.`,
        { variant: 'success' }
      );
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <SkeletonLoader variant="form" />;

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
                      Document request logged and per-document requirements generated.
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
                    <Typography variant="caption" color="text.secondary" display="block">
                      Initial Status
                    </Typography>
                    <StatusChip
                      label={createdRequest.requestStatusNameSnapshot}
                      hexColor={createdRequest.requestStatusColorSnapshot}
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.75 }}>
                      Requested Documents ({createdRequest.requestedItems?.length ?? 1})
                    </Typography>
                    <Stack spacing={1}>
                      {(createdRequest.requestedItems ?? [
                        {
                          itemId: 'single',
                          documentTypeId: createdRequest.documentTypeId,
                          documentTypeNameSnapshot: createdRequest.documentTypeNameSnapshot,
                          copies: createdRequest.copies,
                          purpose: createdRequest.purpose,
                        },
                      ]).map((item, idx) => (
                        <Paper key={item.itemId} variant="outlined" sx={{ p: 1.5 }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Typography variant="body2" fontWeight={600}>
                              {idx + 1}. {item.documentTypeNameSnapshot}
                            </Typography>
                            <Chip size="small" label={`${item.copies} cop${item.copies === 1 ? 'y' : 'ies'}`} />
                          </Stack>
                          {item.purpose && (
                            <Typography variant="caption" color="text.secondary">
                              Purpose: {item.purpose}
                            </Typography>
                          )}
                        </Paper>
                      ))}
                    </Stack>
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
                    <Typography variant="caption" color="text.secondary">
                      Expected Completion
                    </Typography>
                    <Typography variant="body2">
                      {formatDate(createdRequest.expectedCompletionDate)}
                    </Typography>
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

  const totalRequirementsCount = resolvedItems.reduce(
    (sum, item) => sum + item.requirements.length,
    0
  );

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <PageHeader
        title="New Document Request"
        subtitle="Create a single request containing one or multiple requested documents, each with its own requirements."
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
          <Stack spacing={3}>
            {/* Step 1: Student */}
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
              </CardContent>
            </Card>

            {/* Step 2: Requested Documents */}
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle1">
                    2. Requested Documents ({draftItems.length})
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Add one or more documents to this request. Each document keeps its own copies, purpose, and requirements.
                  </Typography>
                </Box>

                <Stack spacing={2}>
                  {resolvedItems.map((item, idx) => (
                    <Paper
                      key={item.key}
                      variant="outlined"
                      sx={{ p: 2, bgcolor: 'background.default' }}
                    >
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="center"
                        sx={{ mb: 1.5 }}
                      >
                        <Stack direction="row" spacing={1} alignItems="center">
                          <DescriptionOutlinedIcon fontSize="small" color="primary" />
                          <Typography variant="subtitle2">
                            Document #{idx + 1}
                          </Typography>
                          {item.documentType && (
                            <Chip
                              size="small"
                              label={`${item.requirements.length} requirement${item.requirements.length === 1 ? '' : 's'}`}
                              color="primary"
                              variant="outlined"
                            />
                          )}
                        </Stack>
                        {draftItems.length > 1 && (
                          <Tooltip title="Remove document">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => removeItem(item.key)}
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Stack>

                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={8}>
                          <FormControl fullWidth required size="small">
                            <InputLabel>Document Type</InputLabel>
                            <Select
                              label="Document Type"
                              value={item.documentTypeId}
                              onChange={(e) =>
                                updateItem(item.key, {
                                  documentTypeId: e.target.value,
                                })
                              }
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
                            size="small"
                            type="number"
                            label="Copies"
                            inputProps={{ min: 1, max: 20 }}
                            value={item.copies}
                            onChange={(e) =>
                              updateItem(item.key, {
                                copies: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Purpose for this Document"
                            placeholder="e.g., Employment, Board Exam, Transfer, Scholarship"
                            value={item.purpose}
                            onChange={(e) =>
                              updateItem(item.key, { purpose: e.target.value })
                            }
                          />
                        </Grid>
                        {!item.eligible && item.documentType && (
                          <Grid item xs={12}>
                            <Alert severity="error">
                              Students with status &quot;{selectedStudent?.studentStatusName}
                              &quot; are not eligible to request &quot;
                              {item.documentType.documentTypeName}&quot;.
                            </Alert>
                          </Grid>
                        )}
                      </Grid>
                    </Paper>
                  ))}
                </Stack>

                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={addItem}
                  sx={{ mt: 2, py: 1, borderStyle: 'dashed' }}
                >
                  Add Document
                </Button>
              </CardContent>
            </Card>

            {/* Step 3: Schedule & Remarks */}
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="subtitle1" gutterBottom>
                  3. Schedule &amp; Remarks
                </Typography>
                <Grid container spacing={2}>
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
                      onChange={(e) => {
                        setDateManuallyEdited(true);
                        setExpectedCompletionDate(e.target.value);
                      }}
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
                      !allItemsSelected ||
                      !defaultStatus ||
                      hasIneligibleItem
                    }
                  >
                    {submitting
                      ? 'Submitting Request...'
                      : `Submit Request (${draftItems.length} Document${draftItems.length === 1 ? '' : 's'}) & Generate QR`}
                  </Button>
                </Stack>

                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={addItem}
                  sx={{ mt: 2, py: 1, borderStyle: 'dashed' }}
                >
                  Add Document
                </Button>
              </CardContent>
            </Card>
          </Stack>
        </Grid>

        {/* Right Panel: Per-Document Requirements Preview */}
        <Grid item xs={12} lg={4}>
          <Card sx={{ position: { lg: 'sticky' }, top: { lg: 84 } }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle1" gutterBottom>
                Automatic Requirements Preview
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
                sx={{ mb: 2 }}
              >
                {totalRequirementsCount} total requirement(s) will be generated across{' '}
                {resolvedItems.filter((i) => i.documentType).length} selected document(s).
              </Typography>

              {resolvedItems.every((i) => !i.documentType) ? (
                <Typography variant="body2" color="text.secondary">
                  Select document types on the left to preview their requirements.
                </Typography>
              ) : (
                <Stack spacing={2}>
                  {resolvedItems.map((item, idx) => {
                    if (!item.documentType) return null;
                    return (
                      <Paper key={item.key} variant="outlined" sx={{ p: 1.75 }}>
                        <Typography variant="subtitle2" color="primary" gutterBottom>
                          {idx + 1}. {item.documentType.documentTypeName}
                        </Typography>
                        {item.requirements.length === 0 ? (
                          <Typography variant="caption" color="text.secondary">
                            No active requirement templates configured.
                          </Typography>
                        ) : (
                          <List dense disablePadding>
                            {item.requirements.map((t) => (
                              <ListItem key={`${item.key}-${t.id}`} disableGutters sx={{ py: 0.25 }}>
                                <ListItemIcon sx={{ minWidth: 26 }}>
                                  <RadioButtonUncheckedIcon
                                    sx={{ fontSize: 16 }}
                                    color="action"
                                  />
                                </ListItemIcon>
                                <ListItemText
                                  primary={t.requirementName}
                                  secondary={t.isMandatory ? 'Mandatory' : 'Optional'}
                                  primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                                  secondaryTypographyProps={{ variant: 'caption' }}
                                />
                              </ListItem>
                            ))}
                          </List>
                        )}
                      </Paper>
                    );
                  })}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};
