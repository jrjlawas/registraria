import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  InputAdornment,
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Paper,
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
  Tooltip,
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  deleteUserInvite,
  fetchUserInvites,
  fetchUsers,
  provisionUserInvite,
  updateUserInvite,
  updateUserProfile,
} from '@/services/users/userService';
import { fetchDepartments } from '@/services/settings/settingsService';
import { fetchRoles } from '@/services/roles/roleService';
import {
  ACCOUNT_STATUSES,
  buildDefaultStaffPermissions,
  buildFullAdminPermissions,
  PERMISSION_ACTION_LABELS,
  PERMISSION_MODULES,
} from '@/config/constants';
import type {
  AccountStatus,
  Department,
  PermissionAction,
  PermissionModule,
  RoleDefinition,
  UserInvite,
  UserPermissions,
  UserProfile,
  UserRole,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { getAccountStatusColor, StatusChip } from '@/components/common/StatusChip';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { formatDateTime, getInitials, getReadableErrorMessage } from '@/utils';

interface FormState {
  mode: 'create-invite' | 'edit-invite' | 'edit-user';
  targetId?: string;
  originalUser?: UserProfile;
  email: string;
  username: string;
  initialPassword: string;
  firstName: string;
  lastName: string;
  contactNumber: string;
  employeeId: string;
  role: UserRole;
  roleIds: string[];
  departmentId: string;
  departmentIds: string[];
  primaryDepartmentId: string;
  status: AccountStatus;
  permissions: UserPermissions;
}

const emptyForm = (): FormState => ({
  mode: 'create-invite',
  email: '',
  username: '',
  initialPassword: '',
  firstName: '',
  lastName: '',
  contactNumber: '',
  employeeId: '',
  role: 'User',
  roleIds: [],
  departmentId: '',
  departmentIds: [],
  primaryDepartmentId: '',
  status: 'Active',
  permissions: buildDefaultStaffPermissions(),
});

export const UsersPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const [tab, setTab] = useState(0);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [viewUser, setViewUser] = useState<UserProfile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserInvite | null>(null);

  const canCreate = can('users', 'create');
  const canEdit = can('users', 'edit');
  const canDelete = can('users', 'delete');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [u, inv, dept, roleList] = await Promise.all([
        fetchUsers(),
        fetchUserInvites(),
        fetchDepartments(false),
        fetchRoles(true),
      ]);
      setUsers(u);
      setInvites(inv);
      setDepartments(dept);
      setRoles(roleList);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredUsers = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [users, debouncedSearch]);

  const filteredInvites = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const unclaimed = invites.filter((i) => !i.claimed);
    if (!q) return unclaimed;
    return unclaimed.filter((i) => `${i.firstName} ${i.lastName}`.toLowerCase().includes(q) || i.email.toLowerCase().includes(q));
  }, [invites, debouncedSearch]);

  const togglePermission = (module: PermissionModule, action: PermissionAction) => {
    setForm((prev) => {
      const next = { ...prev.permissions };
      const modPerms = { ...(next[module] || {}) };
      modPerms[action] = !modPerms[action];
      next[module] = modPerms;
      return { ...prev, permissions: next };
    });
  };

  const toggleAllForModule = (module: PermissionModule, actions: PermissionAction[]) => {
    setForm((prev) => {
      const current = prev.permissions[module] || {};
      const allChecked = actions.every((a) => Boolean(current[a]));
      const next = { ...prev.permissions };
      next[module] = {};
      for (const a of actions) next[module]![a] = !allChecked;
      return { ...prev, permissions: next };
    });
  };

  const handleSave = async () => {
    if (!userProfile) return;
    if (!form.firstName.trim() || !form.lastName.trim()) {
      enqueueSnackbar('First name and last name are required.', { variant: 'warning' });
      return;
    }
    if (form.mode === 'create-invite') {
      if (!form.username.trim() && !form.email.trim().includes('@')) {
        enqueueSnackbar('Provide a Username (non-email allowed) or a valid Email Address.', { variant: 'warning' });
        return;
      }
      if (form.email.trim() && !form.email.trim().includes('@')) {
        enqueueSnackbar('Please enter a valid email address or leave Email blank when using Username only.', { variant: 'warning' });
        return;
      }
      if (form.initialPassword && form.initialPassword.length < 6) {
        enqueueSnackbar('Initial password must be at least 6 characters.', { variant: 'warning' });
        return;
      }
    }
    const primaryId = form.primaryDepartmentId || form.departmentIds[0] || form.departmentId || '';
    const deptIds = form.departmentIds.length > 0 ? form.departmentIds : primaryId ? [primaryId] : [];
    const deptMap = new Map(departments.map((d) => [d.id, d.departmentName]));
    const deptNames = deptIds.map((id) => deptMap.get(id) ?? '').filter(Boolean);
    const primaryDeptName = deptMap.get(primaryId) ?? '';
    const roleMap = new Map(roles.map((r) => [r.id, r.roleName]));
    const roleNames = form.roleIds.map((id) => roleMap.get(id) ?? '').filter(Boolean);
    const finalPermissions = form.role === 'Admin' ? buildFullAdminPermissions() : form.permissions;

    setSaving(true);
    try {
      if (form.mode === 'create-invite') {
        await provisionUserInvite(
          {
            email: form.email,
            username: form.username,
            initialPassword: form.initialPassword || undefined,
            firstName: form.firstName,
            lastName: form.lastName,
            contactNumber: form.contactNumber.trim(),
            employeeId: form.employeeId.trim(),
            role: form.role,
            roleIds: form.roleIds,
            roleNames,
            departmentId: primaryId,
            departmentName: primaryDeptName,
            departmentIds: deptIds,
            departmentNames: deptNames,
            primaryDepartmentId: primaryId,
            primaryDepartmentName: primaryDeptName,
            status: form.status,
            permissions: finalPermissions,
          },
          userProfile
        );
        enqueueSnackbar(
          form.initialPassword
            ? 'Account provisioned and password created. The user can now sign in.'
            : 'Account provisioned. The user can now sign in.',
          { variant: 'success' }
        );
      } else if (form.mode === 'edit-invite' && form.targetId) {
        await updateUserInvite(
          form.targetId,
          {
            firstName: form.firstName,
            lastName: form.lastName,
            contactNumber: form.contactNumber.trim(),
            employeeId: form.employeeId.trim(),
            role: form.role,
            roleIds: form.roleIds,
            roleNames,
            departmentId: primaryId,
            departmentName: primaryDeptName,
            departmentIds: deptIds,
            departmentNames: deptNames,
            primaryDepartmentId: primaryId,
            primaryDepartmentName: primaryDeptName,
            status: form.status,
            permissions: finalPermissions,
          },
          userProfile
        );
        enqueueSnackbar('Provisioned invite updated.', { variant: 'success' });
      } else if (form.mode === 'edit-user' && form.targetId && form.originalUser) {
        await updateUserProfile(
          form.targetId,
          {
            firstName: form.firstName,
            lastName: form.lastName,
            contactNumber: form.contactNumber.trim(),
            employeeId: form.employeeId.trim(),
            role: form.role,
            roleIds: form.roleIds,
            roleNames,
            departmentId: primaryId,
            departmentName: primaryDeptName,
            departmentIds: deptIds,
            departmentNames: deptNames,
            primaryDepartmentId: primaryId,
            primaryDepartmentName: primaryDeptName,
            status: form.status,
            permissions: finalPermissions,
          },
          form.originalUser,
          userProfile
        );
        enqueueSnackbar('User account updated.', { variant: 'success' });
      }
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvite = async () => {
    if (!deleteTarget || !userProfile) return;
    try {
      await deleteUserInvite(deleteTarget.id, userProfile);
      enqueueSnackbar('Pending invite removed.', { variant: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const isEditingSelf = form.mode === 'edit-user' && form.targetId === userProfile?.uid;
  const allActions: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'print', 'export', 'import', 'assign', 'reassign', 'approve', 'reject', 'returnForCorrection', 'verify', 'process', 'release', 'configure'];

  const userColumns: GridColDef<UserProfile>[] = [
    {
      field: 'displayName',
      headerName: 'Full Name',
      flex: 1.3,
      minWidth: 200,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ height: '100%' }}>
          <Avatar src={row.photoURL || undefined} sx={{ width: 28, height: 28, bgcolor: 'primary.main', fontSize: 11, fontWeight: 700 }}>
            {getInitials(row.displayName || row.email)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={500} noWrap>{row.displayName}</Typography>
            {row.employeeId && <Typography variant="caption" color="text.secondary" noWrap display="block">{row.employeeId}</Typography>}
          </Box>
        </Stack>
      ),
    },
    { field: 'email', headerName: 'Google Email', flex: 1.3, minWidth: 200 },
    {
      field: 'role',
      headerName: 'Roles',
      flex: 1,
      minWidth: 160,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={0.5} flexWrap="wrap" alignItems="center" sx={{ py: 0.5 }}>
          <StatusChip label={row.role} hexColor={row.role === 'Admin' ? '#7C3AED' : '#0284C7'} />
          {(row.roleNames ?? []).slice(0, 2).map((rn) => (
            <Chip key={rn} size="small" label={rn} variant="outlined" sx={{ height: 20, fontSize: 11 }} />
          ))}
          {(row.roleNames?.length ?? 0) > 2 && <Typography variant="caption">+{(row.roleNames?.length ?? 0) - 2}</Typography>}
        </Stack>
      ),
    },
    {
      field: 'departmentName',
      headerName: 'Departments',
      flex: 1.1,
      minWidth: 160,
      renderCell: ({ row }) => {
        const names = row.departmentNames?.length ? row.departmentNames : row.departmentName ? [row.departmentName] : [];
        return <Typography variant="body2" noWrap>{names.length ? names.join(', ') : '—'}</Typography>;
      },
    },
    { field: 'status', headerName: 'Status', width: 150, renderCell: ({ value }) => <StatusChip label={String(value)} hexColor={getAccountStatusColor(String(value))} /> },
    { field: 'lastLoginAt', headerName: 'Last Login', width: 170, valueFormatter: (v) => formatDateTime(v) },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 120,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={0.5}>
          <Tooltip title="View details"><IconButton size="small" onClick={() => setViewUser(row)}><VisibilityOutlinedIcon fontSize="small" /></IconButton></Tooltip>
          {canEdit && <Tooltip title="Edit access"><IconButton size="small" onClick={() => {
            const deptIds = row.departmentIds?.length ? row.departmentIds : row.departmentId ? [row.departmentId] : [];
            setForm({
              mode: 'edit-user',
              targetId: row.uid,
              originalUser: row,
              email: row.email,
              username: row.username ?? '',
              initialPassword: '',
              firstName: row.firstName,
              lastName: row.lastName,
              contactNumber: row.contactNumber ?? '',
              employeeId: row.employeeId ?? '',
              role: row.role,
              roleIds: row.roleIds ?? [],
              departmentId: row.departmentId,
              departmentIds: deptIds,
              primaryDepartmentId: row.primaryDepartmentId || row.departmentId || deptIds[0] || '',
              status: row.status,
              permissions: JSON.parse(JSON.stringify(row.permissions || {})),
            });
            setDialogOpen(true);
          }}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>}
        </Stack>
      ),
    },
  ];

  const inviteColumns: GridColDef<UserInvite>[] = [
    { field: 'fullName', headerName: 'Name', flex: 1.1, minWidth: 170, valueGetter: (_v, row) => `${row.firstName} ${row.lastName}` },
    { field: 'email', headerName: 'Pre-approved Email', flex: 1.4, minWidth: 210 },
    { field: 'role', headerName: 'Role', width: 110, renderCell: ({ value }) => <StatusChip label={String(value)} hexColor={value === 'Admin' ? '#7C3AED' : '#0284C7'} /> },
    { field: 'departmentName', headerName: 'Department', flex: 1, minWidth: 140, valueFormatter: (v) => v || '—' },
    { field: 'status', headerName: 'Status', width: 150, renderCell: ({ value }) => <StatusChip label={String(value)} hexColor={getAccountStatusColor(String(value))} /> },
    { field: 'createdAt', headerName: 'Provisioned At', width: 170, valueFormatter: (v) => formatDateTime(v) },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 120,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={0.5}>
          {canEdit && <Tooltip title="Edit invite"><IconButton size="small" onClick={() => {
            const deptIds = row.departmentIds?.length ? row.departmentIds : row.departmentId ? [row.departmentId] : [];
            setForm({
              mode: 'edit-invite',
              targetId: row.id,
              email: row.email,
              username: row.username ?? '',
              initialPassword: '',
              firstName: row.firstName,
              lastName: row.lastName,
              contactNumber: row.contactNumber ?? '',
              employeeId: row.employeeId ?? '',
              role: row.role,
              roleIds: row.roleIds ?? [],
              departmentId: row.departmentId,
              departmentIds: deptIds,
              primaryDepartmentId: row.primaryDepartmentId || row.departmentId || deptIds[0] || '',
              status: row.status,
              permissions: JSON.parse(JSON.stringify(row.permissions || {})),
            });
            setDialogOpen(true);
          }}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>}
          {canDelete && <Tooltip title="Delete invite"><IconButton size="small" color="error" onClick={() => setDeleteTarget(row)}><DeleteOutlineIcon fontSize="small" /></IconButton></Tooltip>}
        </Stack>
      ),
    },
  ];

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="User Management"
        subtitle="Pre-provision authorized Google accounts, assign roles, departments, and granular permissions."
        actions={canCreate && <Button variant="contained" startIcon={<PersonAddOutlinedIcon />} onClick={() => { setForm(emptyForm()); setDialogOpen(true); }}>Provision User</Button>}
      />
      <Card sx={{ mb: 2.5, p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
          <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
            <Tab label={`Registered Users (${users.length})`} />
            <Tab label={`Pending First Login (${invites.filter((i) => !i.claimed).length})`} />
          </Tabs>
          <TextField size="small" placeholder="Search name or email..." value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: { xs: '100%', sm: 280 } }} InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }} />
        </Stack>
      </Card>
      <Card sx={{ height: 540 }}>
        {tab === 0 ? (
          <DataGrid rows={filteredUsers} getRowId={(r) => r.uid} columns={userColumns} loading={loading} pageSizeOptions={[10, 25, 50]} initialState={{ pagination: { paginationModel: { pageSize: 10 } } }} disableRowSelectionOnClick sx={{ border: 0 }} />
        ) : (
          <DataGrid rows={filteredInvites} columns={inviteColumns} loading={loading} pageSizeOptions={[10, 25, 50]} initialState={{ pagination: { paginationModel: { pageSize: 10 } } }} disableRowSelectionOnClick sx={{ border: 0 }} />
        )}
      </Card>

      <Dialog open={dialogOpen} onClose={saving ? undefined : () => setDialogOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>{form.mode === 'create-invite' ? 'Provision New User Account' : form.mode === 'edit-invite' ? 'Edit Provisioned Account' : 'Edit User Account & Permissions'}</DialogTitle>
        <DialogContent dividers>
          {isEditingSelf && <Alert severity="info" sx={{ mb: 2 }}>You are viewing your own account. Role, account status, and permissions cannot be self-modified.</Alert>}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} md={4}>
              <TextField
                fullWidth
                label="Username (Optional, non-email)"
                placeholder="e.g. jdoe"
                value={form.username}
                disabled={form.mode !== 'create-invite'}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                helperText="For Username/Password login without an email."
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                fullWidth
                label="Email Address (Optional if Username set)"
                type="email"
                value={form.email}
                disabled={form.mode !== 'create-invite'}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                helperText="Required for Gmail or Email Magic Link login."
              />
            </Grid>
            {form.mode === 'create-invite' && (
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  type="password"
                  label="Initial Password (Optional)"
                  placeholder="Min 6 characters"
                  value={form.initialPassword}
                  onChange={(e) => setForm({ ...form, initialPassword: e.target.value })}
                  helperText="Creates Username/Password credentials immediately."
                />
              </Grid>
            )}
            <Grid item xs={12} sm={6} md={4}><TextField fullWidth required label="First Name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={4}><TextField fullWidth required label="Last Name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={3}><TextField fullWidth label="Employee ID" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={3}><TextField fullWidth label="Contact Number" value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6} md={3}>
              <FormControl fullWidth disabled={isEditingSelf}>
                <InputLabel>System Access Tier</InputLabel>
                <Select label="System Access Tier" value={form.role} onChange={(e) => { const r = e.target.value as UserRole; setForm({ ...form, role: r, permissions: r === 'Admin' ? buildFullAdminPermissions() : form.permissions }); }}>
                  <MenuItem value="Admin">Admin (Full Access)</MenuItem>
                  <MenuItem value="User">User (Role &amp; Permission Based)</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <FormControl fullWidth disabled={isEditingSelf}>
                <InputLabel>Account Status</InputLabel>
                <Select label="Account Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AccountStatus })}>
                  {ACCOUNT_STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth disabled={isEditingSelf}>
                <InputLabel>Assigned RBAC Roles</InputLabel>
                <Select
                  multiple
                  value={form.roleIds}
                  onChange={(e) => setForm({ ...form, roleIds: e.target.value as string[] })}
                  input={<OutlinedInput label="Assigned RBAC Roles" />}
                  renderValue={(selected) =>
                    selected
                      .map((id) => roles.find((r) => r.id === id)?.roleName || id)
                      .join(', ')
                  }
                >
                  {roles.map((r) => (
                    <MenuItem key={r.id} value={r.id}>
                      <Checkbox size="small" checked={form.roleIds.includes(r.id)} />
                      <ListItemText primary={r.roleName} secondary={r.description} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth disabled={isEditingSelf}>
                <InputLabel>Assigned Departments</InputLabel>
                <Select
                  multiple
                  value={form.departmentIds}
                  onChange={(e) => {
                    const nextDepts = e.target.value as string[];
                    const nextPrimary = nextDepts.includes(form.primaryDepartmentId)
                      ? form.primaryDepartmentId
                      : nextDepts[0] || '';
                    setForm({ ...form, departmentIds: nextDepts, primaryDepartmentId: nextPrimary, departmentId: nextPrimary });
                  }}
                  input={<OutlinedInput label="Assigned Departments" />}
                  renderValue={(selected) =>
                    selected
                      .map((id) => departments.find((d) => d.id === id)?.departmentName || id)
                      .join(', ')
                  }
                >
                  {departments.map((d) => (
                    <MenuItem key={d.id} value={d.id}>
                      <Checkbox size="small" checked={form.departmentIds.includes(d.id)} />
                      <ListItemText primary={d.departmentName} secondary={d.departmentCode} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth disabled={isEditingSelf || form.departmentIds.length === 0}>
                <InputLabel>Primary Department</InputLabel>
                <Select
                  label="Primary Department"
                  value={form.primaryDepartmentId}
                  onChange={(e) => setForm({ ...form, primaryDepartmentId: e.target.value, departmentId: e.target.value })}
                >
                  {form.departmentIds.map((id) => {
                    const dept = departments.find((d) => d.id === id);
                    return <MenuItem key={id} value={id}>{dept?.departmentName || id}</MenuItem>;
                  })}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
          <Divider sx={{ mb: 2 }} />
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
            <Box>
              <Typography variant="subtitle1">Feature &amp; Action Permissions</Typography>
              <Typography variant="caption" color="text.secondary">{form.role === 'Admin' ? 'Administrators automatically hold full permissions.' : 'Select specific modules and actions.'}</Typography>
            </Box>
            {form.role === 'User' && !isEditingSelf && (
              <Stack direction="row" spacing={1}>
                <Button size="small" variant="outlined" onClick={() => setForm({ ...form, permissions: buildDefaultStaffPermissions() })}>Apply Staff Preset</Button>
                <Button size="small" color="inherit" onClick={() => setForm({ ...form, permissions: {} })}>Clear All</Button>
              </Stack>
            )}
          </Stack>
          <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 380 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ minWidth: 190 }}>Module</TableCell>
                  {allActions.map((act) => <TableCell key={act} align="center" sx={{ px: 0.75, fontSize: 12 }}>{PERMISSION_ACTION_LABELS[act]}</TableCell>)}
                </TableRow>
              </TableHead>
              <TableBody>
                {PERMISSION_MODULES.map((mod) => (
                  <TableRow key={mod.key} hover>
                    <TableCell>
                      <FormControlLabel sx={{ m: 0 }} control={<Checkbox size="small" disabled={form.role === 'Admin' || isEditingSelf} checked={mod.actions.every((a) => Boolean(form.role === 'Admin' || form.permissions[mod.key]?.[a]))} onChange={() => toggleAllForModule(mod.key, mod.actions)} />} label={<Typography variant="body2" fontWeight={600}>{mod.label}</Typography>} />
                    </TableCell>
                    {allActions.map((act) => (
                      <TableCell key={act} align="center" sx={{ px: 0.5 }}>
                        {mod.actions.includes(act) ? (
                          <Checkbox size="small" disabled={form.role === 'Admin' || isEditingSelf} checked={Boolean(form.role === 'Admin' || form.permissions[mod.key]?.[act])} onChange={() => togglePermission(mod.key, act)} />
                        ) : <Typography variant="caption" color="text.disabled">—</Typography>}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDialogOpen(false)} disabled={saving} color="inherit">Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Account'}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(viewUser)} onClose={() => setViewUser(null)} maxWidth="sm" fullWidth>
        <DialogTitle>User Account Details</DialogTitle>
        <DialogContent dividers>
          {viewUser && (
            <Stack spacing={1.5}>
              <Stack direction="row" spacing={2} alignItems="center">
                <Avatar src={viewUser.photoURL || undefined} sx={{ width: 56, height: 56, bgcolor: 'primary.main', fontSize: 18, fontWeight: 700 }}>
                  {getInitials(viewUser.displayName || viewUser.email)}
                </Avatar>
                <Box>
                  <Typography variant="caption" color="text.secondary">Full Name</Typography>
                  <Typography variant="body1" fontWeight={600}>{viewUser.displayName}</Typography>
                </Box>
              </Stack>
              <Box><Typography variant="caption" color="text.secondary">Google Email</Typography><Typography variant="body2">{viewUser.email}</Typography></Box>
              <Box><Typography variant="caption" color="text.secondary">Firebase UID</Typography><Typography variant="body2" fontFamily="monospace" fontSize={12}>{viewUser.uid}</Typography></Box>
              <Stack direction="row" spacing={3}>
                <Box><Typography variant="caption" color="text.secondary" display="block">Access Tier</Typography><StatusChip label={viewUser.role} hexColor={viewUser.role === 'Admin' ? '#7C3AED' : '#0284C7'} /></Box>
                <Box><Typography variant="caption" color="text.secondary" display="block">Status</Typography><StatusChip label={viewUser.status} hexColor={getAccountStatusColor(viewUser.status)} /></Box>
              </Stack>
              <Box><Typography variant="caption" color="text.secondary">Assigned RBAC Roles</Typography><Typography variant="body2">{viewUser.roleNames?.length ? viewUser.roleNames.join(', ') : 'None (Direct permissions only)'}</Typography></Box>
              <Box><Typography variant="caption" color="text.secondary">Departments</Typography><Typography variant="body2">{viewUser.departmentNames?.length ? `${viewUser.departmentNames.join(', ')}${viewUser.primaryDepartmentName ? ` (Primary: ${viewUser.primaryDepartmentName})` : ''}` : (viewUser.departmentName || 'Unassigned')}</Typography></Box>
              {(viewUser.employeeId || viewUser.contactNumber) && (
                <Stack direction="row" spacing={4}>
                  <Box><Typography variant="caption" color="text.secondary">Employee ID</Typography><Typography variant="body2">{viewUser.employeeId || '—'}</Typography></Box>
                  <Box><Typography variant="caption" color="text.secondary">Contact Number</Typography><Typography variant="body2">{viewUser.contactNumber || '—'}</Typography></Box>
                </Stack>
              )}
              <Divider />
              <Stack direction="row" spacing={4}>
                <Box><Typography variant="caption" color="text.secondary">Created At</Typography><Typography variant="body2">{formatDateTime(viewUser.createdAt)}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Last Updated</Typography><Typography variant="body2">{formatDateTime(viewUser.updatedAt)}</Typography></Box>
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setViewUser(null)}>Close</Button></DialogActions>
      </Dialog>

      <ConfirmDialog open={Boolean(deleteTarget)} title="Delete Provisioned Invite" message={`Remove the pending provisioning record for "${deleteTarget?.email}"?`} confirmLabel="Delete" onConfirm={handleDeleteInvite} onCancel={() => setDeleteTarget(null)} />
    </Box>
  );
};
