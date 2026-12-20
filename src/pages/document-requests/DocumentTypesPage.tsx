import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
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
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  createDocumentType,
  fetchDocumentTypes,
  seedDefaultDocumentTypesAndRequirements,
  updateDocumentType,
} from '@/services/documentTypes/documentTypeService';
import { fetchStudentStatuses } from '@/services/students/studentService';
import type { DocumentType, StudentStatus } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { getReadableErrorMessage } from '@/utils';

export const DocumentTypesPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();
  const canConfigure = can('documentTypes', 'configure');

  const [types, setTypes] = useState<DocumentType[]>([]);
  const [studentStatuses, setStudentStatuses] = useState<StudentStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<DocumentType | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    documentTypeName: '',
    code: '',
    description: '',
    processingDays: 3,
    processingInstructions: '',
    allowedStudentStatusIds: [] as string[],
    isActive: true,
    displayOrder: 1,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dt, ss] = await Promise.all([
        fetchDocumentTypes(false),
        fetchStudentStatuses(false),
      ]);
      setTypes(dt);
      setStudentStatuses(ss);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSeed = async () => {
    if (!userProfile) return;
    try {
      await seedDefaultDocumentTypesAndRequirements(userProfile);
      enqueueSnackbar('Default document types & requirement templates loaded.', {
        variant: 'success',
      });
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      documentTypeName: '',
      code: '',
      description: '',
      processingDays: 3,
      processingInstructions: '',
      allowedStudentStatusIds: [],
      isActive: true,
      displayOrder: types.length + 1,
    });
    setDialogOpen(true);
  };

  const openEdit = (dt: DocumentType) => {
    setEditing(dt);
    setForm({
      documentTypeName: dt.documentTypeName,
      code: dt.code,
      description: dt.description,
      processingDays: dt.processingDays,
      processingInstructions: dt.processingInstructions,
      allowedStudentStatusIds: dt.allowedStudentStatusIds ?? [],
      isActive: dt.isActive,
      displayOrder: dt.displayOrder,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!userProfile || !form.documentTypeName.trim() || !form.code.trim()) {
      enqueueSnackbar('Document Type Name and Code are required.', { variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateDocumentType(editing.id, form, userProfile);
        enqueueSnackbar('Document type updated.', { variant: 'success' });
      } else {
        await createDocumentType(form, userProfile);
        enqueueSnackbar('Document type created.', { variant: 'success' });
      }
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Document Type Configuration"
        subtitle="Configure official school documents, expected processing days, and optional student eligibility rules."
        actions={
          canConfigure && (
            <>
              {types.length === 0 && (
                <Button
                  variant="outlined"
                  startIcon={<AutoAwesomeOutlinedIcon />}
                  onClick={handleSeed}
                >
                  Load Defaults
                </Button>
              )}
              <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
                Add Document Type
              </Button>
            </>
          )
        }
      />

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell width={70}>Order</TableCell>
                <TableCell width={90}>Code</TableCell>
                <TableCell>Document Type Name</TableCell>
                <TableCell width={130}>Expected Days</TableCell>
                <TableCell>Eligibility</TableCell>
                <TableCell width={100}>Status</TableCell>
                {canConfigure && <TableCell align="right" width={90}>Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                    Loading document types...
                  </TableCell>
                </TableRow>
              ) : types.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 5 }}>
                    <Typography variant="body2" color="text.secondary">
                      No document types configured yet. Click &quot;Load Defaults&quot; to
                      initialize TOR, Certificate of Enrollment, Good Moral, Diploma, and
                      more.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                types.map((dt) => (
                  <TableRow key={dt.id} hover>
                    <TableCell>{dt.displayOrder}</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{dt.code}</TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {dt.documentTypeName}
                      </Typography>
                      {dt.description && (
                        <Typography variant="caption" color="text.secondary">
                          {dt.description}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{dt.processingDays} working days</TableCell>
                    <TableCell>
                      {dt.allowedStudentStatusIds?.length > 0
                        ? `${dt.allowedStudentStatusIds.length} restricted status(es)`
                        : 'All Student Statuses'}
                    </TableCell>
                    <TableCell>
                      <StatusChip
                        label={dt.isActive ? 'Active' : 'Inactive'}
                        hexColor={dt.isActive ? '#15803D' : '#64748B'}
                      />
                    </TableCell>
                    {canConfigure && (
                      <TableCell align="right">
                        <Tooltip title="Edit document type">
                          <IconButton size="small" onClick={() => openEdit(dt)}>
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editing ? 'Edit Document Type' : 'Add Document Type'}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid item xs={12} sm={8}>
              <TextField
                required
                fullWidth
                label="Document Type Name"
                value={form.documentTypeName}
                onChange={(e) =>
                  setForm({ ...form, documentTypeName: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                required
                fullWidth
                label="Short Code"
                placeholder="TOR"
                value={form.code}
                onChange={(e) =>
                  setForm({ ...form, code: e.target.value.toUpperCase() })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="number"
                label="Default Processing Days"
                value={form.processingDays}
                onChange={(e) =>
                  setForm({
                    ...form,
                    processingDays: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="number"
                label="Display Order"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({ ...form, displayOrder: Number(e.target.value) || 1 })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Processing Instructions"
                value={form.processingInstructions}
                onChange={(e) =>
                  setForm({ ...form, processingInstructions: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Allowed Student Statuses (Optional)</InputLabel>
                <Select
                  multiple
                  value={form.allowedStudentStatusIds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      allowedStudentStatusIds: e.target.value as string[],
                    })
                  }
                  input={<OutlinedInput label="Allowed Student Statuses (Optional)" />}
                  renderValue={(selected) =>
                    selected.length === 0
                      ? 'All Student Statuses Allowed'
                      : studentStatuses
                          .filter((s) => selected.includes(s.id))
                          .map((s) => s.statusName)
                          .join(', ')
                  }
                >
                  {studentStatuses.map((s) => (
                    <MenuItem key={s.id} value={s.id}>
                      <Checkbox
                        checked={form.allowedStudentStatusIds.includes(s.id)}
                      />
                      <ListItemText primary={s.statusName} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Typography variant="caption" color="text.secondary">
                Leave empty to allow all student classifications (recommended).
              </Typography>
            </Grid>
            <Grid item xs={12}>
              <Stack direction="row">
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.isActive}
                      onChange={(e) =>
                        setForm({ ...form, isActive: e.target.checked })
                      }
                    />
                  }
                  label="Active"
                />
              </Stack>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
