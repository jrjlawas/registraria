import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { fetchCollectionPage, type PageCursor, type PaginatedResult } from '@/services/firebase/pagination';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type {
  DocumentMovement,
  MovementType,
  PhysicalAvailabilityStatus,
  RepositoryDocument,
  StorageLocation,
  StorageLocationType,
  UserProfile,
} from '@/types';
import { isValidHttpUrl, stripUndefined } from '@/utils';
import { logAudit } from '@/services/audit/auditService';

export async function fetchStorageLocations(onlyActive = false): Promise<StorageLocation[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.storageLocations), orderBy('fullPath', 'asc')));
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StorageLocation, 'id'>) }));
  return onlyActive ? all.filter((l) => l.isActive) : all;
}

export async function createStorageLocation(
  input: {
    locationName: string;
    locationType: StorageLocationType;
    parentLocationId: string | null;
    parentFullPath?: string;
    locationCode: string;
    description: string;
    isActive: boolean;
  },
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const fullPath = input.parentFullPath ? `${input.parentFullPath} > ${input.locationName.trim()}` : input.locationName.trim();
  const refDoc = await addDoc(collection(db, COLLECTIONS.storageLocations), {
    locationName: input.locationName.trim(),
    locationType: input.locationType,
    parentLocationId: input.parentLocationId,
    locationCode: input.locationCode.trim().toUpperCase(),
    fullPath,
    description: input.description.trim(),
    isActive: input.isActive,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
  });
  await logAudit({ action: 'CREATE_STORAGE_LOCATION', entityType: 'storageLocations', entityId: refDoc.id, entityLabel: fullPath, actor });
  return refDoc.id;
}

export async function updateStorageLocation(
  id: string,
  input: {
    locationName: string;
    locationType: StorageLocationType;
    parentLocationId: string | null;
    parentFullPath?: string;
    locationCode: string;
    description: string;
    isActive: boolean;
  },
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const fullPath = input.parentFullPath ? `${input.parentFullPath} > ${input.locationName.trim()}` : input.locationName.trim();
  await updateDoc(doc(db, COLLECTIONS.storageLocations, id), {
    locationName: input.locationName.trim(),
    locationType: input.locationType,
    parentLocationId: input.parentLocationId,
    locationCode: input.locationCode.trim().toUpperCase(),
    fullPath,
    description: input.description.trim(),
    isActive: input.isActive,
    updatedAt: serverTimestamp(),
  });
  await logAudit({ action: 'UPDATE_STORAGE_LOCATION', entityType: 'storageLocations', entityId: id, entityLabel: fullPath, actor });
}

export async function fetchDocuments(maxResults = 500): Promise<RepositoryDocument[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.documents), orderBy('createdAt', 'desc'), limit(maxResults)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RepositoryDocument, 'id'>) }));
}

export async function fetchDocumentsPage(
  pageSize = 250,
  cursor: PageCursor = null
): Promise<PaginatedResult<RepositoryDocument>> {
  return fetchCollectionPage<RepositoryDocument>(
    COLLECTIONS.documents,
    [orderBy('createdAt', 'desc')],
    pageSize,
    cursor
  );
}

export async function fetchDocumentsByStudent(studentDocId: string): Promise<RepositoryDocument[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.documents), where('studentDocId', '==', studentDocId), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RepositoryDocument, 'id'>) }));
}

export interface RepositoryDocumentInput {
  studentDocId: string;
  studentId: string;
  studentName: string;
  requestId?: string;
  requestReferenceNumber?: string;
  documentTypeId: string;
  documentTypeName: string;
  documentName: string;
  documentReferenceNumber: string;
  academicYear: string;
  documentVersion: string;
  externalDocumentUrl: string;
  physicalLocationId?: string;
  physicalLocationPath?: string;
  physicalReferenceNumber?: string;
  availabilityStatus: PhysicalAvailabilityStatus;
  currentCustodian?: string;
  remarks: string;
}

export async function createRepositoryDocument(input: RepositoryDocumentInput, actor: UserProfile): Promise<string> {
  if (input.externalDocumentUrl.trim() && !isValidHttpUrl(input.externalDocumentUrl)) {
    throw new Error('External document link must be a valid http:// or https:// URL.');
  }
  const db = requireDb();
  const docRef = await addDoc(collection(db, COLLECTIONS.documents), {
    ...stripUndefined(input as unknown as Record<string, unknown>),
    externalDocumentUrl: input.externalDocumentUrl.trim(),
    documentName: input.documentName.trim(),
    documentReferenceNumber: input.documentReferenceNumber.trim().toUpperCase(),
    remarks: input.remarks.trim(),
    createdBy: actor.uid,
    createdByName: actor.displayName || actor.email,
    createdAt: serverTimestamp(),
    updatedBy: actor.uid,
    updatedByName: actor.displayName || actor.email,
    updatedAt: serverTimestamp(),
  });
  await logAudit({ action: 'REGISTER_DOCUMENT', entityType: 'documents', entityId: docRef.id, entityLabel: `${input.documentReferenceNumber} - ${input.documentName}`, actor });
  return docRef.id;
}

export async function updateRepositoryDocument(
  id: string,
  input: RepositoryDocumentInput,
  _previous: RepositoryDocument,
  actor: UserProfile
): Promise<void> {
  if (input.externalDocumentUrl.trim() && !isValidHttpUrl(input.externalDocumentUrl)) {
    throw new Error('External document link must be a valid http:// or https:// URL.');
  }
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.documents, id), {
    ...stripUndefined(input as unknown as Record<string, unknown>),
    externalDocumentUrl: input.externalDocumentUrl.trim(),
    documentName: input.documentName.trim(),
    documentReferenceNumber: input.documentReferenceNumber.trim().toUpperCase(),
    remarks: input.remarks.trim(),
    updatedBy: actor.uid,
    updatedByName: actor.displayName || actor.email,
    updatedAt: serverTimestamp(),
  });
  await logAudit({ action: 'UPDATE_DOCUMENT', entityType: 'documents', entityId: id, entityLabel: `${input.documentReferenceNumber} - ${input.documentName}`, actor });
}

export async function deleteRepositoryDocument(docItem: RepositoryDocument, actor: UserProfile): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, COLLECTIONS.documents, docItem.id));
  await logAudit({ action: 'DELETE_DOCUMENT', entityType: 'documents', entityId: docItem.id, entityLabel: `${docItem.documentReferenceNumber} - ${docItem.documentName}`, actor });
}

export async function fetchDocumentMovements(documentId?: string): Promise<DocumentMovement[]> {
  const db = requireDb();
  const q = documentId
    ? query(collection(db, COLLECTIONS.documentMovements), where('documentId', '==', documentId), orderBy('createdAt', 'desc'))
    : query(collection(db, COLLECTIONS.documentMovements), orderBy('createdAt', 'desc'), limit(300));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentMovement, 'id'>) }));
}

export async function recordDocumentMovement(
  document: RepositoryDocument,
  input: {
    movementType: MovementType;
    newLocationId: string | null;
    newLocationPath: string;
    borrowedBy: string;
    receivedBy: string;
    releasedBy: string;
    movementDate: string;
    expectedReturnDate: string;
    actualReturnDate: string;
    availabilityStatusAfter: PhysicalAvailabilityStatus;
    remarks: string;
  },
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, COLLECTIONS.documentMovements)), {
    documentId: document.id,
    documentReferenceNumber: document.documentReferenceNumber,
    documentName: document.documentName,
    movementType: input.movementType,
    previousLocationId: document.physicalLocationId ?? null,
    previousLocationPath: document.physicalLocationPath ?? 'Unassigned',
    newLocationId: input.newLocationId,
    newLocationPath: input.newLocationPath || document.physicalLocationPath || 'Unassigned',
    borrowedBy: input.borrowedBy.trim(),
    receivedBy: input.receivedBy.trim(),
    releasedBy: input.releasedBy.trim(),
    movementDate: input.movementDate,
    expectedReturnDate: input.expectedReturnDate,
    actualReturnDate: input.actualReturnDate,
    availabilityStatusAfter: input.availabilityStatusAfter,
    remarks: input.remarks.trim(),
    createdBy: actor.uid,
    createdByName: actor.displayName || actor.email,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, COLLECTIONS.documents, document.id), {
    physicalLocationId: input.newLocationId ?? document.physicalLocationId ?? '',
    physicalLocationPath: input.newLocationPath || document.physicalLocationPath || '',
    availabilityStatus: input.availabilityStatusAfter,
    currentCustodian:
      input.movementType === 'Borrowed'
        ? input.borrowedBy.trim()
        : input.movementType === 'Returned'
          ? ''
          : input.receivedBy.trim() || document.currentCustodian || '',
    updatedBy: actor.uid,
    updatedByName: actor.displayName || actor.email,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await logAudit({ action: 'DOCUMENT_MOVEMENT', entityType: 'documents', entityId: document.id, entityLabel: `${document.documentReferenceNumber} (${input.movementType})`, actor });
}
