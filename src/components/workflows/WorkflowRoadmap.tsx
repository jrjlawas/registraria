import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonChecked';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import CancelIcon from '@mui/icons-material/Cancel';
import ReplayIcon from '@mui/icons-material/Replay';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import CallSplitOutlinedIcon from '@mui/icons-material/CallSplitOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { executeWorkflowStepAction } from '@/services/workflows/workflowExecutionService';
import type {
  RequestWorkflowActionLog,
  RequestWorkflowInstance,
  RequestWorkflowStep,
  WorkflowActionType,
  WorkflowStepExecutionStatus,
} from '@/types';
import { formatDateTime, getReadableErrorMessage } from '@/utils';

interface WorkflowRoadmapProps {
  instance: RequestWorkflowInstance | null;
  steps: RequestWorkflowStep[];
  actionLogs: RequestWorkflowActionLog[];
  onRefresh: () => Promise<void> | void;
}

const STEP_STATUS_META: Record<
  WorkflowStepExecutionStatus,
  { color: string; bg: string; icon: React.ReactNode }
> = {
  Completed: { color: '#059669', bg: '#ECFDF5', icon: <CheckCircleIcon fontSize="small" /> },
  Active: { color: '#0284C7', bg: '#E0F2FE', icon: <RadioButtonCheckedIcon fontSize="small" /> },
  Pending: { color: '#64748B', bg: '#F1F5F9', icon: <HourglassEmptyIcon fontSize="small" /> },
  Rejected: { color: '#DC2626', bg: '#FEF2F2', icon: <CancelIcon fontSize="small" /> },
  Returned: { color: '#EA580C', bg: '#FFF7ED', icon: <ReplayIcon fontSize="small" /> },
  Skipped: { color: '#94A3B8', bg: '#F8FAFC', icon: <SkipNextIcon fontSize="small" /> },
};

export const WorkflowRoadmap: React.FC<WorkflowRoadmapProps> = ({
  instance,
  steps,
  actionLogs,
  onRefresh,
}) => {
  const { userProfile } = useAuth();
  const { isAdmin, assignedRoles, userDepartmentIds } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const [selectedStep, setSelectedStep] = useState<RequestWorkflowStep | null>(null);
  const [actionDialog, setActionDialog] = useState<{
    step: RequestWorkflowStep;
    action: WorkflowActionType;
  } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const userRoleIds = useMemo(() => assignedRoles.map((r) => r.id), [assignedRoles]);

  const orderedSteps = useMemo(() => {
    if (!instance) return steps;
    const nodeOrder = new Map(instance.nodes.map((n, idx) => [n.id, n.data.displayOrder || idx + 1]));
    return [...steps].sort((a, b) => (nodeOrder.get(a.nodeId) ?? 99) - (nodeOrder.get(b.nodeId) ?? 99));
  }, [instance, steps]);

  const canActOnStep = (step: RequestWorkflowStep): boolean => {
    if (!userProfile || step.stepStatus !== 'Active' || instance?.status !== 'Active') return false;
    if (isAdmin) return true;
    const hasAssignment =
      (step.assignedUserIds?.length ?? 0) > 0 ||
      (step.assignedRoleIds?.length ?? 0) > 0 ||
      (step.assignedDepartmentIds?.length ?? 0) > 0;
    if (!hasAssignment) return true;
    return (
      step.assignedUserIds?.includes(userProfile.uid) ||
      step.assignedRoleIds?.some((r) => userRoleIds.includes(r)) ||
      step.assignedDepartmentIds?.some((d) => userDepartmentIds.includes(d))
    );
  };

  const handleConfirmAction = async () => {
    if (!actionDialog || !instance || !userProfile) return;
    setSubmitting(true);
    try {
      await executeWorkflowStepAction({
        instanceId: instance.id,
        stepId: actionDialog.step.id,
        action: actionDialog.action,
        remarks,
        actor: userProfile,
        userRoleIds,
        userDepartmentIds,
        isAdmin,
      });
      enqueueSnackbar(`Action "${actionDialog.action}" recorded.`, { variant: 'success' });
      setActionDialog(null);
      setRemarks('');
      setSelectedStep(null);
      await onRefresh();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!instance) {
    return (
      <Alert severity="info">
        This request does not have an attached visual workflow instance (legacy or workflow-free document type). Use the standard status controls to progress this request.
      </Alert>
    );
  }

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" sx={{ mb: 2, gap: 1 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="subtitle1" fontWeight={700}>
            Workflow Execution Roadmap
          </Typography>
          <Chip size="small" label={`v${instance.workflowVersion}`} variant="outlined" />
          <Chip
            size="small"
            label={instance.status}
            color={
              instance.status === 'Completed'
                ? 'success'
                : instance.status === 'Rejected'
                  ? 'error'
                  : 'primary'
            }
          />
        </Stack>
        <Typography variant="caption" color="text.secondary">
          Started {formatDateTime(instance.startedAt)}
          {instance.completedAt ? ` • Completed ${formatDateTime(instance.completedAt)}` : ''}
        </Typography>
      </Stack>

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Stack spacing={1.5}>
            {orderedSteps.map((step, index) => {
              const meta = STEP_STATUS_META[step.stepStatus] || STEP_STATUS_META.Pending;
              const isSelected = selectedStep?.id === step.id;
              const actionable = canActOnStep(step);
              const conditionBranch = instance.selectedConditionPaths?.[step.nodeId];

              return (
                <Paper
                  key={step.id}
                  variant="outlined"
                  onClick={() => setSelectedStep(step)}
                  sx={{
                    p: 1.75,
                    cursor: 'pointer',
                    borderWidth: isSelected || step.stepStatus === 'Active' ? 2 : 1,
                    borderColor: isSelected ? 'primary.main' : step.stepStatus === 'Active' ? meta.color : 'divider',
                    bgcolor: step.stepStatus === 'Active' ? `${meta.bg}66` : 'background.paper',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Box sx={{ color: meta.color, display: 'flex', alignItems: 'center' }}>{meta.icon}</Box>
                      <Box>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Typography variant="body2" fontWeight={700}>
                            {index + 1}. {step.stepName}
                          </Typography>
                          <Chip size="small" label={step.stepType.replace('_', ' ')} variant="outlined" sx={{ height: 18, fontSize: 10, textTransform: 'capitalize' }} />
                          {conditionBranch && (
                            <Chip
                              size="small"
                              icon={<CallSplitOutlinedIcon />}
                              label={`Path: ${conditionBranch.toUpperCase()}`}
                              color="warning"
                              sx={{ height: 20, fontSize: 10 }}
                            />
                          )}
                        </Stack>
                        {step.stepDescription && (
                          <Typography variant="caption" color="text.secondary" display="block">
                            {step.stepDescription}
                          </Typography>
                        )}
                      </Box>
                    </Stack>
                    <Chip
                      size="small"
                      label={step.stepStatus}
                      sx={{ bgcolor: meta.bg, color: meta.color, fontWeight: 700 }}
                    />
                  </Stack>

                  {step.approvalsReceived?.length > 0 && (
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mt: 1, pl: 4 }}>
                      {step.approvalsReceived.map((v, i) => (
                        <Chip
                          key={i}
                          size="small"
                          label={`${v.name}: ${v.decision}`}
                          variant="outlined"
                          sx={{ height: 20, fontSize: 11 }}
                        />
                      ))}
                    </Stack>
                  )}

                  {actionable && step.allowedActions?.length > 0 && (
                    <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1.5, pl: 4, gap: 0.75 }} onClick={(e) => e.stopPropagation()}>
                      {step.allowedActions.map((act) => (
                        <Button
                          key={act}
                          size="small"
                          variant={act === 'Approve' || act === 'Verify' || act === 'Complete Processing' ? 'contained' : 'outlined'}
                          color={
                            act === 'Reject'
                              ? 'error'
                              : act === 'Return for Correction' || act === 'Request Additional Information'
                                ? 'warning'
                                : 'primary'
                          }
                          onClick={() => {
                            setRemarks('');
                            setActionDialog({ step, action: act });
                          }}
                        >
                          {act}
                        </Button>
                      ))}
                    </Stack>
                  )}
                </Paper>
              );
            })}
          </Stack>
        </Grid>

        <Grid item xs={12} md={5}>
          <Card variant="outlined" sx={{ p: 2, mb: 2 }}>
            {selectedStep ? (
              <Stack spacing={1.25}>
                <Typography variant="subtitle2" fontWeight={700}>{selectedStep.stepName}</Typography>
                <Typography variant="caption" color="text.secondary">{selectedStep.stepDescription || 'No description'}</Typography>
                <Divider />
                <Typography variant="caption"><strong>Status:</strong> {selectedStep.stepStatus}</Typography>
                <Typography variant="caption"><strong>Approval Rule:</strong> {selectedStep.approvalRule} {selectedStep.approvalRule === 'minimum' ? `(${selectedStep.minimumApprovals})` : ''}</Typography>
                <Typography variant="caption"><strong>Started:</strong> {selectedStep.startedAt ? formatDateTime(selectedStep.startedAt) : 'Not started'}</Typography>
                <Typography variant="caption"><strong>Completed:</strong> {selectedStep.completedAt ? formatDateTime(selectedStep.completedAt) : '—'}</Typography>
                {selectedStep.lastRemarks && (
                  <Alert severity="info" sx={{ py: 0.5 }}>
                    <Typography variant="caption">{selectedStep.lastRemarks}</Typography>
                  </Alert>
                )}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Click any step on the left to inspect its assignees, timestamps, approval votes, and remarks.
              </Typography>
            )}
          </Card>

          <Card variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              Workflow Action Log ({actionLogs.length})
            </Typography>
            {actionLogs.length === 0 ? (
              <Typography variant="caption" color="text.secondary">No actions recorded yet.</Typography>
            ) : (
              <Stack spacing={1}>
                {actionLogs.map((log) => (
                  <Box key={log.id} sx={{ pb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="caption" fontWeight={700}>{log.stepName} — {log.action}</Typography>
                      <Typography variant="caption" color="text.secondary">{formatDateTime(log.timestamp)}</Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" display="block">
                      By {log.performedByName}{log.remarks ? `: "${log.remarks}"` : ''}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            )}
          </Card>
        </Grid>
      </Grid>

      <Dialog open={Boolean(actionDialog)} onClose={submitting ? undefined : () => setActionDialog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {actionDialog?.action} — {actionDialog?.step.stepName}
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
          <Button variant="contained" onClick={handleConfirmAction} disabled={submitting}>
            {submitting ? 'Submitting...' : `Confirm ${actionDialog?.action}`}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
