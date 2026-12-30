import React, { useEffect, useMemo, useRef, useState } from 'react';
import { savePodProofCloud, syncLiveTrackingIfPublished } from '../../lib/cloudStore';
import {
  ArrowDown,
  ArrowUp,
  ArrowDownToLine,
  ArrowUpToLine,
  Barcode,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Copy,
  FilePlus2,
  FileText,
  FilterX,
  FolderSearch,
  Maximize2,
  Minimize2,
  Minus,
  Paperclip,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Star,
  StickyNote,
  Truck,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  MINUTA_STATUS_META,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatKg,
  generateDocId,
  getMinutaCancelLock,
  isOcorrenciaAtiva,
  parseNfeBarcode,
  saveCanhotoPreviewLocal,
  todayISO,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  corrigirOcorrencia,
  createRecord,
  deleteRecord,
  estornarOcorrencia,
  listMinutaEventos,
  updateRecord,
} from '../../lib/tmsService';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import {
  Minuta,
  MinutaEvento,
  MinutaStatus,
  Ocorrencia,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import {
  EstornoModalMode,
  EstornoOcorrenciaModal,
} from '../EstornoOcorrenciaModal';
import { VolumeLabelsModal } from '../BarcodeLabelsModal';
import { DactePreviewModal } from '../DactePreviewModal';
import {
  copyTextToClipboard,
  xpClearBtnCls,
  xpGroupBoxCls,
  xpInputCls,
  xpLabelCls,
  xpLegendCls,
  xpSelectCls,
} from '../coletas/coletaDesktopHelpers';
import {
  DocumentoStatusIcon,
  getMinutaCreatedAt,
  getMinutaErpStatusLabel,
} from '../documentos/DocumentoStatusIcon';
import { DocumentoDetailTab } from '../documentos/DocumentoDetailTab';
import {
  CancelarDocModal,
  OcorrenciaDocModal,
  RecebidoPodModal,
  SegurosDocModal,
} from '../documentos/DocumentoActionModals';

type MainTab = 'pesquisar' | 'documento';
type SearchMode = 'doc_cliente' | 'cte' | 'nfs' | 'rps';
type DetailSubTab =
  | 'geral'
  | 'expedidor'
  | 'recebedor'
  | 'anexos'
  | 'historico'
  | 'ocorrencias'
  | 'impostos'
  | 'prazo'
  | 'anterior'
  | 'observacoes'
  | 'cubagem'
  | 'nfe'
  | 'servicos'
  | 'carregamento'
  | 'adicionais';

const TOOLBAR_BTN_CLS =
  'h-[26px] w-[26px] inline-flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#7F9DB9] hover:bg-gradient-to-b hover:from-[#FFFFFF] hover:to-[#C6DDF4] active:from-[#B5CDE8] active:to-[#DCE8F5] disabled:opacity-35 disabled:hover:border-transparent disabled:hover:bg-none cursor-pointer shrink-0 transition-colors';

const TOOLBAR_TEXT_BTN_CLS =
  'h-[26px] px-2 inline-flex items-center gap-1 rounded-[2px] border border-transparent hover:border-[#7F9DB9] hover:bg-gradient-to-b hover:from-[#FFFFFF] hover:to-[#C6DDF4] active:from-[#B5CDE8] active:to-[#DCE8F5] disabled:opacity-35 disabled:hover:border-transparent disabled:hover:bg-none cursor-pointer shrink-0 transition-colors text-[11px] font-medium text-[#142840] whitespace-nowrap';

const STRIP_BTN_CLS =
  'h-[24px] w-[24px] inline-flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#7F9DB9] hover:bg-gradient-to-b hover:from-white hover:to-[#C6DDF4] disabled:opacity-35 cursor-pointer shrink-0';

function moneyFmt(v: number): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(v) ? v : 0);
}

export function RastreamentoScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  onNavigate,
  isFavorite,
  onToggleFavorite,
  canEditDelivered = false,
  operatorName,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onNavigate: (code: ScreenCode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  canEditDelivered?: boolean;
  operatorName?: string;
}) {
  const defaultFilial = useMemo(() => {
    const city = data.workspace?.city?.trim() || 'Matriz';
    const uf = data.workspace?.state?.trim() || '';
    return uf ? `${city} - ${uf}` : city;
  }, [data.workspace?.city, data.workspace?.state]);

  const brandInitial = (data.workspace?.companyName || 'T').trim().charAt(0).toUpperCase() || 'T';

  // Window / Tabs state
  const [activeTab, setActiveTab] = useState<MainTab>('pesquisar');
  const [isMaximized, setIsMaximized] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState<'print' | 'opcoes' | 'cliente' | 'plus' | 'outros' | null>(null);

  // Filters (Image 1)
  const [searchMode, setSearchMode] = useState<SearchMode>('cte');
  const [fFilial, setFFilial] = useState('');
  const [fDocumento, setFDocumento] = useState('');
  const [fSerie, setFSerie] = useState('');
  const [fChaveCte, setFChaveCte] = useState('');
  const [fRemetente, setFRemetente] = useState('');
  const [fEmissaoDe, setFEmissaoDe] = useState('');
  const [fEmissaoAte, setFEmissaoAte] = useState('');
  const [fDestinatario, setFDestinatario] = useState('');
  const [fEntradaDe, setFEntradaDe] = useState('');
  const [fEntradaAte, setFEntradaAte] = useState('');
  const [fTomador, setFTomador] = useState('');
  const [fPartTomador, setFPartTomador] = useState('');
  const [fDigitador, setFDigitador] = useState('');
  const [fOrigem, setFOrigem] = useState('');
  const [fDestino, setFDestino] = useState('');
  const [fStatus, setFStatus] = useState<'todos' | MinutaStatus>('todos');

  // Right "Opções" box
  const [optEmissaoFmt, setOptEmissaoFmt] = useState<'datahora' | 'data'>('datahora');
  const [optEntradaFmt, setOptEntradaFmt] = useState<'datahora' | 'data'>('data');
  const [optNumDocCliente, setOptNumDocCliente] = useState('');
  const [optFilialEmissao, setOptFilialEmissao] = useState(true);
  const [optFilialEntrega, setOptFilialEntrega] = useState(true);
  const [optFilialAtual, setOptFilialAtual] = useState(false);
  const [optFilialNfs, setOptFilialNfs] = useState(false);
  const [optDigitalizacao, setOptDigitalizacao] = useState<'digitalizados' | 'sem' | 'todos'>('todos');
  const [optRegimeEspecial, setOptRegimeEspecial] = useState<'globalizado' | 'normal' | 'todos'>('todos');

  // Grids selection & lower "Documentos selecionados" tray
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activeSelectedTrayId, setActiveSelectedTrayId] = useState<string | null>(null);
  const [scanNumero, setScanNumero] = useState('');
  const [scanChave, setScanChave] = useState('');

  // Open Documento detail tab
  const [docDetailId, setDocDetailId] = useState<string | null>(null);
  const [docDetailSubTab, setDocDetailSubTab] = useState<DetailSubTab>('geral');
  const [eventos, setEventos] = useState<MinutaEvento[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [savingPatch, setSavingPatch] = useState(false);

  // Action Modals
  const [busyAction, setBusyAction] = useState(false);
  const [recebidoDoc, setRecebidoDoc] = useState<Minuta | null>(null);
  const [cancelarDoc, setCancelarDoc] = useState<Minuta | null>(null);
  const [ocorrenciaDoc, setOcorrenciaDoc] = useState<Minuta | null>(null);
  const [estornoTarget, setEstornoTarget] = useState<{
    oc: Ocorrencia;
    mode: EstornoModalMode;
  } | null>(null);
  const [resolvingOc, setResolvingOc] = useState<Ocorrencia | null>(null);
  const [resolucaoDraft, setResolucaoDraft] = useState('');
  const [segurosOpen, setSegurosOpen] = useState(false);
  const [dacteMinuta, setDacteMinuta] = useState<Minuta | null>(null);
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);

  const autorNome = operatorName || data.crmUsuarios[0]?.nome || 'Equipe Autorizada';

  const docInputRef = useRef<HTMLInputElement | null>(null);
  const menuHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuHostRef.current && !menuHostRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, []);

  const occurrenceMinutaIds = useMemo(
    () => new Set(data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status)).map((o) => o.minutaId)),
    [data.ocorrencias],
  );

  // Distinct dropdown filter options
  const remetenteOpts = useMemo(
    () => Array.from(new Set(data.minutas.map((m) => m.remetente).filter(Boolean))).sort(),
    [data.minutas],
  );
  const destinatarioOpts = useMemo(
    () => Array.from(new Set(data.minutas.map((m) => m.destinatario).filter(Boolean))).sort(),
    [data.minutas],
  );
  const origemOpts = useMemo(
    () => Array.from(new Set(data.minutas.map((m) => m.origem).filter(Boolean))).sort(),
    [data.minutas],
  );
  const destinoOpts = useMemo(
    () => Array.from(new Set(data.minutas.map((m) => m.destino).filter(Boolean))).sort(),
    [data.minutas],
  );
  const filialOpts = useMemo(
    () => Array.from(new Set([defaultFilial, ...origemOpts, ...destinoOpts].filter(Boolean))),
    [defaultFilial, origemOpts, destinoOpts],
  );
  const digitadorOpts = useMemo(() => {
    const names = data.crmUsuarios.map((u) => u.nome).filter(Boolean);
    return Array.from(new Set(names)).sort();
  }, [data.crmUsuarios]);

  const digitadorDisplay = useMemo(() => {
    const fallback = data.workspace?.companyName ? `Operador (${data.workspace.companyName.slice(0, 12)})` : 'Operador TMS';
    return data.crmUsuarios[0]?.nome || fallback;
  }, [data.crmUsuarios, data.workspace?.companyName]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredMinutas = useMemo(() => {
    const qDoc = fDocumento.trim().toLowerCase();
    const qChave = fChaveCte.trim().toLowerCase();
    const qNumCli = optNumDocCliente.trim().toLowerCase();
    const qFil = fFilial.trim().toLowerCase();
    const qRem = fRemetente.trim().toLowerCase();
    const qDest = fDestinatario.trim().toLowerCase();
    const qTom = fTomador.trim().toLowerCase();
    const qOri = fOrigem.trim().toLowerCase();
    const qDes = fDestino.trim().toLowerCase();

    return data.minutas.filter((m) => {
      if (fStatus !== 'todos' && m.status !== fStatus) return false;
      if (fSerie && fSerie !== '1') return false;

      if (qFil && (optFilialEmissao || optFilialEntrega || optFilialAtual || optFilialNfs)) {
        const hay = [
          optFilialEmissao ? `${defaultFilial} ${m.origem}` : '',
          optFilialEntrega ? m.destino : '',
          optFilialAtual ? `${defaultFilial} ${m.origem}` : '',
          optFilialNfs ? m.numeroNfe : '',
        ]
          .join(' ')
          .toLowerCase();
        const cityPart = qFil.split(' - ')[0];
        if (!hay.includes(cityPart) && !hay.includes(qFil)) return false;
      }

      if (qDoc) {
        if (searchMode === 'doc_cliente') {
          if (!`${m.numeroNfe} ${m.coletaNumero ?? ''}`.toLowerCase().includes(qDoc)) return false;
        } else if (searchMode === 'nfs' || searchMode === 'rps') {
          if (!`${m.numero} ${m.numeroNfe}`.toLowerCase().includes(qDoc)) return false;
        } else {
          if (!`${m.numero} ${m.awb ?? ''} ${m.numeroNfe}`.toLowerCase().includes(qDoc)) return false;
        }
      }

      if (qChave && !`${m.numeroNfe} ${m.awb ?? ''} ${m.numero}`.toLowerCase().includes(qChave)) return false;
      if (qNumCli && !`${m.numeroNfe} ${m.coletaNumero ?? ''}`.toLowerCase().includes(qNumCli)) return false;
      if (qRem && !m.remetente.toLowerCase().includes(qRem)) return false;
      if (qDest && !m.destinatario.toLowerCase().includes(qDest)) return false;
      if (qOri && !m.origem.toLowerCase().includes(qOri)) return false;
      if (qDes && !m.destino.toLowerCase().includes(qDes)) return false;

      if (qTom) {
        const tomadorNome = m.tipoFrete === 'FOB' ? m.destinatario : m.remetente;
        if (!tomadorNome.toLowerCase().includes(qTom)) return false;
      }
      if (fPartTomador === 'remetente' && m.tipoFrete === 'FOB') return false;
      if (fPartTomador === 'destinatario' && m.tipoFrete !== 'FOB') return false;
      if (fDigitador && !digitadorDisplay.toLowerCase().includes(fDigitador.toLowerCase())) return false;

      const created = getMinutaCreatedAt(m).isoDate;
      if (fEmissaoDe && created < fEmissaoDe) return false;
      if (fEmissaoAte && created > fEmissaoAte) return false;
      if (fEntradaDe && created < fEntradaDe) return false;
      if (fEntradaAte && created > fEntradaAte) return false;

      const hasPod = Boolean(m.recebedorNome || m.comprovanteNome);
      if (optDigitalizacao === 'digitalizados' && !hasPod) return false;
      if (optDigitalizacao === 'sem' && hasPod) return false;

      return true;
    });
  }, [
    data.minutas,
    defaultFilial,
    digitadorDisplay,
    fChaveCte,
    fDestinatario,
    fDestino,
    fDigitador,
    fDocumento,
    fEmissaoAte,
    fEmissaoDe,
    fEntradaAte,
    fEntradaDe,
    fFilial,
    fOrigem,
    fPartTomador,
    fRemetente,
    fSerie,
    fStatus,
    fTomador,
    optDigitalizacao,
    optFilialAtual,
    optFilialEmissao,
    optFilialEntrega,
    optFilialNfs,
    optNumDocCliente,
    searchMode,
  ]);

  const availableRows = useMemo(
    () => filteredMinutas.filter((m) => !selectedSet.has(m.id)),
    [filteredMinutas, selectedSet],
  );

  const selectedRows = useMemo(
    () =>
      selectedIds
        .map((id) => data.minutas.find((m) => m.id === id))
        .filter((m): m is Minuta => Boolean(m)),
    [data.minutas, selectedIds],
  );

  const availableTotal = useMemo(
    () => availableRows.reduce((s, m) => s + (m.valorFrete || 0), 0),
    [availableRows],
  );

  const detailMinuta = useMemo(
    () => (docDetailId ? data.minutas.find((m) => m.id === docDetailId) ?? null : null),
    [data.minutas, docDetailId],
  );

  const activeContextDoc = useMemo(() => {
    if (activeTab === 'documento' && detailMinuta) return detailMinuta;
    if (activeDocId) {
      const found = data.minutas.find((m) => m.id === activeDocId);
      if (found) return found;
    }
    if (activeSelectedTrayId) {
      const found = data.minutas.find((m) => m.id === activeSelectedTrayId);
      if (found) return found;
    }
    return availableRows[0] ?? selectedRows[0] ?? null;
  }, [activeDocId, activeSelectedTrayId, activeTab, availableRows, data.minutas, detailMinuta, selectedRows]);

  // Keep activeDocId pointing to a valid row
  useEffect(() => {
    if (!activeDocId && availableRows.length > 0) {
      setActiveDocId(availableRows[0].id);
    }
  }, [activeDocId, availableRows]);

  const loadEvents = async (minutaId: string) => {
    setLoadingEvents(true);
    try {
      const list = await listMinutaEventos(uid, minutaId);
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setEventos(list);
    } catch {
      onNotify('Não foi possível carregar o histórico do documento.', 'error');
      setEventos([]);
    } finally {
      setLoadingEvents(false);
    }
  };

  const openDocumentoTab = async (minuta: Minuta, subTab: DetailSubTab = 'geral') => {
    setDocDetailId(minuta.id);
    setActiveDocId(minuta.id);
    setDocDetailSubTab(subTab);
    setActiveTab('documento');
    setOpenMenu(null);
    await loadEvents(minuta.id);
  };

  const clearFilters = () => {
    setFFilial('');
    setFDocumento('');
    setFSerie('');
    setFChaveCte('');
    setFRemetente('');
    setFEmissaoDe('');
    setFEmissaoAte('');
    setFDestinatario('');
    setFEntradaDe('');
    setFEntradaAte('');
    setFTomador('');
    setFPartTomador('');
    setFDigitador('');
    setFOrigem('');
    setFDestino('');
    setFStatus('todos');
    setOptNumDocCliente('');
    setOptDigitalizacao('todos');
    setOptRegimeEspecial('todos');
    onNotify('Filtros limpos.');
  };

  // Selection tray movement handlers (Image 1 middle strip)
  const toggleChecked = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveDown = () => {
    const idsToAdd =
      checkedIds.length > 0
        ? checkedIds.filter((id) => availableRows.some((m) => m.id === id))
        : activeDocId && availableRows.some((m) => m.id === activeDocId)
          ? [activeDocId]
          : [];
    if (idsToAdd.length === 0) return;
    setSelectedIds((prev) => Array.from(new Set([...prev, ...idsToAdd])));
    setCheckedIds([]);
    setActiveSelectedTrayId(idsToAdd[0]);
  };

  const moveUp = () => {
    if (!activeSelectedTrayId) {
      if (selectedIds.length === 0) return;
      const last = selectedIds[selectedIds.length - 1];
      setSelectedIds((prev) => prev.filter((id) => id !== last));
      setActiveDocId(last);
      return;
    }
    const target = activeSelectedTrayId;
    setSelectedIds((prev) => prev.filter((id) => id !== target));
    setActiveDocId(target);
    setActiveSelectedTrayId(null);
  };

  const moveAllDown = () => {
    if (availableRows.length === 0) return;
    const allIds = availableRows.map((m) => m.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...allIds])));
    setCheckedIds([]);
    setActiveSelectedTrayId(allIds[0]);
  };

  const moveAllUp = () => {
    if (selectedIds.length === 0) return;
    setActiveDocId(selectedIds[0]);
    setSelectedIds([]);
    setActiveSelectedTrayId(null);
  };

  const handleScanAdd = (raw: string, byKey: boolean) => {
    const q = raw.trim().toLowerCase();
    if (!q) return;
    const parsed = byKey ? parseNfeBarcode(raw) : null;
    const match = data.minutas.find((m) => {
      if (byKey) {
        return (
          m.numeroNfe.toLowerCase().includes(q) ||
          (parsed?.isChave44 && m.numeroNfe.includes(parsed.numeroNfe)) ||
          (m.awb ?? '').toLowerCase().includes(q)
        );
      }
      return m.numero.toLowerCase() === q || m.numero.toLowerCase().includes(q);
    });
    if (!match) {
      onNotify(`Documento não encontrado para "${raw.trim()}".`, 'error');
      return;
    }
    setSelectedIds((prev) => (prev.includes(match.id) ? prev : [...prev, match.id]));
    setActiveSelectedTrayId(match.id);
    if (byKey) setScanChave('');
    else setScanNumero('');
    onNotify(`Documento ${match.numero} adicionado aos selecionados.`);
  };

  // CSV & clipboard helpers
  const exportDocsCsv = (rows: Minuta[], suffix: string) => {
    setOpenMenu(null);
    exportToCsv(
      `documentos-${suffix}-${todayISO()}.csv`,
      [
        'Número',
        'Status',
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
        'Valor Mercadoria (R$)',
        'Valor Frete (R$)',
        'Previsão',
        'Recebedor',
        'Data Entrega',
      ],
      rows.map((m) => [
        m.numero,
        getMinutaErpStatusLabel(m.status),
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
        m.valorNota.toFixed(2).replace('.', ','),
        m.valorFrete.toFixed(2).replace('.', ','),
        formatDateBR(m.previsaoEntrega),
        m.recebedorNome ?? '',
        formatDateBR(m.dataEntrega),
      ]),
    );
    onNotify(`CSV exportado com ${rows.length} documento(s).`);
  };

  const handleCopyDocSummary = async (m: Minuta) => {
    const text = [
      `DOCUMENTO / CT-e: ${m.numero}`,
      `Status: ${getMinutaErpStatusLabel(m.status)}`,
      `NF-e: ${m.numeroNfe || '—'}`,
      `Remetente: ${m.remetente} (${m.origem})`,
      `Destinatário: ${m.destinatario} (${m.destino})`,
      `Carga: ${m.volumes} vol · ${formatKg(m.pesoTaxado)} · Mercadoria: ${formatBRL(m.valorNota)}`,
      `Valor Frete: ${formatBRL(m.valorFrete)} (${m.tipoFrete})`,
      `Previsão de Entrega: ${formatDateBR(m.previsaoEntrega)}`,
      m.recebedorNome ? `Recebido por: ${m.recebedorNome} em ${formatDateBR(m.dataEntrega)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const ok = await copyTextToClipboard(text);
    onNotify(ok ? `Resumo de ${m.numero} copiado!` : 'Não foi possível copiar.', ok ? 'success' : 'error');
  };

  // Actions wired to Firestore
  const handleConfirmRecebido = async (payload: {
    recebedorNome: string;
    recebedorDoc: string;
    dataEntrega: string;
    local: string;
    detalhe: string;
    comprovanteNome: string;
    comprovanteDataUrl: string | null;
  }) => {
    if (!recebidoDoc) return;
    setBusyAction(true);
    try {
      await addMinutaEventAndStatus(
        uid,
        recebidoDoc.id,
        'entregue',
        {
          codigo: '01',
          titulo: 'Entrega realizada (POD)',
          local: payload.local || recebidoDoc.destino,
          detalhe: `Recebido por ${payload.recebedorNome}${payload.recebedorDoc ? ` (${payload.recebedorDoc})` : ''}${payload.detalhe ? ` · ${payload.detalhe}` : ''}`,
        },
        {
          recebedorNome: payload.recebedorNome,
          recebedorDoc: payload.recebedorDoc,
          dataEntrega: payload.dataEntrega,
          comprovanteNome: payload.comprovanteNome,
        },
      );
      if (payload.comprovanteDataUrl) {
        saveCanhotoPreviewLocal(recebidoDoc.id, payload.comprovanteDataUrl);
        await savePodProofCloud(
          recebidoDoc.ownerId || uid,
          recebidoDoc.id,
          'photo',
          payload.comprovanteDataUrl,
          payload.comprovanteNome,
        );
      }
      const targetId = recebidoDoc.id;
      const targetNum = recebidoDoc.numero;
      const updatedMinuta = {
        ...recebidoDoc,
        status: 'entregue' as const,
        recebedorNome: payload.recebedorNome,
        recebedorDoc: payload.recebedorDoc,
        dataEntrega: payload.dataEntrega,
        comprovanteNome: payload.comprovanteNome,
      };
      setRecebidoDoc(null);
      await onRefresh();
      if (docDetailId === targetId) await loadEvents(targetId);
      void syncLiveTrackingIfPublished(
        updatedMinuta.ownerId || uid,
        updatedMinuta,
        eventos,
        data.workspace,
      );
      onNotify(`Baixa (Recebido) registrada para ${targetNum} e comprovante salvo na nuvem.`);
    } catch {
      onNotify('Sem permissão ou erro ao baixar este documento. Tente novamente.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmCancelar = async (motivo: string) => {
    if (!cancelarDoc) return;
    const lock = getMinutaCancelLock(cancelarDoc, data.manifestos);
    if (lock.locked) {
      onNotify(lock.reason, 'error');
      setCancelarDoc(null);
      return;
    }
    setBusyAction(true);
    try {
      await addMinutaEventAndStatus(uid, cancelarDoc.id, 'cancelada', {
        codigo: 'CN',
        titulo: 'Documento cancelado',
        local: cancelarDoc.origem,
        detalhe: motivo.slice(0, 290),
      });
      const targetId = cancelarDoc.id;
      const targetNum = cancelarDoc.numero;
      setCancelarDoc(null);
      await onRefresh();
      if (docDetailId === targetId) await loadEvents(targetId);
      onNotify(`Documento ${targetNum} cancelado.`);
    } catch {
      onNotify('Não foi possível cancelar o documento.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateOcorrencia = async (codigo: string, motivo: string, descricao: string) => {
    if (!ocorrenciaDoc) return;
    if (ocorrenciaDoc.status === 'entregue' && !canEditDelivered) {
      onNotify('Documento entregue protegido. Somente equipe autorizada (Admin / Gerência) pode alterar.', 'error');
      return;
    }
    setBusyAction(true);
    try {
      const occId = generateDocId('OC');
      await createRecord('ocorrencias', occId, uid, {
        minutaId: ocorrenciaDoc.id,
        minutaNumero: ocorrenciaDoc.numero,
        codigo: codigo.slice(0, 10),
        motivo: motivo.slice(0, 120),
        descricao: descricao.slice(0, 500),
        status: 'aberta',
        etapaCrm: 'nova',
        prioridade: 'media',
        clienteNome: ocorrenciaDoc.destinatario.slice(0, 140),
        origem: 'interno',
      });
      if (ocorrenciaDoc.status !== 'entregue' && ocorrenciaDoc.status !== 'cancelada') {
        await addMinutaEventAndStatus(uid, ocorrenciaDoc.id, 'ocorrencia', {
          codigo: codigo.slice(0, 16),
          titulo: motivo.slice(0, 120),
          local: ocorrenciaDoc.destino.slice(0, 90),
          detalhe: descricao.slice(0, 300),
        });
      }
      const targetId = ocorrenciaDoc.id;
      const targetNum = ocorrenciaDoc.numero;
      setOcorrenciaDoc(null);
      await onRefresh();
      if (docDetailId === targetId) await loadEvents(targetId);
      onNotify(`Ocorrência registrada para ${targetNum}.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Não foi possível gravar a ocorrência.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmResolveOcc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingOc) return;
    setBusyAction(true);
    try {
      await updateRecord('ocorrencias', resolvingOc.id, {
        status: 'resolvida',
        resolucao: clampStr(resolucaoDraft || 'Resolvida via Consultar Documentos.', 500),
      });
      const targetId = resolvingOc.minutaId;
      const targetNum = resolvingOc.minutaNumero;
      setResolvingOc(null);
      setResolucaoDraft('');
      await onRefresh();
      if (docDetailId === targetId) await loadEvents(targetId);
      onNotify(`Ocorrência da minuta ${targetNum} resolvida.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao resolver ocorrência.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmEstornoOcc = async (params: {
    motivoEstorno: string;
    novoStatusMinuta: Minuta['status'] | null;
    reabrirComCorrecao: { codigo: string; motivo: string; descricao: string } | null;
  }) => {
    if (!estornoTarget) return;
    if (!canEditDelivered) {
      onNotify('Somente equipe autorizada (Admin / Gerência / Proprietário) pode estornar ocorrências.', 'error');
      return;
    }
    const oc = estornoTarget.oc;
    const min = data.minutas.find((m) => m.id === oc.minutaId) ?? null;
    const hasOthers = data.ocorrencias.some(
      (o) => o.minutaId === oc.minutaId && o.id !== oc.id && isOcorrenciaAtiva(o.status),
    );
    setBusyAction(true);
    try {
      await estornarOcorrencia({
        uid,
        ocorrencia: oc,
        minuta: min,
        motivoEstorno: params.motivoEstorno,
        autorNome,
        novoStatusMinuta: params.novoStatusMinuta,
        hasOtherActiveOcorrencias: hasOthers,
        reabrirComCorrecao: params.reabrirComCorrecao,
      });
      const targetId = oc.minutaId;
      setEstornoTarget(null);
      await onRefresh();
      if (docDetailId === targetId) await loadEvents(targetId);
      onNotify(
        params.reabrirComCorrecao
          ? `Ocorrência ${oc.codigo} estornada e nova ocorrência ${params.reabrirComCorrecao.codigo} lançada em ${oc.minutaNumero}.`
          : `Ocorrência ${oc.codigo} de ${oc.minutaNumero} estornada.`,
      );
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao estornar ocorrência.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmCorrecaoOcc = async (params: {
    codigo: string;
    motivo: string;
    descricao: string;
    responsavel: string;
  }) => {
    if (!estornoTarget) return;
    if (!canEditDelivered) {
      onNotify('Somente equipe autorizada (Admin / Gerência / Proprietário) pode corrigir ocorrências.', 'error');
      return;
    }
    const oc = estornoTarget.oc;
    const min = data.minutas.find((m) => m.id === oc.minutaId) ?? null;
    setBusyAction(true);
    try {
      await corrigirOcorrencia({
        uid,
        ocorrencia: oc,
        minuta: min,
        codigo: params.codigo,
        motivo: params.motivo,
        descricao: params.descricao,
        responsavel: params.responsavel,
        autorNome,
      });
      const targetId = oc.minutaId;
      setEstornoTarget(null);
      await onRefresh();
      if (docDetailId === targetId) await loadEvents(targetId);
      onNotify(`Ocorrência de ${oc.minutaNumero} corrigida.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao corrigir ocorrência.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSavePrazoObs = async (patch: { previsaoEntrega: string; observacoes: string }) => {
    if (!detailMinuta) return;
    if (detailMinuta.status === 'cancelada') return;
    if (detailMinuta.status === 'entregue' && !canEditDelivered) {
      onNotify('Documento entregue protegido. Somente equipe autorizada (Admin / Gerência) pode alterar.', 'error');
      return;
    }
    setSavingPatch(true);
    try {
      await updateRecord('minutas', detailMinuta.id, {
        previsaoEntrega: (patch.previsaoEntrega || detailMinuta.previsaoEntrega || todayISO()).slice(0, 20),
        observacoes: patch.observacoes.slice(0, 500),
        status: detailMinuta.status,
      });
      await onRefresh();
      onNotify(`Dados de ${detailMinuta.numero} atualizados.`);
    } catch {
      onNotify('Não foi possível salvar as alterações do documento.', 'error');
    } finally {
      setSavingPatch(false);
    }
  };

  const handleDeleteMinuta = async (m: Minuta) => {
    if (m.status !== 'emitida') {
      onNotify('Somente documentos em status Pendente/Emitida podem ser excluídos.', 'error');
      return;
    }
    const lock = getMinutaCancelLock(m, data.manifestos);
    if (lock.locked) {
      onNotify(lock.reason, 'error');
      return;
    }
    try {
      await deleteRecord('minutas', m.id);
      setSelectedIds((prev) => prev.filter((id) => id !== m.id));
      if (docDetailId === m.id) {
        setDocDetailId(null);
        setActiveTab('pesquisar');
      }
      if (activeDocId === m.id) setActiveDocId(null);
      await onRefresh();
      onNotify(`Documento ${m.numero} excluído.`);
    } catch {
      onNotify('Erro ao excluir documento.', 'error');
    }
  };

  const detailCancelLock = useMemo(
    () => (detailMinuta ? getMinutaCancelLock(detailMinuta, data.manifestos) : null),
    [detailMinuta, data.manifestos],
  );
  const activeContextCancelLock = useMemo(
    () => (activeContextDoc ? getMinutaCancelLock(activeContextDoc, data.manifestos) : null),
    [activeContextDoc, data.manifestos],
  );

  const handleRightCloseBtn = () => {
    if (activeTab === 'documento') {
      setActiveTab('pesquisar');
      return;
    }
    if (!activeContextDoc) {
      onNotify('Selecione um documento ativo para cancelar.');
      return;
    }
    if (activeContextCancelLock?.locked) {
      onNotify(activeContextCancelLock.reason, 'error');
      return;
    }
    setCancelarDoc(activeContextDoc);
  };

  const canActOnActive = Boolean(
    activeContextDoc && activeContextDoc.status !== 'entregue' && activeContextDoc.status !== 'cancelada',
  );

  const seguradoraDocs = useMemo(() => {
    if (activeTab === 'documento' && detailMinuta) return [detailMinuta];
    if (selectedRows.length > 0) return selectedRows;
    return filteredMinutas;
  }, [activeTab, detailMinuta, filteredMinutas, selectedRows]);

  const formatEmissaoCell = (m: Minuta): string => {
    const info = getMinutaCreatedAt(m);
    return optEmissaoFmt === 'datahora' ? `${info.dateBR} ${info.timeBR.slice(0, 5)}` : info.dateBR;
  };

  const activeWindowFrameCls = isMaximized
    ? 'fixed inset-2 z-[90] flex flex-col'
    : 'w-full flex flex-col';

  return (
    <div
      className={`${activeWindowFrameCls} bg-[#DCE8F5] border border-[#6F95C0] shadow-[0_2px_10px_rgba(20,50,90,0.2)] rounded-[3px] overflow-hidden select-none`}
      ref={menuHostRef}
    >
      {/* Classic XP Window Title Bar */}
      <div className="h-[26px] px-2 bg-gradient-to-b from-[#DDEBF9] via-[#BBD3EC] to-[#9FBFDF] border-b border-[#6F95C0] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-[18px] h-[18px] rounded-full bg-gradient-to-b from-[#E55B4F] to-[#B72217] border border-white/80 text-white text-[10px] font-black flex items-center justify-center shrink-0 shadow-sm">
            {brandInitial}
          </span>
          <span className="text-[12px] font-semibold text-[#18314F] truncate">
            Gestão Operacional - Documentos
          </span>
          <span className="text-[10px] font-mono text-[#3D5B7E] shrink-0">[#126]</span>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              title={isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
              className="ml-1 text-[#2E5580] hover:text-[#D97706] cursor-pointer"
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#F59E0B] text-[#D97706]' : ''}`} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized((v) => !v)}
            title={isMinimized ? 'Restaurar' : 'Minimizar'}
            className="w-[20px] h-[18px] rounded-[2px] border border-[#7F9DB9] bg-gradient-to-b from-[#EEF5FC] to-[#BDD3EA] hover:from-white hover:to-[#A5C3E2] flex items-center justify-center text-[#1B3A5C] cursor-pointer"
          >
            <Minimize2 className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsMinimized(false);
              setIsMaximized((v) => !v);
            }}
            title={isMaximized ? 'Restaurar tamanho' : 'Maximizar'}
            className="w-[20px] h-[18px] rounded-[2px] border border-[#7F9DB9] bg-gradient-to-b from-[#EEF5FC] to-[#BDD3EA] hover:from-white hover:to-[#A5C3E2] flex items-center justify-center text-[#1B3A5C] cursor-pointer"
          >
            <Maximize2 className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={handleRightCloseBtn}
            title={activeTab === 'documento' ? 'Voltar para Pesquisar' : 'Fechar / Cancelar'}
            className="w-[20px] h-[18px] rounded-[2px] border border-[#8C3F37] bg-gradient-to-b from-[#E89186] to-[#C84B3D] hover:from-[#F2A49A] hover:to-[#B3372A] flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {/* Classic ERP Top Icon Toolbar */}
          <div className="min-h-[34px] px-1.5 py-0.5 bg-gradient-to-b from-[#EEF4FB] via-[#DCE8F5] to-[#C9DCF0] border-b border-[#8FA9C7] flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-0.5 flex-wrap relative">
              <button
                type="button"
                title="Atualizar documentos"
                onClick={() => void onRefresh().then(() => onNotify('Documentos atualizados.'))}
                className={TOOLBAR_BTN_CLS}
              >
                <FolderSearch className="w-[17px] h-[17px] text-[#B87D14]" />
              </button>
              <button
                type="button"
                title="Focar pesquisa de documento"
                onClick={() => {
                  setActiveTab('pesquisar');
                  setFiltersOpen(true);
                  setTimeout(() => docInputRef.current?.focus(), 20);
                }}
                className={TOOLBAR_BTN_CLS}
              >
                <Search className="w-[17px] h-[17px] text-[#1D4E89]" />
              </button>
              <button
                type="button"
                title="Limpar filtros"
                onClick={clearFilters}
                className={TOOLBAR_BTN_CLS}
              >
                <FilterX className="w-[17px] h-[17px] text-[#B45309]" />
              </button>
              <button
                type="button"
                title="Emitir novo documento (#001)"
                onClick={() => onNavigate('001')}
                className={TOOLBAR_BTN_CLS}
              >
                <FilePlus2 className="w-[17px] h-[17px] text-[#2563EB]" />
              </button>

              {/* Printer Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  title="Impressão e exportação"
                  onClick={() => setOpenMenu((m) => (m === 'print' ? null : 'print'))}
                  className="h-[26px] px-1 inline-flex items-center gap-0.5 rounded-[2px] border border-transparent hover:border-[#7F9DB9] hover:bg-gradient-to-b hover:from-white hover:to-[#C6DDF4] cursor-pointer"
                >
                  <Printer className="w-[17px] h-[17px] text-[#334155]" />
                  <ChevronDown className="w-2.5 h-2.5 text-[#334155]" />
                </button>
                {openMenu === 'print' && (
                  <div className="absolute left-0 top-full mt-0.5 w-52 bg-[#F8FBFF] border border-[#6F95C0] shadow-lg z-50 py-1 text-[11px]">
                    <button
                      type="button"
                      disabled={!activeContextDoc}
                      onClick={() => {
                        setOpenMenu(null);
                        if (activeContextDoc) setDacteMinuta(activeContextDoc);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                    >
                      Visualizar DACTE / CT-e
                    </button>
                    <button
                      type="button"
                      disabled={!activeContextDoc}
                      onClick={() => {
                        setOpenMenu(null);
                        if (activeContextDoc) setLabelsMinuta(activeContextDoc);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                    >
                      Imprimir Etiquetas de Volume
                    </button>
                    <div className="my-1 border-t border-[#D3E1F0]" />
                    <button
                      type="button"
                      onClick={() => exportDocsCsv(filteredMinutas, 'disponiveis')}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                    >
                      Exportar Lista (CSV)
                    </button>
                    <button
                      type="button"
                      disabled={selectedRows.length === 0}
                      onClick={() => exportDocsCsv(selectedRows, 'selecionados')}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                    >
                      Exportar Selecionados (CSV)
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                title="Abrir documento selecionado"
                disabled={!activeContextDoc}
                onClick={() => activeContextDoc && void openDocumentoTab(activeContextDoc, 'geral')}
                className={TOOLBAR_BTN_CLS}
              >
                <FileText className="w-[17px] h-[17px] text-[#2D6A4F]" />
              </button>

              {/* Opções Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'opcoes' ? null : 'opcoes'))}
                  className={TOOLBAR_TEXT_BTN_CLS}
                >
                  <Wrench className="w-3.5 h-3.5 text-[#3B6998]" />
                  <span>Opções</span>
                  <ChevronDown className="w-2.5 h-2.5" />
                </button>
                {openMenu === 'opcoes' && (
                  <div className="absolute left-0 top-full mt-0.5 w-52 bg-[#F8FBFF] border border-[#6F95C0] shadow-lg z-50 py-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => exportDocsCsv(filteredMinutas, 'consulta')}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                    >
                      Exportar Consulta (CSV)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        setSegurosOpen(true);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                    >
                      Resumo de Seguros
                    </button>
                    <div className="my-1 border-t border-[#D3E1F0]" />
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onNavigate('510');
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                    >
                      Ocorrências / CRM (#510)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onNavigate('129');
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                    >
                      Controle de Viagens (#129)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onNavigate('131');
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                    >
                      Criar Viagem (#131)
                    </button>
                  </div>
                )}
              </div>

              {/* Extra controls visible when Documento tab is active (exact match to Image 2) */}
              {activeTab === 'documento' && detailMinuta && (
                <>
                  <div className="h-4 w-px bg-[#9BB6D3] mx-1" />

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu((m) => (m === 'cliente' ? null : 'cliente'))}
                      className={TOOLBAR_TEXT_BTN_CLS}
                    >
                      <span>Funções Cliente</span>
                      <ChevronDown className="w-2.5 h-2.5" />
                    </button>
                    {openMenu === 'cliente' && (
                      <div className="absolute left-0 top-full mt-0.5 w-52 bg-[#F8FBFF] border border-[#6F95C0] shadow-lg z-50 py-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            void handleCopyDocSummary(detailMinuta);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                        >
                          Copiar Resumo p/ Cliente
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onNavigate('127');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                        >
                          Portal de Rastreio (#127)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onNavigate('610');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                        >
                          Financeiro / Faturas (#610)
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={detailMinuta.status === 'entregue' && !canEditDelivered}
                    title={
                      detailMinuta.status === 'entregue' && !canEditDelivered
                        ? 'Documento entregue protegido — somente equipe autorizada'
                        : 'Ocorrências'
                    }
                    onClick={() => setOcorrenciaDoc(detailMinuta)}
                    className={TOOLBAR_TEXT_BTN_CLS}
                  >
                    <Paperclip className="w-3.5 h-3.5 text-[#334155]" />
                    <span>Ocorrências</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(detailCancelLock?.locked)}
                    title={detailCancelLock?.locked ? detailCancelLock.reason : 'Cancelar documento'}
                    onClick={() => {
                      if (detailCancelLock?.locked) {
                        onNotify(detailCancelLock.reason, 'error');
                        return;
                      }
                      setCancelarDoc(detailMinuta);
                    }}
                    className={`${TOOLBAR_TEXT_BTN_CLS} text-[#7F1D1D] font-bold`}
                  >
                    <XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
                    <span>Cancelar</span>
                  </button>

                  <button
                    type="button"
                    disabled={detailMinuta.status === 'entregue' || detailMinuta.status === 'cancelada'}
                    onClick={() => setRecebidoDoc(detailMinuta)}
                    className={`${TOOLBAR_TEXT_BTN_CLS} text-[#1F3A1D] font-bold`}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#B45309]" />
                    <span>Recebido</span>
                  </button>
                </>
              )}
            </div>

            {/* Right-aligned quick icons (exact match to Images 1 & 2) */}
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                title="Emitir novo documento (#001)"
                onClick={() => onNavigate('001')}
                className={TOOLBAR_BTN_CLS}
              >
                <Plus className="w-[18px] h-[18px] text-[#4E7E36] stroke-[3]" />
              </button>
              <button
                type="button"
                title="Remover ativo dos selecionados"
                onClick={moveUp}
                disabled={selectedIds.length === 0}
                className={TOOLBAR_BTN_CLS}
              >
                <Minus className="w-[18px] h-[18px] text-[#475569] stroke-[3]" />
              </button>
              <button
                type="button"
                title={filtersOpen ? 'Recolher filtros' : 'Expandir filtros'}
                onClick={() => {
                  setActiveTab('pesquisar');
                  setFiltersOpen((v) => !v);
                }}
                className={TOOLBAR_BTN_CLS}
              >
                {filtersOpen ? (
                  <ChevronUp className="w-[17px] h-[17px] text-[#334155] stroke-[2.5]" />
                ) : (
                  <ChevronDown className="w-[17px] h-[17px] text-[#334155] stroke-[2.5]" />
                )}
              </button>
              <button
                type="button"
                title="Baixa / Recebido (POD)"
                disabled={!canActOnActive}
                onClick={() => activeContextDoc && setRecebidoDoc(activeContextDoc)}
                className={TOOLBAR_BTN_CLS}
              >
                <Check className="w-[18px] h-[18px] text-[#4E7E36] stroke-[3]" />
              </button>
              <button
                type="button"
                title={
                  activeTab === 'documento'
                    ? 'Voltar para Pesquisar'
                    : activeContextCancelLock?.locked
                      ? activeContextCancelLock.reason
                      : 'Cancelar documento'
                }
                disabled={activeTab !== 'documento' && Boolean(activeContextCancelLock?.locked)}
                onClick={handleRightCloseBtn}
                className={TOOLBAR_BTN_CLS}
              >
                <X className="w-[18px] h-[18px] text-[#991B1B] stroke-[2.7]" />
              </button>
              <button
                type="button"
                title="Recarregar dados"
                onClick={() => void onRefresh().then(() => onNotify('Lista recarregada.'))}
                className={TOOLBAR_BTN_CLS}
              >
                <RotateCcw className="w-[15px] h-[15px] text-[#3F7D20] stroke-[2.4]" />
              </button>
            </div>
          </div>

          {/* Main Tabs Strip */}
          <div className="px-2 pt-1.5 bg-[#DCE8F5] flex items-end gap-0.5 border-b border-[#8FA9C7] shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('pesquisar')}
              className={`px-3 py-1 text-[11px] rounded-t-[2px] border border-b-0 cursor-pointer ${
                activeTab === 'pesquisar'
                  ? 'bg-[#EEF5FC] border-[#8FA9C7] border-t-2 border-t-[#F2B233] font-bold text-[#0F2440] -mb-px pb-[5px] z-10'
                  : 'bg-[#C7DAEE] border-[#9BB6D3] text-[#28425E] hover:bg-[#D8E7F6]'
              }`}
            >
              Pesquisar
            </button>
            <button
              type="button"
              onClick={() => {
                if (detailMinuta) setActiveTab('documento');
                else if (activeContextDoc) void openDocumentoTab(activeContextDoc, 'geral');
                else onNotify('Selecione um documento na grade para abrir.');
              }}
              className={`px-3 py-1 text-[11px] rounded-t-[2px] border border-b-0 cursor-pointer ${
                activeTab === 'documento'
                  ? 'bg-[#EEF5FC] border-[#8FA9C7] border-t-2 border-t-[#F2B233] font-bold text-[#0F2440] -mb-px pb-[5px] z-10'
                  : 'bg-[#C7DAEE] border-[#9BB6D3] text-[#28425E] hover:bg-[#D8E7F6]'
              }`}
            >
              Documento{detailMinuta ? ` (${detailMinuta.numero})` : ''}
            </button>
          </div>

          {/* TAB BODY */}
          {activeTab === 'pesquisar' ? (
            <div className="p-2 bg-[#DCE8F5] space-y-2 flex-1 flex flex-col overflow-hidden text-[11px]">
              {/* Pesquisar Por radio bar */}
              <fieldset className={`${xpGroupBoxCls} py-1`}>
                <legend className={xpLegendCls}>Pesquisar Por</legend>
                <div className="flex flex-wrap items-center gap-x-8 gap-y-1 px-1">
                  {(
                    [
                      { id: 'doc_cliente', label: 'Doc. Cliente' },
                      { id: 'cte', label: 'CT-e' },
                      { id: 'nfs', label: 'NFS/NFS-e' },
                      { id: 'rps', label: 'RPS' },
                    ] as Array<{ id: SearchMode; label: string }>
                  ).map((opt) => (
                    <label key={opt.id} className="inline-flex items-center gap-1.5 text-[#142840] cursor-pointer">
                      <input
                        type="radio"
                        name="pesquisarPor"
                        checked={searchMode === opt.id}
                        onChange={() => setSearchMode(opt.id)}
                        className="accent-[#2B68A6]"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {/* Filters + Right Opções Box */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
                <div className="lg:col-span-7 border border-[#9BB6D3] bg-[#DCE8F5] rounded-[2px]">
                  <button
                    type="button"
                    onClick={() => setFiltersOpen((v) => !v)}
                    className="w-full px-2 py-0.5 flex items-center justify-between text-[11px] font-bold text-[#142840] bg-[#D0E0F1] border-b border-[#9BB6D3] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1">
                      {filtersOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Filtros:
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#1E6BB8] font-normal text-[10px]">
                      {filteredMinutas.length} encontrado(s)
                    </span>
                  </button>

                  {filtersOpen && (
                    <div className="p-1.5 space-y-1">
                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-1 items-end">
                        <div className="sm:col-span-3">
                          <label className={xpLabelCls}>Filial:</label>
                          <div className="flex gap-0.5">
                            <select value={fFilial} onChange={(e) => setFFilial(e.target.value)} className={xpSelectCls}>
                              <option value="">Todas...</option>
                              {filialOpts.map((f) => (
                                <option key={f} value={f}>{f}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => setFFilial('')} className={xpClearBtnCls} title="Limpar filial">×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className={xpLabelCls}>Documento:</label>
                          <input
                            ref={docInputRef}
                            type="text"
                            value={fDocumento}
                            onChange={(e) => setFDocumento(e.target.value)}
                            placeholder="Nº / NF-e"
                            className={xpInputCls}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className={xpLabelCls}>Série:</label>
                          <div className="flex gap-0.5">
                            <select value={fSerie} onChange={(e) => setFSerie(e.target.value)} className={xpSelectCls}>
                              <option value="">Todos...</option>
                              <option value="1">1</option>
                            </select>
                            <button type="button" onClick={() => setFSerie('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-5">
                          <label className={xpLabelCls}>Chave CT-e / NF-e / AWB:</label>
                          <input
                            type="text"
                            value={fChaveCte}
                            onChange={(e) => setFChaveCte(e.target.value)}
                            className={`${xpInputCls} font-mono`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-1 items-end">
                        <div className="sm:col-span-4">
                          <label className={xpLabelCls}>Remetente:</label>
                          <div className="flex gap-0.5">
                            <select value={fRemetente} onChange={(e) => setFRemetente(e.target.value)} className={xpSelectCls}>
                              <option value="">Todos...</option>
                              {remetenteOpts.map((r) => (
                                <option key={r} value={r}>{r}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => setFRemetente('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-4">
                          <label className={xpLabelCls}>Destinatário:</label>
                          <div className="flex gap-0.5">
                            <select value={fDestinatario} onChange={(e) => setFDestinatario(e.target.value)} className={xpSelectCls}>
                              <option value="">Todos...</option>
                              {destinatarioOpts.map((d) => (
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => setFDestinatario('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className={xpLabelCls}>Emissão de:</label>
                          <div className="flex gap-0.5">
                            <input type="date" value={fEmissaoDe} onChange={(e) => setFEmissaoDe(e.target.value)} className={`${xpInputCls} font-mono`} />
                            <button type="button" onClick={() => setFEmissaoDe('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className={xpLabelCls}>até:</label>
                          <div className="flex gap-0.5">
                            <input type="date" value={fEmissaoAte} onChange={(e) => setFEmissaoAte(e.target.value)} className={`${xpInputCls} font-mono`} />
                            <button type="button" onClick={() => setFEmissaoAte('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-1 items-end">
                        <div className="sm:col-span-4">
                          <label className={xpLabelCls}>Tomador Serviço:</label>
                          <div className="flex gap-0.5">
                            <select value={fTomador} onChange={(e) => setFTomador(e.target.value)} className={xpSelectCls}>
                              <option value="">Todos...</option>
                              {Array.from(new Set([...remetenteOpts, ...destinatarioOpts])).sort().map((t) => (
                                <option key={t} value={t}>{t}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => setFTomador('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className={xpLabelCls}>Part. Tomador:</label>
                          <div className="flex gap-0.5">
                            <select value={fPartTomador} onChange={(e) => setFPartTomador(e.target.value)} className={xpSelectCls}>
                              <option value="">Todos...</option>
                              <option value="remetente">CIF</option>
                              <option value="destinatario">FOB</option>
                            </select>
                            <button type="button" onClick={() => setFPartTomador('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className={xpLabelCls}>Digitador:</label>
                          <div className="flex gap-0.5">
                            <select value={fDigitador} onChange={(e) => setFDigitador(e.target.value)} className={xpSelectCls}>
                              <option value="">Todos...</option>
                              {digitadorOpts.map((u) => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => setFDigitador('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className={xpLabelCls}>Entrada de:</label>
                          <div className="flex gap-0.5">
                            <input type="date" value={fEntradaDe} onChange={(e) => setFEntradaDe(e.target.value)} className={`${xpInputCls} font-mono`} />
                            <button type="button" onClick={() => setFEntradaDe('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className={xpLabelCls}>até:</label>
                          <div className="flex gap-0.5">
                            <input type="date" value={fEntradaAte} onChange={(e) => setFEntradaAte(e.target.value)} className={`${xpInputCls} font-mono`} />
                            <button type="button" onClick={() => setFEntradaAte('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-1 items-end">
                        <div className="sm:col-span-4">
                          <label className={xpLabelCls}>Município Origem:</label>
                          <div className="flex gap-0.5">
                            <select value={fOrigem} onChange={(e) => setFOrigem(e.target.value)} className={xpSelectCls}>
                              <option value="">Todos...</option>
                              {origemOpts.map((o) => (
                                <option key={o} value={o}>{o}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => setFOrigem('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-4">
                          <label className={xpLabelCls}>Município Destino:</label>
                          <div className="flex gap-0.5">
                            <select value={fDestino} onChange={(e) => setFDestino(e.target.value)} className={xpSelectCls}>
                              <option value="">Todos...</option>
                              {destinoOpts.map((d) => (
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </select>
                            <button type="button" onClick={() => setFDestino('')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                        <div className="sm:col-span-4">
                          <label className={xpLabelCls}>Status:</label>
                          <div className="flex gap-0.5">
                            <select
                              value={fStatus}
                              onChange={(e) => setFStatus(e.target.value as 'todos' | MinutaStatus)}
                              className={xpSelectCls}
                            >
                              <option value="todos">Todos...</option>
                              <option value="emitida">Pendente / Emitida</option>
                              <option value="em_transito">Em Trânsito</option>
                              <option value="saiu_entrega">Saiu p/ Entrega</option>
                              <option value="entregue">Entregue</option>
                              <option value="ocorrencia">Ocorrência</option>
                              <option value="cancelada">Cancelado</option>
                            </select>
                            <button type="button" onClick={() => setFStatus('todos')} className={xpClearBtnCls}>×</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Opções Panel (compacto) */}
                <fieldset className={`${xpGroupBoxCls} lg:col-span-5 space-y-1 py-1`}>
                  <legend className={xpLegendCls}>Opções</legend>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[#142840] text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 font-semibold">Emissão:</span>
                      <label className="inline-flex items-center gap-0.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={optEmissaoFmt === 'datahora'}
                          onChange={() => setOptEmissaoFmt('datahora')}
                          className="accent-[#2B68A6]"
                        />
                        Data/Hora
                      </label>
                      <label className="inline-flex items-center gap-0.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={optEmissaoFmt === 'data'}
                          onChange={() => setOptEmissaoFmt('data')}
                          className="accent-[#2B68A6]"
                        />
                        Data
                      </label>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 font-semibold">Entrada:</span>
                      <label className="inline-flex items-center gap-0.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={optEntradaFmt === 'datahora'}
                          onChange={() => setOptEntradaFmt('datahora')}
                          className="accent-[#2B68A6]"
                        />
                        Data/Hora
                      </label>
                      <label className="inline-flex items-center gap-0.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={optEntradaFmt === 'data'}
                          onChange={() => setOptEntradaFmt('data')}
                          className="accent-[#2B68A6]"
                        />
                        Data
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className={`${xpLabelCls} shrink-0 mb-0`}>Doc. Cliente:</label>
                    <input
                      type="text"
                      value={optNumDocCliente}
                      onChange={(e) => setOptNumDocCliente(e.target.value)}
                      className={`${xpInputCls} max-w-[160px]`}
                    />
                  </div>

                  <fieldset className="border border-[#A6BED8] rounded-[2px] px-1.5 py-0.5 text-[10px]">
                    <legend className="text-[9px] text-[#1B3A5C] px-1">Filtrar Filial Por:</legend>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[#142840]">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={optFilialEmissao} onChange={(e) => setOptFilialEmissao(e.target.checked)} className="accent-[#2B68A6]" />
                        Emissão
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={optFilialEntrega} onChange={(e) => setOptFilialEntrega(e.target.checked)} className="accent-[#2B68A6]" />
                        Entrega
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={optFilialAtual} onChange={(e) => setOptFilialAtual(e.target.checked)} className="accent-[#2B68A6]" />
                        Atual
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={optFilialNfs} onChange={(e) => setOptFilialNfs(e.target.checked)} className="accent-[#2B68A6]" />
                        NFS
                      </label>
                    </div>
                  </fieldset>

                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    <fieldset className="border border-[#A6BED8] rounded-[2px] px-1.5 py-0.5">
                      <legend className="text-[9px] text-[#1B3A5C] px-1">Digitalização</legend>
                      <div className="flex flex-wrap gap-x-2 text-[#142840]">
                        <label className="inline-flex items-center gap-0.5 cursor-pointer">
                          <input type="radio" checked={optDigitalizacao === 'digitalizados'} onChange={() => setOptDigitalizacao('digitalizados')} className="accent-[#2B68A6]" />
                          Sim
                        </label>
                        <label className="inline-flex items-center gap-0.5 cursor-pointer">
                          <input type="radio" checked={optDigitalizacao === 'sem'} onChange={() => setOptDigitalizacao('sem')} className="accent-[#2B68A6]" />
                          Não
                        </label>
                        <label className="inline-flex items-center gap-0.5 cursor-pointer">
                          <input type="radio" checked={optDigitalizacao === 'todos'} onChange={() => setOptDigitalizacao('todos')} className="accent-[#2B68A6]" />
                          Todos
                        </label>
                      </div>
                    </fieldset>
                    <fieldset className="border border-[#A6BED8] rounded-[2px] px-1.5 py-0.5">
                      <legend className="text-[9px] text-[#1B3A5C] px-1">Regime CT-e</legend>
                      <div className="flex flex-wrap gap-x-2 text-[#142840]">
                        <label className="inline-flex items-center gap-0.5 cursor-pointer">
                          <input type="radio" checked={optRegimeEspecial === 'globalizado'} onChange={() => setOptRegimeEspecial('globalizado')} className="accent-[#2B68A6]" />
                          Glob.
                        </label>
                        <label className="inline-flex items-center gap-0.5 cursor-pointer">
                          <input type="radio" checked={optRegimeEspecial === 'normal'} onChange={() => setOptRegimeEspecial('normal')} className="accent-[#2B68A6]" />
                          Norm.
                        </label>
                        <label className="inline-flex items-center gap-0.5 cursor-pointer">
                          <input type="radio" checked={optRegimeEspecial === 'todos'} onChange={() => setOptRegimeEspecial('todos')} className="accent-[#2B68A6]" />
                          Todos
                        </label>
                      </div>
                    </fieldset>
                  </div>
                </fieldset>
              </div>

              {/* Upper Grid: Documentos disponíveis */}
              <div className="flex flex-col border border-[#8FA9C7] bg-white">
                <div className="px-2 py-0.5 bg-[#D4E3F3] border-b border-[#9BB6D3] text-[11px] font-bold text-[#142840] flex items-center justify-between">
                  <span>▾ Documentos disponíveis:</span>
                  <span className="font-normal text-[10px] text-[#355273]">
                    Duplo clique para abrir o documento
                  </span>
                </div>
                <div className="overflow-auto max-h-[240px] min-h-[160px]">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-gradient-to-b from-[#F2F6FB] to-[#D5E3F2] border-b border-[#9BB6D3] text-[#142840] z-10">
                      <tr>
                        <th className="py-1 px-1.5 w-7 border-r border-[#C4D4E5] text-center">
                          <input
                            type="checkbox"
                            checked={availableRows.length > 0 && availableRows.every((m) => checkedIds.includes(m.id))}
                            onChange={(e) => {
                              if (e.target.checked) setCheckedIds(availableRows.map((m) => m.id));
                              else setCheckedIds([]);
                            }}
                            aria-label="Marcar todos disponíveis"
                          />
                        </th>
                        <th className="py-1 px-1.5 w-11 border-r border-[#C4D4E5] text-center font-semibold">Status</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Remetente</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Destinatário</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Emissão</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Número</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Digitador</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold text-right whitespace-nowrap">Valor Total</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Parentesco</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Agrupador</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Modal</th>
                        <th className="py-1 px-2 font-semibold">NF-e</th>
                      </tr>
                    </thead>
                    <tbody>
                      {availableRows.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-8 text-center text-slate-500">
                            {data.minutas.length === 0
                              ? 'Nenhum documento emitido ainda. Clique em "+" ou use a tela #001.'
                              : 'Nenhum documento disponível com os filtros atuais.'}
                          </td>
                        </tr>
                      ) : (
                        availableRows.map((m) => {
                          const isActive = m.id === activeDocId;
                          const isChecked = checkedIds.includes(m.id);
                          const hasOpenOcc = m.status === 'ocorrencia' || occurrenceMinutaIds.has(m.id);
                          return (
                            <tr
                              key={m.id}
                              onClick={() => setActiveDocId(m.id)}
                              onDoubleClick={() => void openDocumentoTab(m, 'geral')}
                              className={`cursor-pointer border-b border-[#E3ECF5] ${
                                isActive
                                  ? 'bg-[#0A74DA] text-white'
                                  : 'hover:bg-[#EBF4FD] text-[#0F172A]'
                              }`}
                            >
                              <td className="py-0.5 px-1.5 border-r border-[#DCE6F1] text-center" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleChecked(m.id)}
                                  aria-label={`Selecionar ${m.numero}`}
                                />
                              </td>
                              <td className="py-0.5 px-1.5 border-r border-[#DCE6F1]">
                                <div className="flex items-center justify-center">
                                  <DocumentoStatusIcon
                                    status={m.status}
                                    hasOpenOcc={hasOpenOcc}
                                    title={MINUTA_STATUS_META[m.status].label}
                                  />
                                </div>
                              </td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] max-w-[200px] truncate">{m.remetente}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] max-w-[200px] truncate">{m.destinatario}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] font-mono whitespace-nowrap">{formatEmissaoCell(m)}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] font-mono font-semibold whitespace-nowrap">{m.numero}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] max-w-[150px] truncate">{digitadorDisplay}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] font-mono text-right whitespace-nowrap">{moneyFmt(m.valorFrete)}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] whitespace-nowrap">{m.coletaNumero ? 'Coleta' : ''}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] whitespace-nowrap">{m.coletaNumero || ''}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] whitespace-nowrap">{m.modal === 'aereo' ? 'Aéreo' : 'Rodo'}</td>
                              <td className="py-0.5 px-2 font-mono max-w-[130px] truncate">{m.numeroNfe}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {availableRows.length > 0 && (
                      <tfoot className="bg-[#EEF4FA] border-t border-[#9BB6D3] font-semibold text-[#142840]">
                        <tr>
                          <td className="py-0.5 px-1.5 border-r border-[#C4D4E5] text-center font-mono">{availableRows.length}</td>
                          <td colSpan={6} className="py-0.5 px-2 border-r border-[#C4D4E5]" />
                          <td className="py-0.5 px-2 border-r border-[#C4D4E5] text-right font-mono">{moneyFmt(availableTotal)}</td>
                          <td colSpan={4} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* Middle Action Strip (exact match to Image 1) */}
              <div className="px-1.5 py-1 bg-[#CFE0F2] border border-[#9BB6D3] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-0.5">
                  <button type="button" onClick={moveDown} title="Mover para selecionados" className={STRIP_BTN_CLS}>
                    <ArrowDown className="w-4 h-4 text-[#1E56A0] stroke-[2.5]" />
                  </button>
                  <button type="button" onClick={moveUp} title="Remover de selecionados" className={STRIP_BTN_CLS}>
                    <ArrowUp className="w-4 h-4 text-[#475569] stroke-[2.5]" />
                  </button>
                  <button type="button" onClick={moveAllDown} title="Mover todos para selecionados" className={STRIP_BTN_CLS}>
                    <ArrowDownToLine className="w-4 h-4 text-[#1E56A0]" />
                  </button>
                  <button type="button" onClick={moveAllUp} title="Limpar selecionados" className={STRIP_BTN_CLS}>
                    <ArrowUpToLine className="w-4 h-4 text-[#475569]" />
                  </button>

                  <div className="h-4 w-px bg-[#9BB6D3] mx-1" />

                  <button
                    type="button"
                    disabled={!activeContextDoc}
                    title="Abrir documento"
                    onClick={() => activeContextDoc && void openDocumentoTab(activeContextDoc, 'geral')}
                    className={STRIP_BTN_CLS}
                  >
                    <FileText className="w-3.5 h-3.5 text-[#334155]" />
                  </button>
                  <button
                    type="button"
                    disabled={!activeContextDoc}
                    title="Copiar resumo do documento"
                    onClick={() => activeContextDoc && void handleCopyDocSummary(activeContextDoc)}
                    className={STRIP_BTN_CLS}
                  >
                    <Copy className="w-3.5 h-3.5 text-[#334155]" />
                  </button>
                  <button
                    type="button"
                    disabled={!activeContextDoc}
                    title="Observações do documento"
                    onClick={() => activeContextDoc && void openDocumentoTab(activeContextDoc, 'observacoes')}
                    className={STRIP_BTN_CLS}
                  >
                    <StickyNote className="w-3.5 h-3.5 text-[#B45309]" />
                  </button>
                  <button
                    type="button"
                    disabled={!activeContextDoc}
                    title="Visualizar DACTE / CT-e"
                    onClick={() => activeContextDoc && setDacteMinuta(activeContextDoc)}
                    className={STRIP_BTN_CLS}
                  >
                    <Barcode className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  </button>
                  <button
                    type="button"
                    disabled={!canActOnActive}
                    title="Registrar Recebido (POD)"
                    onClick={() => activeContextDoc && setRecebidoDoc(activeContextDoc)}
                    className={STRIP_BTN_CLS}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#2D6A4F]" />
                  </button>
                  <button
                    type="button"
                    title="Controle de Viagens (#129)"
                    onClick={() => onNavigate('129')}
                    className={STRIP_BTN_CLS}
                  >
                    <Truck className="w-3.5 h-3.5 text-[#1E40AF]" />
                  </button>

                  <div className="h-4 w-px bg-[#9BB6D3] mx-1" />

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu((m) => (m === 'plus' ? null : 'plus'))}
                      className="h-[24px] px-1 inline-flex items-center gap-0.5 rounded-[2px] border border-transparent hover:border-[#7F9DB9] hover:bg-white/70 cursor-pointer"
                      title="Ações rápidas"
                    >
                      <Plus className="w-4 h-4 text-[#4E7E36] stroke-[2.8]" />
                      <ChevronDown className="w-2.5 h-2.5 text-[#334155]" />
                    </button>
                    {openMenu === 'plus' && (
                      <div className="absolute left-0 bottom-full mb-0.5 w-48 bg-[#F8FBFF] border border-[#6F95C0] shadow-lg z-50 py-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onNavigate('131');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                        >
                          Criar Viagem (#131)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onNavigate('001');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                        >
                          Emitir Minuta / CT-e (#001)
                        </button>
                        <button
                          type="button"
                          disabled={!activeContextDoc}
                          onClick={() => {
                            setOpenMenu(null);
                            if (activeContextDoc) setOcorrenciaDoc(activeContextDoc);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                        >
                          Registrar Ocorrência
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu((m) => (m === 'outros' ? null : 'outros'))}
                      className="h-[24px] px-2 text-[11px] text-[#142840] hover:bg-white/60 rounded-[2px] border border-transparent hover:border-[#7F9DB9] cursor-pointer"
                    >
                      Outros
                    </button>
                    {openMenu === 'outros' && (
                      <div className="absolute left-0 bottom-full mb-0.5 w-52 bg-[#F8FBFF] border border-[#6F95C0] shadow-lg z-50 py-1 text-[11px]">
                        <button
                          type="button"
                          disabled={selectedRows.length === 0}
                          onClick={() => exportDocsCsv(selectedRows, 'selecionados')}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                        >
                          Exportar Selecionados CSV
                        </button>
                        <button
                          type="button"
                          disabled={!activeContextDoc}
                          onClick={() => {
                            setOpenMenu(null);
                            if (activeContextDoc) setLabelsMinuta(activeContextDoc);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                        >
                          Imprimir Etiquetas
                        </button>
                        <button
                          type="button"
                          disabled={!activeContextDoc}
                          onClick={() => {
                            setOpenMenu(null);
                            if (activeContextDoc) void handleCopyDocSummary(activeContextDoc);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                        >
                          Copiar Resumo
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSegurosOpen(true)}
                    className="h-[24px] px-2 text-[11px] text-[#142840] hover:bg-white/60 rounded-[2px] border border-transparent hover:border-[#7F9DB9] cursor-pointer"
                  >
                    Seguros
                  </button>

                  <button
                    type="button"
                    disabled={!activeContextDoc}
                    title="Imprimir DACTE"
                    onClick={() => activeContextDoc && setDacteMinuta(activeContextDoc)}
                    className={STRIP_BTN_CLS}
                  >
                    <Printer className="w-3.5 h-3.5 text-[#334155]" />
                  </button>
                </div>

                {/* Inline scan inputs: Número & Chave */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <label className="text-[#142840]">Número</label>
                  <input
                    type="text"
                    value={scanNumero}
                    onChange={(e) => setScanNumero(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleScanAdd(scanNumero, false);
                      }
                    }}
                    placeholder="Enter p/ incluir"
                    className={`${xpInputCls} w-28 font-mono`}
                  />
                  <label className="text-[#142840]">Chave</label>
                  <input
                    type="text"
                    value={scanChave}
                    onChange={(e) => setScanChave(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleScanAdd(scanChave, true);
                      }
                    }}
                    placeholder="Chave NF-e / AWB + Enter"
                    className={`${xpInputCls} w-48 font-mono`}
                  />
                </div>
              </div>

              {/* Lower Grid: Documentos selecionados */}
              <div className="flex flex-col border border-[#8FA9C7] bg-white">
                <div className="px-2 py-0.5 bg-[#D4E3F3] border-b border-[#9BB6D3] text-[11px] font-bold text-[#142840] flex items-center justify-between">
                  <span>▾ Documentos selecionados: ({selectedRows.length})</span>
                </div>
                <div className="overflow-auto max-h-[175px] min-h-[110px]">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-gradient-to-b from-[#F2F6FB] to-[#D5E3F2] border-b border-[#9BB6D3] text-[#142840] z-10">
                      <tr>
                        <th className="py-1 px-1.5 w-11 border-r border-[#C4D4E5] text-center font-semibold">Status</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Tipo Documento</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Remetente</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Destinatário</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Digitador</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Emissão</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Número</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold text-center">Série</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold text-right whitespace-nowrap">Peso Consid.</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold text-center">UM</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold text-right whitespace-nowrap">Valor Mercadoria</th>
                        <th className="py-1 px-2 font-semibold text-right whitespace-nowrap">Valor Frete</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedRows.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-6 text-center text-slate-400">
                            Use ▼ ou digite Número/Chave acima para separar documentos neste lote.
                          </td>
                        </tr>
                      ) : (
                        selectedRows.map((m) => {
                          const isActive = m.id === activeSelectedTrayId;
                          return (
                            <tr
                              key={m.id}
                              onClick={() => setActiveSelectedTrayId(m.id)}
                              onDoubleClick={() => void openDocumentoTab(m, 'geral')}
                              className={`cursor-pointer border-b border-[#E3ECF5] ${
                                isActive ? 'bg-[#0A74DA] text-white' : 'hover:bg-[#EBF4FD] text-[#0F172A]'
                              }`}
                            >
                              <td className="py-0.5 px-1.5 border-r border-[#DCE6F1]">
                                <div className="flex items-center justify-center">
                                  <DocumentoStatusIcon
                                    status={m.status}
                                    hasOpenOcc={m.status === 'ocorrencia' || occurrenceMinutaIds.has(m.id)}
                                  />
                                </div>
                              </td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] whitespace-nowrap">
                                {m.modal === 'aereo' ? 'AWB / CT-e' : 'CT-e'}
                              </td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] max-w-[180px] truncate">{m.remetente}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] max-w-[180px] truncate">{m.destinatario}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] max-w-[130px] truncate">{digitadorDisplay}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] font-mono whitespace-nowrap">{formatEmissaoCell(m)}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] font-mono font-semibold whitespace-nowrap">{m.numero}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] font-mono text-center">1</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] font-mono text-right">{m.pesoTaxado.toFixed(2)}</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] text-center">KG</td>
                              <td className="py-0.5 px-2 border-r border-[#DCE6F1] font-mono text-right">{moneyFmt(m.valorNota)}</td>
                              <td className="py-0.5 px-2 font-mono text-right">{moneyFmt(m.valorFrete)}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : detailMinuta ? (
            <div className="flex-1 overflow-auto bg-[#DCE8F5]">
              <DocumentoDetailTab
                minuta={detailMinuta}
                workspace={data.workspace}
                coletas={data.coletas}
                manifestos={data.manifestos}
                ocorrencias={data.ocorrencias}
                eventos={eventos}
                loadingEvents={loadingEvents}
                savingPatch={savingPatch}
                defaultSubTab={docDetailSubTab}
                onRefreshEvents={() => loadEvents(detailMinuta.id)}
                onSavePrazoObs={handleSavePrazoObs}
                onOpenDacte={() => setDacteMinuta(detailMinuta)}
                onOpenLabels={() => setLabelsMinuta(detailMinuta)}
                onOpenRecebido={() => setRecebidoDoc(detailMinuta)}
                onOpenOcorrencia={() => setOcorrenciaDoc(detailMinuta)}
                onResolverOcorrencia={(oc) => {
                  setResolvingOc(oc);
                  setResolucaoDraft('');
                }}
                onCorrigirOcorrencia={(oc) => setEstornoTarget({ oc, mode: 'corrigir' })}
                onEstornarOcorrencia={(oc) => setEstornoTarget({ oc, mode: 'estornar' })}
                onDeleteMinuta={() => void handleDeleteMinuta(detailMinuta)}
                onNotify={onNotify}
                canEditDelivered={canEditDelivered}
              />
            </div>
          ) : (
            <div className="p-8 text-center text-[12px] text-[#355273]">
              Nenhum documento aberto. Volte para a aba <strong>Pesquisar</strong> e dê duplo clique em um documento.
            </div>
          )}
        </>
      )}

      {/* Action Modals */}
      <RecebidoPodModal
        open={Boolean(recebidoDoc)}
        minuta={recebidoDoc}
        busy={busyAction}
        onConfirm={handleConfirmRecebido}
        onClose={() => setRecebidoDoc(null)}
      />
      <CancelarDocModal
        open={Boolean(cancelarDoc)}
        minuta={cancelarDoc}
        busy={busyAction}
        lockReason={
          cancelarDoc ? getMinutaCancelLock(cancelarDoc, data.manifestos).reason || undefined : undefined
        }
        onConfirm={handleConfirmCancelar}
        onClose={() => setCancelarDoc(null)}
      />
      <OcorrenciaDocModal
        open={Boolean(ocorrenciaDoc)}
        minuta={ocorrenciaDoc}
        ocorrencias={data.ocorrencias}
        busy={busyAction}
        canEditDelivered={canEditDelivered}
        onCreateOcorrencia={handleCreateOcorrencia}
        onResolverOcorrencia={(oc) => {
          setResolvingOc(oc);
          setResolucaoDraft('');
        }}
        onCorrigirOcorrencia={(oc) => setEstornoTarget({ oc, mode: 'corrigir' })}
        onEstornarOcorrencia={(oc) => setEstornoTarget({ oc, mode: 'estornar' })}
        onOpenFullScreen={() => {
          setOcorrenciaDoc(null);
          onNavigate('510');
        }}
        onClose={() => setOcorrenciaDoc(null)}
      />
      <EstornoOcorrenciaModal
        open={Boolean(estornoTarget)}
        mode={estornoTarget?.mode ?? 'estornar'}
        ocorrencia={estornoTarget?.oc ?? null}
        minuta={
          estornoTarget
            ? data.minutas.find((m) => m.id === estornoTarget.oc.minutaId) ?? null
            : null
        }
        hasOtherActiveOcorrencias={
          estornoTarget
            ? data.ocorrencias.some(
                (o) =>
                  o.minutaId === estornoTarget.oc.minutaId &&
                  o.id !== estornoTarget.oc.id &&
                  isOcorrenciaAtiva(o.status),
              )
            : false
        }
        busy={busyAction}
        onConfirmEstorno={handleConfirmEstornoOcc}
        onConfirmCorrecao={handleConfirmCorrecaoOcc}
        onClose={() => setEstornoTarget(null)}
      />
      {resolvingOc && (
        <div className="fixed inset-0 z-[140] bg-slate-900/50 flex items-center justify-center p-3">
          <form
            onSubmit={(e) => void handleConfirmResolveOcc(e)}
            className="w-full max-w-md bg-[#DCE8F5] border-2 border-[#4B75A3] shadow-2xl rounded-[3px] overflow-hidden text-[11px]"
          >
            <div className="h-7 px-2.5 bg-gradient-to-b from-[#98C0E6] to-[#6B9CD0] border-b border-[#4B75A3] flex items-center justify-between text-[#0F2440] text-xs font-bold">
              <span>Resolver Ocorrência — {resolvingOc.minutaNumero}</span>
              <button
                type="button"
                onClick={() => setResolvingOc(null)}
                className="w-5 h-4 bg-gradient-to-b from-[#E89186] to-[#C84B3D] text-white rounded-[2px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              <div className="p-2 bg-white border border-[#9BB6D3]">
                <strong>{resolvingOc.codigo}</strong> — {resolvingOc.motivo}
              </div>
              <div>
                <label className={xpLabelCls}>Parecer / Solução aplicada:</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  required
                  value={resolucaoDraft}
                  onChange={(e) => setResolucaoDraft(e.target.value)}
                  placeholder="Descreva a solução aplicada..."
                  className="w-full px-2 py-1 border border-[#7F9DB9] bg-white text-[11px] outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#B0C6DF]">
                <button
                  type="button"
                  onClick={() => setResolvingOc(null)}
                  className="h-[24px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="h-[24px] px-3 border border-[#2D4D1E] bg-gradient-to-b from-[#6FA94D] to-[#427627] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busyAction ? 'Salvando...' : 'Concluir Tratativa'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      <SegurosDocModal
        open={segurosOpen}
        workspace={data.workspace}
        docs={seguradoraDocs}
        onClose={() => setSegurosOpen(false)}
      />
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
