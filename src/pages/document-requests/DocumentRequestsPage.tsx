import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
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
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { useSnackbar } from 'notistack';
import { usePermissions } from '@/contexts/PermissionContext';
import { fetchDocumentRequests } from '@/services/documentRequests/documentRequestService';
import {
  fetchDocumentTypes,
  fetchRequestStatuses,
} from '@/services/documentTypes/documentTypeService';
import type { DocumentRequest, DocumentType, RequestStatus } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { exportRowsToCsv, formatDate, getReadableErrorMessage } from '@/utils';

export const DocumentRequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const canCreate = can('documentRequests', 'create');
  const canExport = can('documentRequests', 'export');
  const canPrint = can('documentRequests', 'print');

  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [statuses, setStatuses] = useState<RequestStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [reqs, dts, sts] = await Promise.all([
        fetchDocumentRequests(),
        fetchDocumentTypes(false),
        fetchRequestStatuses(false),
      ]);
      setRequests(reqs);
      setDocTypes(dts);
      setStatuses(sts);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter && r.requestStatusId !== statusFilter) return false;
      if (docTypeFilter && r.documentTypeId !== docTypeFilter) return false;
      if (q) {
        return (
          r.requestReferenceNumber.toLowerCase().includes(q) ||
          r.studentId.toLowerCase().includes(q) ||
          r.studentName.toLowerCase().includes(q) ||
          r.documentTypeNameSnapshot.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [requests, search, statusFilter, docTypeFilter]);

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

  const columns: GridColDef<DocumentRequest>[] = [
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
      flex: 1.2,
      minWidth: 180,
    },
    {
      field: 'requestDate',
      headerName: 'Request Date',
      width: 130,
      valueFormatter: (v) => formatDate(v),
    },
    {
      field: 'expectedCompletionDate',
      headerName: 'Expected Date',
      width: 130,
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
  ];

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
        <Grid container spacing={2}>
          <Grid item xs={12} md={5}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search by Reference #, Student ID, Name, or Document..."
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
          <Grid item xs={12} sm={6} md={3.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Request Status</InputLabel>
              <Select
                label="Request Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="">All Statuses</MenuItem>
                {statuses.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.statusName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={3.5}>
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
        </Grid>
      </Card>

      <Card sx={{ height: 580 }}>
        <DataGrid
          rows={filteredRequests}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25, 50, 100]}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
          disableRowSelectionOnClick
          onRowDoubleClick={({ row }) => navigate(`/document-requests/${row.id}`)}
          sx={{ border: 0 }}
        />
      </Card>
    </Box>
  );
};
