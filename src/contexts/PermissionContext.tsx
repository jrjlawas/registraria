import React, { createContext, useCallback, useContext, useMemo } from 'react';
import type { PermissionAction, PermissionModule } from '@/types';
import { useAuth } from '@/contexts/AuthContext';

interface PermissionContextValue {
  isAdmin: boolean;
  can: (module: PermissionModule, action?: PermissionAction) => boolean;
  canViewModule: (module: PermissionModule) => boolean;
  canAny: (module: PermissionModule, actions: PermissionAction[]) => boolean;
}

const PermissionContext = createContext<PermissionContextValue>({
  isAdmin: false,
  can: () => false,
  canViewModule: () => false,
  canAny: () => false,
});

export const PermissionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userProfile } = useAuth();
  const isAdmin = Boolean(userProfile && userProfile.status === 'Active' && userProfile.role === 'Admin');

  const can = useCallback(
    (module: PermissionModule, action: PermissionAction = 'view'): boolean => {
      if (!userProfile || userProfile.status !== 'Active') return false;
      if (userProfile.role === 'Admin') return true;
      return Boolean(userProfile.permissions?.[module]?.[action]);
    },
    [userProfile]
  );

  const canViewModule = useCallback((module: PermissionModule): boolean => can(module, 'view'), [can]);
  const canAny = useCallback(
    (module: PermissionModule, actions: PermissionAction[]): boolean => actions.some((a) => can(module, a)),
    [can]
  );

  const value = useMemo(() => ({ isAdmin, can, canViewModule, canAny }), [isAdmin, can, canViewModule, canAny]);
  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>;
};

export function usePermissions(): PermissionContextValue {
  return useContext(PermissionContext);
}
