import React, { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

interface ModuleSubnavContextValue {
  /** DOM element directly below the main header where active module submenus are docked. */
  slot: HTMLElement | null;
  /** Whether the window rendering the submenu is currently active and visible. */
  active: boolean;
}

const ModuleSubnavContext = createContext<ModuleSubnavContextValue | null>(null);

export function ModuleSubnavProvider({
  slot,
  active,
  children,
}: {
  slot: HTMLElement | null;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <ModuleSubnavContext.Provider value={{ slot, active }}>
      {children}
    </ModuleSubnavContext.Provider>
  );
}

/**
 * Renders a module submenu bar docked directly underneath the main header bar
 * when its owning MDI window is active. Inactive windows render nothing so their
 * state stays mounted without displaying duplicate bars inside windows.
 */
export function useModuleSubnavPortal(node: React.ReactNode): React.ReactNode {
  const ctx = useContext(ModuleSubnavContext);
  if (!ctx) return node;
  if (!ctx.active || !ctx.slot) return null;
  return createPortal(node, ctx.slot);
}
