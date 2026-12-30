import React, { useEffect, useMemo, useState } from 'react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import {
  BarChart3,
  Building2,
  FilePlus2,
  PieChart,
  Shield,
  TrendingUp,
  Users,
} from 'lucide-react';
import { exportToCsv } from '../../lib/tmsUtils';
import { ScreenCode, TmsDataState } from '../../lib/types';
import { DashboardScreen } from '../screens/DashboardScreen';
import { RelatoriosGerenciaisView } from '../gerencia/RelatoriosGerenciaisView';
import { MetasFilialView } from '../gerencia/MetasFilialView';
import { usePermissions } from '../PermissionsContext';
import { ModuleMenuTab, ModuleTopNav } from './ModuleTopNav';

const GERENCIA_TABS: ModuleMenuTab[] = [
  { key: 'funcionarios', label: 'Funcionários', icon: <Users className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'metas', label: 'Metas/Faturamento', icon: <TrendingUp className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'seguro', label: 'Seguro', icon: <Shield className="w-3.5 h-3.5 text-[#666]" /> },
  {
    key: 'unidades',
    label: 'Unidades',
    icon: <Building2 className="w-3.5 h-3.5 text-[#666]" />,
    items: [
      { code: '040', label: '040 - Ver Unidades' },
      { code: '383', label: '383 - Base de Calculos' },
    ],
  },
  { key: 'graficos', label: 'Gráficos', icon: <PieChart className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'relatorios', label: 'Relatórios', icon: <BarChart3 className="w-3.5 h-3.5 text-[#666]" />, alignRight: true },
];

interface CargoRow {
  cod: number;
  nome: string;
  status: 'ATIVO' | 'INATIVO';
}

const DEFAULT_CARGOS: CargoRow[] = [
  { cod: 3, nome: 'AUX. ADMINISTRATIVO', status: 'ATIVO' },
  { cod: 4, nome: 'AUX. FINANCEIRO', status: 'ATIVO' },
  { cod: 5, nome: 'AUX. OPERACIONAL', status: 'ATIVO' },
  { cod: 6, nome: 'SECRETARIA', status: 'ATIVO' },
  { cod: 7, nome: 'RECEPCIONISTA', status: 'ATIVO' },
  { cod: 8, nome: 'GERENTE GERAL', status: 'ATIVO' },
  { cod: 9, nome: 'GERENTE FINANCEIRO', status: 'ATIVO' },
  { cod: 10, nome: 'GERENTE OPERACIONAL', status: 'ATIVO' },
  { cod: 11, nome: 'VENDEDOR', status: 'ATIVO' },
  { cod: 12, nome: 'TELEFONISTA', status: 'ATIVO' },
  { cod: 13, nome: 'AJUDANTE ENTREGA', status: 'ATIVO' },
  { cod: 14, nome: 'AJUDANTE DE ESTOQUE', status: 'ATIVO' },
  { cod: 15, nome: 'ESTAGIARIO', status: 'ATIVO' },
  { cod: 16, nome: 'MECANICO', status: 'ATIVO' },
  { cod: 17, nome: 'SOCIO-PROPRIETARIO', status: 'ATIVO' },
  { cod: 18, nome: 'DIRETOR', status: 'ATIVO' },
  { cod: 19, nome: 'SUPERVISOR', status: 'ATIVO' },
  { cod: 20, nome: 'TEC. INFORMATICA', status: 'ATIVO' },
];

function loadCargos(uid: string): CargoRow[] {
  try {
    const raw = localStorage.getItem(`tms_cargos_${uid}`);
    return raw ? (JSON.parse(raw) as CargoRow[]) : DEFAULT_CARGOS;
  } catch {
    return DEFAULT_CARGOS;
  }
}

export function GerenciaHub({
  uid,
  data,
  seeding,
  onSeedDemo,
  onNavigate,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  seeding: boolean;
  onSeedDemo: () => Promise<void>;
  onNavigate: (code: ScreenCode) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const { canAccessSubArea } = usePermissions();
  const [active, setActive] = useState({ group: 'funcionarios', code: '665', label: '665 - Cargos e Funções' });
  const allowedGerenciaTabs = useMemo(
    () => GERENCIA_TABS.filter((t) => canAccessSubArea('000', t.key)),
    [canAccessSubArea],
  );
  const effectiveActive = useMemo(() => {
    if (allowedGerenciaTabs.some((t) => t.key === active.group)) return active;
    const first = allowedGerenciaTabs[0];
    if (!first) return active;
    const firstItem = first.items?.[0];
    return {
      group: first.key,
      code: firstItem?.code || first.key,
      label: firstItem?.label || first.label,
    };
  }, [allowedGerenciaTabs, active]);

  const [cargos, setCargos] = useState<CargoRow[]>(() => loadCargos(uid));
  const [searchBy, setSearchBy] = useState<'nome' | 'cod'>('nome');
  const [statusFilter, setStatusFilter] = useState<'ATIVO' | 'INATIVO' | 'TODOS'>('ATIVO');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [newNome, setNewNome] = useState('');

  useEffect(() => {
    let active = true;
    void loadWorkspaceKv<CargoRow[]>(
      uid,
      'cargos',
      DEFAULT_CARGOS,
      `tms_cargos_${uid}`,
    ).then((cloud) => {
      if (active && Array.isArray(cloud) && cloud.length > 0) setCargos(cloud);
    });
    return () => {
      active = false;
    };
  }, [uid]);

  const persistCargos = (next: CargoRow[]) => {
    setCargos(next);
    void saveWorkspaceKv(uid, 'cargos', next, `tms_cargos_${uid}`);
  };

  const filteredCargos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cargos.filter((c) => {
      if (statusFilter !== 'TODOS' && c.status !== statusFilter) return false;
      if (!q) return true;
      return searchBy === 'cod' ? String(c.cod).includes(q) : c.nome.toLowerCase().includes(q);
    });
  }, [cargos, query, searchBy, statusFilter]);

  const handleAddCargo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNome.trim()) return;
    const nextCod = cargos.reduce((max, c) => Math.max(max, c.cod), 20) + 1;
    persistCargos([...cargos, { cod: nextCod, nome: newNome.trim().toUpperCase(), status: 'ATIVO' }]);
    setNewNome('');
    setAdding(false);
    onNotify(`Cargo "${newNome.trim().toUpperCase()}" incluído.`);
  };

  const toggleCargoStatus = (cod: number) => {
    persistCargos(
      cargos.map((c) => (c.cod === cod ? { ...c, status: c.status === 'ATIVO' ? 'INATIVO' : 'ATIVO' } : c)),
    );
  };

  const renderContent = () => {
    if (effectiveActive.group === 'metas') {
      return <MetasFilialView uid={uid} data={data} onNotify={onNotify} />;
    }

    if (effectiveActive.group === 'graficos') {
      return (
        <DashboardScreen
          data={data}
          onNavigate={onNavigate}
          onSeedDemo={onSeedDemo}
          seeding={seeding}
        />
      );
    }

    if (effectiveActive.group === 'seguro') {
      return (
        <div className="bg-white border border-[#C8C8C8] p-4 max-w-xl mx-auto text-[#222]">
          <h2 className="text-[13px] font-bold border-b border-dotted border-[#888] pb-1 mb-3">
            Seguro Padrão / Averbação (RCTR-C / RCFD-C)
          </h2>
          <div className="space-y-2 text-[12px]">
            <div><strong>Seguradora:</strong> {data.workspace?.seguradoraPadrao || 'Não configurada (configure em Sistema)'}</div>
            <div><strong>Nº Apólice:</strong> <span className="font-mono">{data.workspace?.apolicePadrao || '—'}</span></div>
            <button
              type="button"
              onClick={() => onNavigate('900')}
              className="mt-2 h-[28px] px-3 bg-[#0F2C4C] text-white text-[11px] font-bold cursor-pointer"
            >
              Alterar em Sistema
            </button>
          </div>
        </div>
      );
    }

    if (effectiveActive.group === 'unidades') {
      return (
        <div className="bg-white border border-[#C8C8C8] p-4 max-w-2xl mx-auto text-[#222]">
          <h2 className="text-[13px] font-bold border-b border-dotted border-[#888] pb-1 mb-3">
            {effectiveActive.label}
          </h2>
          <table className="w-full border-collapse text-[11px] border border-[#B0B0B0]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] font-bold text-left">
                <th className="p-2 border-r border-[#D6D2C4]">UNIDADE</th>
                <th className="p-2 border-r border-[#D6D2C4]">CNPJ</th>
                <th className="p-2 border-r border-[#D6D2C4]">CIDADE / UF</th>
                <th className="p-2">RNTRC</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2 font-bold border-r border-[#EAEAEA]">{data.workspace?.companyName || 'MATRIZ'}</td>
                <td className="p-2 font-mono border-r border-[#EAEAEA]">{data.workspace?.cnpj || '—'}</td>
                <td className="p-2 border-r border-[#EAEAEA]">{data.workspace?.city || '—'} / {data.workspace?.state || 'SP'}</td>
                <td className="p-2 font-mono">{data.workspace?.rntrc || '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    if (effectiveActive.group === 'relatorios') {
      return (
        <RelatoriosGerenciaisView
          data={data}
          onNotify={onNotify}
          onExportCargos={() => {
            exportToCsv(
              'cargos_funcoes.csv',
              ['COD', 'NOME', 'STATUS'],
              cargos.map((c) => [String(c.cod), c.nome, c.status]),
            );
            onNotify('Relatório de Cargos e Funções exportado.');
          }}
        />
      );
    }

    // Exact 665 - Cargos e Funções layout (image_d3ddc66d.png)
    return (
      <div className="flex justify-center">
        <div className="w-full max-w-[560px]">
          <div className="flex items-end gap-1.5 mb-0">
            <div className="flex-1 bg-white border border-[#666] border-b-0 p-3">
              <h2 className="text-[13px] font-bold text-[#111] border-b border-dotted border-[#888] pb-1 mb-2">
                665 - Cargos e Funções
              </h2>
              <div className="flex flex-wrap items-end gap-1.5">
                <div>
                  <label className="block text-[10px] font-bold mb-0.5">Tipo de busca</label>
                  <select
                    value={searchBy}
                    onChange={(e) => setSearchBy(e.target.value as 'nome' | 'cod')}
                    className="h-[24px] border border-[#999] bg-white px-1 text-[11px] font-bold"
                  >
                    <option value="nome">Nome</option>
                    <option value="cod">COD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-0.5">Status</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'ATIVO' | 'INATIVO' | 'TODOS')}
                    className="h-[24px] border border-[#999] bg-white px-1 text-[11px] font-bold"
                  >
                    <option value="ATIVO">ATIVO</option>
                    <option value="INATIVO">INATIVO</option>
                    <option value="TODOS">TODOS</option>
                  </select>
                </div>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-[24px] flex-1 min-w-[140px] border border-[#9FB3C8] px-1.5 text-[11px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => onNotify(`${filteredCargos.length} cargo(s) exibido(s).`)}
                  className="h-[24px] px-2.5 bg-[#F2F2F2] hover:bg-[#E5E5E5] border border-[#999] text-[10px] font-bold text-[#333] cursor-pointer"
                >
                  PESQUISAR
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAdding((v) => !v)}
              className="h-[34px] px-3 bg-white border border-[#666] border-b-0 hover:bg-[#F3F4F6] text-[12px] text-[#333] font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0"
            >
              <FilePlus2 className="w-4 h-4 text-[#2563EB]" />
              Incluir
            </button>
          </div>

          {adding && (
            <form onSubmit={handleAddCargo} className="bg-[#F8FAFC] border border-[#666] border-b-0 p-2 flex items-center gap-2">
              <input
                value={newNome}
                onChange={(e) => setNewNome(e.target.value)}
                placeholder="Nome do novo cargo (ex.: ANALISTA LOGÍSTICO)"
                className="h-[24px] flex-1 border border-[#E05252] px-2 text-[11px] outline-none"
                autoFocus
                required
              />
              <button
                type="submit"
                className="h-[24px] px-3 bg-[#0F2C4C] text-white text-[11px] font-bold cursor-pointer"
              >
                Salvar
              </button>
            </form>
          )}

          <div className="bg-white border border-[#666] overflow-hidden">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F6F2E4] border-b border-[#666] text-[10px] font-bold text-[#222]">
                  <th className="py-1.5 px-2 w-[60px] text-center border-r border-[#D6D2C4]">COD</th>
                  <th className="py-1.5 px-3 text-center border-r border-[#D6D2C4]">NOME</th>
                  <th className="py-1.5 px-2 w-[90px] text-center">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dotted divide-[#B0B0B0]">
                {filteredCargos.map((c) => (
                  <tr key={c.cod} className="hover:bg-[#EBF3FB]">
                    <td className="py-2 px-2 text-center font-mono font-bold border-r border-[#C8C8C8]">{c.cod}</td>
                    <td className="py-2 px-3 font-bold text-[#111] border-r border-[#C8C8C8]">{c.nome}</td>
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => toggleCargoStatus(c.cod)}
                        title="Clique para alternar status"
                        className="font-bold text-[10px] cursor-pointer hover:underline"
                      >
                        {c.status}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col min-h-full bg-[#E2E2E2]">
      <ModuleTopNav
        tabs={allowedGerenciaTabs}
        activeGroup={effectiveActive.group}
        activeCode={effectiveActive.code}
        onSelect={(group, code, label) => setActive({ group, code, label })}
      />
      <div className="p-2.5 flex-1">
        {allowedGerenciaTabs.length === 0 ? (
          <div className="bg-white border border-[#C8C8C8] p-6 text-center text-xs text-slate-600">
            Nenhuma área do módulo <strong>Gerência</strong> está liberada para o seu usuário.
          </div>
        ) : (
          renderContent()
        )}
      </div>
    </div>
  );
}
