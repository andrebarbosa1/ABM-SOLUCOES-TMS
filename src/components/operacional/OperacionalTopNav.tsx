import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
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
  | 'emissao'
  | 'coletas'
  | 'rastreamento'
  | 'manifestos'
  | 'despachos'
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
  {
    key: 'emissao',
    label: 'Emissão',
    items: [
      { code: '137', label: '137 - Emitir Coleta', group: 'emissao' },
      { code: '001', label: '001 - Emitir Minuta', group: 'emissao' },
      { code: '128', label: '128 - Gerar Ocorrencia', group: 'emissao' },
      { code: '130', label: '130 - Despachar AWB', group: 'emissao' },
      { code: '223', label: '223 - Pré-emissões Minuta', group: 'emissao' },
      { code: '785', label: '785 - Relatório de Pré-Notas', group: 'emissao' },
      { code: '786', label: '786 - Log de Lotes Pré-Notas', group: 'emissao' },
      { code: '784', label: '784 - Remover Nota da Minuta', group: 'emissao' },
      { code: '449', label: '449 - Pré-emissões Coleta', group: 'emissao' },
      { code: '625', label: '625 - Pré-emissões AWB', group: 'emissao' },
      { code: '225', label: '225 - Emitir House', group: 'emissao' },
      { code: '262', label: '262 - Copiar Minuta', group: 'emissao' },
      { code: '413', label: '413 - Emissão por Chave', group: 'emissao' },
      { code: '650', label: '650 - Emitir CF-e', group: 'emissao' },
      { code: '708', label: '708 - Emissão Rápida Minuta', group: 'emissao' },
      { code: '084', label: '084 - Emissão de minuta motoboy', group: 'emissao' },
      { code: '472', label: '472 - Emissão de coleta individual por minutas', group: 'emissao' },
    ],
  },
  {
    key: 'coletas',
    label: 'Coletas',
    items: [
      { code: '137', label: '137 - Emitir Coleta', group: 'coletas' },
      { code: '138', label: '138 - Lista de Coletas', group: 'coletas' },
      { code: '283', label: '283 - Agendamento Automatico', group: 'coletas' },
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
      { code: '314', label: '314 - Remessas Pereciveis', group: 'rastreamento' },
      { code: '154', label: '154 - Lista de Atrasos', group: 'rastreamento' },
      { code: '155', label: '155 - G.O. - Snitch', group: 'rastreamento' },
      { code: '353', label: '353 - Tracking de AWB', group: 'rastreamento' },
      { code: '161', label: '161 - Monitoramento de Pedidos', group: 'rastreamento' },
      { code: '168', label: '168 - Malha de Voos', group: 'rastreamento' },
      { code: '224', label: '224 - House de embarques', group: 'rastreamento' },
      { code: '361', label: '361 - Rastreamento App', group: 'rastreamento' },
      { code: '593', label: '593 - Rastreamento Veiculos', group: 'rastreamento' },
      { code: '651', label: '651 - CF-e Emitidos', group: 'rastreamento' },
      { code: '693', label: '693 - Consulta VPO', group: 'rastreamento' },
      { code: '677', label: '677 - CTe vinculado multimodal', group: 'rastreamento' },
      { code: '083', label: '083 - Relatório de minutas motoboy', group: 'rastreamento' },
      { code: '127', label: '127 - Portal Rastreio do Cliente', group: 'rastreamento' },
    ],
  },
  {
    key: 'manifestos',
    label: 'Manifestos',
    items: [
      { code: '186', label: '186 - Agente', group: 'manifestos' },
      { code: '189', label: '189 - Motorista / Rota', group: 'manifestos' },
      { code: '190', label: '190 - Terceiro', group: 'manifestos' },
      { code: '241', label: '241 - Transf. bases', group: 'manifestos' },
      { code: '722', label: '722 - Manifestos Viagem', group: 'manifestos' },
      { code: '276', label: '276 - Alerta Transf. bases', group: 'manifestos' },
      { code: '031', label: '031 - Roteirização por Roteiro', group: 'manifestos' },
      { code: '500', label: '500 - Roteirização de Atendimentos', group: 'manifestos' },
      { code: '501', label: '501 - Roteirização de Manifestos em Lote', group: 'manifestos' },
      { code: '466', label: '466 - Rotas Automáticas', group: 'manifestos' },
      { code: '512', label: '512 - Rastreio de Viagens', group: 'manifestos' },
      { code: '455', label: '455 - Auditar Manifesto', group: 'manifestos' },
      { code: '425', label: '425 - Alerta Corte Carga', group: 'manifestos' },
      { code: '252', label: '252 - G.O Transf.', group: 'manifestos' },
      { code: '216', label: '216 - Carta Viagem', group: 'manifestos' },
      { code: '166', label: '166 - Picking de Manifesto', group: 'manifestos' },
      { code: '305', label: '305 - Gerenciar Picking', group: 'manifestos' },
      { code: '638', label: '638 - Analise Conferência', group: 'manifestos' },
      { code: '203', label: '203 - Analise Motorista', group: 'manifestos' },
      { code: '204', label: '204 - Analise Manifesto', group: 'manifestos' },
      { code: '205', label: '205 - Analise Veiculo', group: 'manifestos' },
      { code: '277', label: '277 - Analise Terceiros', group: 'manifestos' },
      { code: '679', label: '679 - Analise de Rota de Manifesto', group: 'manifestos' },
      { code: '395', label: '395 - Monitoramento de Risco', group: 'manifestos' },
      { code: '436', label: '436 - Ajustar KM de Manifesto', group: 'manifestos' },
      { code: '585', label: '585 - Picking Iniciado', group: 'manifestos' },
      { code: '598', label: '598 - BID de Entrega', group: 'manifestos' },
      { code: '640', label: '640 - Integração de Manifestos', group: 'manifestos' },
    ],
  },
  {
    key: 'despachos',
    label: 'Despachos',
    items: [
      { code: '130', label: '130 - Incluir despachos', group: 'despachos' },
      { code: '129', label: '129 - Despachos', group: 'despachos' },
      { code: '139', label: '139 - Emissão E-Minuta em Lote', group: 'despachos' },
      { code: '352', label: '352 - Consolidar carga', group: 'despachos' },
      { code: '625', label: '625 - Pré-emissões AWB', group: 'despachos' },
      { code: '688', label: '688 - Verificar Custo da Operação', group: 'despachos' },
      { code: '699', label: '699 - Etiqueta Volume', group: 'despachos' },
      { code: '776', label: '776 - Relatorio de Embarque', group: 'despachos' },
      { code: '069', label: '069 - Auditoria de Despacho', group: 'despachos' },
      { code: '714', label: '714 - Importação OCNT', group: 'despachos' },
    ],
  },
  {
    key: 'cte',
    label: 'CTE',
    items: [
      { code: '092', label: '092 - Gerar CT-e', group: 'cte' },
      { code: '093', label: '093 - CT-e Emitidos', group: 'cte' },
      { code: '094', label: '094 - Enviar CTES - Email', group: 'cte' },
      { code: '143', label: '143 - Gerar CT-e Simplificado', group: 'cte' },
      { code: '165', label: '165 - Liberar numero de CTE', group: 'cte' },
      { code: '723', label: '723 - Cancelamento de Ct-e em lote', group: 'cte' },
    ],
  },
  {
    key: 'ferramentas',
    label: 'Ferramentas',
    items: [
      { code: '95', label: '95 - Gerenciamento de Remessas', group: 'ferramentas' },
      { code: '104', label: '104 - Gerar Etiquetas', group: 'ferramentas' },
      { code: '107', label: '107 - Digitalização Comprovantes de Entrega', group: 'ferramentas' },
      { code: '232', label: '232 - Lotes comprovantes', group: 'ferramentas' },
      { code: '169', label: '169 - Pre-Picking por Nfe', group: 'ferramentas' },
      { code: '170', label: '170 - Picking de AWB', group: 'ferramentas' },
      { code: '403', label: '403 - Triagem de Remessas', group: 'ferramentas' },
      { code: '100', label: '100 - EDI - Exportar NOTFIS', group: 'ferramentas' },
      { code: '099', label: '099 - EDI - NOTFIS', group: 'ferramentas' },
      { code: '240', label: '240 - EDI - CONEMB', group: 'ferramentas' },
      { code: '105', label: '105 - EDI - OCOREN MINUTA', group: 'ferramentas' },
      { code: '450', label: '450 - EDI - OCOREN COLETA', group: 'ferramentas' },
      { code: '229', label: '229 - Importar BRD', group: 'ferramentas' },
      { code: '242', label: '242 - Importar OCORREN', group: 'ferramentas' },
      { code: '441', label: '441 - Importar XML em Lote', group: 'ferramentas' },
      { code: '511', label: '511 - Importar XML Globalizado', group: 'ferramentas' },
      { code: '333', label: '333 - Tipos de Motivos de Cancelamento', group: 'ferramentas' },
      { code: '336', label: '336 - Auditar minuta - UPS', group: 'ferramentas' },
      { code: '415', label: '415 - Correios - Etiquetas', group: 'ferramentas' },
      { code: '433', label: '433 - Comprovantes de Entrega', group: 'ferramentas' },
      { code: '442', label: '442 - Consolidar Custos Extras Minuta', group: 'ferramentas' },
      { code: '564', label: '564 - Importar AWBs', group: 'ferramentas' },
      { code: '576', label: '576 - Importar Ocorrências', group: 'ferramentas' },
      { code: '580', label: '580 - Alteração Minuta', group: 'ferramentas' },
      { code: '588', label: '588 - Correios - Pré lista de postagem', group: 'ferramentas' },
      { code: '610', label: '610 - Cancelar Minutas em Lote', group: 'ferramentas' },
      { code: '731', label: '731 - Recalcular minutas em lote', group: 'ferramentas' },
      { code: '732', label: '732 - Status recalculo minutas', group: 'ferramentas' },
      { code: '700', label: '700 - App do Motorista (Mobile)', group: 'ferramentas' },
    ],
  },
  { key: 'dashboard', label: 'Dashboard' },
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
    case 'cte':
      return <FileSpreadsheet className="w-3.5 h-3.5 text-[#666]" />;
    case 'ferramentas':
      return <Wrench className="w-3.5 h-3.5 text-[#666]" />;
    case 'dashboard':
      return <Gauge className="w-3.5 h-3.5 text-[#666]" />;
    case 'relatorios':
      return <BarChart3 className="w-3.5 h-3.5 text-[#666]" />;
  }
}

export function OperacionalTopNav({
  activeGroup,
  activeCode,
  onSelect,
}: {
  activeGroup: OperacionalGroupKey;
  activeCode: string;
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
      {OPERACIONAL_MENUS.map((menu) => {
        const isActive = activeGroup === menu.key;
        const isOpen = openKey === menu.key;
        const alignRight = menu.key === 'ferramentas' || menu.key === 'cte';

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
