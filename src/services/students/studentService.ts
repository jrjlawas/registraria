import {
  addDoc,
  collection,
  doc,
  getDoc,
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
import { COLLECTIONS, INITIAL_STUDENT_STATUSES } from '@/config/constants';
import type { GenderOption, Student, StudentAcademicHistory, StudentStatus, UserProfile } from '@/types';
import { buildFullName, stripUndefined } from '@/utils';
import { logAudit } from '@/services/audit/auditService';

export async function fetchStudentStatuses(onlyActive = false): Promise<StudentStatus[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.studentStatuses), orderBy('displayOrder', 'asc')));
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentStatus, 'id'>) }));
  return onlyActive ? all.filter((s) => s.isActive) : all;
}

export async function seedDefaultStudentStatuses(actor: UserProfile): Promise<void> {
  const db = requireDb();
  const existing = await fetchStudentStatuses(false);
  if (existing.length > 0) return;
  const batch = writeBatch(db);
  for (const item of INITIAL_STUDENT_STATUSES) {
    const newRef = doc(collection(db, COLLECTIONS.studentStatuses));
    batch.set(newRef, { ...item, isActive: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: actor.uid });
  }
  await batch.commit();
  await logAudit({ action: 'SEED_STUDENT_STATUSES', entityType: 'studentStatuses', entityId: 'defaults', entityLabel: 'Default Student Statuses', actor });
}

export async function createStudentStatus(
  input: Omit<StudentStatus, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const batch = writeBatch(db);
  if (input.isDefault) {
    const existing = await fetchStudentStatuses(false);
    for (const s of existing) {
      if (s.isDefault) batch.update(doc(db, COLLECTIONS.studentStatuses, s.id), { isDefault: false });
    }
  }
  const refDoc = doc(collection(db, COLLECTIONS.studentStatuses));
  batch.set(refDoc, { ...input, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: actor.uid });
  await batch.commit();
  await logAudit({ action: 'CREATE_STUDENT_STATUS', entityType: 'studentStatuses', entityId: refDoc.id, entityLabel: input.statusName, actor });
  return refDoc.id;
}

export async function updateStudentStatus(
  id: string,
  input: Partial<Omit<StudentStatus, 'id' | 'createdAt' | 'createdBy'>>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const batch = writeBatch(db);
  if (input.isDefault) {
    const existing = await fetchStudentStatuses(false);
    for (const s of existing) {
      if (s.isDefault && s.id !== id) batch.update(doc(db, COLLECTIONS.studentStatuses, s.id), { isDefault: false });
    }
  }
  batch.update(doc(db, COLLECTIONS.studentStatuses, id), {
    ...stripUndefined(input as Record<string, unknown>),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await logAudit({ action: 'UPDATE_STUDENT_STATUS', entityType: 'studentStatuses', entityId: id, entityLabel: input.statusName, actor });
}

export interface StudentInput {
  studentId: string;
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  gender: GenderOption;
  birthDate: string;
  contactNumber: string;
  email: string;
  programId: string;
  programName: string;
  programCode: string;
  yearLevel: string;
  academicYear: string;
  studentStatusId: string;
  studentStatusName: string;
  remarks?: string;
}

export async function fetchStudents(maxResults = 1000): Promise<Student[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, COLLECTIONS.students), orderBy('lastName', 'asc'), limit(maxResults)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }));
}

export async function fetchStudentsPage(
  pageSize = 250,
  cursor: PageCursor = null
): Promise<PaginatedResult<Student>> {
  return fetchCollectionPage<Student>(
    COLLECTIONS.students,
    [orderBy('lastName', 'asc')],
    pageSize,
    cursor
  );
}

export async function fetchStudentById(docId: string): Promise<Student | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, COLLECTIONS.students, docId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<Student, 'id'>) };
}

export async function findStudentByStudentId(studentId: string): Promise<Student | null> {
  const db = requireDb();
  const normalized = studentId.trim().toUpperCase();
  const snap = await getDocs(query(collection(db, COLLECTIONS.students), where('studentId', '==', normalized), limit(1)));
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...(d.data() as Omit<Student, 'id'>) };
}

export async function createStudent(input: StudentInput, actor: UserProfile): Promise<string> {
  const db = requireDb();
  const normalizedId = input.studentId.trim().toUpperCase();
  if (!normalizedId) throw new Error('Student ID is required.');
  const dup = await findStudentByStudentId(normalizedId);
  if (dup) throw new Error(`A student with Student ID "${normalizedId}" already exists (${dup.fullName}).`);

  const fullName = buildFullName(input.firstName, input.middleName, input.lastName, input.suffix);
  const studentRef = await addDoc(collection(db, COLLECTIONS.students), {
    studentId: normalizedId,
    firstName: input.firstName.trim(),
    middleName: input.middleName.trim(),
    lastName: input.lastName.trim(),
    suffix: input.suffix.trim(),
    fullName,
    gender: input.gender,
    birthDate: input.birthDate,
    contactNumber: input.contactNumber.trim(),
    email: input.email.trim(),
    programId: input.programId,
    programName: input.programName,
    programCode: input.programCode,
    yearLevel: input.yearLevel,
    academicYear: input.academicYear,
    studentStatusId: input.studentStatusId,
    studentStatusName: input.studentStatusName,
    remarks: input.remarks?.trim() ?? '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
    updatedBy: actor.uid,
  });

  await addDoc(collection(db, COLLECTIONS.studentAcademicHistory), {
    studentDocId: studentRef.id,
    studentId: normalizedId,
    programId: input.programId,
    programName: input.programName,
    yearLevel: input.yearLevel,
    academicYear: input.academicYear,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    remarks: 'Initial academic record created',
    createdAt: serverTimestamp(),
    createdBy: actor.uid,
  });

  await logAudit({ action: 'CREATE_STUDENT', entityType: 'students', entityId: studentRef.id, entityLabel: `${normalizedId} - ${fullName}`, actor });
  return studentRef.id;
}

export async function updateStudent(
  docId: string,
  input: StudentInput,
  previous: Student,
  actor: UserProfile,
  recordHistoryRemark?: string
): Promise<void> {
  const db = requireDb();
  const normalizedId = input.studentId.trim().toUpperCase();
  if (normalizedId !== previous.studentId) {
    const dup = await findStudentByStudentId(normalizedId);
    if (dup && dup.id !== docId) {
      throw new Error(`A student with Student ID "${normalizedId}" already exists (${dup.fullName}).`);
    }
  }
  const fullName = buildFullName(input.firstName, input.middleName, input.lastName, input.suffix);
  await updateDoc(doc(db, COLLECTIONS.students, docId), {
    studentId: normalizedId,
    firstName: input.firstName.trim(),
    middleName: input.middleName.trim(),
    lastName: input.lastName.trim(),
    suffix: input.suffix.trim(),
    fullName,
    gender: input.gender,
    birthDate: input.birthDate,
    contactNumber: input.contactNumber.trim(),
    email: input.email.trim(),
    programId: input.programId,
    programName: input.programName,
    programCode: input.programCode,
    yearLevel: input.yearLevel,
    academicYear: input.academicYear,
    studentStatusId: input.studentStatusId,
    studentStatusName: input.studentStatusName,
    remarks: input.remarks?.trim() ?? '',
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });

  if (
    previous.programId !== input.programId ||
    previous.yearLevel !== input.yearLevel ||
    previous.academicYear !== input.academicYear
  ) {
    await addDoc(collection(db, COLLECTIONS.studentAcademicHistory), {
      studentDocId: docId,
      studentId: normalizedId,
      programId: input.programId,
      programName: input.programName,
      yearLevel: input.yearLevel,
      academicYear: input.academicYear,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      remarks: recordHistoryRemark?.trim() || `Updated from ${previous.programName} (${previous.yearLevel}, ${previous.academicYear})`,
      createdAt: serverTimestamp(),
      createdBy: actor.uid,
    });
  }
  await logAudit({ action: 'UPDATE_STUDENT', entityType: 'students', entityId: docId, entityLabel: `${normalizedId} - ${fullName}`, actor });
}

export async function fetchStudentAcademicHistory(studentDocId: string): Promise<StudentAcademicHistory[]> {
  const db = requireDb();
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.studentAcademicHistory), where('studentDocId', '==', studentDocId), orderBy('createdAt', 'desc'))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentAcademicHistory, 'id'>) }));
}

export async function addStudentAcademicHistory(
  input: Omit<StudentAcademicHistory, 'id' | 'createdAt' | 'createdBy'>,
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const refDoc = await addDoc(collection(db, COLLECTIONS.studentAcademicHistory), {
    ...input,
    createdAt: serverTimestamp(),
    createdBy: actor.uid,
  });
  await logAudit({ action: 'ADD_ACADEMIC_HISTORY', entityType: 'studentAcademicHistory', entityId: refDoc.id, entityLabel: `${input.studentId} - ${input.academicYear}`, actor });
  return refDoc.id;
}
