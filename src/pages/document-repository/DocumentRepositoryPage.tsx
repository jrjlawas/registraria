import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  createRepositoryDocument,
  deleteRepositoryDocument,
  fetchDocumentsPage,
  fetchStorageLocations,
  updateRepositoryDocument,
  type RepositoryDocumentInput,
} from '@/services/documents/documentService';
import type { PageCursor } from '@/services/firebase/pagination';
import { fetchStudents } from '@/services/students/studentService';
import { fetchDocumentTypes } from '@/services/documentTypes/documentTypeService';
import { ACADEMIC_YEARS, PHYSICAL_AVAILABILITY_STATUSES } from '@/config/constants';
import type {
  DocumentType,
  PhysicalAvailabilityStatus,
  RepositoryDocument,
  StorageLocation,
  Student,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import {
  getAvailabilityColor,
  StatusChip,
} from '@/components/common/StatusChip';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { LoadMoreBar } from '@/components/common/LoadMoreBar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  exportRowsToCsv,
  getReadableErrorMessage,
  isValidHttpUrl,
  openSafeExternalUrl,
} from '@/utils';

export const DocumentRepositoryPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const canCreate = can('documentRepository', 'create');
  const canEdit = can('documentRepository', 'edit');
  const canDelete = can('documentRepository', 'delete');
  const canExport = can('documentRepository', 'export');
  const canPrint = can('documentRepository', 'print');

  const [documents, setDocuments] = useState<RepositoryDocument[]>([]);
  const [cursor, setCursor] = useState<PageCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [docTypeFilter, setDocTypeFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RepositoryDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RepositoryDocument | null>(null);
  const [saving, setSaving] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<RepositoryDocumentInput>({
    studentDocId: '',
    studentId: '',
    studentName: '',
    documentTypeId: '',
    documentTypeName: '',
    documentName: '',
    documentReferenceNumber: '',
    academicYear: '2026-2027',
    documentVersion: 'v1.0',
    externalDocumentUrl: '',
    physicalLocationId: '',
    physicalLocationPath: '',
    physicalReferenceNumber: '',
    availabilityStatus: 'Available',
    remarks: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [page, studs, dts, locs] = await Promise.all([
        fetchDocumentsPage(250, null),
        fetchStudents(),
        fetchDocumentTypes(false),
        fetchStorageLocations(true),
      ]);
      setDocuments(page.items);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
      setStudents(studs);
      setDocTypes(dts);
      setLocations(locs);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchDocumentsPage(250, cursor);
      setDocuments((prev) => [...prev, ...page.items]);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredDocs = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return documents.filter((d) => {
      if (docTypeFilter && d.documentTypeId !== docTypeFilter) return false;
      if (yearFilter && d.academicYear !== yearFilter) return false;
      if (q) {
        return (
          d.studentId.toLowerCase().includes(q) ||
          d.studentName.toLowerCase().includes(q) ||
          d.documentName.toLowerCase().includes(q) ||
          d.documentReferenceNumber.toLowerCase().includes(q) ||
          d.documentTypeName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [documents, debouncedSearch, docTypeFilter, yearFilter]);

  const openCreate = () => {
    setEditing(null);
    setSelectedStudent(null);
    setForm({
      studentDocId: '',
      studentId: '',
      studentName: '',
      documentTypeId: '',
      documentTypeName: '',
      documentName: '',
      documentReferenceNumber: '',
      academicYear: '2026-2027',
      documentVersion: 'v1.0',
      externalDocumentUrl: '',
      physicalLocationId: '',
      physicalLocationPath: '',
      physicalReferenceNumber: '',
      availabilityStatus: 'Available',
      remarks: '',
    });
    setDialogOpen(true);
  };

  const openEdit = (docItem: RepositoryDocument) => {
    setEditing(docItem);
    const matchStudent =
      students.find((s) => s.id === docItem.studentDocId) ?? null;
    setSelectedStudent(matchStudent);
    setForm({
      studentDocId: docItem.studentDocId,
      studentId: docItem.studentId,
      studentName: docItem.studentName,
      requestId: docItem.requestId,
      requestReferenceNumber: docItem.requestReferenceNumber,
      documentTypeId: docItem.documentTypeId,
      documentTypeName: docItem.documentTypeName,
      documentName: docItem.documentName,
      documentReferenceNumber: docItem.documentReferenceNumber,
      academicYear: docItem.academicYear,
      documentVersion: docItem.documentVersion,
      externalDocumentUrl: docItem.externalDocumentUrl,
      physicalLocationId: docItem.physicalLocationId ?? '',
      physicalLocationPath: docItem.physicalLocationPath ?? '',
      physicalReferenceNumber: docItem.physicalReferenceNumber ?? '',
      availabilityStatus: docItem.availabilityStatus,
      remarks: docItem.remarks,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!userProfile) return;
    if (!selectedStudent) {
      enqueueSnackbar('Please select a student.', { variant: 'warning' });
      return;
    }
    if (!form.documentName.trim() || !form.documentReferenceNumber.trim()) {
      enqueueSnackbar('Document Name and Reference Number are required.', {
        variant: 'warning',
      });
      return;
    }
    if (form.externalDocumentUrl.trim() && !isValidHttpUrl(form.externalDocumentUrl)) {
      enqueueSnackbar('External link must be a valid http:// or https:// URL.', {
        variant: 'warning',
      });
      return;
    }

    const dt = docTypes.find((d) => d.id === form.documentTypeId);
    const loc = locations.find((l) => l.id === form.physicalLocationId);

    const payload: RepositoryDocumentInput = {
      ...form,
      studentDocId: selectedStudent.id,
      studentId: selectedStudent.studentId,
      studentName: selectedStudent.fullName,
      documentTypeName: dt?.documentTypeName ?? form.documentTypeName,
      physicalLocationPath: loc?.fullPath ?? form.physicalLocationPath,
    };

    setSaving(true);
    try {
      if (editing) {
        await updateRepositoryDocument(editing.id, payload, editing, userProfile);
        enqueueSnackbar('Repository document updated.', { variant: 'success' });
      } else {
        await createRepositoryDocument(payload, userProfile);
        enqueueSnackbar('Document registered in repository.', { variant: 'success' });
      }
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !userProfile) return;
    try {
      await deleteRepositoryDocument(deleteTarget, userProfile);
      enqueueSnackbar('Document removed from repository.', { variant: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleExport = () => {
    exportRowsToCsv(
      `registraria-repository-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Reference #',
        'Document Name',
        'Document Type',
        'Student ID',
        'Student Name',
        'Academic Year',
        'Version',
        'External Link',
        'Physical Location',
        'Availability',
      ],
      filteredDocs.map((d) => [
        d.documentReferenceNumber,
        d.documentName,
        d.documentTypeName,
        d.studentId,
        d.studentName,
        d.academicYear,
        d.documentVersion,
        d.externalDocumentUrl,
        d.physicalLocationPath ?? '',
        d.availabilityStatus,
      ])
    );
  };

  const columns: GridColDef<RepositoryDocument>[] = [
    {
      field: 'documentReferenceNumber',
      headerName: 'Ref #',
      width: 145,
      renderCell: ({ value }) => (
        <Typography variant="body2" fontWeight={700} color="primary">
          {String(value)}
        </Typography>
      ),
    },
    { field: 'documentName', headerName: 'Document Name', flex: 1.2, minWidth: 180 },
    { field: 'documentTypeName', headerName: 'Type', flex: 1, minWidth: 150 },
    {
      field: 'studentName',
      headerName: 'Student',
      flex: 1.1,
      minWidth: 180,
      valueGetter: (_v, row) => `${row.studentId} — ${row.studentName}`,
    },
    { field: 'academicYear', headerName: 'AY', width: 110 },
    {
      field: 'availabilityStatus',
      headerName: 'Physical Status',
      width: 145,
      renderCell: ({ value }) => (
        <StatusChip
          label={String(value)}
          hexColor={getAvailabilityColor(String(value))}
        />
      ),
    },
    {
      field: 'externalDocumentUrl',
      headerName: 'Digital Link',
      width: 120,
      sortable: false,
      renderCell: ({ value }) =>
        value ? (
          <Button
            size="small"
            endIcon={<OpenInNewIcon sx={{ fontSize: '14px !important' }} />}
            onClick={() => openSafeExternalUrl(String(value))}
          >
            Open
          </Button>
        ) : (
          <Typography variant="caption" color="text.disabled">
            None
          </Typography>
        ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 100,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={0.5}>
          {canEdit && (
            <Tooltip title="Edit">
              <IconButton size="small" onClick={() => openEdit(row)}>
                <EditOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip title="Delete">
              <IconButton
                size="small"
                color="error"
                onClick={() => setDeleteTarget(row)}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      ),
    },
  ];

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Document Repository"
        subtitle="Register external digital document links and track physical filing references per student."
        actions={
          <>
            {canExport && (
              <Button
                variant="outlined"
                startIcon={<FileDownloadOutlinedIcon />}
                onClick={handleExport}
              >
                Export CSV
              </Button>
            )}
            {canPrint && (
              <Button
                variant="outlined"
                startIcon={<PrintOutlinedIcon />}
                onClick={() => window.print()}
              >
                Print Report
              </Button>
            )}
            {canCreate && (
              <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
                Register Document
              </Button>
            )}
          </>
        }
      />

      <Card sx={{ p: 2, mb: 2.5 }} className="no-print">
        <Grid container spacing={2}>
          <Grid item xs={12} md={5}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search by Student ID, Name, Document, or Ref #..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <FormControl fullWidth size="small">
              <InputLabel>Document Type</InputLabel>
              <Select
                label="Document Type"
                value={docTypeFilter}
                onChange={(e) => setDocTypeFilter(e.target.value)}
              >
                <MenuItem value="">All Document Types</MenuItem>
                {docTypes.map((dt) => (
                  <MenuItem key={dt.id} value={dt.id}>
                    {dt.documentTypeName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Academic Year</InputLabel>
              <Select
                label="Academic Year"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
              >
                <MenuItem value="">All Years</MenuItem>
                {ACADEMIC_YEARS.map((y) => (
                  <MenuItem key={y} value={y}>
                    {y}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Card>

      <Card>
        <Box sx={{ height: 580 }}>
          <DataGrid
            rows={filteredDocs}
            columns={columns}
            loading={loading}
            pageSizeOptions={[25, 50, 100]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            disableRowSelectionOnClick
            sx={{ border: 0 }}
          />
        </Box>
        <LoadMoreBar
          loadedCount={documents.length}
          hasMore={hasMore}
          loadingMore={loadingMore}
          onLoadMore={handleLoadMore}
        />
      </Card>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          {editing ? 'Edit Repository Document' : 'Register Document'}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid item xs={12}>
              <Autocomplete
                options={students}
                value={selectedStudent}
                onChange={(_e, val) => setSelectedStudent(val)}
                getOptionLabel={(o) => `${o.studentId} — ${o.fullName}`}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                renderInput={(params) => (
                  <TextField {...params} required label="Student" />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                required
                fullWidth
                label="Document Name"
                value={form.documentName}
                onChange={(e) => setForm({ ...form, documentName: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                required
                fullWidth
                label="Document Reference Number"
                value={form.documentReferenceNumber}
                onChange={(e) =>
                  setForm({ ...form, documentReferenceNumber: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth>
                <InputLabel>Document Type</InputLabel>
                <Select
                  label="Document Type"
                  value={form.documentTypeId}
                  onChange={(e) => setForm({ ...form, documentTypeId: e.target.value })}
                >
                  <MenuItem value="">Unspecified</MenuItem>
                  {docTypes.map((dt) => (
                    <MenuItem key={dt.id} value={dt.id}>
                      {dt.documentTypeName}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth>
                <InputLabel>Academic Year</InputLabel>
                <Select
                  label="Academic Year"
                  value={form.academicYear}
                  onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                >
                  {ACADEMIC_YEARS.map((y) => (
                    <MenuItem key={y} value={y}>
                      {y}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                label="Version"
                value={form.documentVersion}
                onChange={(e) => setForm({ ...form, documentVersion: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="External Document URL (Google Drive, SharePoint, etc.)"
                placeholder="https://drive.google.com/..."
                value={form.externalDocumentUrl}
                onChange={(e) =>
                  setForm({ ...form, externalDocumentUrl: e.target.value })
                }
                helperText="Paste a secure https:// link. Sharing permissions remain managed in your external drive."
              />
            </Grid>
            <Grid item xs={12} sm={5}>
              <FormControl fullWidth>
                <InputLabel>Physical Storage Location</InputLabel>
                <Select
                  label="Physical Storage Location"
                  value={form.physicalLocationId ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, physicalLocationId: e.target.value })
                  }
                >
                  <MenuItem value="">Digital Only / Unassigned</MenuItem>
                  {locations.map((l) => (
                    <MenuItem key={l.id} value={l.id}>
                      {l.fullPath} ({l.locationCode})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={3.5}>
              <TextField
                fullWidth
                label="Physical Folder / Box #"
                value={form.physicalReferenceNumber ?? ''}
                onChange={(e) =>
                  setForm({ ...form, physicalReferenceNumber: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={3.5}>
              <FormControl fullWidth>
                <InputLabel>Availability Status</InputLabel>
                <Select
                  label="Availability Status"
                  value={form.availabilityStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      availabilityStatus: e.target.value as PhysicalAvailabilityStatus,
                    })
                  }
                >
                  {PHYSICAL_AVAILABILITY_STATUSES.map((st) => (
                    <MenuItem key={st} value={st}>
                      {st}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Remarks"
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Document'}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Document Record"
        message={`Remove "${deleteTarget?.documentName}" (${deleteTarget?.documentReferenceNumber}) from the Document Repository?`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};
