import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  List,
  ListItem,
  ListItemText,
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
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  ADMIN_COMMUNICATION_PERMS,
  createRole,
  DEFAULT_COMMUNICATION_PERMS,
  deleteRole,
  duplicateRole,
  fetchRoles,
  seedDefaultRoles,
  updateRole,
} from '@/services/roles/roleService';
import { fetchUsers } from '@/services/users/userService';
import {
  buildFullAdminPermissions,
  PERMISSION_ACTION_LABELS,
  PERMISSION_MODULES,
} from '@/config/constants';
import type {
  CommunicationPermissions,
  DataAccessScope,
  PermissionAction,
  PermissionModule,
  RoleDefinition,
  UserPermissions,
  UserProfile,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { getReadableErrorMessage } from '@/utils';

const DATA_SCOPES: DataAccessScope[] = [
  'Global',
  'Assigned Departments',
  'Assigned Records Only',
  'Restricted',
];

const COMM_PERM_LABELS: Array<{
  key: keyof CommunicationPermissions;
  label: string;
}> = [
  { key: 'canCreateConversation', label: 'Create Direct Conversations' },
  { key: 'canCreateGroup', label: 'Create Group Chats' },
  { key: 'canAddParticipants', label: 'Add Participants' },
  { key: 'canManageGroup', label: 'Manage Group Membership' },
  { key: 'canEditMessages', label: 'Edit Own Messages' },
  { key: 'canDeleteMessages', label: 'Delete Messages' },
  { key: 'canAccessDepartmentChat', label: 'Access Department Chats' },
  { key: 'canAccessRequestChat', label: 'Access Request Conversations' },
];

export const RolesPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const canCreate = can('roles', 'create');
  const canEdit = can('roles', 'edit');
  const canDelete = can('roles', 'delete');

  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RoleDefinition | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoleDefinition | null>(null);
  const [usersModalRole, setUsersModalRole] = useState<RoleDefinition | null>(null);

  const [form, setForm] = useState({
    roleName: '',
    roleCode: '',
    description: '',
    isSystemAdmin: false,
    isActive: true,
    permissions: {} as UserPermissions,
    dataScopes: {} as Partial<Record<PermissionModule, DataAccessScope>>,
    communicationPermissions: { ...DEFAULT_COMMUNICATION_PERMS },
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [r, u] = await Promise.all([
        fetchRoles(false),
        fetchUsers().catch(() => [] as UserProfile[]),
      ]);
      setRoles(r);
      setUsers(u);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    const scopes: Partial<Record<PermissionModule, DataAccessScope>> = {};
    for (const m of PERMISSION_MODULES) scopes[m.key] = 'Assigned Departments';
    setForm({
      roleName: '',
      roleCode: '',
      description: '',
      isSystemAdmin: false,
      isActive: true,
      permissions: {},
      dataScopes: scopes,
      communicationPermissions: { ...DEFAULT_COMMUNICATION_PERMS },
    });
    setDialogOpen(true);
  };

  const openEdit = (role: RoleDefinition) => {
    setEditing(role);
    setForm({
      roleName: role.roleName,
      roleCode: role.roleCode,
      description: role.description,
      isSystemAdmin: role.isSystemAdmin,
      isActive: role.isActive,
      permissions: JSON.parse(JSON.stringify(role.permissions || {})),
      dataScopes: JSON.parse(JSON.stringify(role.dataScopes || {})),
      communicationPermissions: {
        ...DEFAULT_COMMUNICATION_PERMS,
        ...(role.communicationPermissions || {}),
      },
    });
    setDialogOpen(true);
  };

  const togglePermission = (mod: PermissionModule, action: PermissionAction) => {
    setForm((prev) => {
      const next = { ...prev.permissions };
      const modPerms = { ...(next[mod] || {}) };
      modPerms[action] = !modPerms[action];
      next[mod] = modPerms;
      return { ...prev, permissions: next };
    });
  };

  const toggleAllForModule = (mod: PermissionModule, actions: PermissionAction[]) => {
    setForm((prev) => {
      const current = prev.permissions[mod] || {};
      const allChecked = actions.every((a) => Boolean(current[a]));
      const next = { ...prev.permissions };
      next[mod] = {};
      for (const a of actions) next[mod]![a] = !allChecked;
      return { ...prev, permissions: next };
    });
  };

  const handleSave = async () => {
    if (!userProfile || !form.roleName.trim() || !form.roleCode.trim()) {
      enqueueSnackbar('Role Name and Role Code are required.', { variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        permissions: form.isSystemAdmin
          ? buildFullAdminPermissions()
          : form.permissions,
        communicationPermissions: form.isSystemAdmin
          ? ADMIN_COMMUNICATION_PERMS
          : form.communicationPermissions,
      };
      if (editing) {
        await updateRole(editing.id, payload, userProfile);
        enqueueSnackbar('Role updated.', { variant: 'success' });
      } else {
        await createRole(payload, userProfile);
        enqueueSnackbar('Role created.', { variant: 'success' });
      }
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (role: RoleDefinition) => {
    if (!userProfile) return;
    try {
      await duplicateRole(role, userProfile);
      enqueueSnackbar(`Duplicated "${role.roleName}".`, { variant: 'success' });
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !userProfile) return;
    try {
      await deleteRole(deleteTarget, userProfile);
      enqueueSnackbar('Role deleted.', { variant: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleSeed = async () => {
    if (!userProfile) return;
    try {
      await seedDefaultRoles(userProfile);
      enqueueSnackbar('Default institutional roles initialized.', {
        variant: 'success',
      });
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const getUsersForRole = (roleId: string) =>
    users.filter((u) => u.roleIds?.includes(roleId));

  const allActions: PermissionAction[] = [
    'view',
    'create',
    'edit',
    'delete',
    'assign',
    'reassign',
    'approve',
    'reject',
    'returnForCorrection',
    'verify',
    'process',
    'release',
    'print',
    'export',
    'import',
    'configure',
  ];

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Role Management (RBAC)"
        subtitle="Create and configure institutional roles, granular module/action permissions, data access scopes, and communication rights."
        actions={
          canCreate && (
            <>
              {roles.length === 0 && (
                <Button
                  variant="outlined"
                  startIcon={<AutoAwesomeOutlinedIcon />}
                  onClick={handleSeed}
                >
                  Load Default Roles
                </Button>
              )}
              <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
                Create Role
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
                <TableCell width={130}>Code</TableCell>
                <TableCell>Role Name</TableCell>
                <TableCell>Description</TableCell>
                <TableCell width={130}>Assigned Users</TableCell>
                <TableCell width={110}>Status</TableCell>
                <TableCell align="right" width={160}>
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {roles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 5 }}>
                    <Typography variant="body2" color="text.secondary">
                      No roles configured yet. Click &quot;Load Default Roles&quot; or
                      &quot;Create Role&quot; to get started.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                roles.map((r) => {
                  const assignedCount = getUsersForRole(r.id).length;
                  return (
                    <TableRow key={r.id} hover>
                      <TableCell sx={{ fontWeight: 700 }}>{r.roleCode}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Typography variant="body2" fontWeight={600}>
                            {r.roleName}
                          </Typography>
                          {r.isSystemAdmin && (
                            <StatusChip label="Full Admin" hexColor="#7C3AED" />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>{r.description || '—'}</TableCell>
                      <TableCell>
                        <Button
                          size="small"
                          startIcon={<PeopleOutlineIcon fontSize="small" />}
                          onClick={() => setUsersModalRole(r)}
                        >
                          {assignedCount}
                        </Button>
                      </TableCell>
                      <TableCell>
                        <StatusChip
                          label={r.isActive ? 'Active' : 'Inactive'}
                          hexColor={r.isActive ? '#15803D' : '#64748B'}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.25} justifyContent="flex-end">
                          {canEdit && (
                            <Tooltip title="Edit Role">
                              <IconButton size="small" onClick={() => openEdit(r)}>
                                <EditOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canCreate && (
                            <Tooltip title="Duplicate Role">
                              <IconButton
                                size="small"
                                onClick={() => handleDuplicate(r)}
                              >
                                <ContentCopyOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canDelete && (
                            <Tooltip title="Delete Role">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => setDeleteTarget(r)}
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

      {/* Role Editor Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={saving ? undefined : () => setDialogOpen(false)}
        maxWidth="xl"
        fullWidth
      >
        <DialogTitle>{editing ? 'Edit Role' : 'Create Role'}</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mb: 2.5 }}>
            <Grid item xs={12} sm={4}>
              <TextField
                required
                fullWidth
                label="Role Name"
                value={form.roleName}
                onChange={(e) => setForm({ ...form, roleName: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField
                required
                fullWidth
                label="Role Code"
                placeholder="DOC_PROCESSOR"
                value={form.roleCode}
                onChange={(e) =>
                  setForm({ ...form, roleCode: e.target.value.toUpperCase() })
                }
              />
            </Grid>
            <Grid item xs={12} sm={5}>
              <TextField
                fullWidth
                label="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <Stack direction="row" spacing={3} flexWrap="wrap">
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.isSystemAdmin}
                      onChange={(e) =>
                        setForm({ ...form, isSystemAdmin: e.target.checked })
                      }
                    />
                  }
                  label="Full System Administrator (All Permissions & Global Scope)"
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
                  label="Active Role"
                />
              </Stack>
            </Grid>
          </Grid>

          {form.isSystemAdmin && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Full System Administrator roles automatically grant all module actions,
              Global data scope, and all communication permissions.
            </Alert>
          )}

          <Typography variant="subtitle1" gutterBottom>
            Module Permissions &amp; Data Access Scope
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 380, mb: 3 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ minWidth: 185 }}>Module</TableCell>
                  <TableCell sx={{ minWidth: 175 }}>Data Access Scope</TableCell>
                  {allActions.map((act) => (
                    <TableCell key={act} align="center" sx={{ px: 0.5, fontSize: 11 }}>
                      {PERMISSION_ACTION_LABELS[act]}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {PERMISSION_MODULES.map((mod) => (
                  <TableRow key={mod.key} hover>
                    <TableCell>
                      <FormControlLabel
                        sx={{ m: 0 }}
                        control={
                          <Checkbox
                            size="small"
                            disabled={form.isSystemAdmin}
                            checked={mod.actions.every((a) =>
                              Boolean(
                                form.isSystemAdmin || form.permissions[mod.key]?.[a]
                              )
                            )}
                            onChange={() => toggleAllForModule(mod.key, mod.actions)}
                          />
                        }
                        label={
                          <Typography variant="body2" fontWeight={600}>
                            {mod.label}
                          </Typography>
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <FormControl size="small" fullWidth disabled={form.isSystemAdmin}>
                        <Select
                          value={
                            form.isSystemAdmin
                              ? 'Global'
                              : form.dataScopes[mod.key] ?? 'Assigned Departments'
                          }
                          onChange={(e) =>
                            setForm({
                              ...form,
                              dataScopes: {
                                ...form.dataScopes,
                                [mod.key]: e.target.value as DataAccessScope,
                              },
                            })
                          }
                          sx={{ fontSize: 12 }}
                        >
                          {DATA_SCOPES.map((sc) => (
                            <MenuItem key={sc} value={sc} sx={{ fontSize: 12 }}>
                              {sc}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </TableCell>
                    {allActions.map((act) => (
                      <TableCell key={act} align="center" sx={{ px: 0.25 }}>
                        {mod.actions.includes(act) ? (
                          <Checkbox
                            size="small"
                            disabled={form.isSystemAdmin}
                            checked={Boolean(
                              form.isSystemAdmin || form.permissions[mod.key]?.[act]
                            )}
                            onChange={() => togglePermission(mod.key, act)}
                          />
                        ) : (
                          <Typography variant="caption" color="text.disabled">
                            —
                          </Typography>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Divider sx={{ mb: 2 }} />
          <Typography variant="subtitle1" gutterBottom>
            Communication &amp; Chat Permissions
          </Typography>
          <Grid container spacing={1}>
            {COMM_PERM_LABELS.map((item) => (
              <Grid item xs={12} sm={6} md={3} key={item.key}>
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      disabled={form.isSystemAdmin}
                      checked={
                        form.isSystemAdmin ||
                        Boolean(form.communicationPermissions[item.key])
                      }
                      onChange={(e) =>
                        setForm({
                          ...form,
                          communicationPermissions: {
                            ...form.communicationPermissions,
                            [item.key]: e.target.checked,
                          },
                        })
                      }
                    />
                  }
                  label={<Typography variant="body2">{item.label}</Typography>}
                />
              </Grid>
            ))}
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDialogOpen(false)} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Role'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Assigned Users Modal */}
      <Dialog
        open={Boolean(usersModalRole)}
        onClose={() => setUsersModalRole(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Users with Role: {usersModalRole?.roleName}</DialogTitle>
        <DialogContent dividers>
          {usersModalRole && getUsersForRole(usersModalRole.id).length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
              No users are currently assigned to this role.
            </Typography>
          ) : (
            <List dense>
              {usersModalRole &&
                getUsersForRole(usersModalRole.id).map((u) => (
                  <ListItem key={u.uid} disableGutters>
                    <ListItemText
                      primary={u.displayName}
                      secondary={`${u.email} • ${u.primaryDepartmentName || u.departmentName || 'No Dept'}`}
                    />
                  </ListItem>
                ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUsersModalRole(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Role"
        message={`Delete role "${deleteTarget?.roleName}"? Roles currently assigned to users cannot be deleted.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};
