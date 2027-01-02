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
} from 'firebase/firestore';
import { fetchCollectionPage, type PageCursor, type PaginatedResult } from '@/services/firebase/pagination';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type { RequestTask, TaskPriority, TaskStatus, UserProfile } from '@/types';
import { logAudit } from '@/services/audit/auditService';
import { stripUndefined } from '@/utils';

export interface CreateTaskInput {
  requestId: string;
  requestReferenceNumber: string;
  title: string;
  description: string;
  assignedPersonnelUid: string;
  assignedPersonnelName: string;
  assignedDepartmentId: string;
  assignedDepartmentName: string;
  priority: TaskPriority;
  dueDate: string;
  remarks?: string;
}

export async function fetchTasks(maxResults = 500): Promise<RequestTask[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.requestTasks), orderBy('createdAt', 'desc'), limit(maxResults)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RequestTask, 'id'>) }));
}

export async function fetchTasksPage(
  pageSize = 250,
  cursor: PageCursor = null
): Promise<PaginatedResult<RequestTask>> {
  return fetchCollectionPage<RequestTask>(
    COLLECTIONS.requestTasks,
    [orderBy('createdAt', 'desc')],
    pageSize,
    cursor
  );
}

export async function fetchTasksByRequest(requestId: string): Promise<RequestTask[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.requestTasks), where('requestId', '==', requestId), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RequestTask, 'id'>) }));
}

export async function createTask(input: CreateTaskInput, actor: UserProfile): Promise<string> {
  const db = requireDb();
  const docRef = await addDoc(collection(db, COLLECTIONS.requestTasks), {
    ...input,
    title: input.title.trim(),
    description: input.description.trim(),
    remarks: input.remarks?.trim() ?? '',
    taskStatus: 'Pending' as TaskStatus,
    createdBy: actor.uid,
    createdByName: actor.displayName || actor.email,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logAudit({ action: 'CREATE_TASK', entityType: 'requestTasks', entityId: docRef.id, entityLabel: `${input.requestReferenceNumber}: ${input.title}`, actor });
  return docRef.id;
}

export async function updateTask(
  task: RequestTask,
  updates: Partial<{
    title: string;
    description: string;
    assignedPersonnelUid: string;
    assignedPersonnelName: string;
    assignedDepartmentId: string;
    assignedDepartmentName: string;
    priority: TaskPriority;
    dueDate: string;
    taskStatus: TaskStatus;
    remarks: string;
  }>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const payload: Record<string, unknown> = {
    ...stripUndefined(updates as Record<string, unknown>),
    updatedAt: serverTimestamp(),
  };
  if (updates.taskStatus === 'Completed' && !task.completedAt) {
    payload.completedAt = serverTimestamp();
  }
  await updateDoc(doc(db, COLLECTIONS.requestTasks, task.id), payload);
  await logAudit({ action: 'UPDATE_TASK', entityType: 'requestTasks', entityId: task.id, entityLabel: `${task.requestReferenceNumber}: ${updates.title ?? task.title}`, actor });
}

export async function deleteTask(task: RequestTask, actor: UserProfile): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, COLLECTIONS.requestTasks, task.id));
  await logAudit({ action: 'DELETE_TASK', entityType: 'requestTasks', entityId: task.id, entityLabel: `${task.requestReferenceNumber}: ${task.title}`, actor });
}
