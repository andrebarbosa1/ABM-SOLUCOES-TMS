import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CircleDot,
  FileSpreadsheet,
  Folder,
  Fuel,
  Plus,
  Route,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import { exportToCsv, formatBRL, formatDateBR, todayISO } from '../../lib/tmsUtils';
import { TmsDataState } from '../../lib/types';
import { ClientesScreen, MotoristasScreen } from '../screens/CadastrosScreens';
import { AbastecimentosScreen, ManutencoesScreen } from '../screens/FrotaExtraScreens';
import { VeiculosCadastroView } from '../screens/VeiculosCadastroView';
import { usePermissions } from '../PermissionsContext';
import { ModuleMenuTab, ModuleTopNav } from './ModuleTopNav';

const FROTA_TABS: ModuleMenuTab[] = [
  {
    key: 'cadastro',
    label: 'Cadastro',
    icon: <Folder className="w-3.5 h-3.5 text-[#666]" />,
    items: [
      { code: '437', label: '437 - Veiculos' },
      { code: '458', label: '458 - Notas Importadas' },
      { code: '459', label: '459 - Tipos de Estoque' },
      { code: '710', label: '710 - Categorias da Frota' },
      { code: '563', label: '563 - Oficinas' },
      { code: '444', label: '444 - Tipos de Manutenção' },
      { code: '445', label: '445 - Serviços' },
      { code: '448', label: '448 - Categorias' },
      { code: '446', label: '446 - Itens / Peças' },
      { code: '447', label: '447 - Estoque de Itens/Peças' },
      { code: '471', label: '471 - Conferência de Entrada' },
      { code: '630', label: '630 - Tipo Ocorrência Pneus' },
      { code: '716', label: '716 - Categoria de Custos' },
      { code: '719', label: '719 - Custos diversos' },
    ],
  },
  { key: 'abastecimento', label: 'Abastecimento', icon: <Fuel className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'pedagio', label: 'Pedagio', icon: <Route className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'manutencao', label: 'Manutenção', icon: <Wrench className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'infracoes', label: 'Infrações', icon: <ShieldAlert className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'sinistros', label: 'Sinistros', icon: <AlertTriangle className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'pneus', label: 'Pneus', icon: <CircleDot className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'relatorios', label: 'Relatórios', icon: <BarChart3 className="w-3.5 h-3.5 text-[#666]" /> },
];

interface SimpleFrotaRecord {
  id: string;
  codigo: string;
  data: string;
  placa: string;
  descricao: string;
  valor: number;
  status: 'ATIVO' | 'PENDENTE' | 'CONCLUÍDO';
}

function loadLocalList(key: string): SimpleFrotaRecord[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as SimpleFrotaRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalList(key: string, list: SimpleFrotaRecord[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

function FrotaAuxTableView({
  storageKey,
  title,
  plates,
  onNotify,
  showValor = true,
  showPlaca = true,
}: {
  storageKey: string;
  title: string;
  plates: string[];
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  showValor?: boolean;
  showPlaca?: boolean;
}) {
  const [items, setItems] = useState<SimpleFrotaRecord[]>(() => loadLocalList(storageKey));
  const [q, setQ] = useState('');
  const [desc, setDesc] = useState('');
  const [placa, setPlaca] = useState(plates[0] ?? '');
  const [valor, setValor] = useState('0');
  const [dataReg, setDataReg] = useState(todayISO());

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items.filter(
      (i) => !t || i.descricao.toLowerCase().includes(t) || i.placa.toLowerCase().includes(t) || i.codigo.includes(t),
    );
  }, [items, q]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!desc.trim()) return;
    const next: SimpleFrotaRecord[] = [
      {
        id: `${Date.now()}`,
        codigo: String(items.length + 1).padStart(3, '0'),
        data: dataReg,
        placa: placa.toUpperCase(),
        descricao: desc.trim().toUpperCase(),
        valor: Number(valor) || 0,
        status: 'ATIVO',
      },
      ...items,
    ];
    setItems(next);
    saveLocalList(storageKey, next);
    setDesc('');
    setValor('0');
    onNotify(`Registro incluído em ${title}.`);
  };

  const handleDelete = (id: string) => {
    const next = items.filter((x) => x.id !== id);
    setItems(next);
    saveLocalList(storageKey, next);
  };

  return (
    <div className="space-y-2 text-[#222]">
      <div className="bg-white border border-[#C8C8C8] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#888] pb-1 mb-2">
          <h2 className="text-[13px] font-bold text-[#111]">{title}</h2>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtrar..."
            className="h-[24px] w-[180px] bg-white border border-[#B8B8B8] px-2 text-[11px] outline-none"
          />
        </div>
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-2">
          <div className="w-[125px]">
            <label className="block text-[10px] font-bold mb-0.5">Data</label>
            <input type="date" value={dataReg} onChange={(e) => setDataReg(e.target.value)} className="h-[24px] w-full border border-[#B8B8B8] px-1.5 text-[11px]" />
          </div>
          {showPlaca && (
            <div className="w-[120px]">
              <label className="block text-[10px] font-bold mb-0.5">Placa</label>
              <select value={placa} onChange={(e) => setPlaca(e.target.value)} className="h-[24px] w-full border border-[#B8B8B8] bg-white px-1 text-[11px]">
                <option value="">TODAS</option>
                {plates.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          )}
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-bold mb-0.5">Descrição / Nome</label>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} required className="h-[24px] w-full border border-[#E05252] px-1.5 text-[11px] outline-none" placeholder="Descreva o registro..." />
          </div>
          {showValor && (
            <div className="w-[110px]">
              <label className="block text-[10px] font-bold mb-0.5">Valor (R$)</label>
              <input type="number" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} className="h-[24px] w-full border border-[#B8B8B8] px-1.5 text-[11px]" />
            </div>
          )}
          <button
            type="submit"
            className="h-[24px] px-3 bg-white border border-[#9E8B45] text-[#6B5B1E] hover:bg-[#FAF6E8] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Incluir
          </button>
        </form>
      </div>

      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="px-2 py-1.5 text-left w-14 border-r border-[#D6D2C4]">COD</th>
              <th className="px-2 py-1.5 text-center w-24 border-r border-[#D6D2C4]">DATA</th>
              {showPlaca && <th className="px-2 py-1.5 text-center w-24 border-r border-[#D6D2C4]">PLACA</th>}
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESCRIÇÃO</th>
              {showValor && <th className="px-2 py-1.5 text-right w-28 border-r border-[#D6D2C4]">VALOR</th>}
              <th className="px-2 py-1.5 text-center w-20 border-r border-[#D6D2C4]">STATUS</th>
              <th className="px-2 py-1.5 text-center w-12">AÇÃO</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-[#666]">Nenhum registro cadastrado.</td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#EBF3FB]">
                  <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA]">{item.codigo}</td>
                  <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">{formatDateBR(item.data)}</td>
                  {showPlaca && <td className="px-2 py-1.5 text-center font-mono font-bold border-r border-[#EAEAEA]">{item.placa || '—'}</td>}
                  <td className="px-2 py-1.5 font-semibold border-r border-[#EAEAEA]">{item.descricao}</td>
                  {showValor && <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA]">{formatBRL(item.valor)}</td>}
                  <td className="px-2 py-1.5 text-center font-bold border-r border-[#EAEAEA] text-[#15803D]">{item.status}</td>
                  <td className="px-2 py-1.5 text-center">
                    <button type="button" onClick={() => handleDelete(item.id)} className="text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FrotaHub({
  uid,
  data,
  initialGroup = 'cadastro',
  initialCode = '437',
  initialLabel = '437 - Veiculos',
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  initialGroup?: string;
  initialCode?: string;
  initialLabel?: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const { canAccessSubArea } = usePermissions();
  const [active, setActive] = useState({ group: initialGroup, code: initialCode, label: initialLabel });
  const plates = useMemo(() => data.vehicles.map((v) => v.placa), [data.vehicles]);

  const allowedFrotaTabs = useMemo(
    () => FROTA_TABS.filter((t) => canAccessSubArea('437', t.key)),
    [canAccessSubArea],
  );

  const effectiveActive = useMemo(() => {
    if (allowedFrotaTabs.some((t) => t.key === active.group)) return active;
    const first = allowedFrotaTabs[0];
    if (!first) return active;
    const firstItem = first.items?.[0];
    return {
      group: first.key,
      code: firstItem?.code || first.key,
      label: firstItem?.label || first.label,
    };
  }, [allowedFrotaTabs, active]);

  const renderContent = () => {
    if (allowedFrotaTabs.length === 0) {
      return (
        <div className="bg-white border border-[#C8C8C8] p-6 text-center text-xs text-slate-600">
          Nenhuma área do módulo <strong>Frota</strong> está liberada para o seu usuário.
        </div>
      );
    }
    const activeGroup = effectiveActive.group;
    const activeCode = effectiveActive.code;
    if (activeGroup === 'cadastro' && activeCode === '437') {
      return <VeiculosCadastroView uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (activeGroup === 'cadastro' && activeCode === '450') {
      return <MotoristasScreen uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (activeGroup === 'cadastro' && activeCode === '410') {
      return <ClientesScreen uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (activeGroup === 'abastecimento') {
      return (
        <AbastecimentosScreen
          uid={uid}
          abastecimentos={data.abastecimentos}
          vehicles={data.vehicles}
          onChanged={onRefresh}
          onNotify={(m, t) => onNotify(m, t === 'err' ? 'error' : 'success')}
        />
      );
    }
    if (activeGroup === 'manutencao' || activeGroup === 'pedagio') {
      return (
        <ManutencoesScreen
          uid={uid}
          manutencoes={data.manutencoes}
          vehicles={data.vehicles}
          onChanged={onRefresh}
          onNotify={(m, t) => onNotify(m, t === 'err' ? 'error' : 'success')}
        />
      );
    }
    if (activeGroup === 'relatorios') {
      return (
        <div className="bg-white border border-[#C8C8C8] p-4 text-[#222]">
          <h2 className="text-[14px] font-bold border-b border-[#666] pb-1.5 mb-3">Relatórios da Frota</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                title: 'Veículos Cadastrados',
                count: data.vehicles.length,
                run: () =>
                  exportToCsv(
                    'frota_veiculos.csv',
                    ['Placa', 'Marca', 'Modelo', 'Cor', 'Tipo', 'Status'],
                    data.vehicles.map((v) => [v.placa, v.marca || '', v.modelo, v.cor || '', v.tipoVeiculo, v.status]),
                  ),
              },
              {
                title: 'Abastecimentos',
                count: data.abastecimentos.length,
                run: () =>
                  exportToCsv(
                    'frota_abastecimentos.csv',
                    ['Placa', 'Data', 'Combustivel', 'Litros', 'Valor', 'KM'],
                    data.abastecimentos.map((a) => [a.veiculoPlaca, a.data, a.combustivel, String(a.litros), String(a.valorTotal), String(a.kmOdometro)]),
                  ),
              },
              {
                title: 'Manutenções & Pedágios',
                count: data.manutencoes.length,
                run: () =>
                  exportToCsv(
                    'frota_manutencoes.csv',
                    ['Placa', 'Data', 'Tipo', 'Fornecedor', 'Descricao', 'Valor'],
                    data.manutencoes.map((m) => [m.veiculoPlaca, m.data, m.tipo, m.fornecedor || '', m.descricao, String(m.valorTotal)]),
                  ),
              },
            ].map((r) => (
              <div key={r.title} className="border border-[#CFCFCF] bg-[#FAFAFA] p-3 flex flex-col gap-2">
                <div className="text-[12px] font-bold">{r.title}</div>
                <div className="text-[11px] font-mono text-[#555]">{r.count} registro(s)</div>
                <button
                  type="button"
                  onClick={() => { r.run(); onNotify(`Relatório "${r.title}" exportado.`); }}
                  className="h-[28px] bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Excel (CSV)
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const isAuxCatalog = activeGroup === 'cadastro';
    return (
      <FrotaAuxTableView
        key={`${activeGroup}-${activeCode}-${uid}`}
        storageKey={`tms_frota_${uid}_${activeGroup}_${activeCode}`}
        title={effectiveActive.label}
        plates={plates}
        showPlaca={!isAuxCatalog}
        showValor={!isAuxCatalog || activeCode === '458' || activeCode === '719'}
        onNotify={onNotify}
      />
    );
  };

  return (
    <div className="flex flex-col min-h-full bg-[#E2E2E2]">
      <ModuleTopNav
        tabs={allowedFrotaTabs}
        activeGroup={effectiveActive.group}
        activeCode={effectiveActive.code}
        onSelect={(group, code, label) => setActive({ group, code, label })}
      />
      <div className="p-2 flex-1">{renderContent()}</div>
    </div>
  );
}
