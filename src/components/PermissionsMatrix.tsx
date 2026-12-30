import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Lock, Search } from 'lucide-react';
import {
  countAllowedSubAreas,
  getScreenPermissionState,
  getSubAreasForScreen,
  getSubAreaPermissionState,
  PermissionState,
  setAllSubAreasInDraft,
  setOnlySubAreaInDraft,
  toggleScreenInDraft,
  toggleSubAreaInDraft,
} from '../lib/permissions';
import { SCREEN_MODULES, SCREENS } from '../lib/tmsUtils';
import { AppUserRole, ScreenCode } from '../lib/types';

interface PermissionsMatrixProps {
  cargo: AppUserRole;
  extras: string[];
  blocked: string[];
  onChange: (nextExtras: string[], nextBlocked: string[]) => void;
  maxHeightClass?: string;
}

const STATE_BOX_CLS: Record<PermissionState, string> = {
  role: 'bg-[#E8F1FC] border-[#7EA5D1] text-[#0F2438] hover:bg-[#DCE9F8]',
  extra: 'bg-emerald-50 border-emerald-500 text-emerald-950 hover:bg-emerald-100',
  blocked: 'bg-red-50 border-red-300 text-red-900 hover:bg-red-100',
  none: 'bg-slate-50 border-slate-300 text-slate-500 hover:bg-slate-100',
};

const STATE_BADGE_CLS: Record<PermissionState, string> = {
  role: 'text-[#1565C0]',
  extra: 'text-emerald-700',
  blocked: 'text-red-700',
  none: 'text-slate-400',
};

const STATE_LABEL: Record<PermissionState, string> = {
  role: 'Padrão',
  extra: '+Extra',
  blocked: '-Bloq.',
  none: 'Sem acesso',
};

/**
 * Matriz única e reutilizável de permissões por módulo, tela e área interna (subárea).
 * Utilizada em Sistema -> Usuários, Incluir Usuário e Cadastro -> Funcionários.
 */
export function PermissionsMatrix({
  cargo,
  extras,
  blocked,
  onChange,
  maxHeightClass = 'max-h-[54vh]',
}: PermissionsMatrixProps) {
  const [search, setSearch] = useState('');
  const [expandedScreens, setExpandedScreens] = useState<Record<string, boolean>>({
    '210': true,
    '400': true,
  });

  const normalizedQuery = search.trim().toLowerCase();

  const toggleExpand = (code: ScreenCode) => {
    setExpandedScreens((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const expandAllWithSubAreas = () => {
    const next: Record<string, boolean> = {};
    for (const s of SCREENS) {
      if (getSubAreasForScreen(s.code).length > 0) next[s.code] = true;
    }
    setExpandedScreens(next);
  };

  const collapseAll = () => {
    setExpandedScreens({});
  };

  const filteredModules = useMemo(() => {
    return SCREEN_MODULES.map((mod) => {
      const modScreens = SCREENS.filter((s) => s.module === mod).filter((s) => {
        if (!normalizedQuery) return true;
        if (
          mod.toLowerCase().includes(normalizedQuery) ||
          s.code.toLowerCase().includes(normalizedQuery) ||
          s.shortLabel.toLowerCase().includes(normalizedQuery) ||
          s.label.toLowerCase().includes(normalizedQuery)
        ) {
          return true;
        }
        return getSubAreasForScreen(s.code).some((sub) =>
          sub.label.toLowerCase().includes(normalizedQuery),
        );
      });
      return { mod, screens: modScreens };
    }).filter((entry) => entry.screens.length > 0);
  }, [normalizedQuery]);

  const handleToggleScreen = (code: ScreenCode) => {
    const res = toggleScreenInDraft(cargo, extras, blocked, code);
    onChange(res.extras, res.blocked);
  };

  const handleToggleSubArea = (screenCode: ScreenCode, subKey: string) => {
    const res = toggleSubAreaInDraft(cargo, extras, blocked, screenCode, subKey);
    onChange(res.extras, res.blocked);
  };

  const handleOnlySubArea = (screenCode: ScreenCode, subKey: string) => {
    const res = setOnlySubAreaInDraft(cargo, extras, blocked, screenCode, subKey);
    onChange(res.extras, res.blocked);
  };

  const handleSetAllSubAreas = (screenCode: ScreenCode, allow: boolean) => {
    const res = setAllSubAreasInDraft(cargo, extras, blocked, screenCode, allow);
    onChange(res.extras, res.blocked);
  };

  return (
    <div className="space-y-2">
      {/* Barra de busca e legenda */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-[#45607B] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar módulo, tela ou área (ex.: cotações, crm, filiais)..."
            className="w-full pl-7 pr-2 py-1 text-[11px] bg-white border border-[#9FB3C8] rounded-[2px] outline-none focus:border-[#1565C0]"
          />
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          <button
            type="button"
            onClick={expandAllWithSubAreas}
            className="px-2 py-0.5 bg-white border border-[#B8CBE0] rounded-[2px] font-semibold text-[#173049] hover:bg-[#EEF4FB] cursor-pointer"
          >
            Expandir áreas
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="px-2 py-0.5 bg-white border border-[#B8CBE0] rounded-[2px] font-semibold text-[#173049] hover:bg-[#EEF4FB] cursor-pointer"
          >
            Recolher
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-[#354E68]">
        <span>Legenda:</span>
        <span className="px-1.5 py-0.5 rounded-[2px] bg-[#E8F1FC] border border-[#8CB1D9] text-[#0F2438]">
          Padrão do cargo
        </span>
        <span className="px-1.5 py-0.5 rounded-[2px] bg-emerald-50 border border-emerald-400 text-emerald-900">
          + Extra liberada
        </span>
        <span className="px-1.5 py-0.5 rounded-[2px] bg-red-50 border border-red-300 text-red-900 line-through">
          - Bloqueada
        </span>
        <span className="px-1.5 py-0.5 rounded-[2px] bg-slate-100 border border-slate-300 text-slate-500">
          Sem acesso
        </span>
        <span className="text-[#4B637C]">· Use “Só esta” para liberar apenas uma área do módulo.</span>
      </div>

      {/* Lista de módulos */}
      <div className={`space-y-2 overflow-y-auto brudam-scroll pr-1 ${maxHeightClass}`}>
        {filteredModules.length === 0 ? (
          <div className="p-4 text-center text-[11px] text-slate-500 bg-white border border-[#C3D3E6] rounded-[2px]">
            Nenhum módulo ou área encontrado para “{search}”.
          </div>
        ) : (
          filteredModules.map(({ mod, screens }) => (
            <div key={mod} className="bg-white border border-[#C3D3E6] rounded-[2px] overflow-hidden">
              <div className="px-2.5 py-1 bg-[#DCE6F2] border-b border-[#B8CBE0] flex items-center justify-between gap-2 text-[11px] font-bold text-[#173049]">
                <span>{mod}</span>
                <span className="text-[10px] font-mono font-semibold text-[#354E68]">
                  {screens.length} {screens.length === 1 ? 'rotina' : 'rotinas'}
                </span>
              </div>

              <div className="p-2 space-y-1.5">
                {screens.map((screen) => {
                  const state = getScreenPermissionState(cargo, extras, blocked, screen.code);
                  const subAreas = getSubAreasForScreen(screen.code);
                  const hasSubs = subAreas.length > 0;
                  const subCounts = hasSubs
                    ? countAllowedSubAreas(cargo, extras, blocked, screen.code)
                    : null;
                  const isPartial =
                    subCounts !== null && subCounts.allowed > 0 && subCounts.allowed < subCounts.total;
                  const isExpanded =
                    hasSubs && (Boolean(expandedScreens[screen.code]) || Boolean(normalizedQuery));
                  const isLockedByRole = screen.code === '000' && cargo !== 'admin' && cargo !== 'gerente';
                  const isUsersLocked =
                    screen.code === '910' && cargo !== 'admin' && cargo !== 'ti' && cargo !== 'gerente';
                  const hardLocked = isLockedByRole || isUsersLocked;

                  return (
                    <div
                      key={screen.code}
                      className={`rounded-[2px] border overflow-hidden ${
                        isPartial ? 'border-amber-400 bg-amber-50/30' : 'border-[#D5E1EF]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 bg-[#F8FAFD]">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          {hasSubs ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(screen.code)}
                              className="p-0.5 rounded-[2px] text-[#354E68] hover:bg-[#E2ECFA] cursor-pointer shrink-0"
                              title={isExpanded ? 'Recolher áreas internas' : 'Escolher áreas internas'}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="w-4 shrink-0" />
                          )}

                          <button
                            type="button"
                            disabled={hardLocked}
                            onClick={() => handleToggleScreen(screen.code)}
                            className={`text-left px-2 py-1 rounded-[2px] border transition-colors flex items-center gap-2 min-w-0 ${
                              hardLocked
                                ? 'bg-slate-100 border-slate-300 text-slate-400 cursor-not-allowed'
                                : `${STATE_BOX_CLS[state]} cursor-pointer`
                            }`}
                            title={
                              hardLocked
                                ? 'Restrito ao perfil Administrador/Gerente/TI'
                                : 'Clique para alternar o acesso a esta rotina'
                            }
                          >
                            {hardLocked && <Lock className="w-3 h-3 shrink-0" />}
                            <span
                              className={`text-[11px] font-bold truncate ${
                                state === 'blocked' ? 'line-through' : ''
                              }`}
                            >
                              <span className="font-mono text-[#F26522] mr-1">#{screen.code}</span>
                              {screen.shortLabel}
                            </span>
                            <span className={`text-[9px] font-bold shrink-0 ${STATE_BADGE_CLS[state]}`}>
                              {isPartial ? 'Parcial' : STATE_LABEL[state]}
                            </span>
                          </button>

                          {subCounts !== null && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(screen.code)}
                              className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono font-bold cursor-pointer border shrink-0 ${
                                subCounts.allowed === 0
                                  ? 'bg-slate-100 border-slate-300 text-slate-500'
                                  : isPartial
                                    ? 'bg-amber-100 border-amber-400 text-amber-900'
                                    : 'bg-blue-50 border-blue-200 text-[#1565C0]'
                              }`}
                              title="Clique para escolher quais áreas internas liberar"
                            >
                              {subCounts.allowed}/{subCounts.total} áreas
                            </button>
                          )}
                        </div>

                        {hasSubs && !hardLocked && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                handleSetAllSubAreas(screen.code, true);
                              }}
                              className="px-1.5 py-0.5 text-[9px] font-bold bg-white border border-emerald-300 text-emerald-800 rounded-[2px] hover:bg-emerald-50 cursor-pointer"
                            >
                              Todas
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleSetAllSubAreas(screen.code, false);
                              }}
                              className="px-1.5 py-0.5 text-[9px] font-bold bg-white border border-red-200 text-red-700 rounded-[2px] hover:bg-red-50 cursor-pointer"
                            >
                              Nenhuma
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleExpand(screen.code)}
                              className="px-1.5 py-0.5 text-[9px] font-bold bg-[#EEF4FB] border border-[#9FB3C8] text-[#173049] rounded-[2px] hover:bg-[#DCE9F8] cursor-pointer"
                            >
                              {isExpanded ? 'Ocultar' : 'Detalhar'}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Subáreas internas do módulo */}
                      {isExpanded && !hardLocked && (
                        <div className="px-3 py-2 bg-white border-t border-[#E3ECF5]">
                          <div className="text-[10px] font-semibold text-[#45607B] mb-1.5">
                            Áreas internas dentro de <strong>{screen.shortLabel}</strong>:
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                            {subAreas.map((sub) => {
                              const subState = getSubAreaPermissionState(
                                cargo,
                                extras,
                                blocked,
                                screen.code,
                                sub.key,
                              );
                              return (
                                <div
                                  key={sub.code}
                                  className={`flex items-center justify-between gap-1 px-2 py-1 rounded-[2px] border text-[10px] ${STATE_BOX_CLS[subState]}`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleSubArea(screen.code, sub.key)}
                                    className="flex-1 min-w-0 text-left flex items-center justify-between gap-1.5 cursor-pointer"
                                    title="Clique para liberar ou bloquear apenas esta área"
                                  >
                                    <span
                                      className={`font-semibold truncate ${
                                        subState === 'blocked' ? 'line-through' : ''
                                      }`}
                                    >
                                      {sub.label}
                                    </span>
                                    <span className={`text-[9px] font-bold shrink-0 ${STATE_BADGE_CLS[subState]}`}>
                                      {STATE_LABEL[subState]}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOnlySubArea(screen.code, sub.key)}
                                    className="px-1 py-0.5 text-[9px] font-bold bg-white/80 hover:bg-white border border-current/30 rounded-[2px] shrink-0 cursor-pointer"
                                    title={`Liberar SOMENTE "${sub.label}" dentro de ${screen.shortLabel}`}
                                  >
                                    Só esta
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
