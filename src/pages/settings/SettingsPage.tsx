import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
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
  FormControlLabel,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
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
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { useSettings } from '@/contexts/SettingsContext';
import {
  createDepartment,
  createProgram,
  fetchDepartments,
  fetchPrograms,
  removeBrandingImage,
  saveSchoolSettings,
  updateDepartment,
  updateProgram,
  uploadBrandingImage,
} from '@/services/settings/settingsService';
import type { Department, Program, SchoolSettings } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { getReadableErrorMessage } from '@/utils';

export const SettingsPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { settings, applyPreviewSettings } = useSettings();
  const { enqueueSnackbar } = useSnackbar();

  const canConfigure = can('settings', 'configure');
  const [tab, setTab] = useState(0);
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [deptDialog, setDeptDialog] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptForm, setDeptForm] = useState({ departmentName: '', departmentCode: '', description: '', isActive: true });

  const [progDialog, setProgDialog] = useState(false);
  const [editingProg, setEditingProg] = useState<Program | null>(null);
  const [progForm, setProgForm] = useState({ programCode: '', programName: '', departmentId: '', description: '', isActive: true });

  useEffect(() => { setForm(settings); }, [settings]);
  useEffect(() => () => applyPreviewSettings(null), [applyPreviewSettings]);

  const loadOrgData = useCallback(async () => {
    try {
      const [d, p] = await Promise.all([fetchDepartments(false), fetchPrograms(false)]);
      setDepartments(d);
      setPrograms(p);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  }, [enqueueSnackbar]);

  useEffect(() => { loadOrgData(); }, [loadOrgData]);

  const handleFieldChange = <K extends keyof SchoolSettings>(key: K, value: SchoolSettings[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'primaryColor' || key === 'secondaryColor' || key === 'accentColor' || key === 'themeMode') {
        applyPreviewSettings({ [key]: value });
      }
      return next;
    });
  };

  const handleSaveSettings = async () => {
    if (!userProfile) return;
    setSaving(true);
    try {
      await saveSchoolSettings(form, userProfile, settings);
      applyPreviewSettings(null);
      enqueueSnackbar('School branding and settings saved.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (file: File, kind: 'logo' | 'secondaryLogo' | 'loginBackground') => {
    if (!userProfile) return;
    setUploading(kind);
    try {
      const oldPath = kind === 'logo' ? form.logoStoragePath : kind === 'secondaryLogo' ? form.secondaryLogoStoragePath : form.loginBackgroundStoragePath;
      const { url, storagePath } = await uploadBrandingImage(file, kind);
      const updates: Partial<SchoolSettings> =
        kind === 'logo' ? { logoUrl: url, logoStoragePath: storagePath }
        : kind === 'secondaryLogo' ? { secondaryLogoUrl: url, secondaryLogoStoragePath: storagePath }
        : { loginBackgroundUrl: url, loginBackgroundStoragePath: storagePath };
      setForm((prev) => ({ ...prev, ...updates }));
      await saveSchoolSettings({ ...form, ...updates }, userProfile, settings);
      if (oldPath) await removeBrandingImage(oldPath);
      enqueueSnackbar('Image uploaded and saved.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setUploading(null);
    }
  };

  const handleRemoveImage = async (kind: 'logo' | 'secondaryLogo' | 'loginBackground') => {
    if (!userProfile) return;
    const oldPath = kind === 'logo' ? form.logoStoragePath : kind === 'secondaryLogo' ? form.secondaryLogoStoragePath : form.loginBackgroundStoragePath;
    const updates: Partial<SchoolSettings> =
      kind === 'logo' ? { logoUrl: '', logoStoragePath: '' }
      : kind === 'secondaryLogo' ? { secondaryLogoUrl: '', secondaryLogoStoragePath: '' }
      : { loginBackgroundUrl: '', loginBackgroundStoragePath: '' };
    try {
      if (oldPath) await removeBrandingImage(oldPath);
      setForm((prev) => ({ ...prev, ...updates }));
      await saveSchoolSettings({ ...form, ...updates }, userProfile, settings);
      enqueueSnackbar('Image removed.', { variant: 'info' });
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const saveDept = async () => {
    if (!userProfile || !deptForm.departmentName.trim()) return;
    try {
      if (editingDept) { await updateDepartment(editingDept.id, deptForm, userProfile); enqueueSnackbar('Department updated.', { variant: 'success' }); }
      else { await createDepartment(deptForm, userProfile); enqueueSnackbar('Department created.', { variant: 'success' }); }
      setDeptDialog(false);
      await loadOrgData();
    } catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
  };

  const saveProg = async () => {
    if (!userProfile || !progForm.programName.trim() || !progForm.programCode.trim()) return;
    const dept = departments.find((d) => d.id === progForm.departmentId);
    try {
      if (editingProg) { await updateProgram(editingProg.id, { ...progForm, departmentName: dept?.departmentName ?? '' }, userProfile); enqueueSnackbar('Program updated.', { variant: 'success' }); }
      else { await createProgram({ ...progForm, departmentName: dept?.departmentName ?? '' }, userProfile); enqueueSnackbar('Program created.', { variant: 'success' }); }
      setProgDialog(false);
      await loadOrgData();
    } catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
  };

  const renderUploadCard = (title: string, hint: string, kind: 'logo' | 'secondaryLogo' | 'loginBackground', imageUrl: string) => (
    <Paper variant="outlined" sx={{ p: 2.5, height: '100%' }}>
      <Typography variant="subtitle2" gutterBottom>{title}</Typography>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>{hint}</Typography>
      <Box sx={{ height: 120, borderRadius: 2, border: '1px dashed', borderColor: 'divider', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover', mb: 2, overflow: 'hidden' }}>
        {imageUrl ? <Box component="img" src={imageUrl} alt={title} sx={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} /> : <Typography variant="caption" color="text.disabled">No image uploaded</Typography>}
      </Box>
      {canConfigure && (
        <Stack direction="row" spacing={1}>
          <Button component="label" size="small" variant="outlined" startIcon={<CloudUploadOutlinedIcon />} disabled={uploading === kind}>
            {uploading === kind ? 'Uploading...' : imageUrl ? 'Replace' : 'Upload'}
            <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f, kind); e.target.value = ''; }} />
          </Button>
          {imageUrl && <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => handleRemoveImage(kind)}>Remove</Button>}
        </Stack>
      )}
    </Paper>
  );

  return (
    <Box>
      <PageHeader
        title="System Settings"
        subtitle="Configure institutional branding, school logos, theme colors, departments, and academic programs."
        actions={tab < 2 && canConfigure && <Button variant="contained" startIcon={<SaveOutlinedIcon />} onClick={handleSaveSettings} disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</Button>}
      />
      {!canConfigure && <Alert severity="info" sx={{ mb: 2 }}>You have read-only access to school settings.</Alert>}
      <Card sx={{ mb: 2.5 }}>
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 2 }}>
          <Tab label="School Information" />
          <Tab label="Logos & Branding" />
          <Tab label="Departments" />
          <Tab label="Programs / Courses" />
        </Tabs>
      </Card>

      {tab === 0 && (
        <Card><CardContent sx={{ p: 3 }}>
          <Grid container spacing={2.5}>
            <Grid item xs={12} md={6}><TextField fullWidth label="Official School Name" value={form.schoolName} disabled={!canConfigure} onChange={(e) => handleFieldChange('schoolName', e.target.value)} /></Grid>
            <Grid item xs={12} md={6}><TextField fullWidth label="School Short Name / App Title" value={form.schoolShortName} disabled={!canConfigure} onChange={(e) => handleFieldChange('schoolShortName', e.target.value)} /></Grid>
            <Grid item xs={12} md={6}><TextField fullWidth label="Registrar's Office Name" value={form.registrarOfficeName} disabled={!canConfigure} onChange={(e) => handleFieldChange('registrarOfficeName', e.target.value)} /></Grid>
            <Grid item xs={12} md={6}><TextField fullWidth label="Official Email Address" value={form.officialEmail} disabled={!canConfigure} onChange={(e) => handleFieldChange('officialEmail', e.target.value)} /></Grid>
            <Grid item xs={12}><TextField fullWidth label="School Tagline / Description" value={form.schoolTagline} disabled={!canConfigure} multiline rows={2} onChange={(e) => handleFieldChange('schoolTagline', e.target.value)} /></Grid>
            <Grid item xs={12}><TextField fullWidth label="School Address" value={form.schoolAddress} disabled={!canConfigure} onChange={(e) => handleFieldChange('schoolAddress', e.target.value)} /></Grid>
            <Grid item xs={12} md={6}><TextField fullWidth label="Contact Number" value={form.contactNumber} disabled={!canConfigure} onChange={(e) => handleFieldChange('contactNumber', e.target.value)} /></Grid>
            <Grid item xs={12} md={6}><TextField fullWidth label="School Website" value={form.website} disabled={!canConfigure} onChange={(e) => handleFieldChange('website', e.target.value)} /></Grid>
          </Grid>
        </CardContent></Card>
      )}

      {tab === 1 && (
        <Stack spacing={3}>
          <Grid container spacing={2.5}>
            <Grid item xs={12} md={4}>{renderUploadCard('Primary School Logo', 'Used in sidebar, login, receipts, checklists, and public QR tracking.', 'logo', form.logoUrl)}</Grid>
            <Grid item xs={12} md={4}>{renderUploadCard('Secondary Logo (Optional)', 'Optional seal or emblem for official documents.', 'secondaryLogo', form.secondaryLogoUrl)}</Grid>
            <Grid item xs={12} md={4}>{renderUploadCard('Login Page Background (Optional)', 'Optional campus banner behind Google Sign-In.', 'loginBackground', form.loginBackgroundUrl)}</Grid>
          </Grid>
          <Card><CardContent sx={{ p: 3 }}>
            <Typography variant="subtitle1" gutterBottom>Theme &amp; Brand Colors (Live Preview)</Typography>
            <Grid container spacing={3} alignItems="center">
              <Grid item xs={12} sm={3}><Stack direction="row" spacing={1.5} alignItems="center"><input type="color" value={form.primaryColor} disabled={!canConfigure} onChange={(e) => handleFieldChange('primaryColor', e.target.value)} style={{ width: 44, height: 40, border: 'none', cursor: 'pointer' }} /><TextField size="small" label="Primary Color" value={form.primaryColor} disabled={!canConfigure} onChange={(e) => handleFieldChange('primaryColor', e.target.value)} /></Stack></Grid>
              <Grid item xs={12} sm={3}><Stack direction="row" spacing={1.5} alignItems="center"><input type="color" value={form.secondaryColor} disabled={!canConfigure} onChange={(e) => handleFieldChange('secondaryColor', e.target.value)} style={{ width: 44, height: 40, border: 'none', cursor: 'pointer' }} /><TextField size="small" label="Secondary Color" value={form.secondaryColor} disabled={!canConfigure} onChange={(e) => handleFieldChange('secondaryColor', e.target.value)} /></Stack></Grid>
              <Grid item xs={12} sm={3}><Stack direction="row" spacing={1.5} alignItems="center"><input type="color" value={form.accentColor} disabled={!canConfigure} onChange={(e) => handleFieldChange('accentColor', e.target.value)} style={{ width: 44, height: 40, border: 'none', cursor: 'pointer' }} /><TextField size="small" label="Accent Color" value={form.accentColor} disabled={!canConfigure} onChange={(e) => handleFieldChange('accentColor', e.target.value)} /></Stack></Grid>
              <Grid item xs={12} sm={3}><FormControl fullWidth size="small" disabled={!canConfigure}><InputLabel>Appearance</InputLabel><Select label="Appearance" value={form.themeMode} onChange={(e) => handleFieldChange('themeMode', e.target.value as 'light' | 'dark')}><MenuItem value="light">Light Theme</MenuItem><MenuItem value="dark">Dark Theme</MenuItem></Select></FormControl></Grid>
            </Grid>
            <Divider sx={{ my: 2.5 }} />
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Button variant="contained" color="primary">Primary Button</Button>
              <Button variant="contained" color="secondary">Secondary Button</Button>
              <StatusChip label="Brand Accent Preview" hexColor={form.accentColor} />
            </Stack>
          </CardContent></Card>
        </Stack>
      )}

      {tab === 2 && (
        <Card><CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="subtitle1">Departments</Typography>
            {canConfigure && <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => { setEditingDept(null); setDeptForm({ departmentName: '', departmentCode: '', description: '', isActive: true }); setDeptDialog(true); }}>Add Department</Button>}
          </Stack>
          <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Code</TableCell><TableCell>Department Name</TableCell><TableCell>Description</TableCell><TableCell>Status</TableCell>{canConfigure && <TableCell align="right">Actions</TableCell>}</TableRow></TableHead><TableBody>
            {departments.length === 0 ? <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4 }}>No departments configured yet.</TableCell></TableRow> : departments.map((d) => (
              <TableRow key={d.id} hover>
                <TableCell>{d.departmentCode}</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{d.departmentName}</TableCell>
                <TableCell>{d.description || '—'}</TableCell>
                <TableCell><StatusChip label={d.isActive ? 'Active' : 'Inactive'} hexColor={d.isActive ? '#15803D' : '#64748B'} /></TableCell>
                {canConfigure && <TableCell align="right"><IconButton size="small" onClick={() => { setEditingDept(d); setDeptForm({ departmentName: d.departmentName, departmentCode: d.departmentCode, description: d.description, isActive: d.isActive }); setDeptDialog(true); }}><EditOutlinedIcon fontSize="small" /></IconButton></TableCell>}
              </TableRow>
            ))}
          </TableBody></Table></TableContainer>
        </CardContent></Card>
      )}

      {tab === 3 && (
        <Card><CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="subtitle1">Programs / Courses</Typography>
            {canConfigure && <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => { setEditingProg(null); setProgForm({ programCode: '', programName: '', departmentId: '', description: '', isActive: true }); setProgDialog(true); }}>Add Program</Button>}
          </Stack>
          <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Code</TableCell><TableCell>Program Name</TableCell><TableCell>Department</TableCell><TableCell>Status</TableCell>{canConfigure && <TableCell align="right">Actions</TableCell>}</TableRow></TableHead><TableBody>
            {programs.length === 0 ? <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4 }}>No programs configured yet.</TableCell></TableRow> : programs.map((p) => (
              <TableRow key={p.id} hover>
                <TableCell>{p.programCode}</TableCell>
                <TableCell>{p.programName}</TableCell>
                <TableCell>{p.departmentName || '—'}</TableCell>
                <TableCell><StatusChip label={p.isActive ? 'Active' : 'Inactive'} hexColor={p.isActive ? '#15803D' : '#64748B'} /></TableCell>
                {canConfigure && <TableCell align="right"><IconButton size="small" onClick={() => { setEditingProg(p); setProgForm({ programCode: p.programCode, programName: p.programName, departmentId: p.departmentId ?? '', description: p.description ?? '', isActive: p.isActive }); setProgDialog(true); }}><EditOutlinedIcon fontSize="small" /></IconButton></TableCell>}
              </TableRow>
            ))}
          </TableBody></Table></TableContainer>
        </CardContent></Card>
      )}

      <Dialog open={deptDialog} onClose={() => setDeptDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editingDept ? 'Edit Department' : 'Add Department'}</DialogTitle>
        <DialogContent dividers><Stack spacing={2} sx={{ mt: 0.5 }}>
          <TextField label="Department Code" value={deptForm.departmentCode} onChange={(e) => setDeptForm({ ...deptForm, departmentCode: e.target.value })} />
          <TextField required label="Department Name" value={deptForm.departmentName} onChange={(e) => setDeptForm({ ...deptForm, departmentName: e.target.value })} />
          <TextField label="Description" multiline rows={2} value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
          <FormControlLabel control={<Switch checked={deptForm.isActive} onChange={(e) => setDeptForm({ ...deptForm, isActive: e.target.checked })} />} label="Active" />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setDeptDialog(false)} color="inherit">Cancel</Button><Button variant="contained" onClick={saveDept}>Save</Button></DialogActions>
      </Dialog>

      <Dialog open={progDialog} onClose={() => setProgDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editingProg ? 'Edit Program' : 'Add Program'}</DialogTitle>
        <DialogContent dividers><Stack spacing={2} sx={{ mt: 0.5 }}>
          <TextField required label="Program Code (e.g., BSIT)" value={progForm.programCode} onChange={(e) => setProgForm({ ...progForm, programCode: e.target.value })} />
          <TextField required label="Program / Course Name" value={progForm.programName} onChange={(e) => setProgForm({ ...progForm, programName: e.target.value })} />
          <FormControl fullWidth><InputLabel>Department</InputLabel><Select label="Department" value={progForm.departmentId} onChange={(e) => setProgForm({ ...progForm, departmentId: e.target.value })}><MenuItem value="">None</MenuItem>{departments.map((d) => <MenuItem key={d.id} value={d.id}>{d.departmentName}</MenuItem>)}</Select></FormControl>
          <TextField label="Description" multiline rows={2} value={progForm.description} onChange={(e) => setProgForm({ ...progForm, description: e.target.value })} />
          <FormControlLabel control={<Switch checked={progForm.isActive} onChange={(e) => setProgForm({ ...progForm, isActive: e.target.checked })} />} label="Active" />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setProgDialog(false)} color="inherit">Cancel</Button><Button variant="contained" onClick={saveProg}>Save</Button></DialogActions>
      </Dialog>
    </Box>
  );
};
