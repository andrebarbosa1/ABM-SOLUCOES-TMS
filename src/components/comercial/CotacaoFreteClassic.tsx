import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCheck,
  Clock,
  Eraser,
  FileEdit,
  FileSpreadsheet,
  FileText,
  Lock,
  Minus,
  Navigation,
  Plus,
  Printer,
  Search,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import {
  createColetaFromCotacao,
  createRecord,
  deleteRecord,
  updateRecord,
} from '../../lib/tmsService';
import {
  APPROVAL_CHANNEL_LABEL,
  addDaysISO,
  calculateFreight,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatCpfOrCnpj,
  formatDateBR,
  formatKg,
  formatTimestampBR,
  generateApprovalToken,
  lookupPartyByDocument,
  nextCotacaoNumero,
  todayISO,
} from '../../lib/tmsUtils';
import {
  Client,
  Cotacao,
  CotacaoApprovalChannel,
  CotacaoStatus,
  MinutaPrefill,
  ModalType,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import { CotacaoApprovalModal } from '../CotacaoApprovalModal';
import { resolveFilialFields, useFilial } from '../FilialContext';
import { RouteMapModal } from '../maps/RouteMapModal';

type OuterTab = 'pesquisar' | 'cotacao' | 'itens' | 'observacoes' | 'auditoria';
type CalcSubTab = 'valor' | 'componentes' | 'notificacoes' | 'combinado';

interface CotacaoClassicMeta {
  filialCotacao?: string;
  simulacao?: boolean;
  canalAtendimento?: string;
  dataValidade?: string;
  tipoServicoFrete?: string;
  tomadorTipo?: 'cliente' | 'potencial';
  clienteDoc?: string;
  contato?: string;
  contatoComplemento?: string;
  enderecoTomador?: string;
  agenteVendas?: string;
  remetenteNome?: string;
  remetenteEndereco?: string;
  destinatarioNome?: string;
  destinatarioEndereco?: string;
  recebedorNome?: string;
  recebedorEndereco?: string;
  trajeto?: string;
  filialEntrega?: string;
  volumes?: string;
  umPeso?: string;
  quantidade?: string;
  umQuantidade?: string;
  valorPrimeiroPercurso?: string;
  categoriaVeiculo?: string;
  valorPedagio?: string;
  isentoIe?: boolean;
  cargaPerigosa?: boolean;
  usarCubagem?: boolean;
  descontoExcedido?: boolean;
  freteCombinado?: boolean;
  variasNaturezas?: boolean;
  fobDirigido?: boolean;
  contrato?: string;
  negociacao?: string;
  produto?: string;
  natureza?: string;
  tipoVeiculo?: string;
  subtipoVeiculo?: string;
  tabelaPrecoId?: string;
  operacao?: string;
  itens?: Array<{ id: string; descricao: string; qtd: string; peso: string; valor: string }>;
}

const META_PREFIX = 'tms_cotacao_meta_';

function loadMetaMap(uid: string): Record<string, CotacaoClassicMeta> {
  try {
    const raw = window.localStorage.getItem(`${META_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as Record<string, CotacaoClassicMeta>) : {};
  } catch {
    return {};
  }
}

function saveMetaMap(uid: string, map: Record<string, CotacaoClassicMeta>) {
  try {
    window.localStorage.setItem(`${META_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

const labelCls = 'block text-[10px] font-medium text-[#1E3A5F] mb-0.5 leading-tight';
const fieldCls =
  'w-full h-[22px] px-1.5 text-[11px] bg-white border border-[#94A8BF] rounded-[2px] text-[#0F172A] focus:outline-none focus:border-[#0078D7]';
const clearBtnCls =
  'px-1 border border-l-0 border-[#94A8BF] bg-[#E8EEF5] hover:bg-red-50 text-[#1565C0] hover:text-red-600 rounded-r-[2px] cursor-pointer flex items-center shrink-0';

const STATUS_LEGEND: Array<{ key: CotacaoStatus; label: string; color: string }> = [
  { key: 'rascunho', label: 'Em elaboração', color: 'text-[#1565C0]' },
  { key: 'em_analise', label: 'Em aprovação', color: 'text-[#B45309]' },
  { key: 'aprovada', label: 'Aprovada', color: 'text-[#15803D]' },
  { key: 'recusada', label: 'Reprovada', color: 'text-[#DC2626]' },
  { key: 'perdida', label: 'Cancelada', color: 'text-[#B91C1C]' },
  { key: 'convertida', label: 'Finalizada', color: 'text-[#15803D]' },
  { key: 'coleta_gerada', label: 'Coleta Vinculada', color: 'text-[#0284C7]' },
  { key: 'enviada', label: 'Enviada', color: 'text-[#475569]' },
];

function statusLabel(st: CotacaoStatus): string {
  return STATUS_LEGEND.find((s) => s.key === st)?.label ?? st;
}

function StatusIcon({ status }: { status: CotacaoStatus }) {
  switch (status) {
    case 'rascunho':
      return <FileEdit className="w-3.5 h-3.5 text-[#1565C0]" />;
    case 'em_analise':
      return <UserCheck className="w-3.5 h-3.5 text-[#B45309]" />;
    case 'aprovada':
      return <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />;
    case 'coleta_gerada':
      return <ClipboardCheck className="w-3.5 h-3.5 text-[#0284C7]" />;
    case 'convertida':
      return <CheckCircle2 className="w-3.5 h-3.5 text-[#166534]" />;
    case 'recusada':
      return <Ban className="w-3.5 h-3.5 text-[#DC2626]" />;
    case 'perdida':
      return <X className="w-3.5 h-3.5 text-[#B91C1C]" />;
    default:
      return <Clock className="w-3.5 h-3.5 text-[#475569]" />;
  }
}

const DEFAULT_CONTRATO = 'CT-PADRAO-001';
const DEFAULT_NEGOCIACAO = 'NEG-TABELA-PADRAO';

function onlyDigits(v?: string): string {
  return (v ?? '').replace(/\D/g, '');
}

function resolveContractDefaults(
  data: TmsDataState,
  cli?: Client | null,
): { contrato: string; negociacao: string } {
  const defaultTabNome = data.tabelas[0]?.nome?.trim();
  const docDigits = onlyDigits(cli?.documento);
  const contrato = docDigits
    ? `CT-${docDigits.slice(-6).padStart(4, '0')}`
    : DEFAULT_CONTRATO;
  const negociacao =
    cli?.condicaoPagamento?.trim() || defaultTabNome || DEFAULT_NEGOCIACAO;
  return { contrato, negociacao };
}

function buildEmptyForm(data: TmsDataState): CotacaoClassicMeta & {
  origem: string;
  destino: string;
  clienteId: string;
  clienteNome: string;
  clienteDoc: string;
  clienteTelefone: string;
  clienteEmail: string;
  pesoKg: string;
  cubagemM3: string;
  valorNota: string;
  valorFrete: string;
  prazoDias: string;
  modal: ModalType;
  observacoes: string;
} {
  const defaultFilial = data.workspace?.city
    ? `${data.workspace.city}${data.workspace.state ? ` - ${data.workspace.state}` : ''}`
    : data.workspace?.companyName || 'Matriz';
  const contractDefaults = resolveContractDefaults(data);
  return {
    filialCotacao: defaultFilial,
    simulacao: false,
    canalAtendimento: 'Telefone',
    dataValidade: addDaysISO(10),
    tipoServicoFrete: 'Normal',
    tomadorTipo: 'cliente',
    contato: '',
    contatoComplemento: '',
    clienteId: '',
    clienteNome: '',
    clienteDoc: '',
    clienteTelefone: '',
    clienteEmail: '',
    enderecoTomador: '',
    agenteVendas: '',
    remetenteNome: '',
    remetenteEndereco: '',
    destinatarioNome: '',
    destinatarioEndereco: '',
    recebedorNome: '',
    recebedorEndereco: '',
    origem: '',
    destino: '',
    trajeto: '',
    filialEntrega: '',
    valorNota: '0',
    volumes: '1',
    pesoKg: '0',
    umPeso: 'KG',
    cubagemM3: '0',
    quantidade: '1',
    umQuantidade: 'UN',
    valorPrimeiroPercurso: '0',
    categoriaVeiculo: '',
    valorPedagio: '0',
    isentoIe: false,
    cargaPerigosa: false,
    usarCubagem: false,
    descontoExcedido: false,
    freteCombinado: false,
    variasNaturezas: false,
    fobDirigido: false,
    contrato: contractDefaults.contrato,
    negociacao: contractDefaults.negociacao,
    produto: '',
    natureza: '',
    tipoVeiculo: '',
    subtipoVeiculo: '',
    tabelaPrecoId: '',
    operacao: '',
    valorFrete: '0',
    prazoDias: '3',
    modal: 'rodoviario',
    observacoes: '',
    itens: [],
  };
}

export function CotacaoFreteClassic({
  uid,
  data,
  initialMode = 'pesquisar',
  onRefresh,
  onNotify,
  onConvertToMinuta,
  onNavigate,
}: {
  uid: string;
  data: TmsDataState;
  initialMode?: 'pesquisar' | 'nova';
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onConvertToMinuta: (prefill: MinutaPrefill) => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const { filiais: ctxFiliais, activeFilial } = useFilial();
  const [metaMap, setMetaMap] = useState<Record<string, CotacaoClassicMeta>>(() => loadMetaMap(uid));
  const [outerTab, setOuterTab] = useState<OuterTab>(initialMode === 'nova' ? 'cotacao' : 'pesquisar');
  const [isEditingNew, setIsEditingNew] = useState(initialMode === 'nova');
  const [selectedId, setSelectedId] = useState<string | null>(data.cotacoes[0]?.id ?? null);
  const [calcSubTab, setCalcSubTab] = useState<CalcSubTab>('valor');
  const [tomadorTab, setTomadorTab] = useState<'cliente' | 'potencial'>('cliente');
  const [partTab, setPartTab] = useState<0 | 1 | 2>(0);
  const [busy, setBusy] = useState(false);
  const [lookingUpDoc, setLookingUpDoc] = useState(false);

  // Form state (used for new OR editing selected cotação)
  const [form, setForm] = useState(() => buildEmptyForm(data));
  const [selectedOptionKey, setSelectedOptionKey] = useState<string>('rodo_padrao');

  // Search filters (Pesquisar tab)
  const [fPagador, setFPagador] = useState('');
  const [fFilialInc, setFFilialInc] = useState('');
  const [fNumero, setFNumero] = useState('');
  const [fRemetente, setFRemetente] = useState('');
  const [fDestinatario, setFDestinatario] = useState('');
  const [fDataDe, setFDataDe] = useState('');
  const [fDataAte, setFDataAte] = useState('');
  const [fFilialCot, setFFilialCot] = useState('');
  const [fCanal, setFCanal] = useState('');
  const [fValDe, setFValDe] = useState('');
  const [fValAte, setFValAte] = useState('');
  const [fMunOrigem, setFMunOrigem] = useState('');
  const [fMunDestino, setFMunDestino] = useState('');
  const [fTipoData, setFTipoData] = useState<'data_hora' | 'apenas_data'>('apenas_data');
  const [fTipoCot, setFTipoCot] = useState<'todos' | 'cotacao' | 'simulacao'>('todos');
  const [fSoCombinado, setFSoCombinado] = useState(false);
  const [fStatuses, setFStatuses] = useState<CotacaoStatus[]>([]);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);

  // Approval modal state
  const [approvalCotacao, setApprovalCotacao] = useState<Cotacao | null>(null);
  const [creatingColeta, setCreatingColeta] = useState(false);
  const [routeModalOpen, setRouteModalOpen] = useState(false);

  // Item add inputs
  const [itemDesc, setItemDesc] = useState('');
  const [itemQtd, setItemQtd] = useState('1');
  const [itemPeso, setItemPeso] = useState('0');
  const [itemValor, setItemValor] = useState('0');

  useEffect(() => {
    let active = true;
    void loadWorkspaceKv<Record<string, CotacaoClassicMeta>>(
      uid,
      'cotacao_meta',
      {},
      `${META_PREFIX}${uid}`,
    ).then((cloud) => {
      if (active && cloud && typeof cloud === 'object') {
        setMetaMap(cloud);
      }
    });
    return () => {
      active = false;
    };
  }, [uid]);

  const updateMetaLocal = (id: string, patch: CotacaoClassicMeta) => {
    setMetaMap((prev) => {
      const next = { ...prev, [id]: { ...(prev[id] ?? {}), ...patch } };
      saveMetaMap(uid, next);
      void saveWorkspaceKv(uid, 'cotacao_meta', next, `${META_PREFIX}${uid}`);
      return next;
    });
  };

  // Load selected cotação into form when switching selection outside "new" mode
  const loadCotacaoIntoForm = (c: Cotacao) => {
    const m = metaMap[c.id] ?? {};
    const matchedCli =
      data.clients.find((cl) => c.clienteId && cl.id === c.clienteId) ??
      data.clients.find(
        (cl) => cl.razaoSocial.trim().toLowerCase() === c.clienteNome.trim().toLowerCase(),
      ) ??
      null;
    const base = buildEmptyForm(data);
    const cliDefaults = resolveContractDefaults(data, matchedCli);
    const savedDoc = m.clienteDoc || matchedCli?.documento || '';
    setForm({
      ...base,
      ...m,
      clienteId: c.clienteId ?? '',
      clienteNome: c.clienteNome,
      clienteDoc: savedDoc ? formatCpfOrCnpj(savedDoc) : '',
      clienteTelefone: c.clienteTelefone ?? '',
      clienteEmail: c.clienteEmail ?? '',
      enderecoTomador: m.enderecoTomador ?? c.enderecoColeta ?? '',
      contrato: m.contrato?.trim() || cliDefaults.contrato,
      negociacao: m.negociacao?.trim() || cliDefaults.negociacao,
      origem: c.origem,
      destino: c.destino,
      pesoKg: String(c.pesoKg ?? 0),
      cubagemM3: String(c.cubagemM3 ?? 0),
      valorNota: String(c.valorNota ?? 0),
      valorFrete: String(c.valorFrete ?? 0),
      prazoDias: String(c.prazoDias ?? 3),
      modal: c.modal,
      observacoes: c.observacoes ?? '',
    });
    setTomadorTab(m.tomadorTipo ?? 'cliente');
  };

  useEffect(() => {
    if (!isEditingNew && selectedId) {
      const c = data.cotacoes.find((x) => x.id === selectedId);
      if (c) loadCotacaoIntoForm(c);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const startNewCotacao = () => {
    setForm(buildEmptyForm(data));
    setIsEditingNew(true);
    setTomadorTab('cliente');
    setPartTab(0);
    setCalcSubTab('valor');
    setOuterTab('cotacao');
  };

  const cancelEditing = () => {
    setIsEditingNew(false);
    const cur = data.cotacoes.find((c) => c.id === selectedId) ?? data.cotacoes[0];
    if (cur) loadCotacaoIntoForm(cur);
    setOuterTab('pesquisar');
  };

  const clearFilters = () => {
    setFPagador('');
    setFFilialInc('');
    setFNumero('');
    setFRemetente('');
    setFDestinatario('');
    setFDataDe('');
    setFDataAte('');
    setFFilialCot('');
    setFCanal('');
    setFValDe('');
    setFValAte('');
    setFMunOrigem('');
    setFMunDestino('');
    setFTipoCot('todos');
    setFSoCombinado(false);
    setFStatuses([]);
  };

  const filteredRows = useMemo(() => {
    const numQ = fNumero.trim().toLowerCase();
    const oriQ = fMunOrigem.trim().toLowerCase();
    const desQ = fMunDestino.trim().toLowerCase();
    return data.cotacoes.filter((c) => {
      const meta = metaMap[c.id] ?? {};
      if (numQ && !c.numero.toLowerCase().includes(numQ)) return false;
      if (fPagador && c.clienteNome !== fPagador) return false;
      if (fRemetente && (meta.remetenteNome || c.clienteNome) !== fRemetente) return false;
      if (fDestinatario && (meta.destinatarioNome || '') !== fDestinatario) return false;
      if (fFilialInc && (meta.filialCotacao || '') !== fFilialInc) return false;
      if (fFilialCot && (meta.filialCotacao || '') !== fFilialCot) return false;
      if (fCanal && (meta.canalAtendimento || 'Telefone') !== fCanal) return false;
      if (oriQ && !c.origem.toLowerCase().includes(oriQ)) return false;
      if (desQ && !c.destino.toLowerCase().includes(desQ)) return false;
      if (fTipoCot === 'simulacao' && !meta.simulacao) return false;
      if (fTipoCot === 'cotacao' && meta.simulacao) return false;
      if (fSoCombinado && !meta.freteCombinado) return false;
      if (fStatuses.length > 0 && !fStatuses.includes(c.status)) return false;
      const dt = c.createdAt?.toDate ? c.createdAt.toDate().toISOString().slice(0, 10) : '';
      if (fDataDe && dt && dt < fDataDe.slice(0, 10)) return false;
      if (fDataAte && dt && dt > fDataAte.slice(0, 10)) return false;
      if (fValDe && (meta.dataValidade || '') < fValDe) return false;
      if (fValAte && (meta.dataValidade || '') > fValAte) return false;
      return true;
    });
  }, [
    data.cotacoes,
    metaMap,
    fNumero,
    fPagador,
    fRemetente,
    fDestinatario,
    fFilialInc,
    fFilialCot,
    fCanal,
    fMunOrigem,
    fMunDestino,
    fTipoCot,
    fSoCombinado,
    fStatuses,
    fDataDe,
    fDataAte,
    fValDe,
    fValAte,
  ]);

  const selectedCotacao = useMemo(
    () =>
      data.cotacoes.find((c) => c.id === selectedId) ??
      filteredRows[0] ??
      null,
    [data.cotacoes, filteredRows, selectedId],
  );

  // Calculated freight options shown in bottom grid "Selecione a melhor Cotação de Frete"
  const freightOptions = useMemo(() => {
    const peso = Number(String(form.pesoKg).replace(',', '.')) || 0;
    const cub = form.usarCubagem ? Number(String(form.cubagemM3).replace(',', '.')) || 0 : 0;
    const valor = Number(String(form.valorNota).replace(',', '.')) || 0;
    const opts: Array<{
      key: string;
      forma: string;
      modal: ModalType;
      tabelaNome: string;
      filialEntrega: string;
      calc: ReturnType<typeof calculateFreight>;
      impostos: number;
      desconto: number;
      final: number;
    }> = [];

    const pushOpt = (key: string, forma: string, modal: ModalType, tabela?: TmsDataState['tabelas'][number] | null) => {
      const calc = calculateFreight({ modal, pesoKg: peso, cubagemM3: cub, valorNota: valor, tabela });
      const impostos = Number((calc.total * 0.12).toFixed(2));
      const desconto = 0;
      opts.push({
        key,
        forma,
        modal,
        tabelaNome: tabela ? tabela.nome : modal === 'aereo' ? 'Tabela Padrão Aéreo' : 'Tabela Padrão Rodoviário',
        filialEntrega: form.filialEntrega || form.destino || 'Matriz',
        calc,
        impostos,
        desconto,
        final: Number((calc.total - desconto).toFixed(2)),
      });
    };

    const chosenTab = data.tabelas.find((t) => t.id === form.tabelaPrecoId);
    if (chosenTab) {
      pushOpt(`tab_${chosenTab.id}`, chosenTab.nome, chosenTab.modal, chosenTab);
    }
    pushOpt('rodo_padrao', 'Rodoviário Convencional', 'rodoviario', null);
    pushOpt('aereo_padrao', 'Aéreo Expresso', 'aereo', null);
    data.tabelas.slice(0, 3).forEach((t) => {
      if (t.id !== form.tabelaPrecoId) {
        pushOpt(`tab_${t.id}`, t.nome, t.modal, t);
      }
    });
    return opts;
  }, [data.tabelas, form.pesoKg, form.cubagemM3, form.valorNota, form.usarCubagem, form.tabelaPrecoId, form.filialEntrega, form.destino]);

  const activeFreightOption =
    freightOptions.find((o) => o.key === selectedOptionKey) ?? freightOptions[0];

  const handleRecalculate = () => {
    if (!activeFreightOption) return;
    setForm((prev) => ({
      ...prev,
      modal: activeFreightOption.modal,
      valorFrete: String(activeFreightOption.final),
      prazoDias: String(activeFreightOption.calc.prazoDias),
    }));
    onNotify(`Frete recalculado: ${formatBRL(activeFreightOption.final)} (${activeFreightOption.forma}).`);
  };

  const findPriorContractMetaForClient = (cli?: Client | null): { contrato?: string; negociacao?: string } => {
    if (!cli) return {};
    const prior = data.cotacoes.find(
      (c) =>
        (c.clienteId && c.clienteId === cli.id) ||
        c.clienteNome.trim().toLowerCase() === cli.razaoSocial.trim().toLowerCase(),
    );
    if (!prior) return {};
    const pm = metaMap[prior.id];
    return {
      contrato: pm?.contrato?.trim() || undefined,
      negociacao: pm?.negociacao?.trim() || undefined,
    };
  };

  const applyMatchedTomador = (cli: Client) => {
    const addr = [cli.endereco, cli.cidade && `${cli.cidade}/${cli.uf}`].filter(Boolean).join(' - ');
    const prior = findPriorContractMetaForClient(cli);
    const defaults = resolveContractDefaults(data, cli);
    setForm((prev) => ({
      ...prev,
      clienteId: cli.id,
      clienteNome: cli.razaoSocial,
      clienteDoc: cli.documento ? formatCpfOrCnpj(cli.documento) : prev.clienteDoc,
      clienteTelefone: cli.telefone || cli.whatsapp || prev.clienteTelefone,
      clienteEmail: cli.email || prev.clienteEmail,
      contato: cli.contatoNome || prev.contato,
      agenteVendas: cli.vendedor || prev.agenteVendas,
      enderecoTomador: addr || prev.enderecoTomador,
      origem: !prev.origem && cli.cidade ? `${cli.cidade}/${cli.uf}` : prev.origem,
      contrato: prior.contrato || defaults.contrato,
      negociacao: prior.negociacao || defaults.negociacao,
    }));
  };

  const applyClientByDoc = async (rawDoc: string, queryExternal = false) => {
    const formatted = formatCpfOrCnpj(rawDoc);
    setForm((prev) => ({ ...prev, clienteDoc: formatted }));
    const digits = onlyDigits(rawDoc);
    if (digits.length !== 11 && digits.length !== 14) return;

    const matchedLocal = data.clients.find((c) => onlyDigits(c.documento) === digits);
    if (matchedLocal) {
      applyMatchedTomador(matchedLocal);
      if (queryExternal) {
        onNotify(`Cliente carregado: ${matchedLocal.razaoSocial}.`);
      }
      return;
    }

    if (!queryExternal) return;

    if (digits.length === 14) {
      setLookingUpDoc(true);
      try {
        const res = await lookupPartyByDocument(digits, data.clients);
        const addr = [res.endereco, res.cidade && `${res.cidade}/${res.uf}`].filter(Boolean).join(' - ');
        const contratoFallback = `CT-${digits.slice(-6).padStart(4, '0')}`;
        setForm((prev) => ({
          ...prev,
          clienteId: '',
          clienteNome: res.nome || prev.clienteNome,
          clienteDoc: res.documento || formatted,
          enderecoTomador: addr || prev.enderecoTomador,
          clienteTelefone: res.telefone || prev.clienteTelefone,
          clienteEmail: res.email || prev.clienteEmail,
          origem: !prev.origem && res.cidade ? `${res.cidade}/${res.uf}` : prev.origem,
          contrato: !prev.contrato || prev.contrato === DEFAULT_CONTRATO ? contratoFallback : prev.contrato,
          negociacao: prev.negociacao || data.tabelas[0]?.nome || DEFAULT_NEGOCIACAO,
        }));
        onNotify(`Dados preenchidos pela Receita Federal: ${res.nome}.`);
      } catch (err) {
        onNotify(
          err instanceof Error
            ? `${err.message} Você pode preencher o cliente manualmente.`
            : 'CNPJ não encontrado — preencha os dados manualmente.',
          'error',
        );
      } finally {
        setLookingUpDoc(false);
      }
    } else {
      onNotify('CPF não cadastrado — você pode informar os dados do cliente manualmente.');
    }
  };

  const applyClientByName = (target: 'tomador' | 'rem' | 'dest' | 'rec', val: string) => {
    const cli: Client | undefined = data.clients.find(
      (c) => c.razaoSocial.toLowerCase() === val.trim().toLowerCase(),
    );
    const addr = cli ? [cli.endereco, cli.cidade && `${cli.cidade}/${cli.uf}`].filter(Boolean).join(' - ') : '';
    if (target === 'tomador') {
      if (cli) {
        applyMatchedTomador(cli);
      } else {
        setForm((prev) => ({
          ...prev,
          clienteId: '',
          clienteNome: val,
        }));
      }
    } else if (target === 'rem') {
      setForm((prev) => ({
        ...prev,
        remetenteNome: val,
        remetenteEndereco: addr || prev.remetenteEndereco,
        origem: cli ? `${cli.cidade}/${cli.uf}` : prev.origem,
      }));
    } else if (target === 'dest') {
      setForm((prev) => ({
        ...prev,
        destinatarioNome: val,
        destinatarioEndereco: addr || prev.destinatarioEndereco,
        destino: cli ? `${cli.cidade}/${cli.uf}` : prev.destino,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        recebedorNome: val,
        recebedorEndereco: addr || prev.recebedorEndereco,
      }));
    }
  };

  const handleSave = async () => {
    if (!form.clienteNome.trim()) {
      onNotify('Informe o Cliente (Tomador do Serviço) antes de salvar.', 'error');
      setOuterTab('cotacao');
      return;
    }
    setBusy(true);
    try {
      const peso = Number(String(form.pesoKg).replace(',', '.')) || 0;
      const cub = Number(String(form.cubagemM3).replace(',', '.')) || 0;
      const pesoTaxado = Math.max(peso, cub * (form.modal === 'aereo' ? 166.7 : 300));
      const freteNum = Number(String(form.valorFrete).replace(',', '.')) || activeFreightOption?.final || 0;
      const prazoNum = Number(form.prazoDias) || activeFreightOption?.calc.prazoDias || 3;
      const contractFallback = resolveContractDefaults(
        data,
        data.clients.find((cl) => form.clienteId && cl.id === form.clienteId) ?? null,
      );
      const metaToSave: CotacaoClassicMeta = {
        filialCotacao: form.filialCotacao,
        simulacao: form.simulacao,
        canalAtendimento: form.canalAtendimento,
        dataValidade: form.dataValidade,
        tipoServicoFrete: form.tipoServicoFrete,
        tomadorTipo: tomadorTab,
        clienteDoc: form.clienteDoc,
        contato: form.contato,
        contatoComplemento: form.contatoComplemento,
        enderecoTomador: form.enderecoTomador,
        agenteVendas: form.agenteVendas,
        remetenteNome: form.remetenteNome,
        remetenteEndereco: form.remetenteEndereco,
        destinatarioNome: form.destinatarioNome,
        destinatarioEndereco: form.destinatarioEndereco,
        recebedorNome: form.recebedorNome,
        recebedorEndereco: form.recebedorEndereco,
        trajeto: form.trajeto,
        filialEntrega: form.filialEntrega,
        volumes: form.volumes,
        umPeso: form.umPeso,
        quantidade: form.quantidade,
        umQuantidade: form.umQuantidade,
        valorPrimeiroPercurso: form.valorPrimeiroPercurso,
        categoriaVeiculo: form.categoriaVeiculo,
        valorPedagio: form.valorPedagio,
        isentoIe: form.isentoIe,
        cargaPerigosa: form.cargaPerigosa,
        usarCubagem: form.usarCubagem,
        descontoExcedido: form.descontoExcedido,
        freteCombinado: form.freteCombinado,
        variasNaturezas: form.variasNaturezas,
        fobDirigido: form.fobDirigido,
        contrato: form.contrato?.trim() || contractFallback.contrato,
        negociacao: form.negociacao?.trim() || contractFallback.negociacao,
        produto: form.produto,
        natureza: form.natureza,
        tipoVeiculo: form.tipoVeiculo,
        subtipoVeiculo: form.subtipoVeiculo,
        tabelaPrecoId: form.tabelaPrecoId,
        operacao: form.operacao,
        itens: form.itens,
      };

      if (isEditingNew || !selectedCotacao) {
        const numero = nextCotacaoNumero(data.cotacoes);
        const docId = `cot-${Date.now()}`;
        const tokenAprovacao = generateApprovalToken();
        const payload = {
          numero,
          clienteId: clampStr(form.clienteId, 128),
          clienteNome: clampStr(form.clienteNome, 140),
          clienteTelefone: clampStr(form.clienteTelefone, 30),
          clienteEmail: clampStr(form.clienteEmail, 120),
          enderecoColeta: clampStr(form.remetenteEndereco || form.enderecoTomador, 200),
          dataColetaPreferida: todayISO(),
          janelaColeta: '08:00 - 18:00',
          modal: form.modal,
          origem: clampStr(form.origem || form.filialCotacao || 'Matriz', 90),
          destino: clampStr(form.destino || form.filialEntrega || 'A definir', 90),
          pesoKg: clampNum(peso, 500000),
          cubagemM3: clampNum(cub, 1000),
          pesoTaxado: clampNum(pesoTaxado, 500000),
          valorNota: clampNum(form.valorNota, 100000000),
          valorFrete: clampNum(freteNum, 10000000),
          prazoDias: clampNum(prazoNum, 120),
          status: (form.simulacao ? 'rascunho' : 'enviada') as CotacaoStatus,
          tokenAprovacao,
          coletaId: '',
          coletaNumero: '',
          aprovadoPorCanal: '' as const,
          observacoes: clampStr(form.observacoes, 400),
          ...resolveFilialFields(activeFilial, ctxFiliais, form.filialCotacao),
        };
        await createRecord('cotacoes', docId, uid, payload);
        updateMetaLocal(docId, metaToSave);
        setIsEditingNew(false);
        setSelectedId(docId);
        await onRefresh();
        onNotify(`Cotação ${numero} gravada (${form.simulacao ? 'Simulação' : 'Em Elaboração / Enviada'}).`);
        if (!form.simulacao) {
          setApprovalCotacao({ id: docId, ownerId: uid, ...payload });
        }
      } else {
        await updateRecord('cotacoes', selectedCotacao.id, {
          clienteId: clampStr(form.clienteId, 128),
          clienteNome: clampStr(form.clienteNome, 140),
          clienteTelefone: clampStr(form.clienteTelefone, 30),
          clienteEmail: clampStr(form.clienteEmail, 120),
          modal: form.modal,
          origem: clampStr(form.origem || selectedCotacao.origem, 90),
          destino: clampStr(form.destino || selectedCotacao.destino, 90),
          pesoKg: clampNum(peso, 500000),
          cubagemM3: clampNum(cub, 1000),
          pesoTaxado: clampNum(pesoTaxado, 500000),
          valorNota: clampNum(form.valorNota, 100000000),
          valorFrete: clampNum(freteNum, 10000000),
          prazoDias: clampNum(prazoNum, 120),
          observacoes: clampStr(form.observacoes, 400),
        });
        updateMetaLocal(selectedCotacao.id, metaToSave);
        await onRefresh();
        onNotify(`Cotação ${selectedCotacao.numero} atualizada.`);
      }
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao salvar cotação.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (!selectedCotacao) return;
    setBusy(true);
    try {
      await deleteRecord('cotacoes', selectedCotacao.id);
      await onRefresh();
      setSelectedId(null);
      onNotify(`Cotação ${selectedCotacao.numero} excluída.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao excluir cotação.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      `cotacoes-frete-${todayISO()}.csv`,
      ['Número', 'Status', 'Filial', 'Pagador', 'Remetente', 'Destinatário', 'Origem', 'Destino', 'Peso kg', 'Valor Frete'],
      filteredRows.map((c) => {
        const m = metaMap[c.id] ?? {};
        return [
          c.numero,
          statusLabel(c.status),
          m.filialCotacao ?? '',
          c.clienteNome,
          m.remetenteNome ?? c.clienteNome,
          m.destinatarioNome ?? '',
          c.origem,
          c.destino,
          String(c.pesoKg),
          String(c.valorFrete),
        ];
      }),
    );
    onNotify('Planilha de cotações exportada.');
  };

  const handleMoveRecord = (dir: 'first' | 'prev' | 'next' | 'last') => {
    if (filteredRows.length === 0) return;
    const idx = filteredRows.findIndex((r) => r.id === selectedCotacao?.id);
    let target = 0;
    if (dir === 'first') target = 0;
    else if (dir === 'last') target = filteredRows.length - 1;
    else if (dir === 'prev') target = Math.max(0, idx - 1);
    else target = Math.min(filteredRows.length - 1, idx + 1);
    setIsEditingNew(false);
    setSelectedId(filteredRows[target].id);
  };

  const pagadoresUnicos = useMemo(
    () => Array.from(new Set([...data.clients.map((c) => c.razaoSocial), ...data.cotacoes.map((c) => c.clienteNome)].filter(Boolean))).sort(),
    [data.clients, data.cotacoes],
  );
  const filiaisUnicas = useMemo(
    () => Array.from(new Set([form.filialCotacao || '', ...Object.values(metaMap).map((m) => m.filialCotacao || '')].filter(Boolean))).sort(),
    [form.filialCotacao, metaMap],
  );
  const nextNumberPreview = useMemo(() => nextCotacaoNumero(data.cotacoes), [data.cotacoes]);

  const statusDisplay = isEditingNew
    ? 'Em Elaboração'
    : selectedCotacao
      ? statusLabel(selectedCotacao.status)
      : 'Em Elaboração';

  return (
    <div className="bg-[#DCE6F2] border border-[#7F9DB9] rounded-[2px] shadow-sm overflow-hidden text-[#0F172A]">
      {/* Barra superior clássica estilo ERP */}
      <div className="bg-[#C9D8EC] border-b border-[#8FA5BF] px-2 py-1 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1E3A5F] mr-2">
            <Calculator className="w-3.5 h-3.5 text-[#F26522]" />
            Cotação de Frete
          </span>
          <button type="button" onClick={() => setOuterTab('pesquisar')} title="Pesquisar cotações" className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#1565C0] cursor-pointer"><Search className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={clearFilters} title="Limpar filtros" className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-slate-600 cursor-pointer"><Eraser className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => window.print()} title="Imprimir" className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#232E36] cursor-pointer"><Printer className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={handleExportCsv} title="Exportar CSV" className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-emerald-700 cursor-pointer"><FileSpreadsheet className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={handleRecalculate} title="Calcular frete" className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-amber-600 cursor-pointer"><Zap className="w-3.5 h-3.5" /></button>
          <span className="h-4 w-px bg-[#94A8BF] mx-0.5" />
          <button
            type="button"
            disabled={!selectedCotacao || isEditingNew}
            onClick={() => selectedCotacao && setApprovalCotacao(selectedCotacao)}
            title="Aprovar cotação / Gerar coleta"
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-[#E8F5E9] hover:bg-[#C8E6C9] border border-[#66BB6A] rounded-[2px] text-[#1B5E20] disabled:opacity-40 cursor-pointer"
          >
            <CheckCircle2 className="w-3 h-3" /> Aprovar
          </button>
          <button
            type="button"
            disabled={!selectedCotacao || isEditingNew}
            onClick={() => {
              if (!selectedCotacao) return;
              onConvertToMinuta({
                sourceType: 'cotacao',
                sourceId: selectedCotacao.id,
                sourceNumero: selectedCotacao.numero,
                modal: selectedCotacao.modal,
                remetente: form.remetenteNome || selectedCotacao.clienteNome,
                destinatario: form.destinatarioNome || '',
                origem: selectedCotacao.origem,
                destino: selectedCotacao.destino,
                pesoKg: selectedCotacao.pesoKg,
                cubagemM3: selectedCotacao.cubagemM3,
                valorNota: selectedCotacao.valorNota,
                observacoes: selectedCotacao.observacoes,
              });
              onNavigate('001');
            }}
            title="Converter em CT-e / Minuta"
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#60A5FA] rounded-[2px] text-[#1E40AF] disabled:opacity-40 cursor-pointer"
          >
            <FileText className="w-3 h-3" /> Emitir CT-e
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" onClick={() => handleMoveRecord('first')} title="Primeiro" className="w-6 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] cursor-pointer"><ChevronsLeft className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => handleMoveRecord('prev')} title="Anterior" className="w-6 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => handleMoveRecord('next')} title="Próximo" className="w-6 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => handleMoveRecord('last')} title="Último" className="w-6 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] cursor-pointer"><ChevronsRight className="w-3.5 h-3.5" /></button>
          <span className="h-4 w-px bg-[#94A8BF] mx-0.5" />
          <button type="button" onClick={startNewCotacao} title="Nova cotação" className="w-7 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] cursor-pointer"><Plus className="w-4 h-4 stroke-[2.5]" /></button>
          <button type="button" disabled={!selectedCotacao || isEditingNew || busy} onClick={() => void handleDeleteSelected()} title="Excluir cotação" className="w-7 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-red-50 border border-[#94A8BF] rounded-[2px] text-red-700 disabled:opacity-40 cursor-pointer"><Minus className="w-4 h-4 stroke-[2.5]" /></button>
          <button type="button" disabled={busy} onClick={() => void handleSave()} title="Salvar cotação" className="w-7 h-6 inline-flex items-center justify-center bg-[#E8F5E9] hover:bg-[#C8E6C9] border border-[#66BB6A] rounded-[2px] text-[#2E7D32] disabled:opacity-50 cursor-pointer"><Check className="w-4 h-4 stroke-[3]" /></button>
          <button type="button" disabled={busy} onClick={cancelEditing} title="Cancelar / Voltar para pesquisa" className="w-7 h-6 inline-flex items-center justify-center bg-[#FFEBEE] hover:bg-[#FFCDD2] border border-[#EF5350] rounded-[2px] text-[#C62828] disabled:opacity-50 cursor-pointer"><X className="w-4 h-4 stroke-[3]" /></button>
        </div>
      </div>

      {/* Abas superiores */}
      <div className="bg-[#CFDCEB] border-b border-[#94A8BF] px-2 pt-1 flex items-end gap-0.5 overflow-x-auto">
        {([
          { id: 'pesquisar', label: 'Pesquisar' },
          { id: 'cotacao', label: 'Cotação' },
          { id: 'itens', label: 'Itens do Documento' },
          { id: 'observacoes', label: 'Observações' },
          { id: 'auditoria', label: 'Auditoria' },
        ] as Array<{ id: OuterTab; label: string }>).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setOuterTab(t.id)}
            className={`px-3 py-1 text-[11px] rounded-t-[2px] border border-b-0 whitespace-nowrap cursor-pointer ${
              outerTab === t.id
                ? 'bg-[#FFF5CC] border-[#D4B85A] font-bold text-[#1E293B]'
                : 'bg-[#E8EFF7] border-[#94A8BF] text-[#334155] hover:bg-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ABA 1: PESQUISAR (image_168d8130.png) */}
      {outerTab === 'pesquisar' && (
        <div className="space-y-0">
          <div className="p-2 border-b border-[#94A8BF] grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_290px] gap-2">
            <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2 pb-2 pt-1 min-w-0">
              <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Filtros:</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-1.5">
                <div className="lg:col-span-4">
                  <label className={labelCls}>Pagador do Frete:</label>
                  <select value={fPagador} onChange={(e) => setFPagador(e.target.value)} className={fieldCls}>
                    <option value="">Todos...</option>
                    {pagadoresUnicos.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-4">
                  <label className={labelCls}>Filial de Inclusão:</label>
                  <select value={fFilialInc} onChange={(e) => setFFilialInc(e.target.value)} className={fieldCls}>
                    <option value="">Todas...</option>
                    {filiaisUnicas.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-4">
                  <label className={labelCls}>Número da Cotação:</label>
                  <input value={fNumero} onChange={(e) => setFNumero(e.target.value)} className={`${fieldCls} font-mono`} />
                </div>

                <div className="lg:col-span-4">
                  <label className={labelCls}>Remetente:</label>
                  <select value={fRemetente} onChange={(e) => setFRemetente(e.target.value)} className={fieldCls}>
                    <option value="">Todos...</option>
                    {pagadoresUnicos.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-8">
                  <label className={labelCls}>Destinatário:</label>
                  <select value={fDestinatario} onChange={(e) => setFDestinatario(e.target.value)} className={fieldCls}>
                    <option value="">Todos...</option>
                    {pagadoresUnicos.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className={labelCls}>Data de Cotação:</label>
                  <input type={fTipoData === 'data_hora' ? 'datetime-local' : 'date'} value={fDataDe} onChange={(e) => setFDataDe(e.target.value)} className={`${fieldCls} font-mono text-[10px]`} />
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>até:</label>
                  <input type={fTipoData === 'data_hora' ? 'datetime-local' : 'date'} value={fDataAte} onChange={(e) => setFDataAte(e.target.value)} className={`${fieldCls} font-mono text-[10px]`} />
                </div>
                <div className="lg:col-span-4">
                  <label className={labelCls}>Filial da Cotação:</label>
                  <select value={fFilialCot} onChange={(e) => setFFilialCot(e.target.value)} className={fieldCls}>
                    <option value="">Todas...</option>
                    {filiaisUnicas.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
                <div className="lg:col-span-4">
                  <label className={labelCls}>Canal de Atendimento:</label>
                  <select value={fCanal} onChange={(e) => setFCanal(e.target.value)} className={fieldCls}>
                    <option value="">Todas...</option>
                    <option value="Telefone">Telefone</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="E-mail">E-mail</option>
                    <option value="Portal Cliente">Portal Cliente</option>
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className={labelCls}>Data de Validade:</label>
                  <input type="date" value={fValDe} onChange={(e) => setFValDe(e.target.value)} className={`${fieldCls} font-mono text-[10px]`} />
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>até:</label>
                  <input type="date" value={fValAte} onChange={(e) => setFValAte(e.target.value)} className={`${fieldCls} font-mono text-[10px]`} />
                </div>
                <div className="lg:col-span-4">
                  <label className={labelCls}>Município Origem:</label>
                  <input value={fMunOrigem} onChange={(e) => setFMunOrigem(e.target.value)} placeholder="Todos..." className={fieldCls} />
                </div>
                <div className="lg:col-span-4">
                  <label className={labelCls}>Município Destino:</label>
                  <input value={fMunDestino} onChange={(e) => setFMunDestino(e.target.value)} placeholder="Todos..." className={fieldCls} />
                </div>
              </div>
            </fieldset>

            <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2.5 pb-2 pt-1 text-[10px] space-y-2 relative">
              <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Opções</legend>
              <div>
                <button
                  type="button"
                  onClick={() => setStatusMenuOpen((v) => !v)}
                  className={`${fieldCls} text-left truncate cursor-pointer`}
                >
                  {fStatuses.length === 0 ? 'Todos os status...' : fStatuses.map(statusLabel).join('; ')}
                </button>
                {statusMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setStatusMenuOpen(false)} />
                    <div className="absolute left-2 right-2 top-11 z-30 bg-white border border-[#94A8BF] shadow-lg p-1.5 space-y-1 text-[11px]">
                      {STATUS_LEGEND.map((s) => (
                        <label key={s.key} className="flex items-center gap-1.5 cursor-pointer hover:bg-[#E8F2FC] px-1 py-0.5">
                          <input
                            type="checkbox"
                            checked={fStatuses.includes(s.key)}
                            onChange={(e) =>
                              setFStatuses((prev) =>
                                e.target.checked ? [...prev, s.key] : prev.filter((x) => x !== s.key),
                              )
                            }
                            className="accent-[#0078D7]"
                          />
                          {s.label}
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <span className="font-medium text-[#1E3A5F]">Filtros Data:</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="cot_dt" checked={fTipoData === 'data_hora'} onChange={() => setFTipoData('data_hora')} className="accent-[#0078D7]" /> Data / Hora
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="cot_dt" checked={fTipoData === 'apenas_data'} onChange={() => setFTipoData('apenas_data')} className="accent-[#0078D7]" /> Apenas data
                </label>
              </div>
              <fieldset className="border border-[#B8C5D3] px-2 py-1">
                <legend className="px-1 text-[10px] text-[#1E3A5F]">Tipo</legend>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="radio" name="cot_tp" checked={fTipoCot === 'todos'} onChange={() => setFTipoCot('todos')} className="accent-[#0078D7]" /> Todos</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="radio" name="cot_tp" checked={fTipoCot === 'cotacao'} onChange={() => setFTipoCot('cotacao')} className="accent-[#0078D7]" /> Cotação</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="radio" name="cot_tp" checked={fTipoCot === 'simulacao'} onChange={() => setFTipoCot('simulacao')} className="accent-[#0078D7]" /> Simulação</label>
                </div>
              </fieldset>
              <label className="inline-flex items-center gap-1.5 cursor-pointer pt-0.5">
                <input type="checkbox" checked={fSoCombinado} onChange={(e) => setFSoCombinado(e.target.checked)} className="accent-[#0078D7]" />
                Exibir somente frete combinado
              </label>
            </fieldset>
          </div>

          {/* Grade de resultados */}
          <div className="bg-white min-h-[300px] overflow-x-auto border-b border-[#94A8BF]">
            <table className="w-full border-collapse text-[11px] text-left">
              <thead className="bg-[#EEF3F8] border-b border-[#94A8BF] text-[#1E293B] sticky top-0">
                <tr>
                  <th className="py-1 px-2 border-r border-[#CFD9E5] w-8 text-center">S</th>
                  <th className="py-1 px-2 border-r border-[#CFD9E5]">Filial Inclusão</th>
                  <th className="py-1 px-2 border-r border-[#CFD9E5]">Data Inclusão</th>
                  <th className="py-1 px-2 border-r border-[#CFD9E5]">Número</th>
                  <th className="py-1 px-2 border-r border-[#CFD9E5]">Pagador</th>
                  <th className="py-1 px-2 border-r border-[#CFD9E5]">Remetente</th>
                  <th className="py-1 px-2 border-r border-[#CFD9E5]">Destinatário</th>
                  <th className="py-1 px-2 border-r border-[#CFD9E5]">Origem</th>
                  <th className="py-1 px-2 border-r border-[#CFD9E5]">Destino</th>
                  <th className="py-1 px-2 text-right">Frete Final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500 text-xs">
                      Nenhuma cotação encontrada.{' '}
                      <button type="button" onClick={startNewCotacao} className="text-[#1565C0] font-bold underline cursor-pointer ml-1">
                        + Nova Cotação
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((c) => {
                    const meta = metaMap[c.id] ?? {};
                    const active = selectedCotacao?.id === c.id;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => {
                          setIsEditingNew(false);
                          setSelectedId(c.id);
                        }}
                        onDoubleClick={() => {
                          setIsEditingNew(false);
                          setSelectedId(c.id);
                          loadCotacaoIntoForm(c);
                          setOuterTab('cotacao');
                        }}
                        className={`cursor-pointer ${
                          active ? 'bg-[#0078D7] text-white' : 'hover:bg-[#E8F2FC] text-[#0F172A]'
                        }`}
                      >
                        <td className="py-1 px-2 border-r border-[#E2E8F0] text-center"><StatusIcon status={c.status} /></td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[160px]">{meta.filialCotacao || data.workspace?.city || 'Matriz'}</td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] font-mono whitespace-nowrap">{formatTimestampBR(c.createdAt)}</td>
                        <td className={`py-1 px-2 border-r border-[#E2E8F0] font-mono font-bold whitespace-nowrap ${active ? 'text-white' : 'text-[#1565C0]'}`}>{c.numero}</td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[180px]">{c.clienteNome}</td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[180px]">{meta.remetenteNome || c.clienteNome}</td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[180px]">{meta.destinatarioNome || '—'}</td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[130px]">{c.origem}</td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[130px]">{c.destino}</td>
                        <td className="py-1 px-2 text-right font-mono font-bold whitespace-nowrap">{formatBRL(c.valorFrete)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Auditoria + Assinaturas + Legenda */}
          <div className="bg-[#DCE6F2] px-2.5 py-1.5 text-[10px] space-y-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-semibold text-[#1E3A5F]">
              <div>▸ Auditoria: <span className="font-normal text-slate-700">{selectedCotacao ? `Cotação ${selectedCotacao.numero} — ${statusLabel(selectedCotacao.status)}` : 'Selecione uma cotação'}</span></div>
              <div>Assinaturas: <span className="font-normal text-slate-700">{selectedCotacao?.aprovadoPorCanal ? `Aprovada via ${APPROVAL_CHANNEL_LABEL[selectedCotacao.aprovadoPorCanal]}` : 'Pendente'}</span></div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#B8C5D3] pt-1 text-[#1E293B]">
              <span className="inline-flex items-center gap-1"><FileEdit className="w-3.5 h-3.5 text-[#1565C0]" /> Em elaboração</span>
              <span className="inline-flex items-center gap-1"><UserCheck className="w-3.5 h-3.5 text-[#B45309]" /> Em aprovação</span>
              <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" /> Aprovada</span>
              <span className="inline-flex items-center gap-1"><Ban className="w-3.5 h-3.5 text-[#DC2626]" /> Reprovada</span>
              <span className="inline-flex items-center gap-1"><X className="w-3.5 h-3.5 text-[#B91C1C]" /> Cancelada</span>
              <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-[#166534]" /> Finalizada</span>
              <span className="inline-flex items-center gap-1"><ClipboardCheck className="w-3.5 h-3.5 text-[#0284C7]" /> Coleta Vinculada</span>
              <span className="inline-flex items-center gap-1"><Lock className="w-3.5 h-3.5 text-[#CA8A04]" /> Bloqueada</span>
              <span className="ml-auto font-mono text-slate-600">{filteredRows.length} registro(s)</span>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: COTAÇÃO (image_69bc8514.png) */}
      {outerTab === 'cotacao' && (
        <div className="p-2 space-y-2">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {/* COLUNA ESQUERDA */}
            <div className="space-y-2">
              {/* Gerais */}
              <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2.5 pb-2 pt-1 space-y-1.5">
                <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Gerais</legend>
                <div className="grid grid-cols-12 gap-1.5 items-end">
                  <div className="col-span-8">
                    <label className={labelCls}>Filial de Cotação:</label>
                    <input value={form.filialCotacao || ''} onChange={(e) => setForm((p) => ({ ...p, filialCotacao: e.target.value }))} className={fieldCls} />
                  </div>
                  <div className="col-span-4 pb-0.5">
                    <label className="inline-flex items-center gap-1 text-[10px] font-medium cursor-pointer">
                      <input type="checkbox" checked={Boolean(form.simulacao)} onChange={(e) => setForm((p) => ({ ...p, simulacao: e.target.checked }))} className="accent-[#0078D7]" />
                      Simulação
                    </label>
                  </div>
                  <div className="col-span-7">
                    <label className={labelCls}>Canal de Atendimento:</label>
                    <div className="flex items-stretch">
                      <select value={form.canalAtendimento || 'Telefone'} onChange={(e) => setForm((p) => ({ ...p, canalAtendimento: e.target.value }))} className={`${fieldCls} rounded-r-none`}>
                        <option value="Telefone">Telefone</option>
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="E-mail">E-mail</option>
                        <option value="Portal Cliente">Portal Cliente</option>
                      </select>
                      <button type="button" onClick={() => setForm((p) => ({ ...p, canalAtendimento: 'Telefone' }))} className={clearBtnCls}><X className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div className="col-span-5" />

                  <div className="col-span-3">
                    <label className={labelCls}>Status:</label>
                    <div className={`${fieldCls} flex items-center bg-[#EEF3F8] font-bold truncate`}>{statusDisplay}</div>
                  </div>
                  <div className="col-span-3">
                    <label className={labelCls}>Número:</label>
                    <div className={`${fieldCls} flex items-center bg-[#EEF3F8] font-mono`}>{isEditingNew ? nextNumberPreview : selectedCotacao?.numero ?? nextNumberPreview}</div>
                  </div>
                  <div className="col-span-3">
                    <label className={labelCls}>Data Validade:</label>
                    <input type="date" value={form.dataValidade || ''} onChange={(e) => setForm((p) => ({ ...p, dataValidade: e.target.value }))} className={`${fieldCls} font-mono text-[10px]`} />
                  </div>
                  <div className="col-span-3">
                    <label className={labelCls}>Tipo Serviço Frete:</label>
                    <select value={form.tipoServicoFrete || 'Normal'} onChange={(e) => setForm((p) => ({ ...p, tipoServicoFrete: e.target.value }))} className={fieldCls}>
                      <option value="Normal">Normal</option>
                      <option value="Expresso">Expresso</option>
                      <option value="Dedicado">Dedicado</option>
                      <option value="Fracionado">Fracionado</option>
                    </select>
                  </div>
                </div>
              </fieldset>

              {/* Tomador do Serviço */}
              <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2.5 pb-2 pt-1 space-y-1.5">
                <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Tomador do Serviço</legend>
                <div className="flex items-end gap-0.5 border-b border-[#94A8BF]">
                  <button type="button" onClick={() => setTomadorTab('cliente')} className={`px-2.5 py-0.5 text-[10px] border border-b-0 rounded-t-[2px] cursor-pointer ${tomadorTab === 'cliente' ? 'bg-[#F5C563] border-[#C99B3B] font-bold' : 'bg-[#EEF3F8] border-[#94A8BF]'}`}>Cliente</button>
                  <button type="button" onClick={() => setTomadorTab('potencial')} className={`px-2.5 py-0.5 text-[10px] border border-b-0 rounded-t-[2px] cursor-pointer ${tomadorTab === 'potencial' ? 'bg-[#F5C563] border-[#C99B3B] font-bold' : 'bg-[#EEF3F8] border-[#94A8BF]'}`}>Cliente em Potencial</button>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <div className="col-span-6">
                    <label className={labelCls}>Contato:</label>
                    <input value={form.contato || ''} onChange={(e) => setForm((p) => ({ ...p, contato: e.target.value }))} className={fieldCls} />
                  </div>
                  <div className="col-span-6">
                    <label className={labelCls}>Contato Complemento:</label>
                    <input value={form.contatoComplemento || ''} onChange={(e) => setForm((p) => ({ ...p, contatoComplemento: e.target.value }))} className={fieldCls} />
                  </div>
                  <div className="col-span-5">
                    <label className={labelCls}>CNPJ / CPF:</label>
                    <div className="flex items-stretch">
                      <input
                        list="cot-clients-cnpj-list"
                        inputMode="numeric"
                        value={form.clienteDoc || ''}
                        onChange={(e) => { void applyClientByDoc(e.target.value, false); }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void applyClientByDoc(form.clienteDoc || '', true);
                          }
                        }}
                        onBlur={() => {
                          const digits = onlyDigits(form.clienteDoc);
                          if ((digits.length === 11 || digits.length === 14) && !form.clienteNome.trim()) {
                            void applyClientByDoc(form.clienteDoc || '', true);
                          }
                        }}
                        placeholder="00.000.000/0000-00"
                        className={`${fieldCls} font-mono rounded-r-none`}
                      />
                      <button
                        type="button"
                        disabled={lookingUpDoc}
                        onClick={() => { void applyClientByDoc(form.clienteDoc || '', true); }}
                        title="Buscar cliente pelo CNPJ/CPF (Cadastro ou Receita Federal)"
                        className="px-1.5 border border-l-0 border-[#94A8BF] bg-[#E8F1FD] hover:bg-[#D5E6FC] text-[#0B5ED7] cursor-pointer flex items-center shrink-0 disabled:opacity-50"
                      >
                        <Search className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, clienteDoc: '' }))}
                        title="Limpar CNPJ/CPF"
                        className={clearBtnCls}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="col-span-7">
                    <label className={labelCls}>Cliente:</label>
                    <div className="flex items-stretch">
                      <input
                        list="cot-clients-list"
                        value={form.clienteNome}
                        onChange={(e) => applyClientByName('tomador', e.target.value)}
                        placeholder="Digite ou selecione do cadastro de clientes..."
                        className={`${fieldCls} rounded-r-none`}
                      />
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, clienteId: '', clienteNome: '', clienteDoc: '', enderecoTomador: '' }))}
                        title="Limpar cliente"
                        className={clearBtnCls}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="col-span-12">
                    <label className={labelCls}>Endereço:</label>
                    <input value={form.enderecoTomador || ''} onChange={(e) => setForm((p) => ({ ...p, enderecoTomador: e.target.value }))} className={fieldCls} />
                  </div>
                  <div className="col-span-5">
                    <label className={labelCls}>Telefone / Participante:</label>
                    <input value={form.clienteTelefone} onChange={(e) => setForm((p) => ({ ...p, clienteTelefone: e.target.value }))} className={fieldCls} />
                  </div>
                  <div className="col-span-7">
                    <label className={labelCls}>Agente de vendas:</label>
                    <input value={form.agenteVendas || ''} onChange={(e) => setForm((p) => ({ ...p, agenteVendas: e.target.value }))} className={fieldCls} />
                  </div>
                </div>
              </fieldset>

              {/* Participantes (3 abas) */}
              <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2.5 pb-2 pt-1 space-y-1.5">
                <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Participantes</legend>
                <div className="flex items-end gap-0.5 border-b border-[#94A8BF]">
                  {(['Remetente', 'Destinatário', 'Recebedor'] as const).map((lbl, idx) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setPartTab(idx as 0 | 1 | 2)}
                      className={`px-2.5 py-0.5 text-[10px] border border-b-0 rounded-t-[2px] cursor-pointer ${partTab === idx ? 'bg-[#FFF5CC] border-[#D4B85A] font-bold' : 'bg-[#EEF3F8] border-[#94A8BF]'}`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {partTab === 0 && (
                  <div className="space-y-1.5">
                    <div>
                      <label className={labelCls}>Cliente Participante (Remetente):</label>
                      <input list="cot-clients-list" value={form.remetenteNome || ''} onChange={(e) => applyClientByName('rem', e.target.value)} className={fieldCls} />
                    </div>
                    <div>
                      <label className={labelCls}>Endereço:</label>
                      <input value={form.remetenteEndereco || ''} onChange={(e) => setForm((p) => ({ ...p, remetenteEndereco: e.target.value }))} className={fieldCls} />
                    </div>
                  </div>
                )}
                {partTab === 1 && (
                  <div className="space-y-1.5">
                    <div>
                      <label className={labelCls}>Cliente Participante (Destinatário):</label>
                      <input list="cot-clients-list" value={form.destinatarioNome || ''} onChange={(e) => applyClientByName('dest', e.target.value)} className={fieldCls} />
                    </div>
                    <div>
                      <label className={labelCls}>Endereço:</label>
                      <input value={form.destinatarioEndereco || ''} onChange={(e) => setForm((p) => ({ ...p, destinatarioEndereco: e.target.value }))} className={fieldCls} />
                    </div>
                  </div>
                )}
                {partTab === 2 && (
                  <div className="space-y-1.5">
                    <div>
                      <label className={labelCls}>Cliente Participante (Recebedor):</label>
                      <input list="cot-clients-list" value={form.recebedorNome || ''} onChange={(e) => applyClientByName('rec', e.target.value)} className={fieldCls} />
                    </div>
                    <div>
                      <label className={labelCls}>Endereço:</label>
                      <input value={form.recebedorEndereco || ''} onChange={(e) => setForm((p) => ({ ...p, recebedorEndereco: e.target.value }))} className={fieldCls} />
                    </div>
                  </div>
                )}
              </fieldset>
            </div>

            {/* COLUNA DIREITA */}
            <div className="space-y-2">
              {/* Parâmetros para cálculo */}
              <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2.5 pb-2 pt-1 space-y-1.5">
                <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Parâmetros para cálculo</legend>
                <div className="grid grid-cols-12 gap-1.5">
                  <div className="col-span-6">
                    <label className={labelCls}>Origem:</label>
                    <input value={form.origem} onChange={(e) => setForm((p) => ({ ...p, origem: e.target.value }))} placeholder="Cidade / UF" className={fieldCls} />
                  </div>
                  <div className="col-span-6">
                    <label className={labelCls}>Destino:</label>
                    <input value={form.destino} onChange={(e) => setForm((p) => ({ ...p, destino: e.target.value }))} placeholder="Cidade / UF" className={fieldCls} />
                  </div>
                  <div className="col-span-6">
                    <label className={labelCls}>Trajeto:</label>
                    <input value={form.trajeto || ''} onChange={(e) => setForm((p) => ({ ...p, trajeto: e.target.value }))} className={fieldCls} />
                  </div>
                  <div className="col-span-6">
                    <label className={labelCls}>Filial de Entrega:</label>
                    <input value={form.filialEntrega || ''} onChange={(e) => setForm((p) => ({ ...p, filialEntrega: e.target.value }))} className={fieldCls} />
                  </div>

                  <div className="col-span-3">
                    <label className={labelCls}>Valor Total:</label>
                    <input type="number" step="0.01" value={form.valorNota} onChange={(e) => setForm((p) => ({ ...p, valorNota: e.target.value }))} className={`${fieldCls} font-mono text-right`} />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Volumes:</label>
                    <input type="number" value={form.volumes || '1'} onChange={(e) => setForm((p) => ({ ...p, volumes: e.target.value }))} className={`${fieldCls} font-mono text-right`} />
                  </div>
                  <div className="col-span-3">
                    <label className={labelCls}>Peso Total:</label>
                    <input type="number" step="0.01" value={form.pesoKg} onChange={(e) => setForm((p) => ({ ...p, pesoKg: e.target.value }))} className={`${fieldCls} font-mono text-right`} />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>UM Peso:</label>
                    <select value={form.umPeso || 'KG'} onChange={(e) => setForm((p) => ({ ...p, umPeso: e.target.value }))} className={fieldCls}>
                      <option value="KG">KG</option>
                      <option value="TON">TON</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Peso Cub. m³:</label>
                    <input type="number" step="0.01" value={form.cubagemM3} onChange={(e) => setForm((p) => ({ ...p, cubagemM3: e.target.value }))} className={`${fieldCls} font-mono text-right`} />
                  </div>

                  <div className="col-span-2">
                    <label className={labelCls}>Quantidade:</label>
                    <input value={form.quantidade || '1'} onChange={(e) => setForm((p) => ({ ...p, quantidade: e.target.value }))} className={`${fieldCls} font-mono`} />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>UM Qtd.:</label>
                    <select value={form.umQuantidade || 'UN'} onChange={(e) => setForm((p) => ({ ...p, umQuantidade: e.target.value }))} className={fieldCls}>
                      <option value="UN">UN</option>
                      <option value="CX">CX</option>
                      <option value="PL">PL</option>
                    </select>
                  </div>
                  <div className="col-span-3">
                    <label className={labelCls}>Valor 1º Percurso:</label>
                    <input value={form.valorPrimeiroPercurso || '0'} onChange={(e) => setForm((p) => ({ ...p, valorPrimeiroPercurso: e.target.value }))} className={`${fieldCls} font-mono text-right`} />
                  </div>
                  <div className="col-span-5">
                    <label className={labelCls}>Categoria de veículo:</label>
                    <input value={form.categoriaVeiculo || ''} onChange={(e) => setForm((p) => ({ ...p, categoriaVeiculo: e.target.value }))} className={fieldCls} />
                  </div>
                  <div className="col-span-3">
                    <label className={labelCls}>Valor Total Pedágio:</label>
                    <input value={form.valorPedagio || '0'} onChange={(e) => setForm((p) => ({ ...p, valorPedagio: e.target.value }))} className={`${fieldCls} font-mono text-right`} />
                  </div>
                  <div className="col-span-9 flex items-end justify-start">
                    <button
                      type="button"
                      onClick={() => setRouteModalOpen(true)}
                      className="inline-flex h-[24px] items-center gap-1.5 rounded-[2px] border border-[#0B5ED7] bg-[#E8F1FD] px-2.5 text-[11px] font-semibold text-[#0B5ED7] hover:bg-[#D5E6FC] cursor-pointer transition-colors"
                      title="Abrir mapa gratuito (OpenStreetMap) para calcular distância, tempo estimado e pedágio por eixos"
                    >
                      <Navigation className="h-3 w-3 shrink-0" />
                      <span>Calcular Rota / Pedágio</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[10px]">
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={Boolean(form.isentoIe)} onChange={(e) => setForm((p) => ({ ...p, isentoIe: e.target.checked }))} className="accent-[#0078D7]" /> Destinatário isento IE</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={Boolean(form.cargaPerigosa)} onChange={(e) => setForm((p) => ({ ...p, cargaPerigosa: e.target.checked }))} className="accent-[#0078D7]" /> Carga Perigosa</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={Boolean(form.usarCubagem)} onChange={(e) => setForm((p) => ({ ...p, usarCubagem: e.target.checked }))} className="accent-[#0078D7]" /> Cubagem</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={Boolean(form.descontoExcedido)} onChange={(e) => setForm((p) => ({ ...p, descontoExcedido: e.target.checked }))} className="accent-[#0078D7]" /> Desconto Excedido</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={Boolean(form.freteCombinado)} onChange={(e) => setForm((p) => ({ ...p, freteCombinado: e.target.checked }))} className="accent-[#0078D7]" /> Frete Combinado</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={Boolean(form.variasNaturezas)} onChange={(e) => setForm((p) => ({ ...p, variasNaturezas: e.target.checked }))} className="accent-[#0078D7]" /> Várias Naturezas de Produtos</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={Boolean(form.fobDirigido)} onChange={(e) => setForm((p) => ({ ...p, fobDirigido: e.target.checked }))} className="accent-[#0078D7]" /> FOB dirigido</label>
                </div>
              </fieldset>

              {/* Informações Contrato */}
              <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2.5 pb-2 pt-1">
                <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Informações Contrato</legend>
                <div className="grid grid-cols-2 gap-1.5">
                  <div><label className={labelCls}>Contrato:</label><input value={form.contrato || ''} onChange={(e) => setForm((p) => ({ ...p, contrato: e.target.value }))} className={fieldCls} /></div>
                  <div><label className={labelCls}>Negociação:</label><input value={form.negociacao || ''} onChange={(e) => setForm((p) => ({ ...p, negociacao: e.target.value }))} className={fieldCls} /></div>
                  <div><label className={labelCls}>Produto:</label><input value={form.produto || ''} onChange={(e) => setForm((p) => ({ ...p, produto: e.target.value }))} className={fieldCls} /></div>
                  <div><label className={labelCls}>Natureza:</label><input value={form.natureza || ''} onChange={(e) => setForm((p) => ({ ...p, natureza: e.target.value }))} className={fieldCls} /></div>
                  <div><label className={labelCls}>Tipo Veículo:</label><input value={form.tipoVeiculo || ''} onChange={(e) => setForm((p) => ({ ...p, tipoVeiculo: e.target.value }))} className={fieldCls} /></div>
                  <div><label className={labelCls}>Subtipo de Veículo:</label><input value={form.subtipoVeiculo || ''} onChange={(e) => setForm((p) => ({ ...p, subtipoVeiculo: e.target.value }))} className={fieldCls} /></div>
                  <div>
                    <label className={labelCls}>Tabela de Preço:</label>
                    <select
                      value={form.tabelaPrecoId || ''}
                      onChange={(e) => {
                        const nextTabId = e.target.value;
                        const nextTab = data.tabelas.find((t) => t.id === nextTabId);
                        const prevTab = data.tabelas.find((t) => t.id === form.tabelaPrecoId);
                        setForm((p) => {
                          const canAutoUpdateNeg =
                            !p.negociacao?.trim() ||
                            p.negociacao === DEFAULT_NEGOCIACAO ||
                            (prevTab && p.negociacao === prevTab.nome);
                          return {
                            ...p,
                            tabelaPrecoId: nextTabId,
                            negociacao: canAutoUpdateNeg
                              ? nextTab?.nome || data.tabelas[0]?.nome || DEFAULT_NEGOCIACAO
                              : p.negociacao,
                          };
                        });
                      }}
                      className={fieldCls}
                    >
                      <option value="">Padrão automática</option>
                      {data.tabelas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                    </select>
                  </div>
                  <div><label className={labelCls}>Operação:</label><input value={form.operacao || ''} onChange={(e) => setForm((p) => ({ ...p, operacao: e.target.value }))} className={fieldCls} /></div>
                </div>
              </fieldset>
            </div>
          </div>

          {/* Selecione a melhor Cotação de Frete */}
          <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] p-1.5">
            <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Selecione a melhor Cotação de Frete</legend>
            <div className="flex items-end gap-0.5 mb-0">
              {([
                { id: 'valor', label: 'Valor Cotação' },
                { id: 'componentes', label: 'Componentes do Frete' },
                { id: 'notificacoes', label: 'Notificações de Cálculo' },
                { id: 'combinado', label: 'Frete Combinado' },
              ] as Array<{ id: CalcSubTab; label: string }>).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setCalcSubTab(st.id)}
                  className={`px-2.5 py-0.5 text-[10px] border border-b-0 rounded-t-[2px] cursor-pointer ${calcSubTab === st.id ? 'bg-[#FFF5CC] border-[#D4B85A] font-bold' : 'bg-[#EEF3F8] border-[#94A8BF]'}`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {calcSubTab === 'valor' && (
              <div className="bg-white border border-[#94A8BF] overflow-x-auto">
                <table className="w-full border-collapse text-[11px] text-left">
                  <thead className="bg-[#0078D7] text-white">
                    <tr>
                      <th className="py-1 px-2 border-r border-white/20 w-7 text-center">S</th>
                      <th className="py-1 px-2 border-r border-white/20">Prazo de Entrega</th>
                      <th className="py-1 px-2 border-r border-white/20 text-right">Frete Calculado</th>
                      <th className="py-1 px-2 border-r border-white/20 text-right">Frete Desconto</th>
                      <th className="py-1 px-2 border-r border-white/20 text-right">Impostos</th>
                      <th className="py-1 px-2 border-r border-white/20 text-right">Frete Final</th>
                      <th className="py-1 px-2 border-r border-white/20">Entrega Prevista</th>
                      <th className="py-1 px-2 border-r border-white/20">Filial de Entrega</th>
                      <th className="py-1 px-2">Forma</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {freightOptions.map((opt) => {
                      const active = opt.key === activeFreightOption?.key;
                      return (
                        <tr
                          key={opt.key}
                          onClick={() => {
                            setSelectedOptionKey(opt.key);
                            setForm((p) => ({
                              ...p,
                              modal: opt.modal,
                              valorFrete: String(opt.final),
                              prazoDias: String(opt.calc.prazoDias),
                            }));
                          }}
                          className={`cursor-pointer ${active ? 'bg-[#E3F2FD] font-semibold' : 'hover:bg-[#F5F9FF]'}`}
                        >
                          <td className="py-1 px-2 border-r border-[#E2E8F0] text-center">
                            <input type="radio" checked={active} onChange={() => {}} className="accent-[#0078D7]" />
                          </td>
                          <td className="py-1 px-2 border-r border-[#E2E8F0]">{opt.calc.prazoDias} dia(s) útil(eis)</td>
                          <td className="py-1 px-2 border-r border-[#E2E8F0] text-right font-mono">{formatBRL(opt.calc.total)}</td>
                          <td className="py-1 px-2 border-r border-[#E2E8F0] text-right font-mono">{formatBRL(opt.desconto)}</td>
                          <td className="py-1 px-2 border-r border-[#E2E8F0] text-right font-mono">{formatBRL(opt.impostos)}</td>
                          <td className="py-1 px-2 border-r border-[#E2E8F0] text-right font-mono font-bold text-[#1565C0]">{formatBRL(opt.final)}</td>
                          <td className="py-1 px-2 border-r border-[#E2E8F0] font-mono">{formatDateBR(addDaysISO(opt.calc.prazoDias))}</td>
                          <td className="py-1 px-2 border-r border-[#E2E8F0]">{opt.filialEntrega}</td>
                          <td className="py-1 px-2">{opt.forma}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {calcSubTab === 'componentes' && activeFreightOption && (
              <div className="bg-white border border-[#94A8BF] p-3 grid grid-cols-2 sm:grid-cols-6 gap-2 text-[11px]">
                <div><span className="block text-[10px] text-slate-500">Peso Taxado</span><strong className="font-mono">{formatKg(activeFreightOption.calc.pesoTaxado)}</strong></div>
                <div><span className="block text-[10px] text-slate-500">Frete Peso</span><strong className="font-mono">{formatBRL(activeFreightOption.calc.fretePeso)}</strong></div>
                <div><span className="block text-[10px] text-slate-500">Ad Valorem</span><strong className="font-mono">{formatBRL(activeFreightOption.calc.adValorem)}</strong></div>
                <div><span className="block text-[10px] text-slate-500">GRIS</span><strong className="font-mono">{formatBRL(activeFreightOption.calc.gris)}</strong></div>
                <div><span className="block text-[10px] text-slate-500">Pedágio</span><strong className="font-mono">{formatBRL(activeFreightOption.calc.pedagio)}</strong></div>
                <div><span className="block text-[10px] text-slate-500">Total</span><strong className="font-mono text-[#1565C0]">{formatBRL(activeFreightOption.final)}</strong></div>
              </div>
            )}

            {calcSubTab === 'notificacoes' && (
              <div className="bg-white border border-[#94A8BF] p-3 text-[11px] text-slate-600">
                Cálculo automático executado com base nas tabelas cadastradas ({data.tabelas.length} tabela(s) ativa(s)).
              </div>
            )}

            {calcSubTab === 'combinado' && (
              <div className="bg-white border border-[#94A8BF] p-3 flex flex-wrap items-end gap-3 text-[11px]">
                <div className="w-44">
                  <label className={labelCls}>Valor Frete Combinado (R$):</label>
                  <input type="number" step="0.01" value={form.valorFrete} onChange={(e) => setForm((p) => ({ ...p, valorFrete: e.target.value, freteCombinado: true }))} className={`${fieldCls} font-mono font-bold`} />
                </div>
                <div className="w-32">
                  <label className={labelCls}>Prazo (dias):</label>
                  <input type="number" value={form.prazoDias} onChange={(e) => setForm((p) => ({ ...p, prazoDias: e.target.value }))} className={`${fieldCls} font-mono`} />
                </div>
              </div>
            )}
          </fieldset>
        </div>
      )}

      {/* ABA 3: ITENS DO DOCUMENTO */}
      {outerTab === 'itens' && (
        <div className="p-3 space-y-2 text-[11px]">
          <div className="bg-white border border-[#94A8BF] p-2.5 flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[180px]"><label className={labelCls}>Descrição do Item / Mercadoria:</label><input value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} className={fieldCls} /></div>
            <div className="w-20"><label className={labelCls}>Qtd:</label><input value={itemQtd} onChange={(e) => setItemQtd(e.target.value)} className={`${fieldCls} font-mono`} /></div>
            <div className="w-24"><label className={labelCls}>Peso (kg):</label><input value={itemPeso} onChange={(e) => setItemPeso(e.target.value)} className={`${fieldCls} font-mono`} /></div>
            <div className="w-28"><label className={labelCls}>Valor (R$):</label><input value={itemValor} onChange={(e) => setItemValor(e.target.value)} className={`${fieldCls} font-mono`} /></div>
            <button
              type="button"
              onClick={() => {
                if (!itemDesc.trim()) return;
                setForm((p) => ({
                  ...p,
                  itens: [...(p.itens ?? []), { id: String(Date.now()), descricao: itemDesc.trim(), qtd: itemQtd, peso: itemPeso, valor: itemValor }],
                }));
                setItemDesc('');
                setItemQtd('1');
                setItemPeso('0');
                setItemValor('0');
              }}
              className="h-[22px] px-3 bg-[#0078D7] text-white text-[11px] font-bold rounded-[2px] cursor-pointer"
            >
              + Adicionar
            </button>
          </div>
          <div className="bg-white border border-[#94A8BF] overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="bg-[#0078D7] text-white">
                <tr>
                  <th className="py-1 px-2">Descrição</th>
                  <th className="py-1 px-2 text-right">Qtd</th>
                  <th className="py-1 px-2 text-right">Peso</th>
                  <th className="py-1 px-2 text-right">Valor</th>
                  <th className="py-1 px-2 w-12 text-center">—</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {(form.itens ?? []).length === 0 ? (
                  <tr><td colSpan={5} className="py-6 text-center text-slate-500">Nenhum item adicionado.</td></tr>
                ) : (
                  (form.itens ?? []).map((it) => (
                    <tr key={it.id}>
                      <td className="py-1 px-2">{it.descricao}</td>
                      <td className="py-1 px-2 text-right font-mono">{it.qtd}</td>
                      <td className="py-1 px-2 text-right font-mono">{it.peso} kg</td>
                      <td className="py-1 px-2 text-right font-mono">{formatBRL(Number(it.valor) || 0)}</td>
                      <td className="py-1 px-2 text-center">
                        <button type="button" onClick={() => setForm((p) => ({ ...p, itens: (p.itens ?? []).filter((x) => x.id !== it.id) }))} className="text-red-600 cursor-pointer"><X className="w-3.5 h-3.5 inline" /></button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA 4: OBSERVAÇÕES */}
      {outerTab === 'observacoes' && (
        <div className="p-3">
          <div className="bg-white border border-[#94A8BF] p-3 space-y-1.5">
            <label className={labelCls}>Observações comerciais e condições gerais:</label>
            <textarea
              rows={8}
              value={form.observacoes}
              onChange={(e) => setForm((p) => ({ ...p, observacoes: e.target.value }))}
              className="w-full p-2 text-xs bg-white border border-[#94A8BF] rounded-[2px] focus:outline-none focus:border-[#0078D7]"
              placeholder="Inclua condições de pagamento, restrições de descarga, validade especial..."
            />
          </div>
        </div>
      )}

      {/* ABA 5: AUDITORIA */}
      {outerTab === 'auditoria' && (
        <div className="p-3">
          <div className="bg-white border border-[#94A8BF] p-3 text-xs space-y-1.5">
            <div className="font-bold text-[#1E3A5F]">Auditoria da Cotação</div>
            {selectedCotacao ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div><span className="text-[10px] text-slate-500 block">Número</span><strong className="font-mono">{selectedCotacao.numero}</strong></div>
                <div><span className="text-[10px] text-slate-500 block">Status</span><strong>{statusLabel(selectedCotacao.status)}</strong></div>
                <div><span className="text-[10px] text-slate-500 block">Criada em</span><strong className="font-mono">{formatTimestampBR(selectedCotacao.createdAt)}</strong></div>
                <div><span className="text-[10px] text-slate-500 block">Canal Aprovação</span><strong>{selectedCotacao.aprovadoPorCanal ? APPROVAL_CHANNEL_LABEL[selectedCotacao.aprovadoPorCanal] : '—'}</strong></div>
                <div><span className="text-[10px] text-slate-500 block">Coleta Gerada</span><strong className="font-mono">{selectedCotacao.coletaNumero || '—'}</strong></div>
                <div><span className="text-[10px] text-slate-500 block">Frete Cotado</span><strong className="font-mono text-[#1565C0]">{formatBRL(selectedCotacao.valorFrete)}</strong></div>
              </div>
            ) : (
              <div className="text-slate-500">Nenhuma cotação selecionada.</div>
            )}
          </div>
        </div>
      )}

      <datalist id="cot-clients-list">
        {data.clients.map((c) => <option key={c.id} value={c.razaoSocial} />)}
      </datalist>
      <datalist id="cot-clients-cnpj-list">
        {data.clients
          .filter((c) => onlyDigits(c.documento).length >= 11)
          .map((c) => (
            <option key={c.id} value={formatCpfOrCnpj(c.documento)}>
              {c.razaoSocial}
            </option>
          ))}
      </datalist>

      <CotacaoApprovalModal
        open={Boolean(approvalCotacao)}
        cotacao={approvalCotacao}
        workspace={data.workspace}
        defaultChannel="whatsapp"
        submitting={creatingColeta}
        onApprove={async (cot, canal: CotacaoApprovalChannel) => {
          setCreatingColeta(true);
          try {
            const seqCol = data.workspace?.proximoColeta ?? 1001;
            const matchedCli = data.clients.find(
              (cl) =>
                (cot.clienteId && cl.id === cot.clienteId) ||
                cl.razaoSocial.trim().toLowerCase() === cot.clienteNome.trim().toLowerCase(),
            );
            const { coletaId, coletaNumero } = await createColetaFromCotacao({
              uid,
              cotacao: cot,
              nextColetaSeq: seqCol,
              canal,
              solicitanteDoc: matchedCli?.documento || '',
              volumes: Math.max(1, Number(form.volumes) || 1),
              chaveNfe: '',
            });
            setApprovalCotacao({
              ...cot,
              status: 'coleta_gerada',
              coletaId,
              coletaNumero,
              aprovadoPorCanal: canal,
            });
            await onRefresh();
            onNotify(`Pedido de coleta ${coletaNumero} gerado a partir da cotação ${cot.numero}!`);
            return { coletaNumero };
          } catch (err) {
            onNotify(formatFirestoreErrorMessage(err, 'Falha ao aprovar cotação.'), 'error');
            return null;
          } finally {
            setCreatingColeta(false);
          }
        }}
        onReject={async (cot, canal: CotacaoApprovalChannel) => {
          setCreatingColeta(true);
          try {
            await updateRecord('cotacoes', cot.id, {
              status: 'recusada',
              aprovadoPorCanal: canal,
            });
            setApprovalCotacao({ ...cot, status: 'recusada', aprovadoPorCanal: canal });
            await onRefresh();
            onNotify(`Cotação ${cot.numero} marcada como recusada.`);
          } catch {
            onNotify('Falha ao recusar cotação.', 'error');
          } finally {
            setCreatingColeta(false);
          }
        }}
        onGoToColetas={() => {
          setApprovalCotacao(null);
          onNavigate('382');
        }}
        onClose={() => setApprovalCotacao(null)}
      />

      <RouteMapModal
        open={routeModalOpen}
        initialOrigem={form.origem}
        initialDestino={form.destino}
        onClose={() => setRouteModalOpen(false)}
        onApply={(res) => {
          setForm((p) => ({
            ...p,
            origem: res.origem,
            destino: res.destino,
            trajeto: res.trajeto,
            valorPedagio: String(res.pedagioEstimado.toFixed(2)),
            prazoDias: String(res.prazoDias),
            categoriaVeiculo: res.categoriaVeiculo,
          }));
          setRouteModalOpen(false);
          onNotify(
            `Rota aplicada: ${res.distanciaKm} km (${res.duracaoTexto}) • Pedágio est.: ${formatBRL(res.pedagioEstimado)} • Prazo: ${res.prazoDias} dia(s) útil(eis).`,
          );
        }}
      />
    </div>
  );
}
