import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileEdit,
  FileText,
  Gauge,
  Lock,
  Package,
  Printer,
  RotateCcw,
  ScanBarcode,
  Search,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  Coleta,
  ConferenciaVolume,
  Manifesto,
  Minuta,
  MinutaStatus,
  Ocorrencia,
  Vehicle,
} from '../lib/types';
import {
  COLETA_STATUS_META,
  DOC_READ_FILTERS,
  DOC_RECEBIMENTO_META,
  DocReadFilter,
  formatBRL,
  formatDateBR,
  formatKg,
  formatTimestampBR,
  getDocRecebimentoStage,
  getManifestoStartLock,
  getViagemRecebimentoState,
  isOcorrenciaAtiva,
  matchMinutaByBarcodeWithFilter,
  MINUTA_STATUS_META,
  OCORRENCIA_STATUS_META,
} from '../lib/tmsUtils';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ColetaPickerModal } from './ColetaPickerModal';
import { btnPrimaryCls, btnSecondaryCls, inputCls, ModalShell } from './UiPrimitives';

export interface TripDocumentsModalProps {
  open: boolean;
  manifesto: Manifesto | null;
  minutas: Minuta[];
  coletas?: Coleta[];
  ocorrencias?: Ocorrencia[];
  conferenciasVolumes?: ConferenciaVolume[];
  vehicle?: Vehicle | null;
  onClose: () => void;
  onPrintManifesto?: (manifesto: Manifesto) => void;
  onPrintLabels?: (minuta: Minuta) => void;
  onStartTrip?: (manifesto: Manifesto) => void;
  onFinishTrip?: (manifesto: Manifesto) => void;
  onEstornarTrip?: (manifesto: Manifesto) => void;
  onOpenDetails?: (manifesto: Manifesto) => void;
  onReceiveVehicle?: (manifesto: Manifesto) => Promise<void>;
  onReceiveDocument?: (manifesto: Manifesto, doc: Minuta) => Promise<void>;
  onAddDocument?: (manifesto: Manifesto, doc: Minuta) => Promise<void>;
  onRemoveDocument?: (manifesto: Manifesto, doc: Minuta) => Promise<void>;
  onAddColeta?: (manifesto: Manifesto, coleta: Coleta) => Promise<void>;
  onRemoveColeta?: (manifesto: Manifesto, coleta: Coleta) => Promise<void>;
  onMarkEmRota?: (doc: Minuta) => void;
  onOpenBaixa?: (doc: Minuta) => void;
  onOpenOcorrencia?: (doc: Minuta) => void;
  canEditDelivered?: boolean;
}

const MINUTA_BADGE_CLASSES: Record<MinutaStatus, string> = {
  emitida: 'bg-slate-100 text-slate-800 border-slate-300',
  em_transito: 'bg-blue-50 text-[#1565C0] border-blue-300',
  saiu_entrega: 'bg-orange-50 text-[#C2410C] border-orange-300',
  entregue: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  ocorrencia: 'bg-amber-50 text-amber-900 border-amber-400',
  cancelada: 'bg-red-100 text-red-900 border-red-400',
};

export function TripDocumentsModal({
  open,
  manifesto,
  minutas,
  coletas = [],
  ocorrencias = [],
  conferenciasVolumes = [],
  vehicle,
  onClose,
  onPrintManifesto,
  onPrintLabels,
  onStartTrip,
  onFinishTrip,
  onEstornarTrip,
  onOpenDetails,
  onReceiveVehicle,
  onReceiveDocument,
  onAddDocument,
  onRemoveDocument,
  onAddColeta,
  onRemoveColeta,
  onMarkEmRota,
  onOpenBaixa,
  onOpenOcorrencia,
  canEditDelivered = false,
}: TripDocumentsModalProps) {
  const [query, setQuery] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState<DocReadFilter>('todos');
  const [scanInput, setScanInput] = useState('');
  const [scanBusy, setScanBusy] = useState(false);
  const [receiveBusyKey, setReceiveBusyKey] = useState<string | null>(null);
  const [scanMsg, setScanMsg] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [coletaPickerOpen, setColetaPickerOpen] = useState(false);
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [coletaBusyId, setColetaBusyId] = useState<string | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setDocTypeFilter('todos');
      setScanInput('');
      setScanMsg(null);
      setColetaPickerOpen(false);
      setColetaBusyId(null);
    }
  }, [open, manifesto?.id]);

  const linkedColetas = useMemo(() => {
    if (!manifesto) return [];
    const targetPlate = manifesto.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const targetDriver = manifesto.motoristaNome.trim().toLowerCase();
    return coletas.filter((c) => {
      if (c.status === 'cancelada') return false;
      const cPlate = (c.veiculoPlaca ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
      if (!targetPlate || cPlate !== targetPlate) return false;
      const cDriver = (c.motoristaNome ?? '').trim().toLowerCase();
      return !cDriver || !targetDriver || cDriver === targetDriver;
    });
  }, [coletas, manifesto]);

  const docs = useMemo(() => {
    if (!manifesto) return [];
    const idSet = new Set(manifesto.minutaIds ?? []);
    return minutas.filter((m) => idSet.has(m.id));
  }, [manifesto, minutas]);

  const occurrencesByMinuta = useMemo(() => {
    const map = new Map<string, Ocorrencia[]>();
    if (!manifesto) return map;
    const idSet = new Set(manifesto.minutaIds ?? []);
    for (const occ of ocorrencias) {
      if (!idSet.has(occ.minutaId)) continue;
      const list = map.get(occ.minutaId) ?? [];
      list.push(occ);
      map.set(occ.minutaId, list);
    }
    return map;
  }, [manifesto, ocorrencias]);

  const tripOcorrencias = useMemo(() => {
    if (!manifesto) return [];
    const idSet = new Set(manifesto.minutaIds ?? []);
    return ocorrencias.filter((occ) => idSet.has(occ.minutaId));
  }, [manifesto, ocorrencias]);

  const deliveredDocs = useMemo(
    () => docs.filter((d) => d.status === 'entregue'),
    [docs],
  );

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter((m) => {
      const occsText = (occurrencesByMinuta.get(m.id) ?? [])
        .map((o) => `${o.codigo} ${o.motivo} ${o.descricao}`)
        .join(' ');
      return `${m.numero} ${m.numeroNfe ?? ''} ${m.awb ?? ''} ${m.remetente} ${m.destinatario} ${m.origem} ${m.destino} ${m.recebedorNome ?? ''} ${occsText}`
        .toLowerCase()
        .includes(q);
    });
  }, [docs, query, occurrencesByMinuta]);

  const totals = useMemo(() => {
    return {
      volumes: docs.reduce((s, d) => s + (d.volumes || 0), 0),
      pesoKg: docs.reduce((s, d) => s + (d.pesoKg || 0), 0),
      valorNota: docs.reduce((s, d) => s + (d.valorNota || 0), 0),
      valorFrete: docs.reduce((s, d) => s + (d.valorFrete || 0), 0),
    };
  }, [docs]);

  if (!open || !manifesto) return null;

  const hasRowActions = Boolean(
    onPrintLabels ||
      (onRemoveDocument && manifesto.status === 'aberto') ||
      onReceiveDocument ||
      onMarkEmRota ||
      onOpenBaixa ||
      onOpenOcorrencia,
  );

  const canModifyDocs = manifesto.status === 'aberto';
  const startLock = getManifestoStartLock(manifesto, minutas);
  const recebState = getViagemRecebimentoState(manifesto, conferenciasVolumes);

  const handleScanAdd = async (raw?: string) => {
    if (!onAddDocument || !canModifyDocs) return;
    const val = (raw ?? scanInput).trim();
    if (!val) return;

    const { doc: match, error } = matchMinutaByBarcodeWithFilter(
      minutas,
      val,
      docTypeFilter,
    );
    if (!match) {
      setScanMsg({
        tone: 'err',
        text: error || `Documento "${val}" não encontrado. Emita em #001 antes de bipar na viagem.`,
      });
      setScanInput('');
      scanRef.current?.focus();
      return;
    }

    if (manifesto.minutaIds.includes(match.id)) {
      setScanMsg({
        tone: 'warn',
        text: `${match.numero} já está vinculado nesta viagem.`,
      });
      setScanInput('');
      scanRef.current?.focus();
      return;
    }

    if (match.status === 'cancelada' || match.status === 'entregue') {
      setScanMsg({
        tone: 'err',
        text: `${match.numero} está com status "${MINUTA_STATUS_META[match.status].label}" e não pode ser embarcado.`,
      });
      setScanInput('');
      scanRef.current?.focus();
      return;
    }

    if (manifesto.minutaIds.length >= 50) {
      setScanMsg({
        tone: 'warn',
        text: 'Limite máximo de 50 documentos por viagem atingido.',
      });
      return;
    }

    setScanBusy(true);
    try {
      await onAddDocument(manifesto, match);
      setScanMsg({
        tone: 'ok',
        text: `CT-e ${match.numero} (NF-e ${match.numeroNfe}) lido e incluído na viagem ${manifesto.numero}!`,
      });
      setScanInput('');
    } catch {
      setScanMsg({
        tone: 'err',
        text: 'Erro ao vincular o documento na viagem. Tente novamente.',
      });
    } finally {
      setScanBusy(false);
      window.setTimeout(() => scanRef.current?.focus(), 20);
    }
  };

  const kmRodado =
    manifesto.kmSaida && manifesto.kmChegada && manifesto.kmChegada >= manifesto.kmSaida
      ? manifesto.kmChegada - manifesto.kmSaida
      : null;
  const occupancyPct =
    vehicle && vehicle.capacidadeKg > 0
      ? Math.min(100, Math.round((totals.pesoKg / vehicle.capacidadeKg) * 100))
      : null;

  const formatKmLocal = (val?: number): string => {
    if (!Number.isFinite(val) || !val) return '—';
    return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(val)} km`;
  };

  const handleTriggerReceiveVehicle = async () => {
    if (!onReceiveVehicle) return;
    setReceiveBusyKey('__vehicle__');
    try {
      await onReceiveVehicle(manifesto);
    } finally {
      setReceiveBusyKey(null);
    }
  };

  const handleTriggerReceiveDoc = async (doc: Minuta) => {
    if (!onReceiveDocument) return;
    setReceiveBusyKey(doc.id);
    try {
      await onReceiveDocument(manifesto, doc);
    } finally {
      setReceiveBusyKey(null);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-5xl"
      title={`Documentos da Viagem — ${manifesto.numero}`}
      subtitle={`Veículo ${manifesto.veiculoPlaca}${vehicle ? ` (${vehicle.tipoVeiculo} · ${vehicle.modelo})` : ''} · Motorista: ${manifesto.motoristaNome}`}
    >
      <div className="space-y-4">
        {/* Cabeçalho da viagem e dados do veículo */}
        <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-600">Status / Trecho</div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold ${recebState.stageBadgeClass}`}
              >
                {recebState.stage === 'em_elaboracao' && <FileEdit className="w-3 h-3" />}
                {recebState.stage === 'em_transito' && <Truck className="w-3 h-3" />}
                {recebState.stage === 'aguardando_finalizacao' && <ClipboardCheck className="w-3 h-3" />}
                {recebState.stage === 'finalizada' && <CheckCircle2 className="w-3 h-3" />}
                {recebState.stageLabel}
              </span>
              {(recebState.veiculoRecebido || recebState.receivedDocsCount > 0) && docs.length > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold bg-emerald-50 text-emerald-800 border-emerald-300">
                  {recebState.receivedDocsCount}/{docs.length} recebido(s)
                </span>
              )}
            </div>
            <div className="text-[#111827] font-semibold mt-1 truncate" title={`${manifesto.origem} → ${manifesto.destino}`}>
              {manifesto.origem} → {manifesto.destino}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase text-slate-600">Veículo / Motorista</div>
            <div className="font-mono font-bold text-[#111827] mt-1 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#F26522] shrink-0" />
              {manifesto.veiculoPlaca}
              {manifesto.ufDescarga && (
                <span className="text-[10px] font-bold text-slate-600">({manifesto.ufDescarga})</span>
              )}
            </div>
            <div className="text-slate-800 truncate" title={manifesto.motoristaNome}>
              {manifesto.motoristaNome}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase text-slate-600">Saída / Previsão</div>
            <div className="font-mono font-semibold text-[#111827] mt-1">
              {formatDateBR(manifesto.dataSaida)}
              {manifesto.previsaoChegada ? ` → ${formatDateBR(manifesto.previsaoChegada)}` : ''}
            </div>
            <div className="text-slate-700 font-mono text-[11px]">
              CIOT: {manifesto.ciot || 'Não informado'}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase text-slate-600">Odômetro (KM)</div>
            <div className="font-mono font-bold text-[#1565C0] mt-1 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 shrink-0" />
              <span>
                {formatKmLocal(manifesto.kmSaida)}
                {manifesto.kmChegada ? ` → ${formatKmLocal(manifesto.kmChegada)}` : ''}
              </span>
            </div>
            {kmRodado !== null && (
              <div className="text-[11px] font-mono text-emerald-700 font-semibold">
                Rodado: {formatKmLocal(kmRodado)}
              </div>
            )}
          </div>
        </div>

        {/* Resumo numérico da carga e baixas/ocorrências */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="border border-[#CBD5E1] rounded p-2.5 bg-white">
            <div className="text-[10px] font-bold uppercase text-slate-600">Documentos</div>
            <div className="text-lg font-extrabold font-mono text-[#1565C0] mt-0.5">
              {docs.length}
            </div>
          </div>
          <div className="border border-[#CBD5E1] rounded p-2.5 bg-white">
            <div className="text-[10px] font-bold uppercase text-slate-600">Volumes / Peso</div>
            <div className="text-xs font-extrabold font-mono text-[#111827] mt-1">
              {totals.volumes} vol · {formatKg(totals.pesoKg)}
            </div>
            {occupancyPct !== null && (
              <div className="text-[10px] font-semibold text-slate-600">
                {occupancyPct}% da capacidade
              </div>
            )}
          </div>
          <div className="border border-[#CBD5E1] rounded p-2.5 bg-white">
            <div className="text-[10px] font-bold uppercase text-slate-600">Valor NF-es</div>
            <div className="text-sm font-extrabold font-mono text-[#111827] mt-1">
              {formatBRL(totals.valorNota)}
            </div>
          </div>
          <div className="border border-[#CBD5E1] rounded p-2.5 bg-white">
            <div className="text-[10px] font-bold uppercase text-slate-600">Frete Total</div>
            <div className="text-sm font-extrabold font-mono text-[#F26522] mt-1">
              {formatBRL(totals.valorFrete)}
            </div>
          </div>
          <div className="border border-emerald-200 rounded p-2.5 bg-emerald-50/70">
            <div className="text-[10px] font-bold uppercase text-emerald-800">Baixas / Entregues</div>
            <div className="text-lg font-extrabold font-mono text-emerald-700 mt-0.5">
              {deliveredDocs.length}/{docs.length}
            </div>
          </div>
          <div className={`border rounded p-2.5 ${tripOcorrencias.length > 0 ? 'border-red-300 bg-red-50/80' : 'border-[#CBD5E1] bg-white'}`}>
            <div className={`text-[10px] font-bold uppercase ${tripOcorrencias.length > 0 ? 'text-red-800' : 'text-slate-600'}`}>
              Ocorrências
            </div>
            <div className={`text-lg font-extrabold font-mono mt-0.5 ${tripOcorrencias.length > 0 ? 'text-red-700' : 'text-slate-500'}`}>
              {tripOcorrencias.length}
            </div>
          </div>
        </div>

        {/* Aviso de bloqueio quando a viagem já está em trânsito */}
        {manifesto.status === 'em_viagem' && (
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded flex items-start gap-2 text-xs text-amber-950">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Viagem em trânsito — inclusão e remoção de documentos bloqueadas</div>
              <div className="text-[11px] text-amber-900">
                Por segurança operacional e fiscal (MDF-e), não é permitido adicionar ou desvincular CT-es, NF-es ou coletas após o início da viagem. Caso precise embarcar novos documentos, crie uma nova viagem ou solicite o estorno para &ldquo;Em Aberto&rdquo; (perfil autorizado).
              </div>
            </div>
          </div>
        )}

        {/* Leitor de CT-e / NF-e direto na viagem selecionada */}
        {onAddDocument && canModifyDocs && (
          <div className="p-3 bg-[#FFF7F3] border border-[#F6C4A9] rounded space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tipo de documento para leitura">
                <span className="text-[11px] font-bold text-[#1E293B] mr-0.5">
                  Tipo de documento:
                </span>
                {DOC_READ_FILTERS.map((opt) => {
                  const active = docTypeFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDocTypeFilter(opt.id);
                        setScanMsg(null);
                        scanRef.current?.focus();
                      }}
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#232E36] text-white border-[#232E36]'
                          : 'bg-white text-slate-800 border-[#94A3B8] hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {docTypeFilter !== 'todos' && (
                <span className="text-[11px] font-semibold text-[#C2410C]">
                  Aceita apenas {DOC_READ_FILTERS.find((f) => f.id === docTypeFilter)?.label}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Barcode className="w-4 h-4 text-[#F26522] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={scanRef}
                  type="text"
                  value={scanInput}
                  disabled={scanBusy}
                  onChange={(e) => setScanInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleScanAdd();
                    }
                  }}
                  placeholder={
                    docTypeFilter === 'minuta'
                      ? 'Bipe apenas MINUTA (MIN-...) para incluir nesta viagem + Enter'
                      : docTypeFilter === 'cte'
                        ? 'Bipe apenas CT-e (chave 44 dígitos Modelo 57 ou CTE-...) + Enter'
                        : docTypeFilter === 'nfe'
                          ? 'Bipe apenas NF-e (número ou chave 44 dígitos Modelo 55) + Enter'
                          : 'Bipe Minuta (MIN-...), CT-e (44 dígitos) ou NF-e para incluir nesta viagem + Enter'
                  }
                  className={`${inputCls} pl-8 font-mono font-semibold`}
                />
              </div>
              <button
                type="button"
                disabled={scanBusy}
                onClick={() => void handleScanAdd()}
                className={`${btnPrimaryCls} shrink-0`}
              >
                <ScanBarcode className="w-3.5 h-3.5" />
                {scanBusy ? 'Lendo...' : 'Ler documento'}
              </button>
              <button
                type="button"
                disabled={scanBusy}
                onClick={() => setCameraScannerOpen(true)}
                title="Abrir câmera para bipar código de barras"
                className={`${btnSecondaryCls} shrink-0 border-[#1565C0]/60 text-[#1565C0] hover:bg-blue-50`}
              >
                <Camera className="w-3.5 h-3.5" />
                Câmera
              </button>
              {onAddColeta && (
                <button
                  type="button"
                  onClick={() => setColetaPickerOpen(true)}
                  title="Pesquisar apenas pedidos de coleta para incluir na viagem"
                  className={`${btnSecondaryCls} shrink-0 border-[#1565C0]/60 text-[#1565C0] hover:bg-blue-50`}
                >
                  <Search className="w-3.5 h-3.5" />
                  Buscar Coletas
                </button>
              )}
            </div>
            {scanMsg && (
              <div
                className={`px-2.5 py-1.5 rounded border text-xs font-medium flex items-center justify-between gap-2 ${
                  scanMsg.tone === 'ok'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : scanMsg.tone === 'warn'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-red-50 border-red-300 text-red-800'
                }`}
              >
                <span>{scanMsg.text}</span>
                <button
                  type="button"
                  onClick={() => setScanMsg(null)}
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                  aria-label="Fechar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Botão de lupa mesmo quando apenas coletas são habilitadas */}
        {!onAddDocument && onAddColeta && canModifyDocs && (
          <div className="p-2.5 bg-[#F4F8FD] border border-[#CBD5E1] rounded flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#1E293B]">
              Incluir pedidos de coleta nesta viagem:
            </span>
            <button
              type="button"
              onClick={() => setColetaPickerOpen(true)}
              className={`${btnSecondaryCls} shrink-0 border-[#1565C0]/60 text-[#1565C0] hover:bg-blue-50`}
            >
              <Search className="w-3.5 h-3.5" />
              Buscar Coletas
            </button>
          </div>
        )}

        {/* Pedidos de coleta vinculados a esta viagem */}
        {linkedColetas.length > 0 && (
          <div className="border border-[#CBD5E1] rounded overflow-hidden bg-white">
            <div className="px-3 py-2 bg-[#EEF4FB] border-b border-[#CBD5E1] flex items-center justify-between text-xs font-bold text-[#173049]">
              <span>Pedidos de Coleta na viagem ({linkedColetas.length})</span>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {linkedColetas.map((c) => {
                const st = COLETA_STATUS_META[c.status];
                return (
                  <div
                    key={c.id}
                    className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#FFF7F3]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#1565C0]">{c.numero}</span>
                        <span className="px-1.5 py-0.5 rounded border text-[10px] font-bold bg-slate-100 text-slate-700 border-slate-300">
                          {st.label}
                        </span>
                        <span className="font-semibold text-[#0F172A] truncate">
                          {c.solicitante}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {c.endereco} — {c.cidadeUf}
                        {c.destino ? ` → ${c.destino}` : ''} · {c.volumes} vol · {formatKg(c.pesoKg)}
                      </div>
                    </div>
                    {onRemoveColeta && canModifyDocs && c.status !== 'coletada' && (
                      <button
                        type="button"
                        disabled={coletaBusyId === c.id}
                        onClick={() => {
                          setColetaBusyId(c.id);
                          void onRemoveColeta(manifesto, c).finally(() => setColetaBusyId(null));
                        }}
                        title="Desvincular coleta da viagem"
                        className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Barra de filtro interno */}
        {docs.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar por minuta, NF-e, AWB, remetente ou destinatário..."
                className={`${inputCls} pl-8`}
              />
            </div>
            <div className="text-[11px] font-semibold text-slate-700">
              Exibindo <span className="font-mono text-[#111827]">{filteredDocs.length}</span> de{' '}
              <span className="font-mono text-[#111827]">{docs.length}</span> documento(s)
            </div>
          </div>
        )}

        {/* Lista de documentos */}
        {docs.length === 0 ? (
          <div className="border border-dashed border-[#CBD5E1] rounded p-8 text-center bg-[#F8FAFC]">
            <Package className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <div className="text-sm font-bold text-[#1E293B]">
              Nenhum documento vinculado a esta viagem
            </div>
            <p className="text-xs text-slate-700 mt-1">
              Este manifesto/viagem do veículo <span className="font-mono font-semibold">{manifesto.veiculoPlaca}</span> não possui minutas, CT-es ou NF-es vinculados.
            </p>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="border border-[#CBD5E1] rounded p-6 text-center text-xs text-slate-700 bg-[#F8FAFC]">
            Nenhum documento encontrado para &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <>
            {/* Tabela desktop */}
            <div className="hidden md:block border border-[#CBD5E1] rounded overflow-x-auto bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#232E36] text-white text-[11px]">
                  <tr>
                    <th className="py-2 px-3">Minuta / CT-e</th>
                    <th className="py-2 px-3">NF-e / AWB</th>
                    <th className="py-2 px-3">Destinatário / Destino</th>
                    <th className="py-2 px-3 text-right">Vol / Peso</th>
                    <th className="py-2 px-3 text-right">Valor NF</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Baixa / Ocorrência (App Motorista)</th>
                    {hasRowActions && (
                      <th className="py-2 px-3 text-center">Ações</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredDocs.map((doc) => {
                    const st = MINUTA_STATUS_META[doc.status];
                    const nfeLabel = doc.numeroNfe || doc.awb || '—';
                    const docOccs = occurrencesByMinuta.get(doc.id) ?? [];
                    const latestOcc = docOccs[0];
                    const canDriverAct = doc.status !== 'entregue' && doc.status !== 'cancelada';
                    const recStage = getDocRecebimentoStage(doc, manifesto, recebState);
                    const recMeta = recStage ? DOC_RECEBIMENTO_META[recStage] : null;
                    return (
                      <tr key={doc.id} className="hover:bg-[#FFF7F3] align-top">
                        <td className="py-2 px-3 font-mono font-bold text-[#1565C0] whitespace-nowrap">
                          {doc.numero}
                        </td>
                        <td
                          className="py-2 px-3 font-mono text-slate-800 max-w-[130px] truncate"
                          title={nfeLabel}
                        >
                          {nfeLabel}
                        </td>
                        <td className="py-2 px-3 max-w-[190px]">
                          <div className="font-semibold text-[#111827] truncate" title={doc.destinatario}>
                            {doc.destinatario}
                          </div>
                          <div className="text-[11px] text-slate-700 truncate" title={doc.destino}>
                            {doc.destino}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#111827] whitespace-nowrap">
                          {doc.volumes} vol · {formatKg(doc.pesoKg)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#111827] whitespace-nowrap">
                          {formatBRL(doc.valorNota)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {(() => {
                            const hasOpenOcc = docOccs.some((o) => isOcorrenciaAtiva(o.status));
                            const isPendingOcc = doc.status === 'ocorrencia' || (hasOpenOcc && doc.status !== 'entregue');
                            return (
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${
                                    isPendingOcc
                                      ? 'bg-amber-50 text-amber-900 border-amber-400'
                                      : recMeta
                                        ? recMeta.badgeClass
                                        : MINUTA_BADGE_CLASSES[doc.status]
                                  }`}
                                >
                                  {doc.status === 'entregue' && <Lock className="w-2.5 h-2.5" />}
                                  {isPendingOcc ? 'Pendente (Ocorrência)' : recMeta ? recMeta.label : st.label}
                                </span>
                                {isPendingOcc && recMeta && (
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[9px] font-bold ${recMeta.badgeClass}`}
                                  >
                                    {recMeta.label}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-2 px-3 min-w-[210px] max-w-[280px]">
                          <div className="space-y-1">
                            {doc.status === 'entregue' && (
                              <div className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                                <div className="font-bold flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" />
                                  <span className="truncate">
                                    Baixa: {doc.recebedorNome || 'Entrega confirmada'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-emerald-800 font-mono">
                                  {doc.recebedorDoc ? `Doc: ${doc.recebedorDoc} · ` : ''}
                                  {formatDateBR(doc.dataEntrega)}
                                  {doc.comprovanteNome ? ` · ${doc.comprovanteNome}` : ''}
                                </div>
                              </div>
                            )}
                            {latestOcc && (
                              <div
                                className={`text-[11px] rounded px-2 py-1 border ${
                                  latestOcc.status !== 'resolvida' && latestOcc.status !== 'estornada'
                                    ? 'text-amber-950 bg-amber-50 border-amber-300'
                                    : 'text-slate-800 bg-slate-50 border-slate-300'
                                }`}
                              >
                                <div className="font-bold flex items-center justify-between gap-1">
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <AlertTriangle className={`w-3 h-3 shrink-0 ${isOcorrenciaAtiva(latestOcc.status) ? 'text-amber-600' : 'text-slate-500'}`} />
                                    {latestOcc.codigo} — {latestOcc.motivo}
                                  </span>
                                  <span className={`text-[9px] uppercase font-bold shrink-0 ${isOcorrenciaAtiva(latestOcc.status) ? 'text-amber-800' : OCORRENCIA_STATUS_META[latestOcc.status].colorClass}`}>
                                    {isOcorrenciaAtiva(latestOcc.status) ? 'Pendente' : OCORRENCIA_STATUS_META[latestOcc.status].label}
                                  </span>
                                </div>
                                <div className="text-[10px] truncate" title={latestOcc.descricao}>
                                  {latestOcc.descricao}
                                </div>
                                {docOccs.length > 1 && (
                                  <div className="text-[10px] font-semibold">
                                    +{docOccs.length - 1} outra(s) ocorrência(s)
                                  </div>
                                )}
                              </div>
                            )}
                            {doc.status === 'saiu_entrega' && !latestOcc && (
                              <div className="text-[11px] font-semibold text-[#C2410C] bg-orange-50 border border-orange-200 rounded px-2 py-1">
                                A caminho / Em rota de entrega
                              </div>
                            )}
                            {doc.status !== 'entregue' && !latestOcc && doc.status !== 'saiu_entrega' && (
                              <span className="text-[11px] text-slate-600">
                                {recStage === 'recebido'
                                  ? 'Recebido na conferência'
                                  : recStage === 'em_recebimento'
                                    ? 'Em recebimento — aguardando conferência'
                                    : recStage === 'aguardando_recebimento'
                                      ? 'Aguardando recebimento na filial'
                                      : 'Aguardando baixa'}
                              </span>
                            )}
                          </div>
                        </td>
                        {hasRowActions && (
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {canDriverAct &&
                                manifesto.status === 'em_viagem' &&
                                onReceiveDocument &&
                                recStage !== 'recebido' && (
                                  <button
                                    type="button"
                                    disabled={receiveBusyKey !== null}
                                    onClick={() => void handleTriggerReceiveDoc(doc)}
                                    title="Confirmar recebimento deste documento"
                                    className="px-1.5 py-1 text-[10px] font-bold bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white rounded cursor-pointer"
                                  >
                                    {receiveBusyKey === doc.id ? '...' : 'Receber'}
                                  </button>
                                )}
                              {canDriverAct && onMarkEmRota && doc.status !== 'saiu_entrega' && (
                                <button
                                  type="button"
                                  onClick={() => onMarkEmRota(doc)}
                                  title="Marcar A caminho / Em rota"
                                  className="px-1.5 py-1 text-[10px] font-bold bg-[#1565C0] hover:bg-[#0D47A1] text-white rounded cursor-pointer"
                                >
                                  Rota
                                </button>
                              )}
                              {canDriverAct && onOpenOcorrencia && (
                                <button
                                  type="button"
                                  onClick={() => onOpenOcorrencia(doc)}
                                  title="Registrar ocorrência neste documento"
                                  className="px-1.5 py-1 text-[10px] font-bold bg-amber-600 hover:bg-amber-700 text-white rounded cursor-pointer"
                                >
                                  Ocor.
                                </button>
                              )}
                              {canDriverAct && onOpenBaixa && (
                                <button
                                  type="button"
                                  onClick={() => onOpenBaixa(doc)}
                                  title="Dar baixa de entrega (POD)"
                                  className="px-1.5 py-1 text-[10px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded cursor-pointer"
                                >
                                  Baixar
                                </button>
                              )}
                              {onPrintLabels && (
                                <button
                                  type="button"
                                  onClick={() => onPrintLabels(doc)}
                                  title={`Imprimir etiquetas ${doc.numero}`}
                                  className="p-1 text-[#1565C0] hover:bg-blue-50 rounded cursor-pointer"
                                >
                                  <Tag className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onRemoveDocument && manifesto.status === 'aberto' && (doc.status !== 'entregue' || canEditDelivered) && (
                                <button
                                  type="button"
                                  onClick={() => void onRemoveDocument(manifesto, doc)}
                                  title={`Remover ${doc.numero} da viagem`}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onRemoveDocument && manifesto.status === 'aberto' && doc.status === 'entregue' && !canEditDelivered && (
                                <span
                                  title="Documento entregue protegido — somente equipe autorizada"
                                  className="p-1 text-amber-700 inline-flex items-center"
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Cards mobile */}
            <div className="md:hidden space-y-2.5">
              {filteredDocs.map((doc) => {
                const st = MINUTA_STATUS_META[doc.status];
                const nfeLabel = doc.numeroNfe || doc.awb || '—';
                const docOccs = occurrencesByMinuta.get(doc.id) ?? [];
                const latestOcc = docOccs[0];
                const canDriverAct = doc.status !== 'entregue' && doc.status !== 'cancelada';
                return (
                  <div
                    key={doc.id}
                    className="border border-[#CBD5E1] rounded bg-white p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-[#1565C0]">{doc.numero}</div>
                        <div className="font-mono text-[11px] text-slate-700 truncate" title={nfeLabel}>
                          NF-e / AWB: {nfeLabel}
                        </div>
                      </div>
                      {(() => {
                        const hasOpenOcc = docOccs.some((o) => isOcorrenciaAtiva(o.status));
                        const isPendingOcc = doc.status === 'ocorrencia' || (hasOpenOcc && doc.status !== 'entregue');
                        return (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${
                              isPendingOcc
                                ? 'bg-amber-50 text-amber-900 border-amber-400'
                                : MINUTA_BADGE_CLASSES[doc.status]
                            }`}
                          >
                            {doc.status === 'entregue' && <Lock className="w-2.5 h-2.5" />}
                            {isPendingOcc ? 'Pendente (Ocorrência)' : st.label}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="space-y-0.5 text-[11px]">
                      <div className="text-slate-700 truncate">
                        <strong className="text-[#111827]">Dest:</strong> {doc.destinatario}
                      </div>
                      <div className="text-slate-700 truncate">
                        <strong className="text-[#111827]">Destino:</strong> {doc.destino}
                      </div>
                    </div>

                    {doc.status === 'entregue' && (
                      <div className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5">
                        <div className="font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          Baixado: {doc.recebedorNome || 'Entrega confirmada'}
                        </div>
                        <div className="text-[10px] font-mono text-emerald-800">
                          {doc.recebedorDoc ? `Doc: ${doc.recebedorDoc} · ` : ''}
                          {formatDateBR(doc.dataEntrega)}
                        </div>
                      </div>
                    )}
                    {latestOcc && (
                      <div
                        className={`text-[11px] rounded px-2.5 py-1.5 border ${
                          isOcorrenciaAtiva(latestOcc.status)
                            ? 'text-amber-950 bg-amber-50 border-amber-300'
                            : 'text-slate-800 bg-slate-50 border-slate-300'
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${isOcorrenciaAtiva(latestOcc.status) ? 'text-amber-600' : 'text-slate-500'}`} />
                            {latestOcc.codigo} — {latestOcc.motivo}
                          </span>
                          <span className="text-[9px] uppercase font-bold">
                            {isOcorrenciaAtiva(latestOcc.status) ? 'Pendente' : OCORRENCIA_STATUS_META[latestOcc.status].label}
                          </span>
                        </div>
                        <div className="text-[10px]">{latestOcc.descricao}</div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E2E8F0] font-mono text-[11px]">
                      <span className="text-[#111827]">
                        {doc.volumes} vol · {formatKg(doc.pesoKg)}
                      </span>
                      <span className="font-bold text-[#111827]">{formatBRL(doc.valorNota)}</span>
                    </div>

                    {canDriverAct && (onMarkEmRota || onOpenOcorrencia || onOpenBaixa) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {onMarkEmRota && doc.status !== 'saiu_entrega' && (
                          <button
                            type="button"
                            onClick={() => onMarkEmRota(doc)}
                            className="flex-1 py-1.5 px-2 rounded bg-[#1565C0] text-white text-[11px] font-bold cursor-pointer"
                          >
                            A caminho
                          </button>
                        )}
                        {onOpenOcorrencia && (
                          <button
                            type="button"
                            onClick={() => onOpenOcorrencia(doc)}
                            className="flex-1 py-1.5 px-2 rounded bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Ocorrência
                          </button>
                        )}
                        {onOpenBaixa && (
                          <button
                            type="button"
                            onClick={() => onOpenBaixa(doc)}
                            className="flex-1 py-1.5 px-2 rounded bg-emerald-700 text-white text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            Baixar
                          </button>
                        )}
                      </div>
                    )}

                    {onPrintLabels && (
                      <button
                        type="button"
                        onClick={() => onPrintLabels(doc)}
                        className={`${btnSecondaryCls} w-full`}
                      >
                        <Tag className="w-3.5 h-3.5" />
                        Etiquetas de volume
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Painel consolidado de Baixas e Ocorrências do App Motorista */}
            {(deliveredDocs.length > 0 || tripOcorrencias.length > 0) && (
              <div className="border border-[#CBD5E1] rounded overflow-hidden bg-[#F8FAFC]">
                <div className="px-3 py-2 bg-[#EEF3F8] border-b border-[#CBD5E1] text-xs font-bold text-[#1E293B]">
                  Registro de Baixas e Ocorrências desta Viagem ({deliveredDocs.length} baixa(s) · {tripOcorrencias.length} ocorrência(s))
                </div>
                <div className="divide-y divide-[#E2E8F0] max-h-56 overflow-y-auto">
                  {tripOcorrencias.map((occ) => (
                    <div key={occ.id} className="px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-red-50/40">
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-[#1565C0] mr-1.5">{occ.minutaNumero}</span>
                        <span className="font-bold text-red-800">
                          Ocorrência {occ.codigo} — {occ.motivo}
                        </span>
                        <div className="text-[11px] text-slate-800">{occ.descricao}</div>
                      </div>
                      <div className="text-[10px] font-mono text-slate-700 shrink-0 text-right">
                        <div className={OCORRENCIA_STATUS_META[occ.status].colorClass + ' font-bold font-sans'}>
                          {OCORRENCIA_STATUS_META[occ.status].label}
                        </div>
                        <div>{occ.responsavel || 'Motorista'} · {formatTimestampBR(occ.createdAt)}</div>
                      </div>
                    </div>
                  ))}
                  {deliveredDocs.map((doc) => (
                    <div key={`pod-${doc.id}`} className="px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-emerald-50/40">
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-[#1565C0] mr-1.5">{doc.numero}</span>
                        <span className="font-bold text-emerald-800">
                          Entrega baixada — {doc.recebedorNome || 'Confirmada'}
                        </span>
                        <div className="text-[11px] text-slate-800">
                          {doc.destinatario}
                          {doc.recebedorDoc ? ` · Doc: ${doc.recebedorDoc}` : ''}
                          {doc.comprovanteNome ? ` · Comprovante: ${doc.comprovanteNome}` : ''}
                        </div>
                      </div>
                      <div className="text-[10px] font-mono text-emerald-800 font-semibold shrink-0">
                        {formatDateBR(doc.dataEntrega)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Rodapé de ações */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#D4DCE4]">
          <div className="flex flex-wrap items-center gap-2">
            {onPrintManifesto && (
              <button
                type="button"
                onClick={() => onPrintManifesto(manifesto)}
                className={btnSecondaryCls}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir MDF-e
              </button>
            )}
            {onOpenDetails && (
              <button
                type="button"
                onClick={() => onOpenDetails(manifesto)}
                className={btnSecondaryCls}
              >
                <FileText className="w-3.5 h-3.5" />
                Abrir ficha completa
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {manifesto.status === 'aberto' && !startLock.locked && onStartTrip && (
              <button
                type="button"
                onClick={() => onStartTrip(manifesto)}
                className={btnPrimaryCls}
              >
                <Truck className="w-3.5 h-3.5" />
                Iniciar viagem
              </button>
            )}
            {manifesto.status === 'aberto' && startLock.allDocsFinished && (
              <span
                title={startLock.reason}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 rounded"
              >
                <Lock className="w-3.5 h-3.5" />
                Docs concluídos — início bloqueado
              </span>
            )}
            {manifesto.status === 'em_viagem' &&
              !recebState.veiculoRecebido &&
              onReceiveVehicle && (
                <button
                  type="button"
                  disabled={receiveBusyKey !== null}
                  onClick={() => void handleTriggerReceiveVehicle()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 rounded cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  {receiveBusyKey === '__vehicle__' ? 'Registrando...' : 'Receber veículo'}
                </button>
              )}
            {manifesto.status === 'em_viagem' && onFinishTrip && (
              <button
                type="button"
                onClick={() => onFinishTrip(manifesto)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Finalizar viagem
              </button>
            )}
            {manifesto.status === 'encerrado' &&
              (canEditDelivered && onEstornarTrip ? (
                <button
                  type="button"
                  onClick={() => onEstornarTrip(manifesto)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Estornar viagem (ajustes)
                </button>
              ) : (
                <span
                  title="Somente Admin / Gerência / Proprietário pode estornar uma viagem finalizada"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-300 rounded"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Finalizada — estorno restrito
                </span>
              ))}
            <button type="button" onClick={onClose} className={btnSecondaryCls}>
              Fechar
            </button>
          </div>
        </div>
      </div>

      {onAddColeta && canModifyDocs && (
        <ColetaPickerModal
          open={coletaPickerOpen}
          title={`Buscar Pedidos de Coleta — ${manifesto.numero}`}
          subtitle={`Selecione pedidos de coleta para vincular ao veículo ${manifesto.veiculoPlaca} (${manifesto.motoristaNome})`}
          coletas={coletas}
          selectedColetaIds={linkedColetas.map((c) => c.id)}
          busyColetaId={coletaBusyId}
          onSelect={async (coleta) => {
            setColetaBusyId(coleta.id);
            try {
              await onAddColeta(manifesto, coleta);
              setScanMsg({
                tone: 'ok',
                text: `Coleta ${coleta.numero} vinculada à viagem ${manifesto.numero}!`,
              });
            } catch {
              setScanMsg({
                tone: 'err',
                text: 'Erro ao vincular pedido de coleta. Tente novamente.',
              });
            } finally {
              setColetaBusyId(null);
            }
          }}
          onClose={() => setColetaPickerOpen(false)}
        />
      )}
      {canModifyDocs && (
        <BarcodeScannerModal
          open={cameraScannerOpen}
          continuous
          title={`Bipar na Viagem — ${manifesto.numero}`}
          subtitle="Aponte a câmera para Minuta, CT-e ou NF-e"
          onScan={(decodedText) => {
            void handleScanAdd(decodedText);
          }}
          onClose={() => setCameraScannerOpen(false)}
        />
      )}
    </ModalShell>
  );
}
