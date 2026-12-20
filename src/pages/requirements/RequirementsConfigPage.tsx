import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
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
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  createRequirementTemplate,
  deleteRequirementTemplate,
  fetchDocumentTypes,
  fetchRequirementTemplates,
  updateRequirementTemplate,
} from '@/services/documentTypes/documentTypeService';
import type { DocumentType, RequirementTemplate } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { getReadableErrorMessage } from '@/utils';

export const RequirementsConfigPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();
  const canConfigure = can('requirements', 'configure');

  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([]);
  const [templates, setTemplates] = useState<RequirementTemplate[]>([]);
  const [selectedDocTypeId, setSelectedDocTypeId] = useState('');
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RequirementTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RequirementTemplate | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    documentTypeId: '',
    requirementName: '',
    description: '',
    isMandatory: true,
    displayOrder: 1,
    isActive: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dts, tpls] = await Promise.all([
        fetchDocumentTypes(false),
        fetchRequirementTemplates(undefined, false),
      ]);
      setDocumentTypes(dts);
      setTemplates(tpls);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredTemplates = useMemo(() => {
    if (!selectedDocTypeId) return templates;
    return templates.filter((t) => t.documentTypeId === selectedDocTypeId);
  }, [templates, selectedDocTypeId]);

  const openCreate = () => {
    const dtId = selectedDocTypeId || documentTypes[0]?.id || '';
    setEditing(null);
    setForm({
      documentTypeId: dtId,
      requirementName: '',
      description: '',
      isMandatory: true,
      displayOrder:
        templates.filter((t) => t.documentTypeId === dtId).length + 1,
      isActive: true,
    });
    setDialogOpen(true);
  };

  const openEdit = (tpl: RequirementTemplate) => {
    setEditing(tpl);
    setForm({
      documentTypeId: tpl.documentTypeId,
      requirementName: tpl.requirementName,
      description: tpl.description,
      isMandatory: tpl.isMandatory,
      displayOrder: tpl.displayOrder,
      isActive: tpl.isActive,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!userProfile || !form.documentTypeId || !form.requirementName.trim()) {
      enqueueSnackbar('Document Type and Requirement Name are required.', {
        variant: 'warning',
      });
      return;
    }
    const dt = documentTypes.find((d) => d.id === form.documentTypeId);
    setSaving(true);
    try {
      if (editing) {
        await updateRequirementTemplate(
          editing.id,
          {
            ...form,
            documentTypeName: dt?.documentTypeName ?? editing.documentTypeName,
          },
          userProfile
        );
        enqueueSnackbar('Requirement template updated.', { variant: 'success' });
      } else {
        await createRequirementTemplate(
          {
            ...form,
            documentTypeName: dt?.documentTypeName ?? '',
          },
          userProfile
        );
        enqueueSnackbar('Requirement template created.', { variant: 'success' });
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
      await deleteRequirementTemplate(
        deleteTarget.id,
        `${deleteTarget.documentTypeName}: ${deleteTarget.requirementName}`,
        userProfile
      );
      enqueueSnackbar('Requirement template deleted.', { variant: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  return (
    <Box>
      <PageHeader
        title="Requirement Templates"
        subtitle="Configure per-document requirements. Changes apply to new requests while preserving historical checklists."
        actions={
          canConfigure && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={openCreate}
              disabled={documentTypes.length === 0}
            >
              Add Requirement
            </Button>
          )
        }
      />

      <Card sx={{ p: 2, mb: 2.5 }}>
        <FormControl size="small" sx={{ minWidth: 300 }}>
          <InputLabel>Filter by Document Type</InputLabel>
          <Select
            label="Filter by Document Type"
            value={selectedDocTypeId}
            onChange={(e) => setSelectedDocTypeId(e.target.value)}
          >
            <MenuItem value="">All Document Types</MenuItem>
            {documentTypes.map((dt) => (
              <MenuItem key={dt.id} value={dt.id}>
                {dt.code} — {dt.documentTypeName}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Card>

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell width={70}>Order</TableCell>
                <TableCell>Document Type</TableCell>
                <TableCell>Requirement Name</TableCell>
                <TableCell>Description</TableCell>
                <TableCell width={120}>Type</TableCell>
                <TableCell width={100}>Status</TableCell>
                {canConfigure && <TableCell align="right" width={110}>Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                    Loading requirement templates...
                  </TableCell>
                </TableRow>
              ) : filteredTemplates.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 5 }}>
                    <Typography variant="body2" color="text.secondary">
                      No requirement templates found.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                filteredTemplates.map((t) => (
                  <TableRow key={t.id} hover>
                    <TableCell>{t.displayOrder}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{t.documentTypeName}</TableCell>
                    <TableCell>{t.requirementName}</TableCell>
                    <TableCell>{t.description || '—'}</TableCell>
                    <TableCell>
                      <StatusChip
                        label={t.isMandatory ? 'Mandatory' : 'Optional'}
                        hexColor={t.isMandatory ? '#DC2626' : '#0284C7'}
                      />
                    </TableCell>
                    <TableCell>
                      <StatusChip
                        label={t.isActive ? 'Active' : 'Inactive'}
                        hexColor={t.isActive ? '#15803D' : '#64748B'}
                      />
                    </TableCell>
                    {canConfigure && (
                      <TableCell align="right">
                        <Tooltip title="Edit">
                          <IconButton size="small" onClick={() => openEdit(t)}>
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setDeleteTarget(t)}
                          >
                            <DeleteOutlineIcon fontSize="small" />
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
          {editing ? 'Edit Requirement Template' : 'Add Requirement Template'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <FormControl fullWidth required>
              <InputLabel>Document Type</InputLabel>
              <Select
                label="Document Type"
                value={form.documentTypeId}
                onChange={(e) => setForm({ ...form, documentTypeId: e.target.value })}
              >
                {documentTypes.map((dt) => (
                  <MenuItem key={dt.id} value={dt.id}>
                    {dt.code} — {dt.documentTypeName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              required
              label="Requirement Name"
              value={form.requirementName}
              onChange={(e) => setForm({ ...form, requirementName: e.target.value })}
            />
            <TextField
              label="Description"
              multiline
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <TextField
              type="number"
              label="Display Order"
              value={form.displayOrder}
              onChange={(e) =>
                setForm({ ...form, displayOrder: Number(e.target.value) || 1 })
              }
            />
            <Stack direction="row" spacing={3}>
              <FormControlLabel
                control={
                  <Switch
                    checked={form.isMandatory}
                    onChange={(e) =>
                      setForm({ ...form, isMandatory: e.target.checked })
                    }
                  />
                }
                label="Mandatory"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                }
                label="Active"
              />
            </Stack>
          </Stack>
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Requirement Template"
        message={`Delete "${deleteTarget?.requirementName}" from future "${deleteTarget?.documentTypeName}" requests? Existing requests will keep their snapshot.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};
