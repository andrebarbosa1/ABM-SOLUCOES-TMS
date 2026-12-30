import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  MapPin,
  TrendingUp,
  Users,
  Building2,
} from 'lucide-react';
import {
  exportToCsv,
  formatBRL,
  formatDateBR,
} from '../../lib/tmsUtils';
import { Minuta, ModalType, TmsDataState } from '../../lib/types';
import { btnSecondaryCls, Panel } from '../UiPrimitives';

type PeriodKey = 'tudo' | 'mes' | '30d' | '90d';
type ReportTab = 'abc' | 'rotas' | 'filiais';

function getMinutaEmissionMs(m: Minuta): number | null {
  if (m.createdAt?.toMillis) return m.createdAt.toMillis();
  if (m.previsaoEntrega && /^\d{4}-\d{2}-\d{2}/.test(m.previsaoEntrega)) {
    const [y, mo, d] = m.previsaoEntrega.slice(0, 10).split('-').map(Number);
    return new Date(y, mo - 1, d).getTime();
  }
  return null;
}

function parseIsoDayMs(iso?: string): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, mo, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, mo - 1, d).getTime();
}

function inPeriod(m: Minuta, period: PeriodKey): boolean {
  if (period === 'tudo') return true;
  const ms = getMinutaEmissionMs(m);
  if (!ms) return true;
  const ref = new Date(ms);
  const now = new Date();
  if (period === 'mes') {
    return ref.getFullYear() === now.getFullYear() && ref.getMonth() === now.getMonth();
  }
  const days = period === '30d' ? 30 : 90;
  return ms >= now.getTime() - days * 86400000;
}

export function RelatoriosGerenciaisView({
  data,
  onExportCargos,
  onNotify,
}: {
  data: TmsDataState;
  onExportCargos: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [period, setPeriod] = useState<PeriodKey>('tudo');
  const [modalFilter, setModalFilter] = useState<'todos' | ModalType>('todos');
  const [filialFilter, setFilialFilter] = useState<string>('todas');
  const [activeTab, setActiveTab] = useState<ReportTab>('abc');

  const filialOptions = useMemo(() => {
    const set = new Set<string>();
    data.minutas.forEach((m) => {
      if (m.filialNome) set.add(m.filialNome);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data.minutas]);

  const filteredMinutas = useMemo(
    () =>
      data.minutas.filter((m) => {
        if (m.status === 'cancelada') return false;
        if (modalFilter !== 'todos' && m.modal !== modalFilter) return false;
        if (filialFilter !== 'todas' && (m.filialNome || 'Matriz') !== filialFilter) return false;
        return inPeriod(m, period);
      }),
    [data.minutas, modalFilter, filialFilter, period],
  );

  // Ocorrências vinculadas às minutas filtradas (por ID ou número)
  const ocorrenciasByMinuta = useMemo(() => {
    const map = new Map<string, number>();
    data.ocorrencias.forEach((o) => {
      if (o.minutaId) map.set(o.minutaId, (map.get(o.minutaId) ?? 0) + 1);
      if (o.minutaNumero) map.set(`NUM:${o.minutaNumero}`, (map.get(`NUM:${o.minutaNumero}`) ?? 0) + 1);
    });
    return map;
  }, [data.ocorrencias]);

  const hasOcorrencia = (m: Minuta): boolean =>
    m.status === 'ocorrencia' ||
    (ocorrenciasByMinuta.get(m.id) ?? 0) > 0 ||
    (ocorrenciasByMinuta.get(`NUM:${m.numero}`) ?? 0) > 0;

  const kpis = useMemo(() => {
    const total = filteredMinutas.length;
    const faturamento = filteredMinutas.reduce((s, m) => s + (m.valorFrete || 0), 0);
    const ticketMedio = total > 0 ? faturamento / total : 0;

    const entregues = filteredMinutas.filter((m) => m.status === 'entregue');
    let noPrazo = 0;
    let leadTimeSum = 0;
    let leadTimeCount = 0;

    entregues.forEach((m) => {
      const entregaIso = (m.dataEntrega || '').slice(0, 10);
      const prevIso = (m.previsaoEntrega || '').slice(0, 10);
      if (entregaIso && prevIso && entregaIso <= prevIso) noPrazo += 1;
      else if (entregaIso && !prevIso) noPrazo += 1;

      const emMs = m.createdAt?.toMillis ? m.createdAt.toMillis() : null;
      const entMs = parseIsoDayMs(m.dataEntrega);
      if (emMs && entMs && entMs >= emMs) {
        leadTimeSum += (entMs - emMs) / 86400000;
        leadTimeCount += 1;
      }
    });

    const comOcorrencia = filteredMinutas.filter(hasOcorrencia).length;
    const otifPct = entregues.length > 0 ? (noPrazo / entregues.length) * 100 : null;
    const leadTimeMedio = leadTimeCount > 0 ? leadTimeSum / leadTimeCount : null;
    const taxaOcorrenciaPct = total > 0 ? (comOcorrencia / total) * 100 : 0;

    return {
      total,
      entregues: entregues.length,
      noPrazo,
      otifPct,
      leadTimeMedio,
      comOcorrencia,
      taxaOcorrenciaPct,
      faturamento,
      ticketMedio,
    };
  }, [filteredMinutas, ocorrenciasByMinuta]);

  const curvaAbc = useMemo(() => {
    const map = new Map<string, { cliente: string; remessas: number; receita: number; noPrazo: number; entregues: number }>();
    filteredMinutas.forEach((m) => {
      const key = (m.remetente || 'Não identificado').trim();
      const prev = map.get(key) ?? { cliente: key, remessas: 0, receita: 0, noPrazo: 0, entregues: 0 };
      prev.remessas += 1;
      prev.receita += m.valorFrete || 0;
      if (m.status === 'entregue') {
        prev.entregues += 1;
        const ent = (m.dataEntrega || '').slice(0, 10);
        const pv = (m.previsaoEntrega || '').slice(0, 10);
        if (ent && pv && ent <= pv) prev.noPrazo += 1;
      }
      map.set(key, prev);
    });
    const totalReceita = filteredMinutas.reduce((s, m) => s + (m.valorFrete || 0), 0);
    const sorted = Array.from(map.values()).sort((a, b) => b.receita - a.receita);
    let acum = 0;
    return sorted.map((row) => {
      const pct = totalReceita > 0 ? (row.receita / totalReceita) * 100 : 0;
      acum += pct;
      const classe: 'A' | 'B' | 'C' = acum <= 80 || row === sorted[0] ? 'A' : acum <= 95 ? 'B' : 'C';
      return {
        ...row,
        pct,
        acumPct: Math.min(100, acum),
        classe,
        otifPct: row.entregues > 0 ? (row.noPrazo / row.entregues) * 100 : null,
      };
    });
  }, [filteredMinutas]);

  const performanceRotas = useMemo(() => {
    const map = new Map<
      string,
      {
        rota: string;
        remessas: number;
        receita: number;
        pesoKg: number;
        entregues: number;
        noPrazo: number;
        ocorrencias: number;
        leadSum: number;
        leadCount: number;
      }
    >();
    filteredMinutas.forEach((m) => {
      const rota = `${m.origem || '—'} → ${m.destino || '—'}`;
      const prev = map.get(rota) ?? {
        rota,
        remessas: 0,
        receita: 0,
        pesoKg: 0,
        entregues: 0,
        noPrazo: 0,
        ocorrencias: 0,
        leadSum: 0,
        leadCount: 0,
      };
      prev.remessas += 1;
      prev.receita += m.valorFrete || 0;
      prev.pesoKg += m.pesoKg || 0;
      if (hasOcorrencia(m)) prev.ocorrencias += 1;
      if (m.status === 'entregue') {
        prev.entregues += 1;
        const ent = (m.dataEntrega || '').slice(0, 10);
        const pv = (m.previsaoEntrega || '').slice(0, 10);
        if (ent && pv && ent <= pv) prev.noPrazo += 1;
        const emMs = m.createdAt?.toMillis ? m.createdAt.toMillis() : null;
        const entMs = parseIsoDayMs(m.dataEntrega);
        if (emMs && entMs && entMs >= emMs) {
          prev.leadSum += (entMs - emMs) / 86400000;
          prev.leadCount += 1;
        }
      }
      map.set(rota, prev);
    });
    return Array.from(map.values())
      .map((r) => ({
        ...r,
        otifPct: r.entregues > 0 ? (r.noPrazo / r.entregues) * 100 : null,
        leadMedio: r.leadCount > 0 ? r.leadSum / r.leadCount : null,
      }))
      .sort((a, b) => b.receita - a.receita);
  }, [filteredMinutas, ocorrenciasByMinuta]);

  const performanceFiliais = useMemo(() => {
    const map = new Map<
      string,
      { filial: string; remessas: number; receita: number; entregues: number; noPrazo: number; ocorrencias: number }
    >();
    filteredMinutas.forEach((m) => {
      const filial = m.filialNome || 'Matriz';
      const prev = map.get(filial) ?? {
        filial,
        remessas: 0,
        receita: 0,
        entregues: 0,
        noPrazo: 0,
        ocorrencias: 0,
      };
      prev.remessas += 1;
      prev.receita += m.valorFrete || 0;
      if (hasOcorrencia(m)) prev.ocorrencias += 1;
      if (m.status === 'entregue') {
        prev.entregues += 1;
        const ent = (m.dataEntrega || '').slice(0, 10);
        const pv = (m.previsaoEntrega || '').slice(0, 10);
        if (ent && pv && ent <= pv) prev.noPrazo += 1;
      }
      map.set(filial, prev);
    });
    return Array.from(map.values())
      .map((f) => ({
        ...f,
        otifPct: f.entregues > 0 ? (f.noPrazo / f.entregues) * 100 : null,
      }))
      .sort((a, b) => b.receita - a.receita);
  }, [filteredMinutas, ocorrenciasByMinuta]);

  const handleExportCurrent = () => {
    if (activeTab === 'abc') {
      exportToCsv(
        'curva_abc_clientes.csv',
        ['CLASSE', 'CLIENTE', 'REMESSAS', 'RECEITA', '% PARTICIPACAO', '% ACUMULADO', '% OTIF'],
        curvaAbc.map((r) => [
          r.classe,
          r.cliente,
          String(r.remessas),
          r.receita.toFixed(2),
          r.pct.toFixed(2),
          r.acumPct.toFixed(2),
          r.otifPct !== null ? r.otifPct.toFixed(1) : '—',
        ]),
      );
      onNotify('Curva ABC de clientes exportada em CSV.');
    } else if (activeTab === 'rotas') {
      exportToCsv(
        'performance_rotas_sla.csv',
        ['ROTA', 'REMESSAS', 'PESO KG', 'RECEITA', '% OTIF', 'LEAD TIME DIAS', 'OCORRENCIAS'],
        performanceRotas.map((r) => [
          r.rota,
          String(r.remessas),
          r.pesoKg.toFixed(1),
          r.receita.toFixed(2),
          r.otifPct !== null ? r.otifPct.toFixed(1) : '—',
          r.leadMedio !== null ? r.leadMedio.toFixed(1) : '—',
          String(r.ocorrencias),
        ]),
      );
      onNotify('Performance por rota exportada em CSV.');
    } else {
      exportToCsv(
        'performance_filiais_sla.csv',
        ['FILIAL', 'REMESSAS', 'RECEITA', 'ENTREGUES', 'NO PRAZO', '% OTIF', 'OCORRENCIAS'],
        performanceFiliais.map((f) => [
          f.filial,
          String(f.remessas),
          f.receita.toFixed(2),
          String(f.entregues),
          String(f.noPrazo),
          f.otifPct !== null ? f.otifPct.toFixed(1) : '—',
          String(f.ocorrencias),
        ]),
      );
      onNotify('Performance por filial exportada em CSV.');
    }
  };

  const chartData = curvaAbc.slice(0, 8).map((c) => ({
    name: c.cliente.length > 20 ? `${c.cliente.slice(0, 18)}…` : c.cliente,
    receita: Number(c.receita.toFixed(2)),
    classe: c.classe,
  }));

  const barColor = (classe: 'A' | 'B' | 'C') =>
    classe === 'A' ? '#0F2C4C' : classe === 'B' ? '#1565C0' : '#94A3B8';

  return (
    <div className="space-y-3 text-[#0F172A]">
      {/* Header & Filtros */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#DCE3EC]">
          <div>
            <h2 className="text-[14px] font-bold text-[#0F2438] leading-tight">
              Relatórios Gerenciais — SLA / OTIF & Curva ABC
            </h2>
            <p className="text-[11px] text-[#475569] mt-0.5">
              Indicadores reais de pontualidade, lead time, ocorrências e concentração de receita (em {formatDateBR(new Date().toISOString())}).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleExportCurrent} className={btnSecondaryCls}>
              <Download className="w-3.5 h-3.5" />
              Exportar visão (CSV)
            </button>
            <button type="button" onClick={onExportCargos} className={btnSecondaryCls}>
              <Download className="w-3.5 h-3.5" />
              Cargos e Funções (CSV)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 text-[11px]">
          <div>
            <label className="block font-semibold text-[#334155] mb-0.5">Período</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as PeriodKey)}
              className="h-[28px] px-2 bg-white border border-[#9FB3C8] rounded-[2px] text-[11px]"
            >
              <option value="tudo">Todo o histórico</option>
              <option value="mes">Mês atual</option>
              <option value="30d">Últimos 30 dias</option>
              <option value="90d">Últimos 90 dias</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#334155] mb-0.5">Modal</label>
            <select
              value={modalFilter}
              onChange={(e) => setModalFilter(e.target.value as 'todos' | ModalType)}
              className="h-[28px] px-2 bg-white border border-[#9FB3C8] rounded-[2px] text-[11px]"
            >
              <option value="todos">Todos os modais</option>
              <option value="rodoviario">Rodoviário</option>
              <option value="aereo">Aéreo</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#334155] mb-0.5">Filial</label>
            <select
              value={filialFilter}
              onChange={(e) => setFilialFilter(e.target.value)}
              className="h-[28px] px-2 bg-white border border-[#9FB3C8] rounded-[2px] text-[11px]"
            >
              <option value="todas">Todas as filiais</option>
              {filialOptions.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          <div className="ml-auto text-[#475569]">
            Base analisada: <strong className="font-mono">{kpis.total}</strong> remessa(s) válida(s)
          </div>
        </div>
      </Panel>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white border border-[#CBD5E1] border-t-[3px] border-t-[#0D7A5F] rounded-[3px] px-3.5 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569]">
            SLA / OTIF (No Prazo)
          </div>
          <div className={`text-[22px] font-extrabold font-mono tabular-nums leading-tight mt-1 ${
            kpis.otifPct === null ? 'text-slate-400' : kpis.otifPct >= 90 ? 'text-[#0D7A5F]' : kpis.otifPct >= 75 ? 'text-amber-700' : 'text-red-700'
          }`}>
            {kpis.otifPct !== null ? `${kpis.otifPct.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">
            {kpis.noPrazo} de {kpis.entregues} entregue(s) no prazo
          </div>
        </div>

        <div className="bg-white border border-[#CBD5E1] border-t-[3px] border-t-[#1565C0] rounded-[3px] px-3.5 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569]">
            Lead Time Médio
          </div>
          <div className="text-[22px] font-extrabold font-mono tabular-nums leading-tight mt-1 text-[#1565C0]">
            {kpis.leadTimeMedio !== null ? `${kpis.leadTimeMedio.toFixed(1)} d` : '—'}
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">
            Emissão até baixa de entrega
          </div>
        </div>

        <div className="bg-white border border-[#CBD5E1] border-t-[3px] border-t-[#D97706] rounded-[3px] px-3.5 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569]">
            Taxa de Ocorrências
          </div>
          <div className={`text-[22px] font-extrabold font-mono tabular-nums leading-tight mt-1 ${
            kpis.taxaOcorrenciaPct <= 5 ? 'text-[#0D7A5F]' : kpis.taxaOcorrenciaPct <= 15 ? 'text-amber-700' : 'text-red-700'
          }`}>
            {kpis.taxaOcorrenciaPct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">
            {kpis.comOcorrencia} remessa(s) com ocorrência
          </div>
        </div>

        <div className="bg-white border border-[#CBD5E1] border-t-[3px] border-t-[#0F2C4C] rounded-[3px] px-3.5 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569]">
            Receita / Ticket Médio
          </div>
          <div className="text-[20px] font-extrabold font-mono tabular-nums leading-tight mt-1 text-[#0F2C4C]">
            {formatBRL(kpis.faturamento)}
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">
            Ticket médio: <span className="font-mono font-semibold">{formatBRL(kpis.ticketMedio)}</span>
          </div>
        </div>
      </div>

      {/* Sub-abas */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[#9FB3C8]">
        {[
          { id: 'abc' as const, label: 'Curva ABC de Clientes', icon: <Users className="w-3.5 h-3.5" /> },
          { id: 'rotas' as const, label: 'SLA por Rota', icon: <MapPin className="w-3.5 h-3.5" /> },
          { id: 'filiais' as const, label: 'Desempenho por Filial', icon: <Building2 className="w-3.5 h-3.5" /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold border border-b-0 rounded-t-[3px] cursor-pointer transition-colors ${
              activeTab === t.id
                ? 'bg-white border-[#9FB3C8] text-[#0F2438]'
                : 'bg-[#E9EFF6] border-transparent text-[#475569] hover:text-[#0F2438]'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Conteúdo das abas */}
      {activeTab === 'abc' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <Panel className="lg:col-span-5 p-3.5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[12px] font-bold text-[#0F2438] flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#1565C0]" />
                Concentração de Receita (Top 8)
              </h3>
              <span className="text-[10px] text-[#64748B]">A ≤80% · B ≤95% · C &gt;95%</span>
            </div>
            {chartData.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">Sem remessas no período selecionado.</div>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => `R$${Math.round(v / 1000)}k`} />
                    <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(val) => formatBRL(Number(val ?? 0))} />
                    <Bar dataKey="receita" radius={[0, 3, 3, 0]}>
                      {chartData.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={barColor(entry.classe)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>

          <Panel className="lg:col-span-7 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#F2F6FB] border-b border-[#C5D5E8] text-[10px] font-bold uppercase text-[#334155]">
                    <th className="py-2 px-3 text-center w-14">Classe</th>
                    <th className="py-2 px-3">Cliente (Remetente)</th>
                    <th className="py-2 px-2 text-right">Remessas</th>
                    <th className="py-2 px-3 text-right">Receita</th>
                    <th className="py-2 px-2 text-right">% Part.</th>
                    <th className="py-2 px-2 text-right">% Acum.</th>
                    <th className="py-2 px-2 text-right">OTIF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F4]">
                  {curvaAbc.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Nenhum cliente encontrado para os filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    curvaAbc.map((row) => (
                      <tr key={row.cliente} className="hover:bg-[#F8FAFC]">
                        <td className="py-2 px-3 text-center">
                          <span
                            className={`inline-block w-5 text-center font-mono font-bold text-[10px] rounded-[2px] border ${
                              row.classe === 'A'
                                ? 'bg-[#E6F0FA] text-[#0F2C4C] border-[#9BBCE1]'
                                : row.classe === 'B'
                                  ? 'bg-[#EEF6FF] text-[#1565C0] border-[#BFDBFE]'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                            }`}
                          >
                            {row.classe}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-semibold text-[#0F2438] max-w-[200px] truncate">{row.cliente}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{row.remessas}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{formatBRL(row.receita)}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{row.pct.toFixed(1)}%</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-[#64748B]">{row.acumPct.toFixed(1)}%</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {row.otifPct !== null ? `${row.otifPct.toFixed(0)}%` : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {activeTab === 'rotas' && (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F2F6FB] border-b border-[#C5D5E8] text-[10px] font-bold uppercase text-[#334155]">
                  <th className="py-2 px-3">Rota (Origem → Destino)</th>
                  <th className="py-2 px-3 text-right">Remessas</th>
                  <th className="py-2 px-3 text-right">Peso (kg)</th>
                  <th className="py-2 px-3 text-right">Receita</th>
                  <th className="py-2 px-3 text-right">SLA / OTIF</th>
                  <th className="py-2 px-3 text-right">Lead Time</th>
                  <th className="py-2 px-3 text-right">Ocorrências</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4]">
                {performanceRotas.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Nenhuma rota registrada para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  performanceRotas.map((r) => (
                    <tr key={r.rota} className="hover:bg-[#F8FAFC]">
                      <td className="py-2 px-3 font-semibold text-[#0F2438]">{r.rota}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{r.remessas}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{r.pesoKg.toFixed(0)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{formatBRL(r.receita)}</td>
                      <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${
                        r.otifPct === null ? 'text-slate-400' : r.otifPct >= 90 ? 'text-[#0D7A5F]' : r.otifPct >= 75 ? 'text-amber-700' : 'text-red-700'
                      }`}>
                        {r.otifPct !== null ? `${r.otifPct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {r.leadMedio !== null ? `${r.leadMedio.toFixed(1)} d` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        <span className={r.ocorrencias > 0 ? 'text-red-700 font-bold' : 'text-slate-500'}>
                          {r.ocorrencias}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {activeTab === 'filiais' && (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F2F6FB] border-b border-[#C5D5E8] text-[10px] font-bold uppercase text-[#334155]">
                  <th className="py-2 px-3">Unidade / Filial</th>
                  <th className="py-2 px-3 text-right">Remessas</th>
                  <th className="py-2 px-3 text-right">Receita</th>
                  <th className="py-2 px-3 text-right">Entregues</th>
                  <th className="py-2 px-3 text-right">No Prazo</th>
                  <th className="py-2 px-3 text-right">SLA / OTIF</th>
                  <th className="py-2 px-3 text-right">Ocorrências</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4]">
                {performanceFiliais.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Nenhum dado por filial para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  performanceFiliais.map((f) => (
                    <tr key={f.filial} className="hover:bg-[#F8FAFC]">
                      <td className="py-2 px-3 font-semibold text-[#0F2438]">{f.filial}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{f.remessas}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{formatBRL(f.receita)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{f.entregues}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{f.noPrazo}</td>
                      <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${
                        f.otifPct === null ? 'text-slate-400' : f.otifPct >= 90 ? 'text-[#0D7A5F]' : f.otifPct >= 75 ? 'text-amber-700' : 'text-red-700'
                      }`}>
                        {f.otifPct !== null ? `${f.otifPct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        <span className={f.ocorrencias > 0 ? 'text-red-700 font-bold' : 'text-slate-500'}>
                          {f.ocorrencias}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
