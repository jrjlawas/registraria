import { doc, getDoc } from 'firebase/firestore';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type { PublicTrackingRecord } from '@/types';

export async function fetchPublicTrackingRecord(trackingToken: string): Promise<PublicTrackingRecord | null> {
  const token = trackingToken.trim();
  if (!token || token.length < 16 || token.includes('/')) {
    return null;
  }
  const db = requireDb();
  const snap = await getDoc(doc(db, COLLECTIONS.publicTracking, token));
  if (!snap.exists()) return null;
  return snap.data() as PublicTrackingRecord;
}
