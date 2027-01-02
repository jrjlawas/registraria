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
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { getProvisioningAuth, requireDb } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type { AccountStatus, UserInvite, UserPermissions, UserProfile, UserRole } from '@/types';
import { normalizeEmail } from '@/utils';
import { logAudit } from '@/services/audit/auditService';
import { resolveLoginIdentifierToEmail } from '@/services/auth/authService';

export interface ProvisionUserInput {
  email?: string;
  username?: string;
  initialPassword?: string;
  firstName: string;
  lastName: string;
  contactNumber?: string;
  employeeId?: string;
  role: UserRole;
  roleIds?: string[];
  roleNames?: string[];
  departmentId: string;
  departmentName: string;
  departmentIds?: string[];
  departmentNames?: string[];
  primaryDepartmentId?: string;
  primaryDepartmentName?: string;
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
  const rawEmail = (input.email ?? '').trim();
  const rawUsername = (input.username ?? '').trim();
  const normalizedUsername = rawUsername.toLowerCase().replace(/[^a-z0-9._-]/g, '');

  if (!rawEmail && !normalizedUsername) {
    throw new Error('Please provide either a Username or an Email Address.');
  }
  if (rawEmail && !rawEmail.includes('@')) {
    throw new Error('Please enter a valid email address (or leave Email blank and use Username only).');
  }

  const authEmail = rawEmail
    ? normalizeEmail(rawEmail)
    : resolveLoginIdentifierToEmail(normalizedUsername);

  if (!authEmail) {
    throw new Error('Invalid username or email format.');
  }

  const inviteRef = doc(db, COLLECTIONS.userInvites, authEmail);
  const existing = await getDoc(inviteRef);
  if (existing.exists()) {
    throw new Error(`An account with "${rawEmail || normalizedUsername}" has already been provisioned.`);
  }

  if (input.initialPassword) {
    if (input.initialPassword.length < 6) {
      throw new Error('Initial password must be at least 6 characters.');
    }
    const secAuth = getProvisioningAuth();
    try {
      await createUserWithEmailAndPassword(secAuth, authEmail, input.initialPassword);
    } finally {
      await signOut(secAuth).catch(() => undefined);
    }
  }

  const primaryDeptId = input.primaryDepartmentId ?? input.departmentId ?? '';
  const primaryDeptName = input.primaryDepartmentName ?? input.departmentName ?? '';
  const deptIds =
    input.departmentIds && input.departmentIds.length > 0
      ? input.departmentIds
      : primaryDeptId
        ? [primaryDeptId]
        : [];
  const deptNames =
    input.departmentNames && input.departmentNames.length > 0
      ? input.departmentNames
      : primaryDeptName
        ? [primaryDeptName]
        : [];

  const payload = {
    email: rawEmail || authEmail,
    normalizedEmail: authEmail,
    username: rawUsername,
    normalizedUsername,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    contactNumber: input.contactNumber?.trim() ?? '',
    employeeId: input.employeeId?.trim() ?? '',
    role: input.role,
    roleIds: input.roleIds ?? [],
    roleNames: input.roleNames ?? [],
    departmentId: primaryDeptId,
    departmentName: primaryDeptName,
    departmentIds: deptIds,
    departmentNames: deptNames,
    primaryDepartmentId: primaryDeptId,
    primaryDepartmentName: primaryDeptName,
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
    entityId: authEmail,
    entityLabel: `${input.firstName} ${input.lastName} (${rawUsername || authEmail})`,
    newValue: { role: input.role, status: input.status, departmentName: input.departmentName },
    actor,
  });
  return { id: authEmail, ...payload } as unknown as UserInvite;
}

export async function updateUserInvite(
  normalizedEmail: string,
  updates: Omit<ProvisionUserInput, 'email'>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const primaryDeptId = updates.primaryDepartmentId ?? updates.departmentId ?? '';
  const primaryDeptName = updates.primaryDepartmentName ?? updates.departmentName ?? '';
  const deptIds =
    updates.departmentIds && updates.departmentIds.length > 0
      ? updates.departmentIds
      : primaryDeptId
        ? [primaryDeptId]
        : [];
  const deptNames =
    updates.departmentNames && updates.departmentNames.length > 0
      ? updates.departmentNames
      : primaryDeptName
        ? [primaryDeptName]
        : [];

  await updateDoc(doc(db, COLLECTIONS.userInvites, normalizedEmail), {
    firstName: updates.firstName.trim(),
    lastName: updates.lastName.trim(),
    contactNumber: updates.contactNumber?.trim() ?? '',
    employeeId: updates.employeeId?.trim() ?? '',
    role: updates.role,
    roleIds: updates.roleIds ?? [],
    roleNames: updates.roleNames ?? [],
    departmentId: primaryDeptId,
    departmentName: primaryDeptName,
    departmentIds: deptIds,
    departmentNames: deptNames,
    primaryDepartmentId: primaryDeptId,
    primaryDepartmentName: primaryDeptName,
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
    contactNumber?: string;
    employeeId?: string;
    role: UserRole;
    roleIds?: string[];
    roleNames?: string[];
    departmentId: string;
    departmentName: string;
    departmentIds?: string[];
    departmentNames?: string[];
    primaryDepartmentId?: string;
    primaryDepartmentName?: string;
    permissions: UserPermissions;
    status: AccountStatus;
  },
  previous: UserProfile,
  actor: UserProfile
): Promise<void> {
  if (uid === actor.uid) {
    if (updates.role !== previous.role) throw new Error('You cannot modify your own role.');
    if (updates.status !== previous.status) throw new Error('You cannot modify your own account status.');
    if (JSON.stringify(updates.roleIds ?? []) !== JSON.stringify(previous.roleIds ?? [])) {
      throw new Error('You cannot modify your own assigned roles.');
    }
    if (JSON.stringify(updates.departmentIds ?? []) !== JSON.stringify(previous.departmentIds ?? [])) {
      throw new Error('You cannot modify your own department assignments.');
    }
    if (JSON.stringify(updates.permissions) !== JSON.stringify(previous.permissions)) {
      throw new Error('You cannot modify your own permissions.');
    }
  }
  const db = requireDb();
  const displayName = `${updates.firstName.trim()} ${updates.lastName.trim()}`.trim();
  const primaryDeptId = updates.primaryDepartmentId ?? updates.departmentId ?? '';
  const primaryDeptName = updates.primaryDepartmentName ?? updates.departmentName ?? '';
  const deptIds =
    updates.departmentIds && updates.departmentIds.length > 0
      ? updates.departmentIds
      : primaryDeptId
        ? [primaryDeptId]
        : [];
  const deptNames =
    updates.departmentNames && updates.departmentNames.length > 0
      ? updates.departmentNames
      : primaryDeptName
        ? [primaryDeptName]
        : [];

  await updateDoc(doc(db, COLLECTIONS.users, uid), {
    firstName: updates.firstName.trim(),
    lastName: updates.lastName.trim(),
    displayName,
    contactNumber: updates.contactNumber?.trim() ?? '',
    employeeId: updates.employeeId?.trim() ?? '',
    role: updates.role,
    roleIds: updates.roleIds ?? [],
    roleNames: updates.roleNames ?? [],
    departmentId: primaryDeptId,
    departmentName: primaryDeptName,
    departmentIds: deptIds,
    departmentNames: deptNames,
    primaryDepartmentId: primaryDeptId,
    primaryDepartmentName: primaryDeptName,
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
    previousValue: {
      role: previous.role,
      roleNames: previous.roleNames ?? [],
      status: previous.status,
      departmentNames: previous.departmentNames ?? [],
    },
    newValue: {
      role: updates.role,
      roleNames: updates.roleNames ?? [],
      status: updates.status,
      departmentNames: deptNames,
    },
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
