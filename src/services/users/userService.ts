import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type { AccountStatus, UserInvite, UserPermissions, UserProfile, UserRole } from '@/types';
import { normalizeEmail } from '@/utils';
import { logAudit } from '@/services/audit/auditService';

export interface ProvisionUserInput {
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  departmentId: string;
  departmentName: string;
  permissions: UserPermissions;
  status: AccountStatus;
}

export async function fetchUsers(): Promise<UserProfile[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.users), orderBy('displayName', 'asc')));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) }));
}

export async function fetchUserInvites(): Promise<UserInvite[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.userInvites), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserInvite, 'id'>) }));
}

export async function provisionUserInvite(input: ProvisionUserInput, actor: UserProfile): Promise<UserInvite> {
  const db = requireDb();
  const normalized = normalizeEmail(input.email);
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  const inviteRef = doc(db, COLLECTIONS.userInvites, normalized);
  const existing = await getDoc(inviteRef);
  if (existing.exists()) {
    throw new Error(`An account with email "${normalized}" has already been provisioned.`);
  }
  const payload = {
    email: input.email.trim(),
    normalizedEmail: normalized,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    role: input.role,
    departmentId: input.departmentId,
    departmentName: input.departmentName,
    permissions: input.permissions,
    status: input.status,
    claimed: false,
    claimedByUid: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
    updatedBy: actor.uid,
  };
  await setDoc(inviteRef, payload);
  await logAudit({
    action: 'PROVISION_USER',
    entityType: 'userInvites',
    entityId: normalized,
    entityLabel: `${input.firstName} ${input.lastName} (${normalized})`,
    newValue: { role: input.role, status: input.status, departmentName: input.departmentName },
    actor,
  });
  return { id: normalized, ...payload } as unknown as UserInvite;
}

export async function updateUserInvite(
  normalizedEmail: string,
  updates: Omit<ProvisionUserInput, 'email'>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.userInvites, normalizedEmail), {
    firstName: updates.firstName.trim(),
    lastName: updates.lastName.trim(),
    role: updates.role,
    departmentId: updates.departmentId,
    departmentName: updates.departmentName,
    permissions: updates.permissions,
    status: updates.status,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  await logAudit({
    action: 'UPDATE_USER_INVITE',
    entityType: 'userInvites',
    entityId: normalizedEmail,
    entityLabel: `${updates.firstName} ${updates.lastName} (${normalizedEmail})`,
    actor,
  });
}

export async function deleteUserInvite(normalizedEmail: string, actor: UserProfile): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, COLLECTIONS.userInvites, normalizedEmail));
  await logAudit({ action: 'DELETE_USER_INVITE', entityType: 'userInvites', entityId: normalizedEmail, entityLabel: normalizedEmail, actor });
}

export async function updateUserProfile(
  uid: string,
  updates: {
    firstName: string;
    lastName: string;
    role: UserRole;
    departmentId: string;
    departmentName: string;
    permissions: UserPermissions;
    status: AccountStatus;
  },
  previous: UserProfile,
  actor: UserProfile
): Promise<void> {
  if (uid === actor.uid) {
    if (updates.role !== previous.role) throw new Error('You cannot modify your own role.');
    if (updates.status !== previous.status) throw new Error('You cannot modify your own account status.');
    if (JSON.stringify(updates.permissions) !== JSON.stringify(previous.permissions)) {
      throw new Error('You cannot modify your own permissions.');
    }
  }
  const db = requireDb();
  const displayName = `${updates.firstName.trim()} ${updates.lastName.trim()}`.trim();
  await updateDoc(doc(db, COLLECTIONS.users, uid), {
    firstName: updates.firstName.trim(),
    lastName: updates.lastName.trim(),
    displayName,
    role: updates.role,
    departmentId: updates.departmentId,
    departmentName: updates.departmentName,
    permissions: updates.permissions,
    status: updates.status,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  await logAudit({
    action: 'UPDATE_USER_ACCESS',
    entityType: 'users',
    entityId: uid,
    entityLabel: `${displayName} (${previous.email})`,
    previousValue: { role: previous.role, status: previous.status },
    newValue: { role: updates.role, status: updates.status },
    actor,
  });
}

export async function updateOwnProfilePicture(
  uid: string,
  photoBase64: string,
  actor: UserProfile
): Promise<void> {
  if (uid !== actor.uid) {
    throw new Error('You can only update your own profile picture.');
  }
  if (photoBase64 && photoBase64.length > 650_000) {
    throw new Error('Compressed profile image is too large. Please choose a smaller image.');
  }
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.users, uid), {
    photoURL: photoBase64,
    updatedAt: serverTimestamp(),
  });
  await logAudit({
    action: 'UPDATE_PROFILE_PICTURE',
    entityType: 'users',
    entityId: uid,
    entityLabel: `${actor.displayName} (${actor.email})`,
    actor,
  });
}
