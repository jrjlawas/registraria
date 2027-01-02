import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { createStudentStatus, fetchStudentStatuses, seedDefaultStudentStatuses, updateStudentStatus } from '@/services/students/studentService';
import type { StudentStatus } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { getReadableErrorMessage } from '@/utils';

export const StudentStatusesPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();
  const canConfigure = can('studentStatuses', 'configure');

  const [statuses, setStatuses] = useState<StudentStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<StudentStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ statusName: '', description: '', color: '#0284C7', isActive: true, isDefault: false, displayOrder: 1 });

  const loadData = useCallback(async () => {
    setLoading(true);
    try { setStatuses(await fetchStudentStatuses(false)); }
    catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
    finally { setLoading(false); }
  }, [enqueueSnackbar]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSeedDefaults = async () => {
    if (!userProfile) return;
    try { await seedDefaultStudentStatuses(userProfile); enqueueSnackbar('Default student statuses created.', { variant: 'success' }); await loadData(); }
    catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
  };

  const handleSave = async () => {
    if (!userProfile || !form.statusName.trim()) { enqueueSnackbar('Status name is required.', { variant: 'warning' }); return; }
    setSaving(true);
    try {
      if (editing) { await updateStudentStatus(editing.id, form, userProfile); enqueueSnackbar('Student status updated.', { variant: 'success' }); }
      else { await createStudentStatus(form, userProfile); enqueueSnackbar('Student status created.', { variant: 'success' }); }
      setDialogOpen(false);
      await loadData();
    } catch (err) { enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' }); }
    finally { setSaving(false); }
  };

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Student Status Configuration"
        subtitle="Manage configurable student classifications without affecting historical records."
        actions={canConfigure && (
          <>
            {statuses.length === 0 && <Button variant="outlined" startIcon={<AutoAwesomeOutlinedIcon />} onClick={handleSeedDefaults}>Load Defaults</Button>}
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setEditing(null); setForm({ statusName: '', description: '', color: '#0284C7', isActive: true, isDefault: statuses.length === 0, displayOrder: statuses.length + 1 }); setDialogOpen(true); }}>Add Status</Button>
          </>
        )}
      />
      <Card>
        <TableContainer>
          <Table>
            <TableHead><TableRow><TableCell width={80}>Order</TableCell><TableCell>Status Name</TableCell><TableCell>Description</TableCell><TableCell width={110}>Default</TableCell><TableCell width={110}>Active</TableCell>{canConfigure && <TableCell align="right" width={100}>Actions</TableCell>}</TableRow></TableHead>
            <TableBody>
              {loading ? <TableRow><TableCell colSpan={6} align="center" sx={{ py: 4 }}>Loading statuses...</TableCell></TableRow>
              : statuses.length === 0 ? <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5 }}><Typography variant="body2" color="text.secondary">No student statuses configured yet. Click &quot;Load Defaults&quot; to initialize standard classifications.</Typography></TableCell></TableRow>
              : statuses.map((s) => (
                <TableRow key={s.id} hover>
                  <TableCell>{s.displayOrder}</TableCell>
                  <TableCell><StatusChip label={s.statusName} hexColor={s.color} /></TableCell>
                  <TableCell>{s.description || '—'}</TableCell>
                  <TableCell>{s.isDefault ? <StatusChip label="Default" hexColor="#7C3AED" /> : '—'}</TableCell>
                  <TableCell><StatusChip label={s.isActive ? 'Active' : 'Inactive'} hexColor={s.isActive ? '#15803D' : '#64748B'} /></TableCell>
                  {canConfigure && <TableCell align="right"><Tooltip title="Edit status"><IconButton size="small" onClick={() => { setEditing(s); setForm({ statusName: s.statusName, description: s.description, color: s.color, isActive: s.isActive, isDefault: s.isDefault, displayOrder: s.displayOrder }); setDialogOpen(true); }}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip></TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editing ? 'Edit Student Status' : 'Add Student Status'}</DialogTitle>
        <DialogContent dividers><Stack spacing={2} sx={{ mt: 0.5 }}>
          <TextField required label="Status Name" value={form.statusName} onChange={(e) => setForm({ ...form, statusName: e.target.value })} />
          <TextField label="Description" multiline rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Stack direction="row" spacing={2} alignItems="center">
            <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} style={{ width: 44, height: 40, border: 'none', cursor: 'pointer' }} />
            <TextField size="small" label="Badge Color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} fullWidth />
            <TextField size="small" type="number" label="Order" value={form.displayOrder} onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) || 1 })} sx={{ width: 90 }} />
          </Stack>
          <FormControlLabel control={<Switch checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} />} label="Set as Default Status" />
          <FormControlLabel control={<Switch checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} label="Active" />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setDialogOpen(false)} color="inherit">Cancel</Button><Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button></DialogActions>
      </Dialog>
    </Box>
  );
};
