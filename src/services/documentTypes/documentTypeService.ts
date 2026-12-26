import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS, INITIAL_DOCUMENT_TYPES, INITIAL_REQUEST_STATUSES } from '@/config/constants';
import type { DocumentType, RequestStatus, RequirementTemplate, UserProfile } from '@/types';
import { logAudit } from '@/services/audit/auditService';
import { stripUndefined } from '@/utils';

export async function fetchDocumentTypes(onlyActive = false): Promise<DocumentType[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.documentTypes), orderBy('displayOrder', 'asc')));
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentType, 'id'>) }));
  return onlyActive ? all.filter((dt) => dt.isActive) : all;
}

export async function createDocumentType(
  input: Omit<DocumentType, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const docRef = await addDoc(collection(db, COLLECTIONS.documentTypes), {
    ...stripUndefined(input as Record<string, unknown>),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
  });
  await logAudit({ action: 'CREATE_DOCUMENT_TYPE', entityType: 'documentTypes', entityId: docRef.id, entityLabel: input.documentTypeName, actor });
  return docRef.id;
}

export async function updateDocumentType(
  id: string,
  input: Partial<Omit<DocumentType, 'id' | 'createdAt' | 'createdBy'>>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.documentTypes, id), {
    ...stripUndefined(input as Record<string, unknown>),
    updatedAt: serverTimestamp(),
  });
  await logAudit({ action: 'UPDATE_DOCUMENT_TYPE', entityType: 'documentTypes', entityId: id, entityLabel: input.documentTypeName, actor });
}

export function templateAppliesToDocumentType(
  tpl: Pick<RequirementTemplate, 'documentTypeIds' | 'documentTypeId'>,
  documentTypeId: string
): boolean {
  if (!documentTypeId) return false;
  if (Array.isArray(tpl.documentTypeIds) && tpl.documentTypeIds.length > 0) {
    return tpl.documentTypeIds.includes(documentTypeId);
  }
  return tpl.documentTypeId === documentTypeId;
}

export async function seedDefaultDocumentTypesAndRequirements(actor: UserProfile): Promise<void> {
  const db = requireDb();
  const existing = await fetchDocumentTypes(false);
  if (existing.length > 0) return;
  const batch = writeBatch(db);

  // Deduplicate shared requirements across document types so they are reusable out of the box
  const groupedReqs = new Map<
    string,
    {
      requirementName: string;
      description: string;
      isMandatory: boolean;
      documentTypeIds: string[];
      documentTypeNames: string[];
    }
  >();

  for (const dt of INITIAL_DOCUMENT_TYPES) {
    const dtRef = doc(collection(db, COLLECTIONS.documentTypes));
    batch.set(dtRef, {
      documentTypeName: dt.documentTypeName,
      code: dt.code,
      description: dt.description,
      processingDays: dt.processingDays,
      processingInstructions: dt.processingInstructions,
      allowedStudentStatusIds: [],
      isActive: true,
      displayOrder: dt.displayOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actor.uid,
    });

    dt.requirements.forEach((req) => {
      const key = req.requirementName.trim().toLowerCase();
      const existingReq = groupedReqs.get(key);
      if (existingReq) {
        existingReq.documentTypeIds.push(dtRef.id);
        existingReq.documentTypeNames.push(dt.documentTypeName);
        existingReq.isMandatory = existingReq.isMandatory || req.isMandatory;
      } else {
        groupedReqs.set(key, {
          requirementName: req.requirementName,
          description: req.description,
          isMandatory: req.isMandatory,
          documentTypeIds: [dtRef.id],
          documentTypeNames: [dt.documentTypeName],
        });
      }
    });
  }

  let order = 1;
  for (const req of groupedReqs.values()) {
    const reqRef = doc(collection(db, COLLECTIONS.requirementTemplates));
    batch.set(reqRef, {
      documentTypeIds: req.documentTypeIds,
      documentTypeNames: req.documentTypeNames,
      requirementName: req.requirementName,
      description: req.description,
      isMandatory: req.isMandatory,
      displayOrder: order++,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actor.uid,
    });
  }

  await batch.commit();
  await logAudit({ action: 'SEED_DOCUMENT_TYPES', entityType: 'documentTypes', entityId: 'defaults', entityLabel: 'Default Document Types & Requirements', actor });
}

export async function fetchRequirementTemplates(documentTypeId?: string, onlyActive = false): Promise<RequirementTemplate[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.requirementTemplates), orderBy('displayOrder', 'asc')));
  let all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RequirementTemplate, 'id'>) }));
  if (onlyActive) {
    all = all.filter((item) => item.isActive);
  }
  if (documentTypeId) {
    all = all.filter((item) => templateAppliesToDocumentType(item, documentTypeId));
  }
  return all;
}

export async function createRequirementTemplate(
  input: Omit<RequirementTemplate, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const docRef = await addDoc(collection(db, COLLECTIONS.requirementTemplates), {
    ...stripUndefined(input as unknown as Record<string, unknown>),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
  });
  await logAudit({
    action: 'CREATE_REQUIREMENT_TEMPLATE',
    entityType: 'requirementTemplates',
    entityId: docRef.id,
    entityLabel: `${input.requirementName} (${input.documentTypeNames.join(', ')})`,
    actor,
  });
  return docRef.id;
}

export async function bulkCreateRequirementTemplates(
  inputs: Array<Omit<RequirementTemplate, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>>,
  actor: UserProfile
): Promise<number> {
  if (inputs.length === 0) return 0;
  const db = requireDb();
  const batch = writeBatch(db);
  for (const input of inputs) {
    const docRef = doc(collection(db, COLLECTIONS.requirementTemplates));
    batch.set(docRef, {
      ...stripUndefined(input as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actor.uid,
    });
  }
  await batch.commit();
  await logAudit({
    action: 'BULK_CREATE_REQUIREMENT_TEMPLATES',
    entityType: 'requirementTemplates',
    entityId: 'bulk',
    entityLabel: `${inputs.length} requirement template(s) created`,
    actor,
  });
  return inputs.length;
}

export async function updateRequirementTemplate(
  id: string,
  input: Partial<Omit<RequirementTemplate, 'id' | 'createdAt' | 'createdBy'>>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.requirementTemplates, id), {
    ...stripUndefined(input as Record<string, unknown>),
    updatedAt: serverTimestamp(),
  });
  await logAudit({ action: 'UPDATE_REQUIREMENT_TEMPLATE', entityType: 'requirementTemplates', entityId: id, entityLabel: input.requirementName, actor });
}

export async function deleteRequirementTemplate(id: string, label: string, actor: UserProfile): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, COLLECTIONS.requirementTemplates, id));
  await logAudit({ action: 'DELETE_REQUIREMENT_TEMPLATE', entityType: 'requirementTemplates', entityId: id, entityLabel: label, actor });
}

export async function fetchRequestStatuses(onlyActive = false): Promise<RequestStatus[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.requestStatuses), orderBy('displayOrder', 'asc')));
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RequestStatus, 'id'>) }));
  return onlyActive ? all.filter((s) => s.isActive) : all;
}

export async function seedDefaultRequestStatuses(actor: UserProfile): Promise<void> {
  const db = requireDb();
  const existing = await fetchRequestStatuses(false);
  if (existing.length > 0) return;
  const batch = writeBatch(db);
  for (const item of INITIAL_REQUEST_STATUSES) {
    const refDoc = doc(collection(db, COLLECTIONS.requestStatuses));
    batch.set(refDoc, { ...item, isActive: true, allowedNextStatusIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: actor.uid });
  }
  await batch.commit();
  await logAudit({ action: 'SEED_REQUEST_STATUSES', entityType: 'requestStatuses', entityId: 'defaults', entityLabel: 'Default Request Statuses', actor });
}

export async function createRequestStatus(
  input: Omit<RequestStatus, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const batch = writeBatch(db);
  if (input.isDefault) {
    const existing = await fetchRequestStatuses(false);
    for (const s of existing) {
      if (s.isDefault) batch.update(doc(db, COLLECTIONS.requestStatuses, s.id), { isDefault: false });
    }
  }
  const refDoc = doc(collection(db, COLLECTIONS.requestStatuses));
  batch.set(refDoc, { ...stripUndefined(input as Record<string, unknown>), createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: actor.uid });
  await batch.commit();
  await logAudit({ action: 'CREATE_REQUEST_STATUS', entityType: 'requestStatuses', entityId: refDoc.id, entityLabel: input.statusName, actor });
  return refDoc.id;
}

export async function updateRequestStatus(
  id: string,
  input: Partial<Omit<RequestStatus, 'id' | 'createdAt' | 'createdBy'>>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const batch = writeBatch(db);
  if (input.isDefault) {
    const existing = await fetchRequestStatuses(false);
    for (const s of existing) {
      if (s.isDefault && s.id !== id) batch.update(doc(db, COLLECTIONS.requestStatuses, s.id), { isDefault: false });
    }
  }
  batch.update(doc(db, COLLECTIONS.requestStatuses, id), {
    ...stripUndefined(input as Record<string, unknown>),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await logAudit({ action: 'UPDATE_REQUEST_STATUS', entityType: 'requestStatuses', entityId: id, entityLabel: input.statusName, actor });
}
