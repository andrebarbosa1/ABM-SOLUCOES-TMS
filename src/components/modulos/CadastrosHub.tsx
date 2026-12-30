import React, { useEffect, useMemo, useState } from 'react';
import { TmsDataState } from '../../lib/types';
import { useModuleSubnavPortal } from '../ModuleSubnavContext';
import { usePermissions } from '../PermissionsContext';
import {
  ClientesScreen,
  MotoristasScreen,
  VeiculosScreen,
} from '../screens/CadastrosScreens';
import { TabelasScreen } from '../screens/ComercialScreens';
import { CadastroGeralView } from '../cadastros/CadastroGeralView';
import { ParceirasAgentesView } from '../cadastros/ParceirasAgentesView';

export type CadastroTabKey =
  | 'clientes'
  | 'fornecedores'
  | 'motoristas'
  | 'funcionarios'
  | 'veiculos'
  | 'carretas'
  | 'parceiras'
  | 'filiais'
  | 'unidades'
  | 'mercadorias'
  | 'tabelas';

const CADASTRO_TABS: Array<{ key: CadastroTabKey; label: string }> = [
  { key: 'clientes', label: 'Clientes / Remet. / Dest. / Tomad.' },
  { key: 'fornecedores', label: 'Fornecedores' },
  { key: 'motoristas', label: 'Motoristas' },
  { key: 'funcionarios', label: 'Funcionários' },
  { key: 'veiculos', label: 'Veículos' },
  { key: 'carretas', label: 'Carretas / Reboques' },
  { key: 'parceiras', label: 'Parceiras & Agentes de Carga' },
  { key: 'filiais', label: 'Filiais' },
  { key: 'unidades', label: 'Unidades Operacionais' },
  { key: 'mercadorias', label: 'Tipos de Mercadorias' },
  { key: 'tabelas', label: 'Tabelas de Preço' },
];

function readInitialCadastroTab(fallback: CadastroTabKey): CadastroTabKey {
  try {
    const raw = sessionStorage.getItem('tms_cadastros_initial_tab') as CadastroTabKey | null;
    if (raw && CADASTRO_TABS.some((t) => t.key === raw)) {
      sessionStorage.removeItem('tms_cadastros_initial_tab');
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function CadastrosHub({
  uid,
  data,
  onRefresh,
  onNotify,
  initialTab = 'clientes',
  canManageUsers = false,
  currentAuthUid,
  isAdminOrOwner = false,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  initialTab?: CadastroTabKey;
  canManageUsers?: boolean;
  currentAuthUid?: string;
  isAdminOrOwner?: boolean;
}) {
  const { canAccessSubArea } = usePermissions();
  const [activeTab, setActiveTab] = useState<CadastroTabKey>(() => readInitialCadastroTab(initialTab));

  const visibleTabs = useMemo(
    () => CADASTRO_TABS.filter((t) => canAccessSubArea('400', t.key)),
    [canAccessSubArea],
  );

  const effectiveTab: CadastroTabKey | null = visibleTabs.some((t) => t.key === activeTab)
    ? activeTab
    : (visibleTabs[0]?.key ?? null);

  useEffect(() => {
    const onSwitchTab = (ev: Event) => {
      const next = (ev as CustomEvent<CadastroTabKey>).detail;
      if (next && CADASTRO_TABS.some((t) => t.key === next) && canAccessSubArea('400', next)) {
        try {
          sessionStorage.removeItem('tms_cadastros_initial_tab');
        } catch {
          // ignore
        }
        setActiveTab(next);
      }
    };
    window.addEventListener('tms:cadastros-tab', onSwitchTab);
    return () => window.removeEventListener('tms:cadastros-tab', onSwitchTab);
  }, [canAccessSubArea]);

  const tabCounts = useMemo<Record<CadastroTabKey, number>>(() => {
    const cg = data.cadastrosGerais ?? [];
    return {
      clientes: data.clients.filter((c) => c.tipo !== 'agente').length,
      fornecedores: cg.filter((c) => c.categoria === 'fornecedor').length,
      motoristas: data.drivers.length,
      funcionarios: cg.filter((c) => c.categoria === 'funcionario').length,
      veiculos: data.vehicles.length,
      carretas: cg.filter((c) => c.categoria === 'carreta').length,
      parceiras: data.clients.filter((c) => c.tipo === 'agente').length,
      filiais: cg.filter((c) => c.categoria === 'filial').length,
      unidades: cg.filter((c) => c.categoria === 'unidade').length,
      mercadorias: cg.filter((c) => c.categoria === 'tipo_mercadoria').length,
      tabelas: data.tabelas.length,
    };
  }, [data.cadastrosGerais, data.clients, data.drivers.length, data.vehicles.length, data.tabelas.length]);

  // Barra de subpastas idêntica ao anexo, ancorada abaixo do menu principal
  const subnavBar = (
    <div className="bg-[#F4F6F9] border-b border-[#CFD6DF] px-2 sm:px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto brudam-scroll shrink-0 relative z-40">
      {visibleTabs.map((t) => {
        const active = effectiveTab === t.key;
        const count = tabCounts[t.key];
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] sm:text-[12px] rounded-[4px] border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              active
                ? 'bg-[#0B4F9C] border-[#0B4F9C] text-white font-bold shadow-xs'
                : 'bg-white border-[#CBD5E1] text-[#1E3A5F] font-semibold hover:bg-[#EFF6FF] hover:border-[#93B4DC]'
            }`}
          >
            <span>{t.label}</span>
            <span
              className={`inline-flex items-center justify-center min-w-[18px] h-[16px] px-1 rounded-[3px] text-[10px] font-mono tabular-nums leading-none ${
                active
                  ? 'bg-white/20 text-white'
                  : count > 0
                    ? 'bg-[#E2ECFA] text-[#0B4F9C]'
                    : 'bg-[#F1F5F9] text-[#64748B]'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );

  const subnavPortal = useModuleSubnavPortal(subnavBar);

  return (
    <div className="flex flex-col min-h-full bg-[#F2F4F7]">
      {subnavPortal}
      <div className="flex-1 p-3 sm:p-4">
        {effectiveTab === null && (
          <div className="bg-white border border-[#C8C8C8] p-6 text-center text-xs text-slate-600">
            Nenhuma área do módulo <strong>Cadastro</strong> está liberada para o seu usuário.
          </div>
        )}
        {effectiveTab === 'clientes' && (
          <ClientesScreen
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'fornecedores' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="fornecedor"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'motoristas' && (
          <MotoristasScreen
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'funcionarios' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="funcionario"
            canManageUsers={canManageUsers}
            currentAuthUid={currentAuthUid}
            isAdminOrOwner={isAdminOrOwner}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'veiculos' && (
          <VeiculosScreen
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'carretas' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="carreta"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'parceiras' && (
          <ParceirasAgentesView
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'filiais' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="filial"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'unidades' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="unidade"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'mercadorias' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="tipo_mercadoria"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {effectiveTab === 'tabelas' && (
          <TabelasScreen
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
      </div>
    </div>
  );
}
