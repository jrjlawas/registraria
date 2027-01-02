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
  List,
  ListItem,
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
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  createDepartment,
  deleteDepartment,
  fetchDepartments,
  syncDepartmentUsers,
  updateDepartment,
} from '@/services/settings/settingsService';
import { fetchUsers } from '@/services/users/userService';
import type { Department, UserProfile } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { getReadableErrorMessage } from '@/utils';

export const DepartmentsPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const canCreate = can('departments', 'create') || can('settings', 'configure');
  const canEdit = can('departments', 'edit') || can('settings', 'configure');
  const canDelete = can('departments', 'delete');

  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);
  const [viewMembersDept, setViewMembersDept] = useState<Department | null>(null);

  const [form, setForm] = useState({
    departmentCode: '',
    departmentName: '',
    description: '',
    headUid: '',
    assignedUserIds: [] as string[],
    accessRestrictionNote: '',
    isActive: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [depts, usrs] = await Promise.all([
        fetchDepartments(false),
        fetchUsers().catch(() => [] as UserProfile[]),
      ]);
      setDepartments(depts);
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

  const getMembersOfDept = (deptId: string) =>
    users.filter(
      (u) =>
        u.departmentId === deptId ||
        u.primaryDepartmentId === deptId ||
        u.departmentIds?.includes(deptId)
    );

  const openCreate = () => {
    setEditing(null);
    setForm({
      departmentCode: '',
      departmentName: '',
      description: '',
      headUid: '',
      assignedUserIds: [],
      accessRestrictionNote: '',
      isActive: true,
    });
    setDialogOpen(true);
  };

  const openEdit = (dept: Department) => {
    const memberIds = getMembersOfDept(dept.id).map((u) => u.uid);
    setEditing(dept);
    setForm({
      departmentCode: dept.departmentCode,
      departmentName: dept.departmentName,
      description: dept.description,
      headUid: dept.headUid ?? '',
      assignedUserIds: Array.from(
        new Set([...(dept.assignedUserIds ?? []), ...memberIds])
      ),
      accessRestrictionNote: dept.accessRestrictionNote ?? '',
      isActive: dept.isActive,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!userProfile || !form.departmentName.trim()) {
      enqueueSnackbar('Department Name is required.', { variant: 'warning' });
      return;
    }
    const headUser = users.find((u) => u.uid === form.headUid);
    const assignedWithHead = form.headUid
      ? Array.from(new Set([...form.assignedUserIds, form.headUid]))
      : form.assignedUserIds;

    setSaving(true);
    try {
      let deptId = editing?.id ?? '';
      if (editing) {
        await updateDepartment(
          editing.id,
          {
            departmentCode: form.departmentCode.trim().toUpperCase(),
            departmentName: form.departmentName.trim(),
            description: form.description.trim(),
            headUid: headUser?.uid ?? '',
            headName: headUser?.displayName ?? '',
            assignedUserIds: assignedWithHead,
            accessRestrictionNote: form.accessRestrictionNote.trim(),
            isActive: form.isActive,
          },
          userProfile
        );
        enqueueSnackbar('Department updated.', { variant: 'success' });
      } else {
        deptId = await createDepartment(
          {
            departmentCode: form.departmentCode.trim().toUpperCase(),
            departmentName: form.departmentName.trim(),
            description: form.description.trim(),
            headUid: headUser?.uid ?? '',
            headName: headUser?.displayName ?? '',
            assignedUserIds: assignedWithHead,
            accessRestrictionNote: form.accessRestrictionNote.trim(),
            isActive: form.isActive,
          },
          userProfile
        );
        enqueueSnackbar('Department created.', { variant: 'success' });
      }

      if (deptId && users.length > 0) {
        await syncDepartmentUsers(
          deptId,
          form.departmentName.trim(),
          assignedWithHead,
          users,
          userProfile
        );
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
      await deleteDepartment(
        deleteTarget.id,
        deleteTarget.departmentName,
        userProfile
      );
      enqueueSnackbar('Department deleted.', { variant: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Department Management"
        subtitle="Manage institutional departments, department heads, and multi-department personnel assignments."
        actions={
          canCreate && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              Add Department
            </Button>
          )
        }
      />

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell width={110}>Code</TableCell>
                <TableCell>Department Name</TableCell>
                <TableCell>Department Head</TableCell>
                <TableCell width={120}>Personnel</TableCell>
                <TableCell width={100}>Status</TableCell>
                <TableCell align="right" width={120}>
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {departments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 5 }}>
                    <Typography variant="body2" color="text.secondary">
                      No departments configured yet.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                departments.map((d) => {
                  const members = getMembersOfDept(d.id);
                  return (
                    <TableRow key={d.id} hover>
                      <TableCell sx={{ fontWeight: 700 }}>
                        {d.departmentCode || '—'}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {d.departmentName}
                        </Typography>
                        {d.description && (
                          <Typography variant="caption" color="text.secondary">
                            {d.description}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>{d.headName || 'Unassigned'}</TableCell>
                      <TableCell>
                        <Button
                          size="small"
                          startIcon={<PeopleOutlineIcon fontSize="small" />}
                          onClick={() => setViewMembersDept(d)}
                        >
                          {members.length}
                        </Button>
                      </TableCell>
                      <TableCell>
                        <StatusChip
                          label={d.isActive ? 'Active' : 'Inactive'}
                          hexColor={d.isActive ? '#15803D' : '#64748B'}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.25} justifyContent="flex-end">
                          {canEdit && (
                            <Tooltip title="Edit Department">
                              <IconButton size="small" onClick={() => openEdit(d)}>
                                <EditOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canDelete && (
                            <Tooltip title="Delete Department">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => setDeleteTarget(d)}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Department Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={saving ? undefined : () => setDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          {editing ? 'Edit Department' : 'Create Department'}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                label="Department Code"
                placeholder="REG"
                value={form.departmentCode}
                onChange={(e) =>
                  setForm({ ...form, departmentCode: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={8}>
              <TextField
                required
                fullWidth
                label="Department Name"
                value={form.departmentName}
                onChange={(e) =>
                  setForm({ ...form, departmentName: e.target.value })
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
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Department Head</InputLabel>
                <Select
                  label="Department Head"
                  value={form.headUid}
                  onChange={(e) => setForm({ ...form, headUid: e.target.value })}
                >
                  <MenuItem value="">Unassigned</MenuItem>
                  {users
                    .filter((u) => u.status === 'Active')
                    .map((u) => (
                      <MenuItem key={u.uid} value={u.uid}>
                        {u.displayName} ({u.email})
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Assigned Personnel</InputLabel>
                <Select
                  multiple
                  value={form.assignedUserIds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      assignedUserIds: e.target.value as string[],
                    })
                  }
                  input={<OutlinedInput label="Assigned Personnel" />}
                  renderValue={(selected) =>
                    selected
                      .map(
                        (uid) =>
                          users.find((u) => u.uid === uid)?.displayName ?? uid
                      )
                      .join(', ')
                  }
                >
                  {users
                    .filter((u) => u.status === 'Active')
                    .map((u) => (
                      <MenuItem key={u.uid} value={u.uid}>
                        <Checkbox checked={form.assignedUserIds.includes(u.uid)} />
                        <ListItemText
                          primary={u.displayName}
                          secondary={u.email}
                        />
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Access / Scope Notes (Optional)"
                value={form.accessRestrictionNote}
                onChange={(e) =>
                  setForm({ ...form, accessRestrictionNote: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                  />
                }
                label="Active Department"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDialogOpen(false)} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Department'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Members Viewer */}
      <Dialog
        open={Boolean(viewMembersDept)}
        onClose={() => setViewMembersDept(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>
          Personnel in {viewMembersDept?.departmentName}
        </DialogTitle>
        <DialogContent dividers>
          {viewMembersDept && getMembersOfDept(viewMembersDept.id).length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
              No personnel assigned to this department.
            </Typography>
          ) : (
            <List dense>
              {viewMembersDept &&
                getMembersOfDept(viewMembersDept.id).map((u) => (
                  <ListItem key={u.uid} disableGutters>
                    <ListItemText
                      primary={
                        u.uid === viewMembersDept.headUid
                          ? `${u.displayName} (Department Head)`
                          : u.displayName
                      }
                      secondary={u.email}
                    />
                  </ListItem>
                ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewMembersDept(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Department"
        message={`Delete department "${deleteTarget?.departmentName}"? Referenced departments cannot be deleted and should be deactivated instead.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};
