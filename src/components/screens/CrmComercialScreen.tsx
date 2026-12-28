import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Headset,
  Kanban,
  List,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CRM_PERFIL_LABEL,
  CRM_TRATATIVA_CANAL_LABEL,
  OCORRENCIA_CODIGOS,
  OCORRENCIA_ETAPAS_CRM,
  OCORRENCIA_PRIORIDADE_META,
  addDaysISO,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatTimestampBR,
  generateDocId,
  isOcorrenciaAtiva,
  normalizePhoneForWhatsApp,
  todayISO,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  addOcorrenciaTratativa,
  createRecord,
  deleteRecord,
  listOcorrenciaTratativas,
  updateRecord,
} from '../../lib/tmsService';
import {
  CrmTratativaCanal,
  CrmUsuario,
  CrmUsuarioPerfil,
  Ocorrencia,
  OcorrenciaEtapaCrm,
  OcorrenciaPrioridade,
  OcorrenciaTratativa,
  TmsDataState,
} from '../../lib/types';
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

type CrmViewTab = 'kanban' | 'lista' | 'equipe';

function inferEtapaCrm(oc: Ocorrencia): OcorrenciaEtapaCrm {
  if (oc.status === 'estornada') return 'resolvida';
  if (oc.etapaCrm) return oc.etapaCrm;
  if (oc.status === 'resolvida') return 'resolvida';
  if (oc.status === 'em_tratativa') return 'em_analise';
  return 'nova';
}

function inferStatusFromEtapa(etapa: OcorrenciaEtapaCrm): Ocorrencia['status'] {
  if (etapa === 'resolvida') return 'resolvida';
  if (etapa === 'nova') return 'aberta';
  return 'em_tratativa';
}

export function CrmComercialScreen({
  uid,
  operatorEmail,
  data,
  activeCrmUser,
  commercialOnlyMode,
  onSelectCrmUser,
  onToggleCommercialMode,
  onRefresh,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  operatorEmail: string;
  data: TmsDataState;
  activeCrmUser: CrmUsuario | null;
  commercialOnlyMode: boolean;
  onSelectCrmUser: (user: CrmUsuario | null) => void;
  onToggleCommercialMode: (enabled: boolean) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [viewTab, setViewTab] = useState<CrmViewTab>('kanban');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPrioridade, setFilterPrioridade] = useState<'todas' | OcorrenciaPrioridade>('todas');
  const [filterResponsavel, setFilterResponsavel] = useState('');
  const [filterSituacao, setFilterSituacao] = useState<'todas' | 'ativas' | 'resolvidas' | 'estornadas'>('todas');

  // Permissão real para tratar ocorrências no CRM
  const canHandleOccurrences = activeCrmUser
    ? Boolean(activeCrmUser.ativo && activeCrmUser.podeTratarOcorrencias)
    : true; // Administrador / Dono da conta sempre tem acesso total
  const activeActorName = activeCrmUser?.nome || operatorEmail.split('@')[0] || 'Gestor Principal';

  // Modal Nova Ocorrência
  const [newOcOpen, setNewOcOpen] = useState(false);
  const [ocMinutaId, setOcMinutaId] = useState('');
  const [ocCodigo, setOcCodigo] = useState('02');
  const [ocPrioridade, setOcPrioridade] = useState<OcorrenciaPrioridade>('alta');
  const [ocSla, setOcSla] = useState(addDaysISO(1));
  const [ocResponsavel, setOcResponsavel] = useState(activeActorName);
  const [ocDescricao, setOcDescricao] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal Tratativa CRM
  const [selectedOc, setSelectedOc] = useState<Ocorrencia | null>(null);
  const [tratativas, setTratativas] = useState<OcorrenciaTratativa[]>([]);
  const [loadingTratativas, setLoadingTratativas] = useState(false);
  const [editEtapa, setEditEtapa] = useState<OcorrenciaEtapaCrm>('nova');
  const [editPrioridade, setEditPrioridade] = useState<OcorrenciaPrioridade>('media');
  const [editSla, setEditSla] = useState('');
  const [editResp, setEditResp] = useState('');
  const [msgCanal, setMsgCanal] = useState<CrmTratativaCanal>('whatsapp');
  const [msgTexto, setMsgTexto] = useState('');
  const [resolucaoTexto, setResolucaoTexto] = useState('');

  // Modal Usuário Comercial / Permissões
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [uNome, setUNome] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uCargo, setUCargo] = useState('Executivo Comercial');
  const [uPerfil, setUPerfil] = useState<CrmUsuarioPerfil>('comercial');
  const [uPodeTratar, setUPodeTratar] = useState(true);
  const [uAtivo, setUAtivo] = useState(true);

  const minutaMap = useMemo(() => {
    const map = new Map<string, TmsDataState['minutas'][number]>();
    data.minutas.forEach((m) => map.set(m.id, m));
    return map;
  }, [data.minutas]);

  const enrichedOcorrencias = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return data.ocorrencias
      .map((oc) => {
        const minuta = minutaMap.get(oc.minutaId);
        const cliente = oc.clienteNome || minuta?.remetente || 'Cliente não vinculado';
        const etapa = inferEtapaCrm(oc);
        const prioridade: OcorrenciaPrioridade = oc.prioridade || 'media';
        return { oc, minuta, cliente, etapa, prioridade };
      })
      .filter((item) => {
        if (filterSituacao === 'ativas' && !isOcorrenciaAtiva(item.oc.status)) return false;
        if (filterSituacao === 'resolvidas' && item.oc.status !== 'resolvida') return false;
        if (filterSituacao === 'estornadas' && item.oc.status !== 'estornada') return false;
        if (filterPrioridade !== 'todas' && item.prioridade !== filterPrioridade) return false;
        if (filterResponsavel && (item.oc.responsavel || '').toLowerCase() !== filterResponsavel.toLowerCase()) {
          return false;
        }
        if (!term) return true;
        return (
          item.oc.minutaNumero.toLowerCase().includes(term) ||
          item.cliente.toLowerCase().includes(term) ||
          item.oc.motivo.toLowerCase().includes(term) ||
          item.oc.descricao.toLowerCase().includes(term) ||
          (item.oc.responsavel || '').toLowerCase().includes(term)
        );
      });
  }, [data.ocorrencias, minutaMap, searchTerm, filterPrioridade, filterResponsavel, filterSituacao]);

  const kpis = useMemo(() => {
    let abertas = 0;
    let analise = 0;
    let agCliente = 0;
    let resolvidas = 0;
    data.ocorrencias.forEach((oc) => {
      const et = inferEtapaCrm(oc);
      if (et === 'nova') abertas += 1;
      else if (et === 'em_analise' || et === 'aguardando_operacao') analise += 1;
      else if (et === 'aguardando_cliente') agCliente += 1;
      else if (et === 'resolvida') resolvidas += 1;
    });
    return { abertas, analise, agCliente, resolvidas };
  }, [data.ocorrencias]);

  const responsaveisDisponiveis = useMemo(() => {
    const names = new Set<string>();
    data.crmUsuarios.forEach((u) => {
      if (u.ativo) names.add(u.nome);
    });
    data.ocorrencias.forEach((o) => {
      if (o.responsavel) names.add(o.responsavel);
    });
    return Array.from(names).sort();
  }, [data.crmUsuarios, data.ocorrencias]);

  const loadTimeline = async (ocorrenciaId: string) => {
    setLoadingTratativas(true);
    try {
      const rows = await listOcorrenciaTratativas(uid, ocorrenciaId);
      setTratativas(rows);
    } catch {
      setTratativas([]);
    } finally {
      setLoadingTratativas(false);
    }
  };

  useEffect(() => {
    if (!selectedOc) return;
    setEditEtapa(inferEtapaCrm(selectedOc));
    setEditPrioridade(selectedOc.prioridade || 'media');
    setEditSla(selectedOc.slaLimite || '');
    setEditResp(selectedOc.responsavel || activeActorName);
    setResolucaoTexto(selectedOc.resolucao || '');
    setMsgTexto('');
    void loadTimeline(selectedOc.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOc?.id]);

  const handleOpenNewOc = () => {
    if (!canHandleOccurrences) {
      onNotify('Seu perfil está em modo somente leitura para ocorrências.', 'error');
      return;
    }
    if (!ocMinutaId && data.minutas[0]) setOcMinutaId(data.minutas[0].id);
    setOcResponsavel(activeActorName);
    setNewOcOpen(true);
  };

  const handleCreateOc = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = data.minutas.find((m) => m.id === ocMinutaId);
    if (!target) {
      onNotify('Selecione uma minuta válida.', 'error');
      return;
    }
    const ocMeta = OCORRENCIA_CODIGOS.find((o) => o.codigo === ocCodigo) ?? OCORRENCIA_CODIGOS[1];
    setSaving(true);
    try {
      const ocId = generateDocId('OC');
      await createRecord('ocorrencias', ocId, uid, {
        minutaId: target.id,
        minutaNumero: target.numero,
        codigo: ocMeta.codigo,
        motivo: ocMeta.motivo,
        descricao: clampStr(ocDescricao, 500),
        responsavel: clampStr(ocResponsavel || activeActorName, 100),
        resolucao: '',
        status: 'aberta',
        etapaCrm: 'nova',
        prioridade: ocPrioridade,
        slaLimite: clampStr(ocSla, 20),
        canalContato: 'interno',
        clienteNome: clampStr(target.remetente, 140),
      });

      await addOcorrenciaTratativa(uid, ocId, {
        autorNome: activeActorName,
        canal: 'sistema',
        mensagem: `Ocorrência aberta pelo CRM (${ocMeta.codigo} - ${ocMeta.motivo}). Prioridade: ${OCORRENCIA_PRIORIDADE_META[ocPrioridade].label}.`,
        etapaDestino: 'nova',
      });

      if (target.status !== 'entregue' && target.status !== 'cancelada') {
        await addMinutaEventAndStatus(uid, target.id, ocCodigo === '01' ? 'entregue' : 'ocorrencia', {
          codigo: ocMeta.codigo,
          titulo: ocMeta.motivo,
          local: target.destino,
          detalhe: clampStr(ocDescricao, 300),
        });
      }

      setNewOcOpen(false);
      setOcDescricao('');
      await onRefresh();
      onNotify(`Ocorrência ${ocMeta.codigo} criada no CRM para ${target.numero}.`);
    } catch {
      onNotify('Erro ao abrir ocorrência no CRM.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCrmFields = async () => {
    if (!selectedOc || !canHandleOccurrences) return;
    if (selectedOc.status === 'estornada') {
      onNotify('Esta ocorrência foi estornada e está bloqueada para edição.', 'error');
      return;
    }
    setSaving(true);
    try {
      const nextStatus = inferStatusFromEtapa(editEtapa);
      const patch: Record<string, unknown> = {
        status: nextStatus,
        etapaCrm: editEtapa,
        prioridade: editPrioridade,
        slaLimite: clampStr(editSla, 20),
        responsavel: clampStr(editResp, 100),
      };
      if (editEtapa === 'resolvida') {
        patch.resolucao = clampStr(resolucaoTexto || 'Tratativa concluída via CRM Comercial.', 500);
      }
      const etapaLabel = OCORRENCIA_ETAPAS_CRM.find((x) => x.id === editEtapa)?.label ?? editEtapa;
      await addOcorrenciaTratativa(
        uid,
        selectedOc.id,
        {
          autorNome: activeActorName,
          canal: 'sistema',
          mensagem: `Atualização CRM: etapa "${etapaLabel}", prioridade ${OCORRENCIA_PRIORIDADE_META[editPrioridade].label}, responsável ${editResp || 'não definido'}.`,
          etapaDestino: editEtapa,
        },
        patch,
      );
      await onRefresh();
      setSelectedOc({
        ...selectedOc,
        status: nextStatus,
        etapaCrm: editEtapa,
        prioridade: editPrioridade,
        slaLimite: editSla,
        responsavel: editResp,
        resolucao: editEtapa === 'resolvida' ? String(patch.resolucao) : selectedOc.resolucao,
      });
      await loadTimeline(selectedOc.id);
      onNotify('Dados da tratativa CRM atualizados.');
    } catch {
      onNotify('Erro ao atualizar ocorrência no CRM.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOc || !canHandleOccurrences || !msgTexto.trim()) return;
    setSaving(true);
    try {
      const shouldPatch = isOcorrenciaAtiva(selectedOc.status);
      const nextEtapa = editEtapa === 'nova' ? 'em_analise' : editEtapa;
      const patch = shouldPatch
        ? {
            status: inferStatusFromEtapa(nextEtapa),
            etapaCrm: nextEtapa,
            canalContato: msgCanal === 'nota_interna' || msgCanal === 'sistema' ? 'interno' : msgCanal,
            responsavel: clampStr(editResp || activeActorName, 100),
          }
        : undefined;

      await addOcorrenciaTratativa(
        uid,
        selectedOc.id,
        {
          autorNome: activeActorName,
          canal: msgCanal,
          mensagem: clampStr(msgTexto, 600),
          etapaDestino: shouldPatch ? nextEtapa : undefined,
        },
        patch,
      );

      setMsgTexto('');
      if (shouldPatch) {
        setEditEtapa(nextEtapa);
        setSelectedOc({
          ...selectedOc,
          status: inferStatusFromEtapa(nextEtapa),
          etapaCrm: nextEtapa,
          responsavel: editResp || activeActorName,
        });
      }
      await loadTimeline(selectedOc.id);
      await onRefresh();
      onNotify('Interação registrada no histórico CRM.');
    } catch {
      onNotify('Falha ao registrar interação.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResolveOccurrence = async () => {
    if (!selectedOc || !canHandleOccurrences || !isOcorrenciaAtiva(selectedOc.status)) return;
    if (!resolucaoTexto.trim()) {
      onNotify('Descreva o parecer final para concluir a ocorrência.', 'error');
      return;
    }
    setSaving(true);
    try {
      await addOcorrenciaTratativa(
        uid,
        selectedOc.id,
        {
          autorNome: activeActorName,
          canal: 'sistema',
          mensagem: `Ocorrência concluída via CRM: ${clampStr(resolucaoTexto, 500)}`,
          etapaDestino: 'resolvida',
        },
        {
          status: 'resolvida',
          etapaCrm: 'resolvida',
          resolucao: clampStr(resolucaoTexto, 500),
          responsavel: clampStr(editResp || activeActorName, 100),
        },
      );
      await onRefresh();
      setSelectedOc({
        ...selectedOc,
        status: 'resolvida',
        etapaCrm: 'resolvida',
        resolucao: clampStr(resolucaoTexto, 500),
      });
      setEditEtapa('resolvida');
      await loadTimeline(selectedOc.id);
      onNotify(`Ocorrência da minuta ${selectedOc.minutaNumero} concluída pelo CRM.`);
    } catch {
      onNotify('Erro ao concluir ocorrência.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReopenOccurrence = async (oc: Ocorrencia) => {
    if (!canHandleOccurrences) {
      onNotify('Sem permissão para reabrir ocorrências.', 'error');
      return;
    }
    if (oc.status === 'estornada') return;
    setSaving(true);
    try {
      await addOcorrenciaTratativa(
        uid,
        oc.id,
        {
          autorNome: activeActorName,
          canal: 'sistema',
          mensagem: 'Ocorrência reaberta para nova tratativa no CRM.',
          etapaDestino: 'em_analise',
        },
        {
          status: 'em_tratativa',
          etapaCrm: 'em_analise',
          responsavel: clampStr(oc.responsavel || activeActorName, 100),
        },
      );
      await onRefresh();
      if (selectedOc && selectedOc.id === oc.id) {
        setSelectedOc({
          ...selectedOc,
          status: 'em_tratativa',
          etapaCrm: 'em_analise',
          responsavel: oc.responsavel || activeActorName,
        });
        setEditEtapa('em_analise');
        await loadTimeline(oc.id);
      }
      onNotify(`Ocorrência da minuta ${oc.minutaNumero} reaberta em "Em Análise".`);
    } catch {
      onNotify('Erro ao reabrir ocorrência.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickMoveStage = async (oc: Ocorrencia, nextEtapa: OcorrenciaEtapaCrm) => {
    if (!canHandleOccurrences) {
      onNotify('Sem permissão para alterar ocorrências.', 'error');
      return;
    }
    if (oc.status === 'estornada') return;
    try {
      const nextStatus = inferStatusFromEtapa(nextEtapa);
      const etapaLabel = OCORRENCIA_ETAPAS_CRM.find((x) => x.id === nextEtapa)?.label ?? nextEtapa;
      await addOcorrenciaTratativa(
        uid,
        oc.id,
        {
          autorNome: activeActorName,
          canal: 'sistema',
          mensagem: `Movida no Kanban CRM para "${etapaLabel}".`,
          etapaDestino: nextEtapa,
        },
        {
          status: nextStatus,
          etapaCrm: nextEtapa,
          responsavel: clampStr(oc.responsavel || activeActorName, 100),
          ...(nextEtapa === 'resolvida' ? { resolucao: oc.resolucao || 'Resolvida pelo fluxo CRM Comercial.' } : {}),
        },
      );
      await onRefresh();
      onNotify(`Minuta ${oc.minutaNumero} movida para "${etapaLabel}".`);
    } catch {
      onNotify('Erro ao mover ocorrência.', 'error');
    }
  };

  // CRUD de usuários comerciais / permissões CRM
  const openNewUserModal = () => {
    setEditingUserId(null);
    setUNome('');
    setUEmail('');
    setUCargo('Executivo Comercial');
    setUPerfil('comercial');
    setUPodeTratar(true);
    setUAtivo(true);
    setUserModalOpen(true);
  };

  const openEditUserModal = (u: CrmUsuario) => {
    setEditingUserId(u.id);
    setUNome(u.nome);
    setUEmail(u.email ?? '');
    setUCargo(u.cargo ?? '');
    setUPerfil(u.perfil);
    setUPodeTratar(u.podeTratarOcorrencias);
    setUAtivo(u.ativo);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uNome.trim()) return;
    setSaving(true);
    const payload = {
      nome: clampStr(uNome, 120),
      email: clampStr(uEmail, 120),
      cargo: clampStr(uCargo, 80),
      perfil: uPerfil,
      podeTratarOcorrencias: uPodeTratar,
      ativo: uAtivo,
    };
    try {
      if (editingUserId) {
        await updateRecord('crm_usuarios', editingUserId, payload);
        if (activeCrmUser?.id === editingUserId) {
          onSelectCrmUser({ ...activeCrmUser, ...payload });
        }
        onNotify('Permissões do operador atualizadas.');
      } else {
        await createRecord('crm_usuarios', generateDocId('CRMU'), uid, payload);
        onNotify(`Operador ${payload.nome} cadastrado no CRM.`);
      }
      setUserModalOpen(false);
      await onRefresh();
    } catch {
      onNotify('Erro ao salvar usuário comercial.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const selectedMinuta = selectedOc ? minutaMap.get(selectedOc.minutaId) : undefined;
  const selectedClient = useMemo(() => {
    if (!selectedMinuta) return undefined;
    return data.clients.find(
      (c) =>
        (selectedMinuta.remetenteDoc &&
          c.documento.replace(/\D/g, '') === selectedMinuta.remetenteDoc.replace(/\D/g, '')) ||
        c.razaoSocial.toLowerCase() === selectedMinuta.remetente.toLowerCase(),
    );
  }, [data.clients, selectedMinuta]);

  const waHref = selectedOc
    ? `https://wa.me/${normalizePhoneForWhatsApp(selectedClient?.telefone)}?text=${encodeURIComponent(
        `Olá! Referente à minuta ${selectedOc.minutaNumero} (ocorrência ${selectedOc.codigo} - ${selectedOc.motivo}), estamos tratando seu atendimento pelo CRM Comercial.`,
      )}`
    : '#';

  const mailHref = selectedOc
    ? `mailto:${encodeURIComponent(selectedClient?.email || '')}?subject=${encodeURIComponent(
        `Atendimento Ocorrência ${selectedOc.minutaNumero} — ${selectedOc.motivo}`,
      )}&body=${encodeURIComponent(
        `Olá,\n\nEstamos acompanhando a ocorrência ${selectedOc.codigo} (${selectedOc.motivo}) referente à minuta ${selectedOc.minutaNumero}.\n\nDescrição: ${selectedOc.descricao}\n\nAtenciosamente,\n${activeActorName}`,
      )}`
    : '#';

  return (
    <div className="space-y-3">
      <PageHeader
        code="230"
        moduleName="Comercial"
        title="CRM Comercial & Ocorrências"
        description="Área exclusiva para a equipe comercial acompanhar e tratar ocorrências, SLA e histórico de atendimento ao cliente."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button
              type="button"
              onClick={() => onToggleCommercialMode(!commercialOnlyMode)}
              className={commercialOnlyMode ? btnPrimaryCls : btnSecondaryCls}
              title="Alterna entre o sistema completo e a área exclusiva do Comercial"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {commercialOnlyMode ? 'Sair do Modo Exclusivo' : 'Área Exclusiva Comercial'}
            </button>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  `crm-ocorrencias-${todayISO()}.csv`,
                  ['Minuta', 'Cliente', 'Código', 'Motivo', 'Etapa CRM', 'Prioridade', 'SLA', 'Responsável', 'Descrição', 'Resolução'],
                  enrichedOcorrencias.map(({ oc, cliente, etapa, prioridade }) => [
                    oc.minutaNumero,
                    cliente,
                    oc.codigo,
                    oc.motivo,
                    OCORRENCIA_ETAPAS_CRM.find((x) => x.id === etapa)?.label ?? etapa,
                    OCORRENCIA_PRIORIDADE_META[prioridade].label,
                    formatDateBR(oc.slaLimite),
                    oc.responsavel ?? '',
                    oc.descricao,
                    oc.resolucao ?? '',
                  ]),
                )
              }
              disabled={enrichedOcorrencias.length === 0}
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleOpenNewOc}
              disabled={data.minutas.length === 0 || !canHandleOccurrences}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Nova ocorrência
            </button>
          </>
        }
      />

      {/* Faixa de Operador Ativo & Permissão */}
      <Panel className="px-3 py-2 bg-[#EEF4FB] border-[#9BB0C6] flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#1E3B59] shrink-0" />
          <span className="font-bold text-[#1E3B59]">Operador CRM:</span>
          <select
            value={activeCrmUser?.id ?? '__admin__'}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '__admin__') onSelectCrmUser(null);
              else {
                const found = data.crmUsuarios.find((u) => u.id === v) ?? null;
                onSelectCrmUser(found);
              }
            }}
            className="px-2 py-1 text-xs font-semibold text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] max-w-[260px]"
            aria-label="Selecionar operador CRM ativo"
          >
            <option value="__admin__">Gestor Principal (Acesso Total)</option>
            {data.crmUsuarios
              .filter((u) => u.ativo)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome} — {CRM_PERFIL_LABEL[u.perfil] || u.perfil}
                </option>
              ))}
          </select>

          {canHandleOccurrences ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-emerald-50 border border-emerald-400 text-emerald-900 font-bold text-[11px]">
              <ShieldCheck className="w-3 h-3" />
              Permissão: Tratar ocorrências no CRM
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-red-50 border border-red-400 text-red-900 font-bold text-[11px]">
              <Lock className="w-3 h-3" />
              Somente leitura (sem permissão de tratativa)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewTab('kanban')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] border text-[11px] font-bold cursor-pointer ${
              viewTab === 'kanban'
                ? 'bg-[#1D3550] text-white border-[#0F243B]'
                : 'bg-white text-[#1E3B59] border-[#9BB0C6] hover:bg-[#EAF1FA]'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setViewTab('lista')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] border text-[11px] font-bold cursor-pointer ${
              viewTab === 'lista'
                ? 'bg-[#1D3550] text-white border-[#0F243B]'
                : 'bg-white text-[#1E3B59] border-[#9BB0C6] hover:bg-[#EAF1FA]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Lista
          </button>
          <button
            type="button"
            onClick={() => setViewTab('equipe')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] border text-[11px] font-bold cursor-pointer ${
              viewTab === 'equipe'
                ? 'bg-[#1D3550] text-white border-[#0F243B]'
                : 'bg-white text-[#1E3B59] border-[#9BB0C6] hover:bg-[#EAF1FA]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Equipe & Permissões ({data.crmUsuarios.length})
          </button>
        </div>
      </Panel>

      {/* KPIs do CRM */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Panel className="p-3 border-l-4 border-l-[#B91C1C]">
          <div className="text-[10px] font-bold uppercase text-[#45607B]">Novas / Triagem</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C] mt-0.5">{kpis.abertas}</div>
        </Panel>
        <Panel className="p-3 border-l-4 border-l-[#1D4ED8]">
          <div className="text-[10px] font-bold uppercase text-[#45607B]">Em Tratativa / Análise</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#1D4ED8] mt-0.5">{kpis.analise}</div>
        </Panel>
        <Panel className="p-3 border-l-4 border-l-[#B45309]">
          <div className="text-[10px] font-bold uppercase text-[#45607B]">Aguardando Cliente</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-0.5">{kpis.agCliente}</div>
        </Panel>
        <button
          type="button"
          onClick={() =>
            setFilterSituacao((prev) => (prev === 'resolvidas' ? 'todas' : 'resolvidas'))
          }
          className={`text-left bg-white border border-[#94ACC7] border-l-4 border-l-[#15803D] rounded-[2px] p-3 cursor-pointer hover:bg-emerald-50/40 transition-colors ${
            filterSituacao === 'resolvidas' ? 'ring-2 ring-[#15803D]' : ''
          }`}
          title="Clique para filtrar apenas as ocorrências resolvidas"
        >
          <div className="text-[10px] font-bold uppercase text-[#45607B]">Resolvidas</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-0.5">{kpis.resolvidas}</div>
        </button>
      </div>

      {/* Filtros (Kanban e Lista) */}
      {viewTab !== 'equipe' && (
        <Panel className="p-2.5 flex flex-col gap-2 bg-[#F8FAFC]">
          <div className="flex flex-col md:flex-row md:items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#45607B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por minuta, cliente, motivo ou responsável..."
                className={`${inputCls} pl-8`}
              />
            </div>
            <select
              value={filterPrioridade}
              onChange={(e) => setFilterPrioridade(e.target.value as 'todas' | OcorrenciaPrioridade)}
              className="px-2 py-1 text-[12px] text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] md:w-44 shrink-0"
            >
              <option value="todas">Todas prioridades</option>
              <option value="urgente">Urgente</option>
              <option value="alta">Alta</option>
              <option value="media">Média</option>
              <option value="baixa">Baixa</option>
            </select>
            <select
              value={filterResponsavel}
              onChange={(e) => setFilterResponsavel(e.target.value)}
              className="px-2 py-1 text-[12px] text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] md:w-48 shrink-0"
            >
              <option value="">Todos responsáveis</option>
              {responsaveisDisponiveis.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-bold text-[#45607B] mr-1">Exibir:</span>
            {([
              ['todas', 'Todas'],
              ['ativas', 'Ativas'],
              ['resolvidas', `Resolvidas (${kpis.resolvidas})`],
              ['estornadas', 'Estornadas'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterSituacao(key)}
                className={`px-2 py-0.5 rounded-[2px] border font-bold cursor-pointer ${
                  filterSituacao === key
                    ? 'bg-[#1D3550] text-white border-[#0F243B]'
                    : 'bg-white text-[#1E3B59] border-[#9BB0C6] hover:bg-[#EAF1FA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </Panel>
      )}

      {/* VISÃO 1: KANBAN CRM */}
      {viewTab === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2.5 items-start">
          {OCORRENCIA_ETAPAS_CRM.map((col, colIdx) => {
            const items = enrichedOcorrencias.filter((x) => x.etapa === col.id);
            return (
              <div
                key={col.id}
                className="bg-[#EAF1FA] border border-[#9BB0C6] rounded-[2px] flex flex-col min-h-[260px]"
              >
                <div className={`${col.headerBg} text-white px-2.5 py-1.5 flex items-center justify-between text-[11px] font-bold`}>
                  <span className="truncate">{col.label}</span>
                  <span className="font-mono bg-white/20 px-1.5 py-0.5 rounded-[2px] text-[10px]">
                    {items.length}
                  </span>
                </div>
                <div className="p-2 space-y-2 flex-1">
                  {items.length === 0 ? (
                    <div className="text-[11px] text-[#45607B] text-center py-6 border border-dashed border-[#9BB0C6] rounded-[2px]">
                      Sem chamados nesta etapa
                    </div>
                  ) : (
                    items.map(({ oc, cliente, prioridade }) => {
                      const prioMeta = OCORRENCIA_PRIORIDADE_META[prioridade];
                      const nextCol = OCORRENCIA_ETAPAS_CRM[colIdx + 1];
                      const isOverdue = Boolean(oc.slaLimite && isOcorrenciaAtiva(oc.status) && oc.slaLimite < todayISO());
                      const isEstornada = oc.status === 'estornada';
                      const isResolvida = oc.status === 'resolvida';
                      return (
                        <div
                          key={oc.id}
                          className={`border rounded-[2px] p-2.5 shadow-sm space-y-1.5 text-xs ${
                            isEstornada ? 'bg-slate-50 border-slate-300 opacity-80' : 'bg-white border-[#8EA4BE]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-mono font-bold text-[#D95312]">
                              {oc.minutaNumero}
                            </span>
                            {isEstornada ? (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold border rounded-[2px] bg-slate-100 text-slate-600 border-slate-300">
                                Estornada
                              </span>
                            ) : (
                              <span className={`px-1.5 py-0.5 text-[10px] font-bold border rounded-[2px] ${prioMeta.badgeCls}`}>
                                {prioMeta.label}
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-[#0F172A] truncate" title={cliente}>
                            {cliente}
                          </div>
                          <div className={`text-[11px] font-semibold text-[#1E3B59] leading-tight ${isEstornada ? 'line-through text-slate-500' : ''}`}>
                            {oc.codigo} — {oc.motivo}
                          </div>
                          <div className={`text-[11px] text-slate-700 line-clamp-2 ${isEstornada ? 'line-through text-slate-400' : ''}`}>
                            {oc.descricao}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-[#D5E1EF] text-[10px]">
                            <span className="text-[#334155] truncate max-w-[120px]">
                              {oc.responsavel || 'Sem resp.'}
                            </span>
                            {oc.slaLimite && (
                              <span className={`font-mono font-bold ${isOverdue ? 'text-red-700' : 'text-[#45607B]'}`}>
                                SLA {formatDateBR(oc.slaLimite)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1 pt-1">
                            <button
                              type="button"
                              onClick={() => setSelectedOc(oc)}
                              className={`${btnSecondaryCls} py-0.5 px-2 text-[10px] flex-1 justify-center`}
                            >
                              <Headset className="w-3 h-3" />
                              {isEstornada ? 'Ver Auditoria' : isResolvida ? 'Ver / Reabrir' : 'Tratar CRM'}
                            </button>
                            {canHandleOccurrences && isResolvida && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleReopenOccurrence(oc)}
                                title="Reabrir ocorrência para nova tratativa"
                                className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-400 hover:bg-emerald-100 rounded-[2px] cursor-pointer inline-flex items-center gap-0.5"
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                Reabrir
                              </button>
                            )}
                            {canHandleOccurrences && nextCol && isOcorrenciaAtiva(oc.status) && (
                              <button
                                type="button"
                                onClick={() => void handleQuickMoveStage(oc, nextCol.id)}
                                title={`Avançar para ${nextCol.label}`}
                                className="px-1.5 py-0.5 text-[10px] font-bold bg-[#FFF7ED] text-[#C2410C] border border-[#FDBA74] hover:bg-[#FFEDD5] rounded-[2px] cursor-pointer"
                              >
                                {nextCol.shortLabel} →
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VISÃO 2: LISTA / TABELA */}
      {viewTab === 'lista' && (
        <Panel>
          {enrichedOcorrencias.length === 0 ? (
            <EmptyState
              title="Nenhuma ocorrência encontrada"
              description="Ajuste os filtros ou registre uma nova ocorrência comercial."
              actionLabel={canHandleOccurrences && data.minutas.length > 0 ? 'Registrar ocorrência' : undefined}
              onAction={canHandleOccurrences && data.minutas.length > 0 ? handleOpenNewOc : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                    <th className="py-2 px-3">Minuta</th>
                    <th className="py-2 px-3">Cliente</th>
                    <th className="py-2 px-3">Motivo / Descrição</th>
                    <th className="py-2 px-3">Etapa CRM</th>
                    <th className="py-2 px-3">Prioridade</th>
                    <th className="py-2 px-3">SLA</th>
                    <th className="py-2 px-3">Responsável</th>
                    <th className="py-2 px-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6] text-xs">
                  {enrichedOcorrencias.map(({ oc, cliente, etapa, prioridade }) => {
                    const etapaMeta = OCORRENCIA_ETAPAS_CRM.find((x) => x.id === etapa)!;
                    const prioMeta = OCORRENCIA_PRIORIDADE_META[prioridade];
                    return (
                      <tr key={oc.id} className="hover:bg-[#FFF7F3]">
                        <td className="py-2 px-3 font-mono font-bold text-[#D95312] whitespace-nowrap">
                          {oc.minutaNumero}
                        </td>
                        <td className="py-2 px-3 font-semibold text-[#0F172A] max-w-[190px] truncate" title={cliente}>
                          {cliente}
                        </td>
                        <td className="py-2 px-3 max-w-[260px]">
                          <div className="font-semibold text-[#1E3B59] truncate">
                            {oc.codigo} — {oc.motivo}
                          </div>
                          <div className="text-[11px] text-slate-700 truncate" title={oc.descricao}>
                            {oc.descricao}
                          </div>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 text-[10px] font-bold border rounded-[2px] ${etapaMeta.badgeCls}`}>
                            {etapaMeta.label}
                          </span>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 text-[10px] font-bold border rounded-[2px] ${prioMeta.badgeCls}`}>
                            {prioMeta.label}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                          {formatDateBR(oc.slaLimite)}
                        </td>
                        <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                          {oc.responsavel || '—'}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canHandleOccurrences && oc.status === 'resolvida' && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleReopenOccurrence(oc)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-emerald-50 text-emerald-900 border border-emerald-400 hover:bg-emerald-100 text-[10px] font-bold cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Reabrir
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedOc(oc)}
                              className={`${btnSecondaryCls} py-0.5 px-2.5 text-[11px]`}
                            >
                              <Headset className="w-3 h-3" />
                              {oc.status === 'estornada' ? 'Auditoria' : oc.status === 'resolvida' ? 'Ver / Reabrir' : 'Tratar'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {/* VISÃO 3: EQUIPE & PERMISSÕES CRM */}
      {viewTab === 'equipe' && (
        <Panel className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#B0C4D9]">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wide text-[#1E3B59]">
                Usuários Comerciais & Permissões de Tratativa no CRM
              </h2>
              <p className="text-[11px] text-slate-700">
                Cadastre operadores comerciais e defina quem tem permissão para tratar ocorrências no CRM e entrar na área exclusiva comercial.
              </p>
            </div>
            <button type="button" onClick={openNewUserModal} className={btnPrimaryCls}>
              <UserPlus className="w-3.5 h-3.5" />
              Novo usuário comercial
            </button>
          </div>

          {data.crmUsuarios.length === 0 ? (
            <EmptyState
              title="Nenhum operador comercial cadastrado"
              description="Cadastre sua equipe comercial/SAC e defina permissões de tratativa de ocorrências no CRM."
              actionLabel="Cadastrar operador comercial"
              onAction={openNewUserModal}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                    <th className="py-2 px-3">Nome / Cargo</th>
                    <th className="py-2 px-3">E-mail</th>
                    <th className="py-2 px-3">Perfil</th>
                    <th className="py-2 px-3">Tratar Ocorrências CRM</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6] text-xs">
                  {data.crmUsuarios.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FFF7F3]">
                      <td className="py-2 px-3">
                        <div className="font-bold text-[#0F172A]">{u.nome}</div>
                        <div className="text-[11px] text-slate-600">{u.cargo || '—'}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-700">{u.email || '—'}</td>
                      <td className="py-2 px-3 whitespace-nowrap font-medium text-[#1E3B59]">
                        {CRM_PERFIL_LABEL[u.perfil] || u.perfil}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {u.podeTratarOcorrencias ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-emerald-50 border border-emerald-400 text-emerald-900 font-bold text-[10px]">
                            <CheckCircle2 className="w-3 h-3" /> Permitido
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-red-50 border border-red-300 text-red-800 font-bold text-[10px]">
                            <Lock className="w-3 h-3" /> Bloqueado (leitura)
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-semibold">
                        {u.ativo ? (
                          <span className="text-emerald-700">Ativo</span>
                        ) : (
                          <span className="text-slate-500">Inativo</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap space-x-2">
                        {u.ativo && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectCrmUser(u);
                              onToggleCommercialMode(true);
                              setViewTab('kanban');
                              onNotify(`Área exclusiva comercial aberta como ${u.nome}.`);
                            }}
                            className="text-[#D95312] hover:underline font-bold cursor-pointer"
                          >
                            Entrar na Área
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditUserModal(u)}
                          className="text-[#1565C0] hover:underline font-semibold cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          aria-label={`Excluir ${u.nome}`}
                          onClick={() =>
                            void deleteRecord('crm_usuarios', u.id).then(() => {
                              if (activeCrmUser?.id === u.id) onSelectCrmUser(null);
                              void onRefresh();
                              onNotify('Operador removido.');
                            })
                          }
                          className="text-red-600 hover:text-red-800 inline-flex align-middle cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="p-2.5 bg-[#FFFBEB] border border-[#FCD34D] rounded-[2px] text-[11px] text-[#78350F]">
            <strong>Nota de segurança:</strong> O controle de operador acima define as permissões operacionais dentro da sua sessão atual. Se múltiplos usuários acessarem contas Google diferentes no mesmo sistema, revise as regras de acesso multi-conta no banco de dados antes de compartilhar amplamente.
          </div>
        </Panel>
      )}

      {/* MODAL: NOVA OCORRÊNCIA CRM */}
      <ModalShell
        open={newOcOpen}
        title="Abrir Ocorrência no CRM Comercial"
        subtitle="Vincula automaticamente o cliente e abre o histórico de tratativa"
        onClose={() => setNewOcOpen(false)}
      >
        <form onSubmit={handleCreateOc} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Minuta / CT-e afetada" required>
              <select
                required
                value={ocMinutaId}
                onChange={(e) => setOcMinutaId(e.target.value)}
                className={inputCls}
              >
                <option value="">Selecione...</option>
                {data.minutas.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.numero} · {m.remetente} → {m.destino}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Motivo / Código" required>
              <select value={ocCodigo} onChange={(e) => setOcCodigo(e.target.value)} className={inputCls}>
                {OCORRENCIA_CODIGOS.map((oc) => (
                  <option key={oc.codigo} value={oc.codigo}>
                    {oc.codigo} — {oc.motivo}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Prioridade CRM">
              <select
                value={ocPrioridade}
                onChange={(e) => setOcPrioridade(e.target.value as OcorrenciaPrioridade)}
                className={inputCls}
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </Field>
            <Field label="SLA Limite">
              <input
                type="date"
                value={ocSla}
                onChange={(e) => setOcSla(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
          <Field label="Responsável pelo atendimento">
            <input
              type="text"
              maxLength={100}
              value={ocResponsavel}
              onChange={(e) => setOcResponsavel(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Relato da ocorrência" required>
            <textarea
              required
              rows={3}
              maxLength={500}
              value={ocDescricao}
              onChange={(e) => setOcDescricao(e.target.value)}
              placeholder="Descreva o problema reportado, contato do cliente e ação esperada..."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#CBD5E1]">
            <button type="button" onClick={() => setNewOcOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Abrir no CRM'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* MODAL: TRATATIVA COMPLETA NO CRM */}
      <ModalShell
        open={Boolean(selectedOc)}
        title={`Tratativa CRM — Minuta ${selectedOc?.minutaNumero ?? ''}`}
        subtitle={selectedOc ? `${selectedOc.codigo} — ${selectedOc.motivo}` : undefined}
        onClose={() => setSelectedOc(null)}
        maxWidth="max-w-4xl"
      >
        {selectedOc && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            {/* Coluna Esquerda: Contexto + Controle CRM */}
            <div className="lg:col-span-5 space-y-3">
              <div className="p-3 bg-white border border-[#9BB0C6] rounded-[2px] space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#1E3B59] border-b border-[#D5E1EF] pb-1">
                  Dados da Carga / Cliente
                </div>
                <div className="font-bold text-[#0F172A]">
                  {selectedOc.clienteNome || selectedMinuta?.remetente || '—'}
                </div>
                {selectedMinuta && (
                  <div className="text-[11px] text-slate-700 space-y-0.5">
                    <div>
                      <strong>Destinatário:</strong> {selectedMinuta.destinatario}
                    </div>
                    <div>
                      <strong>Rota:</strong> {selectedMinuta.origem} → {selectedMinuta.destino}
                    </div>
                    <div>
                      <strong>NF-e:</strong> <span className="font-mono">{selectedMinuta.numeroNfe || '—'}</span>
                    </div>
                    <div>
                      <strong>Carga / Frete:</strong>{' '}
                      <span className="font-mono font-bold text-[#0F172A]">
                        {formatBRL(selectedMinuta.valorNota)}
                      </span>{' '}
                      / Frete{' '}
                      <span className="font-mono font-bold text-[#D95312]">
                        {formatBRL(selectedMinuta.valorFrete)}
                      </span>
                    </div>
                  </div>
                )}
                <div className="pt-2 flex flex-wrap gap-1.5">
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-[11px]"
                  >
                    <MessageSquare className="w-3 h-3" />
                    WhatsApp
                  </a>
                  <a
                    href={mailHref}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-[11px]"
                  >
                    <Mail className="w-3 h-3" />
                    E-mail
                  </a>
                </div>
              </div>

              <div className="p-3 bg-white border border-[#9BB0C6] rounded-[2px] space-y-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#1E3B59] border-b border-[#D5E1EF] pb-1">
                  Gestão da Ocorrência no CRM
                </div>

                {!canHandleOccurrences && (
                  <div className="p-2 bg-red-50 border border-red-300 rounded-[2px] text-[11px] text-red-900 font-semibold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    Seu usuário não tem permissão para alterar ou concluir ocorrências.
                  </div>
                )}

                <Field label="Etapa CRM">
                  <select
                    value={editEtapa}
                    disabled={!canHandleOccurrences || selectedOc.status === 'estornada'}
                    onChange={(e) => setEditEtapa(e.target.value as OcorrenciaEtapaCrm)}
                    className={inputCls}
                  >
                    {OCORRENCIA_ETAPAS_CRM.map((et) => (
                      <option key={et.id} value={et.id}>
                        {et.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Prioridade">
                    <select
                      value={editPrioridade}
                      disabled={!canHandleOccurrences || selectedOc.status === 'estornada'}
                      onChange={(e) => setEditPrioridade(e.target.value as OcorrenciaPrioridade)}
                      className={inputCls}
                    >
                      <option value="baixa">Baixa</option>
                      <option value="media">Média</option>
                      <option value="alta">Alta</option>
                      <option value="urgente">Urgente</option>
                    </select>
                  </Field>
                  <Field label="SLA Limite">
                    <input
                      type="date"
                      value={editSla}
                      disabled={!canHandleOccurrences || selectedOc.status === 'estornada'}
                      onChange={(e) => setEditSla(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </Field>
                </div>
                <Field label="Responsável">
                  <input
                    type="text"
                    maxLength={100}
                    value={editResp}
                    disabled={!canHandleOccurrences || selectedOc.status === 'estornada'}
                    onChange={(e) => setEditResp(e.target.value)}
                    className={inputCls}
                  />
                </Field>

                {canHandleOccurrences && selectedOc.status !== 'estornada' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveCrmFields()}
                    className={`${btnSecondaryCls} w-full justify-center`}
                  >
                    Salvar dados CRM
                  </button>
                )}
              </div>

              {selectedOc.status === 'estornada' ? (
                <div className="p-3 bg-slate-100 border border-slate-400 rounded-[2px] text-[11px] text-slate-800">
                  <div className="font-bold flex items-center gap-1.5 mb-0.5">
                    <Lock className="w-3.5 h-3.5 text-slate-600" />
                    Ocorrência estornada (bloqueada para auditoria)
                  </div>
                  <div>{selectedOc.estornadaMotivo || 'Estornada no histórico operacional.'}</div>
                </div>
              ) : isOcorrenciaAtiva(selectedOc.status) ? (
                <div className="p-3 bg-[#ECFDF5] border border-emerald-400 rounded-[2px] space-y-2">
                  <div className="text-[10px] font-bold uppercase text-emerald-900">
                    Concluir / Resolver Ocorrência
                  </div>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={resolucaoTexto}
                    disabled={!canHandleOccurrences}
                    onChange={(e) => setResolucaoTexto(e.target.value)}
                    placeholder="Parecer final / solução acordada com o cliente..."
                    className={inputCls}
                  />
                  <button
                    type="button"
                    disabled={!canHandleOccurrences || saving}
                    onClick={() => void handleResolveOccurrence()}
                    className={`${btnPrimaryCls} w-full justify-center`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Concluir Ocorrência
                  </button>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 border border-emerald-400 rounded-[2px] text-[11px] text-emerald-950 space-y-2">
                  <div>
                    <div className="font-bold flex items-center gap-1.5 mb-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      Ocorrência resolvida
                    </div>
                    <div>{selectedOc.resolucao || 'Finalizada via CRM Comercial.'}</div>
                  </div>
                  {canHandleOccurrences && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleReopenOccurrence(selectedOc)}
                      className={`${btnSecondaryCls} w-full justify-center border-emerald-500 text-emerald-900 hover:bg-emerald-100`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reabrir tratativa
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Coluna Direita: Interações + Timeline CRM */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="p-3 bg-[#FFFBEB] border border-[#FCD34D] rounded-[2px]">
                <div className="text-[10px] font-bold uppercase text-[#92400E] flex items-center gap-1 mb-0.5">
                  <AlertTriangle className="w-3 h-3" />
                  Descrição original da ocorrência
                </div>
                <div className="text-[#0F172A]">{selectedOc.descricao}</div>
              </div>

              {canHandleOccurrences && (
                <form
                  onSubmit={handleAddInteraction}
                  className="p-3 bg-white border border-[#9BB0C6] rounded-[2px] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-[#1E3B59]">
                      Registrar contato / tratativa CRM
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {([
                        ['whatsapp', 'WhatsApp', MessageSquare],
                        ['telefone', 'Ligação', Phone],
                        ['email', 'E-mail', Mail],
                        ['nota_interna', 'Nota', Headset],
                      ] as const).map(([id, label, Icon]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setMsgCanal(id)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border text-[10px] font-bold cursor-pointer ${
                            msgCanal === id
                              ? 'bg-[#1D3550] text-white border-[#0F243B]'
                              : 'bg-[#F4F8FD] text-[#1E3B59] border-[#9BB0C6]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    required
                    rows={2}
                    maxLength={600}
                    value={msgTexto}
                    onChange={(e) => setMsgTexto(e.target.value)}
                    placeholder="Ex.: Cliente contatado via WhatsApp, confirmou nova janela de recebimento amanhã às 09h..."
                    className={inputCls}
                  />
                  <div className="flex justify-end">
                    <button type="submit" disabled={saving} className={btnPrimaryCls}>
                      <Send className="w-3.5 h-3.5" />
                      Registrar tratativa
                    </button>
                  </div>
                </form>
              )}

              <div className="p-3 bg-white border border-[#9BB0C6] rounded-[2px] flex-1 max-h-[300px] overflow-y-auto brudam-scroll space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#1E3B59] border-b border-[#D5E1EF] pb-1">
                  Histórico de Tratativas CRM ({tratativas.length})
                </div>
                {loadingTratativas ? (
                  <div className="text-center text-slate-600 py-4">Carregando histórico...</div>
                ) : tratativas.length === 0 ? (
                  <div className="text-center text-slate-600 py-4">
                    Nenhuma interação registrada ainda. Registre o primeiro contato acima.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {tratativas.map((tr) => (
                      <div
                        key={tr.id}
                        className="p-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-[2px] text-[11px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                          <span className="font-bold text-[#1E3B59]">
                            {tr.autorNome} ·{' '}
                            <span className="text-[#D95312]">
                              {CRM_TRATATIVA_CANAL_LABEL[tr.canal] || tr.canal}
                            </span>
                          </span>
                          <span className="font-mono text-[10px] text-slate-600">
                            {formatTimestampBR(tr.createdAt)}
                          </span>
                        </div>
                        <div className="text-[#0F172A]">{tr.mensagem}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </ModalShell>

      {/* MODAL: CADASTRAR / EDITAR USUÁRIO COMERCIAL CRM */}
      <ModalShell
        open={userModalOpen}
        title={editingUserId ? 'Editar Operador Comercial / CRM' : 'Novo Operador Comercial / CRM'}
        subtitle="Defina se este usuário pode tratar e concluir ocorrências pelo CRM"
        onClose={() => setUserModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveUser} className="space-y-3">
          <Field label="Nome completo" required>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={uNome}
              onChange={(e) => setUNome(e.target.value)}
              placeholder="Ex.: Mariana Souza"
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="E-mail">
              <input
                type="email"
                maxLength={120}
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                placeholder="mariana@empresa.com.br"
                className={inputCls}
              />
            </Field>
            <Field label="Cargo / Setor">
              <input
                type="text"
                maxLength={80}
                value={uCargo}
                onChange={(e) => setUCargo(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Perfil">
            <select
              value={uPerfil}
              onChange={(e) => setUPerfil(e.target.value as CrmUsuarioPerfil)}
              className={inputCls}
            >
              <option value="comercial">Comercial / CRM</option>
              <option value="sac">SAC / Atendimento</option>
              <option value="gerente">Gerente</option>
              <option value="operacional">Operacional</option>
            </select>
          </Field>

          <label className="flex items-start gap-2.5 p-2.5 bg-[#ECFDF5] border border-emerald-300 rounded-[2px] cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={uPodeTratar}
              onChange={(e) => setUPodeTratar(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong className="text-emerald-950">Permitir tratar ocorrências pelo CRM</strong>
              <span className="block text-[11px] text-emerald-900">
                Quando marcado, este operador comercial pode mover etapas, registrar contatos, alterar SLA e concluir ocorrências.
              </span>
            </span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={uAtivo} onChange={(e) => setUAtivo(e.target.checked)} />
            <span>Operador ativo</span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#CBD5E1]">
            <button type="button" onClick={() => setUserModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar operador'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
