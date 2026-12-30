import React, { useEffect, useRef, useState } from 'react';
import { useModuleSubnavPortal } from '../ModuleSubnavContext';

export interface ModuleMenuItem {
  code: string;
  label: string;
}

export interface ModuleMenuTab {
  key: string;
  label: string;
  icon: React.ReactNode;
  items?: ModuleMenuItem[];
  alignRight?: boolean;
}

export function ModuleTopNav({
  tabs,
  activeGroup,
  activeCode,
  onSelect,
}: {
  tabs: ModuleMenuTab[];
  activeGroup: string;
  activeCode: string;
  onSelect: (group: string, code: string, label: string) => void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenKey(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const bar = (
    <div
      ref={navRef}
      className="bg-[#F6F9FC] border-b border-[#9CB2CC] px-2 sm:px-3.5 h-[36px] flex items-center justify-between gap-1 text-[11px] sm:text-[12px] text-[#354E68] relative z-50 shrink-0 shadow-[0_1px_2px_rgba(15,36,56,0.06)] overflow-x-auto sm:overflow-visible"
    >
      {tabs.map((tab) => {
        const isActive = activeGroup === tab.key;
        const isOpen = openKey === tab.key;

        if (!tab.items || tab.items.length === 0) {
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setOpenKey(null);
                onSelect(tab.key, tab.key, tab.label);
              }}
              className={`h-[36px] px-2.5 inline-flex items-center gap-1.5 cursor-pointer hover:text-[#0F2438] hover:bg-[#E8F1FA] whitespace-nowrap transition-colors shrink-0 border-b-2 ${
                isActive
                  ? 'font-bold text-[#0F2438] bg-white border-[#F26522]'
                  : 'border-transparent'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        }

        return (
          <div key={tab.key} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenKey((cur) => (cur === tab.key ? null : tab.key))}
              className={`h-[36px] px-2.5 inline-flex items-center gap-1.5 cursor-pointer hover:text-[#0F2438] hover:bg-[#E8F1FA] whitespace-nowrap transition-colors border-b-2 ${
                isActive || isOpen
                  ? 'font-bold text-[#0F2438] bg-white border-[#F26522]'
                  : 'border-transparent'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>

            {isOpen && (
              <div
                className={`absolute top-full ${
                  tab.alignRight ? 'right-0' : 'left-0'
                } min-w-[220px] max-w-[290px] max-h-[70vh] overflow-y-auto brudam-scroll bg-white border border-[#8FA6C2] rounded-[2px] shadow-xl py-1 z-50`}
              >
                {tab.items.map((item) => {
                  const selected = isActive && activeCode === item.code;
                  return (
                    <button
                      key={`${tab.key}-${item.code}`}
                      type="button"
                      onClick={() => {
                        setOpenKey(null);
                        onSelect(tab.key, item.code, item.label);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-[12px] cursor-pointer transition-colors leading-snug ${
                        selected
                          ? 'bg-[#EAF2FA] text-[#0F2438] font-bold'
                          : 'text-[#354E68] hover:bg-[#F3F8FD] hover:text-[#0F2438]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return <>{useModuleSubnavPortal(bar)}</>;
}
