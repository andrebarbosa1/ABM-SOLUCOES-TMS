import React, { useState } from 'react';
import { TmsDataState } from '../../lib/types';
import { useModuleSubnavPortal } from '../ModuleSubnavContext';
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

export function CadastrosHub({
  uid,
  data,
  onRefresh,
  onNotify,
  initialTab = 'clientes',
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  initialTab?: CadastroTabKey;
}) {
  const [activeTab, setActiveTab] = useState<CadastroTabKey>(initialTab);

  // Barra de subpastas idêntica ao anexo, ancorada abaixo do menu principal
  const subnavBar = (
    <div className="bg-[#F4F6F9] border-b border-[#CFD6DF] px-2 sm:px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto brudam-scroll shrink-0 relative z-40">
      {CADASTRO_TABS.map((t) => {
        const active = activeTab === t.key;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`px-2.5 py-1.5 text-[11px] sm:text-[12px] rounded-[4px] border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              active
                ? 'bg-[#0B4F9C] border-[#0B4F9C] text-white font-bold shadow-xs'
                : 'bg-white border-[#CBD5E1] text-[#1E3A5F] font-semibold hover:bg-[#EFF6FF] hover:border-[#93B4DC]'
            }`}
          >
            {t.label}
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
        {activeTab === 'clientes' && (
          <ClientesScreen
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'fornecedores' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="fornecedor"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'motoristas' && (
          <MotoristasScreen
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'funcionarios' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="funcionario"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'veiculos' && (
          <VeiculosScreen
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'carretas' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="carreta"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'parceiras' && (
          <ParceirasAgentesView
            uid={uid}
            data={data}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'filiais' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="filial"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'unidades' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="unidade"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'mercadorias' && (
          <CadastroGeralView
            uid={uid}
            data={data}
            categoria="tipo_mercadoria"
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        )}
        {activeTab === 'tabelas' && (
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
