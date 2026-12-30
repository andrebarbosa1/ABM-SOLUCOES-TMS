import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { exportToCsv, formatBRL, todayISO } from '../../lib/tmsUtils';
import { TmsDataState } from '../../lib/types';
import { getSelectableFiliais, useFilial } from '../FilialContext';
import {
  EmptyState,
  KpiMetric,
  PageHeader,
  Panel,
  btnSecondaryCls,
  segmentedBtnCls,
  segmentedTrackCls,
  tableHeadRowCls,
} from '../UiPrimitives';

type DreViewMode = 'consolidado' | 'filial' | 'placa';
type DrePeriod = 'mes' | '30d' | '90d' | 'ano' | 'tudo';

interface DreBucket {
  key: string;
  label: string;
  sublabel?: string;
  receitaFretes: number;
  receitaOutras: number;
  freteTerceiros: number;
  combustivel: number;
  manutencao: number;
  pedagio: number;
  seguroLicenc: number;
  outrasDespesas: number;
  qtdDocs: number;
}

function createBucket(key: string, label: string, sublabel?: string): DreBucket {
  return {
    key,
    label,
    sublabel,
    receitaFretes: 0,
    receitaOutras: 0,
    freteTerceiros: 0,
    combustivel: 0,
    manutencao: 0,
    pedagio: 0,
    seguroLicenc: 0,
    outrasDespesas: 0,
    qtdDocs: 0,
  };
}

function sumReceita(b: DreBucket): number {
  return b.receitaFretes + b.receitaOutras;
}

function sumCustos(b: DreBucket): number {
  return (
    b.freteTerceiros +
    b.combustivel +
    b.manutencao +
    b.pedagio +
    b.seguroLicenc +
    b.outrasDespesas
  );
}

function inPeriod(dateStr: string | undefined, createdMs: number | undefined, period: DrePeriod): boolean {
  if (period === 'tudo') return true;
  let ref: Date | null = null;
  if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
    ref = new Date(y, m - 1, d);
  } else if (createdMs && createdMs > 0) {
    ref = new Date(createdMs);
  }
  if (!ref) return true;
  const now = new Date();
  if (period === 'mes') {
    return ref.getFullYear() === now.getFullYear() && ref.getMonth() === now.getMonth();
  }
  if (period === 'ano') {
    return ref.getFullYear() === now.getFullYear();
  }
  const days = period === '30d' ? 30 : 90;
  const cutoff = new Date(now.getTime() - days * 86400000);
  return ref >= cutoff;
}

function fmtPct(value: number, base: number): string {
  if (!base || base <= 0) return '—';
  return `${((value / base) * 100).toFixed(1).replace('.', ',')}%`;
}

export function DreFilialPlacaView({
  data,
  onNotify,
}: {
  data: TmsDataState;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const { filiais: ctxFiliais, canSwitch, activeFilial } = useFilial();
  const selectableFiliais = useMemo(() => getSelectableFiliais(ctxFiliais), [ctxFiliais]);

  const [viewMode, setViewMode] = useState<DreViewMode>('consolidado');
  const [period, setPeriod] = useState<DrePeriod>('tudo');
  const [filialFilter, setFilialFilter] = useState<string>('todas');

  const resolveFilialLabel = (filialId?: string, filialNome?: string): { key: string; label: string } => {
    const id = (filialId || '').trim();
    const nome = (filialNome || '').trim();
    if (id) {
      const found = selectableFiliais.find((f) => f.id === id);
      if (found) return { key: found.id, label: found.sigla ? `${found.nome} (${found.sigla})` : found.nome };
    }
    if (nome) {
      const lower = nome.toLowerCase();
      const found = selectableFiliais.find(
        (f) => f.nome.toLowerCase() === lower || (f.sigla && f.sigla.toLowerCase() === lower),
      );
      if (found) return { key: found.id, label: found.sigla ? `${found.nome} (${found.sigla})` : found.nome };
      return { key: `nome:${lower}`, label: nome };
    }
    const matriz = selectableFiliais.find((f) => f.isMatriz) ?? selectableFiliais[0];
    if (matriz) {
      return { key: matriz.id, label: matriz.sigla ? `${matriz.nome} (${matriz.sigla})` : matriz.nome };
    }
    return { key: 'matriz', label: 'Matriz' };
  };

  const { totals, byFilial, byPlaca } = useMemo(() => {
    const total = createBucket('total', 'Consolidado');
    const filialMap = new Map<string, DreBucket>();
    const placaMap = new Map<string, DreBucket>();

    const getFilialBucket = (key: string, label: string) => {
      let b = filialMap.get(key);
      if (!b) {
        b = createBucket(key, label);
        filialMap.set(key, b);
      }
      return b;
    };

    const getPlacaBucket = (rawPlaca: string) => {
      const placa = (rawPlaca || '').trim().toUpperCase() || 'SEM PLACA';
      let b = placaMap.get(placa);
      if (!b) {
        const veh = data.vehicles.find((v) => v.placa.toUpperCase() === placa);
        b = createBucket(placa, placa, veh ? `${veh.modelo} · ${veh.vinculo}` : undefined);
        placaMap.set(placa, b);
      }
      return b;
    };

    const passesFilialFilter = (fKey: string) => {
      if (filialFilter === 'todas') return true;
      return fKey === filialFilter;
    };

    // Map minutaId -> manifesto (to attribute freight revenue to a vehicle plate)
    const minutaToManifesto = new Map<string, { placa: string; filialKey: string; filialLabel: string }>();
    for (const man of data.manifestos) {
      if (man.status === 'cancelado') continue;
      const f = resolveFilialLabel(man.filialId, man.filialNome);
      for (const mid of man.minutaIds || []) {
        minutaToManifesto.set(mid, {
          placa: (man.veiculoPlaca || '').toUpperCase() || 'SEM PLACA',
          filialKey: f.key,
          filialLabel: f.label,
        });
      }
    }

    // Deduplication sets
    const abastecimentoIds = new Set(data.abastecimentos.map((a) => a.id));
    const manutencaoIds = new Set(data.manutencoes.map((m) => m.id));
    const minutaNumbers = new Set(
      data.minutas.filter((m) => m.status !== 'cancelada').map((m) => m.numero.toUpperCase()),
    );

    // Build vehicle -> branch fallback map (via latest manifesto or vehicle.unidade)
    const vehicleBranch = new Map<string, { key: string; label: string }>();
    for (const v of data.vehicles) {
      if (v.unidade) {
        vehicleBranch.set(v.placa.toUpperCase(), resolveFilialLabel(undefined, v.unidade));
      }
    }
    for (const man of data.manifestos) {
      if (man.status === 'cancelado') continue;
      const p = (man.veiculoPlaca || '').toUpperCase();
      if (p) {
        vehicleBranch.set(p, resolveFilialLabel(man.filialId, man.filialNome));
      }
    }

    // 1) Receita de Fretes (Minutas não canceladas)
    for (const m of data.minutas) {
      if (m.status === 'cancelada') continue;
      const dateRef = m.dataEntrega || m.previsaoEntrega;
      if (!inPeriod(dateRef, m.createdAt?.toMillis?.(), period)) continue;
      const f = resolveFilialLabel(m.filialId, m.filialNome);
      if (!passesFilialFilter(f.key)) continue;

      const val = Number(m.valorFrete) || 0;
      total.receitaFretes += val;
      total.qtdDocs += 1;

      const fb = getFilialBucket(f.key, f.label);
      fb.receitaFretes += val;
      fb.qtdDocs += 1;

      const linked = minutaToManifesto.get(m.id);
      const pb = getPlacaBucket(linked?.placa || 'SEM PLACA');
      pb.receitaFretes += val;
      pb.qtdDocs += 1;
    }

    // 2) Frete de Terceiros (Manifestos)
    for (const man of data.manifestos) {
      if (man.status === 'cancelado') continue;
      const ft = Number(man.freteTerceiro) || 0;
      if (ft <= 0) continue;
      if (!inPeriod(man.dataSaida, man.createdAt?.toMillis?.(), period)) continue;
      const f = resolveFilialLabel(man.filialId, man.filialNome);
      if (!passesFilialFilter(f.key)) continue;

      total.freteTerceiros += ft;
      getFilialBucket(f.key, f.label).freteTerceiros += ft;
      getPlacaBucket(man.veiculoPlaca).freteTerceiros += ft;
    }

    // 3) Combustível (Abastecimentos)
    for (const a of data.abastecimentos) {
      if (!inPeriod(a.data, a.createdAt?.toMillis?.(), period)) continue;
      const val = Number(a.valorTotal) || 0;
      if (val <= 0) continue;
      const pKey = (a.veiculoPlaca || '').toUpperCase();
      const f = vehicleBranch.get(pKey) ?? resolveFilialLabel();
      if (!passesFilialFilter(f.key)) continue;

      total.combustivel += val;
      getFilialBucket(f.key, f.label).combustivel += val;
      getPlacaBucket(pKey).combustivel += val;
    }

    // 4) Manutenção, Pneus, Pedágio, Seguro e Licenciamento
    for (const man of data.manutencoes) {
      if (!inPeriod(man.data, man.createdAt?.toMillis?.(), period)) continue;
      const val = Number(man.valorTotal) || 0;
      if (val <= 0) continue;
      const pKey = (man.veiculoPlaca || '').toUpperCase();
      const f = vehicleBranch.get(pKey) ?? resolveFilialLabel();
      if (!passesFilialFilter(f.key)) continue;

      const fb = getFilialBucket(f.key, f.label);
      const pb = getPlacaBucket(pKey);

      if (man.tipo === 'Pedágio') {
        total.pedagio += val;
        fb.pedagio += val;
        pb.pedagio += val;
      } else if (man.tipo === 'Seguro' || man.tipo === 'Licenciamento') {
        total.seguroLicenc += val;
        fb.seguroLicenc += val;
        pb.seguroLicenc += val;
      } else {
        total.manutencao += val;
        fb.manutencao += val;
        pb.manutencao += val;
      }
    }

    // 5) Lançamentos financeiros extras (sem duplicar minutas, abastecimentos ou manutenções já contados)
    for (const fin of data.financeiro) {
      if (fin.status === 'cancelado') continue;
      if (!inPeriod(fin.vencimento, fin.createdAt?.toMillis?.(), period)) continue;
      const ref = (fin.referencia || '').trim();
      const f = resolveFilialLabel(fin.filialId, fin.filialNome);
      if (!passesFilialFilter(f.key)) continue;
      const val = Number(fin.valor) || 0;
      if (val <= 0) continue;

      const fb = getFilialBucket(f.key, f.label);

      if (fin.kind === 'receber') {
        if (ref && minutaNumbers.has(ref.toUpperCase())) continue;
        total.receitaOutras += val;
        fb.receitaOutras += val;
        getPlacaBucket('SEM PLACA').receitaOutras += val;
      } else {
        if (ref && (abastecimentoIds.has(ref) || manutencaoIds.has(ref))) continue;
        const cat = (fin.categoria || '').toLowerCase();
        const pb = getPlacaBucket('GERAL / FIXO');
        if (cat.includes('pedágio') || cat.includes('pedagio')) {
          total.pedagio += val;
          fb.pedagio += val;
          pb.pedagio += val;
        } else if (cat.includes('seguro') || cat.includes('licenc')) {
          total.seguroLicenc += val;
          fb.seguroLicenc += val;
          pb.seguroLicenc += val;
        } else if (cat.includes('abastec') || cat.includes('combust')) {
          total.combustivel += val;
          fb.combustivel += val;
          pb.combustivel += val;
        } else if (cat.includes('manut') || cat.includes('pneu')) {
          total.manutencao += val;
          fb.manutencao += val;
          pb.manutencao += val;
        } else if (cat.includes('terceiro') || cat.includes('agregado')) {
          total.freteTerceiros += val;
          fb.freteTerceiros += val;
          pb.freteTerceiros += val;
        } else {
          total.outrasDespesas += val;
          fb.outrasDespesas += val;
          pb.outrasDespesas += val;
        }
      }
    }

    const filList = Array.from(filialMap.values()).sort((a, b) => sumReceita(b) - sumReceita(a));
    const placaList = Array.from(placaMap.values()).sort((a, b) => sumReceita(b) - sumReceita(a));

    return { totals: total, byFilial: filList, byPlaca: placaList };
  }, [data, period, filialFilter, selectableFiliais]);

  const receitaTotal = sumReceita(totals);
  const custosTotal = sumCustos(totals);
  const resultado = receitaTotal - custosTotal;

  const activeRows = viewMode === 'filial' ? byFilial : byPlaca;
  const chartData = useMemo(
    () =>
      activeRows.slice(0, 12).map((b) => {
        const rec = sumReceita(b);
        const cus = sumCustos(b);
        return {
          nome: b.label.length > 18 ? `${b.label.slice(0, 16)}…` : b.label,
          Receita: Number(rec.toFixed(2)),
          Custos: Number(cus.toFixed(2)),
          Lucro: Number((rec - cus).toFixed(2)),
        };
      }),
    [activeRows],
  );

  const handleExport = () => {
    if (viewMode === 'consolidado') {
      exportToCsv(
        `dre-consolidado-${todayISO()}.csv`,
        ['Linha DRE', 'Valor (R$)', '% s/ Receita'],
        [
          ['(+) Receita de Fretes', totals.receitaFretes.toFixed(2), fmtPct(totals.receitaFretes, receitaTotal)],
          ['(+) Outras Receitas', totals.receitaOutras.toFixed(2), fmtPct(totals.receitaOutras, receitaTotal)],
          ['(=) Receita Bruta Total', receitaTotal.toFixed(2), '100,0%'],
          ['(-) Frete Terceiros', (-totals.freteTerceiros).toFixed(2), fmtPct(totals.freteTerceiros, receitaTotal)],
          ['(-) Combustível', (-totals.combustivel).toFixed(2), fmtPct(totals.combustivel, receitaTotal)],
          ['(-) Manutenção & Pneus', (-totals.manutencao).toFixed(2), fmtPct(totals.manutencao, receitaTotal)],
          ['(-) Pedágio', (-totals.pedagio).toFixed(2), fmtPct(totals.pedagio, receitaTotal)],
          ['(-) Seguro & Licenciamento', (-totals.seguroLicenc).toFixed(2), fmtPct(totals.seguroLicenc, receitaTotal)],
          ['(-) Outras Despesas', (-totals.outrasDespesas).toFixed(2), fmtPct(totals.outrasDespesas, receitaTotal)],
          ['(=) Resultado Operacional Líquido', resultado.toFixed(2), fmtPct(resultado, receitaTotal)],
        ],
      );
    } else {
      exportToCsv(
        `dre-por-${viewMode}-${todayISO()}.csv`,
        [viewMode === 'filial' ? 'Filial' : 'Placa', 'Receita', 'Frete Terc.', 'Combustível', 'Manutenção', 'Pedágio', 'Seguro/Lic.', 'Outras Desp.', 'Custos Totais', 'Lucro Líquido', 'Margem %'],
        activeRows.map((b) => {
          const rec = sumReceita(b);
          const cus = sumCustos(b);
          const luc = rec - cus;
          return [
            b.label,
            rec.toFixed(2),
            b.freteTerceiros.toFixed(2),
            b.combustivel.toFixed(2),
            b.manutencao.toFixed(2),
            b.pedagio.toFixed(2),
            b.seguroLicenc.toFixed(2),
            b.outrasDespesas.toFixed(2),
            cus.toFixed(2),
            luc.toFixed(2),
            fmtPct(luc, rec),
          ];
        }),
      );
    }
    onNotify('DRE exportado em CSV com sucesso.');
  };

  const dreLines = [
    { label: '(+) Receita de Fretes (Minutas / CT-e)', value: totals.receitaFretes, kind: 'in' as const },
    { label: '(+) Outras Receitas Financeiras', value: totals.receitaOutras, kind: 'in' as const },
    { label: '(=) Receita Bruta Total', value: receitaTotal, kind: 'sub' as const },
    { label: '(-) Frete Terceiros / Agregados', value: totals.freteTerceiros, kind: 'out' as const },
    { label: '(-) Combustível & Arla 32', value: totals.combustivel, kind: 'out' as const },
    { label: '(-) Manutenção, Oficina & Pneus', value: totals.manutencao, kind: 'out' as const },
    { label: '(-) Pedágios', value: totals.pedagio, kind: 'out' as const },
    { label: '(-) Seguro & Licenciamento', value: totals.seguroLicenc, kind: 'out' as const },
    { label: '(-) Outras Despesas Operacionais', value: totals.outrasDespesas, kind: 'out' as const },
    { label: '(=) Custos e Despesas Totais', value: custosTotal, kind: 'sub-out' as const },
    { label: '(=) Resultado Operacional Líquido', value: resultado, kind: 'total' as const },
  ];

  const hasAnyData = receitaTotal > 0 || custosTotal > 0;

  return (
    <div className="space-y-3">
      <PageHeader
        code="640"
        moduleName="Financeiro"
        title="DRE Gerencial — Filial & Placa"
        description={
          canSwitch
            ? 'Demonstrativo real de receitas, custos e lucro líquido sem duplicidade entre frota, viagens e financeiro.'
            : `Visão de lucro e custos da unidade ${activeFilial?.nome || 'vinculada'}.`
        }
        actions={
          <button
            type="button"
            disabled={!hasAnyData}
            onClick={handleExport}
            className={btnSecondaryCls}
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
        }
      />

      {/* Barra de filtros padronizada */}
      <Panel className="p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className={segmentedTrackCls}>
          <button
            type="button"
            onClick={() => setViewMode('consolidado')}
            className={segmentedBtnCls(viewMode === 'consolidado')}
          >
            Consolidado
          </button>
          <button
            type="button"
            onClick={() => setViewMode('filial')}
            className={segmentedBtnCls(viewMode === 'filial')}
          >
            Por Filial ({byFilial.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('placa')}
            className={segmentedBtnCls(viewMode === 'placa')}
          >
            Por Placa ({byPlaca.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSwitch && selectableFiliais.length > 1 && (
            <select
              value={filialFilter}
              onChange={(e) => setFilialFilter(e.target.value)}
              className="h-[28px] px-2 text-[11px] font-semibold text-[#0F172A] bg-white border border-[#94ACC7] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522]"
            >
              <option value="todas">Todas as filiais</option>
              {selectableFiliais.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.sigla ? `${f.nome} (${f.sigla})` : f.nome}
                </option>
              ))}
            </select>
          )}
          <div className={segmentedTrackCls}>
            {(
              [
                { key: 'mes', label: 'Este mês' },
                { key: '30d', label: '30d' },
                { key: '90d', label: '90d' },
                { key: 'ano', label: 'Ano' },
                { key: 'tudo', label: 'Tudo' },
              ] as Array<{ key: DrePeriod; label: string }>
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={segmentedBtnCls(period === p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiMetric
          label="Receita bruta"
          value={formatBRL(receitaTotal)}
          meta={`${totals.qtdDocs} minuta(s) ativa(s)`}
          accentClass="text-[#1565C0]"
        />
        <KpiMetric
          label="Custos & despesas"
          value={formatBRL(custosTotal)}
          meta={`${fmtPct(custosTotal, receitaTotal)} da receita`}
          accentClass="text-[#B45309]"
        />
        <KpiMetric
          label="Lucro operacional líquido"
          value={formatBRL(resultado)}
          meta={resultado >= 0 ? 'Operação superavitária' : 'Operação deficitária'}
          accentClass={resultado >= 0 ? 'text-[#15803D]' : 'text-red-700'}
        />
        <KpiMetric
          label="Margem operacional"
          value={fmtPct(resultado, receitaTotal)}
          meta="Resultado / Receita bruta"
          accentClass={resultado >= 0 ? 'text-[#15803D]' : 'text-red-700'}
        />
      </div>

      {!hasAnyData ? (
        <Panel>
          <EmptyState
            title="Sem movimentação financeira no período"
            description="Emita minutas (#001), lance abastecimentos (#438), manutenções (#439) ou títulos financeiros (#610/#620) para visualizar o DRE real."
          />
        </Panel>
      ) : viewMode === 'consolidado' ? (
        <Panel className="overflow-hidden">
          <div className="px-3.5 py-2.5 bg-[#F2F6FB] border-b border-[#C5D5E8] flex items-center justify-between">
            <span className="text-[12px] font-bold text-[#0F2438]">
              Demonstrativo do Resultado Operacional (DRE)
            </span>
            <span className="text-[11px] text-[#45607B]">
              Custos de frota e fretes já deduplicados automaticamente
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className={tableHeadRowCls}>
                  <th className="py-2 px-4">Estrutura DRE</th>
                  <th className="py-2 px-4 text-right w-40">Valor (R$)</th>
                  <th className="py-2 px-4 text-right w-28">% s/ Receita</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4ECF5]">
                {dreLines.map((line) => {
                  const isTotal = line.kind === 'total';
                  const isSub = line.kind === 'sub' || line.kind === 'sub-out';
                  return (
                    <tr
                      key={line.label}
                      className={
                        isTotal
                          ? resultado >= 0
                            ? 'bg-emerald-50 font-bold text-emerald-900 border-t-2 border-emerald-400'
                            : 'bg-red-50 font-bold text-red-900 border-t-2 border-red-400'
                          : isSub
                            ? 'bg-[#EEF4FB] font-bold text-[#0F2438]'
                            : 'bg-white hover:bg-[#F7FAFD]'
                      }
                    >
                      <td className={`py-2 px-4 ${!isSub && !isTotal ? 'pl-7 text-[#354E68]' : ''}`}>
                        {line.label}
                      </td>
                      <td
                        className={`py-2 px-4 text-right font-mono tabular-nums ${
                          line.kind === 'out' || line.kind === 'sub-out'
                            ? 'text-[#B45309]'
                            : line.kind === 'in'
                              ? 'text-[#1565C0]'
                              : ''
                        }`}
                      >
                        {line.kind === 'out' || line.kind === 'sub-out'
                          ? `- ${formatBRL(line.value)}`
                          : formatBRL(line.value)}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums text-[#45607B]">
                        {fmtPct(line.value, receitaTotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : (
        <div className="space-y-3">
          {chartData.length > 0 && (
            <Panel className="p-3.5">
              <div className="text-[12px] font-bold text-[#0F2438] mb-2.5">
                Comparativo: Receita × Custos × Lucro Líquido ({viewMode === 'filial' ? 'por Filial' : 'por Placa'})
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="nome" tick={{ fontSize: 11, fill: '#354E68' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#354E68' }}
                      tickFormatter={(v: number) =>
                        v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                      }
                    />
                    <Tooltip
                      formatter={(val: unknown) => formatBRL(Number(val) || 0)}
                      contentStyle={{ fontSize: 12, borderRadius: 2, borderColor: '#94ACC7' }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Receita" fill="#1565C0" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="Custos" fill="#D97706" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="Lucro" fill="#15803D" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          )}

          <Panel className="overflow-hidden">
            <div className="overflow-x-auto brudam-scroll">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className={tableHeadRowCls}>
                    <th className="py-2 px-3">{viewMode === 'filial' ? 'Filial / Unidade' : 'Placa / Veículo'}</th>
                    <th className="py-2 px-3 text-right">Receita</th>
                    <th className="py-2 px-3 text-right">Frete Terc.</th>
                    <th className="py-2 px-3 text-right">Combustível</th>
                    <th className="py-2 px-3 text-right">Manutenção</th>
                    <th className="py-2 px-3 text-right">Pedágio</th>
                    <th className="py-2 px-3 text-right">Seguro/Lic.</th>
                    <th className="py-2 px-3 text-right">Outras</th>
                    <th className="py-2 px-3 text-right">Lucro Líq.</th>
                    <th className="py-2 px-3 text-right">Margem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECF5]">
                  {activeRows.map((b) => {
                    const rec = sumReceita(b);
                    const cus = sumCustos(b);
                    const luc = rec - cus;
                    return (
                      <tr key={b.key} className="bg-white hover:bg-[#F3F8FD]">
                        <td className="py-2 px-3">
                          <div className="font-bold text-[#0F2438] font-sans">{b.label}</div>
                          {b.sublabel && (
                            <div className="text-[10px] text-[#4B637C]">{b.sublabel}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#1565C0] font-semibold">
                          {formatBRL(rec)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#354E68]">
                          {formatBRL(b.freteTerceiros)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#354E68]">
                          {formatBRL(b.combustivel)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#354E68]">
                          {formatBRL(b.manutencao)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#354E68]">
                          {formatBRL(b.pedagio)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#354E68]">
                          {formatBRL(b.seguroLicenc)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#354E68]">
                          {formatBRL(b.outrasDespesas)}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${
                            luc >= 0 ? 'text-[#15803D]' : 'text-red-700'
                          }`}
                        >
                          {formatBRL(luc)}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                            luc >= 0 ? 'text-[#15803D]' : 'text-red-700'
                          }`}
                        >
                          {fmtPct(luc, rec)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
