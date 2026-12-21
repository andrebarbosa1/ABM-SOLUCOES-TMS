import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  FileText,
  Truck,
  Plane,
  Clock,
  Ban,
  Download,
  SlidersHorizontal,
  Barcode,
  FileCheck2,
  Upload,
} from 'lucide-react';
import {
  MINUTA_STATUS_META,
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatKg,
  formatTimestampBR,
  getCanhotoPreviewLocal,
  getSignaturePreviewLocal,
  saveCanhotoPreviewLocal,
  todayISO,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  deleteRecord,
  listMinutaEventos,
} from '../../lib/tmsService';
import {
  Minuta,
  MinutaEvento,
  MinutaStatus,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import { VolumeLabelsModal } from '../BarcodeLabelsModal';
import { DactePreviewModal } from '../DactePreviewModal';
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  SortHeader,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

const STATUS_FILTERS: Array<{ id: 'todos' | MinutaStatus; label: string }> = [
  { id: 'todos', label: 'Todas' },
  { id: 'emitida', label: 'Emitida' },
  { id: 'em_transito', label: 'Em trânsito' },
  { id: 'saiu_entrega', label: 'Saiu p/ entrega' },
  { id: 'entregue', label: 'Entregue' },
  { id: 'ocorrencia', label: 'Ocorrência' },
  { id: 'cancelada', label: 'Cancelada' },
];

type SortKey = 'numero' | 'pesoTaxado' | 'valorFrete' | 'previsaoEntrega' | 'status';

export function RastreamentoScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  onNavigate,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onNavigate: (code: ScreenCode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | MinutaStatus>('todos');
  const [modalFilter, setModalFilter] = useState<'todos' | 'rodoviario' | 'aereo'>('todos');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [destinoFilter, setDestinoFilter] = useState('');
  const [clienteFilter, setClienteFilter] = useState('');

  const [sortBy, setSortBy] = useState<SortKey>('previsaoEntrega');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<Minuta | null>(null);
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);
  const [dacteMinuta, setDacteMinuta] = useState<Minuta | null>(null);
  const [eventos, setEventos] = useState<MinutaEvento[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);

  const [nextStatus, setNextStatus] = useState<MinutaStatus>('em_transito');
  const [eventLocal, setEventLocal] = useState('');
  const [eventDetalhe, setEventDetalhe] = useState('');
  const [recebedorNome, setRecebedorNome] = useState('');
  const [recebedorDoc, setRecebedorDoc] = useState('');
  const [dataEntrega, setDataEntrega] = useState(todayISO());
  const [comprovanteNome, setComprovanteNome] = useState('');
  const [comprovanteDataUrl, setComprovanteDataUrl] = useState<string | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);

  const toggleSort = (col: SortKey) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const destQ = destinoFilter.trim().toLowerCase();
    const cliQ = clienteFilter.trim().toLowerCase();

    const list = data.minutas.filter((m) => {
      if (statusFilter !== 'todos' && m.status !== statusFilter) return false;
      if (modalFilter !== 'todos' && m.modal !== modalFilter) return false;
      if (dateFrom && m.previsaoEntrega < dateFrom) return false;
      if (dateTo && m.previsaoEntrega > dateTo) return false;
      if (destQ && !m.destino.toLowerCase().includes(destQ)) return false;
      if (
        cliQ &&
        !`${m.remetente} ${m.destinatario}`.toLowerCase().includes(cliQ)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.numero.toLowerCase().includes(q) ||
        m.numeroNfe.toLowerCase().includes(q) ||
        (m.awb ?? '').toLowerCase().includes(q) ||
        m.remetente.toLowerCase().includes(q) ||
        m.destinatario.toLowerCase().includes(q) ||
        m.origem.toLowerCase().includes(q) ||
        m.destino.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'pesoTaxado' || sortBy === 'valorFrete') {
        return ((a[sortBy] ?? 0) - (b[sortBy] ?? 0)) * mul;
      }
      return String(a[sortBy] ?? '').localeCompare(String(b[sortBy] ?? '')) * mul;
    });
  }, [data.minutas, search, statusFilter, modalFilter, dateFrom, dateTo, destinoFilter, clienteFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const totalVolumes = filtered.reduce((s, m) => s + (m.volumes || 0), 0);
  const totalPeso = filtered.reduce((s, m) => s + (m.pesoTaxado || 0), 0);
  const totalFrete = filtered.reduce((s, m) => s + (m.valorFrete || 0), 0);

  const occurrenceMinutaIds = useMemo(
    () => new Set(data.ocorrencias.filter((o) => o.status !== 'resolvida').map((o) => o.minutaId)),
    [data.ocorrencias],
  );

  const openTracking = async (minuta: Minuta) => {
    setSelected(minuta);
    setEventLocal(minuta.destino);
    setEventDetalhe('');
    setRecebedorNome(minuta.recebedorNome ?? '');
    setRecebedorDoc(minuta.recebedorDoc ?? '');
    setDataEntrega(minuta.dataEntrega || todayISO());
    setComprovanteNome(minuta.comprovanteNome ?? '');
    setComprovanteDataUrl(getCanhotoPreviewLocal(minuta.id));

    const suggested: MinutaStatus =
      minuta.status === 'emitida'
        ? 'em_transito'
        : minuta.status === 'em_transito'
          ? 'saiu_entrega'
          : 'entregue';
    setNextStatus(suggested);
    setLoadingEvents(true);
    try {
      const list = await listMinutaEventos(uid, minuta.id);
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setEventos(list);
    } catch {
      onNotify('Não foi possível carregar o histórico de eventos.', 'error');
      setEventos([]);
    } finally {
      setLoadingEvents(false);
    }
  };

  const handleUploadCanhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      onNotify('Escolha uma imagem menor que 1,2 MB para a prévia local do canhoto.', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : null;
      setComprovanteDataUrl(url);
      setComprovanteNome(file.name.slice(0, 120));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (selected.status === 'entregue' || selected.status === 'cancelada') return;
    if (nextStatus === 'entregue' && !recebedorNome.trim()) {
      onNotify('Informe o nome do recebedor para baixar o canhoto digital.', 'error');
      return;
    }
    setSavingEvent(true);
    try {
      const meta = MINUTA_STATUS_META[nextStatus];
      const pod =
        nextStatus === 'entregue'
          ? {
              recebedorNome: recebedorNome.trim(),
              recebedorDoc: recebedorDoc.trim(),
              dataEntrega: dataEntrega || todayISO(),
              comprovanteNome: comprovanteNome.trim(),
            }
          : undefined;

      await addMinutaEventAndStatus(
        uid,
        selected.id,
        nextStatus,
        {
          codigo: nextStatus === 'entregue' ? '01' : nextStatus === 'ocorrencia' ? '06' : 'TR',
          titulo: nextStatus === 'entregue' ? 'Entrega realizada (POD)' : `Status: ${meta.label}`,
          local: eventLocal.trim() || selected.destino,
          detalhe:
            nextStatus === 'entregue'
              ? `Recebido por ${recebedorNome.trim()}${recebedorDoc.trim() ? ` (${recebedorDoc.trim()})` : ''}${eventDetalhe.trim() ? ` · ${eventDetalhe.trim()}` : ''}`
              : eventDetalhe.trim() || 'Atualização registrada pela torre de controle.',
        },
        pod,
      );

      if (nextStatus === 'entregue' && comprovanteDataUrl) {
        saveCanhotoPreviewLocal(selected.id, comprovanteDataUrl);
      }

      await onRefresh();
      const updated = await listMinutaEventos(uid, selected.id);
      updated.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setEventos(updated);
      setSelected({
        ...selected,
        status: nextStatus,
        ...(pod ?? {}),
      });
      setEventDetalhe('');
      onNotify(`Minuta ${selected.numero} atualizada para "${meta.label}".`);
    } catch {
      onNotify('Falha ao atualizar rastreamento da minuta.', 'error');
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteMinuta = async (m: Minuta) => {
    if (m.status !== 'emitida') return;
    try {
      await deleteRecord('minutas', m.id);
      setSelected(null);
      await onRefresh();
      onNotify(`Minuta ${m.numero} excluída.`);
    } catch {
      onNotify('Somente minutas em status "Emitida" podem ser excluídas.', 'error');
    }
  };

  const handleCsv = () => {
    exportToCsv(
      `rastreamento-minutas-${todayISO()}.csv`,
      [
        'Minuta',
        'Modal',
        'Frete',
        'NF-e',
        'AWB',
        'Remetente',
        'Destinatário',
        'Origem',
        'Destino',
        'Volumes',
        'Peso Taxado (kg)',
        'Valor Frete (R$)',
        'Previsão',
        'Status',
        'Recebedor',
        'Data Entrega',
      ],
      filtered.map((m) => [
        m.numero,
        m.modal,
        m.tipoFrete,
        m.numeroNfe,
        m.awb ?? '',
        m.remetente,
        m.destinatario,
        m.origem,
        m.destino,
        m.volumes,
        m.pesoTaxado.toFixed(2).replace('.', ','),
        m.valorFrete.toFixed(2).replace('.', ','),
        formatDateBR(m.previsaoEntrega),
        MINUTA_STATUS_META[m.status].label,
        m.recebedorNome ?? '',
        formatDateBR(m.dataEntrega),
      ]),
    );
  };

  const isTerminal = selected?.status === 'entregue' || selected?.status === 'cancelada';

  const rowBgByStatus = (status: MinutaStatus) => {
    switch (status) {
      case 'entregue':
        return 'bg-emerald-50/35 hover:bg-emerald-50/75';
      case 'ocorrencia':
        return 'bg-amber-50/45 hover:bg-amber-50/85';
      case 'cancelada':
        return 'bg-red-50/35 hover:bg-red-50/70';
      default:
        return 'hover:bg-[#FFF7F3]';
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        code="126"
        moduleName="Operacional"
        title="Rastreamento de Remessa"
        description="Filtros avançados, ordenação, exportação CSV, etiquetas de volume e canhoto digital (POD)."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button type="button" onClick={handleCsv} disabled={filtered.length === 0} className={btnSecondaryCls}>
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button type="button" onClick={() => onNavigate('001')} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Emitir Minuta (#001)
            </button>
          </>
        }
      />

      {/* Filter Bar */}
      <Panel className="p-3.5 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar minuta, NF-e, AWB, cliente ou destino..."
              className={`${inputCls} pl-8`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((f) => {
                const active = statusFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(f.id);
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 text-[11px] rounded border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1E293B] border-[#1E293B] text-white font-bold shadow-sm'
                        : 'bg-white border-slate-400 text-[#1E293B] font-semibold hover:bg-slate-100 hover:border-slate-500'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <select
              value={modalFilter}
              onChange={(e) => {
                setModalFilter(e.target.value as 'todos' | 'rodoviario' | 'aereo');
                setPage(1);
              }}
              aria-label="Filtrar por modal"
              className="px-2.5 py-1 text-xs bg-white border border-[#CBD5E1] rounded text-[#1E293B] focus:outline-none focus:border-[#F26522]"
            >
              <option value="todos">Todos modais</option>
              <option value="rodoviario">Rodoviário</option>
              <option value="aereo">Aéreo</option>
            </select>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={btnSecondaryCls}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filtros
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#E2E8F0]">
            <Field label="Previsão inicial">
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Previsão final">
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Remetente / Destinatário">
              <input value={clienteFilter} onChange={(e) => setClienteFilter(e.target.value)} placeholder="Filtrar cliente..." className={inputCls} />
            </Field>
            <Field label="Cidade / UF destino">
              <div className="flex gap-1.5">
                <input value={destinoFilter} onChange={(e) => setDestinoFilter(e.target.value)} placeholder="Ex.: Curitiba / PR" className={inputCls} />
                {(dateFrom || dateTo || clienteFilter || destinoFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                      setClienteFilter('');
                      setDestinoFilter('');
                    }}
                    className={btnSecondaryCls}
                  >
                    Limpar
                  </button>
                )}
              </div>
            </Field>
          </div>
        )}
      </Panel>

      {/* High-density ERP Tracking Grid */}
      <Panel className="overflow-hidden">
        {pageRows.length === 0 ? (
          <EmptyState
            title="Nenhuma remessa encontrada"
            description={
              data.minutas.length === 0
                ? 'Emita sua primeira minuta na tela #001 para acompanhar entregas aqui.'
                : 'Ajuste os filtros acima para localizar a remessa.'
            }
            actionLabel={data.minutas.length === 0 ? 'Emitir minuta (#001)' : undefined}
            onAction={data.minutas.length === 0 ? () => onNavigate('001') : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2 px-3">Ícones</th>
                  <th className="py-2 px-3">
                    <SortHeader label="Minuta" active={sortBy === 'numero'} dir={sortDir} onClick={() => toggleSort('numero')} />
                  </th>
                  <th className="py-2 px-3">NF-e / AWB</th>
                  <th className="py-2 px-3">Remetente / Destinatário</th>
                  <th className="py-2 px-3">Trecho</th>
                  <th className="py-2 px-3 text-right">
                    <SortHeader label="Peso" active={sortBy === 'pesoTaxado'} dir={sortDir} onClick={() => toggleSort('pesoTaxado')} align="right" />
                  </th>
                  <th className="py-2 px-3 text-right">
                    <SortHeader label="Frete" active={sortBy === 'valorFrete'} dir={sortDir} onClick={() => toggleSort('valorFrete')} align="right" />
                  </th>
                  <th className="py-2 px-3">
                    <SortHeader label="Previsão" active={sortBy === 'previsaoEntrega'} dir={sortDir} onClick={() => toggleSort('previsaoEntrega')} />
                  </th>
                  <th className="py-2 px-3">
                    <SortHeader label="Status" active={sortBy === 'status'} dir={sortDir} onClick={() => toggleSort('status')} />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE3EC] text-[12.5px]">
                {pageRows.map((m) => {
                  const st = MINUTA_STATUS_META[m.status];
                  const hasOpenOcc = m.status === 'ocorrencia' || occurrenceMinutaIds.has(m.id);
                  const hasPod = Boolean(m.recebedorNome || m.comprovanteNome);
                  const docRef = m.modal === 'aereo' && m.awb ? m.awb : m.numeroNfe;
                  const statusBadgeCls =
                    m.status === 'entregue'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : m.status === 'em_transito'
                        ? 'bg-blue-100 text-[#1565C0] border-blue-300'
                        : m.status === 'saiu_entrega'
                          ? 'bg-orange-100 text-[#C2410C] border-orange-300'
                          : m.status === 'ocorrencia' || m.status === 'cancelada'
                            ? 'bg-red-100 text-red-800 border-red-300'
                            : 'bg-slate-100 text-slate-800 border-slate-300';
                  return (
                    <tr
                      key={m.id}
                      onClick={() => void openTracking(m)}
                      className={`cursor-pointer transition-colors ${rowBgByStatus(m.status)}`}
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span title={m.modal === 'aereo' ? 'Modal Aéreo' : 'Modal Rodoviário'}>
                            {m.modal === 'aereo' ? (
                              <Plane className="w-3.5 h-3.5 text-[#F26522]" />
                            ) : (
                              <Truck className="w-3.5 h-3.5 text-[#1565C0]" />
                            )}
                          </span>
                          <span title={`NF-e vinculada: ${m.numeroNfe}`}>
                            <FileText className="w-3.5 h-3.5 text-slate-600" />
                          </span>
                          {hasPod && (
                            <span title={`Canhoto digital: ${m.recebedorNome || m.comprovanteNome}`}>
                              <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />
                            </span>
                          )}
                          {m.status === 'entregue' ? (
                            <span title="Entrega baixada / comprovada">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                            </span>
                          ) : m.status === 'cancelada' ? (
                            <span title="Minuta cancelada">
                              <Ban className="w-3.5 h-3.5 text-red-600" />
                            </span>
                          ) : hasOpenOcc ? (
                            <span title="Ocorrência em aberto">
                              <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                            </span>
                          ) : (
                            <span title="Aguardando baixa">
                              <Clock className="w-3.5 h-3.5 text-slate-500" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1565C0] whitespace-nowrap">
                        {m.numero}
                      </td>
                      <td
                        title={docRef}
                        className="py-2.5 px-3 font-mono tabular-nums text-slate-800 max-w-[165px]"
                      >
                        <div className="truncate">{docRef || '—'}</div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[240px]">
                        <div title={m.remetente} className="text-[#111827] font-semibold truncate">
                          {m.remetente}
                        </div>
                        <div title={m.destinatario} className="text-[11px] text-slate-700 truncate">
                          → {m.destinatario}
                        </div>
                      </td>
                      <td
                        title={`${m.origem} → ${m.destino}`}
                        className="py-2.5 px-3 text-slate-800 max-w-[220px] truncate"
                      >
                        {m.origem} → {m.destino}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1E293B] whitespace-nowrap">
                        {formatKg(m.pesoTaxado)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#111827] whitespace-nowrap">
                        {formatBRL(m.valorFrete)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatDateBR(m.previsaoEntrega)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold whitespace-nowrap ${statusBadgeCls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#EEF1F4] border-t border-[#CBD5E1] text-[11px] font-semibold text-[#232E36]">
                <tr>
                  <td colSpan={5} className="py-2 px-3">
                    Totais filtrados: <span className="font-mono">{filtered.length}</span> remessa(s) ·{' '}
                    <span className="font-mono">{totalVolumes}</span> vol.
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{formatKg(totalPeso)}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-[#F26522]">{formatBRL(totalFrete)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Pagination & Legend Footer */}
        <div className="px-4 py-2 bg-[#F8FAFC] border-t border-[#D4DCE4] flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-bold text-[#232E36]">Legenda:</span>
            <span className="inline-flex items-center gap-1">
              <Truck className="w-3.5 h-3.5 text-[#1565C0]" /> Rodoviário
            </span>
            <span className="inline-flex items-center gap-1">
              <Plane className="w-3.5 h-3.5 text-[#F26522]" /> Aéreo
            </span>
            <span className="inline-flex items-center gap-1">
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" /> POD/Canhoto
            </span>
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Ocorrência
            </span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-1.5 py-0.5 border border-[#CBD5E1] rounded bg-white text-[11px]"
            >
              <option value={10}>10 / pág</option>
              <option value={25}>25 / pág</option>
              <option value={50}>50 / pág</option>
            </select>
            <span className="font-mono">
              {safePage}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2 py-0.5 border border-[#CBD5E1] rounded bg-white disabled:opacity-40 cursor-pointer"
            >
              Ant.
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2 py-0.5 border border-[#CBD5E1] rounded bg-white disabled:opacity-40 cursor-pointer"
            >
              Próx.
            </button>
          </div>
        </div>
      </Panel>

      {/* Tracking Timeline + POD Modal */}
      <ModalShell
        open={Boolean(selected)}
        title={selected ? `Rastreamento ${selected.numero}` : ''}
        subtitle={
          selected
            ? `${selected.origem} → ${selected.destino} · ${selected.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'} · ${selected.tipoFrete}`
            : ''
        }
        onClose={() => setSelected(null)}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-3 border-b border-[#EEF1F4] text-xs">
              <div>
                <div className="text-slate-500 text-[11px]">Status atual</div>
                <div className="mt-0.5">
                  <StatusText
                    label={MINUTA_STATUS_META[selected.status].label}
                    colorClass={MINUTA_STATUS_META[selected.status].colorClass}
                  />
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-[11px]">Volumes / Peso</div>
                <div className="font-mono tabular-nums font-semibold text-[#232E36] mt-0.5">
                  {selected.volumes} vol · {formatKg(selected.pesoTaxado)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-[11px]">Valor NF-e</div>
                <div className="font-mono tabular-nums font-semibold text-[#232E36] mt-0.5">
                  {formatBRL(selected.valorNota)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-[11px]">Frete</div>
                <div className="font-mono tabular-nums font-bold text-[#F26522] mt-0.5">
                  {formatBRL(selected.valorFrete)}
                </div>
              </div>
            </div>

            {isTerminal ? (
              <div className="space-y-3 p-3.5 bg-slate-50 border border-[#D4DCE4] rounded text-xs">
                <div className="flex items-center gap-2 text-slate-700 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  Remessa encerrada ({MINUTA_STATUS_META[selected.status].label}).
                </div>
                {(selected.recebedorNome || selected.dataEntrega || comprovanteDataUrl) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#E2E8F0]">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Recebedor (POD)</span>
                      <span className="font-semibold">{selected.recebedorNome || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Documento</span>
                      <span className="font-mono">{selected.recebedorDoc || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Data entrega</span>
                      <span className="font-mono">{formatDateBR(selected.dataEntrega)}</span>
                    </div>
                    {getSignaturePreviewLocal(selected.id) && (
                      <div className="sm:col-span-3 pt-2">
                        <span className="text-[10px] text-slate-500 block mb-1">Assinatura digital (App Motorista)</span>
                        <img
                          src={getSignaturePreviewLocal(selected.id) ?? ''}
                          alt={`Assinatura ${selected.numero}`}
                          className="max-h-24 border border-[#CBD5E1] rounded bg-white"
                        />
                      </div>
                    )}
                    {comprovanteDataUrl && (
                      <div className="sm:col-span-3 pt-2">
                        <span className="text-[10px] text-slate-500 block mb-1">Foto do canhoto</span>
                        <img
                          src={comprovanteDataUrl}
                          alt={`Canhoto ${selected.numero}`}
                          className="max-h-48 border border-[#CBD5E1] rounded bg-white"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleUpdateStatus}
                className="p-3.5 bg-[#F8FAFC] border border-[#D4DCE4] rounded space-y-3"
              >
                <div className="text-xs font-bold text-[#232E36]">
                  Atualizar status / baixar comprovante (POD)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Novo status">
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as MinutaStatus)}
                      className={inputCls}
                    >
                      <option value="emitida">Emitida</option>
                      <option value="em_transito">Em trânsito</option>
                      <option value="saiu_entrega">Saiu para entrega</option>
                      <option value="entregue">Entregue (baixa com canhoto POD)</option>
                      <option value="ocorrencia">Com ocorrência</option>
                      <option value="cancelada">Cancelada (definitiva)</option>
                    </select>
                  </Field>
                  <Field label="Local / Unidade">
                    <input
                      type="text"
                      maxLength={90}
                      value={eventLocal}
                      onChange={(e) => setEventLocal(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                </div>

                {nextStatus === 'entregue' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-emerald-50/50 border border-emerald-200 rounded">
                    <Field label="Nome do recebedor" required>
                      <input
                        value={recebedorNome}
                        onChange={(e) => setRecebedorNome(e.target.value)}
                        placeholder="Ex.: João Silva"
                        className={inputCls}
                        required
                      />
                    </Field>
                    <Field label="RG / CPF">
                      <input
                        value={recebedorDoc}
                        onChange={(e) => setRecebedorDoc(e.target.value)}
                        placeholder="00.000.000-0"
                        className={`${inputCls} font-mono`}
                      />
                    </Field>
                    <Field label="Data da entrega">
                      <input
                        type="date"
                        value={dataEntrega}
                        onChange={(e) => setDataEntrega(e.target.value)}
                        className={inputCls}
                      />
                    </Field>
                    <div className="sm:col-span-3">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1565C0] hover:underline cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{comprovanteNome ? `Canhoto anexado: ${comprovanteNome}` : 'Anexar foto do canhoto assinado (prévia salva no navegador)'}</span>
                        <input type="file" accept="image/*" onChange={handleUploadCanhoto} className="hidden" />
                      </label>
                      {comprovanteDataUrl && (
                        <img
                          src={comprovanteDataUrl}
                          alt="Prévia do canhoto"
                          className="mt-2 max-h-32 border border-[#CBD5E1] rounded bg-white"
                        />
                      )}
                    </div>
                  </div>
                )}

                <Field label="Observações / Detalhe do evento">
                  <input
                    type="text"
                    maxLength={300}
                    value={eventDetalhe}
                    onChange={(e) => setEventDetalhe(e.target.value)}
                    placeholder="Ex.: Descarregado na doca 4 sem avarias"
                    className={inputCls}
                  />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(null);
                        onNavigate('510');
                      }}
                      className="text-xs font-semibold text-amber-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Ocorrência (#510)
                    </button>
                    {selected.status === 'emitida' && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteMinuta(selected)}
                        className="text-xs font-semibold text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir
                      </button>
                    )}
                  </div>
                  <button type="submit" disabled={savingEvent} className={btnPrimaryCls}>
                    {savingEvent ? 'Salvando...' : 'Gravar baixa'}
                  </button>
                </div>
              </form>
            )}

            <div>
              <h3 className="text-xs font-bold text-[#232E36] mb-2">
                Linha do tempo da remessa
              </h3>
              {loadingEvents ? (
                <div className="text-xs text-slate-500 py-3">Carregando histórico...</div>
              ) : eventos.length === 0 ? (
                <div className="text-xs text-slate-500 py-3 border border-dashed border-[#CBD5E1] rounded px-3">
                  Nenhum evento registrado ainda.
                </div>
              ) : (
                <ol className="divide-y divide-[#EEF1F4] border border-[#D4DCE4] rounded">
                  {eventos.map((ev) => (
                    <li key={ev.id} className="p-2.5 text-xs flex items-start justify-between gap-4">
                      <div>
                        <div className="font-semibold text-[#232E36]">
                          <span className="font-mono text-[#F26522] mr-2">{ev.codigo}</span>
                          {ev.titulo}
                        </div>
                        {(ev.local || ev.detalhe) && (
                          <div className="text-slate-600 mt-0.5">
                            {ev.local}
                            {ev.local && ev.detalhe ? ' · ' : ''}
                            {ev.detalhe}
                          </div>
                        )}
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                        {formatTimestampBR(ev.createdAt)}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[#EEF1F4]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDacteMinuta(selected)}
                  className={btnPrimaryCls}
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Ver DACTE / CT-e
                </button>
                <button
                  type="button"
                  onClick={() => setLabelsMinuta(selected)}
                  className={btnSecondaryCls}
                >
                  <Barcode className="w-3.5 h-3.5" />
                  Imprimir etiquetas
                </button>
              </div>
              <button type="button" onClick={() => setSelected(null)} className={btnSecondaryCls}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      <DactePreviewModal
        open={Boolean(dacteMinuta)}
        minuta={dacteMinuta}
        workspace={data.workspace}
        onClose={() => setDacteMinuta(null)}
        onNotify={onNotify}
        onOpenLabels={(m) => setLabelsMinuta(m)}
      />

      <VolumeLabelsModal
        open={Boolean(labelsMinuta)}
        minuta={labelsMinuta}
        workspace={data.workspace}
        onClose={() => setLabelsMinuta(null)}
      />
    </div>
  );
}
