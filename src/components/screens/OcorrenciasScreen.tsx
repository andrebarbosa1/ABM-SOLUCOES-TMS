import React, { useEffect, useMemo, useState } from 'react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import {
  Check,
  CheckCircle2,
  Clock,
  CopyCheck,
  Download,
  Edit3,
  Eraser,
  Eye,
  FilePlus2,
  Filter,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Smartphone,
  Trash2,
  Truck,
  Undo2,
  Bell,
  AlertCircle,
  ChevronDown,
} from 'lucide-react';
import {
  MINUTA_STATUS_META,
  OCORRENCIA_CODIGOS,
  OCORRENCIA_STATUS_META,
  clampStr,
  exportToCsv,
  formatTimestampBR,
  generateDocId,
  isOcorrenciaAtiva,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  corrigirOcorrencia,
  createRecord,
  deleteRecord,
  estornarOcorrencia,
  updateRecord,
} from '../../lib/tmsService';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { Minuta, Ocorrencia, TmsDataState } from '../../lib/types';
import {
  EstornoModalMode,
  EstornoOcorrenciaModal,
  isDriverOccurrence,
} from '../EstornoOcorrenciaModal';
import { resolveFilialFields, useFilial } from '../FilialContext';
import {
  Field,
  ModalShell,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

type AcaoPendencia = '' | 'reentregar' | 'devolver' | 'liberar';
type ActiveTab = 'resolvidas' | 'aguardando';

interface PendenciaMeta {
  acao?: AcaoPendencia;
  definidoEm?: string;
  definidoPor?: string;
  concluidoEm?: string;
}

const ACAO_META: Record<Exclude<AcaoPendencia, ''>, { label: string; badgeCls: string }> = {
  reentregar: { label: '(Re)Entregar', badgeCls: 'bg-[#E0F4F7] text-[#155E75] border-[#52A5B5]' },
  devolver: { label: 'Devolver', badgeCls: 'bg-[#FDECEE] text-[#9F1239] border-[#EC4C56]' },
  liberar: { label: 'Liberar', badgeCls: 'bg-[#E6F4FC] text-[#0C4A6E] border-[#2196D9]' },
};

const fieldCls =
  'w-full h-[22px] px-1.5 text-[11px] bg-white border border-[#94A8BF] rounded-[1px] text-[#0F172A] focus:outline-none focus:border-[#2196D9]';
const labelCls = 'block text-[10px] text-[#1E3A5F] leading-tight mb-0.5 truncate';

function toDateMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? null : t;
  }
  if (typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return null;
}

function diffDays(startMs: number | null, endMs: number | null): string {
  if (!startMs || !endMs) return '';
  const days = Math.max(0, Math.floor((endMs - startMs) / 86400000));
  return String(days);
}

function formatShortDateTime(val?: string | null): string {
  if (!val) return '';
  const t = Date.parse(val);
  if (Number.isNaN(t)) return val;
  return new Date(t).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OcorrenciasScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  canEditDelivered = false,
  operatorName,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  canEditDelivered?: boolean;
  operatorName?: string;
}) {
  const { filiais: ctxFiliais, activeFilial } = useFilial();
  const storageKey = `tms_pendencias_meta_${uid}`;
  const [metaMap, setMetaMap] = useState<Record<string, PendenciaMeta>>({});

  useEffect(() => {
    let active = true;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, PendenciaMeta>;
        if (parsed && typeof parsed === 'object') setMetaMap(parsed);
      }
    } catch {
      // ignora erro de leitura local
    }
    void loadWorkspaceKv<Record<string, PendenciaMeta>>(
      uid,
      'ocorrencia_meta',
      {},
      storageKey,
    ).then((cloud) => {
      if (active && cloud && typeof cloud === 'object') setMetaMap(cloud);
    });
    return () => {
      active = false;
    };
  }, [uid, storageKey]);

  const updateMetaLocal = (occId: string, patch: Partial<PendenciaMeta>) => {
    setMetaMap((prev) => {
      const next = { ...prev, [occId]: { ...(prev[occId] ?? {}), ...patch } };
      void saveWorkspaceKv(uid, 'ocorrencia_meta', next, storageKey);
      return next;
    });
  };

  // Tabs & Selection
  const [activeTab, setActiveTab] = useState<ActiveTab>('aguardando');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);

  // Filters matching classic screenshot
  const [fCliente, setFCliente] = useState('');
  const [fFilial, setFFilial] = useState('');
  const [fOcorrencia, setFOcorrencia] = useState('');
  const [fNumero, setFNumero] = useState('');
  const [fPedido, setFPedido] = useState('');
  const [fAberturaDe, setFAberturaDe] = useState('');
  const [fAberturaAte, setFAberturaAte] = useState('');
  const [fEmissaoDe, setFEmissaoDe] = useState('');
  const [fEmissaoAte, setFEmissaoAte] = useState('');
  const [fSolucao, setFSolucao] = useState('');
  const [fSomenteAberto, setFSomenteAberto] = useState(true);
  const [fAcaoBanner, setFAcaoBanner] = useState<AcaoPendencia>('');
  const [showEstornadas, setShowEstornadas] = useState(false);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [minutaSearch, setMinutaSearch] = useState('');
  const [minutaId, setMinutaId] = useState('');
  const [codigo, setCodigo] = useState('02');
  const [descricao, setDescricao] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [saving, setSaving] = useState(false);

  const [detailOcc, setDetailOcc] = useState<Ocorrencia | null>(null);
  const [resolving, setResolving] = useState<Ocorrencia | null>(null);
  const [resolucao, setResolucao] = useState('');

  const [estornoTarget, setEstornoTarget] = useState<{
    oc: Ocorrencia;
    mode: EstornoModalMode;
  } | null>(null);

  const autorNome = operatorName || data.crmUsuarios[0]?.nome || 'Equipe Autorizada';

  const minutaById = useMemo(() => {
    const map = new Map<string, Minuta>();
    data.minutas.forEach((m) => map.set(m.id, m));
    return map;
  }, [data.minutas]);

  const manifestoByMinutaId = useMemo(() => {
    const map = new Map<string, (typeof data.manifestos)[number]>();
    data.manifestos.forEach((man) => {
      if (man.status === 'cancelado') return;
      (man.minutaIds ?? []).forEach((id) => {
        if (!map.has(id)) map.set(id, man);
      });
    });
    return map;
  }, [data.manifestos]);

  const clientesUnicos = useMemo(() => {
    const set = new Set<string>();
    data.ocorrencias.forEach((o) => {
      const min = minutaById.get(o.minutaId);
      const name = min?.destinatario || o.clienteNome || '';
      if (name) set.add(name);
    });
    return Array.from(set).sort();
  }, [data.ocorrencias, minutaById]);

  const filiaisUnicas = useMemo(() => {
    const set = new Set<string>();
    if (data.workspace?.companyName) set.add(data.workspace.companyName);
    data.minutas.forEach((m) => {
      if (m.origem) set.add(m.origem);
    });
    return Array.from(set).sort();
  }, [data.minutas, data.workspace?.companyName]);

  const kpiCounts = useMemo(() => {
    let aguardando = 0;
    let reentregar = 0;
    let devolver = 0;
    let liberar = 0;
    let resolvidas = 0;
    let estornadas = 0;

    data.ocorrencias.forEach((oc) => {
      if (oc.status === 'estornada') {
        estornadas += 1;
        return;
      }
      if (oc.status === 'resolvida') {
        resolvidas += 1;
        return;
      }
      if (isOcorrenciaAtiva(oc.status)) {
        aguardando += 1;
        const acao = metaMap[oc.id]?.acao ?? '';
        if (acao === 'reentregar') reentregar += 1;
        if (acao === 'devolver') devolver += 1;
        if (acao === 'liberar') liberar += 1;
      }
    });

    return { aguardando, reentregar, devolver, liberar, resolvidas, estornadas };
  }, [data.ocorrencias, metaMap]);

  const clearFilters = () => {
    setFCliente('');
    setFFilial('');
    setFOcorrencia('');
    setFNumero('');
    setFPedido('');
    setFAberturaDe('');
    setFAberturaAte('');
    setFEmissaoDe('');
    setFEmissaoAte('');
    setFSolucao('');
    setFAcaoBanner('');
    setFSomenteAberto(activeTab === 'aguardando');
    setShowEstornadas(false);
  };

  const filteredOccs = useMemo(() => {
    const numQ = fNumero.trim().toLowerCase();
    const pedQ = fPedido.trim().toLowerCase();
    const abDe = fAberturaDe ? Date.parse(fAberturaDe) : null;
    const abAte = fAberturaAte ? Date.parse(fAberturaAte) + 60000 : null;
    const emDe = fEmissaoDe ? Date.parse(`${fEmissaoDe}T00:00:00`) : null;
    const emAte = fEmissaoAte ? Date.parse(`${fEmissaoAte}T23:59:59`) : null;

    return data.ocorrencias.filter((oc) => {
      if (oc.status === 'estornada' && !showEstornadas) return false;

      if (activeTab === 'resolvidas') {
        if (fSomenteAberto && oc.status !== 'resolvida' && !showEstornadas) {
          return false;
        }
        if (oc.status !== 'resolvida' && !(showEstornadas && oc.status === 'estornada')) {
          return false;
        }
      } else {
        if (fSomenteAberto) {
          if (!isOcorrenciaAtiva(oc.status) && !(showEstornadas && oc.status === 'estornada')) {
            return false;
          }
        } else {
          if (oc.status === 'resolvida') return false;
        }
      }

      const meta = metaMap[oc.id] ?? {};
      const acao = meta.acao ?? '';
      if (fAcaoBanner && acao !== fAcaoBanner) return false;
      if (fSolucao && acao !== fSolucao) return false;

      const min = minutaById.get(oc.minutaId);
      const cli = min?.destinatario || oc.clienteNome || '';
      if (fCliente && cli !== fCliente) return false;

      if (fFilial && min?.origem !== fFilial && data.workspace?.companyName !== fFilial) {
        return false;
      }

      if (fOcorrencia && oc.codigo !== fOcorrencia) return false;

      if (numQ) {
        const matchNum = `${oc.minutaNumero} ${min?.numeroNfe ?? ''} ${oc.codigo}`.toLowerCase();
        if (!matchNum.includes(numQ)) return false;
      }

      if (pedQ) {
        const matchPed = `${min?.coletaNumero ?? ''} ${oc.descricao} ${min?.observacoes ?? ''}`.toLowerCase();
        if (!matchPed.includes(pedQ)) return false;
      }

      const createdMs = toDateMs(oc.createdAt);
      if (abDe && (!createdMs || createdMs < abDe)) return false;
      if (abAte && (!createdMs || createdMs > abAte)) return false;

      const minCreatedMs = toDateMs(min?.createdAt ?? oc.createdAt);
      if (emDe && (!minCreatedMs || minCreatedMs < emDe)) return false;
      if (emAte && (!minCreatedMs || minCreatedMs > emAte)) return false;

      return true;
    });
  }, [
    data.ocorrencias,
    data.workspace?.companyName,
    activeTab,
    showEstornadas,
    fSomenteAberto,
    fAcaoBanner,
    fSolucao,
    fCliente,
    fFilial,
    fOcorrencia,
    fNumero,
    fPedido,
    fAberturaDe,
    fAberturaAte,
    fEmissaoDe,
    fEmissaoAte,
    metaMap,
    minutaById,
  ]);

  const selectedOcc = useMemo(
    () => filteredOccs.find((o) => o.id === selectedId) ?? data.ocorrencias.find((o) => o.id === selectedId) ?? null,
    [filteredOccs, data.ocorrencias, selectedId],
  );

  const selectableMinutas = useMemo(() => {
    const q = minutaSearch.trim().toLowerCase();
    if (!q) return data.minutas;
    return data.minutas.filter((m) =>
      `${m.numero} ${m.numeroNfe ?? ''} ${m.remetente} ${m.destinatario} ${m.destino}`
        .toLowerCase()
        .includes(q),
    );
  }, [data.minutas, minutaSearch]);

  const handleSetAcao = (oc: Ocorrencia, acao: Exclude<AcaoPendencia, ''>) => {
    updateMetaLocal(oc.id, {
      acao,
      definidoEm: new Date().toISOString(),
      definidoPor: autorNome,
    });
    const label = ACAO_META[acao].label;
    onNotify(`Pendência ${oc.minutaNumero} definida para "${label}".`);
  };

  const handleExportCsv = () => {
    exportToCsv(
      'gestao_pendencias.csv',
      [
        'Ação Pendência',
        'Sit.',
        'Motivo Solução',
        'Pendência',
        'Definido Em',
        'Número',
        'Definido Por',
        'Responsável',
        'Dias Até Definição',
        'Dias Até Concluir',
        'Cliente',
      ],
      filteredOccs.map((oc) => {
        const meta = metaMap[oc.id] ?? {};
        const min = minutaById.get(oc.minutaId);
        const createdMs = toDateMs(oc.createdAt);
        const defMs = meta.definidoEm ? Date.parse(meta.definidoEm) : null;
        const concMs = meta.concluidoEm ? Date.parse(meta.concluidoEm) : null;
        return [
          meta.acao ? ACAO_META[meta.acao].label : '',
          OCORRENCIA_STATUS_META[oc.status].label,
          oc.resolucao ?? '',
          `${oc.codigo} - ${oc.motivo}`,
          formatShortDateTime(meta.definidoEm),
          oc.minutaNumero,
          meta.definidoPor ?? '',
          oc.responsavel ?? '',
          diffDays(createdMs, defMs),
          diffDays(createdMs, concMs),
          min?.destinatario ?? oc.clienteNome ?? '',
        ];
      }),
    );
    onNotify('Planilha de pendências exportada.');
  };

  const handleOpenCreate = () => {
    if (!minutaId) {
      const first = data.minutas.find(
        (m) => m.status !== 'cancelada' && (m.status !== 'entregue' || canEditDelivered),
      );
      if (first) setMinutaId(first.id);
    }
    setMinutaSearch('');
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = data.minutas.find((m) => m.id === minutaId);
    if (!target) {
      onNotify('Selecione uma minuta válida para registrar a pendência.', 'error');
      return;
    }
    if (target.status === 'cancelada') {
      onNotify('Não é possível registrar pendência em documento cancelado.', 'error');
      return;
    }
    if (target.status === 'entregue' && !canEditDelivered) {
      onNotify('Documento entregue protegido. Somente equipe autorizada (Admin / Gerência) pode alterar.', 'error');
      return;
    }
    const ocMeta = OCORRENCIA_CODIGOS.find((o) => o.codigo === codigo) ?? OCORRENCIA_CODIGOS[1];
    setSaving(true);
    try {
      const occId = generateDocId('OC');
      await createRecord('ocorrencias', occId, uid, {
        minutaId: target.id,
        minutaNumero: target.numero,
        codigo: ocMeta.codigo,
        motivo: ocMeta.motivo,
        descricao: clampStr(descricao, 500),
        responsavel: clampStr(responsavel || autorNome, 100),
        resolucao: '',
        status: 'aberta',
        clienteNome: clampStr(target.destinatario || '', 140),
        origem: 'interno',
        ...(target.filialId && target.filialNome
          ? { filialId: target.filialId, filialNome: target.filialNome }
          : resolveFilialFields(activeFilial, ctxFiliais)),
      });

      if (target.status !== 'entregue') {
        await addMinutaEventAndStatus(uid, target.id, codigo === '01' ? 'entregue' : 'ocorrencia', {
          codigo: ocMeta.codigo,
          titulo: ocMeta.motivo,
          local: target.destino,
          detalhe: clampStr(descricao, 300),
        });
      }

      setModalOpen(false);
      setMinutaSearch('');
      setDescricao('');
      setResponsavel('');
      setActiveTab('aguardando');
      setSelectedId(occId);
      await onRefresh();
      onNotify(`Pendência / Ocorrência ${ocMeta.codigo} registrada na minuta ${target.numero}.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao registrar pendência.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolving) return;
    setSaving(true);
    try {
      await updateRecord('ocorrencias', resolving.id, {
        status: 'resolvida',
        resolucao: clampStr(resolucao, 500),
      });
      const existing = metaMap[resolving.id] ?? {};
      const nowIso = new Date().toISOString();
      updateMetaLocal(resolving.id, {
        definidoEm: existing.definidoEm || nowIso,
        definidoPor: existing.definidoPor || autorNome,
        concluidoEm: nowIso,
      });
      const minNum = resolving.minutaNumero;
      if (detailOcc?.id === resolving.id) setDetailOcc(null);
      setResolving(null);
      setResolucao('');
      await onRefresh();
      onNotify(`Pendência da minuta ${minNum} concluída.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao concluir pendência.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmEstorno = async (params: {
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
    setSaving(true);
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
      setEstornoTarget(null);
      if (detailOcc?.id === oc.id) setDetailOcc(null);
      await onRefresh();
      onNotify(
        params.reabrirComCorrecao
          ? `Ocorrência ${oc.codigo} estornada e nova ocorrência ${params.reabrirComCorrecao.codigo} lançada na minuta ${oc.minutaNumero}.`
          : `Ocorrência ${oc.codigo} da minuta ${oc.minutaNumero} estornada.`,
      );
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao estornar ocorrência.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmCorrecao = async (params: {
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
    setSaving(true);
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
      setEstornoTarget(null);
      if (detailOcc?.id === oc.id) setDetailOcc(null);
      await onRefresh();
      onNotify(`Ocorrência da minuta ${oc.minutaNumero} corrigida.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao corrigir ocorrência.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReabrir = (oc: Ocorrencia) => {
    void updateRecord('ocorrencias', oc.id, {
      status: 'em_tratativa',
      etapaCrm: 'em_analise',
    })
      .then(() => {
        void onRefresh();
        onNotify(`Pendência ${oc.minutaNumero} reaberta.`);
      })
      .catch((err) =>
        onNotify(formatFirestoreErrorMessage(err, 'Erro ao reabrir pendência.'), 'error'),
      );
  };

  const handleDelete = (oc: Ocorrencia) => {
    void deleteRecord('ocorrencias', oc.id)
      .then(() => {
        if (selectedId === oc.id) setSelectedId(null);
        void onRefresh();
        onNotify('Pendência excluída.');
      })
      .catch((err) =>
        onNotify(formatFirestoreErrorMessage(err, 'Erro ao excluir pendência.'), 'error'),
      );
  };

  const estornoMinuta = estornoTarget ? minutaById.get(estornoTarget.oc.minutaId) ?? null : null;
  const estornoHasOtherActive = estornoTarget
    ? data.ocorrencias.some(
        (o) =>
          o.minutaId === estornoTarget.oc.minutaId &&
          o.id !== estornoTarget.oc.id &&
          isOcorrenciaAtiva(o.status),
      )
    : false;

  const detailMinuta = detailOcc ? minutaById.get(detailOcc.minutaId) ?? null : null;
  const detailManifesto = detailOcc ? manifestoByMinutaId.get(detailOcc.minutaId) ?? null : null;

  return (
    <div className="bg-[#DCE6F2] border border-[#7F9DB9] rounded-[2px] shadow-sm overflow-hidden text-[#0F172A]">
      {/* Barra de título clássica */}
      <div className="bg-gradient-to-b from-[#E6EEF8] to-[#CBD9EC] border-b border-[#8FA5BF] px-2.5 py-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-full bg-[#D93848] text-white text-[10px] font-black inline-flex items-center justify-center leading-none">
            b
          </span>
          <span className="text-[11px] font-semibold text-[#1E3A5F]">
            Gestão de Pendências ::{' '}
            {activeFilial && !activeFilial.isTodas
              ? activeFilial.nome
              : 'Todas as Filiais'}
          </span>
        </div>
        {!canEditDelivered && (
          <span className="inline-flex items-center gap-1 text-[10px] text-amber-900 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-[2px]">
            <Lock className="w-3 h-3" />
            Estorno/correção restrito a Admin / Gerência
          </span>
        )}
      </div>

      {/* Barra de ferramentas superior */}
      <div className="bg-[#C9D8EC] border-b border-[#8FA5BF] px-2 py-1 flex flex-wrap items-center gap-1 relative">
        <button
          type="button"
          onClick={() => void onRefresh()}
          title="Atualizar pendências"
          className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#7A4E1D] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 rotate-180" />
        </button>
        <button
          type="button"
          onClick={() => void onRefresh()}
          title="Pesquisar / Atualizar"
          className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#1565C0] cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={clearFilters}
          title="Limpar filtros"
          className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#B45309] cursor-pointer"
        >
          <Filter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleOpenCreate}
          disabled={data.minutas.length === 0}
          title="Registrar nova pendência / ocorrência"
          className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#1D4ED8] disabled:opacity-40 cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onNotify(`${kpiCounts.aguardando} pendência(s) aguardando solução no momento.`)
          }
          title="Resumo de alertas"
          className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#D97706] cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredOccs.length === 0}
          title="Exportar CSV"
          className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] disabled:opacity-40 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setOptionsOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#1E293B] bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] cursor-pointer"
          >
            Opções <ChevronDown className="w-3 h-3" />
          </button>
          {optionsOpen && (
            <div className="absolute left-0 top-full mt-0.5 z-30 w-48 bg-white border border-[#7F9DB9] shadow-md rounded-[2px] py-1 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setOptionsOpen(false);
                  handleOpenCreate();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#1D4ED8]" /> Nova Pendência
              </button>
              <button
                type="button"
                onClick={() => {
                  setOptionsOpen(false);
                  handleExportCsv();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" /> Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setOptionsOpen(false);
                  setShowEstornadas((v) => !v);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-orange-700" />
                {showEstornadas ? 'Ocultar estornadas' : `Exibir estornadas (${kpiCounts.estornadas})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOptionsOpen(false);
                  clearFilters();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer border-t border-slate-200 mt-0.5 pt-1.5"
              >
                <Eraser className="w-3.5 h-3.5 text-slate-600" /> Limpar filtros
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-[#1E3A5F] bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" /> Atualizar
        </button>
      </div>

      {/* 4 Cards KPI coloridos iguais à imagem */}
      <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-[#DCE6F2]">
        <button
          type="button"
          onClick={() => {
            setActiveTab('aguardando');
            setFAcaoBanner('');
          }}
          className={`h-[96px] bg-[#33383C] text-white px-5 flex items-center justify-between transition-all cursor-pointer rounded-[1px] shadow-sm ${
            activeTab === 'aguardando' && fAcaoBanner === ''
              ? 'ring-2 ring-amber-400'
              : 'hover:brightness-110'
          }`}
        >
          <div className="w-14 h-14 rounded-full bg-white border-[4px] border-[#C93B47] flex items-center justify-center shrink-0">
            <Clock className="w-8 h-8 text-[#33383C] stroke-[2.2]" />
          </div>
          <div className="text-right">
            <div className="text-[36px] font-extrabold leading-none font-mono tabular-nums">
              {kpiCounts.aguardando}
            </div>
            <div className="text-[13px] font-bold mt-1.5 leading-none">Aguardando Solução</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('aguardando');
            setFAcaoBanner((prev) => (prev === 'reentregar' ? '' : 'reentregar'));
          }}
          className={`h-[96px] bg-[#52A5B5] text-white px-5 flex items-center justify-between transition-all cursor-pointer rounded-[1px] shadow-sm ${
            fAcaoBanner === 'reentregar' ? 'ring-2 ring-[#1E293B]' : 'hover:brightness-105'
          }`}
        >
          <div className="w-14 h-14 rounded-full border-[4px] border-white flex items-center justify-center shrink-0">
            <Check className="w-9 h-9 text-white stroke-[3]" />
          </div>
          <div className="text-right">
            <div className="text-[36px] font-extrabold leading-none font-mono tabular-nums">
              {kpiCounts.reentregar}
            </div>
            <div className="text-[13px] font-bold mt-1.5 leading-none">(Re)Entregar</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('aguardando');
            setFAcaoBanner((prev) => (prev === 'devolver' ? '' : 'devolver'));
          }}
          className={`h-[96px] bg-[#EC4C56] text-white px-5 flex items-center justify-between transition-all cursor-pointer rounded-[1px] shadow-sm ${
            fAcaoBanner === 'devolver' ? 'ring-2 ring-[#1E293B]' : 'hover:brightness-105'
          }`}
        >
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <Undo2 className="w-12 h-12 text-white stroke-[2.6] -scale-y-100" />
          </div>
          <div className="text-right">
            <div className="text-[36px] font-extrabold leading-none font-mono tabular-nums">
              {kpiCounts.devolver}
            </div>
            <div className="text-[13px] font-bold mt-1.5 leading-none">Devolver</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('aguardando');
            setFAcaoBanner((prev) => (prev === 'liberar' ? '' : 'liberar'));
          }}
          className={`h-[96px] bg-[#2196D9] text-white px-5 flex items-center justify-between transition-all cursor-pointer rounded-[1px] shadow-sm ${
            fAcaoBanner === 'liberar' ? 'ring-2 ring-[#1E293B]' : 'hover:brightness-105'
          }`}
        >
          <div className="w-14 h-14 flex items-center justify-center shrink-0">
            <CopyCheck className="w-12 h-12 text-white stroke-[2.2]" />
          </div>
          <div className="text-right">
            <div className="text-[36px] font-extrabold leading-none font-mono tabular-nums">
              {kpiCounts.liberar}
            </div>
            <div className="text-[13px] font-bold mt-1.5 leading-none">Liberar</div>
          </div>
        </button>
      </div>

      {/* Filtros */}
      <div className="px-2 pb-1.5">
        <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2 pb-2 pt-1">
          <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Filtros</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-1.5">
            <div className="lg:col-span-3">
              <label className={labelCls}>Cliente:</label>
              <div className="flex items-center gap-0.5">
                <select
                  value={fCliente}
                  onChange={(e) => setFCliente(e.target.value)}
                  className={fieldCls}
                >
                  <option value="">Todos...</option>
                  {clientesUnicos.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {fCliente && (
                  <button
                    type="button"
                    onClick={() => setFCliente('')}
                    className="h-[22px] px-1 bg-[#E8EFF7] border border-[#94A8BF] text-[10px] text-[#1E3A5F] cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-2">
              <label className={labelCls}>Filial Emissão Documento:</label>
              <div className="flex items-center gap-0.5">
                <select
                  value={fFilial}
                  onChange={(e) => setFFilial(e.target.value)}
                  className={fieldCls}
                >
                  <option value="">Todas...</option>
                  {filiaisUnicas.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
                {fFilial && (
                  <button
                    type="button"
                    onClick={() => setFFilial('')}
                    className="h-[22px] px-1 bg-[#E8EFF7] border border-[#94A8BF] text-[10px] text-[#1E3A5F] cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className={labelCls}>Ocorrência:</label>
              <div className="flex items-center gap-0.5">
                <select
                  value={fOcorrencia}
                  onChange={(e) => setFOcorrencia(e.target.value)}
                  className={fieldCls}
                >
                  <option value="">Todas...</option>
                  {OCORRENCIA_CODIGOS.map((oc) => (
                    <option key={oc.codigo} value={oc.codigo}>
                      {oc.codigo} - {oc.motivo}
                    </option>
                  ))}
                </select>
                {fOcorrencia && (
                  <button
                    type="button"
                    onClick={() => setFOcorrencia('')}
                    className="h-[22px] px-1 bg-[#E8EFF7] border border-[#94A8BF] text-[10px] text-[#1E3A5F] cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-2">
              <label className={labelCls}>Número:</label>
              <input
                value={fNumero}
                onChange={(e) => setFNumero(e.target.value)}
                className={`${fieldCls} font-mono`}
              />
            </div>

            <div className="lg:col-span-2">
              <label className={labelCls}>Pedido:</label>
              <input
                value={fPedido}
                onChange={(e) => setFPedido(e.target.value)}
                className={`${fieldCls} font-mono`}
              />
            </div>

            <div className="lg:col-span-2">
              <label className={labelCls}>Abertura Pendência de:</label>
              <input
                type="datetime-local"
                value={fAberturaDe}
                onChange={(e) => setFAberturaDe(e.target.value)}
                className={`${fieldCls} font-mono text-[10px]`}
              />
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls}>Até:</label>
              <input
                type="datetime-local"
                value={fAberturaAte}
                onChange={(e) => setFAberturaAte(e.target.value)}
                className={`${fieldCls} font-mono text-[10px]`}
              />
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls}>Data de Emissão:</label>
              <input
                type="date"
                value={fEmissaoDe}
                onChange={(e) => setFEmissaoDe(e.target.value)}
                className={`${fieldCls} font-mono text-[10px]`}
              />
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls}>Até:</label>
              <input
                type="date"
                value={fEmissaoAte}
                onChange={(e) => setFEmissaoAte(e.target.value)}
                className={`${fieldCls} font-mono text-[10px]`}
              />
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls}>Solução Pendência:</label>
              <select
                value={fSolucao}
                onChange={(e) => setFSolucao(e.target.value)}
                className={fieldCls}
              >
                <option value="">Todas...</option>
                <option value="reentregar">(Re)Entregar</option>
                <option value="devolver">Devolver</option>
                <option value="liberar">Liberar</option>
              </select>
            </div>
            <div className="lg:col-span-2 flex items-end pb-0.5">
              <label className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[#1E3A5F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={fSomenteAberto}
                  onChange={(e) => setFSomenteAberto(e.target.checked)}
                  className="accent-[#1565C0]"
                />
                Somente Ocorrência em Aberto
              </label>
            </div>
          </div>
        </fieldset>
      </div>

      {/* Ações */}
      <div className="px-2 pb-1.5">
        <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2 pb-1.5 pt-0.5">
          <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">Ações</legend>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!selectedOcc || !isOcorrenciaAtiva(selectedOcc.status)}
              onClick={() => {
                if (!selectedOcc) return;
                setResolving(selectedOcc);
                setResolucao('');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-bold text-[#1E293B] hover:bg-white/70 border border-transparent hover:border-[#94A8BF] rounded-[2px] disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#2E9E3E] stroke-[3]" />
              Concluir
            </button>

            <span className="h-4 w-px bg-[#94A8BF]" />

            <button
              type="button"
              disabled={!selectedOcc || !isOcorrenciaAtiva(selectedOcc.status)}
              onClick={() => selectedOcc && handleSetAcao(selectedOcc, 'reentregar')}
              className="px-2 py-0.5 text-[10px] font-bold bg-[#E0F4F7] hover:bg-[#CBEBF0] border border-[#52A5B5] text-[#155E75] rounded-[2px] disabled:opacity-40 cursor-pointer"
            >
              (Re)Entregar
            </button>
            <button
              type="button"
              disabled={!selectedOcc || !isOcorrenciaAtiva(selectedOcc.status)}
              onClick={() => selectedOcc && handleSetAcao(selectedOcc, 'devolver')}
              className="px-2 py-0.5 text-[10px] font-bold bg-[#FDECEE] hover:bg-[#FAD6DB] border border-[#EC4C56] text-[#9F1239] rounded-[2px] disabled:opacity-40 cursor-pointer"
            >
              Devolver
            </button>
            <button
              type="button"
              disabled={!selectedOcc || !isOcorrenciaAtiva(selectedOcc.status)}
              onClick={() => selectedOcc && handleSetAcao(selectedOcc, 'liberar')}
              className="px-2 py-0.5 text-[10px] font-bold bg-[#E6F4FC] hover:bg-[#CBE8F8] border border-[#2196D9] text-[#0C4A6E] rounded-[2px] disabled:opacity-40 cursor-pointer"
            >
              Liberar
            </button>

            <span className="h-4 w-px bg-[#94A8BF]" />

            <button
              type="button"
              disabled={!selectedOcc}
              onClick={() => selectedOcc && setDetailOcc(selectedOcc)}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] text-[#1E293B] rounded-[2px] disabled:opacity-40 cursor-pointer"
            >
              <Eye className="w-3 h-3" /> Detalhes
            </button>

            {selectedOcc?.status === 'resolvida' && (
              <button
                type="button"
                onClick={() => handleReabrir(selectedOcc)}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 border border-emerald-400 text-emerald-900 rounded-[2px] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reabrir
              </button>
            )}

            {selectedOcc && selectedOcc.status !== 'estornada' && canEditDelivered && (
              <>
                <button
                  type="button"
                  onClick={() => setEstornoTarget({ oc: selectedOcc, mode: 'corrigir' })}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-blue-50 hover:bg-blue-100 border border-blue-300 text-[#1565C0] rounded-[2px] cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" /> Corrigir
                </button>
                <button
                  type="button"
                  onClick={() => setEstornoTarget({ oc: selectedOcc, mode: 'estornar' })}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-orange-50 hover:bg-orange-100 border border-orange-300 text-[#C2410C] rounded-[2px] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Estornar
                </button>
              </>
            )}

            {selectedOcc?.status === 'aberta' && (
              <button
                type="button"
                onClick={() => handleDelete(selectedOcc)}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-red-50 hover:bg-red-100 border border-red-300 text-red-700 rounded-[2px] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Excluir
              </button>
            )}
          </div>
        </fieldset>
      </div>

      {/* Abas: Pendências Resolvidas | Aguardando Solução */}
      <div className="px-2 pt-0.5 flex items-end gap-0.5 bg-[#DCE6F2] border-b border-[#94A8BF]">
        <button
          type="button"
          onClick={() => {
            setActiveTab('resolvidas');
            setFAcaoBanner('');
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] rounded-t-[2px] border border-b-0 cursor-pointer ${
            activeTab === 'resolvidas'
              ? 'bg-[#FFF5CC] border-[#D4B85A] font-bold text-[#1E293B]'
              : 'bg-[#E8EFF7] border-[#94A8BF] text-[#334155] hover:bg-white'
          }`}
        >
          <span className="w-3.5 h-3.5 rounded-[2px] bg-[#43A047] text-white inline-flex items-center justify-center">
            <Check className="w-2.5 h-2.5 stroke-[3]" />
          </span>
          Pendências Resolvidas
          {kpiCounts.resolvidas > 0 && (
            <span className="font-mono text-[10px] text-slate-600">({kpiCounts.resolvidas})</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('aguardando')}
          className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] rounded-t-[2px] border border-b-0 cursor-pointer ${
            activeTab === 'aguardando'
              ? 'bg-[#FFF5CC] border-[#D4B85A] font-bold text-[#1E293B]'
              : 'bg-[#E8EFF7] border-[#94A8BF] text-[#334155] hover:bg-white'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 text-[#D95312]" />
          Aguardando Solução
          {kpiCounts.aguardando > 0 && (
            <span className="font-mono text-[10px] text-slate-600">({kpiCounts.aguardando})</span>
          )}
        </button>
      </div>

      {/* Grade principal (11 colunas idênticas à referência) */}
      <div className="bg-white overflow-x-auto min-h-[280px]">
        <table className="w-full border-collapse text-[11px] min-w-[980px]">
          <thead>
            <tr className="bg-[#EEF3F9] border-b border-[#B9C8DA] text-[#1E293B] text-[10px] font-semibold">
              <th className="py-1 px-2 text-left border-r border-[#CBD5E1] whitespace-nowrap">Ação Pendência</th>
              <th className="py-1 px-2 text-center border-r border-[#CBD5E1] whitespace-nowrap">Sit.</th>
              <th className="py-1 px-2 text-left border-r border-[#CBD5E1] whitespace-nowrap">Motivo Solução</th>
              <th className="py-1 px-2 text-left border-r border-[#CBD5E1] whitespace-nowrap">Pendência</th>
              <th className="py-1 px-2 text-left border-r border-[#CBD5E1] whitespace-nowrap">Definido Em</th>
              <th className="py-1 px-2 text-left border-r border-[#CBD5E1] whitespace-nowrap">Número</th>
              <th className="py-1 px-2 text-left border-r border-[#CBD5E1] whitespace-nowrap">Definido Por</th>
              <th className="py-1 px-2 text-left border-r border-[#CBD5E1] whitespace-nowrap">Responsável</th>
              <th className="py-1 px-2 text-right border-r border-[#CBD5E1] whitespace-nowrap">Dias Até Definição</th>
              <th className="py-1 px-2 text-right border-r border-[#CBD5E1] whitespace-nowrap">Dias Até Concluir</th>
              <th className="py-1 px-2 text-left whitespace-nowrap">Cliente</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2F6]">
            {filteredOccs.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-24 text-center text-[11px] text-[#94A3B8]">
                  &lt;Nada para exibir &gt;
                </td>
              </tr>
            ) : (
              filteredOccs.map((oc) => {
                const meta = metaMap[oc.id] ?? {};
                const acao = meta.acao ?? '';
                const min = minutaById.get(oc.minutaId);
                const isSelected = selectedId === oc.id;
                const isDriver = isDriverOccurrence(oc);
                const isEstornada = oc.status === 'estornada';
                const createdMs = toDateMs(oc.createdAt);
                const defMs = meta.definidoEm ? Date.parse(meta.definidoEm) : null;
                const concMs = meta.concluidoEm ? Date.parse(meta.concluidoEm) : null;
                const stMeta = OCORRENCIA_STATUS_META[oc.status];

                return (
                  <tr
                    key={oc.id}
                    onClick={() => setSelectedId(oc.id)}
                    onDoubleClick={() => setDetailOcc(oc)}
                    className={`cursor-pointer select-none ${
                      isSelected
                        ? 'bg-[#0078D7] text-white'
                        : isEstornada
                          ? 'bg-slate-50 text-slate-400 hover:bg-slate-100'
                          : 'hover:bg-[#EBF4FD]'
                    }`}
                  >
                    <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">
                      {acao ? (
                        <span
                          className={`inline-block px-1.5 py-0 text-[10px] font-bold border rounded-[2px] ${
                            isSelected ? 'bg-white/20 text-white border-white/50' : ACAO_META[acao].badgeCls
                          }`}
                        >
                          {ACAO_META[acao].label}
                        </span>
                      ) : (
                        <span className={isSelected ? 'text-white/70' : 'text-slate-400'}>—</span>
                      )}
                    </td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] text-center whitespace-nowrap">
                      <span
                        className={`text-[10px] font-semibold ${
                          isSelected ? 'text-white' : stMeta.colorClass
                        }`}
                      >
                        {stMeta.label}
                      </span>
                    </td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[200px] truncate">
                      {isEstornada
                        ? `Estornada: ${oc.estornadaMotivo || ''}`
                        : oc.resolucao || '—'}
                    </td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">
                      <span className={`font-mono font-bold mr-1 ${isSelected ? 'text-white' : 'text-[#1E3A5F]'}`}>
                        {oc.codigo}
                      </span>
                      <span className={isEstornada ? 'line-through' : ''}>{oc.motivo}</span>
                      {isDriver && (
                        <Smartphone
                          className={`inline w-3 h-3 ml-1 ${isSelected ? 'text-amber-200' : 'text-[#F26522]'}`}
                        />
                      )}
                    </td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] font-mono whitespace-nowrap">
                      {formatShortDateTime(meta.definidoEm)}
                    </td>
                    <td className={`py-1 px-2 border-r border-[#E2E8F0] font-mono font-bold whitespace-nowrap ${isSelected ? 'text-white' : 'text-[#D95312]'}`}>
                      {oc.minutaNumero}
                    </td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">
                      {meta.definidoPor || ''}
                    </td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">
                      {oc.responsavel || '—'}
                    </td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] text-right font-mono tabular-nums">
                      {diffDays(createdMs, defMs)}
                    </td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] text-right font-mono tabular-nums">
                      {diffDays(createdMs, concMs)}
                    </td>
                    <td className="py-1 px-2 truncate max-w-[200px]">
                      {min?.destinatario || oc.clienteNome || '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Rodapé de contagem */}
      <div className="bg-[#EEF3F9] border-t border-[#94A8BF] px-2.5 py-0.5 flex items-center justify-between text-[10px] text-[#1E3A5F]">
        <span className="font-mono font-bold">{filteredOccs.length}</span>
        <span>
          Dica: clique em uma linha para habilitar as Ações acima ou dê duplo clique para abrir os detalhes.
        </span>
      </div>

      {/* Modal: Detalhes da Pendência / Ocorrência */}
      <ModalShell
        open={Boolean(detailOcc)}
        title={`Pendência ${detailOcc?.codigo ?? ''} — ${detailOcc?.minutaNumero ?? ''}`}
        onClose={() => setDetailOcc(null)}
        maxWidth="max-w-xl"
      >
        {detailOcc && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EEF2F6]">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#232E36] text-white">
                  {detailOcc.codigo}
                </span>
                <span className="text-sm font-bold text-[#232E36]">{detailOcc.motivo}</span>
                {isDriverOccurrence(detailOcc) && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-orange-50 text-[#C2410C] border border-orange-300 rounded">
                    <Smartphone className="w-3 h-3" />
                    App Motorista
                  </span>
                )}
              </div>
              <StatusText
                label={OCORRENCIA_STATUS_META[detailOcc.status].label}
                colorClass={OCORRENCIA_STATUS_META[detailOcc.status].colorClass}
              />
            </div>

            {detailMinuta && (
              <div className="grid grid-cols-2 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Remetente</div>
                  <div className="font-semibold text-[#232E36]">{detailMinuta.remetente}</div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Destinatário</div>
                  <div className="font-semibold text-[#232E36]">{detailMinuta.destinatario}</div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Destino</div>
                  <div className="text-slate-700 flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" />
                    {detailMinuta.destino}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">NF-e / Status atual</div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-700">{detailMinuta.numeroNfe || '—'}</span>
                    <StatusText
                      label={MINUTA_STATUS_META[detailMinuta.status].label}
                      colorClass={MINUTA_STATUS_META[detailMinuta.status].colorClass}
                    />
                  </div>
                </div>
                {detailManifesto && (
                  <div className="col-span-2 pt-2 border-t border-[#E2E8F0] flex items-center gap-2 text-slate-700">
                    <Truck className="w-3.5 h-3.5 text-[#F26522] shrink-0" />
                    <span>
                      Viagem <strong className="font-mono">{detailManifesto.numero}</strong> ·{' '}
                      <span className="font-mono font-semibold">{detailManifesto.veiculoPlaca}</span> ·{' '}
                      {detailManifesto.motoristaNome}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              <div className="text-[11px] font-bold text-[#232E36]">Descrição registrada</div>
              <div className="bg-white border border-[#CBD5E1] rounded-lg p-3 text-slate-700 whitespace-pre-wrap leading-relaxed">
                {detailOcc.descricao}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <div>
                <span className="text-slate-500">Responsável:</span>{' '}
                <strong className="text-[#232E36]">{detailOcc.responsavel || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500">Registrada em:</span>{' '}
                <strong className="font-mono text-[#232E36]">
                  {formatTimestampBR(detailOcc.createdAt)}
                </strong>
              </div>
            </div>

            {detailOcc.resolucao && detailOcc.status !== 'estornada' && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-emerald-900">
                <div className="font-bold mb-0.5">Parecer / Solução aplicada</div>
                <p className="whitespace-pre-wrap">{detailOcc.resolucao}</p>
              </div>
            )}

            {detailOcc.status === 'estornada' && (
              <div className="bg-orange-50 border border-orange-300 rounded-lg p-3 text-[#9A3412]">
                <div className="font-bold mb-0.5">Registro de Estorno (Auditoria)</div>
                <p>
                  Estornada{detailOcc.estornadaPor ? ` por ${detailOcc.estornadaPor}` : ''}
                  {detailOcc.estornadaEm
                    ? ` em ${new Date(detailOcc.estornadaEm).toLocaleString('pt-BR')}`
                    : ''}
                  .
                </p>
                {detailOcc.estornadaMotivo && (
                  <p className="mt-1 font-medium">Motivo: {detailOcc.estornadaMotivo}</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EEF2F6]">
              <div className="flex flex-wrap items-center gap-2">
                {isOcorrenciaAtiva(detailOcc.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      setResolving(detailOcc);
                      setResolucao('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Concluir
                  </button>
                )}
                {detailOcc.status !== 'estornada' && canEditDelivered && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEstornoTarget({ oc: detailOcc, mode: 'corrigir' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1565C0] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Corrigir
                    </button>
                    <button
                      type="button"
                      onClick={() => setEstornoTarget({ oc: detailOcc, mode: 'estornar' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#C2410C] bg-orange-50 hover:bg-orange-100 border border-orange-300 rounded cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Estornar
                    </button>
                  </>
                )}
              </div>
              <button type="button" onClick={() => setDetailOcc(null)} className={btnSecondaryCls}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal: Nova Pendência / Ocorrência */}
      <ModalShell open={modalOpen} title="Registrar Pendência / Ocorrência" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={minutaSearch}
                onChange={(e) => setMinutaSearch(e.target.value)}
                placeholder="Filtrar minutas por número, NF-e, cliente ou destino..."
                className={`${inputCls} pl-8`}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Minuta afetada" required>
                <select
                  required
                  value={minutaId}
                  onChange={(e) => setMinutaId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Selecione ({selectableMinutas.length} encontradas)...</option>
                  {selectableMinutas.map((m) => {
                    const locked =
                      m.status === 'cancelada' || (m.status === 'entregue' && !canEditDelivered);
                    return (
                      <option key={m.id} value={m.id} disabled={locked}>
                        {m.numero} · {m.destinatario} ({m.destino})
                        {m.status === 'cancelada'
                          ? ' [CANCELADA]'
                          : m.status === 'entregue'
                            ? locked
                              ? ' [ENTREGUE - BLOQUEADO]'
                              : ' [ENTREGUE]'
                            : ''}
                      </option>
                    );
                  })}
                </select>
              </Field>
              <Field label="Código de ocorrência" required>
                <select
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  className={inputCls}
                >
                  {OCORRENCIA_CODIGOS.map((oc) => (
                    <option key={oc.codigo} value={oc.codigo}>
                      {oc.codigo} — {oc.motivo}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>
          <Field label="Descrição detalhada" required>
            <textarea
              required
              rows={3}
              maxLength={500}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Relate o motivo, contato no local e próximas ações..."
              className={inputCls}
            />
          </Field>
          <Field label="Responsável pela tratativa">
            <input
              type="text"
              maxLength={100}
              value={responsavel}
              onChange={(e) => setResponsavel(e.target.value)}
              placeholder={autorNome}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Abrir pendência'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal: Concluir Pendência */}
      <ModalShell
        open={Boolean(resolving)}
        title={`Concluir pendência (${resolving?.minutaNumero ?? ''})`}
        onClose={() => setResolving(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleResolve} className="space-y-4">
          {resolving && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 text-xs space-y-1">
              <div className="font-bold text-[#232E36]">
                {resolving.codigo} — {resolving.motivo}
              </div>
              <div className="text-slate-600">{resolving.descricao}</div>
            </div>
          )}
          <Field label="Parecer / Motivo da Solução" required>
            <textarea
              required
              rows={3}
              maxLength={500}
              value={resolucao}
              onChange={(e) => setResolucao(e.target.value)}
              placeholder="Ex: Reentrega concluída no dia seguinte mediante contato com o destinatário."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setResolving(null)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Concluir pendência'}
            </button>
          </div>
        </form>
      </ModalShell>

      <EstornoOcorrenciaModal
        open={Boolean(estornoTarget)}
        mode={estornoTarget?.mode ?? 'estornar'}
        ocorrencia={estornoTarget?.oc ?? null}
        minuta={estornoMinuta}
        hasOtherActiveOcorrencias={estornoHasOtherActive}
        busy={saving}
        onConfirmEstorno={handleConfirmEstorno}
        onConfirmCorrecao={handleConfirmCorrecao}
        onClose={() => setEstornoTarget(null)}
      />
    </div>
  );
}
