import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  setDoc,
} from 'firebase/firestore';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import { logAudit } from '@/services/audit/auditService';
import type {
  UserProfile,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeData,
  WorkflowNodeType,
  WorkflowStatusConfig,
} from '@/types';

export interface WorkflowValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export const DEFAULT_WORKFLOW_STATUSES: WorkflowStatusConfig[] = [
  {
    id: 'st-submitted',
    statusName: 'Submitted',
    statusCode: 'SUBMITTED',
    description: 'Request received and queued for workflow',
    displayOrder: 1,
    color: '#6366F1',
    stage: 'initial',
    isActive: true,
    publicTrackingVisible: true,
    allowedNextStatusCodes: ['FOR_VERIFICATION', 'FOR_APPROVAL', 'PROCESSING', 'REJECTED'],
  },
  {
    id: 'st-verification',
    statusName: 'For Verification',
    statusCode: 'FOR_VERIFICATION',
    description: 'Requirements and records under verification',
    displayOrder: 2,
    color: '#F59E0B',
    stage: 'intermediate',
    isActive: true,
    publicTrackingVisible: true,
    allowedNextStatusCodes: ['FOR_APPROVAL', 'PROCESSING', 'RETURNED', 'REJECTED'],
  },
  {
    id: 'st-approval',
    statusName: 'For Approval',
    statusCode: 'FOR_APPROVAL',
    description: 'Awaiting authorized approval',
    displayOrder: 3,
    color: '#EC4899',
    stage: 'intermediate',
    isActive: true,
    publicTrackingVisible: true,
    allowedNextStatusCodes: ['PROCESSING', 'READY_FOR_RELEASE', 'RETURNED', 'REJECTED'],
  },
  {
    id: 'st-processing',
    statusName: 'In Processing',
    statusCode: 'PROCESSING',
    description: 'Document is being prepared by the Registrar staff',
    displayOrder: 4,
    color: '#0EA5E9',
    stage: 'intermediate',
    isActive: true,
    publicTrackingVisible: true,
    allowedNextStatusCodes: ['READY_FOR_RELEASE', 'RELEASED', 'RETURNED'],
  },
  {
    id: 'st-returned',
    statusName: 'Returned for Correction',
    statusCode: 'RETURNED',
    description: 'Returned for missing or corrected information',
    displayOrder: 5,
    color: '#F97316',
    stage: 'intermediate',
    isActive: true,
    publicTrackingVisible: true,
    allowedNextStatusCodes: ['FOR_VERIFICATION', 'FOR_APPROVAL', 'PROCESSING', 'REJECTED'],
  },
  {
    id: 'st-ready',
    statusName: 'Ready for Release',
    statusCode: 'READY_FOR_RELEASE',
    description: 'Document is ready for claiming or release',
    displayOrder: 6,
    color: '#10B981',
    stage: 'final',
    isActive: true,
    publicTrackingVisible: true,
    allowedNextStatusCodes: ['RELEASED'],
  },
  {
    id: 'st-released',
    statusName: 'Released',
    statusCode: 'RELEASED',
    description: 'Document released to requester',
    displayOrder: 7,
    color: '#059669',
    stage: 'final',
    isActive: true,
    publicTrackingVisible: true,
    allowedNextStatusCodes: [],
  },
  {
    id: 'st-rejected',
    statusName: 'Rejected',
    statusCode: 'REJECTED',
    description: 'Request declined during workflow review',
    displayOrder: 8,
    color: '#EF4444',
    stage: 'final',
    isActive: true,
    publicTrackingVisible: true,
    allowedNextStatusCodes: [],
  },
];

export const buildDefaultNodeData = (
  stepType: WorkflowNodeType,
  label?: string,
  displayOrder = 1
): WorkflowNodeData => {
  const defaultLabels: Record<WorkflowNodeType, string> = {
    start: 'Request Submitted',
    verification: 'Document Verification',
    processing: 'Document Processing',
    approval: 'Registrar Approval',
    parallel_approval: 'Parallel Approval',
    condition: 'Conditional Check',
    notification: 'Notify Personnel',
    end: 'Completed / Ready',
  };

  const defaultActions: Record<WorkflowNodeType, WorkflowNodeData['allowedActions']> = {
    start: [],
    verification: ['Verify', 'Return for Correction', 'Request Additional Information', 'Reject'],
    processing: ['Complete Processing', 'Return for Correction'],
    approval: ['Approve', 'Reject', 'Return for Correction', 'Request Additional Information'],
    parallel_approval: ['Approve', 'Reject', 'Return for Correction'],
    condition: [],
    notification: [],
    end: [],
  };

  return {
    label: label ?? defaultLabels[stepType],
    description: '',
    stepType,
    assignedUserIds: [],
    assignedRoleIds: [],
    assignedDepartmentIds: [],
    approvalRule: 'any_one',
    minimumApprovals: 1,
    isRequired: true,
    remarksRequired: stepType === 'approval' || stepType === 'parallel_approval',
    displayOrder,
    allowedActions: defaultActions[stepType],
    statusOnEntry:
      stepType === 'start'
        ? 'SUBMITTED'
        : stepType === 'verification'
          ? 'FOR_VERIFICATION'
          : stepType === 'approval' || stepType === 'parallel_approval'
            ? 'FOR_APPROVAL'
            : stepType === 'processing'
              ? 'PROCESSING'
              : stepType === 'end'
                ? 'READY_FOR_RELEASE'
                : '',
    statusOnCompletion:
      stepType === 'end' ? 'READY_FOR_RELEASE' : '',
    statusOnRejection: 'REJECTED',
    statusOnReturn: 'RETURNED',
    notifyOnEntry: true,
    conditionLogic: 'AND',
    conditions: [],
  };
};

export const buildStarterWorkflowGraph = (): {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
} => {
  const nodes: WorkflowNode[] = [
    {
      id: 'node-start',
      type: 'start',
      position: { x: 60, y: 180 },
      data: buildDefaultNodeData('start', 'Request Submitted', 1),
    },
    {
      id: 'node-verify',
      type: 'verification',
      position: { x: 300, y: 180 },
      data: buildDefaultNodeData('verification', 'Requirements Verification', 2),
    },
    {
      id: 'node-process',
      type: 'processing',
      position: { x: 560, y: 180 },
      data: buildDefaultNodeData('processing', 'Document Preparation', 3),
    },
    {
      id: 'node-end',
      type: 'end',
      position: { x: 820, y: 180 },
      data: buildDefaultNodeData('end', 'Ready for Release', 4),
    },
  ];

  const edges: WorkflowEdge[] = [
    { id: 'e-start-verify', source: 'node-start', target: 'node-verify', conditionBranch: 'default' },
    { id: 'e-verify-process', source: 'node-verify', target: 'node-process', conditionBranch: 'default' },
    { id: 'e-process-end', source: 'node-process', target: 'node-end', conditionBranch: 'default' },
  ];

  return { nodes, edges };
};

export const validateWorkflow = (
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  documentStatuses: WorkflowStatusConfig[]
): WorkflowValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  const startNodes = nodes.filter((n) => n.type === 'start');
  const endNodes = nodes.filter((n) => n.type === 'end');

  if (startNodes.length !== 1) {
    errors.push(`Workflow must have exactly one Start node (found ${startNodes.length}).`);
  }
  if (endNodes.length < 1) {
    errors.push('Workflow must have at least one End node.');
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map<string, string[]>();
  const reverseAdj = new Map<string, string[]>();
  nodes.forEach((n) => {
    adj.set(n.id, []);
    reverseAdj.set(n.id, []);
  });
  edges.forEach((e) => {
    if (nodeMap.has(e.source) && nodeMap.has(e.target)) {
      adj.get(e.source)!.push(e.target);
      reverseAdj.get(e.target)!.push(e.source);
    }
  });

  // Reachability from Start
  if (startNodes.length === 1) {
    const visited = new Set<string>();
    const stack = [startNodes[0].id];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const nxt of adj.get(curr) ?? []) stack.push(nxt);
    }
    const unreachable = nodes.filter((n) => !visited.has(n.id));
    if (unreachable.length > 0) {
      errors.push(
        `Disconnected/unreachable nodes from Start: ${unreachable.map((n) => n.data.label || n.id).join(', ')}.`
      );
    }
  }

  // Reachability to End
  if (endNodes.length > 0) {
    const canReachEnd = new Set<string>();
    const stack = endNodes.map((n) => n.id);
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (canReachEnd.has(curr)) continue;
      canReachEnd.add(curr);
      for (const prev of reverseAdj.get(curr) ?? []) stack.push(prev);
    }
    const deadEnds = nodes.filter((n) => n.type !== 'end' && !canReachEnd.has(n.id));
    if (deadEnds.length > 0) {
      errors.push(
        `Nodes without a path to an End node: ${deadEnds.map((n) => n.data.label || n.id).join(', ')}.`
      );
    }
  }

  // Cycle detection (3-color DFS)
  const color = new Map<string, 0 | 1 | 2>();
  nodes.forEach((n) => color.set(n.id, 0));
  let hasCycle = false;
  const dfs = (u: string) => {
    color.set(u, 1);
    for (const v of adj.get(u) ?? []) {
      const c = color.get(v) ?? 0;
      if (c === 1) {
        hasCycle = true;
      } else if (c === 0) {
        dfs(v);
      }
    }
    color.set(u, 2);
  };
  for (const n of nodes) {
    if (color.get(n.id) === 0) dfs(n.id);
  }
  if (hasCycle) {
    errors.push('Workflow contains a cycle. Remove circular connections before activating.');
  }

  // Node-specific rules
  for (const node of nodes) {
    const d = node.data;
    if (!d.label?.trim()) {
      errors.push(`Node (${node.id}) must have a step name.`);
    }
    if (node.type === 'approval' || node.type === 'parallel_approval') {
      const hasAssignee =
        (d.assignedUserIds?.length ?? 0) > 0 ||
        (d.assignedRoleIds?.length ?? 0) > 0 ||
        (d.assignedDepartmentIds?.length ?? 0) > 0;
      if (!hasAssignee) {
        errors.push(`Approval step "${d.label}" must assign at least one User, Role, or Department.`);
      }
      if (d.approvalRule === 'minimum' && (!d.minimumApprovals || d.minimumApprovals < 1)) {
        errors.push(`Approval step "${d.label}" requires minimum approvals >= 1.`);
      }
    }
    if (node.type === 'condition') {
      if (!d.conditions || d.conditions.length === 0) {
        errors.push(`Conditional branch "${d.label}" must define at least one condition rule.`);
      }
      const outEdges = edges.filter((e) => e.source === node.id);
      if (outEdges.length < 2) {
        warnings.push(
          `Conditional branch "${d.label}" should connect both True and False paths (currently ${outEdges.length}).`
        );
      }
    }
  }

  // Status validation
  const activeStatuses = documentStatuses.filter((s) => s.isActive);
  if (activeStatuses.length === 0) {
    errors.push('At least one active document status must be configured.');
  }
  const validCodes = new Set(documentStatuses.map((s) => s.statusCode));
  for (const st of documentStatuses) {
    for (const nextCode of st.allowedNextStatusCodes ?? []) {
      if (!validCodes.has(nextCode)) {
        errors.push(`Status "${st.statusName}" references unknown next status "${nextCode}".`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
};

export const fetchWorkflowsForDocumentType = async (
  documentTypeId: string
): Promise<WorkflowDefinition[]> => {
  const q = query(
    collection(requireDb(), COLLECTIONS.documentTypeWorkflows),
    where('documentTypeId', '==', documentTypeId),
    orderBy('version', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkflowDefinition, 'id'>) }));
};

export const fetchWorkflowById = async (workflowId: string): Promise<WorkflowDefinition | null> => {
  const snap = await getDoc(doc(requireDb(), COLLECTIONS.documentTypeWorkflows, workflowId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<WorkflowDefinition, 'id'>) };
};

export const fetchActiveWorkflowForDocumentType = async (
  documentTypeId: string
): Promise<WorkflowDefinition | null> => {
  const q = query(
    collection(requireDb(), COLLECTIONS.documentTypeWorkflows),
    where('documentTypeId', '==', documentTypeId),
    where('status', '==', 'Active')
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...(d.data() as Omit<WorkflowDefinition, 'id'>) };
};

export const saveWorkflowDraft = async (
  existingWorkflowId: string | null,
  payload: {
    documentTypeId: string;
    documentTypeName: string;
    workflowName: string;
    description: string;
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
    documentStatuses: WorkflowStatusConfig[];
  },
  actor: UserProfile
): Promise<WorkflowDefinition> => {
  if (existingWorkflowId) {
    const existing = await fetchWorkflowById(existingWorkflowId);
    if (existing && existing.status === 'Draft') {
      const ref = doc(requireDb(), COLLECTIONS.documentTypeWorkflows, existingWorkflowId);
      await updateDoc(ref, {
        workflowName: payload.workflowName.trim(),
        description: payload.description.trim(),
        nodes: payload.nodes,
        edges: payload.edges,
        documentStatuses: payload.documentStatuses,
        updatedAt: serverTimestamp(),
      });
      await logAudit({ actor, action: 'WORKFLOW_DRAFT_UPDATED', entityType: 'workflowDefinition', entityId: existingWorkflowId, entityLabel: payload.workflowName });
      const updated = await fetchWorkflowById(existingWorkflowId);
      return updated!;
    }
  }

  // Create new draft version
  const existingList = await fetchWorkflowsForDocumentType(payload.documentTypeId);
  const maxVersion = existingList.reduce((acc, w) => Math.max(acc, w.version || 0), 0);
  const nextVersion = maxVersion + 1;

  const newRef = doc(collection(requireDb(), COLLECTIONS.documentTypeWorkflows));
  const data = {
    documentTypeId: payload.documentTypeId,
    documentTypeName: payload.documentTypeName,
    workflowName: payload.workflowName.trim() || `${payload.documentTypeName} Workflow`,
    description: payload.description.trim(),
    version: nextVersion,
    status: 'Draft' as const,
    nodes: payload.nodes,
    edges: payload.edges,
    documentStatuses: payload.documentStatuses,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
  };

  await setDoc(newRef, data);
  await logAudit({
    actor,
    action: 'WORKFLOW_DRAFT_CREATED',
    entityType: 'workflowDefinition',
    entityId: newRef.id,
    entityLabel: `${data.workflowName} v${nextVersion}`,
  });

  const created = await fetchWorkflowById(newRef.id);
  return created!;
};

export const duplicateWorkflow = async (
  workflowId: string,
  actor: UserProfile
): Promise<WorkflowDefinition> => {
  const source = await fetchWorkflowById(workflowId);
  if (!source) throw new Error('Workflow definition not found.');

  return saveWorkflowDraft(
    null,
    {
      documentTypeId: source.documentTypeId,
      documentTypeName: source.documentTypeName,
      workflowName: `${source.workflowName} (Copy)`,
      description: source.description,
      nodes: JSON.parse(JSON.stringify(source.nodes)),
      edges: JSON.parse(JSON.stringify(source.edges)),
      documentStatuses: JSON.parse(JSON.stringify(source.documentStatuses)),
    },
    actor
  );
};

export const activateWorkflow = async (
  workflowId: string,
  actor: UserProfile
): Promise<WorkflowDefinition> => {
  const wf = await fetchWorkflowById(workflowId);
  if (!wf) throw new Error('Workflow not found.');

  const validation = validateWorkflow(wf.nodes, wf.edges, wf.documentStatuses);
  if (!validation.valid) {
    throw new Error(`Cannot activate invalid workflow: ${validation.errors[0]}`);
  }

  const allVersions = await fetchWorkflowsForDocumentType(wf.documentTypeId);
  const batch = writeBatch(requireDb());

  for (const existing of allVersions) {
    if (existing.id !== wf.id && existing.status === 'Active') {
      batch.update(doc(requireDb(), COLLECTIONS.documentTypeWorkflows, existing.id), {
        status: 'Archived',
        updatedAt: serverTimestamp(),
      });
    }
  }

  batch.update(doc(requireDb(), COLLECTIONS.documentTypeWorkflows, wf.id), {
    status: 'Active',
    activatedAt: serverTimestamp(),
    activatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(requireDb(), COLLECTIONS.documentTypes, wf.documentTypeId), {
    activeWorkflowId: wf.id,
    activeWorkflowVersion: wf.version,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  await logAudit({
    actor,
    action: 'WORKFLOW_ACTIVATED',
    entityType: 'workflowDefinition',
    entityId: wf.id,
    entityLabel: `${wf.documentTypeName} v${wf.version}`,
  });

  const updated = await fetchWorkflowById(wf.id);
  return updated!;
};

export const deactivateWorkflow = async (
  workflowId: string,
  actor: UserProfile
): Promise<void> => {
  const wf = await fetchWorkflowById(workflowId);
  if (!wf) throw new Error('Workflow not found.');

  const batch = writeBatch(requireDb());
  batch.update(doc(requireDb(), COLLECTIONS.documentTypeWorkflows, wf.id), {
    status: 'Archived',
    updatedAt: serverTimestamp(),
  });

  if (wf.status === 'Active') {
    batch.update(doc(requireDb(), COLLECTIONS.documentTypes, wf.documentTypeId), {
      activeWorkflowId: '',
      activeWorkflowVersion: 0,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  await logAudit({
    actor,
    action: 'WORKFLOW_DEACTIVATED',
    entityType: 'workflowDefinition',
    entityId: wf.id,
    entityLabel: `${wf.documentTypeName} v${wf.version}`,
  });
};
