import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import AutorenewOutlinedIcon from '@mui/icons-material/AutorenewOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';
import AddIcon from '@mui/icons-material/Add';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { format } from 'date-fns';
import { useSnackbar } from 'notistack';
import { usePermissions } from '@/contexts/PermissionContext';
import { useSettings } from '@/contexts/SettingsContext';
import { fetchStudents } from '@/services/students/studentService';
import { fetchDocumentRequests } from '@/services/documentRequests/documentRequestService';
import {
  fetchDocumentTypes,
  fetchRequestStatuses,
} from '@/services/documentTypes/documentTypeService';
import { fetchTasks } from '@/services/tasks/taskService';
import { fetchDocuments } from '@/services/documents/documentService';
import { fetchAuditLogs } from '@/services/audit/auditService';
import { ACADEMIC_YEARS } from '@/config/constants';
import type {
  AuditLog,
  DocumentRequest,
  DocumentType,
  RepositoryDocument,
  RequestStatus,
  RequestTask,
  Student,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import {
  formatDate,
  formatDateTime,
  getReadableErrorMessage,
  isOverdue,
  toJsDate,
} from '@/utils';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { settings } = useSettings();
  const { enqueueSnackbar } = useSnackbar();

  const [students, setStudents] = useState<Student[]>([]);
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [tasks, setTasks] = useState<RequestTask[]>([]);
  const [documents, setDocuments] = useState<RepositoryDocument[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [statuses, setStatuses] = useState<RequestStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const [academicYear, setAcademicYear] = useState('');
  const [docTypeId, setDocTypeId] = useState('');
  const [statusId, setStatusId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [s, reqs, tsks, docs, aud, dts, sts] = await Promise.all([
        fetchStudents().catch(() => [] as Student[]),
        fetchDocumentRequests().catch(() => [] as DocumentRequest[]),
        fetchTasks().catch(() => [] as RequestTask[]),
        fetchDocuments().catch(() => [] as RepositoryDocument[]),
        fetchAuditLogs({ maxResults: 12 }).catch(() => [] as AuditLog[]),
        fetchDocumentTypes(false).catch(() => [] as DocumentType[]),
        fetchRequestStatuses(false).catch(() => [] as RequestStatus[]),
      ]);
      setStudents(s);
      setRequests(reqs);
      setTasks(tsks);
      setDocuments(docs);
      setLogs(aud);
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
    return requests.filter((r) => {
      if (academicYear && r.academicYear !== academicYear) return false;
      if (docTypeId && r.documentTypeId !== docTypeId) return false;
      if (statusId && r.requestStatusId !== statusId) return false;
      const d = toJsDate(r.requestDate);
      if (startDate && d && d < new Date(`${startDate}T00:00:00`)) return false;
      if (endDate && d && d > new Date(`${endDate}T23:59:59`)) return false;
      return true;
    });
  }, [requests, academicYear, docTypeId, statusId, startDate, endDate]);

  const metrics = useMemo(() => {
    const pending = filteredRequests.filter(
      (r) => r.requestStatusCategorySnapshot === 'Pending'
    ).length;
    const inProgress = filteredRequests.filter(
      (r) => r.requestStatusCategorySnapshot === 'In Progress'
    ).length;
    const completed = filteredRequests.filter(
      (r) => r.requestStatusCategorySnapshot === 'Completed'
    ).length;
    const cancelled = filteredRequests.filter((r) =>
      r.requestStatusNameSnapshot.toLowerCase().includes('cancel')
    ).length;
    const readyForRelease = filteredRequests.filter((r) =>
      r.requestStatusNameSnapshot.toLowerCase().includes('ready for release')
    ).length;
    const pendingApproval = filteredRequests.filter((r) =>
      r.requestStatusNameSnapshot.toLowerCase().includes('approval') ||
      r.currentWorkflowStepName?.toLowerCase().includes('approval')
    ).length;
    const unassignedRequests = filteredRequests.filter(
      (r) => !r.facilitatorUid && !r.assignedPersonnelUid
    ).length;
    const todayIso = new Date().toISOString().slice(0, 10);
    const overdueRequests = filteredRequests.filter(
      (r) =>
        r.requestStatusCategorySnapshot !== 'Completed' &&
        r.requestStatusCategorySnapshot !== 'Closed' &&
        Boolean(r.expectedCompletionDate) &&
        r.expectedCompletionDate < todayIso
    ).length;
    const overdueTaskList = tasks.filter(
      (t) =>
        t.taskStatus !== 'Completed' &&
        t.taskStatus !== 'Cancelled' &&
        isOverdue(t.dueDate)
    );

    return {
      totalStudents: students.length,
      totalRequests: filteredRequests.length,
      pending,
      inProgress,
      completed,
      cancelled,
      readyForRelease,
      pendingApproval,
      unassignedRequests,
      overdueRequests,
      overdueTasks: overdueTaskList.length,
      overdueTaskList,
      totalDocuments: documents.length,
    };
  }, [students.length, filteredRequests, tasks, documents.length]);

  const statusDistribution = useMemo(() => {
    const map = new Map<string, { name: string; value: number; color: string }>();
    for (const r of filteredRequests) {
      const key = r.requestStatusNameSnapshot || 'Unknown';
      const existing = map.get(key);
      if (existing) {
        existing.value += 1;
      } else {
        map.set(key, {
          name: key,
          value: 1,
          color: r.requestStatusColorSnapshot || '#475569',
        });
      }
    }
    return Array.from(map.values());
  }, [filteredRequests]);

  const docTypeDistribution = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRequests) {
      const name = r.documentTypeNameSnapshot || 'Other';
      map.set(name, (map.get(name) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filteredRequests]);

  const monthlyTrends = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRequests) {
      const d = toJsDate(r.requestDate);
      if (!d) continue;
      const key = format(d, 'yyyy-MM');
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, requestsCount]) => ({ month, requests: requestsCount }));
  }, [filteredRequests]);

  const taskOverview = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      map.set(t.taskStatus, (map.get(t.taskStatus) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([status, count]) => ({ status, count }));
  }, [tasks]);

  if (loading) return <SkeletonLoader variant="dashboard" />;

  const statCards = [
    {
      label: 'Total Students',
      value: metrics.totalStudents,
      icon: <PeopleOutlineIcon />,
      color: settings.primaryColor,
    },
    {
      label: 'Total Requests',
      value: metrics.totalRequests,
      icon: <DescriptionOutlinedIcon />,
      color: settings.secondaryColor,
    },
    {
      label: 'Pending Requests',
      value: metrics.pending,
      icon: <HourglassEmptyOutlinedIcon />,
      color: '#D97706',
    },
    {
      label: 'In Progress',
      value: metrics.inProgress,
      icon: <AutorenewOutlinedIcon />,
      color: '#2563EB',
    },
    {
      label: 'Completed',
      value: metrics.completed,
      icon: <CheckCircleOutlineIcon />,
      color: '#15803D',
    },
    {
      label: 'Ready for Release',
      value: metrics.readyForRelease,
      icon: <LocalShippingOutlinedIcon />,
      color: '#16A34A',
    },
    {
      label: 'Cancelled',
      value: metrics.cancelled,
      icon: <CancelOutlinedIcon />,
      color: '#DC2626',
    },
    {
      label: 'Pending Approval',
      value: metrics.pendingApproval,
      icon: <HourglassEmptyOutlinedIcon />,
      color: '#EC4899',
    },
    {
      label: 'Unassigned Requests',
      value: metrics.unassignedRequests,
      icon: <WarningAmberOutlinedIcon />,
      color: '#F59E0B',
    },
    {
      label: 'Overdue Requests',
      value: metrics.overdueRequests,
      icon: <WarningAmberOutlinedIcon />,
      color: '#DC2626',
    },
    {
      label: 'Overdue Tasks',
      value: metrics.overdueTasks,
      icon: <WarningAmberOutlinedIcon />,
      color: '#EA580C',
    },
    {
      label: 'Registered Docs',
      value: metrics.totalDocuments,
      icon: <FolderSharedOutlinedIcon />,
      color: '#7C3AED',
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Registrar Dashboard"
        subtitle={`Real-time overview for ${settings.schoolName}`}
        actions={
          can('documentRequests', 'create') && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => navigate('/document-requests/new')}
            >
              New Document Request
            </Button>
          )
        }
      />

      {/* Filters */}
      <Card sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={2.2}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="From Date"
              InputLabelProps={{ shrink: true }}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2.2}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="To Date"
              InputLabelProps={{ shrink: true }}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={4} md={2.3}>
            <FormControl fullWidth size="small">
              <InputLabel>Academic Year</InputLabel>
              <Select
                label="Academic Year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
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
          <Grid item xs={12} sm={4} md={2.8}>
            <FormControl fullWidth size="small">
              <InputLabel>Document Type</InputLabel>
              <Select
                label="Document Type"
                value={docTypeId}
                onChange={(e) => setDocTypeId(e.target.value)}
              >
                <MenuItem value="">All Types</MenuItem>
                {docTypes.map((dt) => (
                  <MenuItem key={dt.id} value={dt.id}>
                    {dt.documentTypeName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={4} md={2.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Request Status</InputLabel>
              <Select
                label="Request Status"
                value={statusId}
                onChange={(e) => setStatusId(e.target.value)}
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
        </Grid>
      </Card>

      {/* Summary Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {statCards.map((item) => (
          <Grid item xs={6} sm={4} md={3} lg={2.4} key={item.label}>
            <Card>
              <CardContent sx={{ p: 2.25 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={600}>
                      {item.label}
                    </Typography>
                    <Typography variant="h4" sx={{ mt: 0.5 }}>
                      {item.value}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      width: 42,
                      height: 42,
                      borderRadius: 2,
                      bgcolor: `${item.color}18`,
                      color: item.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {item.icon}
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Charts */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} md={5}>
          <Card sx={{ height: 340 }}>
            <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle1" gutterBottom>
                Request Status Distribution
              </Typography>
              <Box sx={{ flex: 1, minHeight: 0 }}>
                {statusDistribution.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ pt: 8, textAlign: 'center' }}>
                    No request data for selected filters.
                  </Typography>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusDistribution}
                        dataKey="value"
                        nameKey="name"
                        outerRadius={90}
                        innerRadius={45}
                      >
                        {statusDistribution.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={7}>
          <Card sx={{ height: 340 }}>
            <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle1" gutterBottom>
                Requests by Document Type
              </Typography>
              <Box sx={{ flex: 1, minHeight: 0 }}>
                {docTypeDistribution.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ pt: 8, textAlign: 'center' }}>
                    No request data for selected filters.
                  </Typography>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={docTypeDistribution}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill={settings.primaryColor} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={7}>
          <Card sx={{ height: 320 }}>
            <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle1" gutterBottom>
                Monthly Request Trends
              </Typography>
              <Box sx={{ flex: 1, minHeight: 0 }}>
                {monthlyTrends.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ pt: 8, textAlign: 'center' }}>
                    No trend data available yet.
                  </Typography>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={monthlyTrends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="requests"
                        stroke={settings.secondaryColor}
                        strokeWidth={3}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={5}>
          <Card sx={{ height: 320 }}>
            <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <Typography variant="subtitle1" gutterBottom>
                Task Overview
              </Typography>
              <Box sx={{ flex: 1, minHeight: 0 }}>
                {taskOverview.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ pt: 8, textAlign: 'center' }}>
                    No tasks created yet.
                  </Typography>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={taskOverview}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill={settings.accentColor} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tables: Recent Requests, Overdue Tasks, Recent Activities */}
      <Grid container spacing={2.5}>
        <Grid item xs={12} lg={7}>
          <Card>
            <CardContent>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography variant="subtitle1">Recent Document Requests</Typography>
                <Button size="small" onClick={() => navigate('/document-requests')}>
                  View All
                </Button>
              </Stack>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Ref #</TableCell>
                      <TableCell>Student</TableCell>
                      <TableCell>Document</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Date</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredRequests.slice(0, 8).map((r) => (
                      <TableRow
                        key={r.id}
                        hover
                        sx={{ cursor: 'pointer' }}
                        onClick={() => navigate(`/document-requests/${r.id}`)}
                      >
                        <TableCell sx={{ fontWeight: 700 }}>
                          {r.requestReferenceNumber}
                        </TableCell>
                        <TableCell>{r.studentName}</TableCell>
                        <TableCell>{r.documentTypeNameSnapshot}</TableCell>
                        <TableCell>
                          <StatusChip
                            label={r.requestStatusNameSnapshot}
                            hexColor={r.requestStatusColorSnapshot}
                          />
                        </TableCell>
                        <TableCell>{formatDate(r.requestDate)}</TableCell>
                      </TableRow>
                    ))}
                    {filteredRequests.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} align="center" sx={{ py: 3 }}>
                          No document requests match your filters.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} lg={5}>
          <Stack spacing={2.5}>
            <Card>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                  <Typography variant="subtitle1">Overdue Tasks</Typography>
                  <Button size="small" onClick={() => navigate('/tasks')}>
                    View Tasks
                  </Button>
                </Stack>
                {metrics.overdueTaskList.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No overdue tasks at this time.
                  </Typography>
                ) : (
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Task</TableCell>
                          <TableCell>Assignee</TableCell>
                          <TableCell>Due</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {metrics.overdueTaskList.slice(0, 5).map((t) => (
                          <TableRow key={t.id} hover>
                            <TableCell sx={{ fontWeight: 600 }}>{t.title}</TableCell>
                            <TableCell>{t.assignedPersonnelName}</TableCell>
                            <TableCell sx={{ color: 'error.main', fontWeight: 600 }}>
                              {formatDate(t.dueDate)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <Typography variant="subtitle1" gutterBottom>
                  Recent Activities
                </Typography>
                {logs.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No recent activity recorded yet.
                  </Typography>
                ) : (
                  <Stack spacing={1.25}>
                    {logs.slice(0, 6).map((l) => (
                      <Box key={l.id} sx={{ borderBottom: '1px solid', borderColor: 'divider', pb: 1 }}>
                        <Typography variant="body2" fontWeight={600}>
                          {l.action.replace(/_/g, ' ')} — {l.entityLabel || l.entityId}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {l.performedByName} • {formatDateTime(l.timestamp)}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>
          </Stack>
        </Grid>
      </Grid>
    </Box>
  );
};
