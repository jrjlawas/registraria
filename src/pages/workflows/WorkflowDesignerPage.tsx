import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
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
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Paper,
  Select,
  Stack,
  Switch,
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
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  addEdge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import BuildOutlinedIcon from '@mui/icons-material/BuildOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import GroupWorkOutlinedIcon from '@mui/icons-material/GroupWorkOutlined';
import CallSplitOutlinedIcon from '@mui/icons-material/CallSplitOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import FitScreenIcon from '@mui/icons-material/FitScreen';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import RocketLaunchOutlinedIcon from '@mui/icons-material/RocketLaunchOutlined';
import AddIcon from '@mui/icons-material/Add';
import { useSnackbar } from 'notistack';
import { doc, getDoc } from 'firebase/firestore';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import { fetchUsers } from '@/services/users/userService';
import { fetchRoles } from '@/services/roles/roleService';
import { fetchDepartments } from '@/services/settings/settingsService';
import {
  activateWorkflow,
  buildDefaultNodeData,
  buildStarterWorkflowGraph,
  deactivateWorkflow,
  DEFAULT_WORKFLOW_STATUSES,
  duplicateWorkflow,
  fetchWorkflowsForDocumentType,
  saveWorkflowDraft,
  validateWorkflow,
  type WorkflowValidationResult,
} from '@/services/workflows/workflowService';
import type {
  ApprovalRule,
  Department,
  DocumentType,
  RoleDefinition,
  UserProfile,
  WorkflowActionType,
  WorkflowConditionOperator,
  WorkflowConditionRule,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeData,
  WorkflowNodeType,
  WorkflowStatusConfig,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { getReadableErrorMessage } from '@/utils';

const NODE_STYLE_MAP: Record<
  WorkflowNodeType,
  { color: string; bg: string; title: string; icon: React.ReactNode }
> = {
  start: { color: '#4F46E5', bg: '#EEF2FF', title: 'Start', icon: <PlayCircleOutlineIcon fontSize="small" /> },
  verification: { color: '#D97706', bg: '#FFFBEB', title: 'Verification', icon: <VerifiedUserOutlinedIcon fontSize="small" /> },
  processing: { color: '#0284C7', bg: '#F0F9FF', title: 'Processing', icon: <BuildOutlinedIcon fontSize="small" /> },
  approval: { color: '#DB2777', bg: '#FDF2F8', title: 'Approval', icon: <HowToRegOutlinedIcon fontSize="small" /> },
  parallel_approval: { color: '#7C3AED', bg: '#F5F3FF', title: 'Parallel Approval', icon: <GroupWorkOutlinedIcon fontSize="small" /> },
  condition: { color: '#EA580C', bg: '#FFF7ED', title: 'Condition', icon: <CallSplitOutlinedIcon fontSize="small" /> },
  notification: { color: '#0D9488', bg: '#F0FDFA', title: 'Notification', icon: <NotificationsActiveOutlinedIcon fontSize="small" /> },
  end: { color: '#059669', bg: '#ECFDF5', title: 'End', icon: <FlagOutlinedIcon fontSize="small" /> },
};

const ALL_WORKFLOW_ACTIONS: WorkflowActionType[] = [
  'Approve',
  'Reject',
  'Return for Correction',
  'Request Additional Information',
  'Verify',
  'Complete Processing',
  'Skip',
];

const WorkflowCustomNode: React.FC<NodeProps<Node<WorkflowNodeData>>> = ({ data, type, selected }) => {
  const nodeType = (type as WorkflowNodeType) || 'processing';
  const meta = NODE_STYLE_MAP[nodeType] || NODE_STYLE_MAP.processing;
  const assigneeCount =
    (data.assignedUserIds?.length || 0) +
    (data.assignedRoleIds?.length || 0) +
    (data.assignedDepartmentIds?.length || 0);

  return (
    <Box
      sx={{
        minWidth: 210,
        maxWidth: 250,
        borderRadius: 2,
        border: '2px solid',
        borderColor: selected ? meta.color : `${meta.color}66`,
        bgcolor: '#fff',
        boxShadow: selected ? `0 0 0 3px ${meta.color}33` : 2,
        overflow: 'hidden',
      }}
    >
      {nodeType !== 'start' && (
        <Handle type="target" position={Position.Left} style={{ background: meta.color, width: 10, height: 10 }} />
      )}
      <Stack
        direction="row"
        spacing={1}
        alignItems="center"
        sx={{ px: 1.25, py: 0.75, bgcolor: meta.bg, color: meta.color, borderBottom: '1px solid', borderColor: `${meta.color}22` }}
      >
        {meta.icon}
        <Typography variant="caption" fontWeight={700} sx={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>
          {meta.title}
        </Typography>
        {!data.isRequired && nodeType !== 'start' && nodeType !== 'end' && (
          <Chip size="small" label="Optional" sx={{ height: 16, fontSize: 10, ml: 'auto' }} />
        )}
      </Stack>
      <Box sx={{ p: 1.25 }}>
        <Typography variant="body2" fontWeight={600} noWrap>
          {data.label || meta.title}
        </Typography>
        {data.description && (
          <Typography variant="caption" color="text.secondary" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {data.description}
          </Typography>
        )}
        <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mt: 0.75 }}>
          {assigneeCount > 0 && (
            <Chip size="small" label={`${assigneeCount} assignee${assigneeCount > 1 ? 's' : ''}`} variant="outlined" sx={{ height: 18, fontSize: 10 }} />
          )}
          {data.statusOnEntry && (
            <Chip size="small" label={data.statusOnEntry} sx={{ height: 18, fontSize: 10, bgcolor: 'grey.100' }} />
          )}
        </Stack>
      </Box>
      {nodeType === 'condition' ? (
        <>
          <Handle
            id="true"
            type="source"
            position={Position.Right}
            style={{ top: '35%', background: '#10B981', width: 10, height: 10 }}
          />
          <Handle
            id="false"
            type="source"
            position={Position.Right}
            style={{ top: '72%', background: '#EF4444', width: 10, height: 10 }}
          />
        </>
      ) : nodeType !== 'end' ? (
        <Handle type="source" position={Position.Right} style={{ background: meta.color, width: 10, height: 10 }} />
      ) : null}
    </Box>
  );
};

const nodeTypes = {
  start: WorkflowCustomNode,
  verification: WorkflowCustomNode,
  processing: WorkflowCustomNode,
  approval: WorkflowCustomNode,
  parallel_approval: WorkflowCustomNode,
  condition: WorkflowCustomNode,
  notification: WorkflowCustomNode,
  end: WorkflowCustomNode,
};

const WorkflowDesignerInner: React.FC = () => {
  const { documentTypeId } = useParams<{ documentTypeId: string }>();
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();
  const reactFlow = useReactFlow();

  const canConfigure = can('workflows', 'configure') || can('documentTypes', 'configure');

  const [docType, setDocType] = useState<DocumentType | null>(null);
  const [versions, setVersions] = useState<WorkflowDefinition[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null);
  const [workflowName, setWorkflowName] = useState('');
  const [workflowDescription, setWorkflowDescription] = useState('');
  const [documentStatuses, setDocumentStatuses] = useState<WorkflowStatusConfig[]>(DEFAULT_WORKFLOW_STATUSES);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<WorkflowNodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState(0);
  const [validationResult, setValidationResult] = useState<WorkflowValidationResult | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Undo/Redo history
  const historyRef = useRef<{ past: Array<{ nodes: Node<WorkflowNodeData>[]; edges: Edge[] }>; future: Array<{ nodes: Node<WorkflowNodeData>[]; edges: Edge[] }> }>({
    past: [],
    future: [],
  });

  const pushHistory = useCallback(() => {
    historyRef.current.past.push({
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    });
    if (historyRef.current.past.length > 30) historyRef.current.past.shift();
    historyRef.current.future = [];
  }, [nodes, edges]);

  const handleUndo = () => {
    const prev = historyRef.current.past.pop();
    if (!prev) return;
    historyRef.current.future.push({
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    });
    setNodes(prev.nodes);
    setEdges(prev.edges);
  };

  const handleRedo = () => {
    const next = historyRef.current.future.pop();
    if (!next) return;
    historyRef.current.past.push({
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    });
    setNodes(next.nodes);
    setEdges(next.edges);
  };

  const applyWorkflowToCanvas = useCallback(
    (wf: WorkflowDefinition) => {
      setSelectedWorkflowId(wf.id);
      setWorkflowName(wf.workflowName);
      setWorkflowDescription(wf.description || '');
      setDocumentStatuses(
        wf.documentStatuses?.length ? wf.documentStatuses : DEFAULT_WORKFLOW_STATUSES
      );
      setNodes(
        wf.nodes.map((n) => ({
          id: n.id,
          type: n.type,
          position: n.position,
          data: n.data,
        }))
      );
      setEdges(
        wf.edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle ?? undefined,
          targetHandle: e.targetHandle ?? undefined,
          label: e.label || (e.conditionBranch && e.conditionBranch !== 'default' ? e.conditionBranch.toUpperCase() : undefined),
          markerEnd: { type: MarkerType.ArrowClosed },
          data: { conditionBranch: e.conditionBranch || 'default' },
        }))
      );
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      historyRef.current = { past: [], future: [] };
    },
    [setNodes, setEdges]
  );

  const loadAll = useCallback(async () => {
    if (!documentTypeId) return;
    setLoading(true);
    try {
      const [dtSnap, wfList, uList, rList, dList] = await Promise.all([
        getDoc(doc(requireDb(), COLLECTIONS.documentTypes, documentTypeId)),
        fetchWorkflowsForDocumentType(documentTypeId),
        fetchUsers(),
        fetchRoles(true),
        fetchDepartments(true),
      ]);
      if (!dtSnap.exists()) {
        enqueueSnackbar('Document Type not found.', { variant: 'error' });
        navigate('/config/document-types');
        return;
      }
      const dt = { id: dtSnap.id, ...(dtSnap.data() as Omit<DocumentType, 'id'>) };
      setDocType(dt);
      setVersions(wfList);
      setUsers(uList.filter((u) => u.status === 'Active'));
      setRoles(rList);
      setDepartments(dList);

      if (wfList.length > 0) {
        const preferred = wfList.find((w) => w.status === 'Active') || wfList[0];
        applyWorkflowToCanvas(preferred);
      } else {
        const starter = buildStarterWorkflowGraph();
        setSelectedWorkflowId(null);
        setWorkflowName(`${dt.documentTypeName} Workflow`);
        setWorkflowDescription(`Configurable processing and approval workflow for ${dt.documentTypeName}.`);
        setDocumentStatuses(DEFAULT_WORKFLOW_STATUSES);
        setNodes(starter.nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })));
        setEdges(
          starter.edges.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            markerEnd: { type: MarkerType.ArrowClosed },
            data: { conditionBranch: 'default' },
          }))
        );
      }
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [documentTypeId, enqueueSnackbar, navigate, applyWorkflowToCanvas, setNodes, setEdges]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const currentVersionObj = useMemo(
    () => versions.find((v) => v.id === selectedWorkflowId) || null,
    [versions, selectedWorkflowId]
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      pushHistory();
      const branch =
        connection.sourceHandle === 'true'
          ? 'true'
          : connection.sourceHandle === 'false'
            ? 'false'
            : 'default';
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: `e-${connection.source}-${connection.target}-${Date.now()}`,
            label: branch !== 'default' ? branch.toUpperCase() : undefined,
            markerEnd: { type: MarkerType.ArrowClosed },
            data: { conditionBranch: branch },
          },
          eds
        )
      );
    },
    [pushHistory, setEdges]
  );

  const addNode = (type: WorkflowNodeType) => {
    pushHistory();
    const id = `node-${type}-${Date.now()}`;
    const offset = (nodes.length % 5) * 40;
    const newNode: Node<WorkflowNodeData> = {
      id,
      type,
      position: { x: 240 + offset, y: 120 + offset },
      data: buildDefaultNodeData(type, undefined, nodes.length + 1),
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
  };

  const duplicateSelectedNode = () => {
    if (!selectedNode) return;
    pushHistory();
    const id = `node-${selectedNode.type}-${Date.now()}`;
    const copy: Node<WorkflowNodeData> = {
      ...selectedNode,
      id,
      position: { x: selectedNode.position.x + 40, y: selectedNode.position.y + 40 },
      data: { ...JSON.parse(JSON.stringify(selectedNode.data)), label: `${selectedNode.data.label} (Copy)` },
    };
    setNodes((nds) => [...nds, copy]);
    setSelectedNodeId(id);
  };

  const deleteSelected = () => {
    if (!selectedNodeId && !selectedEdgeId) return;
    pushHistory();
    if (selectedNodeId) {
      setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId));
      setEdges((eds) => eds.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
      setSelectedNodeId(null);
    } else if (selectedEdgeId) {
      setEdges((eds) => eds.filter((e) => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
    }
  };

  const updateSelectedNodeData = (patch: Partial<WorkflowNodeData>) => {
    if (!selectedNodeId) return;
    setNodes((nds) =>
      nds.map((n) => (n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n))
    );
  };

  const toSerializableGraph = (): { wfNodes: WorkflowNode[]; wfEdges: WorkflowEdge[] } => ({
    wfNodes: nodes.map((n) => ({
      id: n.id,
      type: (n.type as WorkflowNodeType) || 'processing',
      position: n.position,
      data: n.data,
    })),
    wfEdges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
      label: typeof e.label === 'string' ? e.label : undefined,
      conditionBranch: (e.data?.conditionBranch as 'true' | 'false' | 'default') || 'default',
    })),
  });

  const handleValidate = () => {
    const { wfNodes, wfEdges } = toSerializableGraph();
    const res = validateWorkflow(wfNodes, wfEdges, documentStatuses);
    setValidationResult(res);
    if (res.valid) {
      enqueueSnackbar('Workflow validation passed!', { variant: 'success' });
    } else {
      enqueueSnackbar(`Validation found ${res.errors.length} error(s).`, { variant: 'warning' });
    }
    return res;
  };

  const handleSaveDraft = async (): Promise<WorkflowDefinition | null> => {
    if (!userProfile || !docType) return null;
    setSaving(true);
    try {
      const { wfNodes, wfEdges } = toSerializableGraph();
      const saved = await saveWorkflowDraft(
        currentVersionObj?.status === 'Draft' ? currentVersionObj.id : null,
        {
          documentTypeId: docType.id,
          documentTypeName: docType.documentTypeName,
          workflowName,
          description: workflowDescription,
          nodes: wfNodes,
          edges: wfEdges,
          documentStatuses,
        },
        userProfile
      );
      enqueueSnackbar(
        currentVersionObj?.status === 'Draft'
          ? `Draft v${saved.version} saved.`
          : `Saved as new Draft v${saved.version}.`,
        { variant: 'success' }
      );
      const updatedList = await fetchWorkflowsForDocumentType(docType.id);
      setVersions(updatedList);
      applyWorkflowToCanvas(saved);
      return saved;
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async () => {
    if (!userProfile || !docType) return;
    const val = handleValidate();
    if (!val.valid) return;
    setSaving(true);
    try {
      const saved = await handleSaveDraft();
      const targetId = saved?.id || selectedWorkflowId;
      if (!targetId) return;
      const active = await activateWorkflow(targetId, userProfile);
      enqueueSnackbar(`Workflow v${active.version} is now ACTIVE for ${docType.documentTypeName}!`, {
        variant: 'success',
      });
      await loadAll();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateVersion = async () => {
    if (!userProfile || !selectedWorkflowId) return;
    setSaving(true);
    try {
      const copy = await duplicateWorkflow(selectedWorkflowId, userProfile);
      enqueueSnackbar(`Duplicated as Draft v${copy.version}.`, { variant: 'success' });
      await loadAll();
      applyWorkflowToCanvas(copy);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivateVersion = async () => {
    if (!userProfile || !selectedWorkflowId) return;
    setSaving(true);
    try {
      await deactivateWorkflow(selectedWorkflowId, userProfile);
      enqueueSnackbar('Workflow deactivated & archived.', { variant: 'info' });
      await loadAll();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <SkeletonLoader variant="form" />;

  return (
    <Box>
      <PageHeader
        title={`Workflow Designer: ${docType?.documentTypeName || ''}`}
        subtitle="Design approval steps, parallel branches, conditions, personnel assignments, and document-specific statuses."
        actions={
          <Stack direction="row" spacing={1} alignItems="center">
            <Button
              size="small"
              startIcon={<ArrowBackIcon />}
              onClick={() => navigate('/config/document-types')}
              color="inherit"
            >
              Back to Document Types
            </Button>
            {versions.length > 0 && (
              <FormControl size="small" sx={{ minWidth: 210 }}>
                <InputLabel>Workflow Version</InputLabel>
                <Select
                  label="Workflow Version"
                  value={selectedWorkflowId || ''}
                  onChange={(e) => {
                    const found = versions.find((v) => v.id === e.target.value);
                    if (found) applyWorkflowToCanvas(found);
                  }}
                >
                  {versions.map((v) => (
                    <MenuItem key={v.id} value={v.id}>
                      v{v.version} — {v.status} ({v.workflowName})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
            {currentVersionObj && (
              <StatusChip
                label={`v${currentVersionObj.version} • ${currentVersionObj.status}`}
                hexColor={
                  currentVersionObj.status === 'Active'
                    ? '#10B981'
                    : currentVersionObj.status === 'Draft'
                      ? '#F59E0B'
                      : '#64748B'
                }
              />
            )}
          </Stack>
        }
      />

      {currentVersionObj?.status === 'Active' && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You are viewing an <strong>Active</strong> workflow (v{currentVersionObj.version}). Saving changes will automatically create a new <strong>Draft</strong> version so in-flight requests are never disrupted.
        </Alert>
      )}

      {validationResult && (
        <Alert
          severity={validationResult.valid ? 'success' : 'error'}
          onClose={() => setValidationResult(null)}
          sx={{ mb: 2 }}
        >
          {validationResult.valid ? (
            'Workflow structure and status transitions are valid and ready for activation.'
          ) : (
            <Box>
              <Typography variant="subtitle2" fontWeight={700}>Validation Errors:</Typography>
              {validationResult.errors.map((e, idx) => (
                <Typography key={idx} variant="body2">• {e}</Typography>
              ))}
            </Box>
          )}
          {validationResult.warnings.length > 0 && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="caption" fontWeight={700}>Warnings:</Typography>
              {validationResult.warnings.map((w, idx) => (
                <Typography key={idx} variant="caption" display="block">• {w}</Typography>
              ))}
            </Box>
          )}
        </Alert>
      )}

      <Card sx={{ mb: 2, p: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              size="small"
              label="Workflow Name"
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              disabled={!canConfigure}
            />
          </Grid>
          <Grid item xs={12} md={5}>
            <TextField
              fullWidth
              size="small"
              label="Description"
              value={workflowDescription}
              onChange={(e) => setWorkflowDescription(e.target.value)}
              disabled={!canConfigure}
            />
          </Grid>
          <Grid item xs={12} md={3}>
            <Stack direction="row" spacing={1} justifyContent="flex-end">
              {selectedWorkflowId && canConfigure && (
                <Button size="small" variant="outlined" onClick={handleDuplicateVersion} disabled={saving}>
                  Duplicate
                </Button>
              )}
              {currentVersionObj?.status === 'Active' && canConfigure && (
                <Button size="small" color="warning" variant="outlined" onClick={handleDeactivateVersion} disabled={saving}>
                  Deactivate
                </Button>
              )}
            </Stack>
          </Grid>
        </Grid>
      </Card>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label="Visual Workflow Designer" />
        <Tab label={`Document Statuses & Transitions (${documentStatuses.length})`} />
      </Tabs>

      {tab === 0 ? (
        <Grid container spacing={2}>
          <Grid item xs={12} lg={8}>
            <Card sx={{ overflow: 'hidden' }}>
              {/* Toolbar */}
              <Stack
                direction="row"
                spacing={0.75}
                flexWrap="wrap"
                alignItems="center"
                sx={{ p: 1.25, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'grey.50', gap: 0.5 }}
              >
                {canConfigure && (
                  <>
                    <Button size="small" variant="outlined" startIcon={<VerifiedUserOutlinedIcon />} onClick={() => addNode('verification')}>Verify</Button>
                    <Button size="small" variant="outlined" startIcon={<BuildOutlinedIcon />} onClick={() => addNode('processing')}>Process</Button>
                    <Button size="small" variant="outlined" startIcon={<HowToRegOutlinedIcon />} onClick={() => addNode('approval')}>Approval</Button>
                    <Button size="small" variant="outlined" startIcon={<GroupWorkOutlinedIcon />} onClick={() => addNode('parallel_approval')}>Parallel</Button>
                    <Button size="small" variant="outlined" startIcon={<CallSplitOutlinedIcon />} onClick={() => addNode('condition')}>Condition</Button>
                    <Button size="small" variant="outlined" startIcon={<NotificationsActiveOutlinedIcon />} onClick={() => addNode('notification')}>Notify</Button>
                    <Button size="small" variant="outlined" startIcon={<FlagOutlinedIcon />} onClick={() => addNode('end')}>End</Button>
                    <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                    <Tooltip title="Duplicate selected node">
                      <span><IconButton size="small" disabled={!selectedNode} onClick={duplicateSelectedNode}><ContentCopyIcon fontSize="small" /></IconButton></span>
                    </Tooltip>
                    <Tooltip title="Delete selected node or edge">
                      <span><IconButton size="small" color="error" disabled={!selectedNodeId && !selectedEdgeId} onClick={deleteSelected}><DeleteOutlineIcon fontSize="small" /></IconButton></span>
                    </Tooltip>
                    <Tooltip title="Undo">
                      <span><IconButton size="small" disabled={historyRef.current.past.length === 0} onClick={handleUndo}><UndoIcon fontSize="small" /></IconButton></span>
                    </Tooltip>
                    <Tooltip title="Redo">
                      <span><IconButton size="small" disabled={historyRef.current.future.length === 0} onClick={handleRedo}><RedoIcon fontSize="small" /></IconButton></span>
                    </Tooltip>
                  </>
                )}
                <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                <Tooltip title="Zoom In"><IconButton size="small" onClick={() => reactFlow.zoomIn()}><ZoomInIcon fontSize="small" /></IconButton></Tooltip>
                <Tooltip title="Zoom Out"><IconButton size="small" onClick={() => reactFlow.zoomOut()}><ZoomOutIcon fontSize="small" /></IconButton></Tooltip>
                <Tooltip title="Fit to Screen"><IconButton size="small" onClick={() => reactFlow.fitView({ padding: 0.2 })}><FitScreenIcon fontSize="small" /></IconButton></Tooltip>
                <Box sx={{ flex: 1 }} />
                <Button size="small" startIcon={<FactCheckOutlinedIcon />} onClick={handleValidate}>Validate</Button>
                <Button size="small" startIcon={<VisibilityOutlinedIcon />} onClick={() => setPreviewOpen(true)}>Preview</Button>
                {canConfigure && (
                  <>
                    <Button size="small" variant="outlined" startIcon={<SaveOutlinedIcon />} onClick={handleSaveDraft} disabled={saving}>
                      Save Draft
                    </Button>
                    <Button size="small" variant="contained" startIcon={<RocketLaunchOutlinedIcon />} onClick={handleActivate} disabled={saving}>
                      Activate
                    </Button>
                  </>
                )}
              </Stack>

              {/* Canvas */}
              <Box sx={{ height: 560, width: '100%' }}>
                <ReactFlow
                  nodes={nodes}
                  edges={edges}
                  nodeTypes={nodeTypes}
                  onNodesChange={canConfigure ? onNodesChange : undefined}
                  onEdgesChange={canConfigure ? onEdgesChange : undefined}
                  onConnect={canConfigure ? onConnect : undefined}
                  onNodeClick={(_, node) => {
                    setSelectedNodeId(node.id);
                    setSelectedEdgeId(null);
                  }}
                  onEdgeClick={(_, edge) => {
                    setSelectedEdgeId(edge.id);
                    setSelectedNodeId(null);
                  }}
                  onPaneClick={() => {
                    setSelectedNodeId(null);
                    setSelectedEdgeId(null);
                  }}
                  fitView
                >
                  <Background gap={16} size={1} />
                  <Controls />
                  <MiniMap zoomable pannable />
                </ReactFlow>
              </Box>
            </Card>
          </Grid>

          {/* Right Configuration Panel */}
          <Grid item xs={12} lg={4}>
            <Card sx={{ p: 2.5, maxHeight: 625, overflowY: 'auto' }}>
              {selectedNode ? (
                <Stack spacing={2}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="subtitle1" fontWeight={700}>Step Configuration</Typography>
                    <Chip size="small" label={NODE_STYLE_MAP[selectedNode.type as WorkflowNodeType]?.title || selectedNode.type} />
                  </Stack>
                  <TextField
                    fullWidth
                    size="small"
                    label="Step Name"
                    value={selectedNode.data.label}
                    onChange={(e) => updateSelectedNodeData({ label: e.target.value })}
                    disabled={!canConfigure}
                  />
                  <TextField
                    fullWidth
                    size="small"
                    multiline
                    rows={2}
                    label="Description / Instructions"
                    value={selectedNode.data.description}
                    onChange={(e) => updateSelectedNodeData({ description: e.target.value })}
                    disabled={!canConfigure}
                  />

                  {selectedNode.type !== 'start' && selectedNode.type !== 'end' && selectedNode.type !== 'condition' && (
                    <>
                      <Divider />
                      <Typography variant="caption" fontWeight={700} color="text.secondary">ASSIGNMENTS</Typography>
                      <FormControl fullWidth size="small" disabled={!canConfigure}>
                        <InputLabel>Assigned Users</InputLabel>
                        <Select
                          multiple
                          value={selectedNode.data.assignedUserIds || []}
                          onChange={(e) => updateSelectedNodeData({ assignedUserIds: e.target.value as string[] })}
                          input={<OutlinedInput label="Assigned Users" />}
                          renderValue={(sel) => sel.map((id) => users.find((u) => u.uid === id)?.displayName || id).join(', ')}
                        >
                          {users.map((u) => (
                            <MenuItem key={u.uid} value={u.uid}>
                              <Checkbox size="small" checked={(selectedNode.data.assignedUserIds || []).includes(u.uid)} />
                              <ListItemText primary={u.displayName} secondary={u.primaryDepartmentName || u.departmentName} />
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>

                      <FormControl fullWidth size="small" disabled={!canConfigure}>
                        <InputLabel>Assigned Roles</InputLabel>
                        <Select
                          multiple
                          value={selectedNode.data.assignedRoleIds || []}
                          onChange={(e) => updateSelectedNodeData({ assignedRoleIds: e.target.value as string[] })}
                          input={<OutlinedInput label="Assigned Roles" />}
                          renderValue={(sel) => sel.map((id) => roles.find((r) => r.id === id)?.roleName || id).join(', ')}
                        >
                          {roles.map((r) => (
                            <MenuItem key={r.id} value={r.id}>
                              <Checkbox size="small" checked={(selectedNode.data.assignedRoleIds || []).includes(r.id)} />
                              <ListItemText primary={r.roleName} />
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>

                      <FormControl fullWidth size="small" disabled={!canConfigure}>
                        <InputLabel>Assigned Departments</InputLabel>
                        <Select
                          multiple
                          value={selectedNode.data.assignedDepartmentIds || []}
                          onChange={(e) => updateSelectedNodeData({ assignedDepartmentIds: e.target.value as string[] })}
                          input={<OutlinedInput label="Assigned Departments" />}
                          renderValue={(sel) => sel.map((id) => departments.find((d) => d.id === id)?.departmentName || id).join(', ')}
                        >
                          {departments.map((d) => (
                            <MenuItem key={d.id} value={d.id}>
                              <Checkbox size="small" checked={(selectedNode.data.assignedDepartmentIds || []).includes(d.id)} />
                              <ListItemText primary={d.departmentName} />
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </>
                  )}

                  {(selectedNode.type === 'approval' || selectedNode.type === 'parallel_approval') && (
                    <>
                      <Divider />
                      <Typography variant="caption" fontWeight={700} color="text.secondary">APPROVAL RULES</Typography>
                      <FormControl fullWidth size="small" disabled={!canConfigure}>
                        <InputLabel>Approval Rule</InputLabel>
                        <Select
                          label="Approval Rule"
                          value={selectedNode.data.approvalRule || 'any_one'}
                          onChange={(e) => updateSelectedNodeData({ approvalRule: e.target.value as ApprovalRule })}
                        >
                          <MenuItem value="any_one">Any One Approver</MenuItem>
                          <MenuItem value="all">All Assigned Approvers</MenuItem>
                          <MenuItem value="minimum">Minimum Number of Approvals</MenuItem>
                        </Select>
                      </FormControl>
                      {selectedNode.data.approvalRule === 'minimum' && (
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="Minimum Approvals Required"
                          value={selectedNode.data.minimumApprovals || 1}
                          onChange={(e) => updateSelectedNodeData({ minimumApprovals: Math.max(1, Number(e.target.value)) })}
                          disabled={!canConfigure}
                        />
                      )}
                    </>
                  )}

                  {selectedNode.type === 'condition' && (
                    <>
                      <Divider />
                      <Typography variant="caption" fontWeight={700} color="text.secondary">CONDITIONAL BRANCH BUILDER</Typography>
                      <FormControl fullWidth size="small" disabled={!canConfigure}>
                        <InputLabel>Match Logic</InputLabel>
                        <Select
                          label="Match Logic"
                          value={selectedNode.data.conditionLogic || 'AND'}
                          onChange={(e) => updateSelectedNodeData({ conditionLogic: e.target.value as 'AND' | 'OR' })}
                        >
                          <MenuItem value="AND">ALL conditions match (AND)</MenuItem>
                          <MenuItem value="OR">ANY condition matches (OR)</MenuItem>
                        </Select>
                      </FormControl>
                      {(selectedNode.data.conditions || []).map((cond, idx) => (
                        <Paper key={idx} variant="outlined" sx={{ p: 1.25 }}>
                          <Stack spacing={1}>
                            <FormControl fullWidth size="small">
                              <InputLabel>Field</InputLabel>
                              <Select
                                label="Field"
                                value={cond.field}
                                onChange={(e) => {
                                  const next = [...(selectedNode.data.conditions || [])];
                                  next[idx] = { ...cond, field: e.target.value as WorkflowConditionRule['field'] };
                                  updateSelectedNodeData({ conditions: next });
                                }}
                              >
                                <MenuItem value="hasPendingRequirements">Has Pending Requirements (true/false)</MenuItem>
                                <MenuItem value="copies">Number of Copies</MenuItem>
                                <MenuItem value="studentStatusName">Student Status</MenuItem>
                                <MenuItem value="academicYear">Academic Year</MenuItem>
                                <MenuItem value="purpose">Request Purpose</MenuItem>
                              </Select>
                            </FormControl>
                            <Stack direction="row" spacing={1}>
                              <FormControl size="small" sx={{ minWidth: 110 }}>
                                <InputLabel>Operator</InputLabel>
                                <Select
                                  label="Operator"
                                  value={cond.operator}
                                  onChange={(e) => {
                                    const next = [...(selectedNode.data.conditions || [])];
                                    next[idx] = { ...cond, operator: e.target.value as WorkflowConditionOperator };
                                    updateSelectedNodeData({ conditions: next });
                                  }}
                                >
                                  <MenuItem value="equals">Equals</MenuItem>
                                  <MenuItem value="not_equals">Not Equals</MenuItem>
                                  <MenuItem value="greater_than">Greater Than</MenuItem>
                                  <MenuItem value="less_than">Less Than</MenuItem>
                                  <MenuItem value="contains">Contains</MenuItem>
                                  <MenuItem value="in">In (comma list)</MenuItem>
                                </Select>
                              </FormControl>
                              <TextField
                                fullWidth
                                size="small"
                                label="Value"
                                value={cond.value}
                                onChange={(e) => {
                                  const next = [...(selectedNode.data.conditions || [])];
                                  next[idx] = { ...cond, value: e.target.value };
                                  updateSelectedNodeData({ conditions: next });
                                }}
                              />
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => {
                                  const next = (selectedNode.data.conditions || []).filter((_, i) => i !== idx);
                                  updateSelectedNodeData({ conditions: next });
                                }}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Stack>
                          </Stack>
                        </Paper>
                      ))}
                      {canConfigure && (
                        <Button
                          size="small"
                          startIcon={<AddIcon />}
                          onClick={() =>
                            updateSelectedNodeData({
                              conditions: [
                                ...(selectedNode.data.conditions || []),
                                { field: 'hasPendingRequirements', operator: 'equals', value: 'true' },
                              ],
                            })
                          }
                        >
                          Add Condition Rule
                        </Button>
                      )}
                    </>
                  )}

                  {selectedNode.type !== 'start' && selectedNode.type !== 'condition' && selectedNode.type !== 'end' && (
                    <>
                      <Divider />
                      <FormControl fullWidth size="small" disabled={!canConfigure}>
                        <InputLabel>Allowed Actions</InputLabel>
                        <Select
                          multiple
                          value={selectedNode.data.allowedActions || []}
                          onChange={(e) => updateSelectedNodeData({ allowedActions: e.target.value as WorkflowActionType[] })}
                          input={<OutlinedInput label="Allowed Actions" />}
                          renderValue={(sel) => sel.join(', ')}
                        >
                          {ALL_WORKFLOW_ACTIONS.map((act) => (
                            <MenuItem key={act} value={act}>
                              <Checkbox size="small" checked={(selectedNode.data.allowedActions || []).includes(act)} />
                              <ListItemText primary={act} />
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                      <Stack direction="row" spacing={1}>
                        <FormControlLabel
                          control={<Switch size="small" checked={selectedNode.data.isRequired} onChange={(e) => updateSelectedNodeData({ isRequired: e.target.checked })} disabled={!canConfigure} />}
                          label={<Typography variant="caption">Required</Typography>}
                        />
                        <FormControlLabel
                          control={<Switch size="small" checked={selectedNode.data.remarksRequired} onChange={(e) => updateSelectedNodeData({ remarksRequired: e.target.checked })} disabled={!canConfigure} />}
                          label={<Typography variant="caption">Remarks Required</Typography>}
                        />
                      </Stack>
                    </>
                  )}

                  <Divider />
                  <Typography variant="caption" fontWeight={700} color="text.secondary">STATUS MAPPING</Typography>
                  <FormControl fullWidth size="small" disabled={!canConfigure}>
                    <InputLabel>Status on Entry</InputLabel>
                    <Select
                      label="Status on Entry"
                      value={selectedNode.data.statusOnEntry || ''}
                      onChange={(e) => updateSelectedNodeData({ statusOnEntry: e.target.value })}
                    >
                      <MenuItem value="">Keep Current Status</MenuItem>
                      {documentStatuses.map((s) => (
                        <MenuItem key={s.statusCode} value={s.statusCode}>{s.statusName} ({s.statusCode})</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl fullWidth size="small" disabled={!canConfigure}>
                    <InputLabel>Status on Completion</InputLabel>
                    <Select
                      label="Status on Completion"
                      value={selectedNode.data.statusOnCompletion || ''}
                      onChange={(e) => updateSelectedNodeData({ statusOnCompletion: e.target.value })}
                    >
                      <MenuItem value="">Keep / Next Step Decides</MenuItem>
                      {documentStatuses.map((s) => (
                        <MenuItem key={s.statusCode} value={s.statusCode}>{s.statusName} ({s.statusCode})</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControlLabel
                    control={<Switch size="small" checked={selectedNode.data.notifyOnEntry} onChange={(e) => updateSelectedNodeData({ notifyOnEntry: e.target.checked })} disabled={!canConfigure} />}
                    label={<Typography variant="caption">Notify assigned personnel on entry</Typography>}
                  />
                </Stack>
              ) : selectedEdge ? (
                <Stack spacing={2}>
                  <Typography variant="subtitle1" fontWeight={700}>Connection Configuration</Typography>
                  <FormControl fullWidth size="small" disabled={!canConfigure}>
                    <InputLabel>Condition Branch</InputLabel>
                    <Select
                      label="Condition Branch"
                      value={(selectedEdge.data?.conditionBranch as string) || 'default'}
                      onChange={(e) => {
                        const branch = e.target.value as 'true' | 'false' | 'default';
                        setEdges((eds) =>
                          eds.map((ed) =>
                            ed.id === selectedEdge.id
                              ? {
                                  ...ed,
                                  label: branch !== 'default' ? branch.toUpperCase() : undefined,
                                  data: { ...ed.data, conditionBranch: branch },
                                }
                              : ed
                          )
                        );
                      }}
                    >
                      <MenuItem value="default">Default Path</MenuItem>
                      <MenuItem value="true">True Branch (Condition Met)</MenuItem>
                      <MenuItem value="false">False Branch (Condition Not Met)</MenuItem>
                    </Select>
                  </FormControl>
                  {canConfigure && (
                    <Button color="error" variant="outlined" startIcon={<DeleteOutlineIcon />} onClick={deleteSelected}>
                      Remove Connection
                    </Button>
                  )}
                </Stack>
              ) : (
                <Box sx={{ py: 6, textAlign: 'center' }}>
                  <Typography variant="subtitle2" gutterBottom>Select a Step or Connection</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Click any node on the canvas to configure assignees, approval rules, conditions, and status mappings. Drag from a handle to connect steps.
                  </Typography>
                </Box>
              )}
            </Card>
          </Grid>
        </Grid>
      ) : (
        <Card sx={{ p: 2.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Box>
              <Typography variant="subtitle1" fontWeight={700}>Document-Type Workflow Statuses</Typography>
              <Typography variant="caption" color="text.secondary">
                Configure independent statuses and allowed transitions for {docType?.documentTypeName}.
              </Typography>
            </Box>
            {canConfigure && (
              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() =>
                  setDocumentStatuses((prev) => [
                    ...prev,
                    {
                      id: `st-${Date.now()}`,
                      statusName: 'New Status',
                      statusCode: `CUSTOM_${prev.length + 1}`,
                      description: '',
                      displayOrder: prev.length + 1,
                      color: '#6366F1',
                      stage: 'intermediate',
                      isActive: true,
                      publicTrackingVisible: true,
                      allowedNextStatusCodes: [],
                    },
                  ])
                }
              >
                Add Status
              </Button>
            )}
          </Stack>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Status Name</TableCell>
                  <TableCell>Code</TableCell>
                  <TableCell>Stage</TableCell>
                  <TableCell>Color</TableCell>
                  <TableCell>Allowed Next Statuses</TableCell>
                  <TableCell align="center">Public</TableCell>
                  <TableCell align="center">Active</TableCell>
                  <TableCell align="right">Delete</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {documentStatuses.map((st, idx) => (
                  <TableRow key={st.id}>
                    <TableCell>
                      <TextField
                        size="small"
                        value={st.statusName}
                        disabled={!canConfigure}
                        onChange={(e) => {
                          const next = [...documentStatuses];
                          next[idx] = { ...st, statusName: e.target.value };
                          setDocumentStatuses(next);
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        value={st.statusCode}
                        disabled={!canConfigure}
                        onChange={(e) => {
                          const next = [...documentStatuses];
                          next[idx] = { ...st, statusCode: e.target.value.toUpperCase().replace(/\s+/g, '_') };
                          setDocumentStatuses(next);
                        }}
                        sx={{ width: 150 }}
                      />
                    </TableCell>
                    <TableCell>
                      <Select
                        size="small"
                        value={st.stage}
                        disabled={!canConfigure}
                        onChange={(e) => {
                          const next = [...documentStatuses];
                          next[idx] = { ...st, stage: e.target.value as WorkflowStatusConfig['stage'] };
                          setDocumentStatuses(next);
                        }}
                      >
                        <MenuItem value="initial">Initial</MenuItem>
                        <MenuItem value="intermediate">Intermediate</MenuItem>
                        <MenuItem value="final">Final</MenuItem>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <input
                        type="color"
                        value={st.color}
                        disabled={!canConfigure}
                        onChange={(e) => {
                          const next = [...documentStatuses];
                          next[idx] = { ...st, color: e.target.value };
                          setDocumentStatuses(next);
                        }}
                        style={{ width: 34, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      />
                    </TableCell>
                    <TableCell sx={{ minWidth: 220 }}>
                      <Select
                        multiple
                        size="small"
                        fullWidth
                        disabled={!canConfigure}
                        value={st.allowedNextStatusCodes || []}
                        onChange={(e) => {
                          const next = [...documentStatuses];
                          next[idx] = { ...st, allowedNextStatusCodes: e.target.value as string[] };
                          setDocumentStatuses(next);
                        }}
                        renderValue={(sel) => (sel.length ? sel.join(', ') : 'None')}
                      >
                        {documentStatuses
                          .filter((o) => o.statusCode !== st.statusCode)
                          .map((o) => (
                            <MenuItem key={o.statusCode} value={o.statusCode}>
                              <Checkbox size="small" checked={(st.allowedNextStatusCodes || []).includes(o.statusCode)} />
                              <ListItemText primary={o.statusName} secondary={o.statusCode} />
                            </MenuItem>
                          ))}
                      </Select>
                    </TableCell>
                    <TableCell align="center">
                      <Checkbox
                        size="small"
                        disabled={!canConfigure}
                        checked={st.publicTrackingVisible}
                        onChange={(e) => {
                          const next = [...documentStatuses];
                          next[idx] = { ...st, publicTrackingVisible: e.target.checked };
                          setDocumentStatuses(next);
                        }}
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Checkbox
                        size="small"
                        disabled={!canConfigure}
                        checked={st.isActive}
                        onChange={(e) => {
                          const next = [...documentStatuses];
                          next[idx] = { ...st, isActive: e.target.checked };
                          setDocumentStatuses(next);
                        }}
                      />
                    </TableCell>
                    <TableCell align="right">
                      {canConfigure && (
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => setDocumentStatuses((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Workflow Preview — {workflowName}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {nodes.length} step(s), {edges.length} connection(s), {documentStatuses.filter((s) => s.isActive).length} active status(es).
          </Typography>
          <Stack spacing={1.25}>
            {nodes.map((n, idx) => (
              <Paper key={n.id} variant="outlined" sx={{ p: 1.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Chip size="small" label={`#${idx + 1}`} />
                    <Typography variant="subtitle2" fontWeight={700}>{n.data.label}</Typography>
                    <Chip size="small" label={NODE_STYLE_MAP[n.type as WorkflowNodeType]?.title || n.type} variant="outlined" />
                  </Stack>
                  {n.data.statusOnEntry && <Chip size="small" label={`Entry: ${n.data.statusOnEntry}`} />}
                </Stack>
                {n.data.description && <Typography variant="caption" color="text.secondary">{n.data.description}</Typography>}
              </Paper>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreviewOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export const WorkflowDesignerPage: React.FC = () => (
  <ReactFlowProvider>
    <WorkflowDesignerInner />
  </ReactFlowProvider>
);
