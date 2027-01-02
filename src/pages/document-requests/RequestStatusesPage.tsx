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
  createRequestStatus,
  fetchRequestStatuses,
  seedDefaultRequestStatuses,
  updateRequestStatus,
} from '@/services/documentTypes/documentTypeService';
import type { RequestStatus, RequestStatusCategory } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { getReadableErrorMessage } from '@/utils';

const CATEGORIES: RequestStatusCategory[] = [
  'Pending',
  'In Progress',
  'Completed',
  'Closed',
];

export const RequestStatusesPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();
  const canConfigure = can('requestStatuses', 'configure');

  const [statuses, setStatuses] = useState<RequestStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RequestStatus | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    statusName: '',
    description: '',
    color: '#0284C7',
    category: 'Pending' as RequestStatusCategory,
    isActive: true,
    isDefault: false,
    isTerminal: false,
    isReadyForRelease: false,
    studentFacingDefaultMessage: '',
    displayOrder: 1,
    allowedNextStatusIds: [] as string[],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchRequestStatuses(false);
      setStatuses(data);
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
      await seedDefaultRequestStatuses(userProfile);
      enqueueSnackbar('Default request statuses initialized.', { variant: 'success' });
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      statusName: '',
      description: '',
      color: '#0284C7',
      category: 'Pending',
      isActive: true,
      isDefault: statuses.length === 0,
      isTerminal: false,
      isReadyForRelease: false,
      studentFacingDefaultMessage: '',
      displayOrder: statuses.length + 1,
      allowedNextStatusIds: [],
    });
    setDialogOpen(true);
  };

  const openEdit = (s: RequestStatus) => {
    setEditing(s);
    setForm({
      statusName: s.statusName,
      description: s.description,
      color: s.color,
      category: s.category,
      isActive: s.isActive,
      isDefault: s.isDefault,
      isTerminal: s.isTerminal,
      isReadyForRelease: Boolean(s.isReadyForRelease),
      studentFacingDefaultMessage: s.studentFacingDefaultMessage ?? '',
      displayOrder: s.displayOrder,
      allowedNextStatusIds: s.allowedNextStatusIds ?? [],
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!userProfile || !form.statusName.trim()) {
      enqueueSnackbar('Status name is required.', { variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateRequestStatus(editing.id, form, userProfile);
        enqueueSnackbar('Request status updated.', { variant: 'success' });
      } else {
        await createRequestStatus(form, userProfile);
        enqueueSnackbar('Request status created.', { variant: 'success' });
      }
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Request Status Configuration"
        subtitle="Configure workflow statuses, categories, terminal states, and allowed status transitions."
        actions={
          canConfigure && (
            <>
              {statuses.length === 0 && (
                <Button
                  variant="outlined"
                  startIcon={<AutoAwesomeOutlinedIcon />}
                  onClick={handleSeed}
                >
                  Load Defaults
                </Button>
              )}
              <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
                Add Request Status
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
                <TableCell>Status</TableCell>
                <TableCell width={130}>Category</TableCell>
                <TableCell>Transitions</TableCell>
                <TableCell width={140}>Flags</TableCell>
                <TableCell width={100}>Active</TableCell>
                {canConfigure && <TableCell align="right" width={90}>Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                    Loading request statuses...
                  </TableCell>
                </TableRow>
              ) : statuses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 5 }}>
                    <Typography variant="body2" color="text.secondary">
                      No request statuses configured yet. Click &quot;Load Defaults&quot; to
                      initialize the 12 standard Registrar workflow statuses.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                statuses.map((s) => (
                  <TableRow key={s.id} hover>
                    <TableCell>{s.displayOrder}</TableCell>
                    <TableCell>
                      <StatusChip label={s.statusName} hexColor={s.color} />
                    </TableCell>
                    <TableCell>{s.category}</TableCell>
                    <TableCell>
                      {s.allowedNextStatusIds?.length > 0
                        ? `${s.allowedNextStatusIds.length} allowed next`
                        : 'Any active status'}
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5}>
                        {s.isDefault && <StatusChip label="Default" hexColor="#7C3AED" />}
                        {s.isTerminal && <StatusChip label="Terminal" hexColor="#475569" />}
                        {s.isReadyForRelease && (
                          <StatusChip label="Release" hexColor="#16A34A" />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <StatusChip
                        label={s.isActive ? 'Active' : 'Inactive'}
                        hexColor={s.isActive ? '#15803D' : '#64748B'}
                      />
                    </TableCell>
                    {canConfigure && (
                      <TableCell align="right">
                        <Tooltip title="Edit">
                          <IconButton size="small" onClick={() => openEdit(s)}>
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
          {editing ? 'Edit Request Status' : 'Add Request Status'}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid item xs={12} sm={7}>
              <TextField
                required
                fullWidth
                label="Status Name"
                value={form.statusName}
                onChange={(e) => setForm({ ...form, statusName: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={5}>
              <FormControl fullWidth>
                <InputLabel>Category</InputLabel>
                <Select
                  label="Category"
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value as RequestStatusCategory,
                    })
                  }
                >
                  {CATEGORIES.map((c) => (
                    <MenuItem key={c} value={c}>
                      {c}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Default Student-Facing Message (Public QR)"
                value={form.studentFacingDefaultMessage}
                onChange={(e) =>
                  setForm({ ...form, studentFacingDefaultMessage: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={8}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <input
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  style={{ width: 44, height: 40, border: 'none', cursor: 'pointer' }}
                />
                <TextField
                  size="small"
                  fullWidth
                  label="Status Color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                />
              </Stack>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                size="small"
                fullWidth
                type="number"
                label="Order"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({ ...form, displayOrder: Number(e.target.value) || 1 })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Allowed Next Statuses (Optional)</InputLabel>
                <Select
                  multiple
                  value={form.allowedNextStatusIds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      allowedNextStatusIds: e.target.value as string[],
                    })
                  }
                  input={<OutlinedInput label="Allowed Next Statuses (Optional)" />}
                  renderValue={(selected) =>
                    selected.length === 0
                      ? 'Any Active Status Allowed'
                      : statuses
                          .filter((s) => selected.includes(s.id))
                          .map((s) => s.statusName)
                          .join(', ')
                  }
                >
                  {statuses
                    .filter((s) => !editing || s.id !== editing.id)
                    .map((s) => (
                      <MenuItem key={s.id} value={s.id}>
                        <Checkbox
                          checked={form.allowedNextStatusIds.includes(s.id)}
                        />
                        <ListItemText primary={s.statusName} />
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <Stack direction="row" flexWrap="wrap" gap={2}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.isDefault}
                      onChange={(e) =>
                        setForm({ ...form, isDefault: e.target.checked })
                      }
                    />
                  }
                  label="Default"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.isTerminal}
                      onChange={(e) =>
                        setForm({ ...form, isTerminal: e.target.checked })
                      }
                    />
                  }
                  label="Terminal"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.isReadyForRelease}
                      onChange={(e) =>
                        setForm({ ...form, isReadyForRelease: e.target.checked })
                      }
                    />
                  }
                  label="Ready for Release"
                />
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
