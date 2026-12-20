import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Card,
  FormControl,
  Grid,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import SearchIcon from '@mui/icons-material/Search';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { useSnackbar } from 'notistack';
import { usePermissions } from '@/contexts/PermissionContext';
import { fetchAuditLogs } from '@/services/audit/auditService';
import type { AuditLog } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { exportRowsToCsv, formatDateTime, getReadableErrorMessage } from '@/utils';

export const AuditLogsPage: React.FC = () => {
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();
  const canExport = can('auditLogs', 'export');

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAuditLogs({ maxResults: 300 });
      setLogs(data);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const entityTypes = useMemo(
    () => Array.from(new Set(logs.map((l) => l.entityType))).sort(),
    [logs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (entityFilter && l.entityType !== entityFilter) return false;
      if (q) {
        return (
          l.action.toLowerCase().includes(q) ||
          (l.entityLabel ?? '').toLowerCase().includes(q) ||
          l.performedByName.toLowerCase().includes(q) ||
          l.performedByEmail.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, search, entityFilter]);

  const handleExport = () => {
    exportRowsToCsv(
      `registraria-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Action', 'Entity Type', 'Record', 'Performed By', 'Email', 'Remarks'],
      filtered.map((l) => [
        formatDateTime(l.timestamp),
        l.action,
        l.entityType,
        l.entityLabel ?? l.entityId,
        l.performedByName,
        l.performedByEmail,
        l.remarks ?? '',
      ])
    );
  };

  const columns: GridColDef<AuditLog>[] = [
    {
      field: 'timestamp',
      headerName: 'Timestamp',
      width: 175,
      valueFormatter: (v) => formatDateTime(v),
    },
    {
      field: 'action',
      headerName: 'Action',
      width: 210,
      renderCell: ({ value }) => (
        <StatusChip label={String(value)} hexColor="#1B365D" />
      ),
    },
    { field: 'entityType', headerName: 'Module / Collection', width: 155 },
    {
      field: 'entityLabel',
      headerName: 'Record',
      flex: 1.3,
      minWidth: 200,
      valueGetter: (_v, row) => row.entityLabel || row.entityId,
    },
    {
      field: 'performedByName',
      headerName: 'Performed By',
      flex: 1,
      minWidth: 170,
      renderCell: ({ row }) => (
        <Box>
          <Typography variant="body2" fontWeight={500}>
            {row.performedByName}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.performedByEmail}
          </Typography>
        </Box>
      ),
    },
    { field: 'remarks', headerName: 'Remarks', flex: 1, minWidth: 140 },
  ];

  return (
    <Box>
      <PageHeader
        title="Audit Logs"
        subtitle="Immutable chronological record of system actions, status changes, permissions, and configuration updates."
        actions={
          canExport && (
            <Button
              variant="outlined"
              startIcon={<FileDownloadOutlinedIcon />}
              onClick={handleExport}
            >
              Export CSV
            </Button>
          )
        }
      />

      <Card sx={{ p: 2, mb: 2.5 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={8}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search by action, record, or user..."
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
          <Grid item xs={12} md={4}>
            <FormControl fullWidth size="small">
              <InputLabel>Entity Type</InputLabel>
              <Select
                label="Entity Type"
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
              >
                <MenuItem value="">All Modules</MenuItem>
                {entityTypes.map((et) => (
                  <MenuItem key={et} value={et}>
                    {et}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Card>

      <Card sx={{ height: 590 }}>
        <DataGrid
          rows={filtered}
          columns={columns}
          loading={loading}
          pageSizeOptions={[25, 50, 100]}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
          disableRowSelectionOnClick
          sx={{ border: 0 }}
        />
      </Card>
    </Box>
  );
};
