import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
import { fetchUsers } from '@/services/users/userService';
import { ACADEMIC_YEARS } from '@/config/constants';
import type {
  DocumentRequest,
  DocumentType,
  RequestStatus,
  RequestTask,
  Student,
  UserProfile,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import {
  daysBetween,
  exportRowsToCsv,
  formatDate,
  getReadableErrorMessage,
  isOverdue,
  toJsDate,
} from '@/utils';

export const ReportsPage: React.FC = () => {
  const { can } = usePermissions();
  const { settings } = useSettings();
  const { enqueueSnackbar } = useSnackbar();

  const canExport = can('reports', 'export');
  const canPrint = can('reports', 'print');

  const [tab, setTab] = useState(0);
  const [students, setStudents] = useState<Student[]>([]);
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [tasks, setTasks] = useState<RequestTask[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [statuses, setStatuses] = useState<RequestStatus[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [docTypeId, setDocTypeId] = useState('');
  const [statusId, setStatusId] = useState('');
  const [personnelUid, setPersonnelUid] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [s, reqs, tsks, dts, sts, usrs] = await Promise.all([
        fetchStudents().catch(() => [] as Student[]),
        fetchDocumentRequests().catch(() => [] as DocumentRequest[]),
        fetchTasks().catch(() => [] as RequestTask[]),
        fetchDocumentTypes(false).catch(() => [] as DocumentType[]),
        fetchRequestStatuses(false).catch(() => [] as RequestStatus[]),
        fetchUsers().catch(() => [] as UserProfile[]),
      ]);
      setStudents(s);
      setRequests(reqs);
      setTasks(tsks);
      setDocTypes(dts);
      setStatuses(sts);
      setUsers(usrs);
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
      if (personnelUid && r.assignedPersonnelUid !== personnelUid) return false;
      const d = toJsDate(r.requestDate);
      if (startDate && d && d < new Date(`${startDate}T00:00:00`)) return false;
      if (endDate && d && d > new Date(`${endDate}T23:59:59`)) return false;
      return true;
    });
  }, [requests, academicYear, docTypeId, statusId, personnelUid, startDate, endDate]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (personnelUid && t.assignedPersonnelUid !== personnelUid) return false;
      return true;
    });
  }, [tasks, personnelUid]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (academicYear && s.academicYear !== academicYear) return false;
      return true;
    });
  }, [students, academicYear]);

  // Request & Processing Summary
  const requestStats = useMemo(() => {
    const completionDays: number[] = [];
    for (const r of filteredRequests) {
      if (r.completedAt) {
        const diff = daysBetween(r.requestDate, r.completedAt);
        if (diff !== null) completionDays.push(diff);
      }
    }
    const avgProcessingDays =
      completionDays.length > 0
        ? (
            completionDays.reduce((a, b) => a + b, 0) / completionDays.length
          ).toFixed(1)
        : '—';

    return {
      total: filteredRequests.length,
      pending: filteredRequests.filter(
        (r) => r.requestStatusCategorySnapshot === 'Pending'
      ).length,
      completed: filteredRequests.filter(
        (r) => r.requestStatusCategorySnapshot === 'Completed'
      ).length,
      cancelled: filteredRequests.filter((r) =>
        r.requestStatusNameSnapshot.toLowerCase().includes('cancel')
      ).length,
      rejected: filteredRequests.filter((r) =>
        r.requestStatusNameSnapshot.toLowerCase().includes('reject')
      ).length,
      readyForRelease: filteredRequests.filter((r) =>
        r.requestStatusNameSnapshot.toLowerCase().includes('ready for release')
      ).length,
      released: filteredRequests.filter(
        (r) => r.requestStatusNameSnapshot.toLowerCase() === 'released'
      ).length,
      overdue: filteredRequests.filter(
        (r) =>
          r.requestStatusCategorySnapshot !== 'Completed' &&
          r.requestStatusCategorySnapshot !== 'Closed' &&
          isOverdue(r.expectedCompletionDate)
      ).length,
      avgProcessingDays,
    };
  }, [filteredRequests]);

  // Personnel workload
  const personnelWorkload = useMemo(() => {
    const map = new Map<
      string,
      { name: string; assigned: number; completed: number; overdue: number }
    >();
    for (const t of filteredTasks) {
      const name = t.assignedPersonnelName || 'Unassigned';
      const cur = map.get(name) ?? { name, assigned: 0, completed: 0, overdue: 0 };
      cur.assigned += 1;
      if (t.taskStatus === 'Completed') cur.completed += 1;
      else if (t.taskStatus !== 'Cancelled' && isOverdue(t.dueDate)) {
        cur.overdue += 1;
      }
      map.set(name, cur);
    }
    return Array.from(map.values());
  }, [filteredTasks]);

  // Department workload
  const departmentWorkload = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTasks) {
      const dept = t.assignedDepartmentName || 'Unassigned';
      map.set(dept, (map.get(dept) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([department, count]) => ({
      department,
      count,
    }));
  }, [filteredTasks]);

  // Student breakdowns
  const studentsByStatus = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of filteredStudents) {
      const k = s.studentStatusName || 'Unclassified';
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filteredStudents]);

  const studentsByProgram = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of filteredStudents) {
      const k = s.programName || 'Unassigned';
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filteredStudents]);

  const handleExportCurrentTab = () => {
    if (tab === 0) {
      exportRowsToCsv(
        `registraria-request-report-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Ref #', 'Student ID', 'Student Name', 'Document Type', 'AY', 'Request Date', 'Expected Date', 'Status'],
        filteredRequests.map((r) => [
          r.requestReferenceNumber,
          r.studentId,
          r.studentName,
          r.documentTypeNameSnapshot,
          r.academicYear,
          formatDate(r.requestDate, 'yyyy-MM-dd'),
          r.expectedCompletionDate,
          r.requestStatusNameSnapshot,
        ])
      );
    } else if (tab === 1) {
      exportRowsToCsv(
        `registraria-personnel-report-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Personnel', 'Assigned Tasks', 'Completed Tasks', 'Overdue Tasks'],
        personnelWorkload.map((p) => [p.name, p.assigned, p.completed, p.overdue])
      );
    } else {
      exportRowsToCsv(
        `registraria-student-report-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Student ID', 'Full Name', 'Program', 'Year Level', 'Academic Year', 'Status'],
        filteredStudents.map((s) => [
          s.studentId,
          s.fullName,
          s.programName,
          s.yearLevel,
          s.academicYear,
          s.studentStatusName,
        ])
      );
    }
  };

  if (loading) return <SkeletonLoader variant="dashboard" />;

  return (
    <Box>
      <Box className="print-only" sx={{ mb: 3, pb: 2, borderBottom: '2px solid #1E293B' }}>
        <Stack direction="row" spacing={2} alignItems="center">
          <SchoolBrandLogo size={54} />
          <Box>
            <Typography variant="h6" fontWeight={700}>
              {settings.schoolName}
            </Typography>
            <Typography variant="body2">{settings.registrarOfficeName}</Typography>
            <Typography variant="caption" color="text.secondary">
              Institutional Analytical Report • Generated {formatDate(new Date())}
            </Typography>
          </Box>
        </Stack>
      </Box>

      <Box className="no-print">
        <PageHeader
          title="Reports & Analytics"
          subtitle="Operational metrics across document requests, processing times, staff workload, and student population."
          actions={
            <>
              {canExport && (
                <Button
                  variant="outlined"
                  startIcon={<FileDownloadOutlinedIcon />}
                  onClick={handleExportCurrentTab}
                >
                  Export CSV
                </Button>
              )}
              {canPrint && (
                <Button
                  variant="contained"
                  startIcon={<PrintOutlinedIcon />}
                  onClick={() => window.print()}
                >
                  Print Report
                </Button>
              )}
            </>
          }
        />

        <Card sx={{ p: 2, mb: 2.5 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="From"
                InputLabelProps={{ shrink: true }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="To"
                InputLabelProps={{ shrink: true }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Academic Year</InputLabel>
                <Select
                  label="Academic Year"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {ACADEMIC_YEARS.map((y) => (
                    <MenuItem key={y} value={y}>
                      {y}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Document Type</InputLabel>
                <Select
                  label="Document Type"
                  value={docTypeId}
                  onChange={(e) => setDocTypeId(e.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {docTypes.map((dt) => (
                    <MenuItem key={dt.id} value={dt.id}>
                      {dt.documentTypeName}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Status</InputLabel>
                <Select
                  label="Status"
                  value={statusId}
                  onChange={(e) => setStatusId(e.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {statuses.map((s) => (
                    <MenuItem key={s.id} value={s.id}>
                      {s.statusName}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Personnel</InputLabel>
                <Select
                  label="Personnel"
                  value={personnelUid}
                  onChange={(e) => setPersonnelUid(e.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {users.map((u) => (
                    <MenuItem key={u.uid} value={u.uid}>
                      {u.displayName}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </Card>

        <Card sx={{ mb: 2.5 }}>
          <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 2 }}>
            <Tab label="Request & Processing Reports" />
            <Tab label="Personnel & Department Workload" />
            <Tab label="Student Population Reports" />
            <Tab label="Workflow & Facilitator Analytics" />
          </Tabs>
        </Card>
      </Box>

      {tab === 0 && (
        <Stack spacing={2.5}>
          <Grid container spacing={2}>
            {[
              { label: 'Total Requests', val: requestStats.total },
              { label: 'Pending', val: requestStats.pending },
              { label: 'Completed', val: requestStats.completed },
              { label: 'Ready for Release', val: requestStats.readyForRelease },
              { label: 'Released', val: requestStats.released },
              { label: 'Cancelled', val: requestStats.cancelled },
              { label: 'Rejected', val: requestStats.rejected },
              { label: 'Overdue', val: requestStats.overdue },
              { label: 'Avg. Processing (Days)', val: requestStats.avgProcessingDays },
            ].map((item) => (
              <Grid item xs={6} sm={4} md={2.4} key={item.label}>
                <Card>
                  <CardContent sx={{ p: 2 }}>
                    <Typography variant="caption" color="text.secondary">
                      {item.label}
                    </Typography>
                    <Typography variant="h5" fontWeight={700}>
                      {item.val}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>

          <Card>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Reference #</TableCell>
                    <TableCell>Student</TableCell>
                    <TableCell>Document Type</TableCell>
                    <TableCell>Academic Year</TableCell>
                    <TableCell>Request Date</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredRequests.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell sx={{ fontWeight: 600 }}>
                        {r.requestReferenceNumber}
                      </TableCell>
                      <TableCell>
                        {r.studentId} — {r.studentName}
                      </TableCell>
                      <TableCell>{r.documentTypeNameSnapshot}</TableCell>
                      <TableCell>{r.academicYear}</TableCell>
                      <TableCell>{formatDate(r.requestDate)}</TableCell>
                      <TableCell>{r.requestStatusNameSnapshot}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Stack>
      )}

      {tab === 1 && (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={7}>
            <Card>
              <CardContent>
                <Typography variant="subtitle1" gutterBottom>
                  Tasks by Personnel
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Staff Member</TableCell>
                        <TableCell align="right">Assigned</TableCell>
                        <TableCell align="right">Completed</TableCell>
                        <TableCell align="right">Overdue</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {personnelWorkload.map((p) => (
                        <TableRow key={p.name}>
                          <TableCell sx={{ fontWeight: 600 }}>{p.name}</TableCell>
                          <TableCell align="right">{p.assigned}</TableCell>
                          <TableCell align="right">{p.completed}</TableCell>
                          <TableCell align="right" sx={{ color: p.overdue ? 'error.main' : 'inherit' }}>
                            {p.overdue}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={5}>
            <Card sx={{ height: 340 }}>
              <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <Typography variant="subtitle1" gutterBottom>
                  Workload by Department
                </Typography>
                <Box sx={{ flex: 1, minHeight: 0 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={departmentWorkload}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill={settings.secondaryColor} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {tab === 2 && (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={6}>
            <Card sx={{ height: 340 }}>
              <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <Typography variant="subtitle1" gutterBottom>
                  Students by Status ({filteredStudents.length} Total)
                </Typography>
                <Box sx={{ flex: 1, minHeight: 0 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={studentsByStatus}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill={settings.primaryColor} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={6}>
            <Card sx={{ height: 340 }}>
              <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <Typography variant="subtitle1" gutterBottom>
                  Students by Course / Program
                </Typography>
                <Box sx={{ flex: 1, minHeight: 0 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={studentsByProgram}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill={settings.accentColor} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {tab === 3 && (
        <Grid container spacing={2.5}>
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="subtitle1" gutterBottom>
                  Requests by Facilitator
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Facilitator</TableCell>
                        <TableCell align="right">Total</TableCell>
                        <TableCell align="right">Completed</TableCell>
                        <TableCell align="right">Active</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(() => {
                        const map = new Map<string, { name: string; total: number; completed: number; active: number }>();
                        filteredRequests.forEach((r) => {
                          const name = r.facilitatorName || r.assignedPersonnelName || 'Unassigned';
                          const cur = map.get(name) || { name, total: 0, completed: 0, active: 0 };
                          cur.total += 1;
                          if (r.requestStatusCategorySnapshot === 'Completed' || r.requestStatusCategorySnapshot === 'Closed') cur.completed += 1;
                          else cur.active += 1;
                          map.set(name, cur);
                        });
                        return Array.from(map.values()).map((row) => (
                          <TableRow key={row.name}>
                            <TableCell>{row.name}</TableCell>
                            <TableCell align="right">{row.total}</TableCell>
                            <TableCell align="right">{row.completed}</TableCell>
                            <TableCell align="right">{row.active}</TableCell>
                          </TableRow>
                        ));
                      })()}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Typography variant="subtitle1" gutterBottom>
                  Requests by Assigned Department
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Department</TableCell>
                        <TableCell align="right">Total</TableCell>
                        <TableCell align="right">Avg Turnaround (Days)</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(() => {
                        const map = new Map<string, { name: string; total: number; daysSum: number; daysCount: number }>();
                        filteredRequests.forEach((r) => {
                          const name = r.assignedDepartmentName || 'Unassigned';
                          const cur = map.get(name) || { name, total: 0, daysSum: 0, daysCount: 0 };
                          cur.total += 1;
                          if (r.releasedAt || r.completedAt) {
                            const d = daysBetween(r.requestDate, r.releasedAt || r.completedAt);
                            if (d !== null) {
                              cur.daysSum += d;
                              cur.daysCount += 1;
                            }
                          }
                          map.set(name, cur);
                        });
                        return Array.from(map.values()).map((row) => (
                          <TableRow key={row.name}>
                            <TableCell>{row.name}</TableCell>
                            <TableCell align="right">{row.total}</TableCell>
                            <TableCell align="right">
                              {row.daysCount > 0 ? (row.daysSum / row.daysCount).toFixed(1) : '—'}
                            </TableCell>
                          </TableRow>
                        ));
                      })()}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}
    </Box>
  );
};
