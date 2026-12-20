import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import AddIcon from '@mui/icons-material/Add';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { useSettings } from '@/contexts/SettingsContext';
import { addStudentAcademicHistory, fetchStudentAcademicHistory, fetchStudentById, fetchStudentStatuses } from '@/services/students/studentService';
import { fetchDocumentRequestsByStudent } from '@/services/documentRequests/documentRequestService';
import { fetchDocumentsByStudent } from '@/services/documents/documentService';
import { fetchPrograms } from '@/services/settings/settingsService';
import { ACADEMIC_YEARS, YEAR_LEVELS } from '@/config/constants';
import type { DocumentRequest, Program, RepositoryDocument, Student, StudentAcademicHistory, StudentStatus } from '@/types';
import { LoadingScreen } from '@/components/common/LoadingScreen';
import { PageHeader } from '@/components/common/PageHeader';
import { getAvailabilityColor, StatusChip } from '@/components/common/StatusChip';
import { SchoolBrandLogo } from '@/components/common/SchoolBrandLogo';
import { formatDate, formatDateTime, getReadableErrorMessage, openSafeExternalUrl } from '@/utils';

export const StudentProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { settings } = useSettings();
  const { enqueueSnackbar } = useSnackbar();

  const [tab, setTab] = useState(0);
  const [student, setStudent] = useState<Student | null>(null);
  const [statuses, setStatuses] = useState<StudentStatus[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [history, setHistory] = useState<StudentAcademicHistory[]>([]);
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [documents, setDocuments] = useState<RepositoryDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyDialog, setHistoryDialog] = useState(false);
  const [histForm, setHistForm] = useState({ programId: '', yearLevel: '1st Year', academicYear: '2026-2027', startDate: new Date().toISOString().slice(0, 10), endDate: '', remarks: '' });

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [s, st, p, h, reqs, docs] = await Promise.all([
        fetchStudentById(id), fetchStudentStatuses(false), fetchPrograms(false),
        fetchStudentAcademicHistory(id), fetchDocumentRequestsByStudent(id), fetchDocumentsByStudent(id),
      ]);
      setStudent(s); setStatuses(st); setPrograms(p); setHistory(h); setRequests(reqs); setDocuments(docs);
    } catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
    finally { setLoading(false); }
  }, [id, enqueueSnackbar]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleAddHistory = async () => {
    if (!student || !userProfile) return;
    const prog = programs.find((p) => p.id === histForm.programId);
    try {
      await addStudentAcademicHistory({
        studentDocId: student.id, studentId: student.studentId,
        programId: histForm.programId || student.programId, programName: prog?.programName ?? student.programName,
        yearLevel: histForm.yearLevel, academicYear: histForm.academicYear, startDate: histForm.startDate, endDate: histForm.endDate, remarks: histForm.remarks,
      }, userProfile);
      enqueueSnackbar('Academic history entry added.', { variant: 'success' });
      setHistoryDialog(false);
      await loadData();
    } catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
  };

  if (loading) return <LoadingScreen message="Loading student profile..." />;
  if (!student) {
    return (
      <Box sx={{ py: 6, textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>Student Record Not Found</Typography>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/students')}>Back to Student Master List</Button>
      </Box>
    );
  }

  const statusColor = statuses.find((s) => s.id === student.studentStatusId)?.color ?? '#475569';
  const Field = ({ label, value }: { label: string; value?: string }) => (
    <Box><Typography variant="caption" color="text.secondary" display="block">{label}</Typography><Typography variant="body2" fontWeight={500}>{value || '—'}</Typography></Box>
  );

  return (
    <Box>
      <Box className="print-only" sx={{ mb: 3, pb: 2, borderBottom: '2px solid #1E293B' }}>
        <Stack direction="row" spacing={2} alignItems="center">
          <SchoolBrandLogo size={54} />
          <Box><Typography variant="h6" fontWeight={700}>{settings.schoolName}</Typography><Typography variant="body2">{settings.registrarOfficeName}</Typography><Typography variant="caption" color="text.secondary">{settings.schoolAddress}</Typography></Box>
        </Stack>
        <Typography variant="subtitle1" fontWeight={700} sx={{ mt: 2 }}>STUDENT INFORMATION SUMMARY</Typography>
      </Box>

      <Box className="no-print">
        <PageHeader
          title={student.fullName}
          subtitle={`Student ID: ${student.studentId} • ${student.programName || 'No Program Assigned'}`}
          actions={
            <>
              <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/students')}>Back</Button>
              {can('documentRequests', 'create') && <Button variant="outlined" startIcon={<DescriptionOutlinedIcon />} onClick={() => navigate(`/document-requests/new?studentId=${student.id}`)}>New Document Request</Button>}
              {can('students', 'print') && <Button variant="contained" startIcon={<PrintOutlinedIcon />} onClick={() => window.print()}>Print Summary</Button>}
            </>
          }
        />
      </Box>

      <Card sx={{ mb: 2.5 }} className="print-page"><CardContent>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
          <Box><Typography variant="overline" color="text.secondary">Institutional Record</Typography><Typography variant="h6">{student.fullName}</Typography><Typography variant="body2" color="text.secondary">{student.studentId} • {student.yearLevel} • AY {student.academicYear}</Typography></Box>
          <StatusChip label={student.studentStatusName || 'Unclassified'} hexColor={statusColor} size="medium" />
        </Stack>
      </CardContent></Card>

      <Card className="no-print" sx={{ mb: 2.5 }}>
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 2 }}>
          <Tab label="Personal Information" />
          <Tab label="Academic Information" />
          <Tab label={`Academic History (${history.length})`} />
          <Tab label={`Document Requests (${requests.length})`} />
          <Tab label={`Registered Documents (${documents.length})`} />
          <Tab label="Remarks & Notes" />
        </Tabs>
      </Card>

      {(tab === 0 || tab === 1) && (
        <Card><CardContent sx={{ p: 3 }}>
          {tab === 0 ? (
            <Grid container spacing={2.5}>
              <Grid item xs={12} sm={4}><Field label="Student ID" value={student.studentId} /></Grid>
              <Grid item xs={12} sm={4}><Field label="First Name" value={student.firstName} /></Grid>
              <Grid item xs={12} sm={4}><Field label="Middle Name" value={student.middleName} /></Grid>
              <Grid item xs={12} sm={4}><Field label="Last Name" value={student.lastName} /></Grid>
              <Grid item xs={12} sm={4}><Field label="Suffix" value={student.suffix} /></Grid>
              <Grid item xs={12} sm={4}><Field label="Gender" value={student.gender} /></Grid>
              <Grid item xs={12} sm={4}><Field label="Birth Date" value={formatDate(student.birthDate)} /></Grid>
              <Grid item xs={12} sm={4}><Field label="Contact Number" value={student.contactNumber} /></Grid>
              <Grid item xs={12} sm={4}><Field label="Email Address" value={student.email} /></Grid>
              <Grid item xs={12}><Divider /></Grid>
              <Grid item xs={12} sm={6}><Field label="Record Created" value={formatDateTime(student.createdAt)} /></Grid>
              <Grid item xs={12} sm={6}><Field label="Last Updated" value={formatDateTime(student.updatedAt)} /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={2.5}>
              <Grid item xs={12} sm={6}><Field label="Course / Program" value={student.programCode ? `${student.programCode} — ${student.programName}` : student.programName} /></Grid>
              <Grid item xs={12} sm={3}><Field label="Current Year Level" value={student.yearLevel} /></Grid>
              <Grid item xs={12} sm={3}><Field label="Academic Year" value={student.academicYear} /></Grid>
              <Grid item xs={12} sm={6}><Field label="Student Classification" value={student.studentStatusName} /></Grid>
            </Grid>
          )}
        </CardContent></Card>
      )}

      {tab === 2 && (
        <Card><CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="subtitle1">Academic History</Typography>
            {can('students', 'edit') && <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => { setHistForm({ programId: student.programId, yearLevel: student.yearLevel, academicYear: student.academicYear, startDate: new Date().toISOString().slice(0, 10), endDate: '', remarks: '' }); setHistoryDialog(true); }}>Add History Entry</Button>}
          </Stack>
          <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Academic Year</TableCell><TableCell>Program / Course</TableCell><TableCell>Year Level</TableCell><TableCell>Period</TableCell><TableCell>Remarks</TableCell></TableRow></TableHead><TableBody>
            {history.length === 0 ? <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4 }}>No academic history records yet.</TableCell></TableRow> : history.map((h) => (
              <TableRow key={h.id} hover><TableCell>{h.academicYear}</TableCell><TableCell>{h.programName}</TableCell><TableCell>{h.yearLevel}</TableCell><TableCell>{h.startDate || '—'} {h.endDate ? `to ${h.endDate}` : ''}</TableCell><TableCell>{h.remarks || '—'}</TableCell></TableRow>
            ))}
          </TableBody></Table></TableContainer>
        </CardContent></Card>
      )}

      {tab === 3 && (
        <Card><TableContainer><Table size="small"><TableHead><TableRow><TableCell>Reference #</TableCell><TableCell>Document Type</TableCell><TableCell>Request Date</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead><TableBody>
          {requests.length === 0 ? <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4 }}>No document requests found.</TableCell></TableRow> : requests.map((r) => (
            <TableRow key={r.id} hover><TableCell sx={{ fontWeight: 600 }}>{r.requestReferenceNumber}</TableCell><TableCell>{r.documentTypeNameSnapshot}</TableCell><TableCell>{formatDate(r.requestDate)}</TableCell><TableCell><StatusChip label={r.requestStatusNameSnapshot} hexColor={r.requestStatusColorSnapshot} /></TableCell><TableCell align="right"><Button size="small" onClick={() => navigate(`/document-requests/${r.id}`)}>View</Button></TableCell></TableRow>
          ))}
        </TableBody></Table></TableContainer></Card>
      )}

      {tab === 4 && (
        <Card><TableContainer><Table size="small"><TableHead><TableRow><TableCell>Reference #</TableCell><TableCell>Document Name</TableCell><TableCell>Type</TableCell><TableCell>AY</TableCell><TableCell>Availability</TableCell><TableCell>Physical Location</TableCell><TableCell align="right">External Link</TableCell></TableRow></TableHead><TableBody>
          {documents.length === 0 ? <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4 }}>No registered documents found.</TableCell></TableRow> : documents.map((d) => (
            <TableRow key={d.id} hover><TableCell sx={{ fontWeight: 600 }}>{d.documentReferenceNumber}</TableCell><TableCell>{d.documentName}</TableCell><TableCell>{d.documentTypeName}</TableCell><TableCell>{d.academicYear}</TableCell><TableCell><StatusChip label={d.availabilityStatus} hexColor={getAvailabilityColor(d.availabilityStatus)} /></TableCell><TableCell>{d.physicalLocationPath || '—'}</TableCell><TableCell align="right">{d.externalDocumentUrl ? <Button size="small" startIcon={<OpenInNewIcon fontSize="small" />} onClick={() => openSafeExternalUrl(d.externalDocumentUrl)}>Open</Button> : '—'}</TableCell></TableRow>
          ))}
        </TableBody></Table></TableContainer></Card>
      )}

      {tab === 5 && (
        <Card><CardContent sx={{ p: 3 }}><Typography variant="subtitle1" gutterBottom>Remarks and Notes</Typography><Typography variant="body2" color="text.secondary" whiteSpace="pre-wrap">{student.remarks || 'No remarks recorded.'}</Typography></CardContent></Card>
      )}

      <Dialog open={historyDialog} onClose={() => setHistoryDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Academic History Entry</DialogTitle>
        <DialogContent dividers><Stack spacing={2} sx={{ mt: 0.5 }}>
          <FormControl fullWidth><InputLabel>Program / Course</InputLabel><Select label="Program / Course" value={histForm.programId} onChange={(e) => setHistForm({ ...histForm, programId: e.target.value })}>{programs.map((p) => <MenuItem key={p.id} value={p.id}>{p.programCode} — {p.programName}</MenuItem>)}</Select></FormControl>
          <Grid container spacing={2}>
            <Grid item xs={6}><FormControl fullWidth><InputLabel>Year Level</InputLabel><Select label="Year Level" value={histForm.yearLevel} onChange={(e) => setHistForm({ ...histForm, yearLevel: e.target.value })}>{YEAR_LEVELS.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl></Grid>
            <Grid item xs={6}><FormControl fullWidth><InputLabel>Academic Year</InputLabel><Select label="Academic Year" value={histForm.academicYear} onChange={(e) => setHistForm({ ...histForm, academicYear: e.target.value })}>{ACADEMIC_YEARS.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}</Select></FormControl></Grid>
            <Grid item xs={6}><TextField fullWidth type="date" label="Start Date" InputLabelProps={{ shrink: true }} value={histForm.startDate} onChange={(e) => setHistForm({ ...histForm, startDate: e.target.value })} /></Grid>
            <Grid item xs={6}><TextField fullWidth type="date" label="End Date" InputLabelProps={{ shrink: true }} value={histForm.endDate} onChange={(e) => setHistForm({ ...histForm, endDate: e.target.value })} /></Grid>
          </Grid>
          <TextField fullWidth multiline rows={2} label="Remarks" value={histForm.remarks} onChange={(e) => setHistForm({ ...histForm, remarks: e.target.value })} />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setHistoryDialog(false)} color="inherit">Cancel</Button><Button variant="contained" onClick={handleAddHistory}>Save Entry</Button></DialogActions>
      </Dialog>
    </Box>
  );
};
