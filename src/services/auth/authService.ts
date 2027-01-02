import {
  getRedirectResult,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { requireAuth, requireDb, requireGoogleProvider } from '@/services/firebase/config';
import { COLLECTIONS } from '@/config/constants';
import type { UserInvite, UserProfile } from '@/types';
import { normalizeEmail } from '@/utils';

export type AuthAccessErrorCode =
  | 'unverified-email'
  | 'unprovisioned'
  | 'pending-approval'
  | 'inactive'
  | 'suspended'
  | 'invite-already-claimed';

export class AuthAccessError extends Error {
  code: AuthAccessErrorCode;
  constructor(code: AuthAccessErrorCode, message: string) {
    super(message);
    this.name = 'AuthAccessError';
    this.code = code;
  }
}

export function getStatusError(status: UserProfile['status']): AuthAccessError | null {
  switch (status) {
    case 'Active':
      return null;
    case 'Pending Approval':
      return new AuthAccessError(
        'pending-approval',
        'Your Registraria account is pending administrator approval. Please contact the system administrator.'
      );
    case 'Inactive':
      return new AuthAccessError(
        'inactive',
        'Your Registraria account is currently inactive. Please contact the system administrator.'
      );
    case 'Suspended':
      return new AuthAccessError(
        'suspended',
        'Your Registraria account has been suspended. Please contact the system administrator.'
      );
    default:
      return new AuthAccessError(
        'inactive',
        'Your Registraria account is currently inactive. Please contact the system administrator.'
      );
  }
}

export const UNPROVISIONED_MESSAGE =
  'Your account has not been registered in Registraria. Please contact the system administrator.';

const MAGIC_LINK_EMAIL_KEY = 'registraria.magicLinkEmail';
export const USERNAME_SYNTHETIC_DOMAIN = 'registraria.local';

export function resolveLoginIdentifierToEmail(identifier: string): string {
  const clean = identifier.trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('@')) return normalizeEmail(clean);
  const safeUser = clean.replace(/[^a-z0-9._-]/g, '');
  return safeUser ? `${safeUser}@${USERNAME_SYNTHETIC_DOMAIN}` : '';
}

export async function signInWithGoogle(): Promise<FirebaseUser | null> {
  const auth = requireAuth();
  const provider = requireGoogleProvider();
  try {
    const credential = await signInWithPopup(auth, provider);
    return credential.user;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signInWithUsernamePassword(
  identifier: string,
  password: string
): Promise<FirebaseUser> {
  const auth = requireAuth();
  const authEmail = resolveLoginIdentifierToEmail(identifier);
  if (!authEmail) {
    throw new Error('Please enter a valid username or email address.');
  }
  const credential = await signInWithEmailAndPassword(auth, authEmail, password);
  return credential.user;
}

export async function sendEmailMagicLink(email: string): Promise<void> {
  const auth = requireAuth();
  const normalized = normalizeEmail(email);
  await sendSignInLinkToEmail(auth, normalized, {
    url: `${window.location.origin}/login`,
    handleCodeInApp: true,
  });
  try {
    localStorage.setItem(MAGIC_LINK_EMAIL_KEY, normalized);
  } catch {
    // ignore storage errors
  }
}

export function isMagicLinkCallback(): boolean {
  try {
    const auth = requireAuth();
    return isSignInWithEmailLink(auth, window.location.href);
  } catch {
    return false;
  }
}

export function getSavedMagicLinkEmail(): string {
  try {
    return localStorage.getItem(MAGIC_LINK_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

export async function completeEmailMagicLinkSignIn(
  emailOverride?: string
): Promise<FirebaseUser | null> {
  const auth = requireAuth();
  if (!isSignInWithEmailLink(auth, window.location.href)) return null;
  const email = normalizeEmail(emailOverride || getSavedMagicLinkEmail());
  if (!email) {
    throw new Error('Please enter your email address to complete Magic Link sign-in.');
  }
  const credential = await signInWithEmailLink(auth, email, window.location.href);
  try {
    localStorage.removeItem(MAGIC_LINK_EMAIL_KEY);
  } catch {
    // ignore
  }
  return credential.user;
}

export async function resolveGoogleRedirectResult(): Promise<FirebaseUser | null> {
  const auth = requireAuth();
  const result = await getRedirectResult(auth);
  return result?.user ?? null;
}

export async function signOutUser(): Promise<void> {
  const auth = requireAuth();
  await signOut(auth);
}

export async function verifyAndResolveUserProfile(
  firebaseUser: FirebaseUser
): Promise<UserProfile> {
  const db = requireDb();

  const isGoogleProvider = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
  if (!firebaseUser.email || (isGoogleProvider && !firebaseUser.emailVerified)) {
    throw new AuthAccessError(
      'unverified-email',
      'Your account email address must be verified before signing in to Registraria.'
    );
  }

  const normalized = normalizeEmail(firebaseUser.email);
  const userRef = doc(db, COLLECTIONS.users, firebaseUser.uid);
  const existingSnap = await getDoc(userRef);

  if (existingSnap.exists()) {
    const profile = {
      uid: existingSnap.id,
      ...(existingSnap.data() as Omit<UserProfile, 'uid'>),
    };
    const statusError = getStatusError(profile.status);
    if (statusError) throw statusError;

    try {
      await updateDoc(userRef, {
        lastLoginAt: serverTimestamp(),
        photoURL: profile.photoURL || firebaseUser.photoURL || '',
      });
    } catch {
      // Non-fatal
    }
    return profile;
  }

  const inviteRef = doc(db, COLLECTIONS.userInvites, normalized);
  const profile = await runTransaction(db, async (tx) => {
    const inviteSnap = await tx.get(inviteRef);
    if (!inviteSnap.exists()) {
      throw new AuthAccessError('unprovisioned', UNPROVISIONED_MESSAGE);
    }
    const invite = inviteSnap.data() as Omit<UserInvite, 'id'>;
    if (invite.claimed && invite.claimedByUid && invite.claimedByUid !== firebaseUser.uid) {
      throw new AuthAccessError(
        'invite-already-claimed',
        'This email provisioning record is already linked to another Google account. Please contact the system administrator.'
      );
    }

    const displayName =
      `${invite.firstName} ${invite.lastName}`.trim() ||
      firebaseUser.displayName ||
      invite.email;

    const newProfileData = {
      uid: firebaseUser.uid,
      email: invite.email,
      normalizedEmail: normalized,
      username: invite.username ?? '',
      normalizedUsername: invite.normalizedUsername ?? '',
      firstName: invite.firstName,
      lastName: invite.lastName,
      displayName,
      photoURL: firebaseUser.photoURL ?? '',
      contactNumber: invite.contactNumber ?? '',
      employeeId: invite.employeeId ?? '',
      role: invite.role,
      roleIds: invite.roleIds ?? [],
      roleNames: invite.roleNames ?? [],
      departmentId: invite.primaryDepartmentId || invite.departmentId || '',
      departmentName: invite.primaryDepartmentName || invite.departmentName || '',
      departmentIds: invite.departmentIds ?? (invite.departmentId ? [invite.departmentId] : []),
      departmentNames: invite.departmentNames ?? (invite.departmentName ? [invite.departmentName] : []),
      primaryDepartmentId: invite.primaryDepartmentId || invite.departmentId || '',
      primaryDepartmentName: invite.primaryDepartmentName || invite.departmentName || '',
      permissions: invite.permissions,
      status: invite.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: invite.createdBy,
      updatedBy: invite.updatedBy,
      lastLoginAt: serverTimestamp(),
    };

    tx.set(userRef, newProfileData);
    tx.update(inviteRef, {
      claimed: true,
      claimedByUid: firebaseUser.uid,
      claimedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return newProfileData as unknown as UserProfile;
  });

  const statusError = getStatusError(profile.status);
  if (statusError) throw statusError;
  return profile;
}
