import React, { useEffect, useMemo, useState } from 'react';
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
import { Download, Save, Target } from 'lucide-react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import { exportToCsv, formatBRL } from '../../lib/tmsUtils';
import { TmsDataState } from '../../lib/types';
import { btnPrimaryCls, btnSecondaryCls, Panel } from '../UiPrimitives';

function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function loadMetas(uid: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`tms_metas_filial_${uid}`);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function MetasFilialView({
  uid,
  data,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [mesRef, setMesRef] = useState(currentMonthKey());
  const [metas, setMetas] = useState<Record<string, number>>(() => loadMetas(uid));
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    void loadWorkspaceKv<Record<string, number>>(
      uid,
      'metas_filial',
      {},
      `tms_metas_filial_${uid}`,
    ).then((cloud) => {
      if (active && cloud && typeof cloud === 'object') setMetas(cloud);
    });
    return () => {
      active = false;
    };
  }, [uid]);

  const filiais = useMemo(() => {
    const names = new Set<string>();
    names.add(data.workspace?.companyName || 'Matriz');
    data.cadastrosGerais
      .filter((c) => c.categoria === 'filial' && c.ativo)
      .forEach((f) => names.add(f.nome));
    data.minutas.forEach((m) => {
      if (m.filialNome) names.add(m.filialNome);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [data.workspace?.companyName, data.cadastrosGerais, data.minutas]);

  const rows = useMemo(() => {
    return filiais.map((filial) => {
      const realizado = data.minutas
        .filter((m) => {
          if (m.status === 'cancelada') return false;
          const mFilial = m.filialNome || data.workspace?.companyName || 'Matriz';
          if (mFilial !== filial) return false;
          const ms = m.createdAt?.toMillis?.();
          if (ms) {
            const d = new Date(ms);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            return key === mesRef;
          }
          return (m.previsaoEntrega || '').slice(0, 7) === mesRef;
        })
        .reduce((s, m) => s + (m.valorFrete || 0), 0);

      const qtdMinutas = data.minutas.filter((m) => {
        if (m.status === 'cancelada') return false;
        const mFilial = m.filialNome || data.workspace?.companyName || 'Matriz';
        if (mFilial !== filial) return false;
        const ms = m.createdAt?.toMillis?.();
        if (ms) {
          const d = new Date(ms);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === mesRef;
        }
        return (m.previsaoEntrega || '').slice(0, 7) === mesRef;
      }).length;

      const metaKey = `${mesRef}::${filial}`;
      const meta = metas[metaKey] ?? 0;
      const pct = meta > 0 ? (realizado / meta) * 100 : null;
      return { filial, metaKey, meta, realizado, qtdMinutas, pct, falta: Math.max(0, meta - realizado) };
    });
  }, [filiais, data.minutas, data.workspace?.companyName, mesRef, metas]);

  const totals = useMemo(() => {
    const totalMeta = rows.reduce((s, r) => s + r.meta, 0);
    const totalRealizado = rows.reduce((s, r) => s + r.realizado, 0);
    const pct = totalMeta > 0 ? (totalRealizado / totalMeta) * 100 : null;
    return { totalMeta, totalRealizado, pct };
  }, [rows]);

  const handleSave = () => {
    const next = { ...metas };
    Object.entries(drafts).forEach(([key, raw]) => {
      const val = Math.max(0, Number(String(raw).replace(',', '.')) || 0);
      next[key] = val;
    });
    setMetas(next);
    setDrafts({});
    void saveWorkspaceKv(uid, 'metas_filial', next, `tms_metas_filial_${uid}`);
    onNotify(`Metas de ${mesRef} salvas na nuvem!`);
  };

  const chartData = rows.map((r) => ({
    filial: r.filial.length > 16 ? `${r.filial.slice(0, 14)}…` : r.filial,
    Meta: Number(r.meta.toFixed(2)),
    Realizado: Number(r.realizado.toFixed(2)),
  }));

  return (
    <div className="space-y-3 text-[#0F172A]">
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#DCE3EC]">
          <div>
            <h2 className="text-[14px] font-bold text-[#0F2438] flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#1565C0]" />
              Metas Mensais de Faturamento por Filial
            </h2>
            <p className="text-[11px] text-[#475569] mt-0.5">
              Defina a meta de cada unidade e acompanhe o realizado a partir das minutas emitidas no mês.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={mesRef}
              onChange={(e) => setMesRef(e.target.value)}
              className="h-[30px] px-2 bg-white border border-[#9FB3C8] rounded-[3px] text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => {
                exportToCsv(
                  `metas_filiais_${mesRef}.csv`,
                  ['MES', 'FILIAL', 'META', 'REALIZADO', 'MINUTAS', '% ATINGIDO'],
                  rows.map((r) => [
                    mesRef,
                    r.filial,
                    r.meta.toFixed(2),
                    r.realizado.toFixed(2),
                    String(r.qtdMinutas),
                    r.pct !== null ? r.pct.toFixed(1) : '—',
                  ]),
                );
                onNotify('Metas exportadas em CSV.');
              }}
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={Object.keys(drafts).length === 0}
              className={btnPrimaryCls}
            >
              <Save className="w-3.5 h-3.5" />
              Salvar metas
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="bg-[#F8FAFC] border border-[#CBD5E1] border-t-[3px] border-t-[#0F2C4C] rounded-[3px] px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-[#475569]">Meta Consolidada</div>
            <div className="text-xl font-extrabold font-mono text-[#0F2C4C] mt-0.5">{formatBRL(totals.totalMeta)}</div>
          </div>
          <div className="bg-[#F8FAFC] border border-[#CBD5E1] border-t-[3px] border-t-[#0D7A5F] rounded-[3px] px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-[#475569]">Realizado no Mês</div>
            <div className="text-xl font-extrabold font-mono text-[#0D7A5F] mt-0.5">{formatBRL(totals.totalRealizado)}</div>
          </div>
          <div className="bg-[#F8FAFC] border border-[#CBD5E1] border-t-[3px] border-t-[#1565C0] rounded-[3px] px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-[#475569]">% Atingido</div>
            <div className="text-xl font-extrabold font-mono text-[#1565C0] mt-0.5">
              {totals.pct !== null ? `${totals.pct.toFixed(1)}%` : '—'}
            </div>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <Panel className="lg:col-span-7 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F2F6FB] border-b border-[#C5D5E8] text-[10px] font-bold uppercase text-[#334155]">
                  <th className="py-2 px-3">Filial / Unidade</th>
                  <th className="py-2 px-3 text-right w-36">Meta (R$)</th>
                  <th className="py-2 px-3 text-right">Realizado</th>
                  <th className="py-2 px-2 text-right">Minutas</th>
                  <th className="py-2 px-3 w-36">Progresso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4]">
                {rows.map((r) => {
                  const pctClamped = r.pct !== null ? Math.min(100, Math.max(0, r.pct)) : 0;
                  return (
                    <tr key={r.filial} className="hover:bg-[#F8FAFC]">
                      <td className="py-2 px-3 font-semibold text-[#0F2438]">{r.filial}</td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={drafts[r.metaKey] ?? (r.meta ? String(r.meta) : '')}
                          onChange={(e) => setDrafts((p) => ({ ...p, [r.metaKey]: e.target.value }))}
                          placeholder="0,00"
                          className="w-28 h-[26px] px-2 text-right font-mono bg-white border border-[#9FB3C8] rounded-[2px] text-[11px]"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-[#0D7A5F]">
                        {formatBRL(r.realizado)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono">{r.qtdMinutas}</td>
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className={`h-full ${
                                r.pct !== null && r.pct >= 100
                                  ? 'bg-[#0D7A5F]'
                                  : r.pct !== null && r.pct >= 70
                                    ? 'bg-[#1565C0]'
                                    : 'bg-amber-500'
                              }`}
                              style={{ width: `${pctClamped}%` }}
                            />
                          </div>
                          <span className="font-mono text-[10px] font-bold w-10 text-right">
                            {r.pct !== null ? `${r.pct.toFixed(0)}%` : '—'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="lg:col-span-5 p-3.5">
          <h3 className="text-[12px] font-bold text-[#0F2438] mb-2">Meta vs. Realizado ({mesRef})</h3>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="filial" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `R$${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val) => formatBRL(Number(val ?? 0))} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Meta" fill="#0F2C4C" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Realizado" fill="#0D7A5F" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
    </div>
  );
}
