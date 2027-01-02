import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import { logAudit } from '@/services/audit/auditService';
import { fetchActiveWorkflowForDocumentType, fetchWorkflowById } from './workflowService';
import type {
  DocumentRequest,
  DocumentType,
  FirestoreDate,
  RequestAssignmentLog,
  RequestWorkflowActionLog,
  RequestWorkflowInstance,
  RequestWorkflowStep,
  StepApprovalVote,
  UserProfile,
  WorkflowActionType,
  WorkflowConditionRule,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowStatusConfig,
} from '@/types';

export interface RequestConditionContext {
  copies: number;
  studentStatusName: string;
  academicYear: string;
  purpose: string;
  hasPendingRequirements: boolean;
}

export const evaluateSingleCondition = (
  rule: WorkflowConditionRule,
  ctx: RequestConditionContext
): boolean => {
  const rawField = ctx[rule.field];
  const left = rawField === undefined || rawField === null ? '' : String(rawField);
  const right = rule.value ?? '';

  switch (rule.operator) {
    case 'equals':
      return left.toLowerCase() === right.toLowerCase();
    case 'not_equals':
      return left.toLowerCase() !== right.toLowerCase();
    case 'greater_than':
      return Number(left) > Number(right);
    case 'less_than':
      return Number(left) < Number(right);
    case 'contains':
      return left.toLowerCase().includes(right.toLowerCase());
    case 'in': {
      const list = right
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      return list.includes(left.toLowerCase());
    }
    default:
      return false;
  }
};

export const evaluateConditionNode = (
  node: WorkflowNode,
  ctx: RequestConditionContext
): boolean => {
  const rules = node.data.conditions ?? [];
  if (rules.length === 0) return true;
  if (node.data.conditionLogic === 'OR') {
    return rules.some((r) => evaluateSingleCondition(r, ctx));
  }
  return rules.every((r) => evaluateSingleCondition(r, ctx));
};

const findStatusMeta = (
  statuses: WorkflowStatusConfig[],
  statusCode?: string
): WorkflowStatusConfig | undefined => {
  if (!statusCode) return undefined;
  return statuses.find((s) => s.statusCode === statusCode && s.isActive) ??
    statuses.find((s) => s.statusCode === statusCode);
};

const isUserAuthorizedForStep = (
  step: RequestWorkflowStep,
  uid: string,
  userRoleIds: string[],
  userDepartmentIds: string[],
  isAdmin: boolean
): boolean => {
  if (isAdmin) return true;
  const hasExplicitAssignment =
    (step.assignedUserIds?.length ?? 0) > 0 ||
    (step.assignedRoleIds?.length ?? 0) > 0 ||
    (step.assignedDepartmentIds?.length ?? 0) > 0;
  if (!hasExplicitAssignment) return true;
  if (step.assignedUserIds?.includes(uid)) return true;
  if (step.assignedRoleIds?.some((r) => userRoleIds.includes(r))) return true;
  if (step.assignedDepartmentIds?.some((d) => userDepartmentIds.includes(d))) return true;
  return false;
};

const buildStepPayload = (
  instanceId: string,
  requestId: string,
  requestReferenceNumber: string,
  node: WorkflowNode
): Omit<RequestWorkflowStep, 'id'> => ({
  instanceId,
  requestId,
  requestReferenceNumber,
  nodeId: node.id,
  stepName: node.data.label,
  stepDescription: node.data.description || '',
  stepType: node.type,
  stepStatus: 'Pending',
  assignedUserIds: node.data.assignedUserIds ?? [],
  assignedRoleIds: node.data.assignedRoleIds ?? [],
  assignedDepartmentIds: node.data.assignedDepartmentIds ?? [],
  approvalRule: node.data.approvalRule || 'any_one',
  minimumApprovals: node.data.minimumApprovals || 1,
  remarksRequired: Boolean(node.data.remarksRequired),
  allowedActions: node.data.allowedActions ?? [],
  approvalsReceived: [],
  updatedAt: serverTimestamp() as unknown as FirestoreDate,
});

export const initializeWorkflowForRequest = async (
  request: Pick<
    DocumentRequest,
    | 'id'
    | 'requestReferenceNumber'
    | 'documentTypeId'
    | 'documentTypeNameSnapshot'
    | 'copies'
    | 'purpose'
    | 'academicYear'
    | 'studentSnapshot'
    | 'trackingToken'
  >,
  documentType: DocumentType,
  hasPendingRequirements: boolean,
  actor: UserProfile
): Promise<RequestWorkflowInstance | null> => {
  let wf: WorkflowDefinition | null = null;
  if (documentType.activeWorkflowId) {
    wf = await fetchWorkflowById(documentType.activeWorkflowId);
  }
  if (!wf || wf.status !== 'Active') {
    wf = await fetchActiveWorkflowForDocumentType(documentType.id);
  }
  if (!wf) return null;

  const instanceRef = doc(collection(requireDb(), COLLECTIONS.requestWorkflowInstances));
  const startNode = wf.nodes.find((n) => n.type === 'start');
  if (!startNode) return null;

  const ctx: RequestConditionContext = {
    copies: request.copies || 1,
    studentStatusName: request.studentSnapshot?.studentStatusName || '',
    academicYear: request.academicYear || '',
    purpose: request.purpose || '',
    hasPendingRequirements,
  };

  const stepDocs = new Map<string, { ref: ReturnType<typeof doc>; data: Omit<RequestWorkflowStep, 'id'> }>();
  for (const node of wf.nodes) {
    const ref = doc(collection(requireDb(), COLLECTIONS.requestWorkflowSteps));
    stepDocs.set(node.id, {
      ref,
      data: buildStepPayload(instanceRef.id, request.id, request.requestReferenceNumber, node),
    });
  }

  const activeNodeIds: string[] = [];
  const selectedConditionPaths: Record<string, 'true' | 'false'> = {};
  let latestStatusCode = startNode.data.statusOnEntry || '';
  let completedInstance = false;

  const traverseFrom = (nodeId: string) => {
    const node = wf!.nodes.find((n) => n.id === nodeId);
    const stepEntry = stepDocs.get(nodeId);
    if (!node || !stepEntry) return;

    if (node.type === 'start' || node.type === 'notification') {
      stepEntry.data.stepStatus = 'Completed';
      stepEntry.data.startedAt = serverTimestamp() as unknown as FirestoreDate;
      stepEntry.data.completedAt = serverTimestamp() as unknown as FirestoreDate;
      if (node.data.statusOnEntry) latestStatusCode = node.data.statusOnEntry;
      const outEdges = wf!.edges.filter((e) => e.source === node.id);
      outEdges.forEach((e) => traverseFrom(e.target));
      return;
    }

    if (node.type === 'condition') {
      const result = evaluateConditionNode(node, ctx);
      const branch: 'true' | 'false' = result ? 'true' : 'false';
      selectedConditionPaths[node.id] = branch;
      stepEntry.data.stepStatus = 'Completed';
      stepEntry.data.lastRemarks = `Condition evaluated to ${branch.toUpperCase()}`;
      stepEntry.data.startedAt = serverTimestamp() as unknown as FirestoreDate;
      stepEntry.data.completedAt = serverTimestamp() as unknown as FirestoreDate;
      const matchingEdges = wf!.edges.filter(
        (e) => e.source === node.id && (e.conditionBranch === branch || e.conditionBranch === 'default')
      );
      matchingEdges.forEach((e) => traverseFrom(e.target));
      return;
    }

    if (node.type === 'end') {
      stepEntry.data.stepStatus = 'Completed';
      stepEntry.data.startedAt = serverTimestamp() as unknown as FirestoreDate;
      stepEntry.data.completedAt = serverTimestamp() as unknown as FirestoreDate;
      if (node.data.statusOnEntry) latestStatusCode = node.data.statusOnEntry;
      completedInstance = true;
      return;
    }

    // Actionable node (verification, processing, approval, parallel_approval)
    stepEntry.data.stepStatus = 'Active';
    stepEntry.data.startedAt = serverTimestamp() as unknown as FirestoreDate;
    if (node.data.statusOnEntry) latestStatusCode = node.data.statusOnEntry;
    if (!activeNodeIds.includes(node.id)) activeNodeIds.push(node.id);
  };

  traverseFrom(startNode.id);

  const instanceData = {
    requestId: request.id,
    requestReferenceNumber: request.requestReferenceNumber,
    documentTypeId: documentType.id,
    documentTypeName: documentType.documentTypeName,
    workflowDefinitionId: wf.id,
    workflowVersion: wf.version,
    nodes: wf.nodes,
    edges: wf.edges,
    documentStatuses: wf.documentStatuses,
    currentActiveNodeIds: activeNodeIds,
    selectedConditionPaths,
    status: completedInstance && activeNodeIds.length === 0 ? ('Completed' as const) : ('Active' as const),
    startedAt: serverTimestamp(),
    ...(completedInstance && activeNodeIds.length === 0 ? { completedAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(requireDb());
  batch.set(instanceRef, instanceData);
  stepDocs.forEach((entry) => {
    batch.set(entry.ref, entry.data);
  });

  const activeStepNames = activeNodeIds
    .map((nid) => wf!.nodes.find((n) => n.id === nid)?.data.label)
    .filter(Boolean)
    .join(', ');

  const statusMeta = findStatusMeta(wf.documentStatuses, latestStatusCode);
  const reqPatch: Record<string, unknown> = {
    workflowDefinitionId: wf.id,
    workflowVersion: wf.version,
    workflowInstanceId: instanceRef.id,
    currentWorkflowStepName: activeStepNames || (completedInstance ? 'Completed' : 'Submitted'),
    updatedAt: serverTimestamp(),
  };
  if (statusMeta) {
    reqPatch.requestStatusId = statusMeta.id;
    reqPatch.requestStatusNameSnapshot = statusMeta.statusName;
    reqPatch.requestStatusColorSnapshot = statusMeta.color;
    reqPatch.requestStatusCategorySnapshot =
      statusMeta.stage === 'final' ? 'Completed' : statusMeta.stage === 'initial' ? 'Pending' : 'In Progress';
  }
  batch.update(doc(requireDb(), COLLECTIONS.documentRequests, request.id), reqPatch);

  if (statusMeta && request.trackingToken) {
    batch.update(doc(requireDb(), COLLECTIONS.publicTracking, request.trackingToken), {
      statusId: statusMeta.id,
      statusName: statusMeta.statusName,
      statusColor: statusMeta.color,
      statusCategory:
        statusMeta.stage === 'final' ? 'Completed' : statusMeta.stage === 'initial' ? 'Pending' : 'In Progress',
      isReadyForRelease: statusMeta.statusCode === 'READY_FOR_RELEASE',
      lastUpdatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  await logAudit({
    actor,
    action: 'WORKFLOW_INSTANCE_STARTED',
    entityType: 'requestWorkflowInstance',
    entityId: instanceRef.id,
    entityLabel: `${request.requestReferenceNumber} (${wf.workflowName} v${wf.version})`,
  });

  return { id: instanceRef.id, ...(instanceData as Omit<RequestWorkflowInstance, 'id'>) };
};

export const fetchWorkflowForRequest = async (
  requestId: string
): Promise<{
  instance: RequestWorkflowInstance | null;
  steps: RequestWorkflowStep[];
  actionLogs: RequestWorkflowActionLog[];
}> => {
  const instSnap = await getDocs(
    query(collection(requireDb(), COLLECTIONS.requestWorkflowInstances), where('requestId', '==', requestId))
  );
  if (instSnap.empty) {
    return { instance: null, steps: [], actionLogs: [] };
  }
  const instDoc = instSnap.docs[0];
  const instance: RequestWorkflowInstance = {
    id: instDoc.id,
    ...(instDoc.data() as Omit<RequestWorkflowInstance, 'id'>),
  };

  const [stepsSnap, logsSnap] = await Promise.all([
    getDocs(
      query(collection(requireDb(), COLLECTIONS.requestWorkflowSteps), where('instanceId', '==', instance.id))
    ),
    getDocs(
      query(
        collection(requireDb(), COLLECTIONS.requestWorkflowActions),
        where('instanceId', '==', instance.id),
        orderBy('timestamp', 'desc')
      )
    ),
  ]);

  const steps = stepsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<RequestWorkflowStep, 'id'>),
  }));
  const actionLogs = logsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<RequestWorkflowActionLog, 'id'>),
  }));

  return { instance, steps, actionLogs };
};

export const executeWorkflowStepAction = async (params: {
  instanceId: string;
  stepId: string;
  action: WorkflowActionType;
  remarks: string;
  actor: UserProfile;
  userRoleIds: string[];
  userDepartmentIds: string[];
  isAdmin: boolean;
}): Promise<void> => {
  const { instanceId, stepId, action, remarks, actor, userRoleIds, userDepartmentIds, isAdmin } = params;

  const [instSnap, stepSnap] = await Promise.all([
    getDoc(doc(requireDb(), COLLECTIONS.requestWorkflowInstances, instanceId)),
    getDoc(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, stepId)),
  ]);

  if (!instSnap.exists() || !stepSnap.exists()) {
    throw new Error('Workflow instance or step not found.');
  }

  const instance: RequestWorkflowInstance = {
    id: instSnap.id,
    ...(instSnap.data() as Omit<RequestWorkflowInstance, 'id'>),
  };
  const step: RequestWorkflowStep = {
    id: stepSnap.id,
    ...(stepSnap.data() as Omit<RequestWorkflowStep, 'id'>),
  };

  if (instance.status !== 'Active') {
    throw new Error(`This workflow instance is already ${instance.status}.`);
  }
  if (step.stepStatus !== 'Active') {
    throw new Error(`Step "${step.stepName}" is not currently active.`);
  }
  if (!isUserAuthorizedForStep(step, actor.uid, userRoleIds, userDepartmentIds, isAdmin)) {
    throw new Error('You are not authorized to act on this workflow step.');
  }
  if (
    (step.remarksRequired || action === 'Reject' || action === 'Return for Correction') &&
    !remarks.trim()
  ) {
    throw new Error('Remarks are required for this action.');
  }

  const reqSnap = await getDoc(doc(requireDb(), COLLECTIONS.documentRequests, instance.requestId));
  if (!reqSnap.exists()) throw new Error('Document request not found.');
  const reqData = reqSnap.data() as DocumentRequest;

  const allStepsSnap = await getDocs(
    query(collection(requireDb(), COLLECTIONS.requestWorkflowSteps), where('instanceId', '==', instance.id))
  );
  const stepByNodeId = new Map<string, RequestWorkflowStep>();
  allStepsSnap.docs.forEach((d) => {
    const s = { id: d.id, ...(d.data() as Omit<RequestWorkflowStep, 'id'>) };
    stepByNodeId.set(s.nodeId, s);
  });

  const node = instance.nodes.find((n) => n.id === step.nodeId);
  if (!node) throw new Error('Workflow node definition missing.');

  const batch = writeBatch(requireDb());
  const actionLogRef = doc(collection(requireDb(), COLLECTIONS.requestWorkflowActions));
  batch.set(actionLogRef, {
    instanceId: instance.id,
    stepId: step.id,
    requestId: instance.requestId,
    requestReferenceNumber: instance.requestReferenceNumber,
    nodeId: step.nodeId,
    stepName: step.stepName,
    action,
    performedByUid: actor.uid,
    performedByName: actor.displayName || actor.email,
    remarks: remarks.trim(),
    timestamp: serverTimestamp(),
  });

  const vote: StepApprovalVote = {
    uid: actor.uid,
    name: actor.displayName || actor.email,
    decision: action,
    remarks: remarks.trim(),
    timestamp: new Date().toISOString(),
  };

  let nextActiveNodeIds = [...(instance.currentActiveNodeIds || [])];
  const selectedConditionPaths = { ...(instance.selectedConditionPaths || {}) };
  let nextInstanceStatus: RequestWorkflowInstance['status'] = instance.status;
  let newStatusCode = '';

  if (action === 'Reject') {
    batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, step.id), {
      stepStatus: 'Rejected',
      lastDecision: action,
      lastRemarks: remarks.trim(),
      approvalsReceived: [...(step.approvalsReceived || []), vote],
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    nextActiveNodeIds = [];
    nextInstanceStatus = 'Rejected';
    newStatusCode = node.data.statusOnRejection || 'REJECTED';
  } else if (action === 'Return for Correction' || action === 'Request Additional Information') {
    batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, step.id), {
      stepStatus: 'Returned',
      lastDecision: action,
      lastRemarks: remarks.trim(),
      approvalsReceived: [...(step.approvalsReceived || []), vote],
      updatedAt: serverTimestamp(),
    });
    newStatusCode = node.data.statusOnReturn || 'RETURNED';
  } else {
    // Positive progression: Approve, Verify, Complete Processing, Skip
    const existingVotes = step.approvalsReceived || [];
    if (action !== 'Skip' && existingVotes.some((v) => v.uid === actor.uid && v.decision === action)) {
      throw new Error('You have already recorded your decision for this step.');
    }
    const updatedVotes = [...existingVotes, vote];
    const positiveCount = updatedVotes.filter(
      (v) => v.decision === 'Approve' || v.decision === 'Verify' || v.decision === 'Complete Processing'
    ).length;

    let stepSatisfied = true;
    if (action !== 'Skip' && (node.type === 'approval' || node.type === 'parallel_approval')) {
      if (step.approvalRule === 'minimum') {
        stepSatisfied = positiveCount >= (step.minimumApprovals || 1);
      } else if (step.approvalRule === 'all') {
        const requiredTotal = Math.max(1, step.assignedUserIds?.length || 1);
        stepSatisfied = positiveCount >= requiredTotal;
      }
    }

    if (!stepSatisfied) {
      batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, step.id), {
        approvalsReceived: updatedVotes,
        lastDecision: action,
        lastRemarks: remarks.trim(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, step.id), {
        stepStatus: action === 'Skip' ? 'Skipped' : 'Completed',
        approvalsReceived: updatedVotes,
        lastDecision: action,
        lastRemarks: remarks.trim(),
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      stepByNodeId.set(step.nodeId, {
        ...step,
        stepStatus: action === 'Skip' ? 'Skipped' : 'Completed',
      });
      nextActiveNodeIds = nextActiveNodeIds.filter((id) => id !== step.nodeId);
      if (node.data.statusOnCompletion) {
        newStatusCode = node.data.statusOnCompletion;
      }

      const ctx: RequestConditionContext = {
        copies: reqData.copies || 1,
        studentStatusName: reqData.studentSnapshot?.studentStatusName || '',
        academicYear: reqData.academicYear || '',
        purpose: reqData.purpose || '',
        hasPendingRequirements: false,
      };

      const activateTarget = (targetNodeId: string) => {
        const targetNode = instance.nodes.find((n) => n.id === targetNodeId);
        const targetStep = stepByNodeId.get(targetNodeId);
        if (!targetNode || !targetStep) return;

        // Check merge join condition: all incoming nodes must be Completed or Skipped
        const incomingEdges = instance.edges.filter((e) => e.target === targetNodeId);
        if (incomingEdges.length > 1) {
          const allIncomingDone = incomingEdges.every((ie) => {
            const srcStep = stepByNodeId.get(ie.source);
            return srcStep && (srcStep.stepStatus === 'Completed' || srcStep.stepStatus === 'Skipped');
          });
          if (!allIncomingDone) return;
        }

        if (targetNode.type === 'notification') {
          batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, targetStep.id), {
            stepStatus: 'Completed',
            startedAt: serverTimestamp(),
            completedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          stepByNodeId.set(targetNodeId, { ...targetStep, stepStatus: 'Completed' });
          instance.edges.filter((e) => e.source === targetNodeId).forEach((e) => activateTarget(e.target));
          return;
        }

        if (targetNode.type === 'condition') {
          const result = evaluateConditionNode(targetNode, ctx);
          const branch: 'true' | 'false' = result ? 'true' : 'false';
          selectedConditionPaths[targetNodeId] = branch;
          batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, targetStep.id), {
            stepStatus: 'Completed',
            lastRemarks: `Condition evaluated to ${branch.toUpperCase()}`,
            startedAt: serverTimestamp(),
            completedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          stepByNodeId.set(targetNodeId, { ...targetStep, stepStatus: 'Completed' });
          instance.edges
            .filter(
              (e) =>
                e.source === targetNodeId &&
                (e.conditionBranch === branch || e.conditionBranch === 'default')
            )
            .forEach((e) => activateTarget(e.target));
          return;
        }

        if (targetNode.type === 'end') {
          batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, targetStep.id), {
            stepStatus: 'Completed',
            startedAt: serverTimestamp(),
            completedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (targetNode.data.statusOnEntry) {
            newStatusCode = targetNode.data.statusOnEntry;
          }
          return;
        }

        batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowSteps, targetStep.id), {
          stepStatus: 'Active',
          startedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (targetNode.data.statusOnEntry) {
          newStatusCode = targetNode.data.statusOnEntry;
        }
        if (!nextActiveNodeIds.includes(targetNodeId)) {
          nextActiveNodeIds.push(targetNodeId);
        }
      };

      const outgoing: WorkflowEdge[] = instance.edges.filter((e) => e.source === node.id);
      outgoing.forEach((e) => activateTarget(e.target));

      if (nextActiveNodeIds.length === 0) {
        nextInstanceStatus = 'Completed';
      }
    }
  }

  batch.update(doc(requireDb(), COLLECTIONS.requestWorkflowInstances, instance.id), {
    currentActiveNodeIds: nextActiveNodeIds,
    selectedConditionPaths,
    status: nextInstanceStatus,
    ...(nextInstanceStatus === 'Completed' ? { completedAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });

  const activeStepNames = nextActiveNodeIds
    .map((nid) => instance.nodes.find((n) => n.id === nid)?.data.label)
    .filter(Boolean)
    .join(', ');

  const statusMeta = findStatusMeta(instance.documentStatuses, newStatusCode);
  const reqUpdate: Record<string, unknown> = {
    currentWorkflowStepName:
      activeStepNames ||
      (nextInstanceStatus === 'Completed'
        ? 'Completed'
        : nextInstanceStatus === 'Rejected'
          ? 'Rejected'
          : step.stepName),
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  };

  if (statusMeta) {
    reqUpdate.requestStatusId = statusMeta.id;
    reqUpdate.requestStatusNameSnapshot = statusMeta.statusName;
    reqUpdate.requestStatusColorSnapshot = statusMeta.color;
    reqUpdate.requestStatusCategorySnapshot =
      nextInstanceStatus === 'Rejected'
        ? 'Closed'
        : statusMeta.stage === 'final'
          ? 'Completed'
          : statusMeta.stage === 'initial'
            ? 'Pending'
            : 'In Progress';
  }
  batch.update(doc(requireDb(), COLLECTIONS.documentRequests, instance.requestId), reqUpdate);

  if (statusMeta && reqData.trackingToken) {
    batch.update(doc(requireDb(), COLLECTIONS.publicTracking, reqData.trackingToken), {
      statusId: statusMeta.id,
      statusName: statusMeta.statusName,
      statusColor: statusMeta.color,
      statusCategory: reqUpdate.requestStatusCategorySnapshot,
      isReadyForRelease: statusMeta.statusCode === 'READY_FOR_RELEASE',
      lastUpdatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  await logAudit({
    actor,
    action: `WORKFLOW_STEP_${action.toUpperCase().replace(/\s+/g, '_')}`,
    entityType: 'requestWorkflowStep',
    entityId: step.id,
    entityLabel: `${instance.requestReferenceNumber} — ${step.stepName}`,
    remarks,
  });
};

export const fetchPendingStepsForUser = async (
  user: UserProfile,
  userRoleIds: string[],
  userDepartmentIds: string[],
  isAdmin: boolean
): Promise<RequestWorkflowStep[]> => {
  const snap = await getDocs(
    query(collection(requireDb(), COLLECTIONS.requestWorkflowSteps), where('stepStatus', '==', 'Active'))
  );
  const steps = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<RequestWorkflowStep, 'id'>),
  }));
  return steps.filter((s) =>
    isUserAuthorizedForStep(s, user.uid, userRoleIds, userDepartmentIds, isAdmin)
  );
};

export const reassignFacilitator = async (
  request: DocumentRequest,
  newFacilitator: UserProfile,
  reason: string,
  actor: UserProfile
): Promise<void> => {
  const batch = writeBatch(requireDb());
  const reqRef = doc(requireDb(), COLLECTIONS.documentRequests, request.id);
  const logRef = doc(collection(requireDb(), COLLECTIONS.requestAssignments));

  batch.update(reqRef, {
    facilitatorUid: newFacilitator.uid,
    facilitatorName: newFacilitator.displayName || newFacilitator.email,
    assignedDepartmentId:
      newFacilitator.primaryDepartmentId || newFacilitator.departmentId || request.assignedDepartmentId || '',
    assignedDepartmentName:
      newFacilitator.primaryDepartmentName || newFacilitator.departmentName || request.assignedDepartmentName || '',
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });

  batch.set(logRef, {
    requestId: request.id,
    requestReferenceNumber: request.requestReferenceNumber,
    previousFacilitatorUid: request.facilitatorUid || '',
    previousFacilitatorName: request.facilitatorName || 'Unassigned',
    newFacilitatorUid: newFacilitator.uid,
    newFacilitatorName: newFacilitator.displayName || newFacilitator.email,
    assignedByUid: actor.uid,
    assignedByName: actor.displayName || actor.email,
    reason: reason.trim() || 'Facilitator assignment updated',
    assignedAt: serverTimestamp(),
  });

  await batch.commit();
  await logAudit({
    actor,
    action: 'FACILITATOR_ASSIGNED',
    entityType: 'documentRequest',
    entityId: request.id,
    entityLabel: request.requestReferenceNumber,
    previousValue: request.facilitatorName || 'Unassigned',
    newValue: newFacilitator.displayName || newFacilitator.email,
    remarks: reason,
  });
};

export const fetchRequestAssignments = async (
  requestId: string
): Promise<RequestAssignmentLog[]> => {
  const snap = await getDocs(
    query(
      collection(requireDb(), COLLECTIONS.requestAssignments),
      where('requestId', '==', requestId),
      orderBy('assignedAt', 'desc')
    )
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<RequestAssignmentLog, 'id'>),
  }));
};
