import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Papa from 'papaparse';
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
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { createStudent, fetchStudentsPage, fetchStudentStatuses, updateStudent, type StudentInput } from '@/services/students/studentService';
import type { PageCursor } from '@/services/firebase/pagination';
import { fetchPrograms } from '@/services/settings/settingsService';
import { ACADEMIC_YEARS, YEAR_LEVELS } from '@/config/constants';
import type { GenderOption, Program, Student, StudentStatus } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { LoadMoreBar } from '@/components/common/LoadMoreBar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { exportRowsToCsv, getReadableErrorMessage } from '@/utils';

const defaultForm = (defaultStatus?: StudentStatus): StudentInput => ({
  studentId: '', firstName: '', middleName: '', lastName: '', suffix: '',
  gender: 'Prefer not to say', birthDate: '', contactNumber: '', email: '',
  programId: '', programName: '', programCode: '', yearLevel: '1st Year', academicYear: '2026-2027',
  studentStatusId: defaultStatus?.id ?? '', studentStatusName: defaultStatus?.statusName ?? '', remarks: '',
});

export const StudentsPage: React.FC = () => {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const canCreate = can('students', 'create');
  const canEdit = can('students', 'edit');
  const canImport = can('students', 'import');
  const canExport = can('students', 'export');

  const [students, setStudents] = useState<Student[]>([]);
  const [cursor, setCursor] = useState<PageCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [statuses, setStatuses] = useState<StudentStatus[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [statusFilter, setStatusFilter] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentInput>(defaultForm());
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [page, st, p] = await Promise.all([fetchStudentsPage(250, null), fetchStudentStatuses(false), fetchPrograms(false)]);
      setStudents(page.items);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
      setStatuses(st);
      setPrograms(p);
    } catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
    finally { setLoading(false); }
  }, [enqueueSnackbar]);

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchStudentsPage(250, cursor);
      setStudents((prev) => [...prev, ...page.items]);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => { loadData(); }, [loadData]);

  const statusColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of statuses) map.set(st.id, st.color);
    return map;
  }, [statuses]);

  const filteredStudents = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (statusFilter && s.studentStatusId !== statusFilter) return false;
      if (programFilter && s.programId !== programFilter) return false;
      if (yearFilter && s.academicYear !== yearFilter) return false;
      if (q) return s.studentId.toLowerCase().includes(q) || s.fullName.toLowerCase().includes(q) || (s.email ?? '').toLowerCase().includes(q);
      return true;
    });
  }, [students, debouncedSearch, statusFilter, programFilter, yearFilter]);

  const academicYearsInData = useMemo(() => Array.from(new Set([...ACADEMIC_YEARS, ...students.map((s) => s.academicYear).filter(Boolean)])).sort().reverse(), [students]);

  const handleSave = async () => {
    if (!userProfile) return;
    if (!form.studentId.trim() || !form.firstName.trim() || !form.lastName.trim()) {
      enqueueSnackbar('Student ID, First Name, and Last Name are required.', { variant: 'warning' });
      return;
    }
    const prog = programs.find((p) => p.id === form.programId);
    const stat = statuses.find((s) => s.id === form.studentStatusId);
    const payload: StudentInput = {
      ...form,
      programName: prog?.programName ?? form.programName,
      programCode: prog?.programCode ?? form.programCode,
      studentStatusName: stat?.statusName ?? form.studentStatusName,
    };
    setSaving(true);
    try {
      if (editing) { await updateStudent(editing.id, payload, editing, userProfile); enqueueSnackbar('Student record updated.', { variant: 'success' }); }
      else { await createStudent(payload, userProfile); enqueueSnackbar('Student added to master list.', { variant: 'success' }); }
      setDialogOpen(false);
      await loadData();
    } catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
    finally { setSaving(false); }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `registraria-students-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Student ID', 'First Name', 'Middle Name', 'Last Name', 'Suffix', 'Gender', 'Birth Date', 'Contact Number', 'Email', 'Program Code', 'Program Name', 'Year Level', 'Academic Year', 'Status'],
      filteredStudents.map((s) => [s.studentId, s.firstName, s.middleName, s.lastName, s.suffix, s.gender, s.birthDate, s.contactNumber, s.email, s.programCode, s.programName, s.yearLevel, s.academicYear, s.studentStatusName])
    );
    enqueueSnackbar(`Exported ${filteredStudents.length} student records.`, { variant: 'success' });
  };

  const handleImportCsv = (file: File) => {
    if (!userProfile) return;
    setImporting(true);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        let created = 0; let skipped = 0;
        const defaultStatus = statuses.find((s) => s.isDefault && s.isActive) ?? statuses[0];
        for (const row of results.data) {
          const sid = (row['Student ID'] || row['studentId'] || '').trim();
          const first = (row['First Name'] || row['firstName'] || '').trim();
          const last = (row['Last Name'] || row['lastName'] || '').trim();
          if (!sid || !first || !last) { skipped++; continue; }
          const statusName = (row['Status'] || row['studentStatusName'] || '').trim();
          const matchedStatus = statuses.find((s) => s.statusName.toLowerCase() === statusName.toLowerCase()) ?? defaultStatus;
          const progCode = (row['Program Code'] || row['programCode'] || '').trim();
          const progName = (row['Program Name'] || row['programName'] || '').trim();
          const matchedProg = programs.find((p) => (progCode && p.programCode.toLowerCase() === progCode.toLowerCase()) || (progName && p.programName.toLowerCase() === progName.toLowerCase()));
          try {
            await createStudent({
              studentId: sid, firstName: first, middleName: (row['Middle Name'] || row['middleName'] || '').trim(), lastName: last, suffix: (row['Suffix'] || row['suffix'] || '').trim(),
              gender: ((row['Gender'] || row['gender'] || 'Prefer not to say') as GenderOption), birthDate: (row['Birth Date'] || row['birthDate'] || '').trim(),
              contactNumber: (row['Contact Number'] || row['contactNumber'] || '').trim(), email: (row['Email'] || row['email'] || '').trim(),
              programId: matchedProg?.id ?? '', programName: matchedProg?.programName ?? progName, programCode: matchedProg?.programCode ?? progCode,
              yearLevel: (row['Year Level'] || row['yearLevel'] || '1st Year').trim(), academicYear: (row['Academic Year'] || row['academicYear'] || '2026-2027').trim(),
              studentStatusId: matchedStatus?.id ?? '', studentStatusName: matchedStatus?.statusName ?? statusName,
            }, userProfile);
            created++;
          } catch { skipped++; }
        }
        setImporting(false);
        enqueueSnackbar(`CSV import complete: ${created} added, ${skipped} skipped.`, { variant: created > 0 ? 'success' : 'warning' });
        await loadData();
      },
      error: () => { setImporting(false); enqueueSnackbar('Failed to parse CSV file.', { variant: 'error' }); },
    });
  };

  const columns: GridColDef<Student>[] = useMemo(() => [
    { field: 'studentId', headerName: 'Student ID', width: 140, renderCell: ({ row }) => <Typography variant="body2" fontWeight={600} color="primary">{row.studentId}</Typography> },
    { field: 'fullName', headerName: 'Full Name', flex: 1.3, minWidth: 200 },
    { field: 'programName', headerName: 'Course / Program', flex: 1.2, minWidth: 180, valueGetter: (_v, row) => row.programCode ? `${row.programCode} — ${row.programName}` : row.programName || '—' },
    { field: 'yearLevel', headerName: 'Year Level', width: 120 },
    { field: 'academicYear', headerName: 'Academic Year', width: 130 },
    { field: 'studentStatusName', headerName: 'Status', width: 165, renderCell: ({ row }) => <StatusChip label={row.studentStatusName || 'Unclassified'} hexColor={statusColorMap.get(row.studentStatusId) ?? '#475569'} /> },
    {
      field: 'actions', headerName: 'Actions', width: 115, sortable: false, filterable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={0.5}>
          <Tooltip title="View Profile"><IconButton size="small" onClick={() => navigate(`/students/${row.id}`)}><VisibilityOutlinedIcon fontSize="small" /></IconButton></Tooltip>
          {canEdit && <Tooltip title="Edit Student"><IconButton size="small" onClick={() => { setEditing(row); setForm({ studentId: row.studentId, firstName: row.firstName, middleName: row.middleName, lastName: row.lastName, suffix: row.suffix, gender: row.gender, birthDate: row.birthDate, contactNumber: row.contactNumber, email: row.email, programId: row.programId, programName: row.programName, programCode: row.programCode, yearLevel: row.yearLevel, academicYear: row.academicYear, studentStatusId: row.studentStatusId, studentStatusName: row.studentStatusName, remarks: row.remarks ?? '' }); setDialogOpen(true); }}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>}
        </Stack>
      ),
    },
  ], [statusColorMap, canEdit, navigate]);

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Student Master List"
        subtitle="Centralized registry of all students across all academic statuses — enrolled, graduated, transferred, dropped, and alumni."
        actions={
          <>
            {canImport && <Button component="label" variant="outlined" startIcon={<FileUploadOutlinedIcon />} disabled={importing}>{importing ? 'Importing...' : 'Import CSV'}<input type="file" hidden accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImportCsv(f); e.target.value = ''; }} /></Button>}
            {canExport && <Button variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={handleExportCsv}>Export CSV</Button>}
            {canCreate && <Button variant="contained" startIcon={<PersonAddOutlinedIcon />} onClick={() => { const def = statuses.find((st) => st.isDefault && st.isActive) ?? statuses.find((st) => st.isActive); setEditing(null); setForm(defaultForm(def)); setDialogOpen(true); }}>Add Student</Button>}
          </>
        }
      />
      <Card sx={{ p: 2, mb: 2.5 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}><TextField fullWidth size="small" placeholder="Search by Student ID, Name, or Email..." value={search} onChange={(e) => setSearch(e.target.value)} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} /></Grid>
          <Grid item xs={12} sm={4} md={2.5}><FormControl fullWidth size="small"><InputLabel>Student Status</InputLabel><Select label="Student Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><MenuItem value="">All Statuses</MenuItem>{statuses.map((s) => <MenuItem key={s.id} value={s.id}>{s.statusName}</MenuItem>)}</Select></FormControl></Grid>
          <Grid item xs={12} sm={4} md={3}><FormControl fullWidth size="small"><InputLabel>Course / Program</InputLabel><Select label="Course / Program" value={programFilter} onChange={(e) => setProgramFilter(e.target.value)}><MenuItem value="">All Programs</MenuItem>{programs.map((p) => <MenuItem key={p.id} value={p.id}>{p.programCode} — {p.programName}</MenuItem>)}</Select></FormControl></Grid>
          <Grid item xs={12} sm={4} md={2.5}><FormControl fullWidth size="small"><InputLabel>Academic Year</InputLabel><Select label="Academic Year" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}><MenuItem value="">All Years</MenuItem>{academicYearsInData.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl></Grid>
        </Grid>
      </Card>
      <Card>
        <Box sx={{ height: 580 }}>
          <DataGrid rows={filteredStudents} columns={columns} loading={loading} pageSizeOptions={[25, 50, 100]} initialState={{ pagination: { paginationModel: { pageSize: 25 } } }} disableRowSelectionOnClick onRowDoubleClick={({ row }) => navigate(`/students/${row.id}`)} sx={{ border: 0 }} />
        </Box>
        <LoadMoreBar loadedCount={students.length} hasMore={hasMore} loadingMore={loadingMore} onLoadMore={handleLoadMore} />
      </Card>

      <Dialog open={dialogOpen} onClose={saving ? undefined : () => setDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editing ? 'Edit Student Record' : 'Add New Student'}</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid item xs={12} sm={6} md={4}><TextField required fullWidth label="Student ID" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={4}><FormControl fullWidth><InputLabel>Student Status</InputLabel><Select label="Student Status" value={form.studentStatusId} onChange={(e) => setForm({ ...form, studentStatusId: e.target.value })}>{statuses.filter((s) => s.isActive || s.id === form.studentStatusId).map((s) => <MenuItem key={s.id} value={s.id}>{s.statusName}</MenuItem>)}</Select></FormControl></Grid>
            <Grid item xs={12} sm={6} md={4}><FormControl fullWidth><InputLabel>Gender</InputLabel><Select label="Gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as GenderOption })}><MenuItem value="Male">Male</MenuItem><MenuItem value="Female">Female</MenuItem><MenuItem value="Other">Other</MenuItem><MenuItem value="Prefer not to say">Prefer not to say</MenuItem></Select></FormControl></Grid>
            <Grid item xs={12} sm={6} md={3.5}><TextField required fullWidth label="First Name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={3}><TextField fullWidth label="Middle Name" value={form.middleName} onChange={(e) => setForm({ ...form, middleName: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={3.5}><TextField required fullWidth label="Last Name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={2}><TextField fullWidth label="Suffix" value={form.suffix} onChange={(e) => setForm({ ...form, suffix: e.target.value })} /></Grid>
            <Grid item xs={12} sm={4}><TextField fullWidth type="date" label="Birth Date" InputLabelProps={{ shrink: true }} value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} /></Grid>
            <Grid item xs={12} sm={4}><TextField fullWidth label="Contact Number" value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} /></Grid>
            <Grid item xs={12} sm={4}><TextField fullWidth type="email" label="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6}>
              {programs.length > 0 ? (
                <FormControl fullWidth><InputLabel>Course / Program</InputLabel><Select label="Course / Program" value={form.programId} onChange={(e) => setForm({ ...form, programId: e.target.value })}><MenuItem value="">Select Program</MenuItem>{programs.filter((p) => p.isActive || p.id === form.programId).map((p) => <MenuItem key={p.id} value={p.id}>{p.programCode} — {p.programName}</MenuItem>)}</Select></FormControl>
              ) : (
                <TextField fullWidth label="Course / Program" value={form.programName} onChange={(e) => setForm({ ...form, programName: e.target.value })} />
              )}
            </Grid>
            <Grid item xs={12} sm={3}><FormControl fullWidth><InputLabel>Year Level</InputLabel><Select label="Year Level" value={form.yearLevel} onChange={(e) => setForm({ ...form, yearLevel: e.target.value })}>{YEAR_LEVELS.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl></Grid>
            <Grid item xs={12} sm={3}><FormControl fullWidth><InputLabel>Academic Year</InputLabel><Select label="Academic Year" value={form.academicYear} onChange={(e) => setForm({ ...form, academicYear: e.target.value })}>{ACADEMIC_YEARS.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl></Grid>
            <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Remarks / Notes" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}><Button onClick={() => setDialogOpen(false)} color="inherit" disabled={saving}>Cancel</Button><Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Student'}</Button></DialogActions>
      </Dialog>
    </Box>
  );
};
