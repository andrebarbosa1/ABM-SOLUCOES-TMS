import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  Navigation,
  Printer,
  RefreshCw,
  Search,
  Settings,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DOC_READ_FILTERS,
  DocReadFilter,
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatKg,
  matchMinutaByBarcodeWithFilter,
  MINUTA_STATUS_META,
  parseNfeBarcode,
} from '../../lib/tmsUtils';
import { addMinutaEventAndStatus, updateRecord } from '../../lib/tmsService';
import { Minuta, ScreenCode, TmsDataState } from '../../lib/types';
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { VolumeLabelsModal } from '../BarcodeLabelsModal';
import { DactePreviewModal } from '../DactePreviewModal';

const inputCls =
  'h-[26px] w-full bg-white border border-[#B8B8B8] rounded-[2px] px-2 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';
const selCls =
  'h-[26px] w-full bg-white border border-[#B8B8B8] rounded-[2px] px-1.5 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';

const STATUS_BAR_COLORS: Record<string, string> = {
  emitida: '#334155',
  em_transito: '#1D4ED8',
  saiu_entrega: '#EA580C',
  entregue: '#15803D',
  ocorrencia: '#B91C1C',
  cancelada: '#94A3B8',
};

const MODAL_PIE_COLORS = ['#0F2C4C', '#0284C7'];

function KpiCard({
  label,
  value,
  sub,
  topColor,
}: {
  label: string;
  value: string | number;
  sub?: string;
  topColor: string;
}) {
  return (
    <div
      className="bg-white border border-[#CCCCCC] px-3 py-2.5 flex flex-col justify-between"
      style={{ borderTop: `3px solid ${topColor}` }}
    >
      <div className="text-[10px] font-bold uppercase tracking-wide text-[#555]">{label}</div>
      <div className="text-[20px] font-bold font-mono tabular-nums text-[#111] mt-1 leading-tight">
        {value}
      </div>
      {sub && <div className="text-[10px] text-[#666] mt-0.5 truncate">{sub}</div>}
    </div>
  );
}

// =============================================================================
// 1. PAINEL OPERACIONAL (KPIs, gráficos e feed operacional)
// =============================================================================
export function PainelOperacionalView({
  data,
  onRefresh,
  onNotify,
}: {
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [feedFilter, setFeedFilter] = useState<'todos' | 'minuta' | 'coleta' | 'manifesto' | 'ocorrencia'>('todos');
  const [refreshing, setRefreshing] = useState(false);

  const metrics = useMemo(() => {
    const emTransito = data.minutas.filter(
      (m) => m.status === 'em_transito' || m.status === 'saiu_entrega',
    ).length;
    const entregues = data.minutas.filter((m) => m.status === 'entregue').length;
    const emitidas = data.minutas.filter((m) => m.status === 'emitida').length;
    const coletasPendentes = data.coletas.filter(
      (c) => c.status === 'pendente' || c.status === 'agendada' || c.status === 'em_rota',
    ).length;
    const ocorrenciasAtivas = data.ocorrencias.filter(
      (o) => o.status !== 'resolvida' && o.status !== 'estornada',
    ).length;
    const viagensAtivas = data.manifestos.filter(
      (m) => m.status === 'aberto' || m.status === 'em_viagem',
    ).length;
    const totalFrete = data.minutas
      .filter((m) => m.status !== 'cancelada')
      .reduce((acc, m) => acc + (m.valorFrete || 0), 0);
    const veiculosEmViagem = data.vehicles.filter((v) => v.status === 'em_viagem').length;
    const veiculosDisponiveis = data.vehicles.filter((v) => v.status === 'disponivel').length;

    return {
      emTransito,
      entregues,
      emitidas,
      coletasPendentes,
      ocorrenciasAtivas,
      viagensAtivas,
      totalFrete,
      veiculosEmViagem,
      veiculosDisponiveis,
    };
  }, [data]);

  const statusChartData = useMemo(() => {
    const order: Array<keyof typeof STATUS_BAR_COLORS> = [
      'emitida',
      'em_transito',
      'saiu_entrega',
      'entregue',
      'ocorrencia',
      'cancelada',
    ];
    return order.map((key) => ({
      key,
      name: MINUTA_STATUS_META[key as keyof typeof MINUTA_STATUS_META]?.label ?? key,
      total: data.minutas.filter((m) => m.status === key).length,
      color: STATUS_BAR_COLORS[key],
    }));
  }, [data.minutas]);

  const modalChartData = useMemo(() => {
    const rod = data.minutas.filter((m) => m.modal === 'rodoviario' && m.status !== 'cancelada').length;
    const aer = data.minutas.filter((m) => m.modal === 'aereo' && m.status !== 'cancelada').length;
    return [
      { name: 'Rodoviário', value: rod },
      { name: 'Aéreo', value: aer },
    ];
  }, [data.minutas]);

  const feedItems = useMemo(() => {
    const toMs = (ts?: { toDate?: () => Date } | null, fallbackDate?: string) => {
      if (ts && typeof ts.toDate === 'function') return ts.toDate().getTime();
      if (fallbackDate) {
        const parsed = Date.parse(fallbackDate);
        if (!Number.isNaN(parsed)) return parsed;
      }
      return 0;
    };

    const items: Array<{
      id: string;
      tipo: 'minuta' | 'coleta' | 'manifesto' | 'ocorrencia';
      codigo: string;
      titulo: string;
      detalhe: string;
      status: string;
      sortMs: number;
      dataRef: string;
    }> = [];

    data.minutas.forEach((m) => {
      items.push({
        id: `min-${m.id}`,
        tipo: 'minuta',
        codigo: m.numero,
        titulo: `${m.remetente} → ${m.destinatario}`,
        detalhe: `${m.origem} → ${m.destino} · ${formatBRL(m.valorFrete)}`,
        status: MINUTA_STATUS_META[m.status]?.label ?? m.status,
        sortMs: toMs(m.updatedAt || m.createdAt, m.previsaoEntrega),
        dataRef: formatDateBR(m.previsaoEntrega),
      });
    });

    data.coletas.forEach((c) => {
      items.push({
        id: `col-${c.id}`,
        tipo: 'coleta',
        codigo: c.numero,
        titulo: `Coleta: ${c.solicitante}`,
        detalhe: `${c.cidadeUf} · ${c.volumes} vol · ${formatKg(c.pesoKg)}`,
        status: c.status.replace('_', ' ').toUpperCase(),
        sortMs: toMs(c.updatedAt || c.createdAt, c.dataColeta),
        dataRef: formatDateBR(c.dataColeta),
      });
    });

    data.manifestos.forEach((mf) => {
      items.push({
        id: `man-${mf.id}`,
        tipo: 'manifesto',
        codigo: mf.numero,
        titulo: `Viagem: ${mf.motoristaNome || 'A definir'} (${mf.veiculoPlaca || '—'})`,
        detalhe: `${mf.origem} → ${mf.destino} · ${mf.minutaIds.length} doc(s)`,
        status: mf.status.replace('_', ' ').toUpperCase(),
        sortMs: toMs(mf.updatedAt || mf.createdAt, mf.dataSaida),
        dataRef: formatDateBR(mf.dataSaida),
      });
    });

    data.ocorrencias.forEach((oc) => {
      items.push({
        id: `oc-${oc.id}`,
        tipo: 'ocorrencia',
        codigo: oc.minutaNumero || oc.codigo,
        titulo: `Ocorrência ${oc.codigo}: ${oc.motivo}`,
        detalhe: oc.descricao || oc.responsavel || 'Sem detalhes adicionais',
        status: oc.status.replace('_', ' ').toUpperCase(),
        sortMs: toMs(oc.updatedAt || oc.createdAt),
        dataRef: oc.slaLimite ? formatDateBR(oc.slaLimite) : 'Hoje',
      });
    });

    return items
      .filter((it) => feedFilter === 'todos' || it.tipo === feedFilter)
      .sort((a, b) => b.sortMs - a.sortMs)
      .slice(0, 18);
  }, [data, feedFilter]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
      onNotify('Painel operacional atualizado.');
    } finally {
      setRefreshing(false);
    }
  };

  const tipoBadge: Record<string, { label: string; cls: string }> = {
    minuta: { label: 'REMESSA', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]' },
    coleta: { label: 'COLETA', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]' },
    manifesto: { label: 'VIAGEM', cls: 'bg-[#F0FDF4] text-[#166534] border-[#86EFAC]' },
    ocorrencia: { label: 'OCORRÊNCIA', cls: 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]' },
  };

  return (
    <div className="space-y-2.5 text-[#222]">
      <div className="bg-white border border-[#C8C8C8] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-bold text-[#111]">Painel Operacional</h2>
          <p className="text-[11px] text-[#555]">
            Indicadores operacionais, distribuição de carga e feed de movimentações em tempo real (Firestore).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="h-[28px] px-3 bg-[#F3F4F6] border border-[#999] text-[11px] font-bold hover:bg-[#E5E7EB] cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <KpiCard
          label="Em Trânsito"
          value={metrics.emTransito}
          sub={`${metrics.emitidas} emitida(s) aguardando`}
          topColor="#1D4ED8"
        />
        <KpiCard
          label="Entregues"
          value={metrics.entregues}
          sub={`de ${data.minutas.length} remessa(s)`}
          topColor="#15803D"
        />
        <KpiCard
          label="Coletas Abertas"
          value={metrics.coletasPendentes}
          sub="pendentes / agend. / em rota"
          topColor="#D97706"
        />
        <KpiCard
          label="Ocorrências Ativas"
          value={metrics.ocorrenciasAtivas}
          sub={`${data.ocorrencias.length} registrada(s)`}
          topColor="#B91C1C"
        />
        <KpiCard
          label="Viagens Ativas"
          value={metrics.viagensAtivas}
          sub={`${metrics.veiculosEmViagem} em viagem · ${metrics.veiculosDisponiveis} disp.`}
          topColor="#0F2C4C"
        />
        <KpiCard
          label="Total Frete"
          value={formatBRL(metrics.totalFrete)}
          sub="remessas não canceladas"
          topColor="#0284C7"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        <div className="lg:col-span-2 bg-white border border-[#C8C8C8] p-3">
          <div className="text-[12px] font-bold text-[#111] border-b border-dotted border-[#999] pb-1 mb-2">
            Remessas por Status
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#333' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#333' }} />
                <Tooltip
                  contentStyle={{ fontSize: 11, borderRadius: 2, borderColor: '#B8B8B8' }}
                />
                <Bar dataKey="total" name="Remessas" radius={[2, 2, 0, 0]}>
                  {statusChartData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#C8C8C8] p-3 flex flex-col">
          <div className="text-[12px] font-bold text-[#111] border-b border-dotted border-[#999] pb-1 mb-2">
            Distribuição por Modal
          </div>
          {modalChartData.every((d) => d.value === 0) ? (
            <div className="flex-1 flex items-center justify-center text-[11px] text-[#666] min-h-[180px]">
              Sem remessas cadastradas para exibir gráfico.
            </div>
          ) : (
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={modalChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={68}
                    paddingAngle={2}
                  >
                    {modalChartData.map((entry, idx) => (
                      <Cell key={entry.name} fill={MODAL_PIE_COLORS[idx % MODAL_PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ fontSize: 11, borderRadius: 2 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex items-center justify-center gap-4 text-[11px] font-semibold mt-1">
            {modalChartData.map((d, idx) => (
              <span key={d.name} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 inline-block"
                  style={{ backgroundColor: MODAL_PIE_COLORS[idx % MODAL_PIE_COLORS.length] }}
                />
                {d.name}: <span className="font-mono">{d.value}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Live Feed */}
      <div className="bg-white border border-[#B0B0B0]">
        <div className="px-3 py-2 bg-[#F6F2E4] border-b border-[#B0B0B0] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[12px] font-bold text-[#111]">Feed Operacional Recente</div>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['todos', 'Todos'],
                ['minuta', 'Remessas'],
                ['coleta', 'Coletas'],
                ['manifesto', 'Viagens'],
                ['ocorrencia', 'Ocorrências'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFeedFilter(k)}
                className={`h-[22px] px-2 text-[10px] font-bold border cursor-pointer ${
                  feedFilter === k
                    ? 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                    : 'bg-white text-[#333] border-[#B8B8B8] hover:bg-[#EAEAEA]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[11px] min-w-[700px]">
            <tbody className="divide-y divide-[#EAEAEA]">
              {feedItems.length === 0 ? (
                <tr>
                  <td className="py-6 text-center text-[#666]">
                    Nenhum evento operacional encontrado para este filtro.
                  </td>
                </tr>
              ) : (
                feedItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#EBF3FB]">
                    <td className="px-2.5 py-1.5 w-[98px]">
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[9px] font-bold border ${tipoBadge[item.tipo].cls}`}
                      >
                        {tipoBadge[item.tipo].label}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] whitespace-nowrap w-[120px]">
                      {item.codigo}
                    </td>
                    <td className="px-2 py-1.5 font-semibold text-[#111]">{item.titulo}</td>
                    <td className="px-2 py-1.5 text-[#555]">{item.detalhe}</td>
                    <td className="px-2 py-1.5 text-center font-mono whitespace-nowrap w-[95px]">
                      {item.dataRef}
                    </td>
                    <td className="px-2 py-1.5 text-right whitespace-nowrap w-[120px]">
                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#F3F4F6] border border-[#CCC] uppercase">
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 2. FILA FISCAL CT-e / MDF-e (CIOT, contingência e status SEFAZ honesto)
// =============================================================================
export function FilaFiscalView({
  data,
  onRefresh,
  onNotify,
  onNavigate,
}: {
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const [tab, setTab] = useState<'remessas' | 'fila'>('remessas');
  const [search, setSearch] = useState('');
  const [modalFilter, setModalFilter] = useState('TODOS');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [dacteMinuta, setDacteMinuta] = useState<Minuta | null>(null);

  const fiscalConnector = useMemo(() => {
    return (
      data.integracoesConectores.find(
        (c) =>
          c.chave.toLowerCase().includes('sefaz') ||
          c.chave.toLowerCase().includes('cte') ||
          c.categoria.toLowerCase().includes('fiscal'),
      ) ?? null
    );
  }, [data.integracoesConectores]);

  const ciotConnector = useMemo(() => {
    return (
      data.integracoesConectores.find((c) => c.chave.toLowerCase().includes('ciot')) ?? null
    );
  }, [data.integracoesConectores]);

  const hasActiveFiscalProvider = fiscalConnector?.status === 'ativa';
  const hasActiveCiotProvider = ciotConnector?.status === 'ativa';

  const filteredMinutas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.minutas.filter((m) => {
      if (modalFilter !== 'TODOS' && m.modal !== modalFilter) return false;
      if (statusFilter !== 'TODOS' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.numero.toLowerCase().includes(q) ||
        m.numeroNfe.toLowerCase().includes(q) ||
        m.remetente.toLowerCase().includes(q) ||
        m.destinatario.toLowerCase().includes(q)
      );
    });
  }, [data.minutas, search, modalFilter, statusFilter]);

  const filteredManifestos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.manifestos.filter((mf) => {
      if (!q) return true;
      return (
        mf.numero.toLowerCase().includes(q) ||
        (mf.ciot ?? '').toLowerCase().includes(q) ||
        mf.motoristaNome.toLowerCase().includes(q) ||
        mf.veiculoPlaca.toLowerCase().includes(q) ||
        mf.destino.toLowerCase().includes(q)
      );
    });
  }, [data.manifestos, search]);

  const kpis = useMemo(() => {
    const emTransito = data.minutas.filter(
      (m) => m.status === 'em_transito' || m.status === 'saiu_entrega',
    ).length;
    const entregues = data.minutas.filter((m) => m.status === 'entregue').length;
    const aguardProvedor = hasActiveFiscalProvider
      ? 0
      : data.minutas.filter((m) => m.status !== 'cancelada').length +
        data.manifestos.filter((mf) => mf.status !== 'cancelado').length;
    const totalFrete = data.minutas
      .filter((m) => m.status !== 'cancelada')
      .reduce((acc, m) => acc + (m.valorFrete || 0), 0);
    return { emTransito, entregues, aguardProvedor, totalFrete };
  }, [data.minutas, data.manifestos, hasActiveFiscalProvider]);

  const handleExportCsv = () => {
    if (tab === 'remessas') {
      exportToCsv(
        'fila_fiscal_remessas.csv',
        ['Minuta', 'NF-e', 'Modal', 'Remetente', 'Destinatario', 'Frete', 'Status Operacional', 'Status Fiscal'],
        filteredMinutas.map((m) => [
          m.numero,
          m.numeroNfe,
          m.modal,
          m.remetente,
          m.destinatario,
          String(m.valorFrete),
          m.status,
          hasActiveFiscalProvider ? 'Pronto p/ transmissão' : 'Aguardando provedor fiscal',
        ]),
      );
    } else {
      exportToCsv(
        'fila_fiscal_mdfe_ciot.csv',
        ['Manifesto', 'CIOT', 'Placa', 'Motorista', 'Rota', 'Docs', 'Status Viagem', 'Status Fiscal'],
        filteredManifestos.map((mf) => [
          mf.numero,
          mf.ciot || '',
          mf.veiculoPlaca,
          mf.motoristaNome,
          `${mf.origem} -> ${mf.destino}`,
          String(mf.minutaIds.length),
          mf.status,
          hasActiveFiscalProvider ? 'Pronto p/ transmissão' : 'Aguardando provedor fiscal',
        ]),
      );
    }
    onNotify('Fila fiscal exportada em CSV.');
  };

  return (
    <div className="space-y-2.5 text-[#222]">
      {/* Honest fiscal provider warning banner */}
      <div className="bg-[#FFFBEB] border border-[#F59E0B] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-start gap-2 text-[#92400E]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
          <div>
            <strong>Atenção fiscal:</strong> este sistema não gera autorizações CT-e / MDF-e / CIOT falsas.{' '}
            {hasActiveFiscalProvider
              ? `Provedor fiscal "${fiscalConnector?.provedor}" ativo em ambiente ${fiscalConnector?.ambiente}.`
              : 'Configure o certificado A1 e um provedor autorizado em Integrações para transmissão real à SEFAZ.'}
            {!hasActiveCiotProvider && ' (CIOT aguardando provedor ativo.)'}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('800')}
            className="h-[26px] px-2.5 bg-white border border-[#D97706] text-[#92400E] text-[10px] font-bold hover:bg-[#FEF3C7] cursor-pointer inline-flex items-center gap-1"
          >
            <Settings className="w-3 h-3" />
            Integrações (#800)
          </button>
          <button
            type="button"
            onClick={() => setTab('remessas')}
            className={`h-[26px] px-2.5 text-[10px] font-bold border cursor-pointer ${
              tab === 'remessas'
                ? 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                : 'bg-white text-[#222] border-[#999] hover:bg-[#F3F4F6]'
            }`}
          >
            Remessas ({data.minutas.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('fila')}
            className={`h-[26px] px-2.5 text-[10px] font-bold border cursor-pointer ${
              tab === 'fila'
                ? 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                : 'bg-white text-[#222] border-[#999] hover:bg-[#F3F4F6]'
            }`}
          >
            Fila / Docs Fiscais ({data.manifestos.length})
          </button>
        </div>
      </div>

      {/* 4 KPI cards matching screenshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <KpiCard label="Em Trânsito" value={kpis.emTransito} topColor="#1D4ED8" />
        <KpiCard label="Entregues" value={kpis.entregues} topColor="#15803D" />
        <KpiCard
          label="Aguard. Provedor Fiscal"
          value={kpis.aguardProvedor}
          sub={hasActiveFiscalProvider ? 'Provedor configurado' : 'Sem autorização fictícia'}
          topColor="#D97706"
        />
        <KpiCard label="Total Frete" value={formatBRL(kpis.totalFrete)} topColor="#0F2C4C" />
      </div>

      {/* Filter & Actions toolbar */}
      <div className="bg-white border border-[#C8C8C8] p-2.5 flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-wrap items-end gap-2 flex-1 min-w-[260px]">
          <div className="flex-1 min-w-[180px] max-w-[300px]">
            <label className="block text-[10px] font-bold mb-0.5">
              {tab === 'remessas' ? 'Buscar minuta, NF-e ou cliente' : 'Buscar manifesto, CIOT, placa ou motorista'}
            </label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar..."
              className={inputCls}
            />
          </div>
          {tab === 'remessas' && (
            <>
              <div className="w-[120px]">
                <label className="block text-[10px] font-bold mb-0.5">Modal</label>
                <select value={modalFilter} onChange={(e) => setModalFilter(e.target.value)} className={selCls}>
                  <option value="TODOS">TODOS</option>
                  <option value="rodoviario">RODOVIÁRIO</option>
                  <option value="aereo">AÉREO</option>
                </select>
              </div>
              <div className="w-[140px]">
                <label className="block text-[10px] font-bold mb-0.5">Status Operacional</label>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selCls}>
                  <option value="TODOS">TODOS</option>
                  <option value="emitida">EMITIDA</option>
                  <option value="em_transito">EM TRÂNSITO</option>
                  <option value="saiu_entrega">SAIU P/ ENTREGA</option>
                  <option value="entregue">ENTREGUE</option>
                  <option value="ocorrencia">OCORRÊNCIA</option>
                  <option value="cancelada">CANCELADA</option>
                </select>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="h-[26px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            Atualizar
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-[26px] px-2.5 bg-white border border-[#16A34A] text-[#15803D] text-[10px] font-bold hover:bg-[#F0FDF4] cursor-pointer inline-flex items-center gap-1"
          >
            <FileSpreadsheet className="w-3 h-3" />
            CSV
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        {tab === 'remessas' ? (
          <table className="w-full border-collapse text-[11px] min-w-[920px]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MINUTA</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">NF-e</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">REMETENTE → DESTINATÁRIO</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">MODAL</th>
                <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">FRETE</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">STATUS OPER.</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">FILA FISCAL / SEFAZ</th>
                <th className="px-2 py-1.5 text-center">ESPELHO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {filteredMinutas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#666]">
                    Nenhuma remessa encontrada na fila fiscal.
                  </td>
                </tr>
              ) : (
                filteredMinutas.map((m) => (
                  <tr key={m.id} className="hover:bg-[#EBF3FB]">
                    <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA]">
                      {m.numero}
                    </td>
                    <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA]">{m.numeroNfe || '—'}</td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                      {m.remetente} → {m.destinatario}
                    </td>
                    <td className="px-2 py-1.5 text-center uppercase border-r border-[#EAEAEA]">{m.modal}</td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">
                      {formatBRL(m.valorFrete)}
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#F3F4F6] border border-[#CCC] uppercase">
                        {MINUTA_STATUS_META[m.status]?.label ?? m.status}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                      {m.status === 'cancelada' ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1]">
                          Cancelada
                        </span>
                      ) : hasActiveFiscalProvider ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD]">
                          Pronto p/ transmissão
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#FFFBEB] text-[#92400E] border border-[#F59E0B]">
                          Aguard. provedor fiscal
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => setDacteMinuta(m)}
                        className="px-1.5 py-0.5 bg-[#EFF6FF] border border-[#2563EB] text-[#1D4ED8] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                        title="Visualizar espelho DACTE local"
                      >
                        <Printer className="w-3 h-3" />
                        DACTE
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse text-[11px] min-w-[920px]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MANIFESTO / MDF-e</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">ROTA</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">PLACA / MOTORISTA</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">DOCS</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">CIOT</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">STATUS VIAGEM</th>
                <th className="px-2 py-1.5 text-center">CONTINGÊNCIA / SEFAZ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {filteredManifestos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#666]">
                    Nenhum manifesto/MDF-e na fila fiscal.
                  </td>
                </tr>
              ) : (
                filteredManifestos.map((mf) => (
                  <tr key={mf.id} className="hover:bg-[#EBF3FB]">
                    <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA]">
                      {mf.numero}
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                      {mf.origem} → {mf.destino}
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                      <span className="font-mono font-bold">{mf.veiculoPlaca}</span> — {mf.motoristaNome}
                    </td>
                    <td className="px-2 py-1.5 text-center font-mono font-bold border-r border-[#EAEAEA]">
                      {mf.minutaIds.length}
                    </td>
                    <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">
                      {mf.ciot || (
                        <span className="text-[#92400E] text-[10px] font-semibold">Não informado</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#F3F4F6] border border-[#CCC] uppercase">
                        {mf.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      {mf.status === 'cancelado' ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1]">
                          Cancelado
                        </span>
                      ) : hasActiveFiscalProvider ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD]">
                          Pronto p/ transmissão
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#FFFBEB] text-[#92400E] border border-[#F59E0B]">
                          Aguard. provedor fiscal
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {dacteMinuta && (
        <DactePreviewModal
          open
          minuta={dacteMinuta}
          workspace={data.workspace}
          onNotify={(msg, tone) => onNotify(msg, tone === 'error' ? 'error' : 'success')}
          onClose={() => setDacteMinuta(null)}
        />
      )}
    </div>
  );
}

// =============================================================================
// 3. EXPEDIÇÃO & DOCAS (Bipagem, conferência e etiquetas)
// =============================================================================
export function ExpedicaoDocasView({
  uid,
  data,
  onRefresh,
  onNotify,
  operatorName,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  operatorName?: string;
}) {
  const [selectedManifestoId, setSelectedManifestoId] = useState<string>('');
  const [doca, setDoca] = useState('Doca 01');
  const [scanFilter, setScanFilter] = useState<DocReadFilter>('todos');
  const [barcode, setBarcode] = useState('');
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [registerEvent, setRegisterEvent] = useState(true);
  const [checkedIds, setCheckedIds] = useState<Record<string, string>>({});
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);
  const [lastFeedback, setLastFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedManifesto = useMemo(
    () => data.manifestos.find((m) => m.id === selectedManifestoId) ?? null,
    [data.manifestos, selectedManifestoId],
  );

  const activeList = useMemo(() => {
    if (selectedManifesto) {
      const idSet = new Set(selectedManifesto.minutaIds);
      return data.minutas.filter((m) => idSet.has(m.id));
    }
    return data.minutas.filter(
      (m) => m.status === 'emitida' || m.status === 'em_transito' || m.status === 'saiu_entrega',
    );
  }, [data.minutas, selectedManifesto]);

  const stats = useMemo(() => {
    const total = activeList.length;
    const checked = activeList.filter((m) => Boolean(checkedIds[m.id]));
    const volumesConferidos = checked.reduce((acc, m) => acc + (m.volumes || 0), 0);
    const volumesTotal = activeList.reduce((acc, m) => acc + (m.volumes || 0), 0);
    const pesoConferido = checked.reduce((acc, m) => acc + (m.pesoKg || 0), 0);
    return {
      total,
      conferidos: checked.length,
      pendentes: Math.max(0, total - checked.length),
      volumesConferidos,
      volumesTotal,
      pesoConferido,
    };
  }, [activeList, checkedIds]);

  const markChecked = async (m: Minuta, rawCode?: string) => {
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setCheckedIds((prev) => ({ ...prev, [m.id]: `${doca} às ${nowTime}` }));
    setLastFeedback({ ok: true, msg: `Conferido: ${m.numero} — ${m.destinatario} (${m.volumes} vol) na ${doca}.` });

    if (registerEvent) {
      try {
        await addMinutaEventAndStatus(uid, m.id, null, {
          codigo: '00',
          titulo: `Conferido na ${doca}`,
          local: data.workspace?.city || doca,
          detalhe: `Conferência de expedição${rawCode ? ` (leitura: ${rawCode.slice(0, 44)})` : ''} por ${operatorName || 'Operador'}.`,
        });
      } catch {
        onNotify(`Conferido localmente (${m.numero}), mas houve erro ao registrar evento no histórico.`, 'error');
      }
    }
  };

  const processBarcode = async (rawValue: string) => {
    const raw = rawValue.trim();
    if (!raw) return;

    const result = matchMinutaByBarcodeWithFilter(activeList, raw, scanFilter);
    if (!result.doc) {
      const parsed = parseNfeBarcode(raw);
      const msg =
        result.error ||
        (parsed.isChave44
          ? `NF-e ${parsed.numeroNfe} não está na lista de conferência selecionada.`
          : `Código "${raw}" não encontrado na fila de expedição.`);
      setLastFeedback({ ok: false, msg });
      onNotify(msg, 'error');
      setBarcode('');
      inputRef.current?.focus();
      return;
    }

    if (checkedIds[result.doc.id]) {
      const msg = `Documento ${result.doc.numero} já foi conferido (${checkedIds[result.doc.id]}).`;
      setLastFeedback({ ok: true, msg });
      onNotify(msg);
    } else {
      await markChecked(result.doc, raw);
      onNotify(`${result.doc.numero} conferido na ${doca}!`);
    }

    setBarcode('');
    inputRef.current?.focus();
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    await processBarcode(barcode);
  };

  const handleExportConference = () => {
    exportToCsv(
      `conferencia_${doca.replace(/\s+/g, '_').toLowerCase()}.csv`,
      ['Doca', 'Minuta', 'NF-e', 'Destinatario', 'Destino', 'Volumes', 'Peso kg', 'Conferido'],
      activeList.map((m) => [
        doca,
        m.numero,
        m.numeroNfe,
        m.destinatario,
        m.destino,
        String(m.volumes),
        String(m.pesoKg),
        checkedIds[m.id] ? `SIM (${checkedIds[m.id]})` : 'PENDENTE',
      ]),
    );
    onNotify('Folha de conferência exportada em CSV.');
  };

  return (
    <div className="space-y-2.5 text-[#222]">
      <div className="bg-white border border-[#C8C8C8] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#888] pb-1.5">
          <div>
            <h2 className="text-[14px] font-bold text-[#111]">Expedição & Docas</h2>
            <p className="text-[11px] text-[#555]">
              Bipagem de código de barras (Minuta, CT-e ou NF-e 44 dígitos), conferência de volumes e etiquetas térmicas.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="h-[26px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Atualizar
            </button>
            <button
              type="button"
              onClick={handleExportConference}
              className="h-[26px] px-2.5 bg-white border border-[#16A34A] text-[#15803D] text-[10px] font-bold hover:bg-[#F0FDF4] cursor-pointer inline-flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              Exportar Conferência
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          <div className="md:col-span-3">
            <label className="block text-[10px] font-bold mb-0.5">Viagem / Manifesto (opcional)</label>
            <select
              value={selectedManifestoId}
              onChange={(e) => {
                setSelectedManifestoId(e.target.value);
                setLastFeedback(null);
              }}
              className={selCls}
            >
              <option value="">Todas as remessas abertas / em trânsito</option>
              {data.manifestos
                .filter((mf) => mf.status !== 'cancelado')
                .map((mf) => (
                  <option key={mf.id} value={mf.id}>
                    {mf.numero} — {mf.veiculoPlaca} ({mf.minutaIds.length} doc)
                  </option>
                ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold mb-0.5">Doca</label>
            <select value={doca} onChange={(e) => setDoca(e.target.value)} className={selCls}>
              <option>Doca 01</option>
              <option>Doca 02</option>
              <option>Doca 03</option>
              <option>Doca 04</option>
              <option>Doca 05</option>
              <option>Doca 06</option>
              <option>Expedição Geral</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold mb-0.5">Tipo de leitura</label>
            <select
              value={scanFilter}
              onChange={(e) => setScanFilter(e.target.value as DocReadFilter)}
              className={selCls}
            >
              {DOC_READ_FILTERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <form onSubmit={handleScan} className="md:col-span-5 flex gap-1.5 items-end">
            <div className="flex-1">
              <label className="block text-[10px] font-bold mb-0.5">
                Bipar / digitar Minuta, CT-e ou Chave NF-e (Enter)
              </label>
              <input
                ref={inputRef}
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Ex.: MIN-01001 ou 44 dígitos da NF-e..."
                className="h-[26px] w-full bg-white border-2 border-[#0F2C4C] rounded-[2px] px-2 text-[11px] font-mono outline-none"
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="h-[26px] px-3 bg-[#0F2C4C] hover:bg-[#163A63] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
            >
              <Barcode className="w-3.5 h-3.5" />
              Conferir
            </button>
            <button
              type="button"
              onClick={() => setCameraScannerOpen(true)}
              title="Abrir leitor de código de barras pela câmera"
              className="h-[26px] px-2.5 bg-white hover:bg-[#EFF6FF] border border-[#1D4ED8] text-[#1D4ED8] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              Câmera
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={registerEvent}
              onChange={(e) => setRegisterEvent(e.target.checked)}
            />
            <span>Gravar evento de conferência no histórico da minuta (Firestore)</span>
          </label>
          {Object.keys(checkedIds).length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCheckedIds({});
                setLastFeedback(null);
              }}
              className="text-[10px] font-bold text-[#B91C1C] hover:underline cursor-pointer"
            >
              Limpar marcações da sessão
            </button>
          )}
        </div>

        {lastFeedback && (
          <div
            className={`px-2.5 py-1.5 border text-[11px] font-semibold flex items-center gap-1.5 ${
              lastFeedback.ok
                ? 'bg-[#F0FDF4] border-[#16A34A] text-[#166534]'
                : 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
            }`}
          >
            {lastFeedback.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
            <span>{lastFeedback.msg}</span>
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <KpiCard label="Documentos na Fila" value={stats.total} topColor="#0F2C4C" />
        <KpiCard label="Conferidos" value={stats.conferidos} sub={`${stats.pendentes} pendente(s)`} topColor="#15803D" />
        <KpiCard
          label="Volumes Conferidos"
          value={`${stats.volumesConferidos} / ${stats.volumesTotal}`}
          topColor="#1D4ED8"
        />
        <KpiCard label="Peso Conferido" value={formatKg(stats.pesoConferido)} topColor="#D97706" />
      </div>

      {/* Table */}
      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px] min-w-[880px]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-[110px]">CONFERÊNCIA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MINUTA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">NF-e</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINATÁRIO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINO</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">VOL</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">PESO</th>
              <th className="px-2 py-1.5 text-center">AÇÕES</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {activeList.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-[#666]">
                  Nenhuma remessa disponível para conferência nesta seleção.
                </td>
              </tr>
            ) : (
              activeList.map((m) => {
                const isDone = Boolean(checkedIds[m.id]);
                return (
                  <tr key={m.id} className={isDone ? 'bg-[#F0FDF4]' : 'hover:bg-[#EBF3FB]'}>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                      {isDone ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-[#DCFCE7] border border-[#16A34A] text-[#166534]">
                          <CheckCircle2 className="w-3 h-3" />
                          OK
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E]">
                          PENDENTE
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA]">
                      {m.numero}
                    </td>
                    <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA]">{m.numeroNfe || '—'}</td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.destinatario}</td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.destino}</td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">
                      {m.volumes}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA]">
                      {formatKg(m.pesoKg)}
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => void markChecked(m)}
                            className="px-1.5 py-0.5 bg-[#F0FDF4] border border-[#16A34A] text-[#15803D] text-[10px] font-bold cursor-pointer"
                          >
                            Conferir
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setLabelsMinuta(m)}
                          className="px-1.5 py-0.5 bg-white border border-[#0F2C4C] text-[#0F2C4C] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Printer className="w-3 h-3" />
                          Etiquetas
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {labelsMinuta && (
        <VolumeLabelsModal
          open
          minuta={labelsMinuta}
          workspace={data.workspace}
          onClose={() => setLabelsMinuta(null)}
        />
      )}
      <BarcodeScannerModal
        open={cameraScannerOpen}
        continuous
        title={`Conferência por Câmera — ${doca}`}
        subtitle="Bipe Minutas, CT-e ou chaves NF-e em sequência"
        onScan={(decodedText) => {
          void processBarcode(decodedText);
        }}
        onClose={() => setCameraScannerOpen(false)}
      />
    </div>
  );
}

// =============================================================================
// 4. ROTEIRIZAÇÃO & GPS (Rotas/paradas reais + posição/status da frota)
// =============================================================================
export function RoteirizacaoGpsView({
  data,
  onRefresh,
  onNotify,
  onNavigate,
}: {
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const [tab, setTab] = useState<'rotas' | 'frota'>('rotas');
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const gpsConnector = useMemo(() => {
    return (
      data.integracoesConectores.find(
        (c) =>
          c.chave.toLowerCase().includes('rastrea') ||
          c.chave.toLowerCase().includes('gps') ||
          c.categoria.toLowerCase().includes('rastreamento'),
      ) ?? null
    );
  }, [data.integracoesConectores]);

  const gpsActive = gpsConnector?.status === 'ativa';

  const pendingStops = useMemo(() => {
    const q = search.trim().toLowerCase();
    const stops: Array<{
      id: string;
      rawId: string;
      tipo: 'COLETA' | 'ENTREGA';
      codigo: string;
      cliente: string;
      endereco: string;
      cidadeUf: string;
      volumes: number;
      pesoKg: number;
      motorista: string;
      placa: string;
      dataRef: string;
      status: string;
    }> = [];

    data.coletas
      .filter((c) => c.status === 'pendente' || c.status === 'agendada' || c.status === 'em_rota')
      .forEach((c) => {
        stops.push({
          id: `col-${c.id}`,
          rawId: c.id,
          tipo: 'COLETA',
          codigo: c.numero,
          cliente: c.solicitante,
          endereco: c.endereco,
          cidadeUf: c.cidadeUf || 'Não informada',
          volumes: c.volumes || 0,
          pesoKg: c.pesoKg || 0,
          motorista: c.motoristaNome || '',
          placa: c.veiculoPlaca || '',
          dataRef: c.dataColeta,
          status: c.status,
        });
      });

    data.minutas
      .filter((m) => m.status === 'emitida' || m.status === 'em_transito' || m.status === 'saiu_entrega')
      .forEach((m) => {
        const linkedMan = data.manifestos.find(
          (mf) => mf.status !== 'cancelado' && mf.minutaIds.includes(m.id),
        );
        stops.push({
          id: `min-${m.id}`,
          rawId: m.id,
          tipo: 'ENTREGA',
          codigo: m.numero,
          cliente: m.destinatario,
          endereco: m.destinatarioEndereco || m.destino,
          cidadeUf: m.destino || 'Não informada',
          volumes: m.volumes || 0,
          pesoKg: m.pesoKg || 0,
          motorista: linkedMan?.motoristaNome || '',
          placa: linkedMan?.veiculoPlaca || '',
          dataRef: m.previsaoEntrega,
          status: m.status,
        });
      });

    return stops.filter((s) => {
      if (!q) return true;
      return (
        s.codigo.toLowerCase().includes(q) ||
        s.cliente.toLowerCase().includes(q) ||
        s.cidadeUf.toLowerCase().includes(q) ||
        s.motorista.toLowerCase().includes(q) ||
        s.placa.toLowerCase().includes(q)
      );
    });
  }, [data.coletas, data.minutas, data.manifestos, search]);

  const routeGroups = useMemo(() => {
    const map = new Map<string, typeof pendingStops>();
    pendingStops.forEach((s) => {
      const key = s.cidadeUf.trim().toUpperCase() || 'SEM DESTINO';
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [pendingStops]);

  const fleetRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.vehicles
      .map((v) => {
        const activeMan =
          data.manifestos.find(
            (mf) =>
              (mf.status === 'em_viagem' || mf.status === 'aberto') &&
              mf.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
                v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
          ) ?? null;
        return { vehicle: v, activeMan };
      })
      .filter(({ vehicle, activeMan }) => {
        if (!q) return true;
        return (
          vehicle.placa.toLowerCase().includes(q) ||
          vehicle.modelo.toLowerCase().includes(q) ||
          (activeMan?.motoristaNome ?? '').toLowerCase().includes(q) ||
          (activeMan?.destino ?? '').toLowerCase().includes(q)
        );
      });
  }, [data.vehicles, data.manifestos, search]);

  const handleAssignColeta = async (coletaId: string, field: 'motoristaNome' | 'veiculoPlaca', value: string) => {
    setSavingId(coletaId);
    try {
      await updateRecord('coletas', coletaId, { [field]: value });
      await onRefresh();
      onNotify('Atribuição de rota atualizada.');
    } catch {
      onNotify('Erro ao atribuir motorista/veículo na coleta.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-2.5 text-[#222]">
      {/* Honest GPS status banner */}
      <div
        className={`border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
          gpsActive
            ? 'bg-[#F0FDF4] border-[#16A34A] text-[#166534]'
            : 'bg-[#EFF6FF] border-[#93C5FD] text-[#1E3A8A]'
        }`}
      >
        <div className="flex items-start gap-2">
          <Navigation className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            {gpsActive ? (
              <>
                <strong>Telemetria GPS ativa:</strong> conector {gpsConnector?.provedor} configurado em {gpsConnector?.ambiente}.
              </>
            ) : (
              <>
                <strong>GPS ao vivo não conectado:</strong> esta tela exibe o agrupamento real de paradas por cidade/UF e o status operacional da frota sem simular coordenadas fictícias. Para posições GPS em tempo real, configure o rastreador em <strong>Integrações</strong>.
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('800')}
          className="h-[24px] px-2.5 bg-white border border-[#1D4ED8] text-[#1D4ED8] text-[10px] font-bold hover:bg-[#DBEAFE] cursor-pointer inline-flex items-center gap-1 shrink-0"
        >
          <Settings className="w-3 h-3" />
          Configurar Rastreador (#800)
        </button>
      </div>

      {/* Header + Tabs */}
      <div className="bg-white border border-[#C8C8C8] p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('rotas')}
            className={`h-[26px] px-3 text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'rotas'
                ? 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                : 'bg-white text-[#333] border-[#B8B8B8] hover:bg-[#F3F4F6]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Rotas & Paradas ({pendingStops.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('frota')}
            className={`h-[26px] px-3 text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'frota'
                ? 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                : 'bg-white text-[#333] border-[#B8B8B8] hover:bg-[#F3F4F6]'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            Posição da Frota ({data.vehicles.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-1 max-w-[360px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#777] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'rotas' ? 'Filtrar cidade, cliente ou doc...' : 'Filtrar placa, modelo ou motorista...'}
              className={`${inputCls} pl-7`}
            />
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="h-[26px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer"
          >
            Atualizar
          </button>
        </div>
      </div>

      {tab === 'rotas' ? (
        routeGroups.length === 0 ? (
          <div className="bg-white border border-[#B0B0B0] py-10 text-center text-[11px] text-[#666]">
            Nenhuma coleta ou entrega pendente para roteirização no momento.
          </div>
        ) : (
          <div className="space-y-2.5">
            {routeGroups.map(([cidade, stops]) => {
              const totalVol = stops.reduce((acc, s) => acc + s.volumes, 0);
              const totalPeso = stops.reduce((acc, s) => acc + s.pesoKg, 0);
              const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cidade)}`;
              return (
                <div key={cidade} className="bg-white border border-[#B0B0B0]">
                  <div className="px-3 py-1.5 bg-[#F6F2E4] border-b border-[#B0B0B0] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="font-bold text-[#0F2C4C] inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{cidade}</span>
                      <span className="font-mono font-normal text-[#444]">
                        · {stops.length} parada(s) · {totalVol} vol · {formatKg(totalPeso)}
                      </span>
                    </div>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] font-bold text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
                    >
                      Abrir rota no Google Maps
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[11px] min-w-[820px]">
                      <tbody className="divide-y divide-[#EAEAEA]">
                        {stops.map((s) => (
                          <tr key={s.id} className="hover:bg-[#EBF3FB]">
                            <td className="px-2 py-1.5 w-[76px]">
                              <span
                                className={`inline-block px-1.5 py-0.5 text-[9px] font-bold border ${
                                  s.tipo === 'COLETA'
                                    ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                                    : 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                                }`}
                              >
                                {s.tipo}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] w-[105px]">
                              {s.codigo}
                            </td>
                            <td className="px-2 py-1.5 font-semibold">{s.cliente}</td>
                            <td className="px-2 py-1.5 text-[#555] max-w-[240px] truncate" title={s.endereco}>
                              {s.endereco}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono w-[110px]">
                              {s.volumes} vol · {formatKg(s.pesoKg)}
                            </td>
                            <td className="px-2 py-1.5 text-center font-mono w-[85px]">
                              {formatDateBR(s.dataRef)}
                            </td>
                            <td className="px-2 py-1.5 w-[160px]">
                              {s.tipo === 'COLETA' ? (
                                <select
                                  value={s.motorista}
                                  disabled={savingId === s.rawId}
                                  onChange={(e) =>
                                    void handleAssignColeta(s.rawId, 'motoristaNome', e.target.value)
                                  }
                                  className="h-[22px] w-full bg-white border border-[#B8B8B8] text-[10px] px-1"
                                >
                                  <option value="">Atribuir motorista...</option>
                                  {data.drivers.map((d) => (
                                    <option key={d.id} value={d.nome}>
                                      {d.nome}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[10px] text-[#444]">
                                  {s.motorista || 'Sem viagem vinculada'}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-1.5 w-[125px]">
                              {s.tipo === 'COLETA' ? (
                                <select
                                  value={s.placa}
                                  disabled={savingId === s.rawId}
                                  onChange={(e) =>
                                    void handleAssignColeta(s.rawId, 'veiculoPlaca', e.target.value)
                                  }
                                  className="h-[22px] w-full bg-white border border-[#B8B8B8] text-[10px] font-mono px-1"
                                >
                                  <option value="">Placa...</option>
                                  {data.vehicles.map((v) => (
                                    <option key={v.id} value={v.placa}>
                                      {v.placa}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[10px] font-mono font-bold text-[#333]">
                                  {s.placa || '—'}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
          <table className="w-full border-collapse text-[11px] min-w-[880px]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">PLACA</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MODELO / TIPO</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">STATUS</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">RASTREADOR</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">VIAGEM / ROTA ATUAL</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MOTORISTA</th>
                <th className="px-2 py-1.5 text-right">ODÔMETRO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {fleetRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#666]">
                    Nenhum veículo cadastrado na frota.
                  </td>
                </tr>
              ) : (
                fleetRows.map(({ vehicle, activeMan }) => (
                  <tr key={vehicle.id} className="hover:bg-[#EBF3FB]">
                    <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA]">
                      {vehicle.placa}
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                      {vehicle.modelo} <span className="text-[#666]">({vehicle.tipoVeiculo})</span>
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-bold border uppercase ${
                          vehicle.status === 'em_viagem'
                            ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                            : vehicle.status === 'manutencao'
                              ? 'bg-[#FEE2E2] border-[#DC2626] text-[#991B1B]'
                              : vehicle.status === 'disponivel'
                                ? 'bg-[#F0FDF4] border-[#16A34A] text-[#166534]'
                                : 'bg-[#F1F5F9] border-[#94A3B8] text-[#475569]'
                        }`}
                      >
                        {vehicle.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                      {vehicle.rastreador ? (
                        <span className="text-[#166534] font-semibold">
                          {vehicle.rastreadorOperadora || 'Ativo'} {vehicle.rastreadorId ? `(${vehicle.rastreadorId})` : ''}
                        </span>
                      ) : (
                        <span className="text-[#666]">Não cadastrado</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                      {activeMan ? (
                        <span>
                          <strong className="font-mono text-[#0F2C4C]">{activeMan.numero}</strong> · {activeMan.origem} → {activeMan.destino}
                        </span>
                      ) : (
                        <span className="text-[#666]">Base / {vehicle.unidade || data.workspace?.city || 'Matriz'}</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                      {activeMan?.motoristaNome || '—'}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono">
                      {new Intl.NumberFormat('pt-BR').format(vehicle.kmAtual || 0)} km
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
