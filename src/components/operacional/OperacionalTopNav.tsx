import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Boxes,
  FileSpreadsheet,
  FileText,
  Gauge,
  Package,
  Route,
  Send,
  Truck,
  Wrench,
} from 'lucide-react';
import { useModuleSubnavPortal } from '../ModuleSubnavContext';

export type OperacionalGroupKey =
  | 'painel'
  | 'emissao'
  | 'coletas'
  | 'rastreamento'
  | 'manifestos'
  | 'despachos'
  | 'volumes'
  | 'cte'
  | 'ferramentas'
  | 'dashboard'
  | 'relatorios';

export interface OperacionalMenuItem {
  code: string;
  label: string;
  group: OperacionalGroupKey;
}

export const OPERACIONAL_MENUS: Array<{
  key: OperacionalGroupKey;
  label: string;
  items?: OperacionalMenuItem[];
}> = [
  { key: 'painel', label: 'Painel' },
  {
    key: 'emissao',
    label: 'Emissão',
    items: [
      { code: '001', label: '001 - Emitir Minuta / CT-e', group: 'emissao' },
      { code: '130', label: '130 - Despachar AWB (Aéreo)', group: 'emissao' },
    ],
  },
  {
    key: 'coletas',
    label: 'Coletas',
    items: [
      { code: '137', label: '137 - Emitir Coleta', group: 'coletas' },
      { code: '138', label: '138 - Lista de Coletas', group: 'coletas' },
      { code: '283', label: '283 - Agendamento Automático', group: 'coletas' },
      { code: '663', label: '663 - Auditar Coleta', group: 'coletas' },
      { code: '473', label: '473 - Copiar Coleta', group: 'coletas' },
    ],
  },
  {
    key: 'rastreamento',
    label: 'Rastreamento',
    items: [
      { code: '126', label: '126 - Remessas', group: 'rastreamento' },
      { code: '399', label: '399 - Remessas Agendadas', group: 'rastreamento' },
      { code: '154', label: '154 - Lista de Atrasos', group: 'rastreamento' },
      { code: '353', label: '353 - Tracking de AWB', group: 'rastreamento' },
      { code: '127', label: '127 - Portal Rastreio do Cliente', group: 'rastreamento' },
    ],
  },
  {
    key: 'manifestos',
    label: 'Manifestos',
    items: [
      { code: '186', label: '186 - Lista de Manifestos', group: 'manifestos' },
      { code: '455', label: '455 - Auditar Manifesto', group: 'manifestos' },
      { code: '502', label: '502 - Roteirização & GPS', group: 'manifestos' },
    ],
  },
  {
    key: 'despachos',
    label: 'Despachos',
    items: [
      { code: '130', label: '130 - Incluir Despacho', group: 'despachos' },
      { code: '129', label: '129 - Lista de Despachos', group: 'despachos' },
      { code: '641', label: '641 - Expedição & Docas', group: 'despachos' },
    ],
  },
  {
    key: 'volumes',
    label: 'Volumes',
    items: [
      { code: '310', label: '310 - Carregamento', group: 'volumes' },
      { code: '311', label: '311 - Descarga', group: 'volumes' },
      { code: '104', label: '104 - Etiquetas', group: 'volumes' },
      { code: '312', label: '312 - Pesquisar Etiquetas', group: 'volumes' },
      { code: '313', label: '313 - Processos & Conferências', group: 'volumes' },
      { code: '314', label: '314 - App do Conferente (Mobile)', group: 'volumes' },
    ],
  },
  {
    key: 'cte',
    label: 'CTE',
    items: [
      { code: '092', label: '092 - Gerar CT-e / XML', group: 'cte' },
      { code: '095', label: '095 - Fila Fiscal CT-e / MDF-e', group: 'cte' },
    ],
  },
  {
    key: 'ferramentas',
    label: 'Ferramentas',
    items: [
      { code: '232', label: '232 - Comprovantes de Entrega (POD)', group: 'ferramentas' },
      { code: '700', label: '700 - App do Motorista (Mobile)', group: 'ferramentas' },
    ],
  },
  { key: 'relatorios', label: 'Relatórios' },
];

function getMenuIcon(key: OperacionalGroupKey) {
  switch (key) {
    case 'emissao':
      return <FileText className="w-3.5 h-3.5 text-[#666]" />;
    case 'coletas':
      return <Package className="w-3.5 h-3.5 text-[#666]" />;
    case 'rastreamento':
      return <Route className="w-3.5 h-3.5 text-[#666]" />;
    case 'manifestos':
      return <Truck className="w-3.5 h-3.5 text-[#666]" />;
    case 'despachos':
      return <Send className="w-3.5 h-3.5 text-[#666]" />;
    case 'volumes':
      return <Boxes className="w-3.5 h-3.5 text-[#666]" />;
    case 'cte':
      return <FileSpreadsheet className="w-3.5 h-3.5 text-[#666]" />;
    case 'ferramentas':
      return <Wrench className="w-3.5 h-3.5 text-[#666]" />;
    case 'painel':
    case 'dashboard':
      return <Gauge className="w-3.5 h-3.5 text-[#666]" />;
    case 'relatorios':
      return <BarChart3 className="w-3.5 h-3.5 text-[#666]" />;
  }
}

export function OperacionalTopNav({
  activeGroup,
  activeCode,
  allowedGroups,
  onSelect,
}: {
  activeGroup: OperacionalGroupKey;
  activeCode: string;
  allowedGroups?: OperacionalGroupKey[];
  onSelect: (group: OperacionalGroupKey, code: string, label: string) => void;
}) {
  const [openKey, setOpenKey] = useState<OperacionalGroupKey | null>(null);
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
      className="bg-white border-b border-[#CCCCCC] px-2 sm:px-4 h-[34px] flex items-center justify-between gap-1 text-[11px] sm:text-[12px] text-[#555555] relative z-50 shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.06)] overflow-x-auto sm:overflow-visible"
    >
      {OPERACIONAL_MENUS.filter((menu) => !allowedGroups || allowedGroups.includes(menu.key)).map((menu) => {
        const isActive = activeGroup === menu.key;
        const isOpen = openKey === menu.key;
        const alignRight =
          menu.key === 'ferramentas' || menu.key === 'cte' || menu.key === 'volumes';

        if (!menu.items) {
          return (
            <button
              key={menu.key}
              type="button"
              onClick={() => {
                setOpenKey(null);
                onSelect(menu.key, menu.key, menu.label);
              }}
              className={`h-[34px] px-2.5 inline-flex items-center gap-1.5 cursor-pointer hover:text-[#111] whitespace-nowrap transition-colors shrink-0 ${
                isActive ? 'font-bold text-[#111] bg-[#F3F4F6]' : ''
              }`}
            >
              {getMenuIcon(menu.key)}
              <span>{menu.label}</span>
            </button>
          );
        }

        return (
          <div key={menu.key} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenKey((cur) => (cur === menu.key ? null : menu.key))}
              className={`h-[34px] px-2.5 inline-flex items-center gap-1.5 cursor-pointer hover:text-[#111] whitespace-nowrap transition-colors ${
                isActive || isOpen ? 'font-bold text-[#111] bg-[#F3F4F6]' : ''
              }`}
            >
              {getMenuIcon(menu.key)}
              <span>{menu.label}</span>
            </button>

            {isOpen && (
              <div
                className={`absolute top-full ${
                  alignRight ? 'right-0' : 'left-0'
                } min-w-[235px] max-w-[290px] max-h-[70vh] overflow-y-auto bg-white border border-[#CFCFCF] shadow-xl py-1 z-50`}
              >
                {menu.items.map((item) => {
                  const selected = isActive && activeCode === item.code;
                  return (
                    <button
                      key={`${menu.key}-${item.code}`}
                      type="button"
                      onClick={() => {
                        setOpenKey(null);
                        onSelect(menu.key, item.code, item.label);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-[12px] cursor-pointer transition-colors leading-snug ${
                        selected
                          ? 'bg-[#EAF2FA] text-[#0F2C4C] font-bold'
                          : 'text-[#555] hover:bg-[#F3F3F3] hover:text-[#111]'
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
