import React, { createContext, useContext, useMemo } from 'react';
import { getEffectiveScreens, isSubAreaAllowed } from '../lib/permissions';
import { AppUser, ScreenCode } from '../lib/types';

interface PermissionsContextValue {
  profile: AppUser | null;
  isWorkspaceOwner: boolean;
  effectiveScreens: ScreenCode[];
  canAccessScreen: (code: ScreenCode) => boolean;
  canAccessSubArea: (screenCode: ScreenCode, subKey: string) => boolean;
}

const defaultValue: PermissionsContextValue = {
  profile: null,
  isWorkspaceOwner: true,
  effectiveScreens: [],
  canAccessScreen: () => true,
  canAccessSubArea: () => true,
};

const PermissionsContext = createContext<PermissionsContextValue>(defaultValue);

export function PermissionsProvider({
  profile,
  isWorkspaceOwner,
  children,
}: {
  profile: AppUser | null;
  isWorkspaceOwner: boolean;
  children: React.ReactNode;
}) {
  const value = useMemo<PermissionsContextValue>(() => {
    const effectiveScreens = getEffectiveScreens(profile, isWorkspaceOwner);
    const effectiveSet = new Set<ScreenCode>(effectiveScreens);
    return {
      profile,
      isWorkspaceOwner,
      effectiveScreens,
      canAccessScreen: (code: ScreenCode) => isWorkspaceOwner || effectiveSet.has(code),
      canAccessSubArea: (screenCode: ScreenCode, subKey: string) =>
        isSubAreaAllowed(profile, isWorkspaceOwner, screenCode, subKey),
    };
  }, [profile, isWorkspaceOwner]);

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function usePermissions(): PermissionsContextValue {
  return useContext(PermissionsContext);
}
