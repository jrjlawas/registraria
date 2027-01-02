import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { addDays, format } from 'date-fns';
import { fetchCollectionPage, type PageCursor, type PaginatedResult } from '@/services/firebase/pagination';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type {
  DocumentRequest,
  DocumentType,
  NoteType,
  RequestNote,
  RequestRequirement,
  RequestStatus,
  RequestStatusHistory,
  RequirementStatus,
  Student,
  UserProfile,
} from '@/types';
import { generateTrackingToken, stripUndefined } from '@/utils';
import { logAudit } from '@/services/audit/auditService';
import {
  fetchRequirementTemplates,
  templateAppliesToDocumentType,
} from '@/services/documentTypes/documentTypeService';

export interface CreateDocumentRequestItemInput {
  documentType: DocumentType;
  copies: number;
  purpose: string;
}

export interface CreateDocumentRequestInput {
  student: Student;
  items: CreateDocumentRequestItemInput[];
  initialStatus: RequestStatus;
  academicYear: string;
  expectedCompletionDate?: string;
  internalRemarks?: string;
  studentFacingMessage?: string;
  idempotencyKey: string;
}

export async function fetchDocumentRequests(maxResults = 500): Promise<DocumentRequest[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.documentRequests), orderBy('createdAt', 'desc'), limit(maxResults)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentRequest, 'id'>) }));
}

export async function fetchDocumentRequestsPage(
  pageSize = 250,
  cursor: PageCursor = null
): Promise<PaginatedResult<DocumentRequest>> {
  return fetchCollectionPage<DocumentRequest>(
    COLLECTIONS.documentRequests,
    [orderBy('createdAt', 'desc')],
    pageSize,
    cursor
  );
}

export async function fetchDocumentRequestsByStudent(studentDocId: string): Promise<DocumentRequest[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.documentRequests), where('studentDocId', '==', studentDocId), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentRequest, 'id'>) }));
}

export async function fetchDocumentRequestById(requestId: string): Promise<DocumentRequest | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, COLLECTIONS.documentRequests, requestId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<DocumentRequest, 'id'>) };
}

export async function createDocumentRequest(input: CreateDocumentRequestInput, actor: UserProfile): Promise<DocumentRequest> {
  const db = requireDb();
  if (!input.items || input.items.length === 0) {
    throw new Error('Please add at least one requested document.');
  }

  for (const item of input.items) {
    if (
      item.documentType.allowedStudentStatusIds &&
      item.documentType.allowedStudentStatusIds.length > 0 &&
      !item.documentType.allowedStudentStatusIds.includes(input.student.studentStatusId)
    ) {
      throw new Error(`Students with status "${input.student.studentStatusName}" are not eligible to request "${item.documentType.documentTypeName}".`);
    }
  }

  if (input.idempotencyKey) {
    const dupSnap = await getDocs(query(collection(db, COLLECTIONS.documentRequests), where('idempotencyKey', '==', input.idempotencyKey), limit(1)));
    if (!dupSnap.empty) {
      const existing = dupSnap.docs[0];
      return { id: existing.id, ...(existing.data() as Omit<DocumentRequest, 'id'>) };
    }
  }

  const allActiveTemplates = await fetchRequirementTemplates(undefined, true);
  const year = new Date().getFullYear();
  const counterRef = doc(db, COLLECTIONS.counters, `documentRequests_${year}`);
  const requestRef = doc(collection(db, COLLECTIONS.documentRequests));
  const trackingToken = generateTrackingToken();
  const publicTrackingRef = doc(db, COLLECTIONS.publicTracking, trackingToken);
  const historyRef = doc(collection(db, COLLECTIONS.requestStatusHistory));

  const maxProcessingDays = Math.max(
    ...input.items.map((item) => item.documentType.processingDays || 5)
  );
  const expectedDate =
    input.expectedCompletionDate?.trim() ||
    format(addDays(new Date(), maxProcessingDays), 'yyyy-MM-dd');

  const studentFacingMessage =
    input.studentFacingMessage?.trim() ||
    input.initialStatus.studentFacingDefaultMessage ||
    "Your document request has been received by the Registrar's Office.";

  const requestedItems = input.items.map((item, idx) => ({
    itemId: `item_${idx + 1}`,
    documentTypeId: item.documentType.id,
    documentTypeNameSnapshot: item.documentType.documentTypeName,
    copies: Math.max(1, Number(item.copies) || 1),
    purpose: item.purpose.trim(),
  }));

  const documentTypeSummary = requestedItems
    .map((item) => item.documentTypeNameSnapshot)
    .join(', ');
  const totalCopies = requestedItems.reduce((sum, item) => sum + item.copies, 0);
  const combinedPurpose = requestedItems
    .map((item) => (item.purpose ? `${item.documentTypeNameSnapshot}: ${item.purpose}` : ''))
    .filter(Boolean)
    .join(' | ');

  const createdRequest = await runTransaction(db, async (tx) => {
    const counterSnap = await tx.get(counterRef);
    const currentSeq = counterSnap.exists() ? Number((counterSnap.data() as { lastSequence?: number }).lastSequence ?? 0) : 0;
    const nextSeq = currentSeq + 1;
    const referenceNumber = `REG-${year}-${String(nextSeq).padStart(5, '0')}`;

    tx.set(counterRef, { year, lastSequence: nextSeq, updatedAt: serverTimestamp() }, { merge: true });

    const requestData = {
      requestReferenceNumber: referenceNumber,
      idempotencyKey: input.idempotencyKey,
      studentDocId: input.student.id,
      studentId: input.student.studentId,
      studentName: input.student.fullName,
      studentSnapshot: {
        studentDocId: input.student.id,
        studentId: input.student.studentId,
        fullName: input.student.fullName,
        firstName: input.student.firstName,
        lastName: input.student.lastName,
        programId: input.student.programId,
        programName: input.student.programName,
        programCode: input.student.programCode,
        yearLevel: input.student.yearLevel,
        academicYear: input.student.academicYear,
        studentStatusId: input.student.studentStatusId,
        studentStatusName: input.student.studentStatusName,
      },
      documentTypeId: requestedItems[0].documentTypeId,
      documentTypeNameSnapshot: documentTypeSummary,
      requestedItems,
      academicYear: input.academicYear,
      purpose: combinedPurpose,
      copies: totalCopies,
      requestDate: serverTimestamp(),
      expectedCompletionDate: expectedDate,
      requestStatusId: input.initialStatus.id,
      requestStatusNameSnapshot: input.initialStatus.statusName,
      requestStatusColorSnapshot: input.initialStatus.color,
      requestStatusCategorySnapshot: input.initialStatus.category,
      internalRemarks: input.internalRemarks?.trim() ?? '',
      studentFacingMessage,
      trackingToken,
      trackingActive: true,
      facilitatorUid: input.items[0].documentType.defaultFacilitatorUid || '',
      facilitatorName: input.items[0].documentType.defaultFacilitatorName || '',
      assignedDepartmentId: input.items[0].documentType.associatedDepartmentId || '',
      assignedDepartmentName: input.items[0].documentType.associatedDepartmentName || '',
      createdBy: actor.uid,
      createdByName: actor.displayName || actor.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    };

    tx.set(requestRef, requestData);
    tx.set(publicTrackingRef, {
      requestReferenceNumber: referenceNumber,
      documentTypeName: documentTypeSummary,
      statusId: input.initialStatus.id,
      statusName: input.initialStatus.statusName,
      statusColor: input.initialStatus.color,
      statusCategory: input.initialStatus.category,
      isReadyForRelease: Boolean(input.initialStatus.isReadyForRelease),
      studentFacingMessage,
      requestDate: serverTimestamp(),
      expectedCompletionDate: expectedDate,
      lastUpdatedAt: serverTimestamp(),
      isActive: true,
    });
    tx.set(historyRef, {
      requestId: requestRef.id,
      requestReferenceNumber: referenceNumber,
      previousStatusId: '',
      previousStatusName: '—',
      newStatusId: input.initialStatus.id,
      newStatusName: input.initialStatus.statusName,
      changedBy: actor.uid,
      changedByName: actor.displayName || actor.email,
      changedAt: serverTimestamp(),
      remarks: 'Request created',
    });

    let reqOrder = 1;
    requestedItems.forEach((reqItem) => {
      const itemTemplates = allActiveTemplates.filter((tpl) =>
        templateAppliesToDocumentType(tpl, reqItem.documentTypeId)
      );
      itemTemplates.forEach((tpl) => {
        const reqItemRef = doc(collection(db, COLLECTIONS.requestRequirements));
        tx.set(reqItemRef, {
          requestId: requestRef.id,
          requestReferenceNumber: referenceNumber,
          requestItemId: reqItem.itemId,
          documentTypeId: reqItem.documentTypeId,
          documentTypeNameSnapshot: reqItem.documentTypeNameSnapshot,
          requirementId: tpl.id,
          requirementNameSnapshot: tpl.requirementName,
          descriptionSnapshot: tpl.description,
          isMandatorySnapshot: tpl.isMandatory,
          displayOrder: reqOrder++,
          requirementStatus: 'Pending',
          remarks: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });

    return { id: requestRef.id, ...requestData, requestDate: new Date(), createdAt: new Date(), updatedAt: new Date() } as unknown as DocumentRequest;
  });

  await logAudit({
    action: 'CREATE_DOCUMENT_REQUEST',
    entityType: 'documentRequests',
    entityId: createdRequest.id,
    entityLabel: `${createdRequest.requestReferenceNumber} (${documentTypeSummary})`,
    actor,
  });

  // Initialize active workflow instance if configured on the primary Document Type
  try {
    const primaryDocType = input.items[0].documentType;
    const hasPendingReqs = requestedItems.some((reqItem) =>
      allActiveTemplates.some((tpl) => templateAppliesToDocumentType(tpl, reqItem.documentTypeId))
    );
    const { initializeWorkflowForRequest } = await import('@/services/workflows/workflowExecutionService');
    await initializeWorkflowForRequest(createdRequest, primaryDocType, hasPendingReqs, actor);
  } catch (wfErr) {
    console.warn('Workflow initialization skipped or failed:', wfErr);
  }

  return createdRequest;
}

export async function updateRequestDetails(
  requestId: string,
  updates: Partial<{
    purpose: string;
    copies: number;
    expectedCompletionDate: string;
    internalRemarks: string;
    studentFacingMessage: string;
    assignedPersonnelUid: string;
    assignedPersonnelName: string;
  }>,
  request: DocumentRequest,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const batch = writeBatch(db);
  batch.update(doc(db, COLLECTIONS.documentRequests, requestId), {
    ...stripUndefined(updates as Record<string, unknown>),
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  if (request.trackingToken && (updates.expectedCompletionDate !== undefined || updates.studentFacingMessage !== undefined)) {
    batch.update(doc(db, COLLECTIONS.publicTracking, request.trackingToken), {
      ...(updates.expectedCompletionDate !== undefined ? { expectedCompletionDate: updates.expectedCompletionDate } : {}),
      ...(updates.studentFacingMessage !== undefined ? { studentFacingMessage: updates.studentFacingMessage } : {}),
      lastUpdatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  await logAudit({ action: 'UPDATE_DOCUMENT_REQUEST', entityType: 'documentRequests', entityId: requestId, entityLabel: request.requestReferenceNumber, actor });
}

export async function transitionRequestStatus(
  request: DocumentRequest,
  currentStatusConfig: RequestStatus | undefined,
  nextStatus: RequestStatus,
  remarks: string,
  studentFacingMessage: string,
  actor: UserProfile
): Promise<void> {
  if (
    currentStatusConfig &&
    currentStatusConfig.allowedNextStatusIds &&
    currentStatusConfig.allowedNextStatusIds.length > 0 &&
    !currentStatusConfig.allowedNextStatusIds.includes(nextStatus.id)
  ) {
    throw new Error(`Invalid status transition from "${currentStatusConfig.statusName}" to "${nextStatus.statusName}".`);
  }

  const db = requireDb();
  const batch = writeBatch(db);
  const resolvedMessage =
    studentFacingMessage.trim() ||
    nextStatus.studentFacingDefaultMessage ||
    `Your request status is now ${nextStatus.statusName}.`;

  const statusUpdates: Record<string, unknown> = {
    requestStatusId: nextStatus.id,
    requestStatusNameSnapshot: nextStatus.statusName,
    requestStatusColorSnapshot: nextStatus.color,
    requestStatusCategorySnapshot: nextStatus.category,
    studentFacingMessage: resolvedMessage,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  };
  if (nextStatus.category === 'Completed' && !request.completedAt) statusUpdates.completedAt = serverTimestamp();
  if (nextStatus.statusName.toLowerCase() === 'released' && !request.releasedAt) statusUpdates.releasedAt = serverTimestamp();

  batch.update(doc(db, COLLECTIONS.documentRequests, request.id), statusUpdates);
  batch.set(doc(collection(db, COLLECTIONS.requestStatusHistory)), {
    requestId: request.id,
    requestReferenceNumber: request.requestReferenceNumber,
    previousStatusId: request.requestStatusId,
    previousStatusName: request.requestStatusNameSnapshot,
    newStatusId: nextStatus.id,
    newStatusName: nextStatus.statusName,
    changedBy: actor.uid,
    changedByName: actor.displayName || actor.email,
    changedAt: serverTimestamp(),
    remarks: remarks.trim(),
  });
  if (request.trackingToken) {
    batch.update(doc(db, COLLECTIONS.publicTracking, request.trackingToken), {
      statusId: nextStatus.id,
      statusName: nextStatus.statusName,
      statusColor: nextStatus.color,
      statusCategory: nextStatus.category,
      isReadyForRelease: Boolean(nextStatus.isReadyForRelease),
      studentFacingMessage: resolvedMessage,
      lastUpdatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  await logAudit({
    action: 'CHANGE_REQUEST_STATUS',
    entityType: 'documentRequests',
    entityId: request.id,
    entityLabel: request.requestReferenceNumber,
    previousValue: { status: request.requestStatusNameSnapshot },
    newValue: { status: nextStatus.statusName },
    remarks: remarks.trim(),
    actor,
  });
}

export async function revokeTrackingToken(request: DocumentRequest, actor: UserProfile): Promise<void> {
  if (!request.trackingToken) return;
  const db = requireDb();
  const batch = writeBatch(db);
  batch.update(doc(db, COLLECTIONS.publicTracking, request.trackingToken), { isActive: false, lastUpdatedAt: serverTimestamp() });
  batch.update(doc(db, COLLECTIONS.documentRequests, request.id), { trackingActive: false, updatedAt: serverTimestamp(), updatedBy: actor.uid });
  await batch.commit();
  await logAudit({ action: 'REVOKE_TRACKING_TOKEN', entityType: 'documentRequests', entityId: request.id, entityLabel: request.requestReferenceNumber, actor });
}

export async function regenerateTrackingToken(request: DocumentRequest, actor: UserProfile): Promise<string> {
  const db = requireDb();
  const newToken = generateTrackingToken();
  const batch = writeBatch(db);
  if (request.trackingToken) {
    batch.update(doc(db, COLLECTIONS.publicTracking, request.trackingToken), { isActive: false, lastUpdatedAt: serverTimestamp() });
  }
  batch.set(doc(db, COLLECTIONS.publicTracking, newToken), {
    requestReferenceNumber: request.requestReferenceNumber,
    documentTypeName: request.documentTypeNameSnapshot,
    statusId: request.requestStatusId,
    statusName: request.requestStatusNameSnapshot,
    statusColor: request.requestStatusColorSnapshot,
    statusCategory: request.requestStatusCategorySnapshot,
    isReadyForRelease: request.requestStatusNameSnapshot.toLowerCase().includes('ready for release'),
    studentFacingMessage: request.studentFacingMessage,
    requestDate: request.requestDate,
    expectedCompletionDate: request.expectedCompletionDate,
    lastUpdatedAt: serverTimestamp(),
    isActive: true,
  });
  batch.update(doc(db, COLLECTIONS.documentRequests, request.id), {
    trackingToken: newToken,
    trackingActive: true,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  await batch.commit();
  await logAudit({ action: 'REGENERATE_TRACKING_TOKEN', entityType: 'documentRequests', entityId: request.id, entityLabel: request.requestReferenceNumber, actor });
  return newToken;
}

export async function fetchRequestRequirements(requestId: string): Promise<RequestRequirement[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.requestRequirements), where('requestId', '==', requestId), orderBy('displayOrder', 'asc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RequestRequirement, 'id'>) }));
}

export async function updateRequestRequirementStatus(
  item: RequestRequirement,
  newStatus: RequirementStatus,
  remarks: string,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.requestRequirements, item.id), {
    requirementStatus: newStatus,
    remarks: remarks.trim(),
    ...(newStatus === 'Verified' || newStatus === 'Waived'
      ? { verifiedBy: actor.uid, verifiedByName: actor.displayName || actor.email, verifiedAt: serverTimestamp() }
      : {}),
    updatedAt: serverTimestamp(),
  });
  await logAudit({
    action: 'UPDATE_REQUIREMENT_STATUS',
    entityType: 'requestRequirements',
    entityId: item.id,
    entityLabel: `${item.requestReferenceNumber}: ${item.requirementNameSnapshot}`,
    actor,
  });
}

export async function fetchRequestStatusHistory(requestId: string): Promise<RequestStatusHistory[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.requestStatusHistory), where('requestId', '==', requestId), orderBy('changedAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RequestStatusHistory, 'id'>) }));
}

export async function fetchRequestNotes(requestId: string): Promise<RequestNote[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.requestNotes), where('requestId', '==', requestId), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RequestNote, 'id'>) }));
}

export async function addRequestNote(request: DocumentRequest, noteContent: string, noteType: NoteType, actor: UserProfile): Promise<string> {
  const db = requireDb();
  const docRef = await addDoc(collection(db, COLLECTIONS.requestNotes), {
    requestId: request.id,
    requestReferenceNumber: request.requestReferenceNumber,
    noteContent: noteContent.trim(),
    noteType,
    createdBy: actor.uid,
    createdByName: actor.displayName || actor.email,
    createdAt: serverTimestamp(),
  });
  await logAudit({ action: 'ADD_REQUEST_NOTE', entityType: 'requestNotes', entityId: docRef.id, entityLabel: `${request.requestReferenceNumber} (${noteType})`, actor });
  return docRef.id;
}

async function deleteCollectionInBatches(collectionName: string): Promise<number> {
  const db = requireDb();
  let deleted = 0;
  while (true) {
    const snap = await getDocs(query(collection(db, collectionName), limit(400)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += snap.size;
  }
  return deleted;
}

export interface PurgeRequestsResult {
  requestsDeleted: number;
  requirementsDeleted: number;
  statusHistoryDeleted: number;
}

/**
 * Deletes all logged Document Requests, their Request Requirements,
 * their Request Status History, and their associated Public Tracking records.
 */
export async function purgeAllDocumentRequestRecords(
  actor: UserProfile
): Promise<PurgeRequestsResult> {
  if (actor.role !== 'Admin') {
    throw new Error('Only Administrators can purge all document request records.');
  }
  const db = requireDb();

  // Delete documentRequests and their corresponding publicTracking docs by known token ID
  let requestsDeleted = 0;
  while (true) {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.documentRequests), limit(200))
    );
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      const data = d.data() as { trackingToken?: string };
      if (data.trackingToken) {
        batch.delete(doc(db, COLLECTIONS.publicTracking, data.trackingToken));
      }
      batch.delete(d.ref);
    });
    await batch.commit();
    requestsDeleted += snap.size;
  }

  const requirementsDeleted = await deleteCollectionInBatches(
    COLLECTIONS.requestRequirements
  );
  const statusHistoryDeleted = await deleteCollectionInBatches(
    COLLECTIONS.requestStatusHistory
  );

  await logAudit({
    action: 'PURGE_ALL_DOCUMENT_REQUESTS',
    entityType: 'documentRequests',
    entityId: 'all',
    entityLabel: 'Purged all document requests, requirements, and status history',
    newValue: {
      requestsDeleted,
      requirementsDeleted,
      statusHistoryDeleted,
    },
    actor,
  });

  return {
    requestsDeleted,
    requirementsDeleted,
    statusHistoryDeleted,
  };
}
