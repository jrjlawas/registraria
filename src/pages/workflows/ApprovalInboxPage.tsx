import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  executeWorkflowStepAction,
  fetchPendingStepsForUser,
} from '@/services/workflows/workflowExecutionService';
import type { RequestWorkflowStep, WorkflowActionType } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { formatDateTime, getReadableErrorMessage } from '@/utils';

export const ApprovalInboxPage: React.FC = () => {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { isAdmin, assignedRoles, userDepartmentIds } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const [steps, setSteps] = useState<RequestWorkflowStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionDialog, setActionDialog] = useState<{
    step: RequestWorkflowStep;
    action: WorkflowActionType;
  } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const userRoleIds = useMemo(() => assignedRoles.map((r) => r.id), [assignedRoles]);

  const loadInbox = useCallback(async () => {
    if (!userProfile) return;
    setLoading(true);
    try {
      const list = await fetchPendingStepsForUser(
        userProfile,
        userRoleIds,
        userDepartmentIds,
        isAdmin
      );
      setSteps(list);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [userProfile, userRoleIds, userDepartmentIds, isAdmin, enqueueSnackbar]);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  const handleConfirm = async () => {
    if (!actionDialog || !userProfile) return;
    setSubmitting(true);
    try {
      await executeWorkflowStepAction({
        instanceId: actionDialog.step.instanceId,
        stepId: actionDialog.step.id,
        action: actionDialog.action,
        remarks,
        actor: userProfile,
        userRoleIds,
        userDepartmentIds,
        isAdmin,
      });
      enqueueSnackbar(`Action "${actionDialog.action}" completed.`, { variant: 'success' });
      setActionDialog(null);
      setRemarks('');
      await loadInbox();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const columns: GridColDef<RequestWorkflowStep>[] = [
    {
      field: 'requestReferenceNumber',
      headerName: 'Request Ref #',
      width: 160,
      renderCell: ({ value }) => <Typography variant="body2" fontWeight={700}>{value}</Typography>,
    },
    { field: 'stepName', headerName: 'Current Step', flex: 1.2, minWidth: 180 },
    {
      field: 'stepType',
      headerName: 'Type',
      width: 140,
      renderCell: ({ value }) => <Chip size="small" label={String(value).replace('_', ' ')} variant="outlined" sx={{ textTransform: 'capitalize' }} />,
    },
    {
      field: 'startedAt',
      headerName: 'Pending Since',
      width: 170,
      valueFormatter: (v) => formatDateTime(v),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 340,
      sortable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ height: '100%' }}>
          {(row.allowedActions || []).slice(0, 3).map((act) => (
            <Button
              key={act}
              size="small"
              variant={act === 'Approve' || act === 'Verify' || act === 'Complete Processing' ? 'contained' : 'outlined'}
              color={act === 'Reject' ? 'error' : act === 'Return for Correction' ? 'warning' : 'primary'}
              onClick={() => {
                setRemarks('');
                setActionDialog({ step: row, action: act });
              }}
            >
              {act}
            </Button>
          ))}
          <Tooltip title="Open Request">
            <IconButton size="small" onClick={() => navigate(`/document-requests/${row.requestId}`)}>
              <OpenInNewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      ),
    },
  ];

  if (loading && steps.length === 0) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Approval & Workflow Inbox"
        subtitle="Actionable workflow steps assigned to you, your roles, or your departments."
        actions={
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={loadInbox} disabled={loading}>
            Refresh
          </Button>
        }
      />

      <Card>
        <DataGrid
          rows={steps}
          columns={columns}
          loading={loading}
          autoHeight
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          disableRowSelectionOnClick
          sx={{ border: 0 }}
        />
      </Card>

      <Dialog open={Boolean(actionDialog)} onClose={submitting ? undefined : () => setActionDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {actionDialog?.action} — {actionDialog?.step.requestReferenceNumber} ({actionDialog?.step.stepName})
        </DialogTitle>
        <DialogContent dividers>
          <TextField
            fullWidth
            multiline
            rows={3}
            label="Remarks / Decision Notes"
            required={Boolean(
              actionDialog?.step.remarksRequired ||
                actionDialog?.action === 'Reject' ||
                actionDialog?.action === 'Return for Correction'
            )}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            sx={{ mt: 0.5 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActionDialog(null)} disabled={submitting} color="inherit">Cancel</Button>
          <Button variant="contained" onClick={handleConfirm} disabled={submitting}>
            {submitting ? 'Processing...' : `Confirm ${actionDialog?.action}`}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
