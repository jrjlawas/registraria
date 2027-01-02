import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { requireDb, requireStorage } from '@/services/firebase/config';
import { COLLECTIONS, DEFAULT_SCHOOL_SETTINGS } from '@/config/constants';
import type { Department, Program, SchoolSettings, UserProfile } from '@/types';
import { logAudit } from '@/services/audit/auditService';
import { stripUndefined } from '@/utils';

const SCHOOL_PROFILE_DOC_ID = 'schoolProfile';
const MAX_IMAGE_SIZE_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

export async function fetchSchoolSettings(): Promise<SchoolSettings> {
  const db = requireDb();
  const snap = await getDoc(doc(db, COLLECTIONS.systemSettings, SCHOOL_PROFILE_DOC_ID));
  if (!snap.exists()) return DEFAULT_SCHOOL_SETTINGS;
  return { ...DEFAULT_SCHOOL_SETTINGS, ...(snap.data() as Partial<SchoolSettings>) };
}

export function subscribeSchoolSettings(
  onData: (settings: SchoolSettings) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, COLLECTIONS.systemSettings, SCHOOL_PROFILE_DOC_ID),
    (snap) => {
      if (!snap.exists()) onData(DEFAULT_SCHOOL_SETTINGS);
      else onData({ ...DEFAULT_SCHOOL_SETTINGS, ...(snap.data() as Partial<SchoolSettings>) });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function saveSchoolSettings(
  updates: Partial<SchoolSettings>,
  actor: UserProfile,
  previous?: SchoolSettings
): Promise<void> {
  const db = requireDb();
  await setDoc(
    doc(db, COLLECTIONS.systemSettings, SCHOOL_PROFILE_DOC_ID),
    stripUndefined({
      ...DEFAULT_SCHOOL_SETTINGS,
      ...(previous ?? {}),
      ...updates,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    }),
    { merge: true }
  );
  await logAudit({
    action: 'UPDATE_SCHOOL_SETTINGS',
    entityType: 'systemSettings',
    entityId: SCHOOL_PROFILE_DOC_ID,
    entityLabel: updates.schoolName ?? previous?.schoolName ?? 'School Profile',
    actor,
  });
}

export async function uploadBrandingImage(
  file: File,
  kind: 'logo' | 'secondaryLogo' | 'loginBackground'
): Promise<{ url: string; storagePath: string }> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Only PNG, JPEG, WebP, or SVG image files are allowed.');
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error('Image file size must not exceed 3 MB.');
  }
  const storage = requireStorage();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `branding/${kind}/${Date.now()}_${safeName}`;
  const fileRef = ref(storage, storagePath);
  await uploadBytes(fileRef, file, { contentType: file.type });
  const url = await getDownloadURL(fileRef);
  return { url, storagePath };
}

export async function removeBrandingImage(storagePath: string): Promise<void> {
  if (!storagePath) return;
  const storage = requireStorage();
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    if ((err as { code?: string })?.code !== 'storage/object-not-found') throw err;
  }
}

export async function fetchDepartments(onlyActive = false): Promise<Department[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.departments), orderBy('departmentName', 'asc')));
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Department, 'id'>) }));
  return onlyActive ? all.filter((item) => item.isActive) : all;
}

export async function createDepartment(
  input: Omit<Department, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const refDoc = await addDoc(collection(db, COLLECTIONS.departments), {
    ...input,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
  });
  await logAudit({ action: 'CREATE_DEPARTMENT', entityType: 'departments', entityId: refDoc.id, entityLabel: input.departmentName, actor });
  return refDoc.id;
}

export async function updateDepartment(
  id: string,
  input: Partial<Omit<Department, 'id' | 'createdAt' | 'createdBy'>>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.departments, id), {
    ...stripUndefined(input as Record<string, unknown>),
    updatedAt: serverTimestamp(),
  });
  await logAudit({ action: 'UPDATE_DEPARTMENT', entityType: 'departments', entityId: id, entityLabel: input.departmentName, actor });
}

export async function deleteDepartment(id: string, name: string, actor: UserProfile): Promise<void> {
  const db = requireDb();
  const [userRefSnap, userArrSnap, reqSnap] = await Promise.all([
    getDocs(query(collection(db, COLLECTIONS.users), where('departmentId', '==', id), limit(1))),
    getDocs(query(collection(db, COLLECTIONS.users), where('departmentIds', 'array-contains', id), limit(1))),
    getDocs(query(collection(db, COLLECTIONS.documentRequests), where('assignedDepartmentId', '==', id), limit(1))),
  ]);
  if (!userRefSnap.empty || !userArrSnap.empty || !reqSnap.empty) {
    throw new Error(
      `Department "${name}" cannot be deleted because it is referenced by users or document requests. Deactivate it instead.`
    );
  }
  await deleteDoc(doc(db, COLLECTIONS.departments, id));
  await logAudit({ action: 'DELETE_DEPARTMENT', entityType: 'departments', entityId: id, entityLabel: name, actor });
}

export async function syncDepartmentUsers(
  deptId: string,
  deptName: string,
  selectedUserIds: string[],
  allUsers: UserProfile[],
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const batch = writeBatch(db);
  const selectedSet = new Set(selectedUserIds);
  let changed = 0;

  for (const u of allUsers) {
    const currentIds = new Set<string>([
      ...(u.departmentIds ?? []),
      ...(u.departmentId ? [u.departmentId] : []),
    ]);
    const wasAssigned = currentIds.has(deptId);
    const shouldBeAssigned = selectedSet.has(u.uid);
    if (wasAssigned === shouldBeAssigned) continue;

    if (shouldBeAssigned) currentIds.add(deptId);
    else currentIds.delete(deptId);

    const nextIds = Array.from(currentIds);
    const nextNames = nextIds.map((id) => (id === deptId ? deptName : '')).filter(Boolean);
    const nextPrimaryId =
      u.primaryDepartmentId && currentIds.has(u.primaryDepartmentId)
        ? u.primaryDepartmentId
        : nextIds[0] ?? '';

    batch.update(doc(db, COLLECTIONS.users, u.uid), {
      departmentIds: nextIds,
      departmentId: nextPrimaryId,
      primaryDepartmentId: nextPrimaryId,
      ...(nextNames.length > 0 ? { departmentNames: nextNames } : {}),
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    changed++;
  }

  if (changed > 0) {
    await batch.commit();
    await logAudit({
      action: 'DEPARTMENT_ASSIGNMENT_CHANGED',
      entityType: 'departments',
      entityId: deptId,
      entityLabel: `${deptName} (${changed} user(s) updated)`,
      actor,
    });
  }
}

export async function fetchPrograms(onlyActive = false): Promise<Program[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.programs), orderBy('programName', 'asc')));
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Program, 'id'>) }));
  return onlyActive ? all.filter((item) => item.isActive) : all;
}

export async function createProgram(
  input: Omit<Program, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const refDoc = await addDoc(collection(db, COLLECTIONS.programs), {
    ...stripUndefined(input as Record<string, unknown>),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
  });
  await logAudit({ action: 'CREATE_PROGRAM', entityType: 'programs', entityId: refDoc.id, entityLabel: `${input.programCode} - ${input.programName}`, actor });
  return refDoc.id;
}

export async function updateProgram(
  id: string,
  input: Partial<Omit<Program, 'id' | 'createdAt' | 'createdBy'>>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.programs, id), {
    ...stripUndefined(input as Record<string, unknown>),
    updatedAt: serverTimestamp(),
  });
  await logAudit({ action: 'UPDATE_PROGRAM', entityType: 'programs', entityId: id, entityLabel: input.programName, actor });
}
