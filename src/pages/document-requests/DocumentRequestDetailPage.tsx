import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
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
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import SyncAltOutlinedIcon from '@mui/icons-material/SyncAltOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import AddIcon from '@mui/icons-material/Add';
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  addRequestNote,
  fetchDocumentRequestById,
  fetchRequestNotes,
  fetchRequestRequirements,
  fetchRequestStatusHistory,
  regenerateTrackingToken,
  revokeTrackingToken,
  transitionRequestStatus,
  updateRequestDetails,
  updateRequestRequirementStatus,
} from '@/services/documentRequests/documentRequestService';
import { fetchRequestStatuses } from '@/services/documentTypes/documentTypeService';
import {
  fetchRequestAssignments,
  fetchWorkflowForRequest,
  reassignFacilitator,
} from '@/services/workflows/workflowExecutionService';
import { createTask, fetchTasksByRequest } from '@/services/tasks/taskService';
import { fetchUsers } from '@/services/users/userService';
import { fetchDepartments } from '@/services/settings/settingsService';
import { REQUIREMENT_STATUSES, TASK_PRIORITIES } from '@/config/constants';
import type {
  Department,
  DocumentRequest,
  NoteType,
  RequestAssignmentLog,
  RequestNote,
  RequestRequirement,
  RequestStatus,
  RequestStatusHistory,
  RequestTask,
  RequestWorkflowActionLog,
  RequestWorkflowInstance,
  RequestWorkflowStep,
  RequirementStatus,
  TaskPriority,
  UserProfile,
} from '@/types';
import { WorkflowRoadmap } from '@/components/workflows/WorkflowRoadmap';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { PageHeader } from '@/components/common/PageHeader';
import {
  getPriorityColor,
  getRequirementStatusColor,
  getTaskStatusColor,
  StatusChip,
} from '@/components/common/StatusChip';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { formatDate, formatDateTime, getReadableErrorMessage } from '@/utils';

export const DocumentRequestDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const [tab, setTab] = useState(0);
  const [request, setRequest] = useState<DocumentRequest | null>(null);
  const [requirements, setRequirements] = useState<RequestRequirement[]>([]);
  const [history, setHistory] = useState<RequestStatusHistory[]>([]);
  const [tasks, setTasks] = useState<RequestTask[]>([]);
  const [notes, setNotes] = useState<RequestNote[]>([]);
  const [statuses, setStatuses] = useState<RequestStatus[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [wfInstance, setWfInstance] = useState<RequestWorkflowInstance | null>(null);
  const [wfSteps, setWfSteps] = useState<RequestWorkflowStep[]>([]);
  const [wfActionLogs, setWfActionLogs] = useState<RequestWorkflowActionLog[]>([]);
  const [assignmentLogs, setAssignmentLogs] = useState<RequestAssignmentLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Facilitator Dialog
  const [facilitatorDialog, setFacilitatorDialog] = useState(false);
  const [nextFacilitatorUid, setNextFacilitatorUid] = useState('');
  const [facilitatorReason, setFacilitatorReason] = useState('');
  const [savingFacilitator, setSavingFacilitator] = useState(false);

  // Status Transition Dialog
  const [statusDialog, setStatusDialog] = useState(false);
  const [nextStatusId, setNextStatusId] = useState('');
  const [statusRemarks, setStatusRemarks] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Requirement Update Dialog
  const [reqTarget, setReqTarget] = useState<RequestRequirement | null>(null);
  const [reqStatus, setReqStatus] = useState<RequirementStatus>('Verified');
  const [reqRemarks, setReqRemarks] = useState('');

  // Assign Personnel Dialog
  const [assignDialog, setAssignDialog] = useState(false);
  const [assigneeUid, setAssigneeUid] = useState('');

  // Add Task Dialog
  const [taskDialog, setTaskDialog] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assignedPersonnelUid: '',
    assignedDepartmentId: '',
    priority: 'Medium' as TaskPriority,
    dueDate: new Date().toISOString().slice(0, 10),
  });

  // Add Note Form
  const [noteContent, setNoteContent] = useState('');
  const [noteType, setNoteType] = useState<NoteType>('Internal Notes');

  // Token Confirmations
  const [revokeConfirm, setRevokeConfirm] = useState(false);

  const canEdit = can('documentRequests', 'edit');
  const canAssign = can('documentRequests', 'assign') || can('documentRequests', 'reassign');
  const canPrint = can('documentRequests', 'print');
  const canVerifyReq = can('requirements', 'verify');
  const canCreateTask = can('tasks', 'create');
  const canChat = can('communication', 'view');

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [req, reqs, hist, tsks, nts, sts, usrs, depts, wfData, assignHist] = await Promise.all([
        fetchDocumentRequestById(id),
        fetchRequestRequirements(id),
        fetchRequestStatusHistory(id),
        fetchTasksByRequest(id),
        fetchRequestNotes(id),
        fetchRequestStatuses(true),
        fetchUsers().catch(() => [] as UserProfile[]),
        fetchDepartments(true).catch(() => [] as Department[]),
        fetchWorkflowForRequest(id).catch(() => ({ instance: null, steps: [], actionLogs: [] })),
        fetchRequestAssignments(id).catch(() => [] as RequestAssignmentLog[]),
      ]);
      setRequest(req);
      setRequirements(reqs);
      setHistory(hist);
      setTasks(tsks);
      setNotes(nts);
      setStatuses(sts);
      setUsers(usrs.filter((u) => u.status === 'Active'));
      setDepartments(depts);
      setWfInstance(wfData.instance);
      setWfSteps(wfData.steps);
      setWfActionLogs(wfData.actionLogs);
      setAssignmentLogs(assignHist);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [id, enqueueSnackbar]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentStatusConfig = useMemo(
    () => statuses.find((s) => s.id === request?.requestStatusId),
    [statuses, request?.requestStatusId]
  );

  const allowedNextStatuses = useMemo(() => {
    if (!currentStatusConfig) return statuses;
    if (
      !currentStatusConfig.allowedNextStatusIds ||
      currentStatusConfig.allowedNextStatusIds.length === 0
    ) {
      return statuses.filter((s) => s.id !== currentStatusConfig.id);
    }
    return statuses.filter((s) =>
      currentStatusConfig.allowedNextStatusIds.includes(s.id)
    );
  }, [statuses, currentStatusConfig]);

  const handleStatusChange = async () => {
    if (!request || !userProfile || !nextStatusId) return;
    const nextStatus = statuses.find((s) => s.id === nextStatusId);
    if (!nextStatus) return;

    setUpdatingStatus(true);
    try {
      await transitionRequestStatus(
        request,
        currentStatusConfig,
        nextStatus,
        statusRemarks,
        statusMessage,
        userProfile
      );
      enqueueSnackbar(`Status updated to "${nextStatus.statusName}".`, {
        variant: 'success',
      });
      setStatusDialog(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRequirementUpdate = async () => {
    if (!reqTarget || !userProfile) return;
    try {
      await updateRequestRequirementStatus(
        reqTarget,
        reqStatus,
        reqRemarks,
        userProfile
      );
      enqueueSnackbar('Requirement status updated.', { variant: 'success' });
      setReqTarget(null);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleAssignPersonnel = async () => {
    if (!request || !userProfile) return;
    const person = users.find((u) => u.uid === assigneeUid);
    try {
      await updateRequestDetails(
        request.id,
        {
          assignedPersonnelUid: person?.uid ?? '',
          assignedPersonnelName: person?.displayName ?? '',
        },
        request,
        userProfile
      );
      enqueueSnackbar('Assigned personnel updated.', { variant: 'success' });
      setAssignDialog(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleCreateTask = async () => {
    if (!request || !userProfile || !taskForm.title.trim()) return;
    const person = users.find((u) => u.uid === taskForm.assignedPersonnelUid);
    const dept = departments.find((d) => d.id === taskForm.assignedDepartmentId);
    try {
      await createTask(
        {
          requestId: request.id,
          requestReferenceNumber: request.requestReferenceNumber,
          title: taskForm.title,
          description: taskForm.description,
          assignedPersonnelUid: person?.uid ?? '',
          assignedPersonnelName: person?.displayName ?? 'Unassigned',
          assignedDepartmentId: dept?.id ?? '',
          assignedDepartmentName: dept?.departmentName ?? 'Unassigned',
          priority: taskForm.priority,
          dueDate: taskForm.dueDate,
        },
        userProfile
      );
      enqueueSnackbar('Task created and assigned.', { variant: 'success' });
      setTaskDialog(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleAddNote = async () => {
    if (!request || !userProfile || !noteContent.trim()) return;
    try {
      await addRequestNote(request, noteContent, noteType, userProfile);
      if (noteType === 'Student-Facing Remarks') {
        await updateRequestDetails(
          request.id,
          { studentFacingMessage: noteContent.trim() },
          request,
          userProfile
        );
      }
      setNoteContent('');
      enqueueSnackbar('Note added.', { variant: 'success' });
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleRevokeToken = async () => {
    if (!request || !userProfile) return;
    try {
      await revokeTrackingToken(request, userProfile);
      setRevokeConfirm(false);
      enqueueSnackbar('Public QR tracking token revoked.', { variant: 'info' });
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const handleRegenerateToken = async () => {
    if (!request || !userProfile) return;
    try {
      await regenerateTrackingToken(request, userProfile);
      enqueueSnackbar('New QR tracking token generated.', { variant: 'success' });
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  if (loading) return <SkeletonLoader variant="detail" />;
  if (!request) {
    return (
      <Box sx={{ py: 6, textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>
          Document Request Not Found
        </Typography>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/document-requests')}
        >
          Back to Document Requests
        </Button>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title={request.requestReferenceNumber}
        subtitle={`${request.documentTypeNameSnapshot} • ${request.studentName} (${request.studentId})`}
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<ArrowBackIcon />}
              onClick={() => navigate('/document-requests')}
            >
              Back
            </Button>
            {canPrint && (
              <>
                <Button
                  variant="outlined"
                  startIcon={<ChecklistOutlinedIcon />}
                  onClick={() =>
                    navigate(`/document-requests/${request.id}/checklist`)
                  }
                >
                  Checklist
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<ReceiptLongOutlinedIcon />}
                  onClick={() =>
                    navigate(`/document-requests/${request.id}/receipt`)
                  }
                >
                  Receipt & QR
                </Button>
              </>
            )}
            {canChat && (
              <Button
                variant="outlined"
                startIcon={<ChatOutlinedIcon />}
                onClick={() =>
                  navigate(`/messages?requestId=${request.id}&ref=${encodeURIComponent(request.requestReferenceNumber)}`)
                }
              >
                Request Chat
              </Button>
            )}
            {canEdit && (
              <Button
                variant="contained"
                startIcon={<SyncAltOutlinedIcon />}
                onClick={() => {
                  setNextStatusId(allowedNextStatuses[0]?.id ?? '');
                  setStatusRemarks('');
                  setStatusMessage(
                    allowedNextStatuses[0]?.studentFacingDefaultMessage ?? ''
                  );
                  setStatusDialog(true);
                }}
              >
                Update Status
              </Button>
            )}
          </>
        }
      />

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Card sx={{ mb: 2.5 }}>
            <Tabs
              value={tab}
              onChange={(_e, v) => setTab(v)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{ px: 2 }}
            >
              <Tab label="Overview" />
              <Tab label={`Requirements (${requirements.length})`} />
              <Tab label={`Tasks (${tasks.length})`} />
              <Tab label={`Notes (${notes.length})`} />
              <Tab label={`Status History (${history.length})`} />
              <Tab label="Workflow Roadmap" />
              <Tab label={`Facilitator History (${assignmentLogs.length})`} />
            </Tabs>
          </Card>

          {tab === 0 && (
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 2 }}
                >
                  <Typography variant="subtitle1">Request Details</Typography>
                  <StatusChip
                    label={request.requestStatusNameSnapshot}
                    hexColor={request.requestStatusColorSnapshot}
                    size="medium"
                  />
                </Stack>
                <Grid container spacing={2.5}>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Student Name (Snapshot)
                    </Typography>
                    <Typography variant="body1" fontWeight={600}>
                      {request.studentSnapshot?.fullName || request.studentName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      ID: {request.studentId} •{' '}
                      {request.studentSnapshot?.programName || '—'}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Requested Document(s)
                    </Typography>
                    <Typography variant="body1" fontWeight={600}>
                      {request.documentTypeNameSnapshot}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Total Copies: {request.copies} • AY {request.academicYear}
                    </Typography>
                  </Grid>
                  {request.requestedItems && request.requestedItems.length > 0 && (
                    <Grid item xs={12}>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.75 }}>
                        Requested Document Breakdown ({request.requestedItems.length})
                      </Typography>
                      <TableContainer component={Paper} variant="outlined">
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell>#</TableCell>
                              <TableCell>Document Type</TableCell>
                              <TableCell width={90}>Copies</TableCell>
                              <TableCell>Purpose</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {request.requestedItems.map((item, idx) => (
                              <TableRow key={item.itemId}>
                                <TableCell>{idx + 1}</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>
                                  {item.documentTypeNameSnapshot}
                                </TableCell>
                                <TableCell>{item.copies}</TableCell>
                                <TableCell>{item.purpose || '—'}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </Grid>
                  )}
                  <Grid item xs={12} sm={4}>
                    <Typography variant="caption" color="text.secondary">
                      Request Date
                    </Typography>
                    <Typography variant="body2">
                      {formatDate(request.requestDate)}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Typography variant="caption" color="text.secondary">
                      Expected Completion
                    </Typography>
                    <Typography variant="body2">
                      {formatDate(request.expectedCompletionDate)}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Typography variant="caption" color="text.secondary">
                      Registrar Facilitator
                    </Typography>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="body2" fontWeight={600}>
                        {request.facilitatorName || request.assignedPersonnelName || 'Unassigned'}
                      </Typography>
                      {canAssign && (
                        <Button
                          size="small"
                          onClick={() => {
                            setNextFacilitatorUid(request.facilitatorUid ?? request.assignedPersonnelUid ?? '');
                            setFacilitatorReason('');
                            setFacilitatorDialog(true);
                          }}
                        >
                          {request.facilitatorUid ? 'Reassign' : 'Assign'}
                        </Button>
                      )}
                    </Stack>
                  </Grid>
                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary">
                      Purpose
                    </Typography>
                    <Typography variant="body2">{request.purpose || '—'}</Typography>
                  </Grid>
                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary">
                      Student-Facing Message (Public QR)
                    </Typography>
                    <Typography variant="body2">
                      {request.studentFacingMessage || '—'}
                    </Typography>
                  </Grid>
                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary">
                      Internal Remarks (Staff Only)
                    </Typography>
                    <Typography variant="body2">
                      {request.internalRemarks || '—'}
                    </Typography>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          )}

          {tab === 1 && (
            <Card>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Document</TableCell>
                      <TableCell>Requirement</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Verified By</TableCell>
                      <TableCell>Remarks</TableCell>
                      {canVerifyReq && <TableCell align="right">Action</TableCell>}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {requirements.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                          No requirements attached to this request.
                        </TableCell>
                      </TableRow>
                    ) : (
                      requirements.map((req) => (
                        <TableRow key={req.id} hover>
                          <TableCell sx={{ fontWeight: 500 }}>
                            {req.documentTypeNameSnapshot || request.documentTypeNameSnapshot}
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {req.requirementNameSnapshot}
                            </Typography>
                            {req.descriptionSnapshot && (
                              <Typography variant="caption" color="text.secondary">
                                {req.descriptionSnapshot}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            {req.isMandatorySnapshot ? 'Mandatory' : 'Optional'}
                          </TableCell>
                          <TableCell>
                            <StatusChip
                              label={req.requirementStatus}
                              hexColor={getRequirementStatusColor(req.requirementStatus)}
                            />
                          </TableCell>
                          <TableCell>{req.verifiedByName || '—'}</TableCell>
                          <TableCell>{req.remarks || '—'}</TableCell>
                          {canVerifyReq && (
                            <TableCell align="right">
                              <Button
                                size="small"
                                onClick={() => {
                                  setReqTarget(req);
                                  setReqStatus(req.requirementStatus);
                                  setReqRemarks(req.remarks ?? '');
                                }}
                              >
                                Update
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          )}

          {tab === 2 && (
            <Card>
              <CardContent>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 2 }}
                >
                  <Typography variant="subtitle1">Related Tasks</Typography>
                  {canCreateTask && (
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<AddIcon />}
                      onClick={() => setTaskDialog(true)}
                    >
                      Add Task
                    </Button>
                  )}
                </Stack>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Task</TableCell>
                        <TableCell>Assigned To</TableCell>
                        <TableCell>Priority</TableCell>
                        <TableCell>Due Date</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {tasks.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                            No tasks created for this request yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        tasks.map((t) => (
                          <TableRow key={t.id} hover>
                            <TableCell sx={{ fontWeight: 600 }}>{t.title}</TableCell>
                            <TableCell>{t.assignedPersonnelName || '—'}</TableCell>
                            <TableCell>
                              <StatusChip
                                label={t.priority}
                                hexColor={getPriorityColor(t.priority)}
                              />
                            </TableCell>
                            <TableCell>{formatDate(t.dueDate)}</TableCell>
                            <TableCell>
                              <StatusChip
                                label={t.taskStatus}
                                hexColor={getTaskStatusColor(t.taskStatus)}
                              />
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          )}

          {tab === 3 && (
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="subtitle1" gutterBottom>
                  Request Notes & Remarks
                </Typography>
                <Stack spacing={2} sx={{ mb: 3 }}>
                  <FormControl size="small" sx={{ maxWidth: 260 }}>
                    <InputLabel>Note Visibility</InputLabel>
                    <Select
                      label="Note Visibility"
                      value={noteType}
                      onChange={(e) => setNoteType(e.target.value as NoteType)}
                    >
                      <MenuItem value="Internal Notes">
                        Internal Notes (Staff Only)
                      </MenuItem>
                      <MenuItem value="Student-Facing Remarks">
                        Student-Facing Remarks (Updates Public QR)
                      </MenuItem>
                    </Select>
                  </FormControl>
                  <TextField
                    fullWidth
                    multiline
                    rows={2}
                    placeholder="Write a note or student-facing update..."
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                  />
                  <Box>
                    <Button
                      variant="contained"
                      size="small"
                      disabled={!noteContent.trim()}
                      onClick={handleAddNote}
                    >
                      Add Note
                    </Button>
                  </Box>
                </Stack>
                <Divider sx={{ mb: 2 }} />
                <Stack spacing={1.5}>
                  {notes.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No notes recorded yet.
                    </Typography>
                  ) : (
                    notes.map((n) => (
                      <Paper key={n.id} variant="outlined" sx={{ p: 2 }}>
                        <Stack
                          direction="row"
                          justifyContent="space-between"
                          alignItems="center"
                          sx={{ mb: 0.75 }}
                        >
                          <StatusChip
                            label={n.noteType}
                            hexColor={
                              n.noteType === 'Student-Facing Remarks'
                                ? '#0284C7'
                                : '#64748B'
                            }
                          />
                          <Typography variant="caption" color="text.secondary">
                            {n.createdByName} • {formatDateTime(n.createdAt)}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" whiteSpace="pre-wrap">
                          {n.noteContent}
                        </Typography>
                      </Paper>
                    ))
                  )}
                </Stack>
              </CardContent>
            </Card>
          )}

          {tab === 4 && (
            <Card>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date & Time</TableCell>
                      <TableCell>From</TableCell>
                      <TableCell>To</TableCell>
                      <TableCell>Changed By</TableCell>
                      <TableCell>Remarks</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {history.map((h) => (
                      <TableRow key={h.id} hover>
                        <TableCell>{formatDateTime(h.changedAt)}</TableCell>
                        <TableCell>{h.previousStatusName}</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{h.newStatusName}</TableCell>
                        <TableCell>{h.changedByName}</TableCell>
                        <TableCell>{h.remarks || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          )}

          {tab === 5 && (
            <Card>
              <CardContent sx={{ p: 3 }}>
                <WorkflowRoadmap
                  instance={wfInstance}
                  steps={wfSteps}
                  actionLogs={wfActionLogs}
                  onRefresh={loadData}
                />
              </CardContent>
            </Card>
          )}

          {tab === 6 && (
            <Card>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date & Time</TableCell>
                      <TableCell>Previous Facilitator</TableCell>
                      <TableCell>New Facilitator</TableCell>
                      <TableCell>Assigned By</TableCell>
                      <TableCell>Reason</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {assignmentLogs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} align="center" sx={{ py: 3 }}>
                          <Typography variant="body2" color="text.secondary">No facilitator assignments recorded yet.</Typography>
                        </TableCell>
                      </TableRow>
                    ) : (
                      assignmentLogs.map((a) => (
                        <TableRow key={a.id} hover>
                          <TableCell>{formatDateTime(a.assignedAt)}</TableCell>
                          <TableCell>{a.previousFacilitatorName}</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>{a.newFacilitatorName}</TableCell>
                          <TableCell>{a.assignedByName}</TableCell>
                          <TableCell>{a.reason || '—'}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          )}
        </Grid>

        <Grid item xs={12} lg={4}>
          <Stack spacing={2.5}>
            <QrCodeCard
              trackingToken={request.trackingToken}
              referenceNumber={request.requestReferenceNumber}
              isActive={request.trackingActive}
            />
            {canChat && (
              <Button
                variant="outlined"
                startIcon={<ChatOutlinedIcon />}
                onClick={() =>
                  navigate(`/messages?requestId=${request.id}&ref=${encodeURIComponent(request.requestReferenceNumber)}`)
                }
              >
                Request Chat
              </Button>
            )}
            {canEdit && (
              <Card>
                <CardContent>
                  <Typography variant="subtitle2" gutterBottom>
                    QR Tracking Controls
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<RefreshIcon />}
                      onClick={handleRegenerateToken}
                    >
                      Regenerate Token
                    </Button>
                    {request.trackingActive && (
                      <Button
                        size="small"
                        color="error"
                        variant="outlined"
                        startIcon={<BlockOutlinedIcon />}
                        onClick={() => setRevokeConfirm(true)}
                      >
                        Revoke Token
                      </Button>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            )}
          </Stack>
        </Grid>
      </Grid>

      {/* Status Transition Dialog */}
      <Dialog
        open={statusDialog}
        onClose={() => setStatusDialog(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Update Request Status</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {allowedNextStatuses.length === 0 ? (
              <Alert severity="info">
                No further status transitions are permitted from &quot;
                {request.requestStatusNameSnapshot}&quot;.
              </Alert>
            ) : (
              <>
                <FormControl fullWidth required>
                  <InputLabel>New Status</InputLabel>
                  <Select
                    label="New Status"
                    value={nextStatusId}
                    onChange={(e) => {
                      const idVal = e.target.value;
                      setNextStatusId(idVal);
                      const st = statuses.find((s) => s.id === idVal);
                      if (st?.studentFacingDefaultMessage) {
                        setStatusMessage(st.studentFacingDefaultMessage);
                      }
                    }}
                  >
                    {allowedNextStatuses.map((s) => (
                      <MenuItem key={s.id} value={s.id}>
                        {s.statusName} ({s.category})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  fullWidth
                  multiline
                  rows={2}
                  label="Student-Facing Message (Synced to Public QR)"
                  value={statusMessage}
                  onChange={(e) => setStatusMessage(e.target.value)}
                />
                <TextField
                  fullWidth
                  multiline
                  rows={2}
                  label="Internal Transition Remarks"
                  value={statusRemarks}
                  onChange={(e) => setStatusRemarks(e.target.value)}
                />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStatusDialog(false)} color="inherit">
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={updatingStatus || !nextStatusId}
            onClick={handleStatusChange}
          >
            {updatingStatus ? 'Updating...' : 'Save Status'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Requirement Update Dialog */}
      <Dialog
        open={Boolean(reqTarget)}
        onClose={() => setReqTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Update Requirement</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <Typography variant="subtitle2">
              {reqTarget?.requirementNameSnapshot}
            </Typography>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={reqStatus}
                onChange={(e) =>
                  setReqStatus(e.target.value as RequirementStatus)
                }
              >
                {REQUIREMENT_STATUSES.map((s) => (
                  <MenuItem key={s} value={s}>
                    {s}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              fullWidth
              multiline
              rows={2}
              label="Verification Remarks"
              value={reqRemarks}
              onChange={(e) => setReqRemarks(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReqTarget(null)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={handleRequirementUpdate}>
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Assign Personnel Dialog */}
      <Dialog
        open={assignDialog}
        onClose={() => setAssignDialog(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Assign Personnel</DialogTitle>
        <DialogContent dividers>
          <FormControl fullWidth sx={{ mt: 1 }}>
            <InputLabel>Staff Member</InputLabel>
            <Select
              label="Staff Member"
              value={assigneeUid}
              onChange={(e) => setAssigneeUid(e.target.value)}
            >
              <MenuItem value="">Unassigned</MenuItem>
              {users.map((u) => (
                <MenuItem key={u.uid} value={u.uid}>
                  {u.displayName} ({u.departmentName || u.role})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAssignDialog(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={handleAssignPersonnel}>
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reassign Facilitator Dialog */}
      <Dialog open={facilitatorDialog} onClose={() => setFacilitatorDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Assign / Reassign Facilitator</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <FormControl fullWidth required>
              <InputLabel>Registrar Facilitator</InputLabel>
              <Select
                label="Registrar Facilitator"
                value={nextFacilitatorUid}
                onChange={(e) => setNextFacilitatorUid(e.target.value)}
              >
                {users.map((u) => (
                  <MenuItem key={u.uid} value={u.uid}>
                    {u.displayName} ({u.primaryDepartmentName || u.departmentName || u.role})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              fullWidth
              multiline
              rows={2}
              label="Reason for Assignment / Reassignment"
              value={facilitatorReason}
              onChange={(e) => setFacilitatorReason(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFacilitatorDialog(false)} color="inherit">Cancel</Button>
          <Button
            variant="contained"
            disabled={!nextFacilitatorUid || savingFacilitator}
            onClick={async () => {
              if (!userProfile || !request) return;
              const targetUser = users.find((u) => u.uid === nextFacilitatorUid);
              if (!targetUser) return;
              setSavingFacilitator(true);
              try {
                await reassignFacilitator(request, targetUser, facilitatorReason, userProfile);
                enqueueSnackbar(`Facilitator assigned to ${targetUser.displayName}.`, { variant: 'success' });
                setFacilitatorDialog(false);
                await loadData();
              } catch (err) {
                enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
              } finally {
                setSavingFacilitator(false);
              }
            }}
          >
            {savingFacilitator ? 'Saving...' : 'Save Facilitator'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Task Dialog */}
      <Dialog open={taskDialog} onClose={() => setTaskDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Task for {request.requestReferenceNumber}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField
              required
              label="Task Title"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
            />
            <TextField
              multiline
              rows={2}
              label="Description"
              value={taskForm.description}
              onChange={(e) =>
                setTaskForm({ ...taskForm, description: e.target.value })
              }
            />
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel>Assign Personnel</InputLabel>
                  <Select
                    label="Assign Personnel"
                    value={taskForm.assignedPersonnelUid}
                    onChange={(e) =>
                      setTaskForm({
                        ...taskForm,
                        assignedPersonnelUid: e.target.value,
                      })
                    }
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {users.map((u) => (
                      <MenuItem key={u.uid} value={u.uid}>
                        {u.displayName}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel>Department</InputLabel>
                  <Select
                    label="Department"
                    value={taskForm.assignedDepartmentId}
                    onChange={(e) =>
                      setTaskForm({
                        ...taskForm,
                        assignedDepartmentId: e.target.value,
                      })
                    }
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {departments.map((d) => (
                      <MenuItem key={d.id} value={d.id}>
                        {d.departmentName}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel>Priority</InputLabel>
                  <Select
                    label="Priority"
                    value={taskForm.priority}
                    onChange={(e) =>
                      setTaskForm({
                        ...taskForm,
                        priority: e.target.value as TaskPriority,
                      })
                    }
                  >
                    {TASK_PRIORITIES.map((p) => (
                      <MenuItem key={p} value={p}>
                        {p}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  type="date"
                  label="Due Date"
                  InputLabelProps={{ shrink: true }}
                  value={taskForm.dueDate}
                  onChange={(e) =>
                    setTaskForm({ ...taskForm, dueDate: e.target.value })
                  }
                />
              </Grid>
            </Grid>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTaskDialog(false)} color="inherit">
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleCreateTask}
            disabled={!taskForm.title.trim()}
          >
            Create Task
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={revokeConfirm}
        title="Revoke Public QR Tracking Token"
        message="Students scanning the existing QR code will see an unavailable notice until a new token is generated. Continue?"
        confirmLabel="Revoke Token"
        onConfirm={handleRevokeToken}
        onCancel={() => setRevokeConfirm(false)}
      />
    </Box>
  );
};
