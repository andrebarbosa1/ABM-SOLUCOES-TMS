import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  ArrowUpRight,
  Database,
  FilePlus2,
  Truck,
  Calculator,
  Plane,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Ban,
} from 'lucide-react';
import {
  APPROVAL_CHANNEL_LABEL,
  MINUTA_STATUS_META,
  formatBRL,
  formatDateBR,
  isOcorrenciaAtiva,
} from '../../lib/tmsUtils';
import { buildWorkspaceAlerts } from '../../lib/alerts';
import { MinutaStatus, ModalType, ScreenCode, TmsDataState } from '../../lib/types';
import { GaugeMeter } from '../GaugeMeter';
import {
  PageHeader,
  Panel,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
} from '../UiPrimitives';

function renderStatusIcon(status: MinutaStatus) {
  switch (status) {
    case 'entregue':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />;
    case 'ocorrencia':
      return <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
    case 'cancelada':
      return <Ban className="w-3.5 h-3.5 text-red-600 shrink-0" />;
    case 'em_transito':
    case 'saiu_entrega':
      return <Truck className="w-3.5 h-3.5 text-blue-700 shrink-0" />;
    default:
      return <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  }
}

type PeriodFilter = 'tudo' | 'hoje' | '7d' | '30d' | 'mes';

function matchPeriod(isoDate: string | undefined, createdMs: number | undefined, period: PeriodFilter): boolean {
  if (period === 'tudo') return true;
  const now = new Date();
  let refDate: Date | null = null;
  if (createdMs && createdMs > 0) {
    refDate = new Date(createdMs);
  } else if (isoDate && /^\d{4}-\d{2}-\d{2}/.test(isoDate)) {
    const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
    refDate = new Date(y, m - 1, d);
  }
  if (!refDate) return true;

  if (period === 'hoje') {
    return (
      refDate.getFullYear() === now.getFullYear() &&
      refDate.getMonth() === now.getMonth() &&
      refDate.getDate() === now.getDate()
    );
  }
  if (period === 'mes') {
    return refDate.getFullYear() === now.getFullYear() && refDate.getMonth() === now.getMonth();
  }
  const days = period === '7d' ? 7 : 30;
  const cutoff = new Date(now.getTime() - days * 86400000);
  return refDate >= cutoff;
}

export function DashboardScreen({
  data,
  onNavigate,
  onSeedDemo,
  seeding,
  isFavorite,
  onToggleFavorite,
}: {
  data: TmsDataState;
  onNavigate: (code: ScreenCode) => void;
  onSeedDemo: () => Promise<void>;
  seeding: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [period, setPeriod] = useState<PeriodFilter>('tudo');
  const [modalFilter, setModalFilter] = useState<'todos' | ModalType>('todos');
  const alertsSummary = useMemo(() => buildWorkspaceAlerts(data), [data]);

  const filteredMinutas = useMemo(
    () =>
      data.minutas.filter((m) => {
        if (modalFilter !== 'todos' && m.modal !== modalFilter) return false;
        return matchPeriod(m.previsaoEntrega, m.createdAt?.toMillis?.(), period);
      }),
    [data.minutas, period, modalFilter],
  );

  const filteredColetas = useMemo(
    () => data.coletas.filter((c) => matchPeriod(c.dataColeta, c.createdAt?.toMillis?.(), period)),
    [data.coletas, period],
  );

  const filteredFinanceiro = useMemo(
    () => data.financeiro.filter((f) => matchPeriod(f.vencimento, f.createdAt?.toMillis?.(), period)),
    [data.financeiro, period],
  );

  const stats = useMemo(() => {
    const totalMinutas = filteredMinutas.length;
    const emTransito = filteredMinutas.filter(
      (m) => m.status === 'em_transito' || m.status === 'saiu_entrega',
    ).length;
    const entregues = filteredMinutas.filter((m) => m.status === 'entregue').length;
    const comOcorrencia = filteredMinutas.filter((m) => m.status === 'ocorrencia').length;
    const ocorrenciasAbertas = data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status)).length;

    const totalColetas = filteredColetas.length;
    const coletasConcluidas = filteredColetas.filter((c) => c.status === 'coletada').length;
    const coletasAbertas = filteredColetas.filter(
      (c) => c.status === 'pendente' || c.status === 'agendada' || c.status === 'em_rota',
    ).length;

    const totalVeiculos = data.vehicles.length;
    const veiculosDisponiveis = data.vehicles.filter((v) => v.status === 'disponivel').length;

    const freteTotal = filteredMinutas
      .filter((m) => m.status !== 'cancelada')
      .reduce((acc, m) => acc + (m.valorFrete || 0), 0);

    const aReceber = filteredFinanceiro
      .filter((f) => f.kind === 'receber' && f.status !== 'cancelado')
      .reduce((acc, f) => acc + (f.valor || 0), 0);
    const aPagar = filteredFinanceiro
      .filter((f) => f.kind === 'pagar' && f.status !== 'cancelado')
      .reduce((acc, f) => acc + (f.valor || 0), 0);

    const rodoviarioCount = filteredMinutas.filter((m) => m.modal === 'rodoviario').length;
    const aereoCount = filteredMinutas.filter((m) => m.modal === 'aereo').length;

    const pctEntregas = totalMinutas > 0 ? Math.round((entregues / totalMinutas) * 100) : 0;
    const pctColetas = totalColetas > 0 ? Math.round((coletasConcluidas / totalColetas) * 100) : 0;
    const pctSemOcorrencia =
      totalMinutas > 0 ? Math.round(((totalMinutas - comOcorrencia) / totalMinutas) * 100) : 100;
    const pctFrotaDisp =
      totalVeiculos > 0 ? Math.round((veiculosDisponiveis / totalVeiculos) * 100) : 0;

    return {
      totalMinutas,
      emTransito,
      entregues,
      ocorrenciasAbertas,
      totalColetas,
      coletasConcluidas,
      coletasAbertas,
      totalVeiculos,
      veiculosDisponiveis,
      freteTotal,
      aReceber,
      aPagar,
      rodoviarioCount,
      aereoCount,
      pctEntregas,
      pctColetas,
      pctSemOcorrencia,
      pctFrotaDisp,
    };
  }, [filteredMinutas, filteredColetas, filteredFinanceiro, data.ocorrencias, data.vehicles]);

  const statusChartData = useMemo(() => {
    const order: Array<keyof typeof MINUTA_STATUS_META> = [
      'emitida',
      'em_transito',
      'saiu_entrega',
      'entregue',
      'ocorrencia',
      'cancelada',
    ];
    return order.map((key) => ({
      name: MINUTA_STATUS_META[key].label,
      quantidade: filteredMinutas.filter((m) => m.status === key).length,
      color: MINUTA_STATUS_META[key].hex,
    }));
  }, [filteredMinutas]);

  const financeChartData = useMemo(
    () => [
      { nome: 'A Receber', valor: Number(stats.aReceber.toFixed(2)), color: '#1565C0' },
      { nome: 'A Pagar', valor: Number(stats.aPagar.toFixed(2)), color: '#F26522' },
      { nome: 'Fretes', valor: Number(stats.freteTotal.toFixed(2)), color: '#15803D' },
    ],
    [stats],
  );

  const isEmpty =
    data.minutas.length === 0 &&
    data.clients.length === 0 &&
    data.coletas.length === 0 &&
    !data.workspace?.seeded;

  const quoteGeneratedColetas = useMemo(
    () =>
      data.coletas.filter(
        (c) => Boolean(c.origemCotacaoNumero) && (c.status === 'pendente' || c.status === 'agendada'),
      ),
    [data.coletas],
  );

  const recentMinutas = filteredMinutas.slice(0, 7);

  return (
    <div className="space-y-4">
      <PageHeader
        code="000"
        moduleName="Gerência"
        title="Painel Operacional"
        description={
          data.workspace?.companyName
            ? `Indicadores em tempo real · ${data.workspace.companyName}`
            : 'Resumo de coletas, entregas, ocorrências, frota e financeiro.'
        }
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button type="button" onClick={() => onNavigate('210')} className={btnSecondaryCls}>
              <Calculator className="w-3.5 h-3.5" />
              Cotar (#210)
            </button>
            <button type="button" onClick={() => onNavigate('382')} className={btnSecondaryCls}>
              <Truck className="w-3.5 h-3.5" />
              Coleta (#382)
            </button>
            <button type="button" onClick={() => onNavigate('001')} className={btnPrimaryCls}>
              <FilePlus2 className="w-3.5 h-3.5" />
              Emitir Minuta (#001)
            </button>
          </>
        }
      />

      {quoteGeneratedColetas.length > 0 && (
        <Panel className="p-3.5 bg-[#FFF7ED] border-[#FDBA74] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-8 h-8 rounded bg-[#F26522] text-white flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9A3412]">
                {quoteGeneratedColetas.length === 1
                  ? `Nova coleta gerada! Cotação ${quoteGeneratedColetas[0].origemCotacaoNumero} aprovada por ${APPROVAL_CHANNEL_LABEL[quoteGeneratedColetas[0].aprovadoPorCanal || 'manual'] || 'Cliente'}`
                  : `${quoteGeneratedColetas.length} novas coletas geradas por cotações aprovadas`}
              </div>
              <div className="text-[11px] text-[#7C2D12] mt-0.5 truncate">
                {quoteGeneratedColetas
                  .slice(0, 3)
                  .map(
                    (c) =>
                      `${c.numero} · ${c.solicitante} (${c.origemCotacaoNumero} via ${APPROVAL_CHANNEL_LABEL[c.aprovadoPorCanal || 'manual'] || 'Cliente'})`,
                  )
                  .join('  |  ')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('382')}
            className={`${btnPrimaryCls} shrink-0`}
          >
            Ver em Coletas (#382)
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </Panel>
      )}

      {/* Period & Modal Dynamic Filter Strip */}
      <Panel className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-500 mr-1.5">Período:</span>
          {(
            [
              { id: 'tudo', label: 'Tudo' },
              { id: 'hoje', label: 'Hoje' },
              { id: '7d', label: '7 dias' },
              { id: '30d', label: '30 dias' },
              { id: 'mes', label: 'Este mês' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                period === p.id
                  ? 'bg-[#232E36] text-white'
                  : 'bg-[#EEF1F4] text-slate-700 hover:bg-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-500 mr-1.5">Modal:</span>
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'rodoviario', label: 'Rodoviário' },
              { id: 'aereo', label: 'Aéreo' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModalFilter(m.id)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                modalFilter === m.id
                  ? 'bg-[#F26522] text-white'
                  : 'bg-[#EEF1F4] text-slate-700 hover:bg-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </Panel>

      {isEmpty && (
        <Panel className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFF7F3] border-[#F6C4A9]">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-[#F26522] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-xs font-bold text-[#232E36]">
                Carregar base inicial de demonstração
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Popule 10 registros reais (clientes, veículo, motorista, tabela, minutas rodoviária e aérea,
                manifesto, coleta e fatura) para visualizar todos os medidores e gráficos ativos.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onSeedDemo()}
            className={btnPrimaryCls}
          >
            {seeding ? 'Carregando...' : 'Popular dados de exemplo'}
          </button>
        </Panel>
      )}

      {/* Compact ERP KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('382')}
          className="bg-white border border-[#D4DCE4] hover:border-[#F26522] rounded p-3.5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Coletas emitidas</span>
            <span className="font-mono text-[#F26522]">#382</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#232E36] mt-1">
            {stats.totalColetas}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {stats.coletasAbertas} em aberto
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('126')}
          className="bg-white border border-[#D4DCE4] hover:border-[#1565C0] rounded p-3.5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Em transferência</span>
            <span className="font-mono text-[#1565C0]">#126</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#1565C0] mt-1">
            {stats.emTransito}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {stats.rodoviarioCount} rodo · {stats.aereoCount} aéreo
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('126')}
          className="bg-white border border-[#D4DCE4] hover:border-emerald-600 rounded p-3.5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Entregas concluídas</span>
            <span className="font-mono text-emerald-700">#126</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {stats.entregues}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            de {stats.totalMinutas} minutas
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('510')}
          className="bg-white border border-[#D4DCE4] hover:border-amber-600 rounded p-3.5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Ocorrências / SAC</span>
            <span className="font-mono text-amber-700">#510</span>
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              stats.ocorrenciasAbertas > 0 ? 'text-amber-700' : 'text-[#232E36]'
            }`}
          >
            {stats.ocorrenciasAbertas}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {stats.ocorrenciasAbertas > 0 ? 'Aguardando tratativa' : 'Sem pendências'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('610')}
          className="col-span-2 lg:col-span-1 bg-white border border-[#D4DCE4] hover:border-[#232E36] rounded p-3.5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Total de fretes</span>
            <span className="font-mono text-slate-500">#610</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#232E36] mt-1.5">
            {formatBRL(stats.freteTotal)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Receber {formatBRL(stats.aReceber)}
          </div>
        </button>
      </div>

      {/* Signature Brudam Speedometer Gauges */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <GaugeMeter
          label="Coletas Realizadas"
          value={stats.pctColetas}
          subtitle={`${stats.coletasConcluidas} de ${stats.totalColetas} coletadas`}
          color="#F26522"
        />
        <GaugeMeter
          label="Entregas Realizadas"
          value={stats.pctEntregas}
          subtitle={`${stats.entregues} de ${stats.totalMinutas} entregues`}
          color="#15803D"
        />
        <GaugeMeter
          label="Índice Sem Ocorrência"
          value={stats.pctSemOcorrencia}
          subtitle="Qualidade operacional da malha"
          color="#1565C0"
        />
        <GaugeMeter
          label="Disponibilidade da Frota"
          value={stats.pctFrotaDisp}
          subtitle={`${stats.veiculosDisponiveis} de ${stats.totalVeiculos} disponíveis`}
          color="#0F766E"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <Panel className="lg:col-span-7 p-4">
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#EEF1F4]">
            <div>
              <h2 className="text-xs font-bold text-[#232E36]">
                Minutas por status operacional
              </h2>
              <p className="text-[11px] text-slate-500">Visão consolidada da fila de entregas</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('126')}
              className="text-[11px] font-semibold text-[#F26522] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Rastreamento (#126)
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  axisLine={{ stroke: '#D4DCE4' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [String(value), 'Minutas']}
                  contentStyle={{
                    borderRadius: '4px',
                    border: '1px solid #D4DCE4',
                    fontSize: '11px',
                  }}
                />
                <Bar dataKey="quantidade" radius={[3, 3, 0, 0]} maxBarSize={38}>
                  {statusChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-5 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#EEF1F4]">
              <div>
                <h2 className="text-xs font-bold text-[#232E36]">
                  Fluxo financeiro e modais
                </h2>
                <p className="text-[11px] text-slate-500">Contas a receber, pagar e fretes</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('610')}
                className="text-[11px] font-semibold text-[#F26522] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Financeiro (#610)
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
            <div className="h-36">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={financeChartData}
                  layout="vertical"
                  margin={{ top: 2, right: 16, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) =>
                      `R$${Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(1)}k` : v}`
                    }
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="nome"
                    width={72}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatBRL(Number(value)), 'Valor']}
                    contentStyle={{
                      borderRadius: '4px',
                      border: '1px solid #D4DCE4',
                      fontSize: '11px',
                    }}
                  />
                  <Bar dataKey="valor" radius={[0, 3, 3, 0]} maxBarSize={22}>
                    {financeChartData.map((entry) => (
                      <Cell key={entry.nome} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-[#EEF1F4]">
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="font-semibold text-[#232E36]">Mix rodoviário vs aéreo</span>
              <span className="font-mono tabular-nums text-slate-600">
                {stats.rodoviarioCount} rodo · {stats.aereoCount} aéreo
              </span>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden flex">
              <div
                className="h-full bg-[#232E36]"
                style={{
                  width: `${
                    stats.totalMinutas > 0
                      ? (stats.rodoviarioCount / stats.totalMinutas) * 100
                      : 0
                  }%`,
                }}
              />
              <div
                className="h-full bg-[#F26522]"
                style={{
                  width: `${
                    stats.totalMinutas > 0
                      ? (stats.aereoCount / stats.totalMinutas) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        </Panel>
      </div>

      {/* Central de Alertas e Vencimentos Próximos */}
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#F2F6FB] border-b border-[#C5D5E8]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F2438]">
            <span>Alertas e vencimentos próximos</span>
            <span className="font-mono tabular-nums text-[11px] font-semibold text-[#45607B]">
              · {alertsSummary.totalCount} pendente(s)
              {alertsSummary.criticalCount > 0 && (
                <span className="text-red-700"> · {alertsSummary.criticalCount} crítico(s)</span>
              )}
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <button
              type="button"
              onClick={() => onNavigate('437')}
              className="font-semibold text-[#1565C0] hover:underline cursor-pointer"
            >
              Vencimentos ({alertsSummary.vencimentosCount})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('610')}
              className="font-semibold text-[#1565C0] hover:underline cursor-pointer"
            >
              Financeiro ({alertsSummary.financeiroCount})
            </button>
          </div>
        </div>
        {alertsSummary.items.length === 0 ? (
          <div className="py-5 px-4 text-center text-xs text-slate-500">
            Nenhum vencimento de licenciamento, seguro, SLA ou título em atraso.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-[#E4ECF5]">
            {alertsSummary.items.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.target)}
                className="bg-white hover:bg-[#F3F8FD] px-3.5 py-2.5 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] font-bold text-[#0F2438] truncate">
                    {item.title}
                  </span>
                  <span
                    className={`text-[10px] font-bold shrink-0 whitespace-nowrap ${
                      item.severity === 'critico'
                        ? 'text-red-700'
                        : item.severity === 'atencao'
                          ? 'text-amber-700'
                          : 'text-[#1565C0]'
                    }`}
                  >
                    {item.kindLabel}
                  </span>
                </div>
                <div className="text-[11px] text-[#45607B] truncate mt-0.5">
                  {item.detail}
                </div>
              </button>
            ))}
          </div>
        )}
      </Panel>

      {/* Recent Remessas Grid with Brudam Status Icons */}
      <Panel>
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#F2F6FB] border-b border-[#C5D5E8]">
          <div className="text-xs font-bold text-[#232E36]">
            Últimas remessas e minutas emitidas
          </div>
          <button
            type="button"
            onClick={() => onNavigate('126')}
            className="text-[11px] font-semibold text-[#F26522] hover:underline cursor-pointer"
          >
            Abrir listagem completa ({filteredMinutas.length})
          </button>
        </div>

        {recentMinutas.length === 0 ? (
          <div className="py-8 px-6 text-center text-xs text-slate-500">
            Nenhuma minuta emitida ainda. Use o atalho{' '}
            <button
              type="button"
              onClick={() => onNavigate('001')}
              className="font-mono font-bold text-[#F26522] hover:underline cursor-pointer"
            >
              #001
            </button>{' '}
            para emitir sua primeira minuta.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white border-b border-[#D4DCE4] text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Minuta</th>
                  <th className="py-2 px-3">Modal</th>
                  <th className="py-2 px-3">Remetente</th>
                  <th className="py-2 px-3">Rota</th>
                  <th className="py-2 px-3 text-right">Frete</th>
                  <th className="py-2 px-3">Previsão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4] text-xs">
                {recentMinutas.map((m) => {
                  const st = MINUTA_STATUS_META[m.status];
                  return (
                    <tr
                      key={m.id}
                      onClick={() => onNavigate('126')}
                      className="hover:bg-[#FFF7F3] cursor-pointer transition-colors"
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {renderStatusIcon(m.status)}
                          <StatusText label={st.label} colorClass={st.colorClass} />
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#1565C0] whitespace-nowrap">
                        {m.numero}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          {m.modal === 'aereo' ? (
                            <Plane className="w-3.5 h-3.5 text-[#F26522]" />
                          ) : (
                            <Truck className="w-3.5 h-3.5 text-[#232E36]" />
                          )}
                          {m.modal === 'aereo' ? 'Aéreo' : 'Rodo'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-[#1E293B] max-w-[200px] truncate">
                        {m.remetente}
                      </td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                        {m.origem} → {m.destino}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#232E36] whitespace-nowrap">
                        {formatBRL(m.valorFrete)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateBR(m.previsaoEntrega)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
