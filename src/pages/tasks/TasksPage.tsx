import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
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
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  createTask,
  deleteTask,
  fetchTasksPage,
  updateTask,
} from '@/services/tasks/taskService';
import type { PageCursor } from '@/services/firebase/pagination';
import { fetchDocumentRequests } from '@/services/documentRequests/documentRequestService';
import { fetchUsers } from '@/services/users/userService';
import { fetchDepartments } from '@/services/settings/settingsService';
import { TASK_PRIORITIES, TASK_STATUSES } from '@/config/constants';
import type {
  Department,
  DocumentRequest,
  RequestTask,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import {
  getPriorityColor,
  getTaskStatusColor,
  StatusChip,
} from '@/components/common/StatusChip';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { LoadMoreBar } from '@/components/common/LoadMoreBar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  exportRowsToCsv,
  formatDate,
  getReadableErrorMessage,
  isOverdue,
} from '@/utils';

export const TasksPage: React.FC = () => {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const canCreate = can('tasks', 'create');
  const canEdit = can('tasks', 'edit');
  const canDelete = can('tasks', 'delete');
  const canExport = can('tasks', 'export');
  const canPrint = can('tasks', 'print');

  const [tasks, setTasks] = useState<RequestTask[]>([]);
  const [cursor, setCursor] = useState<PageCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [statusFilter, setStatusFilter] = useState('');
  const [personnelFilter, setPersonnelFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RequestTask | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RequestTask | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    requestId: '',
    title: '',
    description: '',
    assignedPersonnelUid: '',
    assignedDepartmentId: '',
    priority: 'Medium' as TaskPriority,
    dueDate: new Date().toISOString().slice(0, 10),
    taskStatus: 'Pending' as TaskStatus,
    remarks: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [page, reqs, usrs, depts] = await Promise.all([
        fetchTasksPage(250, null),
        fetchDocumentRequests().catch(() => [] as DocumentRequest[]),
        fetchUsers().catch(() => [] as UserProfile[]),
        fetchDepartments(true).catch(() => [] as Department[]),
      ]);
      setTasks(page.items);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
      setRequests(reqs);
      setUsers(usrs.filter((u) => u.status === 'Active'));
      setDepartments(depts);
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
      const page = await fetchTasksPage(250, cursor);
      setTasks((prev) => [...prev, ...page.items]);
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

  const filteredTasks = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter && t.taskStatus !== statusFilter) return false;
      if (personnelFilter && t.assignedPersonnelUid !== personnelFilter) return false;
      if (deptFilter && t.assignedDepartmentId !== deptFilter) return false;
      if (overdueOnly) {
        if (
          t.taskStatus === 'Completed' ||
          t.taskStatus === 'Cancelled' ||
          !isOverdue(t.dueDate)
        ) {
          return false;
        }
      }
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          t.requestReferenceNumber.toLowerCase().includes(q) ||
          t.assignedPersonnelName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tasks, debouncedSearch, statusFilter, personnelFilter, deptFilter, overdueOnly]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      requestId: '',
      title: '',
      description: '',
      assignedPersonnelUid: '',
      assignedDepartmentId: '',
      priority: 'Medium',
      dueDate: new Date().toISOString().slice(0, 10),
      taskStatus: 'Pending',
      remarks: '',
    });
    setDialogOpen(true);
  };

  const openEdit = (t: RequestTask) => {
    setEditing(t);
    setForm({
      requestId: t.requestId,
      title: t.title,
      description: t.description,
      assignedPersonnelUid: t.assignedPersonnelUid,
      assignedDepartmentId: t.assignedDepartmentId,
      priority: t.priority,
      dueDate: t.dueDate,
      taskStatus: t.taskStatus,
      remarks: t.remarks,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!userProfile || !form.title.trim()) {
      enqueueSnackbar('Task title is required.', { variant: 'warning' });
      return;
    }
    const req = requests.find((r) => r.id === form.requestId);
    const person = users.find((u) => u.uid === form.assignedPersonnelUid);
    const dept = departments.find((d) => d.id === form.assignedDepartmentId);

    setSaving(true);
    try {
      if (editing) {
        await updateTask(
          editing,
          {
            title: form.title,
            description: form.description,
            assignedPersonnelUid: person?.uid ?? form.assignedPersonnelUid,
            assignedPersonnelName:
              person?.displayName ?? editing.assignedPersonnelName ?? 'Unassigned',
            assignedDepartmentId: dept?.id ?? form.assignedDepartmentId,
            assignedDepartmentName:
              dept?.departmentName ?? editing.assignedDepartmentName ?? 'Unassigned',
            priority: form.priority,
            dueDate: form.dueDate,
            taskStatus: form.taskStatus,
            remarks: form.remarks,
          },
          userProfile
        );
        enqueueSnackbar('Task updated.', { variant: 'success' });
      } else {
        await createTask(
          {
            requestId: req?.id ?? '',
            requestReferenceNumber: req?.requestReferenceNumber ?? 'GENERAL',
            title: form.title,
            description: form.description,
            assignedPersonnelUid: person?.uid ?? '',
            assignedPersonnelName: person?.displayName ?? 'Unassigned',
            assignedDepartmentId: dept?.id ?? '',
            assignedDepartmentName: dept?.departmentName ?? 'Unassigned',
            priority: form.priority,
            dueDate: form.dueDate,
            remarks: form.remarks,
          },
          userProfile
        );
        enqueueSnackbar('Task created.', { variant: 'success' });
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
      await deleteTask(deleteTarget, userProfile);
      enqueueSnackbar('Task deleted.', { variant: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleExport = () => {
    exportRowsToCsv(
      `registraria-tasks-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Request Ref',
        'Title',
        'Assigned Personnel',
        'Department',
        'Priority',
        'Due Date',
        'Status',
        'Remarks',
      ],
      filteredTasks.map((t) => [
        t.requestReferenceNumber,
        t.title,
        t.assignedPersonnelName,
        t.assignedDepartmentName,
        t.priority,
        t.dueDate,
        t.taskStatus,
        t.remarks,
      ])
    );
  };

  const columns: GridColDef<RequestTask>[] = [
    {
      field: 'requestReferenceNumber',
      headerName: 'Request #',
      width: 145,
      renderCell: ({ row }) =>
        row.requestId ? (
          <Button
            size="small"
            endIcon={<OpenInNewIcon sx={{ fontSize: '14px !important' }} />}
            onClick={() => navigate(`/document-requests/${row.requestId}`)}
          >
            {row.requestReferenceNumber}
          </Button>
        ) : (
          'GENERAL'
        ),
    },
    { field: 'title', headerName: 'Task Title', flex: 1.4, minWidth: 200 },
    { field: 'assignedPersonnelName', headerName: 'Assigned To', flex: 1, minWidth: 150 },
    { field: 'assignedDepartmentName', headerName: 'Department', width: 150 },
    {
      field: 'priority',
      headerName: 'Priority',
      width: 110,
      renderCell: ({ value }) => (
        <StatusChip
          label={String(value)}
          hexColor={getPriorityColor(String(value))}
        />
      ),
    },
    {
      field: 'dueDate',
      headerName: 'Due Date',
      width: 130,
      renderCell: ({ row }) => {
        const late =
          row.taskStatus !== 'Completed' &&
          row.taskStatus !== 'Cancelled' &&
          isOverdue(row.dueDate);
        return (
          <Typography
            variant="body2"
            color={late ? 'error.main' : 'text.primary'}
            fontWeight={late ? 700 : 400}
          >
            {formatDate(row.dueDate)}
            {late ? ' (Overdue)' : ''}
          </Typography>
        );
      },
    },
    {
      field: 'taskStatus',
      headerName: 'Status',
      width: 135,
      renderCell: ({ value }) => (
        <StatusChip
          label={String(value)}
          hexColor={getTaskStatusColor(String(value))}
        />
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
            <Tooltip title="Edit Task">
              <IconButton size="small" onClick={() => openEdit(row)}>
                <EditOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip title="Delete Task">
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
        title="Tasks & Action Items"
        subtitle="Assign document processing tasks to personnel and departments, and monitor overdue work."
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
                Print
              </Button>
            )}
            {canCreate && (
              <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
                New Task
              </Button>
            )}
          </>
        }
      />

      <Card sx={{ p: 2, mb: 2.5 }} className="no-print">
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={3.5}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search task, request #, personnel..."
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
          <Grid item xs={12} sm={4} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="">All</MenuItem>
                {TASK_STATUSES.map((s) => (
                  <MenuItem key={s} value={s}>
                    {s}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={4} md={2.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Personnel</InputLabel>
              <Select
                label="Personnel"
                value={personnelFilter}
                onChange={(e) => setPersonnelFilter(e.target.value)}
              >
                <MenuItem value="">All Personnel</MenuItem>
                {users.map((u) => (
                  <MenuItem key={u.uid} value={u.uid}>
                    {u.displayName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={4} md={2.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Department</InputLabel>
              <Select
                label="Department"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
              >
                <MenuItem value="">All Departments</MenuItem>
                {departments.map((d) => (
                  <MenuItem key={d.id} value={d.id}>
                    {d.departmentName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={1.5}>
            <Button
              fullWidth
              size="small"
              variant={overdueOnly ? 'contained' : 'outlined'}
              color="error"
              onClick={() => setOverdueOnly((v) => !v)}
            >
              Overdue
            </Button>
          </Grid>
        </Grid>
      </Card>

      <Card>
        <Box sx={{ height: 580 }}>
          <DataGrid
            rows={filteredTasks}
            columns={columns}
            loading={loading}
            pageSizeOptions={[25, 50, 100]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            disableRowSelectionOnClick
            sx={{ border: 0 }}
          />
        </Box>
        <LoadMoreBar
          loadedCount={tasks.length}
          hasMore={hasMore}
          loadingMore={loadingMore}
          onLoadMore={handleLoadMore}
        />
      </Card>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit Task' : 'Create Task'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {!editing && (
              <FormControl fullWidth>
                <InputLabel>Related Document Request (Optional)</InputLabel>
                <Select
                  label="Related Document Request (Optional)"
                  value={form.requestId}
                  onChange={(e) => setForm({ ...form, requestId: e.target.value })}
                >
                  <MenuItem value="">General Registrar Task</MenuItem>
                  {requests.map((r) => (
                    <MenuItem key={r.id} value={r.id}>
                      {r.requestReferenceNumber} — {r.studentName} (
                      {r.documentTypeNameSnapshot})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
            <TextField
              required
              label="Task Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <TextField
              multiline
              rows={2}
              label="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel>Assigned Personnel</InputLabel>
                  <Select
                    label="Assigned Personnel"
                    value={form.assignedPersonnelUid}
                    onChange={(e) =>
                      setForm({ ...form, assignedPersonnelUid: e.target.value })
                    }
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {users.map((u) => (
                      <MenuItem key={u.uid} value={u.uid}>
                        {u.displayName}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel>Assigned Department</InputLabel>
                  <Select
                    label="Assigned Department"
                    value={form.assignedDepartmentId}
                    onChange={(e) =>
                      setForm({ ...form, assignedDepartmentId: e.target.value })
                    }
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {departments.map((d) => (
                      <MenuItem key={d.id} value={d.id}>
                        {d.departmentName}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={4}>
                <FormControl fullWidth>
                  <InputLabel>Priority</InputLabel>
                  <Select
                    label="Priority"
                    value={form.priority}
                    onChange={(e) =>
                      setForm({ ...form, priority: e.target.value as TaskPriority })
                    }
                  >
                    {TASK_PRIORITIES.map((p) => (
                      <MenuItem key={p} value={p}>
                        {p}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  type="date"
                  label="Due Date"
                  InputLabelProps={{ shrink: true }}
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                />
              </Grid>
              {editing && (
                <Grid item xs={12} sm={4}>
                  <FormControl fullWidth>
                    <InputLabel>Task Status</InputLabel>
                    <Select
                      label="Task Status"
                      value={form.taskStatus}
                      onChange={(e) =>
                        setForm({ ...form, taskStatus: e.target.value as TaskStatus })
                      }
                    >
                      {TASK_STATUSES.map((s) => (
                        <MenuItem key={s} value={s}>
                          {s}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              )}
            </Grid>
            <TextField
              multiline
              rows={2}
              label="Remarks"
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Task'}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Task"
        message={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};
