import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Download } from 'lucide-react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import { updateRecord } from '../../lib/tmsService';
import {
  FINANCEIRO_STATUS_META,
  addDaysISO,
  exportToCsv,
  formatBRL,
  formatDateBR,
  todayISO,
} from '../../lib/tmsUtils';
import { FinanceiroEntry, TmsDataState } from '../../lib/types';
import {
  EmptyState,
  KpiMetric,
  PageHeader,
  Panel,
  StatusText,
  btnSecondaryCls,
  segmentedBtnCls,
  segmentedTrackCls,
  tableHeadRowCls,
} from '../UiPrimitives';

type Horizon = 'mes' | '30d' | '60d' | '90d' | 'tudo';

function readOpeningBalance(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function FluxoCaixaView({
  uid,
  data,
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const storageKey = `tms_fluxo_saldo_inicial_${uid || 'default'}`;
  const [saldoInicial, setSaldoInicial] = useState<number>(() => readOpeningBalance(storageKey));
  const [horizon, setHorizon] = useState<Horizon>('30d');
  const [statusView, setStatusView] = useState<'todos' | 'aberto' | 'pago'>('todos');
  const [busyId, setBusyId] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    void loadWorkspaceKv<{ saldoInicial: number }>(
      uid,
      'fluxo_saldo',
      { saldoInicial: readOpeningBalance(storageKey) },
      storageKey,
    ).then((cloud) => {
      if (active && cloud && typeof cloud === 'object' && Number.isFinite(Number(cloud.saldoInicial))) {
        setSaldoInicial(Number(cloud.saldoInicial));
      } else if (active && typeof cloud === 'number' && Number.isFinite(cloud)) {
        setSaldoInicial(cloud);
      }
    });
    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [uid, storageKey]);

  const handleSaldoChange = (raw: string) => {
    const parsed = Number(raw.replace(',', '.'));
    const next = Number.isFinite(parsed) ? parsed : 0;
    setSaldoInicial(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      // ignora indisponibilidade de storage
    }
    if (uid) {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        void saveWorkspaceKv(uid, 'fluxo_saldo', { saldoInicial: next }, storageKey);
      }, 800);
    }
  };

  const today = todayISO();

  const { rows, chartSeries, summary } = useMemo(() => {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const limitDate =
      horizon === '30d'
        ? addDaysISO(30)
        : horizon === '60d'
          ? addDaysISO(60)
          : horizon === '90d'
            ? addDaysISO(90)
            : '';

    const active = data.financeiro
      .filter((f) => f.status !== 'cancelado')
      .filter((f) => {
        if (statusView === 'aberto') return f.status === 'aberto' || f.status === 'vencido';
        if (statusView === 'pago') return f.status === 'pago';
        return true;
      })
      .filter((f) => {
        if (!f.vencimento) return horizon === 'tudo';
        if (horizon === 'tudo') return true;
        if (horizon === 'mes') return f.vencimento.startsWith(monthPrefix);
        return f.vencimento <= limitDate;
      })
      .sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || ''));

    let running = saldoInicial;
    let entradas = 0;
    let saidas = 0;
    let vencidoReceber = 0;
    let vencidoPagar = 0;

    const dayMap = new Map<string, { data: string; entradas: number; saidas: number; saldo: number }>();

    const enriched = active.map((f) => {
      const signed = f.kind === 'receber' ? f.valor : -f.valor;
      running += signed;
      if (f.kind === 'receber') entradas += f.valor;
      else saidas += f.valor;

      const isOverdue = f.status === 'vencido' || (f.status === 'aberto' && Boolean(f.vencimento) && f.vencimento < today);
      if (isOverdue) {
        if (f.kind === 'receber') vencidoReceber += f.valor;
        else vencidoPagar += f.valor;
      }

      const dKey = f.vencimento || today;
      const bucket = dayMap.get(dKey) ?? { data: dKey, entradas: 0, saidas: 0, saldo: running };
      if (f.kind === 'receber') bucket.entradas += f.valor;
      else bucket.saidas += f.valor;
      bucket.saldo = running;
      dayMap.set(dKey, bucket);

      return { ...f, saldoAcumulado: running, isOverdue };
    });

    const series = Array.from(dayMap.values())
      .sort((a, b) => a.data.localeCompare(b.data))
      .slice(-24)
      .map((b) => ({
        dia: formatDateBR(b.data).slice(0, 5),
        Entradas: Number(b.entradas.toFixed(2)),
        Saídas: Number(b.saidas.toFixed(2)),
        Saldo: Number(b.saldo.toFixed(2)),
      }));

    return {
      rows: enriched,
      chartSeries: series,
      summary: {
        entradas,
        saidas,
        saldoFinal: saldoInicial + entradas - saidas,
        vencidoReceber,
        vencidoPagar,
      },
    };
  }, [data.financeiro, horizon, statusView, saldoInicial, today]);

  const handleBaixar = async (entry: FinanceiroEntry) => {
    setBusyId(entry.id);
    try {
      await updateRecord('financeiro', entry.id, { status: 'pago' });
      await onRefresh();
      onNotify(`${entry.numero} baixado como pago.`);
    } catch {
      onNotify('Não foi possível baixar o título.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `fluxo-de-caixa-${todayISO()}.csv`,
      ['Vencimento', 'Tipo', 'Título', 'Parceiro', 'Categoria', 'Status', 'Valor (R$)', 'Saldo Acumulado (R$)'],
      rows.map((r) => [
        formatDateBR(r.vencimento),
        r.kind === 'receber' ? 'Entrada' : 'Saída',
        r.numero,
        r.parceiro,
        r.categoria,
        FINANCEIRO_STATUS_META[r.status].label,
        (r.kind === 'receber' ? r.valor : -r.valor).toFixed(2),
        r.saldoAcumulado.toFixed(2),
      ]),
    );
    onNotify('Fluxo de caixa exportado em CSV.');
  };

  return (
    <div className="space-y-3">
      <PageHeader
        code="645"
        moduleName="Financeiro"
        title="Fluxo de Caixa Projetado"
        description="Acompanhe entradas, saídas, títulos em atraso e saldo diário acumulado."
        actions={
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={handleExport}
            className={btnSecondaryCls}
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
        }
      />

      <Panel className="p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#173049]">
            <span>Saldo inicial (R$):</span>
            <input
              type="number"
              step="0.01"
              value={saldoInicial}
              onChange={(e) => handleSaldoChange(e.target.value)}
              className="w-28 h-[28px] px-2 text-[12px] font-mono tabular-nums text-right bg-white border border-[#94ACC7] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522]"
            />
          </label>
          <div className={segmentedTrackCls}>
            {(
              [
                { key: 'todos', label: 'Todos' },
                { key: 'aberto', label: 'Previstos' },
                { key: 'pago', label: 'Realizados' },
              ] as Array<{ key: 'todos' | 'aberto' | 'pago'; label: string }>
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStatusView(s.key)}
                className={segmentedBtnCls(statusView === s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className={segmentedTrackCls}>
          {(
            [
              { key: 'mes', label: 'Este mês' },
              { key: '30d', label: '30 dias' },
              { key: '60d', label: '60 dias' },
              { key: '90d', label: '90 dias' },
              { key: 'tudo', label: 'Tudo' },
            ] as Array<{ key: Horizon; label: string }>
          ).map((h) => (
            <button
              key={h.key}
              type="button"
              onClick={() => setHorizon(h.key)}
              className={segmentedBtnCls(horizon === h.key)}
            >
              {h.label}
            </button>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiMetric
          label="Entradas no período"
          value={formatBRL(summary.entradas)}
          meta={`${rows.filter((r) => r.kind === 'receber').length} recebimento(s)`}
          accentClass="text-[#15803D]"
        />
        <KpiMetric
          label="Saídas no período"
          value={formatBRL(summary.saidas)}
          meta={`${rows.filter((r) => r.kind === 'pagar').length} pagamento(s)`}
          accentClass="text-[#B45309]"
        />
        <KpiMetric
          label="Saldo projetado final"
          value={formatBRL(summary.saldoFinal)}
          meta={`Partindo de ${formatBRL(saldoInicial)}`}
          accentClass={summary.saldoFinal >= 0 ? 'text-[#1565C0]' : 'text-red-700'}
        />
        <KpiMetric
          label="Em atraso (Rec. / Pag.)"
          value={formatBRL(summary.vencidoReceber - summary.vencidoPagar)}
          meta={`Rec ${formatBRL(summary.vencidoReceber)} · Pag ${formatBRL(summary.vencidoPagar)}`}
          accentClass={summary.vencidoPagar > summary.vencidoReceber ? 'text-red-700' : 'text-[#1E3246]'}
        />
      </div>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState
            title="Nenhum lançamento encontrado para este horizonte"
            description="Ajuste o período ou registre faturas a receber (#610) e despesas a pagar (#620)."
          />
        </Panel>
      ) : (
        <>
          {chartSeries.length > 0 && (
            <Panel className="p-3.5">
              <div className="text-[12px] font-bold text-[#0F2438] mb-2.5">
                Evolução de Entradas, Saídas e Saldo Acumulado
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartSeries} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="dia" tick={{ fontSize: 11, fill: '#354E68' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#354E68' }}
                      tickFormatter={(v: number) =>
                        Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                      }
                    />
                    <Tooltip
                      formatter={(val: unknown) => formatBRL(Number(val) || 0)}
                      contentStyle={{ fontSize: 12, borderRadius: 2, borderColor: '#94ACC7' }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Entradas" fill="#16A34A" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="Saídas" fill="#D97706" radius={[2, 2, 0, 0]} />
                    <Line
                      type="monotone"
                      dataKey="Saldo"
                      stroke="#1565C0"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          )}

          <Panel className="overflow-hidden">
            <div className="overflow-x-auto brudam-scroll">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className={tableHeadRowCls}>
                    <th className="py-2 px-3">Vencimento</th>
                    <th className="py-2 px-3">Título</th>
                    <th className="py-2 px-3">Parceiro</th>
                    <th className="py-2 px-3">Categoria</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Entrada</th>
                    <th className="py-2 px-3 text-right">Saída</th>
                    <th className="py-2 px-3 text-right">Saldo Acum.</th>
                    <th className="py-2 px-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECF5]">
                  {rows.map((r) => {
                    const st = FINANCEIRO_STATUS_META[r.status];
                    return (
                      <tr
                        key={r.id}
                        className={r.isOverdue ? 'bg-red-50/60 hover:bg-red-50' : 'bg-white hover:bg-[#F3F8FD]'}
                      >
                        <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                          <span className={r.isOverdue ? 'text-red-700 font-bold' : 'text-[#1E293B]'}>
                            {formatDateBR(r.vencimento)}
                          </span>
                          {r.isOverdue && (
                            <span className="ml-1.5 text-[10px] font-sans font-bold text-red-700">
                              Atrasado
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono font-semibold text-[#1565C0] whitespace-nowrap">
                          {r.numero}
                        </td>
                        <td className="py-2 px-3 max-w-[210px] truncate text-[#0F2438] font-medium">
                          {r.parceiro}
                        </td>
                        <td className="py-2 px-3 text-[#45607B] whitespace-nowrap">
                          {r.categoria}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <StatusText label={st.label} colorClass={st.colorClass} />
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#15803D] font-semibold whitespace-nowrap">
                          {r.kind === 'receber' ? formatBRL(r.valor) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#B45309] font-semibold whitespace-nowrap">
                          {r.kind === 'pagar' ? formatBRL(r.valor) : '—'}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                            r.saldoAcumulado >= 0 ? 'text-[#0F2438]' : 'text-red-700'
                          }`}
                        >
                          {formatBRL(r.saldoAcumulado)}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {r.status !== 'pago' && (
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => void handleBaixar(r)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Baixar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
