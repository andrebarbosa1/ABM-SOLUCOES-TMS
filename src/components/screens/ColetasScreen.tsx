import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Copy,
  FileEdit,
  FilePlus2,
  FileText,
  FilterX,
  FolderSearch,
  List,
  Lock,
  Mail,
  Maximize2,
  Minimize2,
  Minus,
  Paperclip,
  Plus,
  Printer,
  Search,
  Star,
  StickyNote,
  Truck,
  Unlock,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  Coleta,
  ColetaStatus,
  MinutaPrefill,
  TmsDataState,
} from '../../lib/types';
import {
  APPROVAL_CHANNEL_LABEL,
  COLETA_STATUS_META,
  addDaysISO,
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatKg,
  generateDocId,
  generateSeqCode,
  getColetaCancelLock,
  parseNfeBarcode,
  todayISO,
} from '../../lib/tmsUtils';
import {
  bumpWorkspaceCounter,
  createRecord,
  deleteRecord,
  updateRecord,
} from '../../lib/tmsService';
import { RomaneioColetaModal } from '../BarcodeLabelsModal';
import {
  ColetaFormState,
  PARTICIPANTE_TIPOS,
  SERVICOS_OPTIONS,
  buildColetaPayload,
  coletaToFormState,
  copyTextToClipboard,
  createEmptyColetaForm,
  formatColetaClipboardText,
  formatColetaCreatedAtBR,
  formatColetaCreatedAtDate,
  getColetaLinkedInfo,
  getColetaStatusLabelERP,
  xpClearBtnCls,
  xpGroupBoxCls,
  xpInputCls,
  xpLabelCls,
  xpLegendCls,
  xpSelectCls,
  xpTextareaCls,
} from '../coletas/coletaDesktopHelpers';
import {
  ColetaStatusIcon,
  ColetaVisualStatus,
  resolveColetaVisualStatus,
} from '../coletas/ColetaStatusIcon';
import { ColetaFormTab } from '../coletas/ColetaFormTab';
import {
  AttachmentsColetaModal,
  ConfirmColetaActionModal,
  DispatchColetaModal,
  EmailColetaModal,
} from '../coletas/ColetaActionModals';

type MainTab = 'pesquisar' | 'coleta' | 'observacoes' | 'historico';

const TOOLBAR_BTN_CLS =
  'h-[26px] w-[26px] inline-flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#7F9DB9] hover:bg-gradient-to-b hover:from-[#FFFFFF] hover:to-[#C6DDF4] active:from-[#B5CDE8] active:to-[#DCE8F5] disabled:opacity-35 disabled:hover:border-transparent disabled:hover:bg-none cursor-pointer shrink-0 transition-colors';

const LEGEND_ITEMS: Array<{
  visual: ColetaVisualStatus;
  label: string;
  filterKey: string;
}> = [
  { visual: 'elaboracao', label: 'Em Elaboração', filterKey: 'elaboracao' },
  { visual: 'em_rota', label: 'Em Trânsito', filterKey: 'em_rota' },
  { visual: 'cancelada', label: 'Cancelado', filterKey: 'cancelada' },
  { visual: 'coletada', label: 'Concluído', filterKey: 'coletada' },
  { visual: 'pendente', label: 'Pendente', filterKey: 'pendente_com_veic' },
  { visual: 'agendada', label: 'Ag. Distribuição', filterKey: 'agendada' },
  { visual: 'coletada_vinculada', label: 'Concluído e Vinculado', filterKey: 'vinculada' },
];

export function ColetasScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  onConvertToMinuta,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onConvertToMinuta: (prefill: MinutaPrefill) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const defaultBranch = useMemo(() => {
    if (data.workspace?.city && data.workspace?.state) {
      return `${data.workspace.city} - ${data.workspace.state}`;
    }
    return data.workspace?.city || 'Matriz';
  }, [data.workspace]);

  const defaultCityUf = useMemo(() => {
    if (data.workspace?.city && data.workspace?.state) {
      return `${data.workspace.city} / ${data.workspace.state}`;
    }
    return 'São Paulo / SP';
  }, [data.workspace]);

  const branchOptions = useMemo(() => {
    const set = new Set<string>([defaultBranch]);
    data.coletas.forEach((c) => {
      if (c.filialInclusao) set.add(c.filialInclusao);
      if (c.filialColeta) set.add(c.filialColeta);
    });
    return Array.from(set);
  }, [defaultBranch, data.coletas]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    data.coletas.forEach((c) => {
      if (c.cidadeUf) set.add(c.cidadeUf);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data.coletas]);

  const clientNameOptions = useMemo(() => {
    const set = new Set<string>();
    data.clients.forEach((c) => set.add(c.razaoSocial));
    data.coletas.forEach((c) => set.add(c.solicitante));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data.clients, data.coletas]);

  // Window state
  const [activeTab, setActiveTab] = useState<MainTab>('pesquisar');
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [lockedView, setLockedView] = useState(false);

  // Dropdown menus in toolbar
  const [openMenu, setOpenMenu] = useState<'print' | 'tools' | 'copy' | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const filterNumRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Filters state (Image 1)
  const currentYear = String(new Date().getFullYear());
  const [fAno, setFAno] = useState(currentYear);
  const [fNumero, setFNumero] = useState('');
  const [fAct, setFAct] = useState('');
  const [fFilialInc, setFFilialInc] = useState('');
  const [fDataDe, setFDataDe] = useState(addDaysISO(-30));
  const [fDataAte, setFDataAte] = useState(addDaysISO(30));
  const [fDoc, setFDoc] = useState('');
  const [fClienteResp, setFClienteResp] = useState('');
  const [fMunicipio, setFMunicipio] = useState('');
  const [fServico, setFServico] = useState('');
  const [fFilialColeta, setFFilialColeta] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fTipoPart, setFTipoPart] = useState('');
  const [fClientePart, setFClientePart] = useState('');
  const [fPrevMode, setFPrevMode] = useState<'datahora' | 'data'>('datahora');
  const [fDateBy, setFDateBy] = useState<'inclusao' | 'coleta'>('inclusao');
  const [fClienteEpp, setFClienteEpp] = useState(false);
  const [fGrupoEmp, setFGrupoEmp] = useState(false);
  const [fExibirNfs, setFExibirNfs] = useState(false);
  const [fLegendFilter, setFLegendFilter] = useState<string>('');

  // Selection & editing state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ColetaFormState>(() =>
    createEmptyColetaForm(defaultBranch, defaultCityUf),
  );
  const [obsDraft, setObsDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  // Modals
  const [printColeta, setPrintColeta] = useState<Coleta | null>(null);
  const [dispatchColeta, setDispatchColeta] = useState<Coleta | null>(null);
  const [emailColeta, setEmailColeta] = useState<Coleta | null>(null);
  const [attachColeta, setAttachColeta] = useState<Coleta | null>(null);
  const [confirmState, setConfirmState] = useState<{
    kind: 'cancelar' | 'excluir' | 'concluir';
    coleta: Coleta;
  } | null>(null);

  // Keep selected coleta reference live
  const selectedColeta = useMemo(
    () => data.coletas.find((c) => c.id === selectedId) ?? null,
    [data.coletas, selectedId],
  );

  const editingColeta = useMemo(
    () => (editingId ? data.coletas.find((c) => c.id === editingId) ?? null : null),
    [data.coletas, editingId],
  );

  // Sync obsDraft when selecting a coleta on Pesquisar
  useEffect(() => {
    if (formOpen) {
      setObsDraft(form.observacoes);
    } else if (selectedColeta) {
      setObsDraft(selectedColeta.observacoes || '');
    } else {
      setObsDraft('');
    }
  }, [formOpen, form.observacoes, selectedColeta]);

  // Filtered coletas
  const filteredColetas = useMemo(() => {
    const numQ = fNumero.trim().toLowerCase();
    const actQ = fAct.trim().toLowerCase();
    const docQ = fDoc.replace(/\D/g, '');
    const cliQ = fClienteResp.trim().toLowerCase();
    const partQ = fClientePart.trim().toLowerCase();
    const anoQ = fAno.trim();

    return data.coletas
      .filter((c) => {
        const refDate = fDateBy === 'coleta' ? c.dataColeta || '' : formatColetaCreatedAtDate(c);
        if (anoQ && refDate && !refDate.startsWith(anoQ)) return false;
        if (fDataDe && refDate && refDate < fDataDe) return false;
        if (fDataAte && refDate && refDate > fDataAte) return false;
        if (numQ && !c.numero.toLowerCase().includes(numQ)) return false;
        if (actQ && !(c.numeroAct || '').toLowerCase().includes(actQ)) return false;
        if (fFilialInc && (c.filialInclusao || defaultBranch) !== fFilialInc) return false;
        if (fFilialColeta && (c.filialColeta || c.filialInclusao || defaultBranch) !== fFilialColeta) return false;
        if (docQ) {
          const remD = (c.solicitanteDoc || '').replace(/\D/g, '');
          const destD = (c.destinatarioDoc || '').replace(/\D/g, '');
          if (!remD.includes(docQ) && !destD.includes(docQ)) return false;
        }
        if (cliQ && !c.solicitante.toLowerCase().includes(cliQ)) return false;
        if (fMunicipio && c.cidadeUf !== fMunicipio) return false;
        if (fServico && (c.servico || '') !== fServico) return false;
        if (fStatus && c.status !== fStatus) return false;
        if (fTipoPart && (c.participanteTipo || '') !== fTipoPart) return false;
        if (partQ && !(c.participanteNome || '').toLowerCase().includes(partQ)) return false;
        if (fClienteEpp && !c.clienteEpp) return false;
        if (fGrupoEmp && !c.participanteNome) return false;
        if (fLegendFilter) {
          const linked = getColetaLinkedInfo(c, data.minutas, data.manifestos);
          const vis = resolveColetaVisualStatus(
            c.status,
            Boolean(c.motoristaNome || c.veiculoPlaca),
            Boolean(linked.linkedMinuta),
          );
          if (fLegendFilter === 'elaboracao' && vis !== 'elaboracao') return false;
          if (fLegendFilter === 'pendente_com_veic' && vis !== 'pendente') return false;
          if (fLegendFilter === 'agendada' && vis !== 'agendada') return false;
          if (fLegendFilter === 'em_rota' && vis !== 'em_rota') return false;
          if (fLegendFilter === 'coletada' && vis !== 'coletada') return false;
          if (fLegendFilter === 'vinculada' && vis !== 'coletada_vinculada') return false;
          if (fLegendFilter === 'cancelada' && vis !== 'cancelada') return false;
        }
        return true;
      })
      .sort((a, b) => (b.dataColeta || '').localeCompare(a.dataColeta || '') || b.numero.localeCompare(a.numero));
  }, [
    data.coletas,
    data.minutas,
    data.manifestos,
    fAno,
    fNumero,
    fAct,
    fFilialInc,
    fDataDe,
    fDataAte,
    fDoc,
    fClienteResp,
    fMunicipio,
    fServico,
    fFilialColeta,
    fStatus,
    fTipoPart,
    fClientePart,
    fDateBy,
    fClienteEpp,
    fGrupoEmp,
    fLegendFilter,
    defaultBranch,
  ]);

  // Auto-select first row if current selection disappeared
  useEffect(() => {
    if (filteredColetas.length > 0 && !filteredColetas.some((c) => c.id === selectedId)) {
      setSelectedId(filteredColetas[0].id);
    }
  }, [filteredColetas, selectedId]);

  const activeTarget = editingColeta ?? selectedColeta;
  const activeLinked = useMemo(
    () =>
      activeTarget
        ? getColetaLinkedInfo(activeTarget, data.minutas, data.manifestos)
        : { linkedMinuta: null, linkedManifesto: null },
    [activeTarget, data.minutas, data.manifestos],
  );

  const activeCancelLock = useMemo(
    () =>
      activeTarget
        ? getColetaCancelLock(activeTarget, data.minutas, data.manifestos)
        : null,
    [activeTarget, data.minutas, data.manifestos],
  );
  const selectedCancelLock = useMemo(
    () =>
      selectedColeta
        ? getColetaCancelLock(selectedColeta, data.minutas, data.manifestos)
        : null,
    [selectedColeta, data.minutas, data.manifestos],
  );
  const editingCancelLock = useMemo(
    () =>
      editingColeta
        ? getColetaCancelLock(editingColeta, data.minutas, data.manifestos)
        : null,
    [editingColeta, data.minutas, data.manifestos],
  );

  const isEditingTerminalLocked =
    lockedView ||
    Boolean(editingColeta && (editingColeta.status === 'coletada' || editingColeta.status === 'cancelada'));

  const handlePatchForm = (patch: Partial<ColetaFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const handleResetFilters = () => {
    setFAno('');
    setFNumero('');
    setFAct('');
    setFFilialInc('');
    setFDataDe('');
    setFDataAte('');
    setFDoc('');
    setFClienteResp('');
    setFMunicipio('');
    setFServico('');
    setFFilialColeta('');
    setFStatus('');
    setFTipoPart('');
    setFClientePart('');
    setFClienteEpp(false);
    setFGrupoEmp(false);
    setFLegendFilter('');
    onNotify('Filtros limpos — exibindo todas as coletas.');
  };

  const handleNewColeta = () => {
    setEditingId(null);
    setLockedView(false);
    setForm(createEmptyColetaForm(defaultBranch, defaultCityUf));
    setFormOpen(true);
    setActiveTab('coleta');
    setOpenMenu(null);
  };

  const handleEditColeta = (c: Coleta) => {
    setSelectedId(c.id);
    setEditingId(c.id);
    setLockedView(false);
    setForm(coletaToFormState(c, defaultBranch, false));
    setFormOpen(true);
    setActiveTab('coleta');
    setOpenMenu(null);
  };

  const handleCopyAsNew = (c: Coleta) => {
    setEditingId(null);
    setLockedView(false);
    setForm(coletaToFormState(c, defaultBranch, true));
    setFormOpen(true);
    setActiveTab('coleta');
    setOpenMenu(null);
    onNotify(`Dados da coleta ${c.numero} copiados! Revise e clique em Salvar para gerar o novo pedido.`);
  };

  const handleCopyText = async (c: Coleta) => {
    const label = getColetaStatusLabelERP(
      c.status,
      Boolean(c.motoristaNome || c.veiculoPlaca),
    );
    const ok = await copyTextToClipboard(formatColetaClipboardText(c, label));
    setOpenMenu(null);
    onNotify(
      ok
        ? `Pedido de coleta ${c.numero} copiado para a área de transferência!`
        : 'Não foi possível copiar o pedido.',
      ok ? 'success' : 'error',
    );
  };

  const handleSaveForm = async () => {
    if (isEditingTerminalLocked) {
      onNotify('Coleta concluída ou cancelada está bloqueada para edição. Use Copiar Pedido.', 'error');
      return;
    }
    if (editingColeta && form.status === 'cancelada' && editingCancelLock?.locked) {
      onNotify(editingCancelLock.reason, 'error');
      return;
    }
    if (!form.solicitante.trim() || form.solicitante.trim().length < 2) {
      onNotify('Informe o Remetente / Solicitante da coleta.', 'error');
      setActiveTab('coleta');
      return;
    }
    if (!form.endereco.trim() || form.endereco.trim().length < 4) {
      onNotify('Informe o endereço completo da coleta (mínimo 4 caracteres).', 'error');
      setActiveTab('coleta');
      return;
    }
    if (!form.cidadeUf.trim()) {
      onNotify('Informe a Cidade / UF de origem.', 'error');
      setActiveTab('coleta');
      return;
    }
    setSaving(true);
    try {
      if (editingId && editingColeta) {
        const payload = buildColetaPayload(form, editingColeta.numero, false);
        await updateRecord('coletas', editingId, payload);
        await onRefresh();
        onNotify(`Coleta ${editingColeta.numero} atualizada com sucesso!`);
        setSelectedId(editingId);
      } else {
        const id = generateDocId('COL');
        const seqCol = data.workspace?.proximoColeta ?? 1001;
        const numero = generateSeqCode('COL', seqCol);
        const payload = buildColetaPayload(form, numero, true);
        await createRecord('coletas', id, uid, payload);
        await bumpWorkspaceCounter(uid, 'proximoColeta', seqCol + 1).catch(() => {});
        await onRefresh();
        setSelectedId(id);
        setEditingId(id);
        setForm((prev) => ({ ...prev, numero }));
        onNotify(`Pedido de coleta ${numero} cadastrado com sucesso!`);
      }
    } catch {
      onNotify('Erro ao salvar pedido de coleta. Verifique os campos.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveObservacoesOnly = async () => {
    if (formOpen) {
      handlePatchForm({ observacoes: obsDraft });
      if (editingId && !isEditingTerminalLocked) {
        setSaving(true);
        try {
          await updateRecord('coletas', editingId, { observacoes: obsDraft.slice(0, 400) });
          await onRefresh();
          onNotify('Observações salvas.');
        } catch {
          onNotify('Erro ao salvar observações.', 'error');
        } finally {
          setSaving(false);
        }
      } else {
        onNotify('Observações atualizadas no rascunho. Salve o pedido para gravar.');
      }
      return;
    }
    if (!selectedColeta) return;
    if (selectedColeta.status === 'coletada' || selectedColeta.status === 'cancelada') {
      onNotify('Não é possível alterar observações de coleta concluída/cancelada.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateRecord('coletas', selectedColeta.id, { observacoes: obsDraft.slice(0, 400) });
      await onRefresh();
      onNotify(`Observações da coleta ${selectedColeta.numero} salvas.`);
    } catch {
      onNotify('Erro ao salvar observações.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertColeta = (c: Coleta) => {
    setOpenMenu(null);
    onConvertToMinuta({
      sourceType: 'coleta',
      sourceId: c.id,
      sourceNumero: c.numero,
      numeroNfe: c.chaveNfe,
      remetente: c.solicitante,
      remetenteDoc: c.solicitanteDoc,
      remetenteEndereco: c.endereco,
      destinatario: c.destinatario,
      destinatarioDoc: c.destinatarioDoc,
      destinatarioEndereco: c.destinatarioEndereco,
      origem: c.cidadeUf,
      destino: c.destino,
      modal: c.modal === 'aereo' || c.modal === 'rodoviario' ? c.modal : undefined,
      volumes: c.volumes,
      pesoKg: c.pesoKg,
      cubagemM3: c.cubagemM3,
      observacoes: c.observacoes,
    });
  };

  const handleQuickStatus = async (c: Coleta, status: ColetaStatus, extra?: Record<string, unknown>) => {
    if (c.status === 'coletada' || c.status === 'cancelada') {
      onNotify('Esta coleta já está finalizada ou cancelada.', 'error');
      return;
    }
    if (status === 'cancelada') {
      const lock = getColetaCancelLock(c, data.minutas, data.manifestos);
      if (lock.locked) {
        onNotify(lock.reason, 'error');
        return;
      }
    }
    setBusyAction(true);
    try {
      await updateRecord('coletas', c.id, { status, ...(extra || {}) });
      await onRefresh();
      if (editingId === c.id) {
        setForm((prev) => ({
          ...prev,
          status,
          ...(typeof extra?.motoristaNome === 'string' ? { motoristaNome: extra.motoristaNome } : {}),
          ...(typeof extra?.veiculoPlaca === 'string' ? { veiculoPlaca: extra.veiculoPlaca } : {}),
          ...(typeof extra?.dataConclusao === 'string' ? { dataConclusao: extra.dataConclusao } : {}),
        }));
      }
      onNotify(`Coleta ${c.numero} atualizada para "${COLETA_STATUS_META[status].label}".`);
    } catch {
      onNotify('Erro ao atualizar status da coleta.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteColeta = async (c: Coleta) => {
    const lock = getColetaCancelLock(c, data.minutas, data.manifestos);
    if (lock.locked) {
      onNotify(lock.reason, 'error');
      return;
    }
    setBusyAction(true);
    try {
      await deleteRecord('coletas', c.id);
      if (editingId === c.id) {
        setEditingId(null);
        setFormOpen(false);
        setActiveTab('pesquisar');
      }
      if (selectedId === c.id) setSelectedId(null);
      await onRefresh();
      onNotify(`Coleta ${c.numero} excluída.`);
    } catch {
      onNotify('Falha ao excluir coleta.', 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleExportCsv = () => {
    setOpenMenu(null);
    exportToCsv(
      `coletas-${todayISO()}.csv`,
      [
        'Número',
        'ACT',
        'Filial',
        'Cliente / Remetente',
        'CNPJ/CPF Remetente',
        'Endereço Coleta',
        'Município Coleta',
        'Destinatário',
        'CNPJ/CPF Destinatário',
        'Destino',
        'Data Coleta',
        'Volumes',
        'Peso (kg)',
        'Motorista',
        'Placa',
        'NF-e',
        'Status',
      ],
      filteredColetas.map((c) => [
        c.numero,
        c.numeroAct || '',
        c.filialInclusao || defaultBranch,
        c.solicitante,
        c.solicitanteDoc || '',
        c.endereco,
        c.cidadeUf,
        c.destinatario || '',
        c.destinatarioDoc || '',
        c.destino || '',
        formatDateBR(c.dataColeta),
        c.volumes,
        c.pesoKg.toFixed(2).replace('.', ','),
        c.motoristaNome || '',
        c.veiculoPlaca || '',
        c.chaveNfe || '',
        COLETA_STATUS_META[c.status].label,
      ]),
    );
    onNotify(`${filteredColetas.length} registro(s) exportado(s) para CSV.`);
  };

  const brandLetter = (data.workspace?.companyName || 'T').trim().charAt(0).toUpperCase();
  const windowTitle =
    activeTab === 'coleta'
      ? editingColeta
        ? `Alterar Coleta — ${editingColeta.numero}`
        : 'Adicionar Coleta'
      : 'Consultar Coleta';

  const canModifySelected =
    Boolean(selectedColeta) &&
    selectedColeta!.status !== 'coletada' &&
    selectedColeta!.status !== 'cancelada';

  const totalVolumes = filteredColetas.reduce((s, c) => s + (c.volumes || 0), 0);
  const totalPeso = filteredColetas.reduce((s, c) => s + (c.pesoKg || 0), 0);

  const historyEvents = useMemo(() => {
    const target = activeTarget;
    if (!target) return [];
    const linked = getColetaLinkedInfo(target, data.minutas, data.manifestos);
    const items: Array<{ label: string; when: string; detail: string; tone: string }> = [
      {
        label: 'Inclusão do Pedido de Coleta',
        when: formatColetaCreatedAtBR(target),
        detail: `${target.numero} incluída na filial ${target.filialInclusao || defaultBranch} · Solicitante: ${target.solicitante}`,
        tone: 'text-[#1565C0]',
      },
    ];
    if (target.origemCotacaoNumero) {
      items.push({
        label: `Gerada pela Cotação ${target.origemCotacaoNumero}`,
        when: formatDateBR(target.dataColeta),
        detail: `Aprovação comercial via ${APPROVAL_CHANNEL_LABEL[target.aprovadoPorCanal || 'manual'] || 'Manual'}`,
        tone: 'text-[#C2410C]',
      });
    }
    if (target.motoristaNome || target.veiculoPlaca) {
      items.push({
        label: 'Veículo / Motorista Vinculado',
        when: formatDateBR(target.dataColeta),
        detail: `Motorista: ${target.motoristaNome || '—'} · Placa: ${target.veiculoPlaca || '—'}`,
        tone: 'text-[#1E3B59]',
      });
    }
    if (linked.linkedManifesto) {
      items.push({
        label: `Em Viagem / Manifesto ${linked.linkedManifesto.numero}`,
        when: formatDateBR(linked.linkedManifesto.dataSaida),
        detail: `${linked.linkedManifesto.origem} → ${linked.linkedManifesto.destino} · Placa ${linked.linkedManifesto.veiculoPlaca}`,
        tone: 'text-[#1565C0]',
      });
    }
    if (linked.linkedMinuta) {
      items.push({
        label: `Vinculada ao CT-e / Minuta ${linked.linkedMinuta.numero}`,
        when: formatDateBR(linked.linkedMinuta.previsaoEntrega),
        detail: `NF-e: ${linked.linkedMinuta.numeroNfe} · Valor frete: ${formatBRL(linked.linkedMinuta.valorFrete)}`,
        tone: 'text-emerald-800',
      });
    }
    if (target.status === 'coletada') {
      items.push({
        label: 'Coleta Concluída',
        when: target.dataConclusao ? target.dataConclusao.replace('T', ' ') : formatDateBR(target.dataColeta),
        detail: `Mercadoria coletada (${target.volumes} vol · ${formatKg(target.pesoKg)}).`,
        tone: 'text-emerald-800',
      });
    }
    if (target.status === 'cancelada') {
      items.push({
        label: 'Pedido Cancelado',
        when: formatDateBR(target.dataColeta),
        detail: 'Pedido marcado como cancelado no sistema.',
        tone: 'text-red-700',
      });
    }
    if (target.observacoes) {
      items.push({
        label: 'Observação Registrada',
        when: '—',
        detail: target.observacoes,
        tone: 'text-slate-700',
      });
    }
    return items;
  }, [activeTarget, data.minutas, data.manifestos, defaultBranch]);

  return (
    <div
      className={
        maximized
          ? 'fixed inset-0 z-[90] p-1 bg-slate-900/50 flex flex-col'
          : 'flex flex-col min-h-[calc(100vh-145px)]'
      }
    >
      {/* Classic Windows ERP Frame */}
      <div className="flex flex-col flex-1 bg-[#DCE8F5] border border-[#6F95C0] rounded-[3px] shadow-sm overflow-hidden select-none">
        {/* Title Bar (matches screenshots) */}
        <div className="h-[26px] px-2 bg-gradient-to-b from-[#D9E8F7] via-[#B7D2EE] to-[#9FC1E5] border-b border-[#7FA3CA] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-4 h-4 rounded-full bg-gradient-to-b from-[#D9534F] to-[#991B1B] text-white text-[10px] font-black inline-flex items-center justify-center border border-[#7A1414] shrink-0"
              title="Rotina #382"
            >
              {brandLetter}
            </span>
            <span className="text-[12px] font-bold text-[#1B3A5C] truncate">
              {windowTitle}
            </span>
            <span className="text-[10px] font-mono text-[#3E5F82] hidden sm:inline">
              [#382]
            </span>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                title={isFavorite ? 'Remover dos favoritos' : 'Favoritar tela #382'}
                className="p-0.5 text-[#5D7B9D] hover:text-[#D97706] cursor-pointer"
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMinimized((v) => !v)}
              title="Minimizar / Restaurar"
              className="w-5 h-4 bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] border border-[#7F9DB9] rounded-[2px] inline-flex items-center justify-center text-[#1B3A5C] cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMinimized(false);
                setMaximized((v) => !v);
              }}
              title={maximized ? 'Restaurar tamanho' : 'Maximizar tela'}
              className="w-5 h-4 bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] border border-[#7F9DB9] rounded-[2px] inline-flex items-center justify-center text-[#1B3A5C] cursor-pointer"
            >
              {maximized ? <Minimize2 className="w-2.5 h-2.5" /> : <Maximize2 className="w-2.5 h-2.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                if (formOpen) {
                  setFormOpen(false);
                  setActiveTab('pesquisar');
                } else {
                  setMinimized(false);
                }
              }}
              title="Fechar aba atual"
              className="w-5 h-4 bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] hover:from-[#F09A91] hover:to-[#C84B3D] hover:text-white border border-[#7F9DB9] rounded-[2px] inline-flex items-center justify-center text-[#1B3A5C] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        {!minimized && (
          <>
            {/* Top Icon Toolbar (faithful to Image 1 & 2, 100% functional) */}
            <div
              ref={toolbarRef}
              className="relative px-1.5 py-1 bg-gradient-to-b from-[#F0F6FC] to-[#CEE0F2] border-b border-[#9BB6D3] flex items-center justify-between gap-1 overflow-x-auto shrink-0"
            >
              <div className="flex items-center gap-0.5 flex-nowrap">
                <button
                  type="button"
                  title="Executar Pesquisa / Atualizar lista"
                  onClick={() => {
                    if (activeTab === 'coleta') {
                      void handleSaveForm();
                    } else {
                      void onRefresh().then(() => onNotify('Lista de coletas atualizada.'));
                    }
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <FolderSearch className="w-4 h-4 text-[#B47B2B]" />
                </button>
                <button
                  type="button"
                  title="Consultar (ir para filtros)"
                  onClick={() => {
                    setActiveTab('pesquisar');
                    setTimeout(() => filterNumRef.current?.focus(), 40);
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <Search className="w-4 h-4 text-[#3B6EA5]" />
                </button>
                <button
                  type="button"
                  title="Limpar todos os filtros"
                  onClick={handleResetFilters}
                  className={TOOLBAR_BTN_CLS}
                >
                  <FilterX className="w-4 h-4 text-[#D97706]" />
                </button>
                <button
                  type="button"
                  title="Nova Ordem de Coleta"
                  onClick={handleNewColeta}
                  className={TOOLBAR_BTN_CLS}
                >
                  <FilePlus2 className="w-4 h-4 text-[#1565C0]" />
                </button>

                {/* Imprimir Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    title="Imprimir Romaneio / Exportar"
                    onClick={() => setOpenMenu((m) => (m === 'print' ? null : 'print'))}
                    className={`${TOOLBAR_BTN_CLS} w-auto px-1 gap-0.5`}
                  >
                    <Printer className="w-4 h-4 text-[#334155]" />
                    <ChevronDown className="w-2.5 h-2.5 text-[#334155]" />
                  </button>
                  {openMenu === 'print' && (
                    <div className="absolute left-0 top-full mt-0.5 z-50 w-52 bg-[#F4F8FC] border border-[#7F9DB9] shadow-lg text-[11px] py-0.5">
                      <button
                        type="button"
                        disabled={!activeTarget}
                        onClick={() => {
                          setOpenMenu(null);
                          if (activeTarget) setPrintColeta(activeTarget);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        Imprimir Romaneio da Coleta
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          window.print();
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                      >
                        Imprimir Lista em Tela
                      </button>
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                      >
                        Exportar Resultado (.CSV)
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!activeTarget}
                  title="Enviar E-mail da coleta selecionada"
                  onClick={() => {
                    if (activeTarget) setEmailColeta(activeTarget);
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <Mail className="w-4 h-4 text-[#475569]" />
                </button>

                <span className="h-5 w-px bg-[#9BB6D3] mx-0.5" />

                <button
                  type="button"
                  title="Exportar lista filtrada para CSV"
                  onClick={handleExportCsv}
                  className={TOOLBAR_BTN_CLS}
                >
                  <List className="w-4 h-4 text-[#2E7D32]" />
                </button>

                {/* Ferramentas Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    title="Ferramentas e Ações (Copiar, Gerar CT-e, Excluir)"
                    onClick={() => setOpenMenu((m) => (m === 'tools' ? null : 'tools'))}
                    className={`${TOOLBAR_BTN_CLS} w-auto px-1 gap-0.5`}
                  >
                    <Wrench className="w-4 h-4 text-[#1E4E79]" />
                    <ChevronDown className="w-2.5 h-2.5 text-[#1E4E79]" />
                  </button>
                  {openMenu === 'tools' && (
                    <div className="absolute left-0 top-full mt-0.5 z-50 w-56 bg-[#F4F8FC] border border-[#7F9DB9] shadow-lg text-[11px] py-0.5">
                      <button
                        type="button"
                        disabled={!activeTarget}
                        onClick={() => activeTarget && handleCopyAsNew(activeTarget)}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer flex items-center gap-1.5 font-semibold"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copiar Pedido (Duplicar p/ Novo)
                      </button>
                      <button
                        type="button"
                        disabled={!activeTarget}
                        onClick={() => activeTarget && void handleCopyText(activeTarget)}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Copiar Texto (Área de Transferência)
                      </button>
                      <div className="my-0.5 border-t border-[#C4D4E5]" />
                      <button
                        type="button"
                        disabled={!activeTarget || activeTarget.status === 'cancelada'}
                        onClick={() => activeTarget && handleConvertColeta(activeTarget)}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        Gerar CT-e / Minuta (#001)
                      </button>
                      <button
                        type="button"
                        disabled={!activeTarget}
                        onClick={() => activeTarget && handleEditColeta(activeTarget)}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        Abrir / Editar Pedido
                      </button>
                      <div className="my-0.5 border-t border-[#C4D4E5]" />
                      <button
                        type="button"
                        disabled={!activeTarget || Boolean(activeCancelLock?.locked)}
                        title={activeCancelLock?.locked ? activeCancelLock.reason : 'Excluir pedido selecionado'}
                        onClick={() => {
                          setOpenMenu(null);
                          if (activeCancelLock?.locked) {
                            onNotify(activeCancelLock.reason, 'error');
                            return;
                          }
                          if (activeTarget) {
                            setConfirmState({ kind: 'excluir', coleta: activeTarget });
                          }
                        }}
                        className="w-full text-left px-2.5 py-1.5 text-red-700 hover:bg-[#D93025] hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        Excluir Pedido Selecionado
                      </button>
                    </div>
                  )}
                </div>

                {/* Botão direto de Copiar Pedido de Coleta */}
                <div className="relative">
                  <button
                    type="button"
                    disabled={!activeTarget}
                    title="Copiar Pedido de Coleta"
                    onClick={() => setOpenMenu((m) => (m === 'copy' ? null : 'copy'))}
                    className={`${TOOLBAR_BTN_CLS} w-auto px-1.5 gap-1 text-[11px] font-bold text-[#1565C0] border border-[#9BB6D3] bg-gradient-to-b from-white to-[#DCEBFA] hover:from-[#FFFFFF] hover:to-[#BED9F5] ml-0.5`}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Copiar</span>
                  </button>
                  {openMenu === 'copy' && activeTarget && (
                    <div className="absolute left-0 top-full mt-0.5 z-50 w-56 bg-[#F4F8FC] border border-[#7F9DB9] shadow-lg text-[11px] py-0.5">
                      <button
                        type="button"
                        onClick={() => handleCopyAsNew(activeTarget)}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer font-semibold"
                      >
                        Duplicar como Novo Pedido
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(activeTarget)}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-[#0A74DA] hover:text-white cursor-pointer"
                      >
                        Copiar Dados (Texto)
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!activeTarget || activeTarget.status === 'coletada' || activeTarget.status === 'cancelada'}
                  title="Despachar / Colocar Em Trânsito"
                  onClick={() => {
                    if (activeTarget) setDispatchColeta(activeTarget);
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <Truck className="w-4 h-4 text-[#475569]" />
                </button>
                <button
                  type="button"
                  disabled={!activeTarget || activeTarget.status === 'cancelada'}
                  title="Gerar CT-e / Minuta (#001)"
                  onClick={() => activeTarget && handleConvertColeta(activeTarget)}
                  className={TOOLBAR_BTN_CLS}
                >
                  <ClipboardCheck className="w-4 h-4 text-[#2B68A6]" />
                </button>
                <button
                  type="button"
                  disabled={!activeTarget}
                  title="Anexos, NF-e e Vínculos"
                  onClick={() => activeTarget && setAttachColeta(activeTarget)}
                  className={TOOLBAR_BTN_CLS}
                >
                  <Paperclip className="w-4 h-4 text-[#475569]" />
                </button>

                <span className="h-5 w-px bg-[#9BB6D3] mx-0.5" />

                <button
                  type="button"
                  disabled={!activeTarget || Boolean(activeCancelLock?.locked)}
                  title={activeCancelLock?.locked ? activeCancelLock.reason : 'Cancelar Coleta'}
                  onClick={() => {
                    if (activeCancelLock?.locked) {
                      onNotify(activeCancelLock.reason, 'error');
                      return;
                    }
                    if (activeTarget) setConfirmState({ kind: 'cancelar', coleta: activeTarget });
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <XCircle className="w-4 h-4 text-[#D93025]" />
                </button>
                <button
                  type="button"
                  disabled={!activeTarget || activeTarget.status === 'coletada' || activeTarget.status === 'cancelada'}
                  title="Concluir Coleta (marcar como Coletada)"
                  onClick={() => {
                    if (activeTarget) setConfirmState({ kind: 'concluir', coleta: activeTarget });
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <CheckCircle2 className="w-4 h-4 text-[#4E7E36]" />
                </button>
                <button
                  type="button"
                  disabled={!activeTarget}
                  title="Editar Coleta selecionada"
                  onClick={() => activeTarget && handleEditColeta(activeTarget)}
                  className={TOOLBAR_BTN_CLS}
                >
                  <FileEdit className="w-4 h-4 text-[#334155]" />
                </button>
                <button
                  type="button"
                  disabled={!activeTarget && !formOpen}
                  title="Abrir aba Observações"
                  onClick={() => setActiveTab('observacoes')}
                  className={TOOLBAR_BTN_CLS}
                >
                  <StickyNote className="w-4 h-4 text-[#7C5A2B]" />
                </button>
                <button
                  type="button"
                  disabled={!activeTarget || activeTarget.status !== 'pendente'}
                  title="Confirmar / Agendar Coleta (OK)"
                  onClick={() => {
                    if (activeTarget) void handleQuickStatus(activeTarget, 'agendada');
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <span className="w-4 h-4 rounded-full bg-[#4E7E36] text-white text-[8px] font-black inline-flex items-center justify-center">
                    ok
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!activeTarget}
                  title="Abrir aba Histórico"
                  onClick={() => setActiveTab('historico')}
                  className={TOOLBAR_BTN_CLS}
                >
                  <Clock className="w-4 h-4 text-[#334155]" />
                </button>
                <button
                  type="button"
                  title={lockedView ? 'Desbloquear edição' : 'Alternar bloqueio de edição / Detalhes'}
                  onClick={() => {
                    if (activeTab === 'coleta') {
                      setLockedView((v) => !v);
                    } else {
                      setDetailsOpen((v) => !v);
                    }
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  {lockedView ? (
                    <Lock className="w-4 h-4 text-[#B45309]" />
                  ) : (
                    <Unlock className="w-4 h-4 text-[#475569]" />
                  )}
                </button>
              </div>

              {/* Right-aligned + ✓ ✕ (exact match to screenshots) */}
              <div className="flex items-center gap-1 shrink-0 pl-2">
                <button
                  type="button"
                  title="Adicionar Coleta (Nova)"
                  onClick={handleNewColeta}
                  className={TOOLBAR_BTN_CLS}
                >
                  <Plus className="w-5 h-5 text-[#3B873E] stroke-[3]" />
                </button>
                <button
                  type="button"
                  disabled={saving || busyAction || (activeTab !== 'coleta' && activeTab !== 'observacoes' && !canModifySelected)}
                  title={
                    activeTab === 'coleta'
                      ? 'Gravar / Salvar Coleta'
                      : activeTab === 'observacoes'
                        ? 'Salvar Observações'
                        : 'Concluir Coleta Selecionada'
                  }
                  onClick={() => {
                    if (activeTab === 'coleta') {
                      void handleSaveForm();
                    } else if (activeTab === 'observacoes') {
                      void handleSaveObservacoesOnly();
                    } else if (selectedColeta && canModifySelected) {
                      setConfirmState({ kind: 'concluir', coleta: selectedColeta });
                    }
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <Check className="w-5 h-5 text-[#4E7E36] stroke-[3]" />
                </button>
                <button
                  type="button"
                  disabled={
                    !(formOpen && activeTab !== 'pesquisar') &&
                    (!selectedColeta || Boolean(selectedCancelLock?.locked))
                  }
                  title={
                    formOpen && activeTab !== 'pesquisar'
                      ? 'Cancelar edição e voltar para Pesquisa'
                      : selectedCancelLock?.locked
                        ? selectedCancelLock.reason
                        : 'Cancelar Coleta Selecionada'
                  }
                  onClick={() => {
                    if (formOpen && activeTab !== 'pesquisar') {
                      setFormOpen(false);
                      setEditingId(null);
                      setActiveTab('pesquisar');
                    } else if (selectedColeta && selectedCancelLock?.locked) {
                      onNotify(selectedCancelLock.reason, 'error');
                    } else if (selectedColeta && canModifySelected) {
                      setConfirmState({ kind: 'cancelar', coleta: selectedColeta });
                    }
                  }}
                  className={TOOLBAR_BTN_CLS}
                >
                  <X className="w-5 h-5 text-[#C62828] stroke-[3]" />
                </button>
              </div>
            </div>

            {/* Tabs Row (yellow top highlight on active tab, exact match to screenshots) */}
            <div className="px-1 pt-1 bg-[#DCE8F5] flex items-end gap-0.5 border-b border-[#8FA9C7] shrink-0">
              {(
                [
                  { id: 'pesquisar' as const, label: 'Pesquisar', show: true },
                  { id: 'coleta' as const, label: 'Coleta', show: formOpen },
                  { id: 'observacoes' as const, label: 'Observações', show: formOpen || Boolean(selectedColeta) },
                  { id: 'historico' as const, label: 'Histórico', show: true },
                ] as const
              )
                .filter((t) => t.show)
                .map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3 py-1 text-[11px] rounded-t-[2px] border border-b-0 cursor-pointer relative ${
                        active
                          ? 'bg-[#EEF5FC] border-[#8FA9C7] border-t-2 border-t-[#F2B233] font-bold text-[#0F2440] -mb-px pb-[5px] z-10'
                          : 'bg-[#C7DAEE] border-[#9BB6D3] text-[#28425E] hover:bg-[#D8E7F6]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
            </div>

            {/* TAB CONTENT: PESQUISAR (Image 1) */}
            {activeTab === 'pesquisar' && (
              <div className="flex flex-col flex-1 min-h-0 bg-[#DCE8F5] select-text">
                {/* Filtros + Opções */}
                <div className="p-2 grid grid-cols-1 xl:grid-cols-12 gap-2 shrink-0">
                  <fieldset className={`${xpGroupBoxCls} xl:col-span-9`}>
                    <legend className={xpLegendCls}>Filtros</legend>
                    <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-1.5 items-end">
                      <div className="col-span-1">
                        <label className={xpLabelCls}>Ano:</label>
                        <input
                          type="text"
                          maxLength={4}
                          value={fAno}
                          onChange={(e) => setFAno(e.target.value.replace(/\D/g, ''))}
                          placeholder="Todos"
                          className={`${xpInputCls} font-mono`}
                        />
                      </div>
                      <div className="col-span-1 sm:col-span-2">
                        <label className={xpLabelCls}>Número:</label>
                        <input
                          ref={filterNumRef}
                          type="text"
                          value={fNumero}
                          onChange={(e) => setFNumero(e.target.value)}
                          placeholder="COL-..."
                          className={`${xpInputCls} font-mono`}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className={xpLabelCls}>Número ACT:</label>
                        <input
                          type="text"
                          value={fAct}
                          onChange={(e) => setFAct(e.target.value)}
                          className={`${xpInputCls} font-mono`}
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-3">
                        <label className={xpLabelCls}>Filial de Inclusão:</label>
                        <div className="flex gap-0.5">
                          <select
                            value={fFilialInc}
                            onChange={(e) => setFFilialInc(e.target.value)}
                            className={xpSelectCls}
                          >
                            <option value="">Todos...</option>
                            {branchOptions.map((b) => (
                              <option key={b} value={b}>{b}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setFFilialInc('')}
                            className={xpClearBtnCls}
                            title="Limpar filial"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="col-span-2">
                        <label className={xpLabelCls}>Período para Consulta de:</label>
                        <div className="flex gap-0.5">
                          <input
                            type="date"
                            value={fDataDe}
                            onChange={(e) => setFDataDe(e.target.value)}
                            className={`${xpInputCls} font-mono text-[10px]`}
                          />
                          <button
                            type="button"
                            onClick={() => setFDataDe('')}
                            className={xpClearBtnCls}
                            title="Limpar data inicial"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="col-span-2">
                        <label className={xpLabelCls}>Até:</label>
                        <div className="flex gap-0.5">
                          <input
                            type="date"
                            value={fDataAte}
                            onChange={(e) => setFDataAte(e.target.value)}
                            className={`${xpInputCls} font-mono text-[10px]`}
                          />
                          <button
                            type="button"
                            onClick={() => setFDataAte('')}
                            className={xpClearBtnCls}
                            title="Limpar data final"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Linha 2 */}
                      <div className="col-span-2 sm:col-span-3">
                        <label className={xpLabelCls}>CGC / CPF:</label>
                        <input
                          type="text"
                          value={fDoc}
                          onChange={(e) => setFDoc(e.target.value)}
                          placeholder="CNPJ ou CPF"
                          className={`${xpInputCls} font-mono`}
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-5">
                        <label className={xpLabelCls}>Cliente Responsável:</label>
                        <div className="flex gap-0.5">
                          <select
                            value={fClienteResp}
                            onChange={(e) => setFClienteResp(e.target.value)}
                            className={xpSelectCls}
                          >
                            <option value="">Todos...</option>
                            {clientNameOptions.map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setFClienteResp('')}
                            className={xpClearBtnCls}
                            title="Limpar cliente"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-4">
                        <label className={xpLabelCls}>Município de Coleta:</label>
                        <div className="flex gap-0.5">
                          <select
                            value={fMunicipio}
                            onChange={(e) => setFMunicipio(e.target.value)}
                            className={xpSelectCls}
                          >
                            <option value="">Todos...</option>
                            {cityOptions.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setFMunicipio('')}
                            className={xpClearBtnCls}
                            title="Limpar município"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Linha 3 */}
                      <div className="col-span-2 sm:col-span-4">
                        <label className={xpLabelCls}>Serviço:</label>
                        <div className="flex gap-0.5">
                          <select
                            value={fServico}
                            onChange={(e) => setFServico(e.target.value)}
                            className={xpSelectCls}
                          >
                            <option value="">Todos...</option>
                            {SERVICOS_OPTIONS.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setFServico('')}
                            className={xpClearBtnCls}
                            title="Limpar serviço"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-4">
                        <label className={xpLabelCls}>Filial Coleta:</label>
                        <div className="flex gap-0.5">
                          <select
                            value={fFilialColeta}
                            onChange={(e) => setFFilialColeta(e.target.value)}
                            className={xpSelectCls}
                          >
                            <option value="">Todos...</option>
                            {branchOptions.map((b) => (
                              <option key={b} value={b}>{b}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setFFilialColeta('')}
                            className={xpClearBtnCls}
                            title="Limpar filial coleta"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-4">
                        <label className={xpLabelCls}>Status:</label>
                        <div className="flex gap-0.5">
                          <select
                            value={fStatus}
                            onChange={(e) => {
                              setFStatus(e.target.value);
                              setFLegendFilter('');
                            }}
                            className={xpSelectCls}
                          >
                            <option value="">Todos...</option>
                            <option value="pendente">Em Elaboração / Pendente</option>
                            <option value="agendada">Ag. Distribuição</option>
                            <option value="em_rota">Em Trânsito</option>
                            <option value="coletada">Concluído (Coletada)</option>
                            <option value="cancelada">Cancelado</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setFStatus('');
                              setFLegendFilter('');
                            }}
                            className={xpClearBtnCls}
                            title="Limpar status"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Linha 4 */}
                      <div className="col-span-2 sm:col-span-4">
                        <label className={xpLabelCls}>Tipo de Participante:</label>
                        <div className="flex gap-0.5">
                          <select
                            value={fTipoPart}
                            onChange={(e) => setFTipoPart(e.target.value)}
                            className={xpSelectCls}
                          >
                            <option value="">Todos...</option>
                            {PARTICIPANTE_TIPOS.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setFTipoPart('')}
                            className={xpClearBtnCls}
                            title="Limpar tipo participante"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-8">
                        <label className={xpLabelCls}>Cliente Participante:</label>
                        <div className="flex gap-0.5">
                          <select
                            value={fClientePart}
                            onChange={(e) => setFClientePart(e.target.value)}
                            className={xpSelectCls}
                          >
                            <option value="">Todos...</option>
                            {clientNameOptions.map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setFClientePart('')}
                            className={xpClearBtnCls}
                            title="Limpar participante"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </fieldset>

                  {/* Opções */}
                  <fieldset className={`${xpGroupBoxCls} xl:col-span-3 text-[11px]`}>
                    <legend className={xpLegendCls}>Opções</legend>
                    <div className="space-y-1.5 pt-0.5">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="text-[#142840] font-medium">Prev.chegada:</span>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="prevMode"
                            checked={fPrevMode === 'datahora'}
                            onChange={() => setFPrevMode('datahora')}
                            className="accent-[#2B68A6]"
                          />
                          Data / Hora
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="prevMode"
                            checked={fPrevMode === 'data'}
                            onChange={() => setFPrevMode('data')}
                            className="accent-[#2B68A6]"
                          />
                          Apenas data
                        </label>
                      </div>

                      <div className="flex items-start gap-2 pt-0.5">
                        <span className="text-[#142840] font-medium shrink-0">Filtrar por:</span>
                        <div className="space-y-1">
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="radio"
                              name="dateBy"
                              checked={fDateBy === 'inclusao'}
                              onChange={() => setFDateBy('inclusao')}
                              className="accent-[#2B68A6]"
                            />
                            Data de Inclusão
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="radio"
                              name="dateBy"
                              checked={fDateBy === 'coleta'}
                              onChange={() => setFDateBy('coleta')}
                              className="accent-[#2B68A6]"
                            />
                            Data da coleta
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer pt-0.5">
                            <input
                              type="checkbox"
                              checked={fClienteEpp}
                              onChange={(e) => setFClienteEpp(e.target.checked)}
                              className="accent-[#2B68A6]"
                            />
                            Cliente EPP
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={fGrupoEmp}
                              onChange={(e) => setFGrupoEmp(e.target.checked)}
                              className="accent-[#2B68A6]"
                            />
                            Grupo Empresarial
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={fExibirNfs}
                              onChange={(e) => setFExibirNfs(e.target.checked)}
                              className="accent-[#2B68A6]"
                            />
                            Exibir NFS vinculadas
                          </label>
                        </div>
                      </div>
                    </div>
                  </fieldset>
                </div>

                {/* Classic Spreadsheet Data Grid */}
                <div className="flex-1 min-h-[260px] mx-2 border border-[#7F9DB9] bg-white overflow-auto">
                  <table className="w-full min-w-[1120px] text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 z-10 bg-gradient-to-b from-[#F0F5FA] to-[#D6E4F2] border-b border-[#9BB6D3] text-[#142840]">
                      <tr>
                        <th className="w-5 py-1 px-1 border-r border-[#C4D4E5]" />
                        <th className="w-7 py-1 px-1 border-r border-[#C4D4E5] text-center font-semibold">S</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Número</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Número ACT</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Cliente</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">CNPJ/CPF Remetente</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Remetente</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">CNPJ/CPF Destinatário</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Destinatário</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Município Coleta</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Data Coleta</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Motorista / Placa</th>
                        {fExibirNfs && (
                          <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">NF-e</th>
                        )}
                        <th className="py-1 px-2 font-semibold whitespace-nowrap text-right">Vol / Peso</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredColetas.length === 0 ? (
                        <tr>
                          <td colSpan={fExibirNfs ? 14 : 13} className="py-10 text-center text-slate-600">
                            Nenhum pedido de coleta encontrado com os filtros selecionados.{' '}
                            <button
                              type="button"
                              onClick={handleResetFilters}
                              className="text-[#1565C0] font-semibold underline cursor-pointer ml-1"
                            >
                              Limpar filtros
                            </button>
                          </td>
                        </tr>
                      ) : (
                        filteredColetas.map((c) => {
                          const isSelected = c.id === selectedId;
                          const linked = getColetaLinkedInfo(c, data.minutas, data.manifestos);
                          const visual = resolveColetaVisualStatus(
                            c.status,
                            Boolean(c.motoristaNome || c.veiculoPlaca),
                            Boolean(linked.linkedMinuta),
                          );
                          const statusLabel = getColetaStatusLabelERP(
                            c.status,
                            Boolean(c.motoristaNome || c.veiculoPlaca),
                          );
                          const parsedNfe = c.chaveNfe ? parseNfeBarcode(c.chaveNfe) : null;

                          return (
                            <tr
                              key={c.id}
                              onClick={() => setSelectedId(c.id)}
                              onDoubleClick={() => handleEditColeta(c)}
                              className={`border-b border-[#E3ECF5] cursor-pointer ${
                                isSelected
                                  ? 'bg-[#0A74DA] text-white'
                                  : 'bg-white text-[#111827] hover:bg-[#EAF3FD]'
                              }`}
                            >
                              <td className={`px-1 text-center border-r text-[9px] ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5] bg-[#F1F6FB] text-[#0F172A]'}`}>
                                {isSelected ? '▶' : ''}
                              </td>
                              <td className={`py-0.5 px-1 text-center border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`}>
                                <div className="inline-flex items-center justify-center">
                                  <ColetaStatusIcon visual={visual} title={statusLabel} />
                                </div>
                              </td>
                              <td className={`py-0.5 px-2 font-mono whitespace-nowrap border-r ${isSelected ? 'border-[#338FE6] font-bold' : 'border-[#E3ECF5]'}`}>
                                {c.numero}
                              </td>
                              <td className={`py-0.5 px-2 font-mono whitespace-nowrap border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`}>
                                {c.numeroAct ? `${c.numeroAct}${c.serieAct ? `-${c.serieAct}` : ''}` : ''}
                              </td>
                              <td className={`py-0.5 px-2 whitespace-nowrap max-w-[200px] truncate border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`} title={c.solicitante}>
                                {c.solicitante}
                              </td>
                              <td className={`py-0.5 px-2 font-mono whitespace-nowrap border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`}>
                                {c.solicitanteDoc || ''}
                              </td>
                              <td className={`py-0.5 px-2 whitespace-nowrap max-w-[210px] truncate border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`} title={c.solicitante}>
                                {c.solicitante}
                              </td>
                              <td className={`py-0.5 px-2 font-mono whitespace-nowrap border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`}>
                                {c.destinatarioDoc || ''}
                              </td>
                              <td className={`py-0.5 px-2 whitespace-nowrap max-w-[200px] truncate border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`} title={c.destinatario || ''}>
                                {c.destinatario || ''}
                              </td>
                              <td className={`py-0.5 px-2 whitespace-nowrap border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`}>
                                {c.cidadeUf}
                              </td>
                              <td className={`py-0.5 px-2 font-mono whitespace-nowrap border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`}>
                                {formatDateBR(c.dataColeta)}
                                {fPrevMode === 'datahora' && c.janela ? ` ${c.janela.slice(0, 5)}` : ''}
                              </td>
                              <td className={`py-0.5 px-2 whitespace-nowrap border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`}>
                                {[c.veiculoPlaca, c.motoristaNome].filter(Boolean).join(' · ')}
                              </td>
                              {fExibirNfs && (
                                <td className={`py-0.5 px-2 font-mono whitespace-nowrap border-r ${isSelected ? 'border-[#338FE6]' : 'border-[#E3ECF5]'}`}>
                                  {parsedNfe?.isChave44 ? parsedNfe.numeroNfe : c.chaveNfe || ''}
                                </td>
                              )}
                              <td className="py-0.5 px-2 font-mono whitespace-nowrap text-right">
                                {c.volumes} · {formatKg(c.pesoKg)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Expandable Bottom Bar: ▶ Detalhes da Coleta */}
                <div className="mx-2 mt-1.5 border border-[#9BB6D3] bg-[#E8F1FA] shrink-0">
                  <button
                    type="button"
                    onClick={() => setDetailsOpen((v) => !v)}
                    className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-bold text-[#1B3A5C] hover:bg-[#DCE8F5] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1">
                      {detailsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Detalhes da Coleta
                      {selectedColeta ? (
                        <span className="font-mono font-normal text-[#334E68] ml-1">
                          — {selectedColeta.numero} ({selectedColeta.solicitante})
                        </span>
                      ) : null}
                    </span>
                    <span className="font-mono font-normal text-[#334E68]">
                      {totalVolumes} vol · {formatKg(totalPeso)}
                    </span>
                  </button>
                  {detailsOpen && selectedColeta && (
                    <div className="px-2.5 py-2 border-t border-[#B0C6DF] bg-[#F4F8FC] text-[11px] flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 flex-1">
                        <div>
                          <span className="text-slate-600 block text-[10px]">Endereço Coleta:</span>
                          <span className="font-semibold text-[#111827]">{selectedColeta.endereco} — {selectedColeta.cidadeUf}</span>
                        </div>
                        <div>
                          <span className="text-slate-600 block text-[10px]">Entrega / Destino:</span>
                          <span className="font-semibold text-[#111827]">{selectedColeta.destinatario || selectedColeta.destino || '—'}</span>
                        </div>
                        <div>
                          <span className="text-slate-600 block text-[10px]">Motorista / Placa:</span>
                          <span className="font-semibold text-[#111827]">
                            {selectedColeta.motoristaNome || '—'} {selectedColeta.veiculoPlaca ? `(${selectedColeta.veiculoPlaca})` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-600 block text-[10px]">Observações:</span>
                          <span className="text-[#111827] truncate block">{selectedColeta.observacoes || '—'}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyAsNew(selectedColeta)}
                          className="h-[22px] px-2.5 border border-[#7F9DB9] bg-gradient-to-b from-white to-[#CFE0F2] text-[#1565C0] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          Copiar Pedido
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(selectedColeta)}
                          className="h-[22px] px-2.5 border border-[#7F9DB9] bg-gradient-to-b from-white to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
                        >
                          Copiar Texto
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditColeta(selectedColeta)}
                          className="h-[22px] px-2.5 border border-[#7F9DB9] bg-gradient-to-b from-white to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintColeta(selectedColeta)}
                          className="h-[22px] px-2.5 border border-[#7F9DB9] bg-gradient-to-b from-white to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
                        >
                          Romaneio
                        </button>
                        {selectedColeta.status !== 'cancelada' && (
                          <button
                            type="button"
                            onClick={() => handleConvertColeta(selectedColeta)}
                            className="h-[22px] px-2.5 border border-[#B85A18] bg-gradient-to-b from-[#F89C56] to-[#E56A1E] text-white font-semibold cursor-pointer"
                          >
                            Gerar CT-e
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Legend Bar (matches Image 1, icons filter the list!) */}
                <div className="px-2.5 py-1.5 mt-1 border-t border-[#9BB6D3] bg-[#D6E4F3] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#142840] shrink-0">
                  <span className="font-semibold mr-2">
                    Registros em exibição:{' '}
                    <strong className="font-mono">{filteredColetas.length}</strong>
                  </span>
                  {LEGEND_ITEMS.map((item) => {
                    const active = fLegendFilter === item.filterKey;
                    return (
                      <button
                        key={item.filterKey}
                        type="button"
                        onClick={() =>
                          setFLegendFilter((prev) => (prev === item.filterKey ? '' : item.filterKey))
                        }
                        title={`Filtrar por "${item.label}"`}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] cursor-pointer ${
                          active
                            ? 'bg-[#0A74DA] text-white font-bold'
                            : 'hover:bg-[#C2D8EE]'
                        }`}
                      >
                        <ColetaStatusIcon visual={item.visual} className="w-3.5 h-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                  {fLegendFilter && (
                    <button
                      type="button"
                      onClick={() => setFLegendFilter('')}
                      className="text-[10px] font-bold text-[#1565C0] underline cursor-pointer ml-1"
                    >
                      Mostrar todos
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TAB CONTENT: COLETA (Image 2 - Adicionar / Alterar Coleta) */}
            {activeTab === 'coleta' && formOpen && (
              <div className="flex-1 overflow-y-auto select-text">
                <ColetaFormTab
                  form={form}
                  onChange={handlePatchForm}
                  isEditing={Boolean(editingId)}
                  isTerminalLocked={isEditingTerminalLocked}
                  branchOptions={branchOptions}
                  clients={data.clients}
                  drivers={data.drivers}
                  vehicles={data.vehicles}
                  linkedManifesto={activeLinked.linkedManifesto}
                  linkedMinuta={activeLinked.linkedMinuta}
                  saving={saving}
                  onSave={() => void handleSaveForm()}
                  onCopyAsNew={
                    editingColeta ? () => handleCopyAsNew(editingColeta) : undefined
                  }
                  onConvertToCte={
                    editingColeta ? () => handleConvertColeta(editingColeta) : undefined
                  }
                  onCancel={() => {
                    setFormOpen(false);
                    setEditingId(null);
                    setActiveTab('pesquisar');
                  }}
                  onNotify={onNotify}
                  cancelLockReason={editingCancelLock?.locked ? editingCancelLock.reason : undefined}
                />
              </div>
            )}

            {/* TAB CONTENT: OBSERVAÇÕES */}
            {activeTab === 'observacoes' && (
              <div className="p-3 bg-[#DCE8F5] flex-1 select-text space-y-2 text-[11px]">
                <fieldset className={xpGroupBoxCls}>
                  <legend className={xpLegendCls}>
                    Observações do Pedido de Coleta
                    {formOpen && form.numero ? ` — ${form.numero}` : !formOpen && selectedColeta ? ` — ${selectedColeta.numero}` : ''}
                  </legend>
                  <textarea
                    rows={10}
                    maxLength={400}
                    disabled={formOpen ? isEditingTerminalLocked : !selectedColeta || selectedColeta.status === 'coletada' || selectedColeta.status === 'cancelada'}
                    value={obsDraft}
                    onChange={(e) => setObsDraft(e.target.value)}
                    placeholder="Instruções de portaria, doca, horário de almoço, contato de emergência..."
                    className={xpTextareaCls}
                  />
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[10px] text-[#334E68] font-mono">
                      {obsDraft.length} / 400 caracteres
                    </span>
                    <button
                      type="button"
                      disabled={saving || (formOpen ? isEditingTerminalLocked : !selectedColeta || selectedColeta.status === 'coletada' || selectedColeta.status === 'cancelada')}
                      onClick={() => void handleSaveObservacoesOnly()}
                      className="h-[24px] px-4 rounded-[2px] border border-[#2D4D1E] bg-gradient-to-b from-[#6FA94D] to-[#427627] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Salvando...' : 'Salvar Observações'}
                    </button>
                  </div>
                </fieldset>
              </div>
            )}

            {/* TAB CONTENT: HISTÓRICO */}
            {activeTab === 'historico' && (
              <div className="p-3 bg-[#DCE8F5] flex-1 select-text text-[11px] overflow-y-auto">
                <fieldset className={xpGroupBoxCls}>
                  <legend className={xpLegendCls}>
                    Histórico do Pedido de Coleta{activeTarget ? ` — ${activeTarget.numero}` : ''}
                  </legend>
                  {!activeTarget ? (
                    <div className="py-8 text-center text-slate-600">
                      Selecione um pedido de coleta na aba <strong>Pesquisar</strong> para visualizar o histórico.
                    </div>
                  ) : (
                    <div className="border border-[#7F9DB9] bg-white divide-y divide-[#E3ECF5]">
                      {historyEvents.map((ev, idx) => (
                        <div key={idx} className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div>
                            <div className={`font-bold ${ev.tone}`}>{ev.label}</div>
                            <div className="text-slate-700">{ev.detail}</div>
                          </div>
                          <span className="font-mono text-[10px] text-slate-600 shrink-0">
                            {ev.when}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </fieldset>
              </div>
            )}
          </>
        )}
      </div>

      {/* Action Modals */}
      <RomaneioColetaModal
        open={Boolean(printColeta)}
        coleta={printColeta}
        workspace={data.workspace}
        onClose={() => setPrintColeta(null)}
      />

      <DispatchColetaModal
        open={Boolean(dispatchColeta)}
        coleta={dispatchColeta}
        drivers={data.drivers}
        vehicles={data.vehicles}
        busy={busyAction}
        onClose={() => setDispatchColeta(null)}
        onConfirm={async (motoristaNome, veiculoPlaca, status) => {
          if (!dispatchColeta) return;
          await handleQuickStatus(dispatchColeta, status, {
            motoristaNome: motoristaNome.slice(0, 120),
            veiculoPlaca: veiculoPlaca.toUpperCase().slice(0, 12),
          });
          setDispatchColeta(null);
        }}
      />

      <EmailColetaModal
        open={Boolean(emailColeta)}
        coleta={emailColeta}
        onNotify={onNotify}
        onClose={() => setEmailColeta(null)}
      />

      <AttachmentsColetaModal
        open={Boolean(attachColeta)}
        coleta={attachColeta}
        linkedMinuta={
          attachColeta
            ? getColetaLinkedInfo(attachColeta, data.minutas, data.manifestos).linkedMinuta
            : null
        }
        linkedManifesto={
          attachColeta
            ? getColetaLinkedInfo(attachColeta, data.minutas, data.manifestos).linkedManifesto
            : null
        }
        busy={busyAction}
        onClose={() => setAttachColeta(null)}
        onSaveNfe={async (chaveNfe) => {
          if (!attachColeta) return;
          setBusyAction(true);
          try {
            await updateRecord('coletas', attachColeta.id, { chaveNfe: chaveNfe.slice(0, 44) });
            await onRefresh();
            onNotify(`NF-e atualizada na coleta ${attachColeta.numero}.`);
            setAttachColeta(null);
          } catch {
            onNotify('Erro ao atualizar NF-e.', 'error');
          } finally {
            setBusyAction(false);
          }
        }}
      />

      <ConfirmColetaActionModal
        open={Boolean(confirmState)}
        title={
          confirmState?.kind === 'excluir'
            ? 'Confirmar Exclusão'
            : confirmState?.kind === 'concluir'
              ? 'Concluir Coleta'
              : 'Cancelar Coleta'
        }
        message={
          confirmState?.kind === 'excluir'
            ? `Deseja excluir permanentemente o pedido de coleta ${confirmState.coleta.numero}?`
            : confirmState?.kind === 'concluir'
              ? `Confirmar que o pedido ${confirmState.coleta.numero} foi coletado? Após concluir, ele ficará bloqueado para edição.`
              : `Deseja cancelar o pedido de coleta ${confirmState?.coleta.numero}? Após cancelar, ele não poderá ser reaberto.`
        }
        confirmLabel={
          confirmState?.kind === 'excluir'
            ? 'Excluir'
            : confirmState?.kind === 'concluir'
              ? 'Concluir'
              : 'Cancelar Coleta'
        }
        danger={confirmState?.kind !== 'concluir'}
        busy={busyAction}
        onClose={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          if (confirmState.kind === 'excluir') {
            await handleDeleteColeta(confirmState.coleta);
          } else if (confirmState.kind === 'concluir') {
            await handleQuickStatus(confirmState.coleta, 'coletada', {
              dataConclusao: `${todayISO()}T${new Date().toTimeString().slice(0, 5)}`,
            });
          } else {
            await handleQuickStatus(confirmState.coleta, 'cancelada');
          }
          setConfirmState(null);
        }}
      />
    </div>
  );
}
