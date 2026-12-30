import React, { useEffect, useMemo, useState } from 'react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  ClipboardCheck,
  Clock,
  DollarSign,
  Eraser,
  FileEdit,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Fuel,
  GitFork,
  Globe,
  Hourglass,
  Layers,
  Lock,
  Minus,
  Package,
  Paperclip,
  Plus,
  Printer,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Tag,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import {
  Coleta,
  Manifesto,
  ManifestoStatus,
  Minuta,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import { resolveFilialFields, useFilial } from '../FilialContext';
import {
  addDaysISO,
  clampNum,
  clampStr,
  DOC_RECEBIMENTO_META,
  exportToCsv,
  findActiveTripForDriver,
  formatBRL,
  formatDateBR,
  formatIsoDateTimeBR,
  formatKg,
  formatTimestampBR,
  generateDocId,
  generateSeqCode,
  getDocRecebimentoStage,
  getManifestoCancelLock,
  getManifestoStartLock,
  getViagemRecebimentoState,
  isOcorrenciaAtiva,
  MANIFESTO_STATUS_META,
  MINUTA_STATUS_META,
  todayISO,
  ViagemDisplayStage,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  bumpWorkspaceCounter,
  createRecord,
  deleteRecord,
  estornarViagem,
  updateRecord,
} from '../../lib/tmsService';
import { ManifestoPrintModal, VolumeLabelsModal } from '../BarcodeLabelsModal';
import { EstornarViagemModal } from '../EstornarViagemModal';
import { TripDocumentsModal } from '../TripDocumentsModal';
import { TripKmConfirmOptions, TripKmModal } from '../TripKmModal';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  ModalShell,
} from '../UiPrimitives';

import {
  NovaViagemClassicForm,
  NovaViagemDraftPayload,
} from '../viagens/NovaViagemClassicForm';
import {
  CampoClienteTab,
  CarregamentoTab,
  ChecklistTab,
  ContratosFreteTab,
  DetalhesTab,
  loadViagemExtras,
  PlanoRiscosTab,
  RecursosTab,
  saveViagemExtras,
  ViagemExtraData,
} from '../viagens/ViagemExtraTabs';

type ViagemTab =
  | 'pesquisar'
  | 'viagem'
  | 'carregamento'
  | 'plano_riscos'
  | 'checklist'
  | 'recursos'
  | 'contratos_frete'
  | 'detalhes'
  | 'auditoria'
  | 'servicos'
  | 'anexos'
  | 'ciot'
  | 'documentos'
  | 'campo_cliente';

type TipoViagemOption = 'Coleta' | 'Entrega' | 'Mista' | 'Transferência' | 'Vazia';
type SmpStatus = 'aprovada' | 'aguardando' | 'pendente' | 'recusada';

const TIPOS_VIAGEM_OPTIONS: TipoViagemOption[] = [
  'Coleta',
  'Entrega',
  'Mista',
  'Transferência',
  'Vazia',
];

const COLETA_STATUS_LABEL: Record<Coleta['status'], { label: string; colorClass: string }> = {
  pendente: { label: 'Pendente', colorClass: 'text-amber-700' },
  agendada: { label: 'Agendada', colorClass: 'text-[#1565C0]' },
  em_rota: { label: 'Em Rota', colorClass: 'text-indigo-700' },
  coletada: { label: 'Coletada', colorClass: 'text-emerald-700' },
  cancelada: { label: 'Cancelada', colorClass: 'text-red-700' },
};

interface ViagemLocalMeta {
  tipoViagem?: TipoViagemOption;
  viagemMista?: string;
  linha?: string;
  placa2?: string;
  placa3?: string;
  placa4?: string;
  redespachador?: string;
  rotasFixas?: string;
  prevSaidaHora?: string;
  prevChegadaHora?: string;
  inicioEfetivo?: string;
  chegadaEfetiva?: string;
  dataFinalizacao?: string;
  distanciaPrevista?: string;
  distanciaCompra?: string;
  distanciaVenda?: string;
  linhaBaseCalculo?: string;
  retornoVazio?: boolean;
  bloqueada?: boolean;
  transbordo?: boolean;
  transbordada?: boolean;
}

function normalizePlaca(placa?: string): string {
  return (placa ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

function deriveTipoViagem(m: Manifesto, linkedColetasCount = 0): TipoViagemOption {
  const docsCount = m.minutaIds.length;
  if (docsCount === 0 && linkedColetasCount === 0) return 'Vazia';
  if (docsCount === 0 && linkedColetasCount > 0) return 'Coleta';
  if (docsCount > 1 || (docsCount >= 1 && linkedColetasCount > 0)) return 'Mista';
  if (
    m.origem &&
    m.destino &&
    m.origem.trim().toLowerCase() !== m.destino.trim().toLowerCase()
  ) {
    return 'Transferência';
  }
  return 'Entrega';
}

function deriveSmpStatus(m: Manifesto): SmpStatus {
  if (m.status === 'cancelado') return 'recusada';
  if (m.ciot && m.ciot.trim().length > 0) return 'aprovada';
  if (m.status === 'em_viagem') return 'aguardando';
  return 'pendente';
}

function renderStageIcon(stage: ViagemDisplayStage) {
  switch (stage) {
    case 'em_elaboracao':
      return <FileEdit className="w-4 h-4 text-amber-600" />;
    case 'em_transito':
      return <Truck className="w-4 h-4 text-[#1565C0]" />;
    case 'aguardando_finalizacao':
      return <ClipboardCheck className="w-4 h-4 text-[#C2410C]" />;
    case 'finalizada':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
    case 'cancelada':
      return <Ban className="w-4 h-4 text-red-600" />;
  }
}

function renderSmpIcon(smp: SmpStatus) {
  switch (smp) {
    case 'aprovada':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
    case 'aguardando':
      return <Clock className="w-4 h-4 text-amber-500" />;
    case 'recusada':
      return <Ban className="w-4 h-4 text-red-600" />;
    default:
      return <span className="text-slate-300 font-mono text-[10px]">—</span>;
  }
}

const CLASSIC_TABS: Array<{ id: ViagemTab; label: string }> = [
  { id: 'pesquisar', label: 'Pesquisar' },
  { id: 'viagem', label: 'Viagem' },
  { id: 'carregamento', label: 'Carregamento' },
  { id: 'plano_riscos', label: 'Plano de Riscos' },
  { id: 'checklist', label: 'Check-list' },
  { id: 'recursos', label: 'Recursos' },
  { id: 'contratos_frete', label: 'Contratos de Frete' },
  { id: 'detalhes', label: 'Detalhes' },
  { id: 'auditoria', label: 'Auditoria' },
  { id: 'servicos', label: 'Serviços' },
  { id: 'anexos', label: 'Anexos' },
  { id: 'ciot', label: 'CIOT Frota Própria' },
  { id: 'documentos', label: 'Documentos Agrupados Carrinho' },
  { id: 'campo_cliente', label: 'Campo Cliente' },
];

export function ControleViagensScreen({
  uid,
  operatorName,
  data,
  onRefresh,
  onNotify,
  onNavigate,
  isFavorite,
  onToggleFavorite,
  canEditDelivered = false,
}: {
  uid: string;
  operatorName: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onNavigate: (code: ScreenCode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  canEditDelivered?: boolean;
}) {
  const { filiais: ctxFiliais, activeFilial } = useFilial();
  const [isCreatingDraft, setIsCreatingDraft] = useState<boolean>(() => {
    try {
      const flag = sessionStorage.getItem('tms_viagens_open_draft');
      if (flag === '1') {
        sessionStorage.removeItem('tms_viagens_open_draft');
        return true;
      }
    } catch {
      // ignore storage error
    }
    return false;
  });
  const [activeTab, setActiveTab] = useState<ViagemTab>(() => {
    try {
      return isCreatingDraft ? 'viagem' : 'pesquisar';
    } catch {
      return 'pesquisar';
    }
  });
  const [selectedId, setSelectedId] = useState<string | null>(data.manifestos[0]?.id ?? null);
  const [detailsOpen, setDetailsOpen] = useState(true);

  // Extras das novas abas (Plano de Riscos, Check-list, Recursos, Contratos, Detalhes, Campo Cliente)
  const [extrasMap, setExtrasMap] = useState<Record<string, ViagemExtraData>>(() => loadViagemExtras(uid));
  const updateExtra = (tripId: string, patch: Partial<ViagemExtraData>, notifyMsg?: string) => {
    setExtrasMap((prev) => {
      const next = { ...prev, [tripId]: { ...(prev[tripId] ?? {}), ...patch } };
      saveViagemExtras(uid, next);
      void saveWorkspaceKv(uid, 'viagem_extras', next, `tms_viagem_extras_${uid}`);
      return next;
    });
    if (notifyMsg) onNotify(notifyMsg);
  };

  // Campos extras do painel clássico de Filtros (imagem 1)
  const [filialAtualFilter, setFilialAtualFilter] = useState('');
  const [pagadorFilter, setPagadorFilter] = useState('');
  const [redespachadorFilter, setRedespachadorFilter] = useState('');
  const [rotaFilter, setRotaFilter] = useState('');
  const [linhaFilter, setLinhaFilter] = useState('');
  const [usuarioFilter, setUsuarioFilter] = useState('');
  const [tipoParticipanteFilter, setTipoParticipanteFilter] = useState('');
  const [participanteFilter, setParticipanteFilter] = useState('');
  const [optBloqueadas, setOptBloqueadas] = useState(false);
  const [optTransbordadas, setOptTransbordadas] = useState(false);
  const [optTransbordo, setOptTransbordo] = useState(false);
  const [optClienteEpp, setOptClienteEpp] = useState(false);
  const [optTipoPeriodo, setOptTipoPeriodo] = useState<'data_hora' | 'apenas_data'>('data_hora');
  const [optFiltrarUsuario, setOptFiltrarUsuario] = useState<'inclusao' | 'alteracao'>('inclusao');

  // Estado do rascunho inline "+ Nova Viagem" (imagem 2)
  const makeInitialDraft = (): NovaViagemDraftPayload => ({
    origem: data.workspace?.city
      ? `${data.workspace.city}${data.workspace.state ? ` - ${data.workspace.state}` : ''}`
      : 'Matriz',
    destino: '',
    previsaoSaida: '',
    previsaoChegada: '',
    veiculoPlaca: '',
    placa2: '',
    placa3: '',
    placa4: '',
    motoristaNome: '',
    redespachador: '',
    tipoViagem: 'Entrega',
    viagemMista: '',
    linha: '',
    rotasFixas: '',
    transbordo: false,
    transbordada: false,
    bloqueada: false,
    preViagem: false,
    retornoVazio: false,
    minutaIds: [],
    ciot: '',
    freteTerceiro: 0,
  });
  const [draft, setDraft] = useState<NovaViagemDraftPayload>(makeInitialDraft);
  const startNewTripDraft = () => {
    setDraft(makeInitialDraft());
    setIsCreatingDraft(true);
    setActiveTab('viagem');
  };
  const cancelNewTripDraft = () => {
    setIsCreatingDraft(false);
    setActiveTab('pesquisar');
  };

  // Filtros (alinhados com a imagem de Controle de Viagens)
  const [ano, setAno] = useState(String(new Date().getFullYear()));
  const [numero, setNumero] = useState('');
  const [tipoDocto, setTipoDocto] = useState<'CT' | 'MDF-e' | 'NF-e' | 'CIOT'>('CT');
  const [nrDocumento, setNrDocumento] = useState('');
  const [periodoDe, setPeriodoDe] = useState(`${todayISO()}T00:00`);
  const [periodoAte, setPeriodoAte] = useState(`${todayISO()}T23:59`);
  const [filialOrigem, setFilialOrigem] = useState('');
  const [filialDestino, setFilialDestino] = useState('');
  const [municipioOrigem, setMunicipioOrigem] = useState('');
  const [municipioDestino, setMunicipioDestino] = useState('');
  const [motoristaFilter, setMotoristaFilter] = useState('');
  const [veiculoFilter, setVeiculoFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ativas' | 'todas' | ManifestoStatus>('ativas');
  const [smpFilter, setSmpFilter] = useState<'todas' | SmpStatus>('todas');
  const [tiposViagemSelected, setTiposViagemSelected] = useState<TipoViagemOption[]>([]);
  const [tipoPopupOpen, setTipoPopupOpen] = useState(false);
  const [tipoDraftSelected, setTipoDraftSelected] = useState<TipoViagemOption[]>([]);
  const [tipoLeftActive, setTipoLeftActive] = useState<TipoViagemOption[]>([]);
  const [tipoRightActive, setTipoRightActive] = useState<TipoViagemOption[]>([]);
  const [docSearchQuery, setDocSearchQuery] = useState('');

  // Metadados complementares da viagem persistidos localmente por workspace
  const metaStorageKey = `tms_viagem_meta_${uid}`;
  const [viagemMetaMap, setViagemMetaMap] = useState<Record<string, ViagemLocalMeta>>(() => {
    try {
      const raw = window.localStorage.getItem(`tms_viagem_meta_${uid}`);
      return raw ? (JSON.parse(raw) as Record<string, ViagemLocalMeta>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    let active = true;
    void loadWorkspaceKv<Record<string, ViagemLocalMeta>>(
      uid,
      'viagem_meta',
      {},
      metaStorageKey,
    ).then((cloud) => {
      if (active && cloud && typeof cloud === 'object') setViagemMetaMap(cloud);
    });
    void loadWorkspaceKv<Record<string, ViagemExtraData>>(
      uid,
      'viagem_extras',
      {},
      `tms_viagem_extras_${uid}`,
    ).then((cloud) => {
      if (active && cloud && typeof cloud === 'object') setExtrasMap(cloud);
    });
    return () => {
      active = false;
    };
  }, [uid, metaStorageKey]);

  const updateViagemMeta = (id: string, patch: Partial<ViagemLocalMeta>) => {
    setViagemMetaMap((prev) => {
      const next = { ...prev, [id]: { ...(prev[id] ?? {}), ...patch } };
      void saveWorkspaceKv(uid, 'viagem_meta', next, metaStorageKey);
      return next;
    });
  };

  // Opções (painel direito)
  const [optSomentePreViagem, setOptSomentePreViagem] = useState(false);
  const [optComCiot, setOptComCiot] = useState(false);
  const [optComTerceiro, setOptComTerceiro] = useState(false);
  const [optFiltrarPeriodo, setOptFiltrarPeriodo] = useState<
    | 'prev_fim'
    | 'prev_chegada_parada'
    | 'prev_partida'
    | 'fim_efetivo'
    | 'inclusao'
    | 'inicio_efetivo'
    | 'ultima_partida'
    | 'todos'
  >('prev_partida');
  const [optMotoristaStatus, setOptMotoristaStatus] = useState<
    'todos' | 'liberado' | 'bloqueado' | 'risco_nao_apurado'
  >('todos');

  // Modais
  const [printManifesto, setPrintManifesto] = useState<Manifesto | null>(null);
  const [docsModalId, setDocsModalId] = useState<string | null>(null);
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);
  const docsModalManifesto = docsModalId
    ? data.manifestos.find((m) => m.id === docsModalId) ?? null
    : null;
  const [kmModal, setKmModal] = useState<{
    manifesto: Manifesto;
    mode: 'iniciar' | 'finalizar';
  } | null>(null);
  const [estornoTripTarget, setEstornoTripTarget] = useState<Manifesto | null>(null);
  const [cancelViagemTarget, setCancelViagemTarget] = useState<Manifesto | null>(null);
  const [busy, setBusy] = useState(false);

  const shortOperator = operatorName ? operatorName.toLowerCase().replace(/\s+/g, '.') : 'operador';

  // Opções únicas para selects
  const origensUnicas = useMemo(
    () => Array.from(new Set(data.manifestos.map((m) => m.origem).filter(Boolean))).sort(),
    [data.manifestos],
  );
  const destinosUnicos = useMemo(
    () => Array.from(new Set(data.manifestos.map((m) => m.destino).filter(Boolean))).sort(),
    [data.manifestos],
  );
  const filiaisUnicas = useMemo(
    () => Array.from(new Set([...origensUnicas, ...destinosUnicos])).sort(),
    [origensUnicas, destinosUnicos],
  );
  const rotasUnicas = useMemo(
    () =>
      Array.from(
        new Set([
          ...data.manifestos.map((m) => `${m.origem} → ${m.destino}`),
          ...Object.values(viagemMetaMap).map((v) => v.rotasFixas || '').filter(Boolean),
        ]),
      ).sort(),
    [data.manifestos, viagemMetaMap],
  );
  const linhasUnicas = useMemo(
    () =>
      Array.from(
        new Set(Object.values(viagemMetaMap).map((v) => v.linha || '').filter(Boolean)),
      ).sort(),
    [viagemMetaMap],
  );
  const redespachadoresUnicos = useMemo(
    () =>
      Array.from(
        new Set(Object.values(viagemMetaMap).map((v) => v.redespachador || '').filter(Boolean)),
      ).sort(),
    [viagemMetaMap],
  );
  const pagadoresUnicos = useMemo(
    () =>
      Array.from(
        new Set([
          ...data.clients.map((c) => c.razaoSocial).filter(Boolean),
          ...data.minutas.map((d) => d.remetente).filter(Boolean),
        ]),
      ).sort(),
    [data.clients, data.minutas],
  );
  const participantesUnicos = useMemo(
    () =>
      Array.from(
        new Set([
          ...data.clients.map((c) => c.razaoSocial).filter(Boolean),
          ...data.minutas.flatMap((d) => [d.remetente, d.destinatario]).filter(Boolean),
        ]),
      ).sort(),
    [data.clients, data.minutas],
  );
  const usuariosUnicos = useMemo(
    () =>
      Array.from(
        new Set([operatorName, ...data.crmUsuarios.map((u) => u.nome)].filter(Boolean)),
      ).sort(),
    [operatorName, data.crmUsuarios],
  );

  const getVehicleByPlaca = useMemo(() => {
    const map = new Map<string, TmsDataState['vehicles'][number]>();
    for (const v of data.vehicles) {
      map.set(normalizePlaca(v.placa), v);
    }
    return (placa?: string) => map.get(normalizePlaca(placa)) ?? null;
  }, [data.vehicles]);

  const getLinkedColetas = useMemo(() => {
    return (m: Manifesto): Coleta[] => {
      const idSet = new Set(m.minutaIds);
      const coletaIdsFromMinutas = new Set(
        data.minutas
          .filter((min) => idSet.has(min.id) && min.coletaId)
          .map((min) => min.coletaId as string),
      );
      const normPlaca = normalizePlaca(m.veiculoPlaca);
      const tripDate = (m.dataSaida || '').slice(0, 10);
      const isTripActive = m.status === 'aberto' || m.status === 'em_viagem';

      return data.coletas.filter((c) => {
        if (c.status === 'cancelada') return false;
        const coletaDate = (c.dataColeta || '').slice(0, 10);
        const sameDay = !tripDate || !coletaDate || coletaDate === tripDate;

        // Vínculo explícito via minuta da própria viagem: ignora apenas se já coletada em outro dia em viagem ativa
        if (coletaIdsFromMinutas.has(c.id)) {
          if (isTripActive && c.status === 'coletada' && !sameDay) return false;
          return true;
        }

        // Vínculo automático por placa: mostra apenas coletas pendentes/em rota do mesmo dia da viagem
        if (Boolean(normPlaca) && normalizePlaca(c.veiculoPlaca) === normPlaca) {
          if (c.status === 'coletada') return false;
          if (!sameDay) return false;
          return true;
        }

        return false;
      });
    };
  }, [data.coletas, data.minutas]);

  const getTipoViagem = useMemo(() => {
    return (m: Manifesto): TipoViagemOption => {
      const override = viagemMetaMap[m.id]?.tipoViagem;
      if (override && TIPOS_VIAGEM_OPTIONS.includes(override)) return override;
      return deriveTipoViagem(m, getLinkedColetas(m).length);
    };
  }, [viagemMetaMap, getLinkedColetas]);

  const openTipoPopup = () => {
    if (tipoPopupOpen) {
      setTipoPopupOpen(false);
      return;
    }
    setTipoDraftSelected([...tiposViagemSelected]);
    setTipoLeftActive([]);
    setTipoRightActive([]);
    setTipoPopupOpen(true);
  };

  const tipoAvailableOptions = TIPOS_VIAGEM_OPTIONS.filter(
    (opt) => !tipoDraftSelected.includes(opt),
  );

  const toggleLeftActive = (opt: TipoViagemOption, multi: boolean) => {
    setTipoLeftActive((prev) =>
      multi ? (prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]) : [opt],
    );
  };

  const toggleRightActive = (opt: TipoViagemOption, multi: boolean) => {
    setTipoRightActive((prev) =>
      multi ? (prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]) : [opt],
    );
  };

  const moveTiposRight = () => {
    const toMove = tipoLeftActive.length > 0 ? tipoLeftActive : tipoAvailableOptions.slice(0, 1);
    if (toMove.length === 0) return;
    setTipoDraftSelected((prev) => Array.from(new Set([...prev, ...toMove])));
    setTipoLeftActive([]);
  };

  const moveTiposLeft = () => {
    const toRemove = tipoRightActive.length > 0 ? tipoRightActive : tipoDraftSelected.slice(-1);
    if (toRemove.length === 0) return;
    const remSet = new Set(toRemove);
    setTipoDraftSelected((prev) => prev.filter((x) => !remSet.has(x)));
    setTipoRightActive([]);
  };

  const moveAllTiposRight = () => {
    setTipoDraftSelected([...TIPOS_VIAGEM_OPTIONS]);
    setTipoLeftActive([]);
  };

  const moveAllTiposLeft = () => {
    setTipoDraftSelected([]);
    setTipoRightActive([]);
  };

  const confirmTiposPopup = () => {
    setTiposViagemSelected([...tipoDraftSelected]);
    setTipoPopupOpen(false);
  };

  // Filtragem principal
  const filteredViagens = useMemo(() => {
    const numQ = numero.trim().toLowerCase();
    const docQ = nrDocumento.trim().toLowerCase();
    const munOriQ = municipioOrigem.trim().toLowerCase();
    const munDesQ = municipioDestino.trim().toLowerCase();
    const pagQ = pagadorFilter.trim().toLowerCase();
    const partQ = participanteFilter.trim().toLowerCase();

    return data.manifestos.filter((m) => {
      const meta = viagemMetaMap[m.id] ?? {};

      // Status principal — por padrão "ativas" mostra montadas ('aberto') e em trânsito ('em_viagem')
      if (statusFilter === 'ativas' && m.status !== 'aberto' && m.status !== 'em_viagem') {
        return false;
      }
      if (
        statusFilter !== 'ativas' &&
        statusFilter !== 'todas' &&
        m.status !== statusFilter
      ) {
        return false;
      }

      if (optSomentePreViagem && m.status !== 'aberto') return false;
      if (optBloqueadas && !meta.bloqueada) return false;
      if (optTransbordadas && !meta.transbordada) return false;
      if (optTransbordo && !meta.transbordo) return false;
      if (optComCiot && !(m.ciot && m.ciot.trim())) return false;
      if (optComTerceiro && !(m.freteTerceiro && m.freteTerceiro > 0)) return false;

      if (ano.trim() && m.dataSaida && !m.dataSaida.startsWith(ano.trim())) return false;
      if (numQ && !m.numero.toLowerCase().includes(numQ)) return false;
      if (filialOrigem && m.origem !== filialOrigem) return false;
      if (filialDestino && m.destino !== filialDestino) return false;
      if (filialAtualFilter && m.origem !== filialAtualFilter && m.destino !== filialAtualFilter) {
        return false;
      }
      if (munOriQ && !m.origem.toLowerCase().includes(munOriQ)) return false;
      if (munDesQ && !m.destino.toLowerCase().includes(munDesQ)) return false;
      if (motoristaFilter && m.motoristaNome !== motoristaFilter) return false;
      if (veiculoFilter && m.veiculoPlaca !== veiculoFilter) return false;
      if (redespachadorFilter && (meta.redespachador ?? '') !== redespachadorFilter) return false;
      if (linhaFilter && (meta.linha ?? '') !== linhaFilter) return false;
      if (
        rotaFilter &&
        `${m.origem} → ${m.destino}` !== rotaFilter &&
        (meta.rotasFixas ?? '') !== rotaFilter
      ) {
        return false;
      }
      if (usuarioFilter && optFiltrarUsuario === 'inclusao') {
        const matchUser = (m.motoristaNome || '').toLowerCase().includes(usuarioFilter.toLowerCase()) ||
          operatorName.toLowerCase() === usuarioFilter.toLowerCase();
        if (!matchUser) return false;
      }

      const tv = getTipoViagem(m);
      if (tiposViagemSelected.length > 0 && !tiposViagemSelected.includes(tv)) return false;

      const smp = deriveSmpStatus(m);
      if (smpFilter !== 'todas' && smp !== smpFilter) return false;

      if (optMotoristaStatus !== 'todos') {
        const drv = data.drivers.find((d) => d.nome === m.motoristaNome);
        if (optMotoristaStatus === 'liberado' && drv && drv.status === 'inativo') return false;
        if (optMotoristaStatus === 'bloqueado' && (!drv || drv.status !== 'inativo')) return false;
        if (optMotoristaStatus === 'risco_nao_apurado' && smp === 'aprovada') return false;
      }

      if (optFiltrarPeriodo !== 'todos' && (periodoDe || periodoAte)) {
        const createdIso = m.createdAt?.toDate
          ? m.createdAt.toDate().toISOString().slice(0, 10)
          : '';
        let dateStr = (m.dataSaida || createdIso).slice(0, 10);
        if (optFiltrarPeriodo === 'inclusao') {
          dateStr = (createdIso || m.dataSaida || '').slice(0, 10);
        } else if (optFiltrarPeriodo === 'fim_efetivo') {
          dateStr = (meta.dataFinalizacao || meta.chegadaEfetiva || m.dataSaida || createdIso).slice(0, 10);
        } else if (optFiltrarPeriodo === 'inicio_efetivo') {
          dateStr = (meta.inicioEfetivo || m.dataSaida || createdIso).slice(0, 10);
        }
        if (periodoDe && (!dateStr || dateStr < periodoDe.slice(0, 10))) return false;
        if (periodoAte && (!dateStr || dateStr > periodoAte.slice(0, 10))) return false;
      }

      if (pagQ || partQ || optClienteEpp || docQ) {
        const docs = data.minutas.filter((min) => m.minutaIds.includes(min.id));
        if (pagQ) {
          const hitPag = docs.some(
            (min) =>
              min.remetente.toLowerCase().includes(pagQ) ||
              min.destinatario.toLowerCase().includes(pagQ),
          );
          if (!hitPag) return false;
        }
        if (partQ) {
          const hitPart = docs.some((min) => {
            if (tipoParticipanteFilter === 'remetente') {
              return min.remetente.toLowerCase().includes(partQ);
            }
            if (tipoParticipanteFilter === 'destinatario') {
              return min.destinatario.toLowerCase().includes(partQ);
            }
            return (
              min.remetente.toLowerCase().includes(partQ) ||
              min.destinatario.toLowerCase().includes(partQ)
            );
          });
          if (!hitPart) return false;
        }
        if (optClienteEpp && docs.length === 0) return false;
        if (docQ) {
          if (tipoDocto === 'MDF-e' && !m.numero.toLowerCase().includes(docQ)) return false;
          if (tipoDocto === 'CIOT' && !(m.ciot ?? '').toLowerCase().includes(docQ)) return false;
          if (tipoDocto === 'CT' || tipoDocto === 'NF-e') {
            const hit = docs.some(
              (min) =>
                min.numero.toLowerCase().includes(docQ) ||
                (min.numeroNfe ?? '').toLowerCase().includes(docQ),
            );
            if (!hit) return false;
          }
        }
      }

      return true;
    });
  }, [
    data.manifestos,
    data.drivers,
    data.minutas,
    viagemMetaMap,
    operatorName,
    ano,
    numero,
    tipoDocto,
    nrDocumento,
    periodoDe,
    periodoAte,
    filialOrigem,
    filialDestino,
    filialAtualFilter,
    municipioOrigem,
    municipioDestino,
    pagadorFilter,
    redespachadorFilter,
    rotaFilter,
    linhaFilter,
    usuarioFilter,
    tipoParticipanteFilter,
    participanteFilter,
    motoristaFilter,
    veiculoFilter,
    statusFilter,
    smpFilter,
    tiposViagemSelected,
    getTipoViagem,
    optSomentePreViagem,
    optBloqueadas,
    optTransbordadas,
    optTransbordo,
    optClienteEpp,
    optComCiot,
    optComTerceiro,
    optFiltrarPeriodo,
    optFiltrarUsuario,
    optMotoristaStatus,
  ]);

  const selectedViagem =
    filteredViagens.find((m) => m.id === selectedId) ??
    data.manifestos.find((m) => m.id === selectedId) ??
    filteredViagens[0] ??
    null;

  const selectedStartLock = selectedViagem
    ? getManifestoStartLock(selectedViagem, data.minutas)
    : null;

  const selectedCancelLock = selectedViagem
    ? getManifestoCancelLock(selectedViagem, data.minutas, data.ocorrencias)
    : null;

  const selectedDocs = useMemo(
    () =>
      selectedViagem
        ? data.minutas.filter((min) => selectedViagem.minutaIds.includes(min.id))
        : [],
    [selectedViagem, data.minutas],
  );

  const selectedColetas = useMemo(
    () => (selectedViagem ? getLinkedColetas(selectedViagem) : []),
    [selectedViagem, getLinkedColetas],
  );

  const selectedVehicle = useMemo(
    () => (selectedViagem ? getVehicleByPlaca(selectedViagem.veiculoPlaca) : null),
    [selectedViagem, getVehicleByPlaca],
  );

  const selectedCarregamentoRows = useMemo(() => {
    type CarregamentoRow = {
      key: string;
      kind: 'minuta' | 'coleta';
      nrDocumento: string;
      statusIcon: 'ok' | 'transit' | 'warn' | 'cancel' | 'pending';
      dataDoc: string;
      notas: string;
      previsaoEntrega: string;
      statusLabel: string;
      statusColor: string;
      tipoDocumento: string;
      destino: string;
      remetente: string;
      origem: string;
      endereco: string;
      destinatario: string;
      volumes: number;
      pesoKg: number;
      pesoCubado: number;
      valorMercadoria: number;
      valorFrete: number;
      qtdNfs: number;
      active: boolean;
      minuta?: Minuta;
      coleta?: Coleta;
      ocorrenciaTexto?: string;
    };

    const rows: CarregamentoRow[] = [];

    const selectedReceb = selectedViagem
      ? getViagemRecebimentoState(selectedViagem, data.conferenciasVolumes)
      : null;

    for (const min of selectedDocs) {
      const occ = data.ocorrencias.find((o) => o.minutaId === min.id && isOcorrenciaAtiva(o.status))
        ?? data.ocorrencias.find((o) => o.minutaId === min.id);
      const hasOpenOcc = Boolean(occ && isOcorrenciaAtiva(occ.status));
      const isPendingOcc = min.status !== 'entregue' && min.status !== 'cancelada' && (min.status === 'ocorrencia' || hasOpenOcc);
      const recStage =
        selectedViagem && selectedReceb
          ? getDocRecebimentoStage(min, selectedViagem, selectedReceb)
          : null;
      const recMeta = recStage ? DOC_RECEBIMENTO_META[recStage] : null;
      const statusIcon: CarregamentoRow['statusIcon'] =
        min.status === 'entregue' || recStage === 'recebido'
          ? 'ok'
          : min.status === 'cancelada'
            ? 'cancel'
            : isPendingOcc || recStage === 'em_recebimento'
              ? 'warn'
              : min.status === 'em_transito' || min.status === 'saiu_entrega' || recStage === 'aguardando_recebimento'
                ? 'transit'
                : 'pending';
      const nfText = min.numeroNfe || min.awb || '—';
      const nfCount = min.numeroNfe
        ? min.numeroNfe.split(/[,;/\s]+/).filter(Boolean).length
        : min.awb
          ? 1
          : 0;
      rows.push({
        key: `min-${min.id}`,
        kind: 'minuta',
        nrDocumento: min.numero,
        statusIcon,
        dataDoc: formatTimestampBR(min.createdAt) || formatDateBR(min.previsaoEntrega),
        notas: nfText,
        previsaoEntrega: formatDateBR(min.previsaoEntrega),
        statusLabel: isPendingOcc
          ? 'Pendente (Ocorrência)'
          : recMeta
            ? recMeta.label
            : MINUTA_STATUS_META[min.status].label,
        statusColor: isPendingOcc
          ? 'text-amber-800'
          : recMeta
            ? recMeta.colorClass
            : MINUTA_STATUS_META[min.status].colorClass,
        tipoDocumento: min.modal === 'aereo' ? 'CT-e Aéreo' : 'CT-e',
        destino: min.destino || '—',
        remetente: min.remetente || '—',
        origem: min.origem || '—',
        endereco: min.destinatarioEndereco || min.remetenteEndereco || '—',
        destinatario: min.destinatario || '—',
        volumes: min.volumes || 0,
        pesoKg: min.pesoKg || 0,
        pesoCubado: min.pesoTaxado || (min.cubagemM3 ? min.cubagemM3 * 300 : 0),
        valorMercadoria: min.valorNota || 0,
        valorFrete: min.valorFrete || 0,
        qtdNfs: nfCount,
        active: min.status !== 'cancelada',
        minuta: min,
        ocorrenciaTexto: occ ? `${hasOpenOcc ? 'Pendente · ' : ''}Ocor. ${occ.codigo}: ${occ.motivo}` : undefined,
      });
    }

    for (const c of selectedColetas) {
      const stMeta = COLETA_STATUS_LABEL[c.status];
      const statusIcon: CarregamentoRow['statusIcon'] =
        c.status === 'coletada'
          ? 'ok'
          : c.status === 'cancelada'
            ? 'cancel'
            : c.status === 'em_rota'
              ? 'transit'
              : c.status === 'pendente'
                ? 'warn'
                : 'pending';
      rows.push({
        key: `col-${c.id}`,
        kind: 'coleta',
        nrDocumento: c.numero,
        statusIcon,
        dataDoc: formatDateBR(c.dataColeta),
        notas: c.chaveNfe || c.pedidoRef || '—',
        previsaoEntrega: formatDateBR(c.previsaoEntrega || c.dataColeta),
        statusLabel: stMeta.label,
        statusColor: stMeta.colorClass,
        tipoDocumento: 'Coleta',
        destino: c.destino || c.cidadeUf || '—',
        remetente: c.solicitante || '—',
        origem: c.cidadeUf || '—',
        endereco: c.endereco || '—',
        destinatario: c.destinatario || '—',
        volumes: c.volumes || 0,
        pesoKg: c.pesoKg || 0,
        pesoCubado: c.cubagemM3 ? c.cubagemM3 * 300 : 0,
        valorMercadoria: 0,
        valorFrete: c.valorFrete || 0,
        qtdNfs: c.chaveNfe ? 1 : 0,
        active: c.status !== 'cancelada',
        coleta: c,
      });
    }

    const q = docSearchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.nrDocumento.toLowerCase().includes(q) ||
        r.notas.toLowerCase().includes(q) ||
        r.remetente.toLowerCase().includes(q) ||
        r.destinatario.toLowerCase().includes(q) ||
        r.tipoDocumento.toLowerCase().includes(q) ||
        r.destino.toLowerCase().includes(q),
    );
  }, [selectedDocs, selectedColetas, selectedViagem, data.ocorrencias, data.conferenciasVolumes, docSearchQuery]);

  const carregamentoTotals = useMemo(() => {
    const ativos = selectedCarregamentoRows.filter((r) => r.active);
    return {
      docsAtivos: ativos.length,
      docsTotal: selectedCarregamentoRows.length,
      qtdNfs: ativos.reduce((s, r) => s + r.qtdNfs, 0),
      volumes: ativos.reduce((s, r) => s + r.volumes, 0),
      peso: ativos.reduce((s, r) => s + r.pesoKg, 0),
      pesoCubado: ativos.reduce((s, r) => s + r.pesoCubado, 0),
      valorMercadorias: ativos.reduce((s, r) => s + r.valorMercadoria, 0),
      totalFrete: ativos.reduce((s, r) => s + r.valorFrete, 0),
    };
  }, [selectedCarregamentoRows]);

  const selectedServices = useMemo(() => {
    if (!selectedViagem) return [];
    const placa = selectedViagem.veiculoPlaca;
    const abas = data.abastecimentos
      .filter((a) => a.veiculoPlaca === placa)
      .map((a) => ({
        id: a.id,
        data: a.data,
        tipo: 'Abastecimento',
        detalhe: `${a.combustivel} · ${a.litros.toFixed(1)} L · ${a.posto || 'Posto'}`,
        valor: a.valorTotal,
      }));
    const mans = data.manutencoes
      .filter((m) => m.veiculoPlaca === placa)
      .map((m) => ({
        id: m.id,
        data: m.data,
        tipo: m.tipo,
        detalhe: `${m.descricao}${m.fornecedor ? ` · ${m.fornecedor}` : ''}`,
        valor: m.valorTotal,
      }));
    return [...abas, ...mans].sort((a, b) => b.data.localeCompare(a.data));
  }, [selectedViagem, data.abastecimentos, data.manutencoes]);

  const clearFilters = () => {
    setAno(String(new Date().getFullYear()));
    setNumero('');
    setNrDocumento('');
    setPeriodoDe(`${todayISO()}T00:00`);
    setPeriodoAte(`${todayISO()}T23:59`);
    setFilialOrigem('');
    setFilialDestino('');
    setFilialAtualFilter('');
    setMunicipioOrigem('');
    setMunicipioDestino('');
    setPagadorFilter('');
    setRedespachadorFilter('');
    setRotaFilter('');
    setLinhaFilter('');
    setUsuarioFilter('');
    setTipoParticipanteFilter('');
    setParticipanteFilter('');
    setMotoristaFilter('');
    setVeiculoFilter('');
    setStatusFilter('ativas');
    setSmpFilter('todas');
    setTiposViagemSelected([]);
    setTipoDraftSelected([]);
    setTipoPopupOpen(false);
    setOptSomentePreViagem(false);
    setOptBloqueadas(false);
    setOptTransbordadas(false);
    setOptTransbordo(false);
    setOptClienteEpp(false);
    setOptComCiot(false);
    setOptComTerceiro(false);
    setOptTipoPeriodo('data_hora');
    setOptFiltrarPeriodo('prev_partida');
    setOptFiltrarUsuario('inclusao');
    setOptMotoristaStatus('todos');
  };

  const computeTripFinancials = (m: Manifesto) => {
    const idSet = new Set(m.minutaIds ?? []);
    const docs = data.minutas.filter((d) => idSet.has(d.id) && d.status !== 'cancelada');
    const receitaFrete = docs.reduce((s, d) => s + (d.valorFrete || 0), 0);
    const placaNorm = normalizePlaca(m.veiculoPlaca);
    const matchingAbast = data.abastecimentos.filter((a) => {
      if (normalizePlaca(a.veiculoPlaca) !== placaNorm) return false;
      if (m.dataSaida && a.data && a.data < m.dataSaida) return false;
      return true;
    });
    const combustivelPlaca = matchingAbast.reduce((s, a) => s + (a.valorTotal || 0), 0);
    const postedEntries = data.financeiro.filter(
      (f) => f.kind === 'pagar' && f.referencia === m.numero,
    );
    const freteTerceiroLancado = postedEntries
      .filter((f) => f.categoria === 'Frete Terceiro')
      .reduce((s, f) => s + (f.valor || 0), 0);
    const pedagioLancado = postedEntries
      .filter((f) => f.categoria === 'Pedágio / Adiantamento')
      .reduce((s, f) => s + (f.valor || 0), 0);
    return {
      receitaFrete: Number(receitaFrete.toFixed(2)),
      freteTerceiroInicial: Number((m.freteTerceiro || 0).toFixed(2)),
      combustivelPlaca: Number(combustivelPlaca.toFixed(2)),
      abastecimentosCount: matchingAbast.length,
      alreadyPosted: postedEntries.length > 0,
      freteTerceiroLancado,
      pedagioLancado,
      postedCount: postedEntries.length,
    };
  };

  const handlePostTripFinanceiro = async (params: {
    manifesto: Manifesto;
    freteTerceiro: number;
    pedagioAdiantamento: number;
    obs?: string;
  }) => {
    const { manifesto: m, freteTerceiro, pedagioAdiantamento, obs } = params;
    const fin = computeTripFinancials(m);
    if (fin.alreadyPosted) return 0;
    let count = 0;
    const extraObs = obs ? ` · ${obs}` : '';
    const finFilial = resolveFilialFields(activeFilial, ctxFiliais, m.filialNome);
    if (freteTerceiro > 0) {
      await createRecord('financeiro', generateDocId('FIN'), uid, {
        numero: generateSeqCode('FRT'),
        kind: 'pagar',
        categoria: 'Frete Terceiro',
        parceiro: clampStr(m.motoristaNome || `Placa ${m.veiculoPlaca}`, 140),
        descricao: clampStr(
          `Acerto viagem ${m.numero} (${m.origem} → ${m.destino})${extraObs}`,
          240,
        ),
        referencia: clampStr(m.numero, 40),
        vencimento: addDaysISO(7),
        valor: clampNum(freteTerceiro, 100000000),
        status: 'aberto',
        filialId: m.filialId || finFilial.filialId,
        filialNome: m.filialNome || finFilial.filialNome,
      });
      count += 1;
    }
    if (pedagioAdiantamento > 0) {
      await createRecord('financeiro', generateDocId('FIN'), uid, {
        numero: generateSeqCode('PED'),
        kind: 'pagar',
        categoria: 'Pedágio / Adiantamento',
        parceiro: clampStr(m.motoristaNome || `Placa ${m.veiculoPlaca}`, 140),
        descricao: clampStr(
          `Pedágio / Adiantamento viagem ${m.numero} (${m.veiculoPlaca})${extraObs}`,
          240,
        ),
        referencia: clampStr(m.numero, 40),
        vencimento: addDaysISO(7),
        valor: clampNum(pedagioAdiantamento, 100000000),
        status: 'aberto',
        filialId: m.filialId || finFilial.filialId,
        filialNome: m.filialNome || finFilial.filialNome,
      });
      count += 1;
    }
    return count;
  };

  const handleConfirmKm = async (km: number, options?: TripKmConfirmOptions) => {
    if (!kmModal) return;
    const { manifesto: m, mode } = kmModal;
    if (mode === 'iniciar') {
      const lock = getManifestoStartLock(m, data.minutas);
      if (lock.locked) {
        onNotify(lock.reason, 'error');
        setKmModal(null);
        return;
      }
      const conflict = findActiveTripForDriver(data.manifestos, m.motoristaNome, m.id);
      if (conflict) {
        onNotify(
          `O motorista ${m.motoristaNome} já possui a viagem ${conflict.numero} (${conflict.veiculoPlaca}) em trânsito. Finalize-a antes de iniciar outra viagem.`,
          'error',
        );
        setKmModal(null);
        return;
      }
    }
    const next: ManifestoStatus = mode === 'iniciar' ? 'em_viagem' : 'encerrado';
    setBusy(true);
    try {
      await updateRecord(
        'manifestos',
        m.id,
        mode === 'iniciar'
          ? { status: next, kmSaida: km, motoristaCiente: false, motoristaCienteEm: '' }
          : { status: next, kmChegada: km },
      );
      const vehicle = data.vehicles.find(
        (v) =>
          v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
          m.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
      );
      if (vehicle) {
        await updateRecord('vehicles', vehicle.id, {
          kmAtual: km,
          status: mode === 'iniciar' ? 'em_viagem' : 'disponivel',
        }).catch(() => {});
      }

      if (mode === 'finalizar' && options?.justificativaPendencia) {
        const safeOp = (operatorName || 'Operador').trim();
        await createRecord('conferencias_volumes', generateDocId('CONF'), uid, {
          tipo: 'recebimento',
          origem: 'painel_web',
          conferenteNome: clampStr(safeOp.length >= 2 ? safeOp : 'Operador', 120),
          doca: 'Finalização',
          minutaNumero: clampStr(m.numero, 30),
          volumes: Math.max(0, Math.round(m.volumesTotal || 0)),
          pesoKg: m.pesoTotalKg || 0,
          codigoLido: clampStr(m.veiculoPlaca || m.numero, 80),
          manifestoNumero: clampStr(m.numero, 30),
          observacao: clampStr(`Finalização c/ pendência: ${options.justificativaPendencia}`, 400),
          dataHora: new Date().toISOString(),
        }).catch(() => {});
      }

      let finCount = 0;
      if (mode === 'finalizar' && options?.lancarFinanceiro) {
        finCount = await handlePostTripFinanceiro({
          manifesto: m,
          freteTerceiro: options.freteTerceiro ?? m.freteTerceiro ?? 0,
          pedagioAdiantamento: options.pedagioAdiantamento ?? 0,
          obs: options.obsAcerto,
        }).catch(() => 0);
      }

      setKmModal(null);
      await onRefresh();
      onNotify(
        mode === 'iniciar'
          ? `Viagem ${m.numero} em trânsito (${km.toLocaleString('pt-BR')} km). Alerta enviado no App para ${m.motoristaNome} (Placa ${m.veiculoPlaca}).`
          : `Viagem ${m.numero} finalizada com ${km.toLocaleString('pt-BR')} km.${finCount > 0 ? ` ${finCount} lançamento(s) criado(s) no Financeiro.` : ''}`,
      );
    } catch {
      onNotify('Erro ao atualizar status/KM da viagem.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEstornoViagem = async (params: {
    destinoStatus: 'aberto' | 'em_viagem';
    motivo: string;
  }) => {
    if (!estornoTripTarget) return;
    if (!canEditDelivered) {
      onNotify('Somente equipe autorizada (Admin / Gerência / Proprietário) pode estornar viagem finalizada.', 'error');
      return;
    }
    setBusy(true);
    try {
      await estornarViagem({
        manifesto: estornoTripTarget,
        destinoStatus: params.destinoStatus,
        vehicles: data.vehicles,
      });
      const num = estornoTripTarget.numero;
      setEstornoTripTarget(null);
      await onRefresh();
      onNotify(
        `Viagem ${num} estornada para "${params.destinoStatus === 'aberto' ? 'Em Aberto' : 'Em Trânsito'}" (${params.motivo}).`,
      );
    } catch {
      onNotify('Não foi possível estornar a viagem finalizada. Verifique suas permissões.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDocToTrip = async (m: Manifesto, doc: Minuta) => {
    if (m.status !== 'aberto') {
      onNotify(
        m.status === 'em_viagem'
          ? `A viagem ${m.numero} já está em trânsito e não aceita inclusão de novos documentos.`
          : `A viagem ${m.numero} não está em aberto e não aceita inclusão de documentos.`,
        'error',
      );
      return;
    }
    const nextIds = Array.from(new Set([...m.minutaIds, doc.id])).slice(0, 50);
    const picked = data.minutas.filter((item) => nextIds.includes(item.id));
    await updateRecord('manifestos', m.id, {
      minutaIds: nextIds,
      pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
      volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
      valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
    });
    await addMinutaEventAndStatus(uid, doc.id, doc.status, {
      codigo: 'TR',
      titulo: `CT-e lido na viagem ${m.numero}`,
      local: m.origem,
      detalhe: `Veículo ${m.veiculoPlaca} · Motorista ${m.motoristaNome}`,
    }).catch(() => {});
    await onRefresh();
    onNotify(`CT-e ${doc.numero} incluído na viagem ${m.numero}.`);
  };

  const handleRemoveDocFromTrip = async (m: Manifesto, doc: Minuta) => {
    if (m.status !== 'aberto') {
      onNotify(
        `A viagem ${m.numero} já está em trânsito ou encerrada e não permite remover documentos.`,
        'error',
      );
      return;
    }
    if (doc.status === 'entregue' && !canEditDelivered) {
      onNotify('Documento entregue protegido. Somente equipe autorizada (Admin / Gerência) pode remover.', 'error');
      return;
    }
    const nextIds = m.minutaIds.filter((id) => id !== doc.id);
    const picked = data.minutas.filter((item) => nextIds.includes(item.id));
    await updateRecord('manifestos', m.id, {
      minutaIds: nextIds,
      pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
      volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
      valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
    });
    await onRefresh();
    onNotify(`CT-e ${doc.numero} removido da viagem ${m.numero}.`);
  };

  const handleAddColetaToTrip = async (m: Manifesto, coleta: Coleta) => {
    if (m.status !== 'aberto') {
      onNotify(
        m.status === 'em_viagem'
          ? `A viagem ${m.numero} já está em trânsito e não aceita inclusão de novas coletas.`
          : `A viagem ${m.numero} não está em aberto e não aceita inclusão de coletas.`,
        'error',
      );
      return;
    }
    await updateRecord('coletas', coleta.id, {
      motoristaNome: clampStr(m.motoristaNome, 120),
      veiculoPlaca: clampStr(m.veiculoPlaca.toUpperCase(), 12),
      status: 'agendada',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} incluída na viagem ${m.numero}.`);
  };

  const handleRemoveColetaFromTrip = async (m: Manifesto, coleta: Coleta) => {
    if (m.status !== 'aberto') {
      onNotify(
        `A viagem ${m.numero} já está em trânsito ou encerrada e não permite remover coletas.`,
        'error',
      );
      return;
    }
    await updateRecord('coletas', coleta.id, {
      motoristaNome: '',
      veiculoPlaca: '',
      status: 'pendente',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} removida da viagem ${m.numero}.`);
  };

  const handleReceiveVehicle = async (m: Manifesto) => {
    const safeOperator = (operatorName || 'Operador').trim();
    const conferenteNome = clampStr(safeOperator.length >= 2 ? safeOperator : 'Operador', 120);
    setBusy(true);
    try {
      await createRecord('conferencias_volumes', generateDocId('CONF'), uid, {
        tipo: 'recebimento',
        origem: 'painel_web',
        conferenteNome,
        doca: 'Recebimento 01',
        minutaNumero: clampStr(m.numero, 30),
        volumes: Math.max(0, Math.round(m.volumesTotal || 0)),
        pesoKg: m.pesoTotalKg || 0,
        codigoLido: clampStr(m.veiculoPlaca || m.numero, 80),
        manifestoNumero: clampStr(m.numero, 30),
        observacao: 'Recebimento do veículo registrado',
        dataHora: new Date().toISOString(),
      });
      await onRefresh();
      onNotify(
        `Veículo ${m.veiculoPlaca} recebido na viagem ${m.numero}. Status alterado para Aguardando finalização e documentos em recebimento.`,
      );
    } catch {
      onNotify('Erro ao registrar recebimento do veículo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReceiveDoc = async (m: Manifesto, doc: Minuta) => {
    const safeOperator = (operatorName || 'Operador').trim();
    const conferenteNome = clampStr(safeOperator.length >= 2 ? safeOperator : 'Operador', 120);
    setBusy(true);
    try {
      await createRecord('conferencias_volumes', generateDocId('CONF'), uid, {
        tipo: 'recebimento',
        origem: 'painel_web',
        conferenteNome,
        doca: 'Recebimento 01',
        minutaId: doc.id,
        minutaNumero: clampStr(doc.numero, 30),
        numeroNfe: clampStr(doc.numeroNfe || '', 44),
        destinatario: clampStr(doc.destinatario || '', 140),
        destino: clampStr(doc.destino || '', 100),
        volumes: Math.max(0, Math.round(doc.volumes || 0)),
        pesoKg: doc.pesoKg || 0,
        codigoLido: clampStr(doc.numero, 80),
        manifestoNumero: clampStr(m.numero, 30),
        observacao: 'Recebimento do documento confirmado',
        dataHora: new Date().toISOString(),
      });
      await addMinutaEventAndStatus(uid, doc.id, doc.status, {
        codigo: 'CONF_REC',
        titulo: 'Documento recebido na filial',
        local: `Recebimento 01 · ${m.numero}`,
        detalhe: `Recebimento confirmado (${doc.volumes || 0} volume(s)) por ${conferenteNome}.`,
      }).catch(() => {});
      await onRefresh();
      onNotify(`Documento ${doc.numero} marcado como Recebido.`);
    } catch {
      onNotify('Erro ao registrar recebimento do documento.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTransbordo = async (m: Manifesto) => {
    setBusy(true);
    try {
      const seqMdf = data.workspace?.proximoManifesto ?? 1001;
      const num = generateSeqCode('MDF', seqMdf);
      const newId = generateDocId('MDF');
      const transFilial = resolveFilialFields(activeFilial, ctxFiliais, m.filialNome);
      await createRecord('manifestos', newId, uid, {
        numero: num,
        origem: m.destino,
        destino: m.destino,
        veiculoPlaca: m.veiculoPlaca,
        motoristaNome: m.motoristaNome,
        ciot: '',
        dataSaida: todayISO(),
        freteTerceiro: 0,
        minutaIds: m.minutaIds.slice(0, 50),
        pesoTotalKg: m.pesoTotalKg,
        volumesTotal: m.volumesTotal,
        valorCargaTotal: m.valorCargaTotal,
        status: 'aberto',
        filialId: m.filialId || transFilial.filialId,
        filialNome: m.filialNome || transFilial.filialNome,
      });
      await bumpWorkspaceCounter(uid, 'proximoManifesto', seqMdf + 1).catch(() => {});
      await onRefresh();
      setSelectedId(newId);
      onNotify(`Transbordo ${num} gerado a partir da viagem ${m.numero}.`);
    } catch {
      onNotify('Erro ao gerar transbordo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (m: Manifesto) => {
    if (m.status !== 'aberto') {
      onNotify('Apenas viagens em elaboração podem ser excluídas.', 'error');
      return;
    }
    setBusy(true);
    try {
      await deleteRecord('manifestos', m.id);
      if (selectedId === m.id) setSelectedId(null);
      await onRefresh();
      onNotify(`Viagem ${m.numero} excluída.`);
    } catch {
      onNotify('Falha ao excluir viagem.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCancelViagem = async () => {
    if (!cancelViagemTarget) return;
    const lock = getManifestoCancelLock(cancelViagemTarget, data.minutas, data.ocorrencias);
    if (lock.locked) {
      onNotify(lock.reason, 'error');
      setCancelViagemTarget(null);
      return;
    }
    setBusy(true);
    try {
      await updateRecord('manifestos', cancelViagemTarget.id, { status: 'cancelado' });
      await onRefresh();
      onNotify(`Viagem ${cancelViagemTarget.numero} cancelada com sucesso.`);
      setCancelViagemTarget(null);
    } catch {
      onNotify('Falha ao cancelar viagem.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewTripDraft = async () => {
    if (!draft.veiculoPlaca.trim() || !draft.motoristaNome.trim()) {
      onNotify('Informe o Veículo Puxador e o Motorista para salvar a viagem.', 'error');
      return;
    }
    const conflict = findActiveTripForDriver(data.manifestos, draft.motoristaNome);
    if (conflict) {
      onNotify(
        `O motorista ${draft.motoristaNome.trim()} já possui a viagem ${conflict.numero} (${conflict.veiculoPlaca}) em trânsito. Finalize-a antes de criar outra viagem.`,
        'error',
      );
      return;
    }
    setBusy(true);
    try {
      const picked = data.minutas.filter((m) => draft.minutaIds.includes(m.id));
      const seqMdf = data.workspace?.proximoManifesto ?? 1001;
      const num = generateSeqCode('MDF', seqMdf);
      const id = generateDocId('MDF');
      const dataSaida = draft.previsaoSaida
        ? draft.previsaoSaida.slice(0, 10)
        : todayISO();
      const draftFilial = resolveFilialFields(activeFilial, ctxFiliais, draft.origem);
      await createRecord('manifestos', id, uid, {
        numero: num,
        origem: clampStr(draft.origem || draftFilial.filialNome || 'Matriz', 90),
        destino: clampStr(draft.destino || draft.origem || draftFilial.filialNome || 'Matriz', 90),
        veiculoPlaca: clampStr(draft.veiculoPlaca.toUpperCase(), 12),
        motoristaNome: clampStr(draft.motoristaNome, 120),
        ciot: clampStr(draft.ciot || '', 30),
        dataSaida: clampStr(dataSaida, 20),
        freteTerceiro: clampNum(draft.freteTerceiro || 0, 10000000),
        minutaIds: picked.map((p) => p.id).slice(0, 50),
        pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
        volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
        valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
        status: 'aberto',
        filialId: draftFilial.filialId,
        filialNome: draftFilial.filialNome,
      });
      await bumpWorkspaceCounter(uid, 'proximoManifesto', seqMdf + 1).catch(() => {});

      const tipoValid = TIPOS_VIAGEM_OPTIONS.includes(draft.tipoViagem as TipoViagemOption)
        ? (draft.tipoViagem as TipoViagemOption)
        : undefined;
      updateViagemMeta(id, {
        tipoViagem: tipoValid,
        viagemMista: draft.viagemMista || undefined,
        linha: draft.linha || undefined,
        placa2: draft.placa2 || undefined,
        placa3: draft.placa3 || undefined,
        placa4: draft.placa4 || undefined,
        redespachador: draft.redespachador || undefined,
        rotasFixas: draft.rotasFixas || undefined,
        prevSaidaHora: draft.previsaoSaida || undefined,
        prevChegadaHora: draft.previsaoChegada || undefined,
        retornoVazio: draft.retornoVazio,
        bloqueada: draft.bloqueada,
        transbordo: draft.transbordo,
        transbordada: draft.transbordada,
      });

      setIsCreatingDraft(false);
      setSelectedId(id);
      await onRefresh();
      onNotify(`Viagem ${num} salva em elaboração com ${picked.length} documento(s).`);
    } catch {
      onNotify('Erro ao salvar viagem.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateCiotFrete = async (ciot: string, freteTerceiro: number) => {
    if (!selectedViagem) return;
    setBusy(true);
    try {
      await updateRecord('manifestos', selectedViagem.id, {
        ciot: clampStr(ciot, 30),
        freteTerceiro: clampNum(freteTerceiro, 10000000),
      });
      await onRefresh();
      onNotify(`CIOT e frete terceiro atualizados na viagem ${selectedViagem.numero}.`);
    } catch {
      onNotify('Falha ao atualizar CIOT / frete terceiro.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      `controle-viagens-${todayISO()}.csv`,
      [
        'Número',
        'Status',
        'SMP',
        'Placas',
        'Motorista',
        'Tipo Viagem',
        'Filial Origem',
        'Filial Destino',
        'CIOT',
        'Data Inclusão',
        'Data Saída',
        'Minutas',
        'Peso (kg)',
        'Valor Carga (R$)',
      ],
      filteredViagens.map((m) => [
        m.numero,
        getViagemRecebimentoState(m, data.conferenciasVolumes).stageLabel,
        deriveSmpStatus(m),
        m.veiculoPlaca,
        m.motoristaNome,
        getTipoViagem(m),
        m.origem,
        m.destino,
        m.ciot ?? '',
        formatTimestampBR(m.createdAt),
        formatDateBR(m.dataSaida),
        m.minutaIds.length,
        m.pesoTotalKg.toFixed(2).replace('.', ','),
        m.valorCargaTotal.toFixed(2).replace('.', ','),
      ]),
    );
  };

  const totalMontadas = data.manifestos.filter((m) => m.status === 'aberto').length;
  const totalTransito = data.manifestos.filter((m) => m.status === 'em_viagem').length;

  const labelCls = 'block text-[10px] font-medium text-[#1E3A5F] mb-0.5 leading-tight';
  const compactInputCls =
    'w-full h-[22px] px-1.5 text-[11px] bg-white border border-[#94A8BF] rounded-[2px] text-[#0F172A] focus:outline-none focus:border-[#0078D7]';

  return (
    <div className="bg-white border border-[#C6D1DC] rounded shadow-sm overflow-hidden">
      {/* Barra superior estilo Brudam / Controle de Viagens */}
      <div className="bg-[#232E36] text-white px-3 py-2 flex items-center justify-between gap-2 border-b-2 border-[#F26522]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] font-bold text-[#F26522]">#130</span>
          <h1 className="text-sm font-bold tracking-tight truncate">Controle de Viagens</h1>
          <span className="hidden sm:inline text-[11px] text-slate-300 ml-2 font-mono">
            {totalMontadas} montada(s) · {totalTransito} em trânsito
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              title={isFavorite ? 'Remover dos favoritos' : 'Fixar nos favoritos'}
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'text-[#F26522] fill-[#F26522]' : 'text-slate-300'}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="p-1 rounded hover:bg-white/10 text-slate-200 cursor-pointer"
            title="Atualizar viagens"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Barra de ícones clássica (espelhando a barra do print, totalmente funcional) */}
      <div className="bg-[#E8EEF5] border-b border-[#C6D1DC] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('pesquisar')}
            title="Pesquisar viagens"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#1565C0]" />
            <span className="hidden md:inline">Pesquisar</span>
          </button>
          <button
            type="button"
            onClick={clearFilters}
            title="Limpar todos os filtros"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden md:inline">Limpar</span>
          </button>
          <button
            type="button"
            disabled={!selectedViagem}
            onClick={() => selectedViagem && setPrintManifesto(selectedViagem)}
            title="Imprimir Manifesto / MDF-e"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] disabled:opacity-45 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#232E36]" />
            <span className="hidden md:inline">Imprimir</span>
          </button>
          <button
            type="button"
            disabled={filteredViagens.length === 0}
            onClick={handleExportCsv}
            title="Exportar planilha CSV"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] disabled:opacity-45 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span className="hidden md:inline">CSV</span>
          </button>
          <span className="h-5 w-px bg-[#C6D1DC] mx-0.5 hidden sm:inline-block" />
          <button
            type="button"
            disabled={!selectedViagem || busy}
            onClick={() => selectedViagem && void handleTransbordo(selectedViagem)}
            title="Gerar Transbordo a partir da viagem selecionada"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] disabled:opacity-45 cursor-pointer"
          >
            <GitFork className="w-3.5 h-3.5 text-[#F26522]" />
            <span className="hidden lg:inline">Gerar Transbordo</span>
          </button>
          <button
            type="button"
            disabled={!selectedViagem || Boolean(selectedStartLock?.locked) || busy}
            onClick={() => {
              if (!selectedViagem) return;
              if (selectedStartLock?.locked) {
                onNotify(selectedStartLock.reason, 'error');
                return;
              }
              setKmModal({ manifesto: selectedViagem, mode: 'iniciar' });
            }}
            title={
              selectedStartLock?.locked
                ? selectedStartLock.reason
                : 'Despachar viagem (exige KM atual)'
            }
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1565C0] bg-white border border-[#C6D1DC] rounded-sm hover:bg-blue-50 disabled:opacity-45 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Despachar</span>
          </button>
          <button
            type="button"
            disabled={!selectedViagem || selectedViagem.status !== 'em_viagem' || busy}
            onClick={() => selectedViagem && setKmModal({ manifesto: selectedViagem, mode: 'finalizar' })}
            title="Finalizar viagem (exige KM de chegada)"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-700 bg-white border border-[#C6D1DC] rounded-sm hover:bg-emerald-50 disabled:opacity-45 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Finalizar</span>
          </button>
          {selectedViagem?.status === 'encerrado' && (
            <button
              type="button"
              disabled={!canEditDelivered || busy}
              onClick={() => setEstornoTripTarget(selectedViagem)}
              title={
                canEditDelivered
                  ? 'Estornar viagem finalizada para ajustes'
                  : 'Somente Admin / Gerência / Proprietário pode estornar viagem finalizada'
              }
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#C2410C] bg-orange-50 border border-orange-300 rounded-sm hover:bg-orange-100 disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Estornar</span>
            </button>
          )}
          {selectedViagem && selectedViagem.status !== 'encerrado' && selectedViagem.status !== 'cancelado' && (
            <button
              type="button"
              disabled={Boolean(selectedCancelLock?.locked) || busy}
              onClick={() => {
                if (selectedCancelLock?.locked) {
                  onNotify(selectedCancelLock.reason, 'error');
                  return;
                }
                setCancelViagemTarget(selectedViagem);
              }}
              title={
                selectedCancelLock?.locked
                  ? selectedCancelLock.reason
                  : 'Cancelar viagem sem vínculo ou ocorrência'
              }
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 bg-white border border-red-300 rounded-sm hover:bg-red-50 disabled:opacity-45 cursor-pointer"
            >
              {selectedCancelLock?.locked ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Ban className="w-3.5 h-3.5" />
              )}
              <span className="hidden lg:inline">Cancelar</span>
            </button>
          )}
        </div>

        {/* Direita: modo normal (+ Nova Viagem / -) ou modo rascunho clássico (+ / - / ✓ / ✗) */}
        <div className="flex items-center gap-1">
          {isCreatingDraft ? (
            <>
              <button
                type="button"
                onClick={startNewTripDraft}
                title="Reiniciar nova viagem em elaboração"
                className="w-7 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
              <button
                type="button"
                disabled
                title="Salve ou cancele a viagem em elaboração"
                className="w-7 h-6 inline-flex items-center justify-center bg-[#F4F7FA] border border-[#94A8BF] rounded-[2px] text-[#94A3B8] opacity-55 cursor-not-allowed"
              >
                <Minus className="w-4 h-4 stroke-[2.5]" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveNewTripDraft()}
                title="Confirmar e salvar viagem em elaboração"
                className="w-7 h-6 inline-flex items-center justify-center bg-[#E8F5E9] hover:bg-[#C8E6C9] border border-[#66BB6A] rounded-[2px] text-[#2E7D32] disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={cancelNewTripDraft}
                title="Cancelar nova viagem"
                className="w-7 h-6 inline-flex items-center justify-center bg-[#FFEBEE] hover:bg-[#FFCDD2] border border-[#EF5350] rounded-[2px] text-[#C62828] disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[3]" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={startNewTripDraft}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-[#F26522] hover:bg-[#D95314] rounded-[2px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova Viagem
              </button>
              <button
                type="button"
                disabled={!selectedViagem || selectedViagem.status !== 'aberto' || Boolean(selectedCancelLock?.locked) || busy}
                onClick={() => {
                  if (!selectedViagem) return;
                  if (selectedCancelLock?.locked) {
                    onNotify(selectedCancelLock.reason, 'error');
                    return;
                  }
                  void handleDelete(selectedViagem);
                }}
                title={
                  selectedCancelLock?.locked
                    ? selectedCancelLock.reason
                    : 'Excluir viagem em elaboração selecionada'
                }
                className="w-7 h-6 inline-flex items-center justify-center bg-white border border-[#94A8BF] rounded-[2px] text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Abas superiores fiéis à imagem */}
      <div className="bg-[#DCE4EE] border-b border-[#B8C5D3] px-2 pt-1 flex items-end gap-0.5 overflow-x-auto brudam-scroll">
        {CLASSIC_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 text-[11px] rounded-t-sm border border-b-0 whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'bg-[#FFF5CC] border-[#D4B85A] text-[#232E36] font-bold'
                  : 'bg-[#EEF3F8] border-[#C6D1DC] text-[#334155] hover:bg-white font-medium'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* CONTEÚDO DA ABA 1: PESQUISAR (layout clássico fiel ao print) */}
      {activeTab === 'pesquisar' && (
        <div className="bg-[#DCE6F2]">
          {/* Faixa "Gerar Transbordo" logo abaixo das abas */}
          <div className="px-2 py-1 bg-[#CFDCEB] border-b border-[#94A8BF] flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!selectedViagem || busy}
              onClick={() => selectedViagem && void handleTransbordo(selectedViagem)}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold text-[#1E3A5F] hover:bg-white/70 border border-transparent hover:border-[#94A8BF] rounded-[2px] disabled:opacity-45 cursor-pointer"
            >
              <GitFork className="w-3.5 h-3.5 text-[#1565C0]" />
              Gerar Transbordo
            </button>
            <span className="text-[10px] text-[#334155] font-mono hidden sm:inline">
              {filteredViagens.length} registro(s) encontrado(s)
            </span>
          </div>

          {/* Painel clássico de Filtros (esquerda) + Opções (direita) */}
          <div className="p-2 border-b border-[#94A8BF] bg-[#DCE6F2] grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_330px] gap-2">
            {/* Grupo Filtros: */}
            <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2 pb-2 pt-1 min-w-0">
              <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Filtros:</legend>
              <div className="space-y-1.5">
                {/* Linha 1: Ano, Número, Tipo docto, Nr. Documento, Período de, até */}
                <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
                  <div className="lg:col-span-1">
                    <label className={labelCls}>Ano:</label>
                    <input value={ano} onChange={(e) => setAno(e.target.value)} className={`${compactInputCls} font-mono`} placeholder="2026" />
                  </div>
                  <div className="lg:col-span-2">
                    <label className={labelCls}>Número:</label>
                    <input value={numero} onChange={(e) => setNumero(e.target.value)} className={`${compactInputCls} font-mono`} placeholder="" />
                  </div>
                  <div className="lg:col-span-2">
                    <label className={labelCls}>Tipo docto:</label>
                    <select value={tipoDocto} onChange={(e) => setTipoDocto(e.target.value as typeof tipoDocto)} className={compactInputCls}>
                      <option value="CT">CT</option>
                      <option value="MDF-e">MDF-e</option>
                      <option value="NF-e">NF-e</option>
                      <option value="CIOT">CIOT</option>
                    </select>
                  </div>
                  <div className="lg:col-span-2">
                    <label className={labelCls}>Nr. Documento:</label>
                    <input value={nrDocumento} onChange={(e) => setNrDocumento(e.target.value)} className={`${compactInputCls} font-mono`} />
                  </div>
                  <div className="lg:col-span-3">
                    <label className={labelCls}>Período de:</label>
                    <input
                      type={optTipoPeriodo === 'data_hora' ? 'datetime-local' : 'date'}
                      value={optTipoPeriodo === 'data_hora' ? periodoDe : periodoDe.slice(0, 10)}
                      onChange={(e) => setPeriodoDe(e.target.value)}
                      className={`${compactInputCls} font-mono text-[10px]`}
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className={labelCls}>até:</label>
                    <input
                      type={optTipoPeriodo === 'data_hora' ? 'datetime-local' : 'date'}
                      value={optTipoPeriodo === 'data_hora' ? periodoAte : periodoAte.slice(0, 10)}
                      onChange={(e) => setPeriodoAte(e.target.value)}
                      className={`${compactInputCls} font-mono text-[10px]`}
                    />
                  </div>
                </div>

                {/* Linha 2: Filial origem, Filial destino, Filial atual, Status SMP */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                  <div>
                    <label className={labelCls}>Filial origem:</label>
                    <div className="flex items-stretch">
                      <select value={filialOrigem} onChange={(e) => setFilialOrigem(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        {origensUnicas.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                      <button type="button" onClick={() => setFilialOrigem('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Filial destino:</label>
                    <div className="flex items-stretch">
                      <select value={filialDestino} onChange={(e) => setFilialDestino(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        {destinosUnicos.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                      <button type="button" onClick={() => setFilialDestino('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Filial atual da viagem:</label>
                    <div className="flex items-stretch">
                      <select value={filialAtualFilter} onChange={(e) => setFilialAtualFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        {filiaisUnicas.map((f) => <option key={f} value={f}>{f}</option>)}
                      </select>
                      <button type="button" onClick={() => setFilialAtualFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Status SMP:</label>
                    <div className="flex items-stretch">
                      <select value={smpFilter} onChange={(e) => setSmpFilter(e.target.value as typeof smpFilter)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="todas">Todas...</option>
                        <option value="aprovada">Aprovada (CIOT OK)</option>
                        <option value="aguardando">Aguardando Monitor.</option>
                        <option value="pendente">Pendente / N/A</option>
                        <option value="recusada">Recusada</option>
                      </select>
                      <button type="button" onClick={() => setSmpFilter('todas')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                </div>

                {/* Linha 3: Município Origem, Município destino, Pagador, Redespachador */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                  <div>
                    <label className={labelCls}>Município Origem:</label>
                    <div className="flex items-stretch">
                      <input value={municipioOrigem} onChange={(e) => setMunicipioOrigem(e.target.value)} placeholder="Todos..." className={`${compactInputCls} rounded-r-none`} />
                      <button type="button" onClick={() => setMunicipioOrigem('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Município destino:</label>
                    <div className="flex items-stretch">
                      <input value={municipioDestino} onChange={(e) => setMunicipioDestino(e.target.value)} placeholder="Todos..." className={`${compactInputCls} rounded-r-none`} />
                      <button type="button" onClick={() => setMunicipioDestino('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Pagador:</label>
                    <div className="flex items-stretch">
                      <select value={pagadorFilter} onChange={(e) => setPagadorFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        {pagadoresUnicos.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                      <button type="button" onClick={() => setPagadorFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Redespachador:</label>
                    <div className="flex items-stretch">
                      <select value={redespachadorFilter} onChange={(e) => setRedespachadorFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        {redespachadoresUnicos.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                      <button type="button" onClick={() => setRedespachadorFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                </div>

                {/* Linha 4: Rota, Linha, Motorista (span 2) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                  <div>
                    <label className={labelCls}>Rota:</label>
                    <div className="flex items-stretch">
                      <select value={rotaFilter} onChange={(e) => setRotaFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todas...</option>
                        {rotasUnicas.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                      <button type="button" onClick={() => setRotaFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Linha:</label>
                    <div className="flex items-stretch">
                      <select value={linhaFilter} onChange={(e) => setLinhaFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todas...</option>
                        {linhasUnicas.map((l) => <option key={l} value={l}>{l}</option>)}
                      </select>
                      <button type="button" onClick={() => setLinhaFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Motorista:</label>
                    <div className="flex items-stretch">
                      <select value={motoristaFilter} onChange={(e) => setMotoristaFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        {data.drivers.map((d) => <option key={d.id} value={d.nome}>{d.nome}</option>)}
                      </select>
                      <button type="button" onClick={() => setMotoristaFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                </div>

                {/* Linha 5: Veículo, Status, Tipos de viagem (span 2) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                  <div>
                    <label className={labelCls}>Veículo:</label>
                    <div className="flex items-stretch">
                      <select value={veiculoFilter} onChange={(e) => setVeiculoFilter(e.target.value)} className={`${compactInputCls} rounded-r-none font-mono`}>
                        <option value="">Todos...</option>
                        {data.vehicles.map((v) => <option key={v.id} value={v.placa}>{v.placa}</option>)}
                      </select>
                      <button type="button" onClick={() => setVeiculoFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Status:</label>
                    <div className="flex items-stretch">
                      <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="ativas">Ativas...</option>
                        <option value="todas">Todas...</option>
                        <option value="aberto">Em elaboração</option>
                        <option value="em_viagem">Em trânsito</option>
                        <option value="encerrado">Finalizada</option>
                        <option value="cancelado">Cancelada</option>
                      </select>
                      <button type="button" onClick={() => setStatusFilter('todas')} title="Mostrar todas" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div className="sm:col-span-2 relative">
                    <label className={labelCls}>Tipos de viagem:</label>
                    <div className="flex items-stretch">
                      <button
                        type="button"
                        onClick={openTipoPopup}
                        className={`${compactInputCls} rounded-r-none text-left truncate flex items-center justify-between gap-1 cursor-pointer ${
                          tiposViagemSelected.length > 0 ? 'font-semibold text-[#1565C0]' : ''
                        }`}
                        title={tiposViagemSelected.length > 0 ? `Tipos selecionados: ${tiposViagemSelected.join(', ')}` : 'Selecionar tipos de viagem'}
                      >
                        <span className="truncate">
                          {tiposViagemSelected.length === 0 ? 'Todos...' : tiposViagemSelected.join(', ')}
                        </span>
                        <ChevronDown className="w-3 h-3 text-slate-600 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTiposViagemSelected([]);
                          setTipoDraftSelected([]);
                          setTipoPopupOpen(false);
                        }}
                        title="Limpar tipos de viagem"
                        className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>

                    {tipoPopupOpen && (
                      <>
                        <div className="fixed inset-0 z-30" onClick={() => setTipoPopupOpen(false)} />
                        <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-0.5 z-40 w-[390px] max-w-[92vw] bg-[#E6EDF5] border-2 border-[#94A8BF] shadow-xl rounded-[2px] p-2">
                          <div className="grid grid-cols-[1fr_34px_1fr] gap-1.5 items-stretch">
                            <div className="flex flex-col">
                              <span className="text-[10px] font-semibold text-[#232E36] mb-1">Opções:</span>
                              <div className="bg-white border border-[#94A8BF] h-[165px] overflow-y-auto text-[11px] select-none">
                                {tipoAvailableOptions.length === 0 ? (
                                  <div className="p-2 text-[10px] text-slate-400 italic">Todas selecionadas</div>
                                ) : (
                                  tipoAvailableOptions.map((opt) => {
                                    const active = tipoLeftActive.includes(opt);
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={(e) => toggleLeftActive(opt, e.ctrlKey || e.metaKey)}
                                        onDoubleClick={() => {
                                          setTipoDraftSelected((prev) => Array.from(new Set([...prev, opt])));
                                          setTipoLeftActive([]);
                                        }}
                                        className={`w-full text-left px-2 py-1 cursor-pointer block ${active ? 'bg-[#0078D7] text-white font-semibold' : 'text-[#1E293B] hover:bg-[#E8F2FC]'}`}
                                      >
                                        {opt}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col items-center justify-center gap-1 pt-4">
                              <button type="button" onClick={confirmTiposPopup} title="Aplicar seleção" className="w-7 h-6 flex items-center justify-center bg-[#F4F7FA] hover:bg-emerald-50 border border-[#94A8BF] rounded-[2px] text-emerald-700 cursor-pointer"><Check className="w-3.5 h-3.5 stroke-[2.5]" /></button>
                              <button type="button" onClick={moveTiposLeft} disabled={tipoDraftSelected.length === 0} title="Remover selecionado(s)" className="w-7 h-6 flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={moveTiposRight} disabled={tipoAvailableOptions.length === 0} title="Adicionar selecionado(s)" className="w-7 h-6 flex items-center justify-center bg-[#F4F7FA] hover:bg-blue-50 border border-[#94A8BF] rounded-[2px] text-[#1565C0] disabled:opacity-40 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={moveAllTiposLeft} disabled={tipoDraftSelected.length === 0} title="Remover todos" className="w-7 h-6 flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] disabled:opacity-40 cursor-pointer"><ChevronsLeft className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={moveAllTiposRight} disabled={tipoAvailableOptions.length === 0} title="Adicionar todos" className="w-7 h-6 flex items-center justify-center bg-[#F4F7FA] hover:bg-blue-50 border border-[#94A8BF] rounded-[2px] text-[#1565C0] disabled:opacity-40 cursor-pointer"><ChevronsRight className="w-3.5 h-3.5" /></button>
                            </div>

                            <div className="flex flex-col">
                              <span className="text-[10px] font-semibold text-[#232E36] mb-1">Filtrar estes:</span>
                              <div className="bg-white border border-[#94A8BF] h-[165px] overflow-y-auto text-[11px] select-none">
                                {tipoDraftSelected.length === 0 ? (
                                  <div className="p-2 text-[10px] text-slate-400 italic">Todos os tipos</div>
                                ) : (
                                  tipoDraftSelected.map((opt) => {
                                    const active = tipoRightActive.includes(opt);
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={(e) => toggleRightActive(opt, e.ctrlKey || e.metaKey)}
                                        onDoubleClick={() => {
                                          setTipoDraftSelected((prev) => prev.filter((x) => x !== opt));
                                          setTipoRightActive([]);
                                        }}
                                        className={`w-full text-left px-2 py-1 cursor-pointer block ${active ? 'bg-[#0078D7] text-white font-semibold' : 'text-[#1E293B] hover:bg-[#E8F2FC]'}`}
                                      >
                                        {opt}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Linha 6: Usuário de inclusão, Tipo Participante, Participante (span 2) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                  <div>
                    <label className={labelCls}>Usuário de inclusão:</label>
                    <div className="flex items-stretch">
                      <select value={usuarioFilter} onChange={(e) => setUsuarioFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        {usuariosUnicos.map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                      <button type="button" onClick={() => setUsuarioFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Tipo Participante:</label>
                    <div className="flex items-stretch">
                      <select value={tipoParticipanteFilter} onChange={(e) => setTipoParticipanteFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        <option value="remetente">Remetente</option>
                        <option value="destinatario">Destinatário</option>
                      </select>
                      <button type="button" onClick={() => setTipoParticipanteFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Participante:</label>
                    <div className="flex items-stretch">
                      <select value={participanteFilter} onChange={(e) => setParticipanteFilter(e.target.value)} className={`${compactInputCls} rounded-r-none`}>
                        <option value="">Todos...</option>
                        {participantesUnicos.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                      <button type="button" onClick={() => setParticipanteFilter('')} title="Limpar" className="px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center"><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                </div>
              </div>
            </fieldset>

            {/* Grupo Opções (direita) */}
            <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2.5 pb-2 pt-1 text-[10px] text-[#1E293B] space-y-2">
              <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Opções</legend>

              {/* Viagens checkboxes */}
              <div className="grid grid-cols-[54px_1fr] gap-1 items-start pb-1.5 border-b border-[#B8C5D3]">
                <span className="font-medium text-[#1E3A5F] pt-0.5">Viagens:</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-1">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optBloqueadas} onChange={(e) => setOptBloqueadas(e.target.checked)} className="accent-[#0078D7]" />
                    Bloqueadas
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optSomentePreViagem} onChange={(e) => setOptSomentePreViagem(e.target.checked)} className="accent-[#0078D7]" />
                    Pré-Viagem
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optClienteEpp} onChange={(e) => setOptClienteEpp(e.target.checked)} className="accent-[#0078D7]" />
                    Cliente EPP
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optTransbordadas} onChange={(e) => setOptTransbordadas(e.target.checked)} className="accent-[#0078D7]" />
                    Transbordadas
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optTransbordo} onChange={(e) => setOptTransbordo(e.target.checked)} className="accent-[#0078D7]" />
                    Transbordo
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optComCiot} onChange={(e) => setOptComCiot(e.target.checked)} className="accent-[#0078D7]" />
                    Com CIOT
                  </label>
                </div>
              </div>

              {/* Tipo Período */}
              <div className="flex flex-wrap items-center gap-3 pb-1.5 border-b border-[#B8C5D3]">
                <span className="font-medium text-[#1E3A5F]">Tipo Período:</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="tp_mode" checked={optTipoPeriodo === 'data_hora'} onChange={() => setOptTipoPeriodo('data_hora')} className="accent-[#0078D7]" />
                  Data / Hora
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="tp_mode" checked={optTipoPeriodo === 'apenas_data'} onChange={() => setOptTipoPeriodo('apenas_data')} className="accent-[#0078D7]" />
                  Apenas data
                </label>
              </div>

              {/* Filtrar Período */}
              <div className="space-y-1 pb-1.5 border-b border-[#B8C5D3]">
                <div className="font-medium text-[#1E3A5F]">Filtrar Período:</div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'prev_fim'} onChange={() => setOptFiltrarPeriodo('prev_fim')} className="accent-[#0078D7]" />
                    Previsão Fim
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'prev_chegada_parada'} onChange={() => setOptFiltrarPeriodo('prev_chegada_parada')} className="accent-[#0078D7]" />
                    Prev. Chegada Parada
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'prev_partida'} onChange={() => setOptFiltrarPeriodo('prev_partida')} className="accent-[#0078D7]" />
                    Prev. Partida Viagem
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'fim_efetivo'} onChange={() => setOptFiltrarPeriodo('fim_efetivo')} className="accent-[#0078D7]" />
                    Fim Efetivo
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'inclusao'} onChange={() => setOptFiltrarPeriodo('inclusao')} className="accent-[#0078D7]" />
                    Inclusão da Viagem
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'inicio_efetivo'} onChange={() => setOptFiltrarPeriodo('inicio_efetivo')} className="accent-[#0078D7]" />
                    Início Efetivo
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'ultima_partida'} onChange={() => setOptFiltrarPeriodo('ultima_partida')} className="accent-[#0078D7]" />
                    Última Partida
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'todos'} onChange={() => setOptFiltrarPeriodo('todos')} className="accent-[#0078D7]" />
                    Todos períodos
                  </label>
                </div>
              </div>

              {/* Filtrar usuário */}
              <div className="flex flex-wrap items-center gap-3 pb-1.5 border-b border-[#B8C5D3]">
                <span className="font-medium text-[#1E3A5F]">Filtrar usuário:</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="fu" checked={optFiltrarUsuario === 'inclusao'} onChange={() => setOptFiltrarUsuario('inclusao')} className="accent-[#0078D7]" />
                  Inclusão
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="fu" checked={optFiltrarUsuario === 'alteracao'} onChange={() => setOptFiltrarUsuario('alteracao')} className="accent-[#0078D7]" />
                  Alteração
                </label>
              </div>

              {/* Filtrar motorista */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-medium text-[#1E3A5F]">Filtrar motorista:</span>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fm" checked={optMotoristaStatus === 'liberado'} onChange={() => setOptMotoristaStatus('liberado')} className="accent-[#0078D7]" />
                    Liberado
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fm" checked={optMotoristaStatus === 'bloqueado'} onChange={() => setOptMotoristaStatus('bloqueado')} className="accent-[#0078D7]" />
                    Bloqueado
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fm" checked={optMotoristaStatus === 'todos'} onChange={() => setOptMotoristaStatus('todos')} className="accent-[#0078D7]" />
                    Todos
                  </label>
                </div>
                <label className="inline-flex items-center gap-1 cursor-pointer pl-[88px]">
                  <input type="radio" name="fm" checked={optMotoristaStatus === 'risco_nao_apurado'} onChange={() => setOptMotoristaStatus('risco_nao_apurado')} className="accent-[#0078D7]" />
                  Risco não Apurado / Desatualizado
                </label>
              </div>
            </fieldset>
          </div>

          {/* Grade enxuta e legível de 7 colunas (cabe sem rolagem horizontal) */}
          <div className="bg-white min-h-[250px] overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="bg-[#232E36] text-white sticky top-0">
                <tr>
                  <th className="py-1.5 px-2 border-r border-white/10">Viagem</th>
                  <th className="py-1.5 px-2 border-r border-white/10">Tipo</th>
                  <th className="py-1.5 px-2 border-r border-white/10">Veículo / Motorista</th>
                  <th className="py-1.5 px-2 border-r border-white/10">Rota</th>
                  <th className="py-1.5 px-2 border-r border-white/10">Saída / Previsão</th>
                  <th className="py-1.5 px-2 border-r border-white/10">Status</th>
                  <th className="py-1.5 px-2 text-right w-[108px]">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredViagens.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-6 text-center text-slate-500 text-xs">
                      Nenhuma viagem encontrada para os filtros selecionados
                      {tiposViagemSelected.length > 0 && (
                        <span className="block mt-1 font-semibold text-[#1565C0]">
                          Tipos de viagem filtrados: {tiposViagemSelected.join(', ')}
                        </span>
                      )}
                      .
                      <div className="mt-3 flex justify-center gap-2">
                        {tiposViagemSelected.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setTiposViagemSelected([]);
                              setTipoDraftSelected([]);
                            }}
                            className={btnSecondaryCls}
                          >
                            Limpar tipo de viagem
                          </button>
                        )}
                        {statusFilter === 'ativas' && data.manifestos.length > 0 && (
                          <button type="button" onClick={() => setStatusFilter('todas')} className={btnSecondaryCls}>
                            Mostrar todas ({data.manifestos.length})
                          </button>
                        )}
                        <button type="button" onClick={startNewTripDraft} className={btnPrimaryCls}>
                          <Plus className="w-3.5 h-3.5" />
                          Nova Viagem
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredViagens.map((m, idx) => {
                    const isSelected = selectedViagem?.id === m.id;
                    const smp = deriveSmpStatus(m);
                    const veh = getVehicleByPlaca(m.veiculoPlaca);
                    const meta = viagemMetaMap[m.id];
                    const tipoLabel = getTipoViagem(m);
                    const coletasCount = getLinkedColetas(m).length;
                    const totalDocsTrip = m.minutaIds.length + coletasCount;
                    const idSet = new Set(m.minutaIds);
                    const openOccCount = data.ocorrencias.filter(
                      (o) => idSet.has(o.minutaId) && isOcorrenciaAtiva(o.status),
                    ).length;
                    const occDocCount = data.minutas.filter(
                      (d) => idSet.has(d.id) && d.status === 'ocorrencia',
                    ).length;
                    const pendingOccCount = Math.max(openOccCount, occDocCount);
                    const entCount = data.minutas.filter((d) => idSet.has(d.id) && d.status === 'entregue').length;
                    const hasOpenOccTrip = pendingOccCount > 0;
                    const recebState = getViagemRecebimentoState(m, data.conferenciasVolumes);
                    const previsaoLabel =
                      meta?.chegadaEfetiva ||
                      (m.status === 'encerrado'
                        ? formatDateBR(m.previsaoChegada || m.dataSaida)
                        : m.previsaoChegada
                          ? formatDateBR(m.previsaoChegada)
                          : '');

                    return (
                      <tr
                        key={m.id}
                        title="Clique para selecionar · Duplo clique para abrir a ficha da viagem"
                        onClick={() => setSelectedId(m.id)}
                        onDoubleClick={() => {
                          setSelectedId(m.id);
                          setActiveTab('viagem');
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#0078D7] text-white'
                            : idx % 2 === 1
                              ? 'bg-[#F8FAFC] hover:bg-[#FFF7F3] text-[#1E293B]'
                              : 'bg-white hover:bg-[#FFF7F3] text-[#1E293B]'
                        }`}
                      >
                        {/* Viagem */}
                        <td className="py-1.5 px-2 border-r border-black/5 align-middle">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="inline-flex items-center justify-center bg-white/95 rounded p-0.5 shrink-0"
                              title={hasOpenOccTrip ? 'Pendente (ocorrência em aberto)' : recebState.stageLabel}
                            >
                              {hasOpenOccTrip ? (
                                <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                              ) : (
                                renderStageIcon(recebState.stage)
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(m.id);
                                setActiveTab('viagem');
                              }}
                              className={`font-mono font-bold hover:underline cursor-pointer ${
                                isSelected ? 'text-white' : 'text-[#1565C0]'
                              }`}
                            >
                              {m.numero}
                            </button>
                            <span className="inline-flex items-center shrink-0" title={`SMP: ${smp}`}>
                              {renderSmpIcon(smp)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            <span
                              className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                                isSelected ? 'bg-white/20 text-white' : 'bg-[#E8EEF5] text-[#1565C0]'
                              }`}
                              title={`${m.minutaIds.length} CT-e/minuta(s) · ${coletasCount} coleta(s)`}
                            >
                              {totalDocsTrip} doc{totalDocsTrip === 1 ? '' : 's'}
                            </span>
                            {entCount > 0 && (
                              <span
                                title={`${entCount} baixa(s) de entrega`}
                                className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                                  isSelected ? 'bg-emerald-300 text-emerald-950' : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {entCount} bx
                              </span>
                            )}
                            {(recebState.veiculoRecebido || recebState.receivedDocsCount > 0) && m.minutaIds.length > 0 && (
                              <span
                                title={`${recebState.receivedDocsCount} de ${m.minutaIds.length} documento(s) recebido(s)`}
                                className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                                  isSelected ? 'bg-orange-300 text-orange-950' : 'bg-orange-100 text-[#9A3412]'
                                }`}
                              >
                                {recebState.receivedDocsCount}/{m.minutaIds.length} rec.
                              </span>
                            )}
                            {pendingOccCount > 0 && (
                              <span
                                title={`${pendingOccCount} ocorrência(s) pendente(s)`}
                                className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                                  isSelected ? 'bg-amber-300 text-amber-950' : 'bg-amber-100 text-amber-900 border border-amber-400'
                                }`}
                              >
                                Pendente ({pendingOccCount})
                              </span>
                            )}
                            {m.status === 'em_viagem' && (
                              <span
                                title={
                                  m.motoristaCiente
                                    ? `Motorista deu CIENTE em ${formatIsoDateTimeBR(m.motoristaCienteEm)}`
                                    : 'Aguardando motorista dar CIENTE no App (#700)'
                                }
                                className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                                  m.motoristaCiente
                                    ? isSelected
                                      ? 'bg-emerald-300 text-emerald-950'
                                      : 'bg-emerald-100 text-emerald-800'
                                    : isSelected
                                      ? 'bg-amber-300 text-amber-950'
                                      : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {m.motoristaCiente ? 'CIENTE' : 'PEND. CIENTE'}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Tipo */}
                        <td className="py-1.5 px-2 whitespace-nowrap border-r border-black/5 align-middle font-semibold">
                          {tipoLabel}
                        </td>

                        {/* Veículo / Motorista */}
                        <td className="py-1.5 px-2 border-r border-black/5 align-middle">
                          <div className="flex items-center gap-1 whitespace-nowrap">
                            <span className={`font-mono font-bold ${isSelected ? 'text-white' : 'text-[#1E293B]'}`}>
                              {m.veiculoPlaca}
                              {meta?.placa2 ? `, ${meta.placa2}` : ''}
                            </span>
                            {veh && (
                              <span className={`text-[10px] truncate max-w-[90px] ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                                · {veh.tipoVeiculo}
                              </span>
                            )}
                          </div>
                          <div className={`text-[10px] uppercase truncate max-w-[175px] ${isSelected ? 'text-blue-100' : 'text-slate-600'}`}>
                            {m.motoristaNome}
                          </div>
                        </td>

                        {/* Rota */}
                        <td className="py-1.5 px-2 border-r border-black/5 align-middle">
                          <div className="font-medium whitespace-nowrap">
                            {m.origem} <span className={isSelected ? 'text-blue-200' : 'text-slate-400'}>→</span> {m.destino}
                          </div>
                          {(meta?.linha || m.ciot) && (
                            <div className={`text-[10px] font-mono truncate max-w-[155px] ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                              {meta?.linha ? `Linha: ${meta.linha}` : `CIOT: ${m.ciot}`}
                            </div>
                          )}
                        </td>

                        {/* Saída / Previsão */}
                        <td className="py-1.5 px-2 border-r border-black/5 align-middle font-mono tabular-nums whitespace-nowrap">
                          <div>{formatTimestampBR(m.createdAt)}</div>
                          {previsaoLabel && (
                            <div className={`text-[10px] ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                              Prev: {previsaoLabel}
                            </div>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-1.5 px-2 border-r border-black/5 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-bold ${
                              isSelected ? 'bg-white/20 text-white' : recebState.stagePillClass
                            }`}
                          >
                            {recebState.stageLabel}
                          </span>
                        </td>

                        {/* Ações */}
                        <td className="py-1.5 px-2 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(m.id);
                                setDocsModalId(m.id);
                              }}
                              title="Gerenciar documentos da viagem"
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-semibold border cursor-pointer ${
                                isSelected
                                  ? 'bg-white/15 border-white/40 text-white hover:bg-white/25'
                                  : 'bg-white border-[#C6D1DC] text-[#1565C0] hover:bg-blue-50'
                              }`}
                            >
                              <FolderOpen className="w-3 h-3" />
                              Docs
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(m.id);
                                setActiveTab('viagem');
                              }}
                              title="Abrir ficha da viagem"
                              className={`inline-flex items-center px-1.5 py-0.5 rounded-sm text-[10px] font-semibold cursor-pointer ${
                                isSelected
                                  ? 'bg-[#F26522] text-white hover:bg-[#D95314]'
                                  : 'bg-[#232E36] text-white hover:bg-[#334155]'
                              }`}
                            >
                              Abrir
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

          {/* Barra expansível "Detalhes da viagem" */}
          <div className="border-t border-[#B8C5D3] bg-[#F4F7FA]">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              className="w-full px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[#1565C0] hover:bg-[#E8EEF5] cursor-pointer text-left"
            >
              {detailsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              Detalhes da viagem
              {selectedViagem && (
                <span className="font-mono text-[#232E36] ml-1">
                  — {selectedViagem.numero} ({selectedViagem.veiculoPlaca} · {selectedViagem.motoristaNome})
                </span>
              )}
            </button>

            {detailsOpen && selectedViagem && (
              <div className="px-3 pb-2.5 pt-1 flex flex-wrap items-center justify-between gap-3 text-[11px] border-t border-[#DCE4EE]">
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  <span><strong>Tipo:</strong> <span className="font-semibold text-[#1565C0]">{getTipoViagem(selectedViagem)}</span></span>
                  <span><strong>Rota:</strong> {selectedViagem.origem} → {selectedViagem.destino}</span>
                  <span><strong>Veículo:</strong> <span className="font-mono">{selectedViagem.veiculoPlaca}</span>{selectedVehicle ? ` (${selectedVehicle.tipoVeiculo} · ${selectedVehicle.modelo})` : ''}</span>
                  <span><strong>Documentos:</strong> <span className="font-mono">{selectedDocs.length}</span> CT-e(s) · <span className="font-mono">{selectedColetas.length}</span> coleta(s)</span>
                  <span><strong>Volumes:</strong> <span className="font-mono">{selectedViagem.volumesTotal}</span></span>
                  <span><strong>Peso:</strong> <span className="font-mono">{formatKg(selectedViagem.pesoTotalKg)}</span></span>
                  <span><strong>Valor Carga:</strong> <span className="font-mono">{formatBRL(selectedViagem.valorCargaTotal)}</span></span>
                  <span><strong>CIOT:</strong> <span className="font-mono">{selectedViagem.ciot || 'Pendente'}</span></span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDocsModalId(selectedViagem.id)}
                    className="text-[#1565C0] font-semibold hover:underline cursor-pointer"
                  >
                    Gerenciar documentos ({selectedDocs.length + selectedColetas.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('viagem')}
                    className="text-[#F26522] font-semibold hover:underline cursor-pointer"
                  >
                    Abrir ficha completa
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 2: VIAGEM (Dados da Viagem + Dados do Fechamento + Relação de Carregamento) */}
      {activeTab === 'viagem' && (
        <div className="bg-[#DCE6F2] text-[#1E293B]">
          {isCreatingDraft ? (
            <NovaViagemClassicForm
              data={data}
              draft={draft}
              onChangeDraft={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
              onNotify={onNotify}
            />
          ) : !selectedViagem ? (
            <div className="m-4 bg-white border border-[#94A8BF] p-8 text-center text-xs text-slate-600">
              Selecione uma viagem na aba <strong>Pesquisar</strong> ou clique em <strong>+ Nova Viagem</strong> para criar uma viagem em elaboração.
            </div>
          ) : (() => {
            const meta = viagemMetaMap[selectedViagem.id] ?? {};
            const tipoAtual = getTipoViagem(selectedViagem);
            const selReceb = getViagemRecebimentoState(selectedViagem, data.conferenciasVolumes);
            const distCalc =
              selectedViagem.kmSaida !== undefined &&
              selectedViagem.kmChegada !== undefined &&
              selectedViagem.kmChegada >= selectedViagem.kmSaida
                ? String(selectedViagem.kmChegada - selectedViagem.kmSaida)
                : '';

            return (
              <div className="divide-y divide-[#B8C5D3]">
                {/* Seção 1: Dados da Viagem */}
                <div className="p-2.5 bg-[#DCE6F2]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold text-[#1565C0] inline-flex items-center gap-1">
                      <ChevronDown className="w-3.5 h-3.5" /> Dados da Viagem
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => setPrintManifesto(selectedViagem)} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#B8C5D3] rounded-sm hover:border-[#F26522] cursor-pointer">
                        <Printer className="w-3 h-3" /> Imprimir MDF-e
                      </button>
                      <button type="button" onClick={() => setDocsModalId(selectedViagem.id)} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1565C0] bg-white border border-[#B8C5D3] rounded-sm hover:border-[#1565C0] cursor-pointer">
                        {selectedViagem.status === 'aberto' ? (
                          <><Layers className="w-3 h-3" /> Incluir / Gerenciar Docs</>
                        ) : (
                          <><Lock className="w-3 h-3 text-amber-700" /> Ver Documentos</>
                        )}
                      </button>
                      {selectedViagem.status === 'aberto' && !selectedStartLock?.locked && (
                        <button type="button" onClick={() => setKmModal({ manifesto: selectedViagem, mode: 'iniciar' })} className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-[#F26522] hover:bg-[#D95314] rounded-sm cursor-pointer">
                          <Truck className="w-3 h-3" /> Despachar Viagem
                        </button>
                      )}
                      {selectedViagem.status === 'aberto' && selectedStartLock?.allDocsFinished && (
                        <span
                          title={selectedStartLock.reason}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-sm"
                        >
                          <Lock className="w-3 h-3" /> Docs concluídos — início bloqueado
                        </span>
                      )}
                      {selectedViagem.status === 'em_viagem' && !selReceb.veiculoRecebido && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReceiveVehicle(selectedViagem)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 rounded-sm cursor-pointer"
                        >
                          <ClipboardCheck className="w-3 h-3" /> Receber Veículo
                        </button>
                      )}
                      {selectedViagem.status === 'em_viagem' && (
                        <button type="button" onClick={() => setKmModal({ manifesto: selectedViagem, mode: 'finalizar' })} className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-sm cursor-pointer">
                          <CheckCircle2 className="w-3 h-3" /> Finalizar Viagem
                        </button>
                      )}
                      {selectedViagem.status === 'encerrado' &&
                        (canEditDelivered ? (
                          <button
                            type="button"
                            onClick={() => setEstornoTripTarget(selectedViagem)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-sm cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" /> Estornar Viagem (Ajustes)
                          </button>
                        ) : (
                          <span
                            title="Somente Admin / Gerência / Proprietário pode estornar viagem finalizada"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-300 rounded-sm"
                          >
                            <Lock className="w-3 h-3" /> Finalizada — estorno restrito
                          </span>
                        ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 text-[11px]">
                    {/* Linha 1 */}
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="w-[150px]">
                        <label className={labelCls}>Número viagem:</label>
                        <input readOnly value={selectedViagem.numero} className={`${compactInputCls} font-mono font-bold bg-[#EEF3F8]`} />
                      </div>
                      <div className="w-[175px]">
                        <label className={labelCls}>Status:</label>
                        {(() => {
                          const idSetSel = new Set(selectedViagem.minutaIds);
                          const hasOpenOccSel =
                            data.ocorrencias.some((o) => idSetSel.has(o.minutaId) && isOcorrenciaAtiva(o.status)) ||
                            data.minutas.some((d) => idSetSel.has(d.id) && d.status === 'ocorrencia');
                          return (
                            <input
                              readOnly
                              value={
                                hasOpenOccSel
                                  ? 'Pendente (Ocorrência)'
                                  : selReceb.stageLabel
                              }
                              className={`${compactInputCls} font-bold bg-[#EEF3F8] ${
                                hasOpenOccSel
                                  ? 'text-amber-800'
                                  : selReceb.stageColorClass
                              }`}
                            />
                          );
                        })()}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 pb-1 text-[11px]">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(meta.transbordo)}
                            onChange={(e) => updateViagemMeta(selectedViagem.id, { transbordo: e.target.checked })}
                            className="accent-[#1565C0]"
                          />
                          Transbordo
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(meta.transbordada)}
                            onChange={(e) => updateViagemMeta(selectedViagem.id, { transbordada: e.target.checked })}
                            className="accent-[#1565C0]"
                          />
                          Transbordada
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(meta.bloqueada)}
                            onChange={(e) => updateViagemMeta(selectedViagem.id, { bloqueada: e.target.checked })}
                            className="accent-[#1565C0]"
                          />
                          Viagem Bloqueada
                        </label>
                      </div>
                    </div>

                    {/* Linha 2 */}
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="w-[150px]">
                        <label className={labelCls}>Tipo de viagem:</label>
                        <select
                          value={tipoAtual}
                          onChange={(e) =>
                            updateViagemMeta(selectedViagem.id, {
                              tipoViagem: e.target.value as TipoViagemOption,
                            })
                          }
                          className={`${compactInputCls} font-semibold text-[#1565C0]`}
                        >
                          {TIPOS_VIAGEM_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                      <div className="w-[190px]">
                        <label className={labelCls}>Viagem Mista:</label>
                        <input
                          value={meta.viagemMista ?? (tipoAtual === 'Mista' ? 'Coleta, Entrega' : '')}
                          onChange={(e) => updateViagemMeta(selectedViagem.id, { viagemMista: e.target.value })}
                          placeholder="Coleta, Entrega"
                          className={compactInputCls}
                        />
                      </div>
                      <div className="w-[160px]">
                        <label className={labelCls}>Linha de viagem:</label>
                        <input
                          value={meta.linha ?? ''}
                          onChange={(e) => updateViagemMeta(selectedViagem.id, { linha: e.target.value })}
                          placeholder="Ex: CAW-MAC"
                          className={compactInputCls}
                        />
                      </div>
                      <div className="flex items-center gap-3 pb-1 text-[11px]">
                        <label className="inline-flex items-center gap-1">
                          <input type="checkbox" readOnly checked={selectedViagem.status === 'aberto'} className="accent-[#1565C0]" />
                          Em elaboração
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(meta.retornoVazio) || tipoAtual === 'Vazia'}
                            onChange={(e) => updateViagemMeta(selectedViagem.id, { retornoVazio: e.target.checked })}
                            className="accent-[#1565C0]"
                          />
                          Retorno vazio
                        </label>
                      </div>
                    </div>

                    {/* Linha 3 */}
                    <div className="grid grid-cols-2 md:grid-cols-12 gap-2">
                      <div className="md:col-span-4">
                        <label className={labelCls}>Filial origem:</label>
                        <input readOnly value={selectedViagem.origem} className={`${compactInputCls} bg-[#EEF3F8]`} />
                      </div>
                      <div className="md:col-span-2">
                        <label className={labelCls}>Previsão de saída:</label>
                        <input
                          readOnly
                          value={`${formatDateBR(selectedViagem.dataSaida)}${meta.prevSaidaHora ? ` ${meta.prevSaidaHora}` : ''}`}
                          className={`${compactInputCls} font-mono bg-[#EEF3F8]`}
                        />
                      </div>
                      <div className="md:col-span-4">
                        <label className={labelCls}>Filial destino:</label>
                        <input readOnly value={selectedViagem.destino} className={`${compactInputCls} bg-[#EEF3F8]`} />
                      </div>
                      <div className="md:col-span-2">
                        <label className={labelCls}>Previsão chegada:</label>
                        <input
                          readOnly
                          value={`${formatDateBR(selectedViagem.previsaoChegada || selectedViagem.dataSaida)}${meta.prevChegadaHora ? ` ${meta.prevChegadaHora}` : ''}`}
                          className={`${compactInputCls} font-mono bg-[#EEF3F8]`}
                        />
                      </div>
                    </div>

                    {/* Linha 4: Veículos */}
                    <div className="grid grid-cols-2 md:grid-cols-12 gap-2">
                      <div className="md:col-span-5">
                        <label className={labelCls}>Veículo Puxador:</label>
                        <input
                          readOnly
                          value={
                            selectedVehicle
                              ? `${selectedViagem.veiculoPlaca} — ${selectedVehicle.tipoVeiculo} ${selectedVehicle.modelo}`
                              : selectedViagem.veiculoPlaca
                          }
                          className={`${compactInputCls} font-mono font-bold bg-[#EEF3F8]`}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className={labelCls}>Placa 2:</label>
                        <input
                          value={meta.placa2 ?? ''}
                          onChange={(e) => updateViagemMeta(selectedViagem.id, { placa2: e.target.value.toUpperCase() })}
                          className={`${compactInputCls} font-mono uppercase`}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className={labelCls}>Placa 3:</label>
                        <input
                          value={meta.placa3 ?? ''}
                          onChange={(e) => updateViagemMeta(selectedViagem.id, { placa3: e.target.value.toUpperCase() })}
                          className={`${compactInputCls} font-mono uppercase`}
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className={labelCls}>Placa 4:</label>
                        <input
                          value={meta.placa4 ?? ''}
                          onChange={(e) => updateViagemMeta(selectedViagem.id, { placa4: e.target.value.toUpperCase() })}
                          className={`${compactInputCls} font-mono uppercase`}
                        />
                      </div>
                    </div>

                    {/* Linha 5: Motorista, Redespachador, Rotas Fixas */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                      <div className="md:col-span-4">
                        <label className={labelCls}>Motorista:</label>
                        <input readOnly value={selectedViagem.motoristaNome} className={`${compactInputCls} uppercase bg-[#EEF3F8]`} />
                      </div>
                      <div className="md:col-span-4">
                        <label className={labelCls}>Redespachador:</label>
                        <input
                          value={meta.redespachador ?? ''}
                          onChange={(e) => updateViagemMeta(selectedViagem.id, { redespachador: e.target.value })}
                          className={compactInputCls}
                        />
                      </div>
                      <div className="md:col-span-4">
                        <label className={labelCls}>Rotas Fixas:</label>
                        <input
                          value={meta.rotasFixas ?? ''}
                          onChange={(e) => updateViagemMeta(selectedViagem.id, { rotasFixas: e.target.value })}
                          placeholder="Todas..."
                          className={compactInputCls}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Seção 2: Dados do Fechamento */}
                <div className="p-2.5 bg-[#DCE6F2]">
                  <div className="text-[11px] font-bold text-[#1565C0] inline-flex items-center gap-1 mb-1">
                    <ChevronDown className="w-3.5 h-3.5" /> Dados do Fechamento:
                  </div>
                  <div className="border-b border-[#B8C5D3] mb-2">
                    <span className="inline-block px-2.5 py-1 text-[10px] font-bold bg-[#FFF5CC] border border-b-0 border-[#D4B85A] rounded-t-sm text-[#232E36]">
                      Dados do fechamento da viagem
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                    <div>
                      <label className={labelCls}>Início Efetivo:</label>
                      <input
                        value={
                          meta.inicioEfetivo ??
                          (selectedViagem.motoristaCienteEm
                            ? formatIsoDateTimeBR(selectedViagem.motoristaCienteEm)
                            : formatDateBR(selectedViagem.dataSaida))
                        }
                        onChange={(e) => updateViagemMeta(selectedViagem.id, { inicioEfetivo: e.target.value })}
                        className={`${compactInputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Chegada Efetiva:</label>
                      <input
                        value={meta.chegadaEfetiva ?? ''}
                        onChange={(e) => updateViagemMeta(selectedViagem.id, { chegadaEfetiva: e.target.value })}
                        placeholder="__/__/____ __:__"
                        className={`${compactInputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Data de Finalização:</label>
                      <input
                        value={
                          meta.dataFinalizacao ??
                          (selectedViagem.status === 'encerrado' ? formatTimestampBR(selectedViagem.updatedAt) : '')
                        }
                        onChange={(e) => updateViagemMeta(selectedViagem.id, { dataFinalizacao: e.target.value })}
                        placeholder="__/__/____ __:__"
                        className={`${compactInputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Distância Considerada (Compra):</label>
                      <input
                        value={meta.distanciaCompra ?? ''}
                        onChange={(e) => updateViagemMeta(selectedViagem.id, { distanciaCompra: e.target.value })}
                        className={`${compactInputCls} font-mono text-right`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Distância Prevista:</label>
                      <input
                        value={meta.distanciaPrevista ?? ''}
                        onChange={(e) => updateViagemMeta(selectedViagem.id, { distanciaPrevista: e.target.value })}
                        className={`${compactInputCls} font-mono text-right`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Distância Percorrida (km):</label>
                      <input
                        readOnly
                        value={distCalc || (selectedViagem.kmSaida ? `Saída: ${selectedViagem.kmSaida}` : '')}
                        className={`${compactInputCls} font-mono font-bold text-right bg-[#EEF3F8]`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Linha Base Cálculo:</label>
                      <input
                        value={meta.linhaBaseCalculo ?? ''}
                        onChange={(e) => updateViagemMeta(selectedViagem.id, { linhaBaseCalculo: e.target.value })}
                        className={compactInputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Distância Considerada (Venda):</label>
                      <input
                        value={meta.distanciaVenda ?? ''}
                        onChange={(e) => updateViagemMeta(selectedViagem.id, { distanciaVenda: e.target.value })}
                        className={`${compactInputCls} font-mono text-right`}
                      />
                    </div>
                  </div>
                </div>

                {/* Seção 2b: Acerto & Resultado Financeiro da Viagem */}
                {(() => {
                  const fin = computeTripFinancials(selectedViagem);
                  const ftRef = fin.alreadyPosted ? fin.freteTerceiroLancado : fin.freteTerceiroInicial;
                  const pedRef = fin.alreadyPosted ? fin.pedagioLancado : 0;
                  const lucro = fin.receitaFrete - ftRef - pedRef - fin.combustivelPlaca;
                  return (
                    <div className="px-2.5 py-2 bg-[#EEF3F8] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="font-bold text-[#0F2C4C] inline-flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5 text-[#F26522]" />
                          Acerto Financeiro:
                        </span>
                        <span>
                          Receita: <strong className="font-mono text-emerald-700">{formatBRL(fin.receitaFrete)}</strong>
                        </span>
                        <span>
                          Frete Terc.: <strong className="font-mono text-slate-800">{formatBRL(ftRef)}</strong>
                        </span>
                        {pedRef > 0 && (
                          <span>
                            Pedágio/Adiant.: <strong className="font-mono text-slate-800">{formatBRL(pedRef)}</strong>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Fuel className="w-3 h-3 text-slate-500" />
                          Combustível ({fin.abastecimentosCount}):{' '}
                          <strong className="font-mono text-red-700">{formatBRL(fin.combustivelPlaca)}</strong>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono font-bold ${
                            lucro >= 0
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-red-100 text-red-900'
                          }`}
                        >
                          Lucro Líq.: {formatBRL(lucro)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {fin.alreadyPosted ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Lançado no Financeiro ({fin.postedCount})
                          </span>
                        ) : selectedViagem.status === 'encerrado' && fin.freteTerceiroInicial > 0 ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const c = await handlePostTripFinanceiro({
                                  manifesto: selectedViagem,
                                  freteTerceiro: fin.freteTerceiroInicial,
                                  pedagioAdiantamento: 0,
                                });
                                await onRefresh();
                                onNotify(
                                  c > 0
                                    ? `Acerto da viagem ${selectedViagem.numero} lançado no Financeiro!`
                                    : 'Nenhum valor pendente para lançamento.',
                                );
                              } catch {
                                onNotify('Erro ao lançar acerto no Financeiro.', 'error');
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-[#F26522] hover:bg-[#D95314] text-white rounded-sm cursor-pointer disabled:opacity-60"
                          >
                            <DollarSign className="w-3 h-3" />
                            Lançar no Financeiro
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-600">
                            Lançado automaticamente ao finalizar
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Seção 3: Relação de Carregamento (TODOS os documentos da viagem: CT-e/Minutas + Coletas) */}
                <div className="bg-[#DCE6F2]">
                  <div className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#B8C5D3]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-[#1565C0] inline-flex items-center gap-1">
                        <ChevronDown className="w-3.5 h-3.5" /> Relação de Carregamento:
                      </span>
                      {selectedViagem.status === 'aberto' ? (
                        <button
                          type="button"
                          onClick={() => setDocsModalId(selectedViagem.id)}
                          title="Incluir ou remover CT-e / Coletas"
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-white border border-[#B8C5D3] rounded-sm text-[#1565C0] hover:bg-blue-50 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Incluir / Gerenciar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDocsModalId(selectedViagem.id)}
                          title="Viagem em trânsito ou encerrada — inclusão de novos documentos bloqueada"
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-amber-50 border border-amber-300 rounded-sm text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          <Lock className="w-3 h-3" /> Ver Documentos (Bloqueado)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintManifesto(selectedViagem)}
                        title="Imprimir Manifesto / MDF-e"
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-white border border-[#B8C5D3] rounded-sm text-[#232E36] hover:bg-slate-50 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" /> Imprimir
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('126')}
                        title="Abrir Rastreamento de Documentos"
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-white border border-[#B8C5D3] rounded-sm text-[#F26522] hover:bg-orange-50 cursor-pointer"
                      >
                        <Search className="w-3 h-3" /> Rastreio (#126)
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <label htmlFor="doc-carregamento-busca" className="text-[10px] font-semibold text-[#334155]">
                        Nr. Documento / NFe / Chave:
                      </label>
                      <input
                        id="doc-carregamento-busca"
                        value={docSearchQuery}
                        onChange={(e) => setDocSearchQuery(e.target.value)}
                        placeholder="Filtrar..."
                        className="w-48 px-2 py-0.5 text-[11px] bg-white border border-[#B8C5D3] rounded-sm focus:outline-none focus:border-[#F26522]"
                      />
                    </div>
                  </div>

                  <div className="bg-white overflow-x-auto min-h-[220px]">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-[#E6EDF5] text-[#232E36] border-b border-[#B8C5D3] sticky top-0">
                        <tr>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Nr.Documento</th>
                          <th className="py-1.5 px-1.5 text-center border-r border-[#C6D1DC] font-semibold w-8">S</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Data</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Notas</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Previsão Entrega</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Status Documento</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Tipo Documento</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Destino</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Remetente</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Origem</th>
                          <th className="py-1.5 px-2 border-r border-[#C6D1DC] font-semibold">Endereço Coleta/Entrega</th>
                          <th className="py-1.5 px-2 font-semibold">Destinatário</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {selectedCarregamentoRows.length === 0 ? (
                          <tr>
                            <td colSpan={12} className="py-10 px-4 text-center text-xs text-slate-500">
                              Nenhum documento ou coleta vinculado a esta viagem ({selectedViagem.veiculoPlaca}).
                              {selectedViagem.status === 'aberto' ? (
                                <div className="mt-2">
                                  <button
                                    type="button"
                                    onClick={() => setDocsModalId(selectedViagem.id)}
                                    className={btnSecondaryCls}
                                  >
                                    <Plus className="w-3.5 h-3.5" /> Incluir CT-e ou Coleta
                                  </button>
                                </div>
                              ) : (
                                <div className="mt-2 inline-flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded">
                                  <Lock className="w-3 h-3" /> Inclusão bloqueada (viagem {selectedViagem.status === 'em_viagem' ? 'em trânsito' : 'encerrada/cancelada'})
                                </div>
                              )}
                            </td>
                          </tr>
                        ) : (
                          selectedCarregamentoRows.map((row, rIdx) => (
                            <tr
                              key={row.key}
                              className={
                                rIdx === 0
                                  ? 'bg-[#0078D7] text-white'
                                  : rIdx % 2 === 1
                                    ? 'bg-[#F8FAFC] hover:bg-[#FFF7F3] text-[#1E293B]'
                                    : 'bg-white hover:bg-[#FFF7F3] text-[#1E293B]'
                              }
                            >
                              <td className="py-1 px-2 font-mono font-bold whitespace-nowrap border-r border-black/5">
                                <span className="inline-flex items-center gap-1">
                                  {row.nrDocumento}
                                  {row.minuta && (
                                    <button
                                      type="button"
                                      onClick={() => setLabelsMinuta(row.minuta!)}
                                      title="Imprimir etiquetas"
                                      className={`p-0.5 rounded hover:bg-black/10 cursor-pointer ${rIdx === 0 ? 'text-white' : 'text-slate-500'}`}
                                    >
                                      <Tag className="w-3 h-3" />
                                    </button>
                                  )}
                                </span>
                              </td>
                              <td className="py-1 px-1.5 text-center border-r border-black/5">
                                <span className="inline-flex items-center justify-center bg-white/95 rounded p-0.5">
                                  {row.statusIcon === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                                  {row.statusIcon === 'transit' && <Truck className="w-3.5 h-3.5 text-[#DC2626]" />}
                                  {row.statusIcon === 'warn' && <AlertCircle className="w-3.5 h-3.5 text-amber-500" />}
                                  {row.statusIcon === 'cancel' && <Ban className="w-3.5 h-3.5 text-red-600" />}
                                  {row.statusIcon === 'pending' && <Package className="w-3.5 h-3.5 text-[#1565C0]" />}
                                </span>
                              </td>
                              <td className="py-1 px-2 font-mono whitespace-nowrap border-r border-black/5">
                                {row.dataDoc}
                              </td>
                              <td className="py-1 px-2 font-mono max-w-[140px] truncate border-r border-black/5" title={row.notas}>
                                {row.notas}
                              </td>
                              <td className="py-1 px-2 font-mono whitespace-nowrap border-r border-black/5">
                                {row.previsaoEntrega}
                              </td>
                              <td
                                className={`py-1 px-2 font-semibold whitespace-nowrap border-r border-black/5 ${
                                  rIdx === 0 ? 'text-white' : row.statusColor
                                }`}
                                title={row.ocorrenciaTexto}
                              >
                                {row.statusLabel}
                                {row.ocorrenciaTexto && (
                                  <span className={`ml-1 text-[9px] font-bold ${rIdx === 0 ? 'text-amber-200' : 'text-red-600'}`}>
                                    ({row.ocorrenciaTexto})
                                  </span>
                                )}
                              </td>
                              <td className="py-1 px-2 whitespace-nowrap border-r border-black/5 font-medium">
                                {row.tipoDocumento}
                              </td>
                              <td className="py-1 px-2 whitespace-nowrap max-w-[140px] truncate border-r border-black/5" title={row.destino}>
                                {row.destino}
                              </td>
                              <td className="py-1 px-2 whitespace-nowrap max-w-[160px] truncate border-r border-black/5" title={row.remetente}>
                                {row.remetente}
                              </td>
                              <td className="py-1 px-2 whitespace-nowrap max-w-[130px] truncate border-r border-black/5" title={row.origem}>
                                {row.origem}
                              </td>
                              <td className="py-1 px-2 whitespace-nowrap max-w-[170px] truncate border-r border-black/5" title={row.endereco}>
                                {row.endereco}
                              </td>
                              <td className="py-1 px-2 whitespace-nowrap max-w-[160px] truncate" title={row.destinatario}>
                                {row.destinatario}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Barra de totais igual ao rodapé da Relação de Carregamento */}
                  <div className="px-3 py-1.5 bg-[#E6EDF5] border-t border-[#B8C5D3] flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-[#232E36] font-mono">
                    <span><strong className="font-sans">Docs Ativos:</strong> {carregamentoTotals.docsAtivos}</span>
                    <span><strong className="font-sans">Docs:</strong> {carregamentoTotals.docsTotal}</span>
                    <span><strong className="font-sans">NFs:</strong> {carregamentoTotals.qtdNfs}</span>
                    <span><strong className="font-sans">Volumes:</strong> {carregamentoTotals.volumes}</span>
                    <span><strong className="font-sans">Peso:</strong> {formatKg(carregamentoTotals.peso)}</span>
                    <span><strong className="font-sans">Peso Cubado:</strong> {carregamentoTotals.pesoCubado.toFixed(2).replace('.', ',')}</span>
                    <span><strong className="font-sans">Total Mercadorias:</strong> {formatBRL(carregamentoTotals.valorMercadorias)}</span>
                    <span><strong className="font-sans">Total Frete:</strong> {formatBRL(carregamentoTotals.totalFrete)}</span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ABA 3: AUDITORIA */}
      {activeTab === 'auditoria' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded p-4 text-xs space-y-3">
            <h2 className="font-bold text-[#232E36] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#1565C0]" />
              Registro de Auditoria — {selectedViagem?.numero ?? 'Nenhuma selecionada'}
            </h2>
            {!selectedViagem ? (
              <p className="text-slate-500">Selecione uma viagem na aba Pesquisar.</p>
            ) : (
              <div className="divide-y divide-[#EEF1F4] border border-[#E2E8F0] rounded">
                <div className="p-3 flex justify-between">
                  <span><strong>Inclusão da viagem</strong> por <span className="font-mono">{shortOperator}</span></span>
                  <span className="font-mono text-slate-500">{formatTimestampBR(selectedViagem.createdAt)}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span><strong>Última alteração</strong> por <span className="font-mono">{shortOperator}</span> (Status: {getViagemRecebimentoState(selectedViagem, data.conferenciasVolumes).stageLabel})</span>
                  <span className="font-mono text-slate-500">{formatTimestampBR(selectedViagem.updatedAt)}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span><strong>Data programada de saída</strong> ({selectedViagem.origem} → {selectedViagem.destino})</span>
                  <span className="font-mono text-slate-500">{formatDateBR(selectedViagem.dataSaida)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 4: SERVIÇOS (abastecimentos e manutenções da placa da viagem) */}
      {activeTab === 'servicos' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="font-bold text-[#232E36] inline-flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-[#F26522]" />
                Serviços & Despesas da Placa {selectedViagem?.veiculoPlaca ?? '—'}
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => onNavigate('438')} className="text-[#1565C0] font-semibold hover:underline cursor-pointer">
                  Abastecimentos (#438)
                </button>
                <button type="button" onClick={() => onNavigate('439')} className="text-[#1565C0] font-semibold hover:underline cursor-pointer">
                  Manutenção (#439)
                </button>
              </div>
            </div>
            {selectedServices.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Nenhuma despesa ou serviço registrado para esta placa.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-[#232E36] text-white text-[11px]">
                  <tr>
                    <th className="py-2 px-3">Data</th>
                    <th className="py-2 px-3">Tipo</th>
                    <th className="py-2 px-3">Descrição</th>
                    <th className="py-2 px-3 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {selectedServices.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 px-3 font-mono">{formatDateBR(s.data)}</td>
                      <td className="py-2 px-3 font-semibold">{s.tipo}</td>
                      <td className="py-2 px-3 text-slate-600">{s.detalhe}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-[#F26522]">{formatBRL(s.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ABA 5: ANEXOS */}
      {activeTab === 'anexos' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded p-4 space-y-3 text-xs">
            <h2 className="font-bold text-[#232E36] flex items-center gap-1.5">
              <Paperclip className="w-4 h-4 text-[#1565C0]" />
              Impressões e Anexos — {selectedViagem?.numero ?? '—'}
            </h2>
            {!selectedViagem ? (
              <p className="text-slate-500">Selecione uma viagem na aba Pesquisar.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setPrintManifesto(selectedViagem)} className={btnPrimaryCls}>
                  <Printer className="w-3.5 h-3.5" />
                  DAMDFE / Manifesto {selectedViagem.numero}
                </button>
                {selectedDocs.map((min) => (
                  <button
                    key={min.id}
                    type="button"
                    onClick={() => setLabelsMinuta(min)}
                    className={btnSecondaryCls}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Etiquetas {min.numero}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 6: CIOT FROTA PRÓPRIA */}
      {activeTab === 'ciot' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] font-bold text-xs text-[#232E36]">
              Controle de CIOT — Frota Própria / Terceiro
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-[#232E36] text-white text-[11px]">
                <tr>
                  <th className="py-2 px-3">Viagem</th>
                  <th className="py-2 px-3">Placa</th>
                  <th className="py-2 px-3">Motorista</th>
                  <th className="py-2 px-3">CIOT</th>
                  <th className="py-2 px-3 text-right">Frete Terceiro</th>
                  <th className="py-2 px-3">Situação SMP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredViagens.map((m) => (
                  <tr
                    key={m.id}
                    title="Clique para abrir os documentos desta viagem"
                    onClick={() => {
                      setSelectedId(m.id);
                      setDocsModalId(m.id);
                    }}
                    className="cursor-pointer hover:bg-[#FFF7F3]"
                  >
                    <td className="py-2 px-3 font-mono font-bold text-[#1565C0]">{m.numero}</td>
                    <td className="py-2 px-3 font-mono">{m.veiculoPlaca}</td>
                    <td className="py-2 px-3">{m.motoristaNome}</td>
                    <td className="py-2 px-3 font-mono">{m.ciot || 'Não informado'}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatBRL(m.freteTerceiro ?? 0)}</td>
                    <td className="py-2 px-3 inline-flex items-center gap-1.5">
                      {renderSmpIcon(deriveSmpStatus(m))}
                      {m.ciot ? 'Aprovada' : 'Pendente'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA 7: DOCUMENTOS AGRUPADOS */}
      {activeTab === 'documentos' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="font-bold text-[#232E36] inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#1565C0]" />
                Documentos Agrupados na Viagem {selectedViagem?.numero ?? '—'} ({selectedDocs.length})
              </span>
              <button
                type="button"
                onClick={() => onNavigate('126')}
                className="text-[#F26522] font-semibold hover:underline cursor-pointer"
              >
                Abrir Rastreamento (#126)
              </button>
            </div>
            {selectedDocs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Nenhuma minuta/CT-e vinculado a esta viagem.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-[#232E36] text-white text-[11px]">
                  <tr>
                    <th className="py-2 px-3">Minuta</th>
                    <th className="py-2 px-3">NF-e</th>
                    <th className="py-2 px-3">Destinatário</th>
                    <th className="py-2 px-3">Destino</th>
                    <th className="py-2 px-3 text-right">Vol.</th>
                    <th className="py-2 px-3 text-right">Peso</th>
                    <th className="py-2 px-3 text-right">Valor NF</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Baixa / Ocorrência</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {selectedDocs.map((min) => {
                    const occ = data.ocorrencias.find((o) => o.minutaId === min.id);
                    return (
                      <tr key={min.id}>
                        <td className="py-2 px-3 font-mono font-bold text-[#1565C0]">{min.numero}</td>
                        <td className="py-2 px-3 font-mono">{min.numeroNfe ? min.numeroNfe.slice(-9) : '—'}</td>
                        <td className="py-2 px-3">{min.destinatario}</td>
                        <td className="py-2 px-3">{min.destino}</td>
                        <td className="py-2 px-3 text-right font-mono">{min.volumes}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatKg(min.pesoKg)}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatBRL(min.valorNota)}</td>
                        <td className={`py-2 px-3 font-semibold ${MINUTA_STATUS_META[min.status].colorClass}`}>
                          {MINUTA_STATUS_META[min.status].label}
                        </td>
                        <td className="py-2 px-3 max-w-[230px]">
                          {min.status === 'entregue' && (
                            <div className="text-[11px] font-semibold text-emerald-800 truncate" title={`${min.recebedorNome || 'Confirmada'} (${formatDateBR(min.dataEntrega)})`}>
                              Baixa: {min.recebedorNome || 'Confirmada'} · {formatDateBR(min.dataEntrega)}
                            </div>
                          )}
                          {occ && (
                            <div className="text-[11px] font-semibold text-red-700 truncate" title={`${occ.codigo} — ${occ.motivo}: ${occ.descricao}`}>
                              Ocor. {occ.codigo}: {occ.motivo}
                            </div>
                          )}
                          {min.status !== 'entregue' && !occ && (
                            <span className="text-[11px] text-slate-500">
                              {min.status === 'saiu_entrega' ? 'A caminho' : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Novas abas clássicas */}
      {activeTab === 'carregamento' && (
        <CarregamentoTab
          viagem={selectedViagem}
          vehicle={selectedVehicle}
          docs={selectedDocs}
          coletas={selectedColetas}
          conferencias={data.conferenciasVolumes}
          onOpenDocsModal={() => selectedViagem && setDocsModalId(selectedViagem.id)}
          onNavigate={onNavigate}
        />
      )}

      {activeTab === 'plano_riscos' && (
        <PlanoRiscosTab
          viagem={selectedViagem}
          extra={selectedViagem ? extrasMap[selectedViagem.id] ?? {} : {}}
          defaultSeguradora={data.workspace?.seguradoraPadrao}
          defaultApolice={data.workspace?.apolicePadrao}
          onSave={(patch) =>
            selectedViagem &&
            updateExtra(selectedViagem.id, patch, 'Plano de riscos salvo.')
          }
        />
      )}

      {activeTab === 'checklist' && (
        <ChecklistTab
          viagem={selectedViagem}
          extra={selectedViagem ? extrasMap[selectedViagem.id] ?? {} : {}}
          operatorName={operatorName}
          onSave={(patch) =>
            selectedViagem &&
            updateExtra(selectedViagem.id, patch, 'Check-list salvo.')
          }
        />
      )}

      {activeTab === 'recursos' && (
        <RecursosTab
          viagem={selectedViagem}
          vehicle={selectedVehicle}
          placa2={selectedViagem ? viagemMetaMap[selectedViagem.id]?.placa2 : undefined}
          placa3={selectedViagem ? viagemMetaMap[selectedViagem.id]?.placa3 : undefined}
          placa4={selectedViagem ? viagemMetaMap[selectedViagem.id]?.placa4 : undefined}
          extra={selectedViagem ? extrasMap[selectedViagem.id] ?? {} : {}}
          data={data}
          onSave={(patch) =>
            selectedViagem &&
            updateExtra(selectedViagem.id, patch, 'Recursos da viagem salvos.')
          }
          onNavigate={onNavigate}
        />
      )}

      {activeTab === 'contratos_frete' && (
        <ContratosFreteTab
          viagem={selectedViagem}
          extra={selectedViagem ? extrasMap[selectedViagem.id] ?? {} : {}}
          onSave={(patch) =>
            selectedViagem &&
            updateExtra(selectedViagem.id, patch, 'Dados do contrato de frete salvos.')
          }
          onUpdateCiotFrete={handleUpdateCiotFrete}
          onNavigate={onNavigate}
        />
      )}

      {activeTab === 'detalhes' && (
        <DetalhesTab
          viagem={selectedViagem}
          extra={selectedViagem ? extrasMap[selectedViagem.id] ?? {} : {}}
          onSave={(patch) =>
            selectedViagem &&
            updateExtra(selectedViagem.id, patch, 'Detalhes da viagem salvos.')
          }
        />
      )}

      {activeTab === 'campo_cliente' && (
        <CampoClienteTab
          viagem={selectedViagem}
          extra={selectedViagem ? extrasMap[selectedViagem.id] ?? {} : {}}
          onSave={(patch) =>
            selectedViagem &&
            updateExtra(selectedViagem.id, patch, 'Campos do cliente salvos.')
          }
        />
      )}

      {/* Rodapé de Legenda Clássico (12 itens fiéis ao print) */}
      <div className="bg-[#DCE6F2] border-t border-[#94A8BF] px-2.5 py-1.5 text-[10px] text-[#1E293B]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <FileEdit className="w-3.5 h-3.5 text-[#1565C0]" /> Elaboração
          </span>
          <span className="inline-flex items-center gap-1">
            <FilePlus2 className="w-3.5 h-3.5 text-[#0284C7]" /> Elab. na Filial
          </span>
          <span className="inline-flex items-center gap-1">
            <Puzzle className="w-3.5 h-3.5 text-[#0D9488]" /> Pré-Viagem
          </span>
          <span className="inline-flex items-center gap-1">
            <Truck className="w-3.5 h-3.5 text-[#DC2626]" /> Em Trânsito
          </span>
          <span className="inline-flex items-center gap-1">
            <Ban className="w-3.5 h-3.5 text-[#B91C1C]" /> Cancelada
          </span>
          <span className="inline-flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" /> Pendente
          </span>
          <span className="inline-flex items-center gap-1">
            <Hourglass className="w-3.5 h-3.5 text-[#C2410C]" /> Ag. Finalização
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" /> Finalizada
          </span>
          <span className="inline-flex items-center gap-1">
            <GitFork className="w-3.5 h-3.5 text-[#DC2626]" /> Finaliz. por Transbordo
          </span>
          <span className="inline-flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C]" /> Finaliz. com Restrição
          </span>
          <span className="inline-flex items-center gap-1">
            <Lock className="w-3.5 h-3.5 text-[#CA8A04]" /> Bloqueada
          </span>
          <span className="inline-flex items-center gap-1">
            <Globe className="w-3.5 h-3.5 text-[#0284C7]" /> Ag.Sefaz
          </span>
          <span className="ml-auto font-mono text-slate-600">
            Exibindo {filteredViagens.length} de {data.manifestos.length} viagem(ns)
          </span>
        </div>
      </div>

      <ManifestoPrintModal
        open={Boolean(printManifesto)}
        manifesto={printManifesto}
        minutas={data.minutas}
        workspace={data.workspace}
        onClose={() => setPrintManifesto(null)}
      />

      <VolumeLabelsModal
        open={Boolean(labelsMinuta)}
        minuta={labelsMinuta}
        workspace={data.workspace}
        onClose={() => setLabelsMinuta(null)}
      />

      <TripDocumentsModal
        open={Boolean(docsModalManifesto)}
        manifesto={docsModalManifesto}
        minutas={data.minutas}
        coletas={data.coletas}
        ocorrencias={data.ocorrencias}
        conferenciasVolumes={data.conferenciasVolumes}
        vehicle={
          docsModalManifesto
            ? data.vehicles.find(
                (v) =>
                  v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
                  docsModalManifesto.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
              ) ?? null
            : null
        }
        onClose={() => setDocsModalId(null)}
        onPrintManifesto={(m) => setPrintManifesto(m)}
        onPrintLabels={(min) => setLabelsMinuta(min)}
        onReceiveVehicle={handleReceiveVehicle}
        onReceiveDocument={handleReceiveDoc}
        onAddDocument={handleAddDocToTrip}
        onRemoveDocument={handleRemoveDocFromTrip}
        onAddColeta={handleAddColetaToTrip}
        onRemoveColeta={handleRemoveColetaFromTrip}
        canEditDelivered={canEditDelivered}
        onStartTrip={(m) => {
          const lock = getManifestoStartLock(m, data.minutas);
          if (lock.locked) {
            onNotify(lock.reason, 'error');
            return;
          }
          setDocsModalId(null);
          setKmModal({ manifesto: m, mode: 'iniciar' });
        }}
        onFinishTrip={(m) => {
          setDocsModalId(null);
          setKmModal({ manifesto: m, mode: 'finalizar' });
        }}
        onEstornarTrip={(m) => {
          setDocsModalId(null);
          setEstornoTripTarget(m);
        }}
        onOpenDetails={(m) => {
          setSelectedId(m.id);
          setDocsModalId(null);
          setActiveTab('viagem');
        }}
      />

      <EstornarViagemModal
        open={Boolean(estornoTripTarget)}
        manifesto={estornoTripTarget}
        busy={busy}
        onClose={() => setEstornoTripTarget(null)}
        onConfirm={handleConfirmEstornoViagem}
      />

      <ModalShell
        open={Boolean(cancelViagemTarget)}
        title={cancelViagemTarget ? `Cancelar Viagem ${cancelViagemTarget.numero}` : 'Cancelar Viagem'}
        onClose={() => setCancelViagemTarget(null)}
        maxWidth="max-w-sm"
      >
        {cancelViagemTarget && (
          <div className="space-y-3 text-xs text-slate-700">
            <p>
              Confirma o cancelamento da viagem{' '}
              <strong className="font-mono">{cancelViagemTarget.numero}</strong> ({cancelViagemTarget.veiculoPlaca} — {cancelViagemTarget.motoristaNome})?
            </p>
            <p className="text-[11px] text-slate-500">
              Somente viagens sem documentos vinculados, sem ocorrências em viagem e que ainda não saíram em trânsito podem ser canceladas.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setCancelViagemTarget(null)}
                className={btnSecondaryCls}
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmCancelViagem()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-sm disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Cancelando...' : 'Confirmar Cancelamento'}
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      <TripKmModal
        open={Boolean(kmModal)}
        mode={kmModal?.mode ?? 'iniciar'}
        manifesto={kmModal?.manifesto ?? null}
        vehicle={
          kmModal
            ? data.vehicles.find(
                (v) =>
                  v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
                  kmModal.manifesto.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
              ) ?? null
            : null
        }
        pendingDocs={
          kmModal && kmModal.mode === 'finalizar'
            ? (() => {
                const m = kmModal.manifesto;
                const rState = getViagemRecebimentoState(m, data.conferenciasVolumes);
                const idSet = new Set(m.minutaIds ?? []);
                return data.minutas
                  .filter((d) => idSet.has(d.id))
                  .map((d) => ({
                    doc: d,
                    stage: getDocRecebimentoStage(d, m, rState),
                  }))
                  .filter(
                    (x): x is { doc: Minuta; stage: 'aguardando_recebimento' | 'em_recebimento' } =>
                      x.stage === 'aguardando_recebimento' || x.stage === 'em_recebimento',
                  )
                  .map((x) => ({
                    id: x.doc.id,
                    numero: x.doc.numero,
                    destinatario: x.doc.destinatario,
                    stageLabel: DOC_RECEBIMENTO_META[x.stage].label,
                  }));
              })()
            : []
        }
        financialSummary={
          kmModal && kmModal.mode === 'finalizar'
            ? computeTripFinancials(kmModal.manifesto)
            : null
        }
        busy={busy}
        onClose={() => setKmModal(null)}
        onConfirm={handleConfirmKm}
      />
    </div>
  );
}
