import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  Checkbox,
  FormControl,
  FormControlLabel,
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
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { fetchDocumentRequestsPage } from '@/services/documentRequests/documentRequestService';
import type { PageCursor } from '@/services/firebase/pagination';
import {
  fetchDocumentTypes,
  fetchRequestStatuses,
} from '@/services/documentTypes/documentTypeService';
import type { DocumentRequest, DocumentType, RequestStatus } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { LoadMoreBar } from '@/components/common/LoadMoreBar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { exportRowsToCsv, formatDate, getReadableErrorMessage } from '@/utils';

export const DocumentRequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { can, getScope, userDepartmentIds } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const canCreate = can('documentRequests', 'create');
  const canExport = can('documentRequests', 'export');
  const canPrint = can('documentRequests', 'print');
  const dataScope = getScope('documentRequests');

  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [cursor, setCursor] = useState<PageCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [statuses, setStatuses] = useState<RequestStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [statusFilter, setStatusFilter] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState('');
  const [quickFilter, setQuickFilter] = useState<'all' | 'my_assigned' | 'unassigned' | 'my_department' | 'pending_approval' | 'overdue' | 'completed'>('all');
  const [showCompletedAndClosed, setShowCompletedAndClosed] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [page, dts, sts] = await Promise.all([
        fetchDocumentRequestsPage(250, null),
        fetchDocumentTypes(false),
        fetchRequestStatuses(false),
      ]);
      setRequests(page.items);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
      setDocTypes(dts);
      setStatuses(sts);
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
      const page = await fetchDocumentRequestsPage(250, cursor);
      setRequests((prev) => [...prev, ...page.items]);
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

  const statusCategoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of statuses) map.set(s.id, s.category);
    return map;
  }, [statuses]);

  const filteredRequests = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const todayIso = new Date().toISOString().slice(0, 10);
    return requests.filter((r) => {
      // RBAC Data Access Scope
      if (dataScope === 'Assigned Records Only' && userProfile) {
        const isMine =
          r.facilitatorUid === userProfile.uid ||
          r.assignedPersonnelUid === userProfile.uid ||
          r.createdBy === userProfile.uid;
        if (!isMine) return false;
      } else if (dataScope === 'Assigned Departments' && userProfile) {
        const inDept =
          (r.assignedDepartmentId && userDepartmentIds.includes(r.assignedDepartmentId)) ||
          r.facilitatorUid === userProfile.uid;
        if (!inDept) return false;
      }

      const category =
        statusCategoryMap.get(r.requestStatusId) ?? r.requestStatusCategorySnapshot;

      if (quickFilter === 'my_assigned' && userProfile) {
        if (r.facilitatorUid !== userProfile.uid && r.assignedPersonnelUid !== userProfile.uid) return false;
      } else if (quickFilter === 'unassigned') {
        if (r.facilitatorUid || r.assignedPersonnelUid) return false;
      } else if (quickFilter === 'my_department') {
        if (!r.assignedDepartmentId || !userDepartmentIds.includes(r.assignedDepartmentId)) return false;
      } else if (quickFilter === 'pending_approval') {
        if (!r.requestStatusNameSnapshot.toLowerCase().includes('approval') && !r.currentWorkflowStepName?.toLowerCase().includes('approval')) return false;
      } else if (quickFilter === 'overdue') {
        if (category === 'Completed' || category === 'Closed') return false;
        if (!r.expectedCompletionDate || r.expectedCompletionDate >= todayIso) return false;
      } else if (quickFilter === 'completed') {
        if (category !== 'Completed' && category !== 'Closed') return false;
      }

      if (statusFilter) {
        if (r.requestStatusId !== statusFilter) return false;
      } else if (!showCompletedAndClosed && quickFilter !== 'completed') {
        if (category === 'Completed' || category === 'Closed') {
          return false;
        }
      }
      if (docTypeFilter && r.documentTypeId !== docTypeFilter) return false;
      if (q) {
        return (
          r.requestReferenceNumber.toLowerCase().includes(q) ||
          r.studentId.toLowerCase().includes(q) ||
          r.studentName.toLowerCase().includes(q) ||
          r.documentTypeNameSnapshot.toLowerCase().includes(q) ||
          (r.facilitatorName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    requests,
    debouncedSearch,
    statusFilter,
    docTypeFilter,
    quickFilter,
    showCompletedAndClosed,
    statusCategoryMap,
    dataScope,
    userProfile,
    userDepartmentIds,
  ]);

  const handleExport = () => {
    exportRowsToCsv(
      `registraria-requests-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Reference Number',
        'Student ID',
        'Student Name',
        'Document Type',
        'Copies',
        'Request Date',
        'Expected Completion',
        'Status',
        'Assigned Personnel',
      ],
      filteredRequests.map((r) => [
        r.requestReferenceNumber,
        r.studentId,
        r.studentName,
        r.documentTypeNameSnapshot,
        r.copies,
        formatDate(r.requestDate, 'yyyy-MM-dd'),
        r.expectedCompletionDate,
        r.requestStatusNameSnapshot,
        r.assignedPersonnelName ?? '',
      ])
    );
    enqueueSnackbar(`Exported ${filteredRequests.length} requests.`, {
      variant: 'success',
    });
  };

  const columns: GridColDef<DocumentRequest>[] = useMemo(() => [
    {
      field: 'requestReferenceNumber',
      headerName: 'Reference #',
      width: 155,
      renderCell: ({ row }) => (
        <Typography variant="body2" fontWeight={700} color="primary">
          {row.requestReferenceNumber}
        </Typography>
      ),
    },
    { field: 'studentId', headerName: 'Student ID', width: 130 },
    { field: 'studentName', headerName: 'Student Name', flex: 1.2, minWidth: 180 },
    {
      field: 'documentTypeNameSnapshot',
      headerName: 'Document Type',
      flex: 1.1,
      minWidth: 165,
    },
    {
      field: 'currentWorkflowStepName',
      headerName: 'Workflow Step',
      width: 165,
      valueFormatter: (v) => v || '—',
    },
    {
      field: 'facilitatorName',
      headerName: 'Facilitator',
      width: 150,
      renderCell: ({ row }) => (
        <Typography variant="body2" color={row.facilitatorName || row.assignedPersonnelName ? 'text.primary' : 'text.secondary'} noWrap>
          {row.facilitatorName || row.assignedPersonnelName || 'Unassigned'}
        </Typography>
      ),
    },
    {
      field: 'assignedDepartmentName',
      headerName: 'Department',
      width: 145,
      valueFormatter: (v) => v || '—',
    },
    {
      field: 'requestDate',
      headerName: 'Request Date',
      width: 120,
      valueFormatter: (v) => formatDate(v),
    },
    {
      field: 'expectedCompletionDate',
      headerName: 'Expected Date',
      width: 120,
      valueFormatter: (v) => formatDate(v),
    },
    {
      field: 'updatedAt',
      headerName: 'Last Updated',
      width: 125,
      valueFormatter: (v) => formatDate(v),
    },
    {
      field: 'requestStatusNameSnapshot',
      headerName: 'Status',
      width: 175,
      renderCell: ({ row }) => (
        <StatusChip
          label={row.requestStatusNameSnapshot}
          hexColor={row.requestStatusColorSnapshot}
        />
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 110,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={0.5}>
          <Tooltip title="View Request Details">
            <IconButton
              size="small"
              onClick={() => navigate(`/document-requests/${row.id}`)}
            >
              <VisibilityOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canPrint && (
            <Tooltip title="Print Receipt & QR">
              <IconButton
                size="small"
                onClick={() => navigate(`/document-requests/${row.id}/receipt`)}
              >
                <ReceiptLongOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      ),
    },
  ], [canPrint, navigate]);

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Document Requests"
        subtitle="Create, track, verify requirements, and release official student document requests."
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
            {canCreate && (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => navigate('/document-requests/new')}
              >
                New Document Request
              </Button>
            )}
          </>
        }
      />

      <Card sx={{ p: 2, mb: 2.5 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={3}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search by Reference #, Student, Document, Facilitator..."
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
          <Grid item xs={12} sm={6} md={2.25}>
            <FormControl fullWidth size="small">
              <InputLabel>Quick View</InputLabel>
              <Select
                label="Quick View"
                value={quickFilter}
                onChange={(e) => setQuickFilter(e.target.value as typeof quickFilter)}
              >
                <MenuItem value="all">All Accessible</MenuItem>
                <MenuItem value="my_assigned">My Assigned Requests</MenuItem>
                <MenuItem value="unassigned">Unassigned Requests</MenuItem>
                <MenuItem value="my_department">My Department</MenuItem>
                <MenuItem value="pending_approval">Pending Approval</MenuItem>
                <MenuItem value="overdue">Overdue Requests</MenuItem>
                <MenuItem value="completed">Completed / Closed</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2.25}>
            <FormControl fullWidth size="small">
              <InputLabel>Request Status</InputLabel>
              <Select
                label="Request Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="">
                  {showCompletedAndClosed ? 'All Statuses' : 'Active (Pending & In Progress)'}
                </MenuItem>
                {statuses.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.statusName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2.25}>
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
          <Grid item xs={12} sm={6} md={2.25}>
            <FormControlLabel
              sx={{ m: 0 }}
              control={
                <Checkbox
                  size="small"
                  checked={showCompletedAndClosed}
                  onChange={(e) => setShowCompletedAndClosed(e.target.checked)}
                />
              }
              label={
                <Typography variant="body2">Show Completed &amp; Closed</Typography>
              }
            />
          </Grid>
        </Grid>
      </Card>

      <Card>
        <Box sx={{ height: 580 }}>
          <DataGrid
            rows={filteredRequests}
            columns={columns}
            loading={loading}
            pageSizeOptions={[25, 50, 100]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            disableRowSelectionOnClick
            onRowDoubleClick={({ row }) => navigate(`/document-requests/${row.id}`)}
            sx={{ border: 0 }}
          />
        </Box>
        <LoadMoreBar
          loadedCount={requests.length}
          hasMore={hasMore}
          loadingMore={loadingMore}
          onLoadMore={handleLoadMore}
        />
      </Card>
    </Box>
  );
};
