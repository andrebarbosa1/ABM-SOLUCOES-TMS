import React, { useEffect, useMemo, useState } from 'react';
import { Download, Fuel, Gauge, Plus, Trash2, Wrench } from 'lucide-react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import { Abastecimento, Manutencao, Vehicle } from '../../lib/types';
import {
  PreventivePlanConfig,
  evaluatePreventiveMaintenance,
  loadPreventivePlans,
  savePreventivePlans,
} from '../../lib/preventivePlans';
import {
  addDaysISO,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  generateDocId,
  generateSeqCode,
  todayISO,
} from '../../lib/tmsUtils';
import { createRecord, deleteRecord } from '../../lib/tmsService';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  EmptyState,
  Field,
  inputCls,
  ModalShell,
  PageHeader,
  Panel,
  SortHeader,
} from '../UiPrimitives';

const COMBUSTIVEIS: Abastecimento['combustivel'][] = [
  'Diesel S10',
  'Diesel S500',
  'Arla 32',
  'Gasolina',
  'Etanol',
];

const MANUTENCAO_TIPOS: Manutencao['tipo'][] = [
  'Preventiva',
  'Corretiva',
  'Pneus',
  'Pedágio',
  'Seguro',
  'Licenciamento',
];

export function AbastecimentosScreen({
  uid,
  abastecimentos,
  vehicles,
  onChanged,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  abastecimentos: Abastecimento[];
  vehicles: Vehicle[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [search, setSearch] = useState('');
  const [placaFilter, setPlacaFilter] = useState('');
  const [sortBy, setSortBy] = useState<'data' | 'valorTotal' | 'litros' | 'kmOdometro'>('data');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [veiculoPlaca, setVeiculoPlaca] = useState('');
  const [data, setData] = useState(todayISO());
  const [combustivel, setCombustivel] = useState<Abastecimento['combustivel']>('Diesel S10');
  const [litros, setLitros] = useState('0');
  const [valorTotal, setValorTotal] = useState('0');
  const [kmOdometro, setKmOdometro] = useState('0');
  const [posto, setPosto] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [gerarPagar, setGerarPagar] = useState(true);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  // Cálculo automático de km/L por veículo comparando odômetro anterior
  const kmPorLitroMap = useMemo(() => {
    const byPlate = new Map<string, Abastecimento[]>();
    abastecimentos.forEach((a) => {
      const list = byPlate.get(a.veiculoPlaca) ?? [];
      list.push(a);
      byPlate.set(a.veiculoPlaca, list);
    });
    const map = new Map<string, number>();
    byPlate.forEach((list) => {
      const sorted = [...list].sort((a, b) => a.kmOdometro - b.kmOdometro);
      for (let i = 1; i < sorted.length; i += 1) {
        const diffKm = sorted[i].kmOdometro - sorted[i - 1].kmOdometro;
        if (diffKm > 0 && sorted[i].litros > 0) {
          map.set(sorted[i].id, diffKm / sorted[i].litros);
        }
      }
    });
    return map;
  }, [abastecimentos]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = abastecimentos.filter((a) => {
      if (placaFilter && a.veiculoPlaca !== placaFilter) return false;
      if (!q) return true;
      return `${a.veiculoPlaca} ${a.combustivel} ${a.posto ?? ''} ${a.observacoes ?? ''}`
        .toLowerCase()
        .includes(q);
    });
    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'data') return a.data.localeCompare(b.data) * mul;
      return ((a[sortBy] ?? 0) - (b[sortBy] ?? 0)) * mul;
    });
  }, [abastecimentos, search, placaFilter, sortBy, sortDir]);

  const totalLitros = rows.reduce((s, r) => s + r.litros, 0);
  const totalValor = rows.reduce((s, r) => s + r.valorTotal, 0);
  const precoMedio = totalLitros > 0 ? totalValor / totalLitros : 0;
  const mediasValidas = rows
    .map((r) => kmPorLitroMap.get(r.id))
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const mediaGeralKmL =
    mediasValidas.length > 0 ? mediasValidas.reduce((s, v) => s + v, 0) / mediasValidas.length : 0;

  const openModal = () => {
    setVeiculoPlaca(vehicles[0]?.placa ?? '');
    setData(todayISO());
    setCombustivel('Diesel S10');
    setLitros('180');
    setValorTotal('1080');
    setKmOdometro(String(vehicles[0]?.kmAtual ?? 0));
    setPosto('');
    setObservacoes('');
    setGerarPagar(true);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!veiculoPlaca.trim()) {
      onNotify('Informe a placa do veículo.', 'err');
      return;
    }
    const lit = clampNum(litros, 5000);
    const val = clampNum(valorTotal, 500000);
    if (lit <= 0 || val <= 0) {
      onNotify('Informe litros e valor total maiores que zero.', 'err');
      return;
    }
    setSaving(true);
    try {
      const id = generateDocId('ABA');
      await createRecord('abastecimentos', id, uid, {
        veiculoPlaca: clampStr(veiculoPlaca.toUpperCase(), 12),
        data: clampStr(data, 20),
        combustivel,
        litros: lit,
        valorTotal: val,
        kmOdometro: clampNum(kmOdometro, 5000000),
        posto: clampStr(posto, 120),
        observacoes: clampStr(observacoes, 300),
      });

      if (gerarPagar) {
        await createRecord('financeiro', generateDocId('FIN'), uid, {
          numero: generateSeqCode('DES'),
          kind: 'pagar',
          categoria: 'Abastecimento',
          parceiro: clampStr(posto || `Posto — ${veiculoPlaca.toUpperCase()}`, 140),
          descricao: `${combustivel} · ${lit.toFixed(1)} L · Placa ${veiculoPlaca.toUpperCase()}`,
          referencia: id,
          vencimento: addDaysISO(7),
          valor: val,
          status: 'aberto',
        });
      }

      setOpen(false);
      await onChanged();
      onNotify(
        gerarPagar
          ? 'Abastecimento lançado e título enviado ao Contas a Pagar (#620).'
          : 'Abastecimento registrado com sucesso.',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar abastecimento.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: Abastecimento) => {
    try {
      await deleteRecord('abastecimentos', row.id);
      await onChanged();
      onNotify(`Abastecimento de ${row.veiculoPlaca} excluído.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir.', 'err');
    }
  };

  const handleCsv = () => {
    exportToCsv(
      `abastecimentos-${todayISO()}.csv`,
      ['Data', 'Placa', 'Combustível', 'Litros', 'R$/L', 'Valor Total', 'Odômetro (km)', 'Média (km/L)', 'Posto'],
      rows.map((r) => [
        formatDateBR(r.data),
        r.veiculoPlaca,
        r.combustivel,
        r.litros.toFixed(2).replace('.', ','),
        r.litros > 0 ? (r.valorTotal / r.litros).toFixed(2).replace('.', ',') : '0,00',
        r.valorTotal.toFixed(2).replace('.', ','),
        r.kmOdometro,
        kmPorLitroMap.get(r.id)?.toFixed(2).replace('.', ',') ?? '—',
        r.posto ?? '',
      ]),
    );
  };

  return (
    <div>
      <PageHeader
        code="438"
        moduleName="Frota & Cadastros"
        title="Abastecimentos (km/L)"
        description="Controle de diesel, ARLA 32, média de consumo por placa e integração com Contas a Pagar (#620)."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button type="button" onClick={handleCsv} className={btnSecondaryCls} disabled={rows.length === 0}>
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button type="button" onClick={openModal} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Novo abastecimento
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Panel className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Total gasto</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#232E36] mt-0.5">{formatBRL(totalValor)}</div>
        </Panel>
        <Panel className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Total de litros</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#1565C0] mt-0.5">
            {totalLitros.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L
          </div>
        </Panel>
        <Panel className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Preço médio / litro</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#232E36] mt-0.5">{formatBRL(precoMedio)}</div>
        </Panel>
        <Panel className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Média geral da frota</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
            {mediaGeralKmL > 0 ? `${mediaGeralKmL.toFixed(2).replace('.', ',')} km/L` : '—'}
          </div>
        </Panel>
      </div>

      <Panel>
        <div className="p-3 border-b border-[#E2E8F0] flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar placa, posto ou combustível..."
            className={`${inputCls} max-w-xs`}
          />
          <select
            value={placaFilter}
            onChange={(e) => setPlacaFilter(e.target.value)}
            className={`${inputCls} max-w-[160px]`}
          >
            <option value="">Todas as placas</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.placa}>{v.placa}</option>
            ))}
          </select>
          <span className="ml-auto text-[11px] text-slate-500 font-mono tabular-nums">
            {rows.length} lançamento(s)
          </span>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title="Nenhum abastecimento registrado"
            description="Registre o consumo da frota para calcular a média km/L e alimentar o Contas a Pagar."
            actionLabel="Lançar abastecimento"
            onAction={openModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#232E36] text-white text-[11px] font-semibold">
                <tr>
                  <th className="py-2 px-3">
                    <SortHeader label="Data" active={sortBy === 'data'} dir={sortDir} onClick={() => toggleSort('data')} />
                  </th>
                  <th className="py-2 px-3">Placa</th>
                  <th className="py-2 px-3">Combustível</th>
                  <th className="py-2 px-3">Posto</th>
                  <th className="py-2 px-3 text-right">
                    <SortHeader label="Litros" active={sortBy === 'litros'} dir={sortDir} onClick={() => toggleSort('litros')} align="right" />
                  </th>
                  <th className="py-2 px-3 text-right">R$/L</th>
                  <th className="py-2 px-3 text-right">
                    <SortHeader label="Odômetro" active={sortBy === 'kmOdometro'} dir={sortDir} onClick={() => toggleSort('kmOdometro')} align="right" />
                  </th>
                  <th className="py-2 px-3 text-right">km/L</th>
                  <th className="py-2 px-3 text-right">
                    <SortHeader label="Total" active={sortBy === 'valorTotal'} dir={sortDir} onClick={() => toggleSort('valorTotal')} align="right" />
                  </th>
                  <th className="py-2 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {rows.map((r, idx) => {
                  const kml = kmPorLitroMap.get(r.id);
                  return (
                    <tr key={r.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="py-2 px-3 font-mono tabular-nums">{formatDateBR(r.data)}</td>
                      <td className="py-2 px-3 font-mono font-semibold text-[#1565C0]">{r.veiculoPlaca}</td>
                      <td className="py-2 px-3">{r.combustivel}</td>
                      <td className="py-2 px-3 text-slate-600">{r.posto || '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {r.litros.toFixed(1).replace('.', ',')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {r.litros > 0 ? formatBRL(r.valorTotal / r.litros) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {r.kmOdometro.toLocaleString('pt-BR')} km
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {kml ? kml.toFixed(2).replace('.', ',') : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                        {formatBRL(r.valorTotal)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Excluir abastecimento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#EEF1F4] border-t border-[#CBD5E1] font-semibold text-[11px]">
                <tr>
                  <td colSpan={4} className="py-2 px-3 text-[#232E36]">Totais filtrados</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                    {totalLitros.toFixed(1).replace('.', ',')} L
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{formatBRL(precoMedio)}</td>
                  <td className="py-2 px-3" />
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                    {mediaGeralKmL > 0 ? `${mediaGeralKmL.toFixed(2).replace('.', ',')} km/L` : '—'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[#232E36]">
                    {formatBRL(totalValor)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell open={open} title="Lançar Abastecimento" subtitle="Tela #438 · Atualiza custo da frota" onClose={() => setOpen(false)} maxWidth="max-w-xl">
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Placa do veículo" required>
              <input
                list="frota-placas-aba"
                value={veiculoPlaca}
                onChange={(e) => {
                  const placa = e.target.value.toUpperCase();
                  setVeiculoPlaca(placa);
                  const found = vehicles.find((v) => v.placa === placa);
                  if (found) setKmOdometro(String(found.kmAtual));
                }}
                placeholder="BRA2E19"
                className={`${inputCls} font-mono uppercase`}
                required
              />
              <datalist id="frota-placas-aba">
                {vehicles.map((v) => (
                  <option key={v.id} value={v.placa}>{v.modelo}</option>
                ))}
              </datalist>
            </Field>
            <Field label="Data" required>
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} className={inputCls} required />
            </Field>
            <Field label="Combustível">
              <select value={combustivel} onChange={(e) => setCombustivel(e.target.value as Abastecimento['combustivel'])} className={inputCls}>
                {COMBUSTIVEIS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Odômetro (km)" required>
              <input type="number" min="0" value={kmOdometro} onChange={(e) => setKmOdometro(e.target.value)} className={`${inputCls} font-mono`} required />
            </Field>
            <Field label="Litros" required>
              <input type="number" step="0.01" min="0" value={litros} onChange={(e) => setLitros(e.target.value)} className={`${inputCls} font-mono`} required />
            </Field>
            <Field
              label="Valor total (R$)"
              required
              hint={`Preço estimado: ${Number(litros) > 0 ? formatBRL(Number(valorTotal) / Number(litros)) : 'R$ 0,00'}/L`}
            >
              <input type="number" step="0.01" min="0" value={valorTotal} onChange={(e) => setValorTotal(e.target.value)} className={`${inputCls} font-mono`} required />
            </Field>
          </div>
          <Field label="Posto / Fornecedor">
            <input value={posto} onChange={(e) => setPosto(e.target.value)} placeholder="Ex.: Auto Posto Graal km 56" className={inputCls} />
          </Field>
          <Field label="Observações">
            <input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Ex.: Cupom fiscal 44912" className={inputCls} />
          </Field>
          <label className="flex items-center gap-2 text-xs text-[#232E36] pt-1 cursor-pointer">
            <input type="checkbox" checked={gerarPagar} onChange={(e) => setGerarPagar(e.target.checked)} className="accent-[#F26522]" />
            <Fuel className="w-3.5 h-3.5 text-[#F26522]" />
            Gerar título automaticamente em Contas a Pagar (#620)
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondaryCls}>Cancelar</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar abastecimento'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}

export function ManutencoesScreen({
  uid,
  manutencoes,
  vehicles,
  onChanged,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  manutencoes: Manutencao[];
  vehicles: Vehicle[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [search, setSearch] = useState('');
  const [tipoFilter, setTipoFilter] = useState('');
  const [sortBy, setSortBy] = useState<'data' | 'valorTotal'>('data');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [veiculoPlaca, setVeiculoPlaca] = useState('');
  const [data, setData] = useState(todayISO());
  const [tipo, setTipo] = useState<Manutencao['tipo']>('Preventiva');
  const [fornecedor, setFornecedor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [kmOdometro, setKmOdometro] = useState('0');
  const [valorTotal, setValorTotal] = useState('0');
  const [gerarPagar, setGerarPagar] = useState(true);
  const [prevPlans, setPrevPlans] = useState<Record<string, PreventivePlanConfig>>(() =>
    loadPreventivePlans(uid),
  );
  const [planOpen, setPlanOpen] = useState(false);
  const [planPlaca, setPlanPlaca] = useState('');
  const [planIntervalo, setPlanIntervalo] = useState('15000');
  const [planProximo, setPlanProximo] = useState('');
  const [planAviso, setPlanAviso] = useState('1500');

  useEffect(() => {
    let active = true;
    void loadWorkspaceKv<Record<string, PreventivePlanConfig>>(
      uid,
      'preventive_plans',
      {},
      `tms_preventive_plans_${uid}`,
    ).then((cloud) => {
      if (active && cloud && typeof cloud === 'object') setPrevPlans(cloud);
    });
    return () => {
      active = false;
    };
  }, [uid]);

  const prevStatuses = useMemo(
    () => evaluatePreventiveMaintenance(vehicles, manutencoes, prevPlans),
    [vehicles, manutencoes, prevPlans],
  );

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const plate = planPlaca.trim().toUpperCase();
    if (!plate) {
      onNotify('Selecione uma placa.', 'err');
      return;
    }
    const next: Record<string, PreventivePlanConfig> = {
      ...prevPlans,
      [plate]: {
        placa: plate,
        intervaloKm: Math.max(1000, Number(planIntervalo) || 15000),
        proximoKm: planProximo ? Math.max(0, Number(planProximo) || 0) : undefined,
        avisoAntesKm: Math.max(100, Number(planAviso) || 1500),
        descricao: 'Revisão preventiva / troca de óleo e filtros',
      },
    };
    setPrevPlans(next);
    savePreventivePlans(uid, next);
    void saveWorkspaceKv(uid, 'preventive_plans', next, `tms_preventive_plans_${uid}`);
    setPlanOpen(false);
    onNotify(`Plano preventivo salvo na nuvem para ${plate}.`);
  };

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = manutencoes.filter((m) => {
      if (tipoFilter && m.tipo !== tipoFilter) return false;
      if (!q) return true;
      return `${m.veiculoPlaca} ${m.tipo} ${m.fornecedor ?? ''} ${m.descricao}`
        .toLowerCase()
        .includes(q);
    });
    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'data') return a.data.localeCompare(b.data) * mul;
      return (a.valorTotal - b.valorTotal) * mul;
    });
  }, [manutencoes, search, tipoFilter, sortBy, sortDir]);

  const totalValor = rows.reduce((s, r) => s + r.valorTotal, 0);
  const totalPedagio = rows.filter((r) => r.tipo === 'Pedágio').reduce((s, r) => s + r.valorTotal, 0);
  const totalOficina = rows
    .filter((r) => r.tipo === 'Preventiva' || r.tipo === 'Corretiva' || r.tipo === 'Pneus')
    .reduce((s, r) => s + r.valorTotal, 0);

  const openModal = () => {
    setVeiculoPlaca(vehicles[0]?.placa ?? '');
    setData(todayISO());
    setTipo('Preventiva');
    setFornecedor('');
    setDescricao('');
    setKmOdometro(String(vehicles[0]?.kmAtual ?? 0));
    setValorTotal('0');
    setGerarPagar(true);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!veiculoPlaca.trim() || !descricao.trim()) {
      onNotify('Preencha placa e descrição da despesa.', 'err');
      return;
    }
    const val = clampNum(valorTotal, 1000000);
    if (val <= 0) {
      onNotify('Informe um valor maior que zero.', 'err');
      return;
    }
    setSaving(true);
    try {
      const id = generateDocId('MAN');
      await createRecord('manutencoes', id, uid, {
        veiculoPlaca: clampStr(veiculoPlaca.toUpperCase(), 12),
        data: clampStr(data, 20),
        tipo,
        fornecedor: clampStr(fornecedor, 120),
        descricao: clampStr(descricao, 300),
        kmOdometro: clampNum(kmOdometro, 5000000),
        valorTotal: val,
      });
      if (gerarPagar) {
        const categoria =
          tipo === 'Pedágio' ? 'Pedágio' : tipo === 'Seguro' ? 'Seguro RCTR-C / RCFD-C' : 'Manutenção';
        await createRecord('financeiro', generateDocId('FIN'), uid, {
          numero: generateSeqCode('DES'),
          kind: 'pagar',
          categoria,
          parceiro: clampStr(fornecedor || `${tipo} — ${veiculoPlaca.toUpperCase()}`, 140),
          descricao: `${tipo}: ${clampStr(descricao, 180)}`,
          referencia: id,
          vencimento: addDaysISO(10),
          valor: val,
          status: 'aberto',
        });
      }
      setOpen(false);
      await onChanged();
      onNotify(
        gerarPagar
          ? 'Despesa registrada e enviada ao Contas a Pagar (#620).'
          : 'Despesa registrada com sucesso.',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: Manutencao) => {
    try {
      await deleteRecord('manutencoes', row.id);
      await onChanged();
      onNotify(`Lançamento de ${row.veiculoPlaca} excluído.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir.', 'err');
    }
  };

  const handleCsv = () => {
    exportToCsv(
      `manutencao-pedagio-${todayISO()}.csv`,
      ['Data', 'Placa', 'Tipo', 'Fornecedor', 'Descrição', 'Odômetro', 'Valor Total'],
      rows.map((r) => [
        formatDateBR(r.data),
        r.veiculoPlaca,
        r.tipo,
        r.fornecedor ?? '',
        r.descricao,
        r.kmOdometro ?? '',
        r.valorTotal.toFixed(2).replace('.', ','),
      ]),
    );
  };

  return (
    <div>
      <PageHeader
        code="439"
        moduleName="Frota & Cadastros"
        title="Manutenção & Pedágio"
        description="Histórico de oficinas, pneus, revisões preventivas, pedágios e seguros por placa."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button type="button" onClick={handleCsv} className={btnSecondaryCls} disabled={rows.length === 0}>
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button type="button" onClick={openModal} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Nova despesa de frota
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <Panel className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Total filtrado</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#232E36] mt-0.5">{formatBRL(totalValor)}</div>
        </Panel>
        <Panel className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Oficina & Pneus</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#1565C0] mt-0.5">{formatBRL(totalOficina)}</div>
        </Panel>
        <Panel className="p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Pedágios</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#F26522] mt-0.5">{formatBRL(totalPedagio)}</div>
        </Panel>
      </div>

      <Panel className="mb-4 overflow-hidden">
        <div className="px-3.5 py-2.5 bg-[#F2F6FB] border-b border-[#C5D5E8] flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#0F2438] flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-[#1565C0]" />
            Plano de Revisão Preventiva por KM ({prevStatuses.length} veículo(s))
          </div>
          <button
            type="button"
            onClick={() => {
              const first = vehicles[0]?.placa ?? '';
              setPlanPlaca(first);
              const existing = first ? prevPlans[first.toUpperCase()] : undefined;
              setPlanIntervalo(String(existing?.intervaloKm ?? 15000));
              setPlanProximo(existing?.proximoKm ? String(existing.proximoKm) : '');
              setPlanAviso(String(existing?.avisoAntesKm ?? 1500));
              setPlanOpen(true);
            }}
            disabled={vehicles.length === 0}
            className={btnSecondaryCls}
          >
            <Wrench className="w-3.5 h-3.5" />
            Configurar intervalo por placa
          </button>
        </div>
        {prevStatuses.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-500">
            Cadastre veículos em #437 para acompanhar o controle preventivo por odômetro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-left">
              <thead>
                <tr className="bg-white border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-slate-600">
                  <th className="py-1.5 px-3">Placa</th>
                  <th className="py-1.5 px-3">Modelo</th>
                  <th className="py-1.5 px-3 text-right">KM Atual</th>
                  <th className="py-1.5 px-3 text-right">Intervalo</th>
                  <th className="py-1.5 px-3 text-right">Próxima Revisão</th>
                  <th className="py-1.5 px-3 text-right">Saldo KM</th>
                  <th className="py-1.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4]">
                {prevStatuses.map((st) => (
                  <tr key={st.placa} className="hover:bg-[#F8FAFC]">
                    <td className="py-1.5 px-3 font-mono font-bold text-[#1565C0]">{st.placa}</td>
                    <td className="py-1.5 px-3">{st.modelo}</td>
                    <td className="py-1.5 px-3 text-right font-mono">{st.kmAtual.toLocaleString('pt-BR')}</td>
                    <td className="py-1.5 px-3 text-right font-mono">{st.intervaloKm.toLocaleString('pt-BR')}</td>
                    <td className="py-1.5 px-3 text-right font-mono font-semibold">{st.proximoKm.toLocaleString('pt-BR')}</td>
                    <td className={`py-1.5 px-3 text-right font-mono font-bold ${
                      st.status === 'vencida' ? 'text-red-700' : st.status === 'atencao' ? 'text-amber-700' : 'text-[#0D7A5F]'
                    }`}>
                      {st.restanteKm >= 0 ? `+${st.restanteKm.toLocaleString('pt-BR')}` : st.restanteKm.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <span className={`font-bold text-[10px] uppercase ${
                        st.status === 'vencida' ? 'text-red-700' : st.status === 'atencao' ? 'text-amber-700' : 'text-[#0D7A5F]'
                      }`}>
                        {st.status === 'vencida' ? 'Vencida' : st.status === 'atencao' ? 'Próxima' : 'Em dia'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <div className="p-3 border-b border-[#E2E8F0] flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar placa, fornecedor ou serviço..."
            className={`${inputCls} max-w-xs`}
          />
          <select
            value={tipoFilter}
            onChange={(e) => setTipoFilter(e.target.value)}
            className={`${inputCls} max-w-[170px]`}
          >
            <option value="">Todos os tipos</option>
            {MANUTENCAO_TIPOS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <span className="ml-auto text-[11px] text-slate-500 font-mono tabular-nums">
            {rows.length} lançamento(s)
          </span>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title="Nenhuma manutenção ou pedágio lançado"
            description="Registre revisões, trocas de pneus, pedágios e seguros para acompanhar o custo real por veículo."
            actionLabel="Lançar despesa"
            onAction={openModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#232E36] text-white text-[11px] font-semibold">
                <tr>
                  <th className="py-2 px-3">
                    <SortHeader label="Data" active={sortBy === 'data'} dir={sortDir} onClick={() => toggleSort('data')} />
                  </th>
                  <th className="py-2 px-3">Placa</th>
                  <th className="py-2 px-3">Tipo</th>
                  <th className="py-2 px-3">Fornecedor</th>
                  <th className="py-2 px-3">Descrição</th>
                  <th className="py-2 px-3 text-right">Odômetro</th>
                  <th className="py-2 px-3 text-right">
                    <SortHeader label="Valor" active={sortBy === 'valorTotal'} dir={sortDir} onClick={() => toggleSort('valorTotal')} align="right" />
                  </th>
                  <th className="py-2 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {rows.map((r, idx) => (
                  <tr key={r.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                    <td className="py-2 px-3 font-mono tabular-nums">{formatDateBR(r.data)}</td>
                    <td className="py-2 px-3 font-mono font-semibold text-[#1565C0]">{r.veiculoPlaca}</td>
                    <td className="py-2 px-3 font-semibold text-[#232E36]">{r.tipo}</td>
                    <td className="py-2 px-3 text-slate-600">{r.fornecedor || '—'}</td>
                    <td className="py-2 px-3">{r.descricao}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                      {r.kmOdometro ? `${r.kmOdometro.toLocaleString('pt-BR')} km` : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                      {formatBRL(r.valorTotal)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(r)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Excluir lançamento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#EEF1F4] border-t border-[#CBD5E1] font-semibold text-[11px]">
                <tr>
                  <td colSpan={6} className="py-2 px-3 text-[#232E36]">Total filtrado</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[#232E36]">
                    {formatBRL(totalValor)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell open={open} title="Nova Despesa de Frota" subtitle="Tela #439 · Manutenção, pneus, pedágio ou seguro" onClose={() => setOpen(false)} maxWidth="max-w-xl">
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Placa do veículo" required>
              <input
                list="frota-placas-man"
                value={veiculoPlaca}
                onChange={(e) => setVeiculoPlaca(e.target.value.toUpperCase())}
                placeholder="BRA2E19"
                className={`${inputCls} font-mono uppercase`}
                required
              />
              <datalist id="frota-placas-man">
                {vehicles.map((v) => (
                  <option key={v.id} value={v.placa}>{v.modelo}</option>
                ))}
              </datalist>
            </Field>
            <Field label="Data" required>
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} className={inputCls} required />
            </Field>
            <Field label="Tipo de despesa">
              <select value={tipo} onChange={(e) => setTipo(e.target.value as Manutencao['tipo'])} className={inputCls}>
                {MANUTENCAO_TIPOS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Valor total (R$)" required>
              <input type="number" step="0.01" min="0" value={valorTotal} onChange={(e) => setValorTotal(e.target.value)} className={`${inputCls} font-mono`} required />
            </Field>
            <Field label="Fornecedor / Oficina">
              <input value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} placeholder="Ex.: Oficina Volvo / Sem Parar" className={inputCls} />
            </Field>
            <Field label="Odômetro (km)">
              <input type="number" min="0" value={kmOdometro} onChange={(e) => setKmOdometro(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
          </div>
          <Field label="Descrição do serviço / despesa" required>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Troca de óleo e filtros 150.000 km" className={inputCls} required />
          </Field>
          <label className="flex items-center gap-2 text-xs text-[#232E36] pt-1 cursor-pointer">
            <input type="checkbox" checked={gerarPagar} onChange={(e) => setGerarPagar(e.target.checked)} className="accent-[#F26522]" />
            <Wrench className="w-3.5 h-3.5 text-[#F26522]" />
            Gerar título automaticamente em Contas a Pagar (#620)
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondaryCls}>Cancelar</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar despesa'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell open={planOpen} title="Configurar Revisão Preventiva por KM" onClose={() => setPlanOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleSavePlan} className="space-y-3">
          <Field label="Placa do veículo" required>
            <select
              value={planPlaca}
              onChange={(e) => {
                const p = e.target.value;
                setPlanPlaca(p);
                const ex = prevPlans[p.toUpperCase()];
                setPlanIntervalo(String(ex?.intervaloKm ?? 15000));
                setPlanProximo(ex?.proximoKm ? String(ex.proximoKm) : '');
                setPlanAviso(String(ex?.avisoAntesKm ?? 1500));
              }}
              className={`${inputCls} font-mono`}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.placa}>{v.placa} — {v.modelo}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Intervalo (km)" required>
              <input type="number" min="1000" step="500" value={planIntervalo} onChange={(e) => setPlanIntervalo(e.target.value)} className={`${inputCls} font-mono`} required />
            </Field>
            <Field label="Avisar antes (km)" required>
              <input type="number" min="100" step="100" value={planAviso} onChange={(e) => setPlanAviso(e.target.value)} className={`${inputCls} font-mono`} required />
            </Field>
          </div>
          <Field label="Próxima revisão fixa (km, opcional)">
            <input type="number" min="0" value={planProximo} onChange={(e) => setPlanProximo(e.target.value)} placeholder="Automático pelo odômetro" className={`${inputCls} font-mono`} />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setPlanOpen(false)} className={btnSecondaryCls}>Cancelar</button>
            <button type="submit" className={btnPrimaryCls}>Salvar plano</button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
