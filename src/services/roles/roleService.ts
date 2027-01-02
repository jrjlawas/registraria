import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { requireDb } from '@/services/firebase/config';
import {
  buildDefaultStaffPermissions,
  buildFullAdminPermissions,
  COLLECTIONS,
  PERMISSION_MODULES,
} from '@/config/constants';
import type {
  CommunicationPermissions,
  DataAccessScope,
  PermissionModule,
  RoleDefinition,
  UserPermissions,
  UserProfile,
} from '@/types';
import { logAudit } from '@/services/audit/auditService';
import { stripUndefined } from '@/utils';

export const DEFAULT_COMMUNICATION_PERMS: CommunicationPermissions = {
  canCreateConversation: true,
  canCreateGroup: false,
  canAddParticipants: false,
  canManageGroup: false,
  canEditMessages: true,
  canDeleteMessages: false,
  canAccessDepartmentChat: true,
  canAccessRequestChat: true,
};

export const ADMIN_COMMUNICATION_PERMS: CommunicationPermissions = {
  canCreateConversation: true,
  canCreateGroup: true,
  canAddParticipants: true,
  canManageGroup: true,
  canEditMessages: true,
  canDeleteMessages: true,
  canAccessDepartmentChat: true,
  canAccessRequestChat: true,
};

export async function fetchRoles(onlyActive = false): Promise<RoleDefinition[]> {
  const db = requireDb();
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.roles), orderBy('roleName', 'asc'))
  );
  const all = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<RoleDefinition, 'id'>),
  }));
  return onlyActive ? all.filter((r) => r.isActive) : all;
}

export function subscribeRoles(
  onData: (roles: RoleDefinition[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    query(collection(db, COLLECTIONS.roles), orderBy('roleName', 'asc')),
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RoleDefinition, 'id'>),
        }))
      );
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function createRole(
  input: Omit<RoleDefinition, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  actor: UserProfile
): Promise<string> {
  const db = requireDb();
  const docRef = await addDoc(collection(db, COLLECTIONS.roles), {
    ...stripUndefined(input as unknown as Record<string, unknown>),
    roleCode: input.roleCode.trim().toUpperCase(),
    roleName: input.roleName.trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
  });
  await logAudit({
    action: 'ROLE_CREATED',
    entityType: 'roles',
    entityId: docRef.id,
    entityLabel: input.roleName,
    actor,
  });
  return docRef.id;
}

export async function updateRole(
  id: string,
  input: Partial<Omit<RoleDefinition, 'id' | 'createdAt' | 'createdBy'>>,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, COLLECTIONS.roles, id), {
    ...stripUndefined(input as unknown as Record<string, unknown>),
    ...(input.roleCode ? { roleCode: input.roleCode.trim().toUpperCase() } : {}),
    ...(input.roleName ? { roleName: input.roleName.trim() } : {}),
    updatedAt: serverTimestamp(),
  });
  await logAudit({
    action: 'ROLE_UPDATED',
    entityType: 'roles',
    entityId: id,
    entityLabel: input.roleName,
    actor,
  });
}

export async function duplicateRole(
  source: RoleDefinition,
  actor: UserProfile
): Promise<string> {
  return createRole(
    {
      roleName: `${source.roleName} (Copy)`,
      roleCode: `${source.roleCode}_COPY`,
      description: source.description,
      isSystemAdmin: false,
      isActive: true,
      permissions: JSON.parse(JSON.stringify(source.permissions || {})),
      dataScopes: JSON.parse(JSON.stringify(source.dataScopes || {})),
      communicationPermissions: {
        ...DEFAULT_COMMUNICATION_PERMS,
        ...(source.communicationPermissions || {}),
      },
    },
    actor
  );
}

export async function deleteRole(
  role: RoleDefinition,
  actor: UserProfile
): Promise<void> {
  const db = requireDb();
  const assignedUsersSnap = await getDocs(
    query(
      collection(db, COLLECTIONS.users),
      where('roleIds', 'array-contains', role.id),
      limit(1)
    )
  );
  if (!assignedUsersSnap.empty) {
    throw new Error(
      `Role "${role.roleName}" cannot be deleted because it is currently assigned to one or more users.`
    );
  }
  await deleteDoc(doc(db, COLLECTIONS.roles, role.id));
  await logAudit({
    action: 'ROLE_DELETED',
    entityType: 'roles',
    entityId: role.id,
    entityLabel: role.roleName,
    actor,
  });
}

export async function seedDefaultRoles(actor: UserProfile): Promise<void> {
  const db = requireDb();
  const existing = await fetchRoles(false);
  if (existing.length > 0) return;

  const globalScopes: Partial<Record<PermissionModule, DataAccessScope>> = {};
  const deptScopes: Partial<Record<PermissionModule, DataAccessScope>> = {};
  const assignedScopes: Partial<Record<PermissionModule, DataAccessScope>> = {};
  for (const mod of PERMISSION_MODULES) {
    globalScopes[mod.key] = 'Global';
    deptScopes[mod.key] = 'Assigned Departments';
    assignedScopes[mod.key] = 'Assigned Records Only';
  }

  const defaults: Array<
    Omit<RoleDefinition, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
  > = [
    {
      roleName: 'System Administrator',
      roleCode: 'SYS_ADMIN',
      description: 'Full institutional system administration and RBAC configuration.',
      isSystemAdmin: true,
      isActive: true,
      permissions: buildFullAdminPermissions(),
      dataScopes: globalScopes,
      communicationPermissions: ADMIN_COMMUNICATION_PERMS,
    },
    {
      roleName: 'Registrar',
      roleCode: 'REGISTRAR',
      description: 'Oversees all student records, document requests, workflows, and approvals.',
      isSystemAdmin: false,
      isActive: true,
      permissions: {
        ...buildFullAdminPermissions(),
        users: { view: true },
        roles: { view: true },
        settings: { view: true },
      },
      dataScopes: globalScopes,
      communicationPermissions: ADMIN_COMMUNICATION_PERMS,
    },
    {
      roleName: 'Assistant Registrar',
      roleCode: 'ASST_REGISTRAR',
      description: 'Coordinates document requests, approvals, and departmental operations.',
      isSystemAdmin: false,
      isActive: true,
      permissions: {
        dashboard: { view: true },
        students: { view: true, create: true, edit: true, print: true, export: true },
        documentRequests: { view: true, create: true, edit: true, assign: true, reassign: true, approve: true, reject: true, returnForCorrection: true, process: true, release: true, print: true, export: true },
        approvalInbox: { view: true, approve: true, reject: true, returnForCorrection: true, verify: true, process: true },
        requirements: { view: true, verify: true, print: true },
        tasks: { view: true, create: true, edit: true, assign: true, reassign: true },
        documentRepository: { view: true, create: true, edit: true },
        physicalRecords: { view: true, create: true, edit: true },
        communication: { view: true, create: true, edit: true },
        reports: { view: true, export: true, print: true },
      },
      dataScopes: globalScopes,
      communicationPermissions: { ...DEFAULT_COMMUNICATION_PERMS, canCreateGroup: true, canAddParticipants: true },
    },
    {
      roleName: 'Records Officer',
      roleCode: 'RECORDS_OFFICER',
      description: 'Manages student master records, document repository, and physical archives.',
      isSystemAdmin: false,
      isActive: true,
      permissions: {
        dashboard: { view: true },
        students: { view: true, create: true, edit: true, print: true, export: true, import: true },
        documentRepository: { view: true, create: true, edit: true, print: true, export: true },
        physicalRecords: { view: true, create: true, edit: true, configure: true, export: true },
        communication: { view: true, create: true, edit: true },
      },
      dataScopes: globalScopes,
      communicationPermissions: DEFAULT_COMMUNICATION_PERMS,
    },
    {
      roleName: 'Document Processor',
      roleCode: 'DOC_PROCESSOR',
      description: 'Processes assigned document requests and verifies requirements without final approval/release.',
      isSystemAdmin: false,
      isActive: true,
      permissions: {
        dashboard: { view: true },
        students: { view: true, print: true },
        documentRequests: { view: true, create: true, edit: true, process: true, print: true },
        approvalInbox: { view: true, verify: true, process: true },
        requirements: { view: true, verify: true, print: true },
        tasks: { view: true, edit: true },
        communication: { view: true, create: true, edit: true },
      },
      dataScopes: deptScopes,
      communicationPermissions: DEFAULT_COMMUNICATION_PERMS,
    },
    {
      roleName: 'Department Head',
      roleCode: 'DEPT_HEAD',
      description: 'Reviews and approves requests routed to their assigned departments.',
      isSystemAdmin: false,
      isActive: true,
      permissions: {
        dashboard: { view: true },
        students: { view: true },
        documentRequests: { view: true, approve: true, reject: true, returnForCorrection: true, assign: true },
        approvalInbox: { view: true, approve: true, reject: true, returnForCorrection: true, verify: true },
        tasks: { view: true, create: true, edit: true, assign: true },
        communication: { view: true, create: true, edit: true },
        reports: { view: true, export: true, print: true },
      },
      dataScopes: deptScopes,
      communicationPermissions: { ...DEFAULT_COMMUNICATION_PERMS, canCreateGroup: true, canAddParticipants: true },
    },
    {
      roleName: 'Approving Officer',
      roleCode: 'APPROVING_OFFICER',
      description: 'Approves, rejects, or returns assigned workflow approval steps.',
      isSystemAdmin: false,
      isActive: true,
      permissions: {
        dashboard: { view: true },
        documentRequests: { view: true, approve: true, reject: true, returnForCorrection: true },
        approvalInbox: { view: true, approve: true, reject: true, returnForCorrection: true },
        communication: { view: true, create: true, edit: true },
      },
      dataScopes: assignedScopes,
      communicationPermissions: DEFAULT_COMMUNICATION_PERMS,
    },
    {
      roleName: 'Registrar Staff',
      roleCode: 'REGISTRAR_STAFF',
      description: 'General registrar front-desk and request intake staff.',
      isSystemAdmin: false,
      isActive: true,
      permissions: {
        ...buildDefaultStaffPermissions(),
        approvalInbox: { view: true, verify: true },
        communication: { view: true, create: true, edit: true },
      },
      dataScopes: deptScopes,
      communicationPermissions: DEFAULT_COMMUNICATION_PERMS,
    },
    {
      roleName: 'General Staff',
      roleCode: 'GENERAL_STAFF',
      description: 'Limited read-only access to assigned tasks and communication.',
      isSystemAdmin: false,
      isActive: true,
      permissions: {
        dashboard: { view: true },
        tasks: { view: true, edit: true },
        communication: { view: true, create: true, edit: true },
      },
      dataScopes: assignedScopes,
      communicationPermissions: DEFAULT_COMMUNICATION_PERMS,
    },
  ];

  const batch = writeBatch(db);
  for (const r of defaults) {
    const refDoc = doc(collection(db, COLLECTIONS.roles));
    batch.set(refDoc, {
      ...r,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actor.uid,
    });
  }
  await batch.commit();

  await logAudit({
    action: 'SEED_DEFAULT_ROLES',
    entityType: 'roles',
    entityId: 'defaults',
    entityLabel: `${defaults.length} default RBAC roles`,
    actor,
  });
}

export function mergePermissions(list: UserPermissions[]): UserPermissions {
  const merged: UserPermissions = {};
  for (const perms of list) {
    if (!perms) continue;
    for (const [modKey, actions] of Object.entries(perms)) {
      const mod = modKey as PermissionModule;
      if (!merged[mod]) merged[mod] = {};
      if (!actions) continue;
      for (const [actKey, allowed] of Object.entries(actions)) {
        if (allowed) {
          (merged[mod] as Record<string, boolean>)[actKey] = true;
        }
      }
    }
  }
  return merged;
}
