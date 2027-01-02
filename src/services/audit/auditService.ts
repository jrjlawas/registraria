import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
  type QueryConstraint,
} from 'firebase/firestore';
import { fetchCollectionPage, type PageCursor, type PaginatedResult } from '@/services/firebase/pagination';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type { AuditLog, UserProfile } from '@/types';
import { stripUndefined } from '@/utils';

export interface LogAuditInput {
  action: string;
  entityType: string;
  entityId: string;
  entityLabel?: string;
  previousValue?: Record<string, unknown> | string | null;
  newValue?: Record<string, unknown> | string | null;
  remarks?: string;
  actor: Pick<UserProfile, 'uid' | 'displayName' | 'email'>;
}

export async function logAudit(input: LogAuditInput): Promise<void> {
  try {
    const db = requireDb();
    await addDoc(
      collection(db, COLLECTIONS.auditLogs),
      stripUndefined({
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        entityLabel: input.entityLabel,
        previousValue: input.previousValue ?? null,
        newValue: input.newValue ?? null,
        remarks: input.remarks ?? '',
        performedByUid: input.actor.uid,
        performedByName: input.actor.displayName || input.actor.email,
        performedByEmail: input.actor.email,
        timestamp: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('Failed to write audit log:', err);
  }
}

export interface AuditLogFilter {
  entityType?: string;
  entityId?: string;
  maxResults?: number;
}

export async function fetchAuditLogs(filter: AuditLogFilter = {}): Promise<AuditLog[]> {
  const db = requireDb();
  const constraints: QueryConstraint[] = [];
  if (filter.entityType) constraints.push(where('entityType', '==', filter.entityType));
  if (filter.entityId) constraints.push(where('entityId', '==', filter.entityId));
  constraints.push(orderBy('timestamp', 'desc'));
  constraints.push(limit(filter.maxResults ?? 200));

  const snap = await getDocs(query(collection(db, COLLECTIONS.auditLogs), ...constraints));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
}

export async function fetchAuditLogsPage(
  pageSize = 250,
  cursor: PageCursor = null
): Promise<PaginatedResult<AuditLog>> {
  return fetchCollectionPage<AuditLog>(
    COLLECTIONS.auditLogs,
    [orderBy('timestamp', 'desc')],
    pageSize,
    cursor
  );
}
