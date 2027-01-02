import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  CircularProgress,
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { useSettings } from '@/contexts/SettingsContext';
import { purgeAllDocumentRequestRecords } from '@/services/documentRequests/documentRequestService';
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
  const { can, isAdmin } = usePermissions();
  const { settings, applyPreviewSettings } = useSettings();
  const { enqueueSnackbar } = useSnackbar();

  const canConfigure = can('settings', 'configure');
  const [activeSection, setActiveSection] = useState<'hub' | 'school' | 'security' | 'branding' | 'org'>('hub');
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [purgeDialogOpen, setPurgeDialogOpen] = useState(false);
  const [purgeConfirmText, setPurgeConfirmText] = useState('');
  const [purging, setPurging] = useState(false);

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

  const handlePurgeRequests = async () => {
    if (!userProfile || purgeConfirmText !== 'DELETE') return;
    setPurging(true);
    try {
      const res = await purgeAllDocumentRequestRecords(userProfile);
      enqueueSnackbar(
        `Deleted ${res.requestsDeleted} request(s), ${res.requirementsDeleted} requirement(s), and ${res.statusHistoryDeleted} status history record(s).`,
        { variant: 'success' }
      );
      setPurgeDialogOpen(false);
      setPurgeConfirmText('');
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setPurging(false);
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

  const sectionCards: Array<{
    key: 'school' | 'security' | 'branding' | 'org';
    title: string;
    description: string;
    badge: string;
    color: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'school',
      title: 'School Information',
      description: 'Institution name, Registrar office details, address, and official contact information.',
      badge: form.schoolShortName || 'Profile',
      color: '#1B365D',
      icon: <SchoolOutlinedIcon fontSize="medium" />,
    },
    {
      key: 'security',
      title: 'Security & Governance',
      description: 'Login methods (Password, Gmail, Magic Link), message retention policy, and data maintenance.',
      badge: `${[form.loginMethods?.usernamePassword, form.loginMethods?.google ?? true, form.loginMethods?.emailMagicLink].filter(Boolean).length} login active`,
      color: '#DC2626',
      icon: <SecurityOutlinedIcon fontSize="medium" />,
    },
    {
      key: 'branding',
      title: 'Logos & Branding',
      description: 'Upload school logos, login background, and customize institutional theme colors.',
      badge: form.themeMode === 'dark' ? 'Dark Mode' : 'Light Mode',
      color: '#7C3AED',
      icon: <PaletteOutlinedIcon fontSize="medium" />,
    },
    {
      key: 'org',
      title: 'Departments & Programs',
      description: 'Visual hierarchy diagram and management for departments and academic programs/courses.',
      badge: `${departments.length} depts • ${programs.length} progs`,
      color: '#0284C7',
      icon: <AccountTreeOutlinedIcon fontSize="medium" />,
    },
  ];

  const activeCardMeta = sectionCards.find((c) => c.key === activeSection);

  return (
    <Box>
      <PageHeader
        title={activeSection === 'hub' ? 'System Settings' : `System Settings — ${activeCardMeta?.title || ''}`}
        subtitle={
          activeSection === 'hub'
            ? 'Select a configuration module below to manage institutional branding, security, departments, and programs.'
            : activeCardMeta?.description || ''
        }
        actions={
          <Stack direction="row" spacing={1}>
            {activeSection !== 'hub' && (
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<ArrowBackIcon />}
                onClick={() => setActiveSection('hub')}
              >
                All Settings
              </Button>
            )}
            {(activeSection === 'school' || activeSection === 'security' || activeSection === 'branding') && canConfigure && (
              <Button variant="contained" startIcon={<SaveOutlinedIcon />} onClick={handleSaveSettings} disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            )}
          </Stack>
        }
      />
      {!canConfigure && <Alert severity="info" sx={{ mb: 2 }}>You have read-only access to school settings.</Alert>}

      {activeSection === 'hub' && (
        <Grid container spacing={2.5}>
          {sectionCards.map((item) => (
            <Grid item xs={12} sm={6} key={item.key}>
              <Card
                sx={{
                  height: '100%',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  '&:hover': { transform: 'translateY(-2px)', boxShadow: 4 },
                }}
              >
                <CardActionArea
                  onClick={() => setActiveSection(item.key)}
                  sx={{ height: '100%', p: 3, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between' }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ width: '100%', mb: 2 }}>
                    <Box
                      sx={{
                        width: 48,
                        height: 48,
                        borderRadius: 2.5,
                        bgcolor: `${item.color}15`,
                        color: item.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {item.icon}
                    </Box>
                    <Chip size="small" label={item.badge} variant="outlined" />
                  </Stack>
                  <Box sx={{ width: '100%' }}>
                    <Typography variant="h6" fontWeight={700} gutterBottom>
                      {item.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      {item.description}
                    </Typography>
                    <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: 'primary.main' }}>
                      <Typography variant="button" fontSize={12.5} fontWeight={700}>
                        Open Configuration
                      </Typography>
                      <ArrowForwardIcon fontSize="small" />
                    </Stack>
                  </Box>
                </CardActionArea>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {activeSection === 'school' && (
        <Stack spacing={3}>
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
        </Stack>
      )}

      {activeSection === 'security' && (
        <Stack spacing={3}>
          <Card><CardContent sx={{ p: 3 }}>
            <Grid container spacing={2.5}>
              <Grid item xs={12}>
                <Typography variant="subtitle1" fontWeight={700}>
                  Authentication &amp; Login Methods
                </Typography>
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                  Choose which sign-in processes are enabled on the Login Page. Ensure matching providers are enabled in Firebase Authentication.
                </Typography>
              </Grid>
              {(() => {
                const lm = form.loginMethods ?? {
                  usernamePassword: false,
                  google: true,
                  emailMagicLink: false,
                };
                const toggleLoginMethod = (key: 'usernamePassword' | 'google' | 'emailMagicLink', checked: boolean) => {
                  const next = { ...lm, [key]: checked };
                  if (!next.usernamePassword && !next.google && !next.emailMagicLink) {
                    enqueueSnackbar('At least one login method must remain enabled.', { variant: 'warning' });
                    return;
                  }
                  setForm((prev) => ({ ...prev, loginMethods: next }));
                };
                return (
                  <>
                    <Grid item xs={12} md={4}>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={lm.usernamePassword}
                            disabled={!canConfigure}
                            onChange={(e) => toggleLoginMethod('usernamePassword', e.target.checked)}
                          />
                        }
                        label="Username / Password"
                      />
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={lm.google}
                            disabled={!canConfigure}
                            onChange={(e) => toggleLoginMethod('google', e.target.checked)}
                          />
                        }
                        label="Gmail / Google Sign-In"
                      />
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={lm.emailMagicLink}
                            disabled={!canConfigure}
                            onChange={(e) => toggleLoginMethod('emailMagicLink', e.target.checked)}
                          />
                        }
                        label="Email Magic Link"
                      />
                    </Grid>
                  </>
                );
              })()}
              <Grid item xs={12}><Divider sx={{ my: 0.5 }} /><Typography variant="subtitle1" fontWeight={700} sx={{ mt: 1 }}>Communication &amp; Retention Policy</Typography></Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Message Retention Period (Days, 0 = Indefinite)"
                  value={form.communicationRetentionDays ?? 0}
                  disabled={!canConfigure}
                  onChange={(e) => handleFieldChange('communicationRetentionDays', Math.max(0, Number(e.target.value) || 0))}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.archiveInsteadOfDelete ?? true}
                      disabled={!canConfigure}
                      onChange={(e) => handleFieldChange('archiveInsteadOfDelete', e.target.checked)}
                    />
                  }
                  label="Archive expired messages instead of permanent deletion (Recommended for auditability)"
                />
              </Grid>
            </Grid>
          </CardContent></Card>

          {isAdmin && (
            <Card sx={{ borderColor: 'error.light' }}>
              <CardContent sx={{ p: 3 }}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={2}
                  alignItems={{ sm: 'center' }}
                  justifyContent="space-between"
                >
                  <Box>
                    <Typography variant="subtitle1" color="error.main" fontWeight={700}>
                      Data Maintenance — Purge Document Requests
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Permanently delete all logged Document Requests, their generated
                      Requirements, and their Status History records.
                    </Typography>
                  </Box>
                  <Button
                    variant="outlined"
                    color="error"
                    startIcon={<DeleteForeverOutlinedIcon />}
                    onClick={() => {
                      setPurgeConfirmText('');
                      setPurgeDialogOpen(true);
                    }}
                    sx={{ flexShrink: 0 }}
                  >
                    Delete All Document Requests
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          )}
        </Stack>
      )}

      {activeSection === 'branding' && (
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

      {activeSection === 'org' && (
        <Stack spacing={3}>
          {/* Visual Hierarchy Diagram */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" sx={{ mb: 2, gap: 1 }}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Academic Organization Diagram
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Visual mapping of {form.schoolShortName || 'Institution'} departments and their associated programs/courses. Click any node to edit.
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1}>
                  {canConfigure && (
                    <>
                      <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => { setEditingDept(null); setDeptForm({ departmentName: '', departmentCode: '', description: '', isActive: true }); setDeptDialog(true); }}>
                        Add Department
                      </Button>
                      <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => { setEditingProg(null); setProgForm({ programCode: '', programName: '', departmentId: '', description: '', isActive: true }); setProgDialog(true); }}>
                        Add Program
                      </Button>
                    </>
                  )}
                </Stack>
              </Stack>

              {/* Root Node */}
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Paper
                  elevation={0}
                  sx={{
                    px: 3,
                    py: 1.25,
                    borderRadius: 2,
                    bgcolor: 'primary.main',
                    color: '#fff',
                    textAlign: 'center',
                    minWidth: 240,
                  }}
                >
                  <Typography variant="subtitle2" fontWeight={700}>
                    {form.schoolName || 'Registraria Institution'}
                  </Typography>
                  <Typography variant="caption" sx={{ opacity: 0.85 }}>
                    {departments.length} Department(s) • {programs.length} Program(s)
                  </Typography>
                </Paper>

                {/* Vertical stem */}
                <Box sx={{ width: 2, height: 24, bgcolor: 'divider' }} />

                {/* Department Branches */}
                {departments.length === 0 && programs.length === 0 ? (
                  <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', width: '100%' }}>
                    <Typography variant="body2" color="text.secondary">
                      No departments or programs configured yet. Add a department or program to generate the organization diagram.
                    </Typography>
                  </Paper>
                ) : (
                  <Grid container spacing={2} justifyContent="center">
                    {departments.map((d) => {
                      const deptProgs = programs.filter((p) => p.departmentId === d.id);
                      return (
                        <Grid item xs={12} sm={6} md={4} key={d.id}>
                          <Paper
                            variant="outlined"
                            sx={{
                              p: 2,
                              height: '100%',
                              borderTop: '4px solid',
                              borderTopColor: d.isActive ? '#0284C7' : '#94A3B8',
                              bgcolor: 'grey.50',
                            }}
                          >
                            <Stack
                              direction="row"
                              justifyContent="space-between"
                              alignItems="center"
                              onClick={() => {
                                if (!canConfigure) return;
                                setEditingDept(d);
                                setDeptForm({ departmentName: d.departmentName, departmentCode: d.departmentCode, description: d.description, isActive: d.isActive });
                                setDeptDialog(true);
                              }}
                              sx={{ cursor: canConfigure ? 'pointer' : 'default', mb: 1.5 }}
                            >
                              <Box sx={{ minWidth: 0 }}>
                                <Typography variant="caption" fontWeight={700} color="primary">
                                  {d.departmentCode || 'DEPT'}
                                </Typography>
                                <Typography variant="subtitle2" fontWeight={700} noWrap>
                                  {d.departmentName}
                                </Typography>
                              </Box>
                              <StatusChip label={d.isActive ? 'Active' : 'Inactive'} hexColor={d.isActive ? '#15803D' : '#64748B'} />
                            </Stack>

                            <Box sx={{ pl: 1.5, borderLeft: '2px dashed', borderColor: 'divider' }}>
                              {deptProgs.length === 0 ? (
                                <Typography variant="caption" color="text.disabled" fontStyle="italic">
                                  No linked programs
                                </Typography>
                              ) : (
                                <Stack spacing={0.75}>
                                  {deptProgs.map((p) => (
                                    <Paper
                                      key={p.id}
                                      variant="outlined"
                                      onClick={() => {
                                        if (!canConfigure) return;
                                        setEditingProg(p);
                                        setProgForm({ programCode: p.programCode, programName: p.programName, departmentId: p.departmentId ?? '', description: p.description ?? '', isActive: p.isActive });
                                        setProgDialog(true);
                                      }}
                                      sx={{
                                        px: 1.25,
                                        py: 0.75,
                                        bgcolor: 'background.paper',
                                        cursor: canConfigure ? 'pointer' : 'default',
                                        borderLeft: '3px solid',
                                        borderLeftColor: p.isActive ? '#059669' : '#94A3B8',
                                        '&:hover': canConfigure ? { borderColor: 'primary.main' } : undefined,
                                      }}
                                    >
                                      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                                        <Typography variant="caption" fontWeight={700} noWrap>
                                          {p.programCode} — {p.programName}
                                        </Typography>
                                        {!p.isActive && <Chip size="small" label="Inactive" sx={{ height: 16, fontSize: 10 }} />}
                                      </Stack>
                                    </Paper>
                                  ))}
                                </Stack>
                              )}
                            </Box>
                          </Paper>
                        </Grid>
                      );
                    })}

                    {programs.some((p) => !p.departmentId || !departments.some((d) => d.id === p.departmentId)) && (
                      <Grid item xs={12} sm={6} md={4}>
                        <Paper variant="outlined" sx={{ p: 2, height: '100%', borderTop: '4px solid #F59E0B', bgcolor: 'grey.50' }}>
                          <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
                            Unassigned Programs
                          </Typography>
                          <Stack spacing={0.75} sx={{ pl: 1.5, borderLeft: '2px dashed', borderColor: 'divider' }}>
                            {programs
                              .filter((p) => !p.departmentId || !departments.some((d) => d.id === p.departmentId))
                              .map((p) => (
                                <Paper
                                  key={p.id}
                                  variant="outlined"
                                  onClick={() => {
                                    if (!canConfigure) return;
                                    setEditingProg(p);
                                    setProgForm({ programCode: p.programCode, programName: p.programName, departmentId: p.departmentId ?? '', description: p.description ?? '', isActive: p.isActive });
                                    setProgDialog(true);
                                  }}
                                  sx={{ px: 1.25, py: 0.75, bgcolor: 'background.paper', cursor: canConfigure ? 'pointer' : 'default' }}
                                >
                                  <Typography variant="caption" fontWeight={700} noWrap display="block">
                                    {p.programCode} — {p.programName}
                                  </Typography>
                                </Paper>
                              ))}
                          </Stack>
                        </Paper>
                      </Grid>
                    )}
                  </Grid>
                )}
              </Box>
            </CardContent>
          </Card>

          <Grid container spacing={2.5}>
            <Grid item xs={12} lg={6}>
              <Card sx={{ height: '100%' }}><CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                  <Typography variant="subtitle1" fontWeight={700}>Departments ({departments.length})</Typography>
                  {canConfigure && <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => { setEditingDept(null); setDeptForm({ departmentName: '', departmentCode: '', description: '', isActive: true }); setDeptDialog(true); }}>Add</Button>}
                </Stack>
                <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Code</TableCell><TableCell>Department Name</TableCell><TableCell>Status</TableCell>{canConfigure && <TableCell align="right">Edit</TableCell>}</TableRow></TableHead><TableBody>
                  {departments.length === 0 ? <TableRow><TableCell colSpan={4} align="center" sx={{ py: 4 }}>No departments configured yet.</TableCell></TableRow> : departments.map((d) => (
                    <TableRow key={d.id} hover>
                      <TableCell>{d.departmentCode}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{d.departmentName}</TableCell>
                      <TableCell><StatusChip label={d.isActive ? 'Active' : 'Inactive'} hexColor={d.isActive ? '#15803D' : '#64748B'} /></TableCell>
                      {canConfigure && <TableCell align="right"><IconButton size="small" onClick={() => { setEditingDept(d); setDeptForm({ departmentName: d.departmentName, departmentCode: d.departmentCode, description: d.description, isActive: d.isActive }); setDeptDialog(true); }}><EditOutlinedIcon fontSize="small" /></IconButton></TableCell>}
                    </TableRow>
                  ))}
                </TableBody></Table></TableContainer>
              </CardContent></Card>
            </Grid>

            <Grid item xs={12} lg={6}>
              <Card sx={{ height: '100%' }}><CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                  <Typography variant="subtitle1" fontWeight={700}>Programs / Courses ({programs.length})</Typography>
                  {canConfigure && <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => { setEditingProg(null); setProgForm({ programCode: '', programName: '', departmentId: '', description: '', isActive: true }); setProgDialog(true); }}>Add</Button>}
                </Stack>
                <TableContainer><Table size="small"><TableHead><TableRow><TableCell>Code</TableCell><TableCell>Program Name</TableCell><TableCell>Department</TableCell><TableCell>Status</TableCell>{canConfigure && <TableCell align="right">Edit</TableCell>}</TableRow></TableHead><TableBody>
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
            </Grid>
          </Grid>
        </Stack>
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

      <Dialog
        open={purgeDialogOpen}
        onClose={purging ? undefined : () => setPurgeDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ color: 'error.main' }}>
          Delete All Document Requests?
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Alert severity="error">
              This action cannot be undone. It will permanently delete all Document
              Requests, their Request Requirements, their Status History, and their
              public QR tracking records.
            </Alert>
            <TextField
              fullWidth
              size="small"
              label='Type "DELETE" to confirm'
              value={purgeConfirmText}
              disabled={purging}
              onChange={(e) => setPurgeConfirmText(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button
            onClick={() => setPurgeDialogOpen(false)}
            color="inherit"
            disabled={purging}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={purging || purgeConfirmText !== 'DELETE'}
            startIcon={
              purging ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <DeleteForeverOutlinedIcon />
              )
            }
            onClick={handlePurgeRequests}
          >
            {purging ? 'Deleting...' : 'Confirm Delete All'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
