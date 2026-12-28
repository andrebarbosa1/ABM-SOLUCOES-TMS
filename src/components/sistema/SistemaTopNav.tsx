import React, { useEffect, useRef, useState } from 'react';
import { Settings, ShieldAlert, User, Users } from 'lucide-react';
import { useModuleSubnavPortal } from '../ModuleSubnavContext';

export type SistemaSection =
  | { group: 'config'; key: 'geral' | ConfigSubKey }
  | { group: 'usuarios'; key: '253' | '254' | '115' | '116' | '681' }
  | { group: 'clientes'; key: 'portal' };

export type ConfigSubKey =
  | '384'
  | '435'
  | '612'
  | '555'
  | '562'
  | '590'
  | '623'
  | '629'
  | '697'
  | '634'
  | '646'
  | '666'
  | '669'
  | '024'
  | '711';

export function getConfigMenuItems(brandName: string): Array<{ key: 'geral' | ConfigSubKey; label: string }> {
  const cleanBrand = brandName.trim() || 'Sistema';
  return [
    { key: 'geral', label: '900 - Empresa, Logo e White-label' },
    { key: '384', label: '384 - Documentos Eletronicos' },
    { key: '435', label: '435 - Etiqueta por Cliente' },
    { key: '612', label: `612 - Integração de sistema ${cleanBrand}` },
    { key: '555', label: '555 - Alerta de Clientes sem emissão' },
    { key: '562', label: '562 - Agendador' },
    { key: '590', label: '590 - Caixa de Saida de E-mails' },
    { key: '623', label: '623 - Config. Emissão Automática' },
    { key: '629', label: '629 - Integrações' },
    { key: '697', label: '697 - FTP Módulo Conexões' },
    { key: '634', label: '634 - Configuração Mobile' },
    { key: '646', label: '646 - Administradora de CIOT' },
    { key: '666', label: '666 - Formas de Pagamento CIOT' },
    { key: '669', label: '669 - Gestão de Tokens de API' },
    { key: '024', label: '024 - Status do Sistema' },
    { key: '711', label: '711 - Lista de Eventos' },
  ];
}

export const USUARIOS_MENU_ITEMS: Array<{ key: '253' | '254' | '115' | '116' | '681'; label: string }> = [
  { key: '253', label: '253 - Incluir Grupo' },
  { key: '254', label: '254 - Lista Grupos' },
  { key: '115', label: '115 - Incluir Usuário' },
  { key: '116', label: '116 - Lista Usuários' },
  { key: '681', label: '681 - Usuários APP' },
];

export function SistemaTopNav({
  activeSection,
  brandName,
  onSelect,
  onOpenAuditoria,
}: {
  activeSection: SistemaSection;
  brandName: string;
  onSelect: (next: SistemaSection) => void;
  onOpenAuditoria?: () => void;
}) {
  const [openMenu, setOpenMenu] = useState<'config' | 'usuarios' | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onClickOutside);
    return () => window.removeEventListener('mousedown', onClickOutside);
  }, []);

  const configItems = getConfigMenuItems(brandName);

  const bar = (
    <div
      ref={navRef}
      className="bg-white border-b border-[#CCCCCC] px-4 h-[34px] flex items-center justify-between text-[12px] text-[#555555] relative z-50 shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
    >
      {/* Left: Configuração */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'config' ? null : 'config'))}
          className={`h-[34px] px-3 inline-flex items-center gap-1.5 cursor-pointer hover:text-[#111] transition-colors ${
            activeSection.group === 'config' ? 'font-bold text-[#111]' : ''
          }`}
        >
          <Settings className="w-3.5 h-3.5 text-[#666]" />
          <span>Configuração</span>
        </button>

        {openMenu === 'config' && (
          <div className="absolute left-0 top-full w-[250px] bg-white border border-[#CFCFCF] shadow-lg py-1 z-50">
            {configItems.map((item) => {
              const active = activeSection.group === 'config' && activeSection.key === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onSelect({ group: 'config', key: item.key });
                  }}
                  className={`w-full text-left px-3.5 py-2 text-[12px] cursor-pointer transition-colors ${
                    active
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

      {/* Center: Usuarios */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'usuarios' ? null : 'usuarios'))}
          className={`h-[34px] px-3 inline-flex items-center gap-1.5 cursor-pointer hover:text-[#111] transition-colors ${
            activeSection.group === 'usuarios' ? 'font-bold text-[#111]' : ''
          }`}
        >
          <Users className="w-3.5 h-3.5 text-[#666]" />
          <span>Usuarios</span>
        </button>

        {openMenu === 'usuarios' && (
          <div className="absolute left-1/2 -translate-x-1/2 top-full w-[195px] bg-white border border-[#CFCFCF] shadow-lg py-1 z-50">
            {USUARIOS_MENU_ITEMS.map((item) => {
              const active = activeSection.group === 'usuarios' && activeSection.key === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onSelect({ group: 'usuarios', key: item.key });
                  }}
                  className={`w-full text-left px-3.5 py-2 text-[12px] cursor-pointer transition-colors ${
                    active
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

      {/* Right: Clientes & Auditoria */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onSelect({ group: 'clientes', key: 'portal' });
          }}
          className={`h-[34px] px-3 inline-flex items-center gap-1.5 cursor-pointer hover:text-[#111] transition-colors ${
            activeSection.group === 'clientes' ? 'font-bold text-[#111]' : ''
          }`}
        >
          <User className="w-3.5 h-3.5 text-[#666]" />
          <span>Clientes</span>
        </button>
        {onOpenAuditoria && (
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onOpenAuditoria();
            }}
            className="h-[26px] px-2.5 rounded bg-[#232E36] hover:bg-[#334155] text-white inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer transition-colors"
            title="Abrir Auditoria & Destravamento (#920) — Admin / Gerência"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[#F26522]" />
            <span>Destravamento (#920)</span>
          </button>
        )}
      </div>
    </div>
  );

  return <>{useModuleSubnavPortal(bar)}</>;
}
