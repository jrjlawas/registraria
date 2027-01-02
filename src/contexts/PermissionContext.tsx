import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  CommunicationPermissions,
  DataAccessScope,
  PermissionAction,
  PermissionModule,
  RoleDefinition,
} from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { isFirebaseConfigured } from '@/services/firebase/config';
import {
  ADMIN_COMMUNICATION_PERMS,
  DEFAULT_COMMUNICATION_PERMS,
  mergePermissions,
  subscribeRoles,
} from '@/services/roles/roleService';
import { buildFullAdminPermissions } from '@/config/constants';

const SCOPE_RANK: Record<DataAccessScope, number> = {
  Global: 4,
  'Assigned Departments': 3,
  'Assigned Records Only': 2,
  Restricted: 1,
};

interface PermissionContextValue {
  isAdmin: boolean;
  assignedRoles: RoleDefinition[];
  userDepartmentIds: string[];
  primaryDepartmentId: string;
  communicationPermissions: CommunicationPermissions;
  can: (module: PermissionModule, action?: PermissionAction) => boolean;
  canViewModule: (module: PermissionModule) => boolean;
  canAny: (module: PermissionModule, actions: PermissionAction[]) => boolean;
  getScope: (module: PermissionModule) => DataAccessScope;
}

const PermissionContext = createContext<PermissionContextValue>({
  isAdmin: false,
  assignedRoles: [],
  userDepartmentIds: [],
  primaryDepartmentId: '',
  communicationPermissions: DEFAULT_COMMUNICATION_PERMS,
  can: () => false,
  canViewModule: () => false,
  canAny: () => false,
  getScope: () => 'Restricted',
});

export const PermissionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userProfile } = useAuth();
  const [allRoles, setAllRoles] = useState<RoleDefinition[]>([]);

  useEffect(() => {
    if (!isFirebaseConfigured || !userProfile || userProfile.status !== 'Active') {
      setAllRoles([]);
      return;
    }
    const unsub = subscribeRoles(
      (roles) => setAllRoles(roles.filter((r) => r.isActive)),
      () => setAllRoles([])
    );
    return () => unsub();
  }, [userProfile?.uid, userProfile?.status]);

  const assignedRoles = useMemo(() => {
    if (!userProfile || !userProfile.roleIds || userProfile.roleIds.length === 0) {
      return [];
    }
    const idSet = new Set(userProfile.roleIds);
    return allRoles.filter((r) => idSet.has(r.id));
  }, [allRoles, userProfile]);

  const isAdmin = Boolean(
    userProfile &&
      userProfile.status === 'Active' &&
      (userProfile.role === 'Admin' || assignedRoles.some((r) => r.isSystemAdmin))
  );

  const effectivePermissions = useMemo(() => {
    if (!userProfile || userProfile.status !== 'Active') return {};
    if (isAdmin) return buildFullAdminPermissions();
    const rolePermSets = assignedRoles.map((r) => r.permissions || {});
    return mergePermissions([...rolePermSets, userProfile.permissions || {}]);
  }, [userProfile, isAdmin, assignedRoles]);

  const communicationPermissions = useMemo<CommunicationPermissions>(() => {
    if (!userProfile || userProfile.status !== 'Active') {
      return DEFAULT_COMMUNICATION_PERMS;
    }
    if (isAdmin) return ADMIN_COMMUNICATION_PERMS;
    if (assignedRoles.length === 0) return DEFAULT_COMMUNICATION_PERMS;

    return assignedRoles.reduce<CommunicationPermissions>(
      (acc, r) => {
        const cp = r.communicationPermissions;
        if (!cp) return acc;
        return {
          canCreateConversation: acc.canCreateConversation || cp.canCreateConversation,
          canCreateGroup: acc.canCreateGroup || cp.canCreateGroup,
          canAddParticipants: acc.canAddParticipants || cp.canAddParticipants,
          canManageGroup: acc.canManageGroup || cp.canManageGroup,
          canEditMessages: acc.canEditMessages || cp.canEditMessages,
          canDeleteMessages: acc.canDeleteMessages || cp.canDeleteMessages,
          canAccessDepartmentChat: acc.canAccessDepartmentChat || cp.canAccessDepartmentChat,
          canAccessRequestChat: acc.canAccessRequestChat || cp.canAccessRequestChat,
        };
      },
      {
        canCreateConversation: false,
        canCreateGroup: false,
        canAddParticipants: false,
        canManageGroup: false,
        canEditMessages: false,
        canDeleteMessages: false,
        canAccessDepartmentChat: false,
        canAccessRequestChat: false,
      }
    );
  }, [userProfile, isAdmin, assignedRoles]);

  const userDepartmentIds = useMemo(() => {
    if (!userProfile) return [];
    const set = new Set<string>();
    if (userProfile.departmentId) set.add(userProfile.departmentId);
    if (userProfile.primaryDepartmentId) set.add(userProfile.primaryDepartmentId);
    (userProfile.departmentIds ?? []).forEach((id) => {
      if (id) set.add(id);
    });
    return Array.from(set);
  }, [userProfile]);

  const primaryDepartmentId =
    userProfile?.primaryDepartmentId || userProfile?.departmentId || userDepartmentIds[0] || '';

  const can = useCallback(
    (module: PermissionModule, action: PermissionAction = 'view'): boolean => {
      if (!userProfile || userProfile.status !== 'Active') return false;
      if (isAdmin) return true;
      return Boolean(effectivePermissions?.[module]?.[action]);
    },
    [userProfile, isAdmin, effectivePermissions]
  );

  const canViewModule = useCallback(
    (module: PermissionModule): boolean => can(module, 'view'),
    [can]
  );

  const canAny = useCallback(
    (module: PermissionModule, actions: PermissionAction[]): boolean =>
      actions.some((a) => can(module, a)),
    [can]
  );

  const getScope = useCallback(
    (module: PermissionModule): DataAccessScope => {
      if (!userProfile || userProfile.status !== 'Active') return 'Restricted';
      if (isAdmin) return 'Global';
      if (assignedRoles.length === 0) return 'Global';
      let best: DataAccessScope = 'Restricted';
      for (const role of assignedRoles) {
        const s = role.dataScopes?.[module];
        if (s && SCOPE_RANK[s] > SCOPE_RANK[best]) {
          best = s;
        }
      }
      return best;
    },
    [userProfile, isAdmin, assignedRoles]
  );

  const value = useMemo<PermissionContextValue>(
    () => ({
      isAdmin,
      assignedRoles,
      userDepartmentIds,
      primaryDepartmentId,
      communicationPermissions,
      can,
      canViewModule,
      canAny,
      getScope,
    }),
    [
      isAdmin,
      assignedRoles,
      userDepartmentIds,
      primaryDepartmentId,
      communicationPermissions,
      can,
      canViewModule,
      canAny,
      getScope,
    ]
  );

  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  );
};

export function usePermissions(): PermissionContextValue {
  return useContext(PermissionContext);
}
