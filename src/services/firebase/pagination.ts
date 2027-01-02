import {
  collection,
  getDocs,
  limit,
  query,
  startAfter,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { requireDb } from '@/services/firebase/config';

export type PageCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: PageCursor;
  hasMore: boolean;
}

export async function fetchCollectionPage<T>(
  collectionName: string,
  constraints: QueryConstraint[],
  pageSize = 250,
  cursor: PageCursor = null
): Promise<PaginatedResult<T>> {
  const db = requireDb();
  const fullConstraints: QueryConstraint[] = [...constraints];
  if (cursor) {
    fullConstraints.push(startAfter(cursor));
  }
  fullConstraints.push(limit(pageSize + 1));

  const snap = await getDocs(
    query(collection(db, collectionName), ...fullConstraints)
  );
  const hasMore = snap.docs.length > pageSize;
  const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const items = docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<T, 'id'>),
  })) as unknown as T[];

  return {
    items,
    lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore,
  };
}
