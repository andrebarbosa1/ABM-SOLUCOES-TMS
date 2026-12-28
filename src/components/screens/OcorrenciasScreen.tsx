import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  Truck,
  X,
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
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

type OccFilter = 'todas' | 'pendentes' | 'resolvidas' | 'estornadas';
type OriginFilter = 'todas' | 'motorista' | 'interno';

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
  const [modalOpen, setModalOpen] = useState(false);
  const [minutaSearch, setMinutaSearch] = useState('');
  const [minutaId, setMinutaId] = useState('');
  const [codigo, setCodigo] = useState('02');
  const [descricao, setDescricao] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [saving, setSaving] = useState(false);

  const [filter, setFilter] = useState<OccFilter>('todas');
  const [originFilter, setOriginFilter] = useState<OriginFilter>('todas');
  const [codeFilter, setCodeFilter] = useState('todos');
  const [search, setSearch] = useState('');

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

  const counts = useMemo(() => {
    const pendentes = data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status)).length;
    const motoristaAtivas = data.ocorrencias.filter(
      (o) => isOcorrenciaAtiva(o.status) && isDriverOccurrence(o),
    ).length;
    const resolvidas = data.ocorrencias.filter((o) => o.status === 'resolvida').length;
    const estornadas = data.ocorrencias.filter((o) => o.status === 'estornada').length;
    return {
      todas: data.ocorrencias.length,
      pendentes,
      motoristaAtivas,
      resolvidas,
      estornadas,
    };
  }, [data.ocorrencias]);

  const filteredOccs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.ocorrencias.filter((o) => {
      if (filter === 'pendentes' && !isOcorrenciaAtiva(o.status)) return false;
      if (filter === 'resolvidas' && o.status !== 'resolvida') return false;
      if (filter === 'estornadas' && o.status !== 'estornada') return false;

      const isDrv = isDriverOccurrence(o);
      if (originFilter === 'motorista' && !isDrv) return false;
      if (originFilter === 'interno' && isDrv) return false;

      if (codeFilter !== 'todos' && o.codigo !== codeFilter) return false;

      if (!q) return true;
      const min = minutaById.get(o.minutaId);
      const hay = [
        o.minutaNumero,
        o.codigo,
        o.motivo,
        o.descricao,
        o.responsavel ?? '',
        o.resolucao ?? '',
        o.estornadaMotivo ?? '',
        o.estornadaPor ?? '',
        min?.remetente ?? '',
        min?.destinatario ?? '',
        min?.destino ?? '',
        min?.numeroNfe ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [data.ocorrencias, filter, originFilter, codeFilter, search, minutaById]);

  const selectableMinutas = useMemo(() => {
    const q = minutaSearch.trim().toLowerCase();
    if (!q) return data.minutas;
    return data.minutas.filter((m) =>
      `${m.numero} ${m.numeroNfe ?? ''} ${m.remetente} ${m.destinatario} ${m.destino}`
        .toLowerCase()
        .includes(q),
    );
  }, [data.minutas, minutaSearch]);

  const hasActiveFilters =
    filter !== 'todas' || originFilter !== 'todas' || codeFilter !== 'todos' || search.trim() !== '';

  const clearFilters = () => {
    setFilter('todas');
    setOriginFilter('todas');
    setCodeFilter('todos');
    setSearch('');
  };

  const handleExportCsv = () => {
    exportToCsv(
      'ocorrencias_entrega.csv',
      ['Minuta', 'Cliente', 'Destino', 'Codigo', 'Motivo', 'Origem', 'Descricao', 'Responsavel', 'Status', 'Resolucao', 'Estorno', 'Data'],
      filteredOccs.map((oc) => {
        const min = minutaById.get(oc.minutaId);
        return [
          oc.minutaNumero,
          min?.destinatario ?? oc.clienteNome ?? '',
          min?.destino ?? '',
          oc.codigo,
          oc.motivo,
          isDriverOccurrence(oc) ? 'App Motorista' : 'Interno',
          oc.descricao,
          oc.responsavel ?? '',
          OCORRENCIA_STATUS_META[oc.status].label,
          oc.resolucao ?? '',
          oc.status === 'estornada'
            ? `${oc.estornadaPor ?? ''} - ${oc.estornadaMotivo ?? ''}`
            : '',
          formatTimestampBR(oc.createdAt),
        ];
      }),
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = data.minutas.find((m) => m.id === minutaId);
    if (!target) {
      onNotify('Selecione uma minuta válida para registrar a ocorrência.', 'error');
      return;
    }
    if (target.status === 'cancelada') {
      onNotify('Não é possível registrar ocorrência em documento cancelado.', 'error');
      return;
    }
    if (target.status === 'entregue' && !canEditDelivered) {
      onNotify('Documento entregue protegido. Somente equipe autorizada (Admin / Gerência) pode alterar.', 'error');
      return;
    }
    const ocMeta =
      OCORRENCIA_CODIGOS.find((o) => o.codigo === codigo) ?? OCORRENCIA_CODIGOS[1];
    setSaving(true);
    try {
      await createRecord('ocorrencias', generateDocId('OC'), uid, {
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
      await onRefresh();
      onNotify(`Ocorrência ${ocMeta.codigo} registrada na minuta ${target.numero}.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao registrar ocorrência.'), 'error');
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
      const minNum = resolving.minutaNumero;
      if (detailOcc?.id === resolving.id) setDetailOcc(null);
      setResolving(null);
      setResolucao('');
      await onRefresh();
      onNotify(`Ocorrência da minuta ${minNum} resolvida.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao resolver ocorrência.'), 'error');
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

  const estornoMinuta = estornoTarget
    ? minutaById.get(estornoTarget.oc.minutaId) ?? null
    : null;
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
    <div className="space-y-3">
      <PageHeader
        code="510"
        moduleName="SAC"
        title="Ocorrências de Entrega"
        description="Gestão, tratativa, correção e estorno com auditoria das anomalias vinculadas às minutas."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredOccs.length === 0}
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => {
                if (!minutaId) {
                  const first = data.minutas.find(
                    (m) => m.status !== 'cancelada' && (m.status !== 'entregue' || canEditDelivered),
                  );
                  if (first) setMinutaId(first.id);
                }
                setMinutaSearch('');
                setModalOpen(true);
              }}
              disabled={data.minutas.length === 0}
              className={btnPrimaryCls}
            >
              <Plus className="w-4 h-4" />
              Registrar ocorrência
            </button>
          </div>
        }
      />

      {/* Resumo rápido (KPIs clicáveis) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={clearFilters}
          className="bg-white border border-[#CBD5E1] hover:border-[#232E36] rounded-lg px-3.5 py-2.5 text-left transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-slate-500">Total de Ocorrências</div>
          <div className="mt-1 flex items-end justify-between">
            <span className="text-2xl font-black font-mono tabular-nums text-[#232E36] leading-none">
              {counts.todas}
            </span>
            <AlertTriangle className="w-4 h-4 text-slate-400" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilter('pendentes');
            setOriginFilter('todas');
          }}
          className={`bg-white border rounded-lg px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
            filter === 'pendentes' && originFilter === 'todas'
              ? 'border-amber-500 ring-1 ring-amber-400 bg-amber-50/30'
              : 'border-[#CBD5E1] hover:border-amber-400'
          }`}
        >
          <div className="text-[11px] font-semibold text-amber-800">Pendentes de Tratativa</div>
          <div className="mt-1 flex items-end justify-between">
            <span className="text-2xl font-black font-mono tabular-nums text-amber-700 leading-none">
              {counts.pendentes}
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilter('pendentes');
            setOriginFilter('motorista');
          }}
          className={`bg-white border rounded-lg px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
            originFilter === 'motorista'
              ? 'border-[#F26522] ring-1 ring-[#F26522] bg-orange-50/40'
              : 'border-[#CBD5E1] hover:border-[#F26522]'
          }`}
        >
          <div className="text-[11px] font-semibold text-[#C2410C]">Abertas pelo Motorista</div>
          <div className="mt-1 flex items-end justify-between">
            <span className="text-2xl font-black font-mono tabular-nums text-[#F26522] leading-none">
              {counts.motoristaAtivas}
            </span>
            <Smartphone className="w-4 h-4 text-[#F26522]" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilter('resolvidas');
            setOriginFilter('todas');
          }}
          className={`bg-white border rounded-lg px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
            filter === 'resolvidas'
              ? 'border-emerald-500 ring-1 ring-emerald-400 bg-emerald-50/30'
              : 'border-[#CBD5E1] hover:border-emerald-400'
          }`}
        >
          <div className="text-[11px] font-semibold text-emerald-800">
            Resolvidas <span className="text-slate-400 font-normal">· {counts.estornadas} estornadas</span>
          </div>
          <div className="mt-1 flex items-end justify-between">
            <span className="text-2xl font-black font-mono tabular-nums text-emerald-700 leading-none">
              {counts.resolvidas}
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
        </button>
      </div>

      {/* Barra de filtros e busca */}
      <div className="bg-white border border-[#CBD5E1] rounded-lg p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todas', label: 'Todas', count: counts.todas },
              { id: 'pendentes', label: 'Pendentes', count: counts.pendentes },
              { id: 'resolvidas', label: 'Resolvidas', count: counts.resolvidas },
              { id: 'estornadas', label: 'Estornadas', count: counts.estornadas },
            ] as Array<{ id: OccFilter; label: string; count: number }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold border rounded transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#232E36] text-white border-[#232E36]'
                    : 'bg-[#F8FAFC] text-[#232E36] border-[#CBD5E1] hover:bg-slate-100'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
          {!canEditDelivered && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded">
              <Lock className="w-3 h-3" />
              Estorno/correção restrito a Admin / Gerência
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="relative sm:col-span-6">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar minuta, NF-e, cliente, destino, motivo ou responsável..."
              className={`${inputCls} pl-8`}
            />
          </div>
          <div className="sm:col-span-2">
            <select
              value={originFilter}
              onChange={(e) => setOriginFilter(e.target.value as OriginFilter)}
              className={inputCls}
            >
              <option value="todas">Todas origens</option>
              <option value="motorista">App Motorista</option>
              <option value="interno">Interno / SAC</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              value={codeFilter}
              onChange={(e) => setCodeFilter(e.target.value)}
              className={inputCls}
            >
              <option value="todos">Todos os códigos</option>
              {OCORRENCIA_CODIGOS.map((oc) => (
                <option key={oc.codigo} value={oc.codigo}>
                  {oc.codigo} — {oc.motivo}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-1 flex items-center">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="w-full h-full min-h-[34px] inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-[#CBD5E1] rounded cursor-pointer"
                title="Limpar filtros"
              >
                <X className="w-3.5 h-3.5" />
                Limpar
              </button>
            ) : (
              <span className="text-[11px] font-mono text-slate-500 w-full text-center">
                {filteredOccs.length} reg.
              </span>
            )}
          </div>
        </div>
      </div>

      <Panel>
        {filteredOccs.length === 0 ? (
          <EmptyState
            title="Nenhuma ocorrência encontrada"
            description={
              data.minutas.length === 0
                ? 'Emita uma minuta na tela 001 antes de registrar chamados de ocorrência.'
                : hasActiveFilters
                  ? 'Nenhum registro corresponde aos filtros e busca atuais.'
                  : 'Todas as entregas seguem sem anomalias abertas no momento.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-3">Minuta / Cliente</th>
                  <th className="py-2.5 px-3">Código / Motivo</th>
                  <th className="py-2.5 px-3">Descrição / Tratativa</th>
                  <th className="py-2.5 px-3">Responsável</th>
                  <th className="py-2.5 px-3">Registro</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {filteredOccs.map((oc) => {
                  const st = OCORRENCIA_STATUS_META[oc.status];
                  const isDriver = isDriverOccurrence(oc);
                  const isEstornada = oc.status === 'estornada';
                  const min = minutaById.get(oc.minutaId);
                  const minMeta = min ? MINUTA_STATUS_META[min.status] : null;
                  return (
                    <tr
                      key={oc.id}
                      onClick={() => setDetailOcc(oc)}
                      className={`cursor-pointer transition-colors ${
                        isEstornada
                          ? 'bg-slate-50/75 text-slate-500 hover:bg-slate-100/80'
                          : isOcorrenciaAtiva(oc.status) && isDriver
                            ? 'bg-orange-50/25 hover:bg-[#FFF7F3]'
                            : 'hover:bg-[#FFF7F3]'
                      }`}
                    >
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#F26522] whitespace-nowrap">
                            {oc.minutaNumero}
                          </span>
                          {minMeta && (
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 ${minMeta.colorClass}`}
                            >
                              {minMeta.label}
                            </span>
                          )}
                        </div>
                        {(min?.destinatario || oc.clienteNome) && (
                          <div className="text-[11px] font-medium text-[#232E36] truncate max-w-[190px] mt-0.5">
                            {min?.destinatario || oc.clienteNome}
                          </div>
                        )}
                        {min?.destino && (
                          <div className="text-[10px] text-slate-500 truncate max-w-[190px] flex items-center gap-0.5">
                            <MapPin className="w-2.5 h-2.5 shrink-0" />
                            {min.destino}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EEF2F6] text-[#232E36] border border-[#CBD5E1]">
                            {oc.codigo}
                          </span>
                          <span
                            className={`font-semibold ${isEstornada ? 'line-through text-slate-500' : 'text-[#232E36]'}`}
                          >
                            {oc.motivo}
                          </span>
                        </div>
                        {isDriver && (
                          <span className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-orange-50 text-[#C2410C] border border-orange-300 rounded">
                            <Smartphone className="w-2.5 h-2.5" />
                            App Motorista
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-top text-slate-600 max-w-[300px]">
                        <div className={`line-clamp-2 ${isEstornada ? 'line-through text-slate-400' : ''}`}>
                          {oc.descricao}
                        </div>
                        {isEstornada ? (
                          <div className="text-[11px] text-[#9A3412] mt-1 bg-orange-50 border border-orange-200 rounded px-1.5 py-0.5">
                            Estornada{oc.estornadaPor ? ` por ${oc.estornadaPor}` : ''}
                            {oc.estornadaEm ? ` em ${new Date(oc.estornadaEm).toLocaleString('pt-BR')}` : ''}
                            {oc.estornadaMotivo ? ` — ${oc.estornadaMotivo}` : ''}
                          </div>
                        ) : (
                          oc.resolucao && (
                            <div className="text-[11px] text-emerald-800 mt-1 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 line-clamp-2">
                              <strong>Solução:</strong> {oc.resolucao}
                            </div>
                          )
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-top text-slate-700 whitespace-nowrap">
                        {oc.responsavel || '—'}
                      </td>
                      <td className="py-2.5 px-3 align-top font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                        {formatTimestampBR(oc.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <StatusText label={st.label} colorClass={st.colorClass} />
                      </td>
                      <td
                        className="py-2.5 px-3 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title="Ver detalhes completos"
                            onClick={() => setDetailOcc(oc)}
                            className="p-1 text-slate-500 hover:text-[#232E36] hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {isOcorrenciaAtiva(oc.status) && (
                            <button
                              type="button"
                              onClick={() => {
                                setResolving(oc);
                                setResolucao('');
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded cursor-pointer"
                            >
                              Resolver
                            </button>
                          )}
                          {oc.status === 'resolvida' && (
                            <button
                              type="button"
                              title="Reabrir ocorrência para nova tratativa"
                              onClick={() =>
                                void updateRecord('ocorrencias', oc.id, {
                                  status: 'em_tratativa',
                                  etapaCrm: 'em_analise',
                                })
                                  .then(() => {
                                    void onRefresh();
                                    onNotify(`Ocorrência ${oc.minutaNumero} reaberta.`);
                                  })
                                  .catch((err) =>
                                    onNotify(
                                      formatFirestoreErrorMessage(err, 'Erro ao reabrir ocorrência.'),
                                      'error',
                                    ),
                                  )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reabrir
                            </button>
                          )}
                          {!isEstornada &&
                            (canEditDelivered ? (
                              <>
                                <button
                                  type="button"
                                  title="Corrigir dados da ocorrência"
                                  onClick={() => setEstornoTarget({ oc, mode: 'corrigir' })}
                                  className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-[#1565C0] hover:bg-blue-50 rounded cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Corrigir
                                </button>
                                <button
                                  type="button"
                                  title="Estornar ocorrência e reverter status"
                                  onClick={() => setEstornoTarget({ oc, mode: 'estornar' })}
                                  className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-[#C2410C] hover:bg-orange-50 rounded cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Estornar
                                </button>
                              </>
                            ) : (
                              <span
                                title="Somente Admin / Gerência / Proprietário pode corrigir ou estornar"
                                className="inline-flex items-center gap-0.5 text-slate-400 cursor-not-allowed px-1"
                              >
                                <Lock className="w-3.5 h-3.5" />
                              </span>
                            ))}
                          {oc.status === 'aberta' && (
                            <button
                              type="button"
                              aria-label={`Excluir ocorrência ${oc.minutaNumero}`}
                              onClick={() =>
                                void deleteRecord('ocorrencias', oc.id)
                                  .then(() => {
                                    void onRefresh();
                                    onNotify('Ocorrência excluída.');
                                  })
                                  .catch((err) =>
                                    onNotify(
                                      formatFirestoreErrorMessage(err, 'Erro ao excluir ocorrência.'),
                                      'error',
                                    ),
                                  )
                              }
                              className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded inline-flex align-middle cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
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

      {/* Modal: Detalhes da Ocorrência */}
      <ModalShell
        open={Boolean(detailOcc)}
        title={`Ocorrência ${detailOcc?.codigo ?? ''} — ${detailOcc?.minutaNumero ?? ''}`}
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
                  <div className="text-slate-700">{detailMinuta.destino}</div>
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
                    Resolver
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

      {/* Modal: Registrar Ocorrência */}
      <ModalShell open={modalOpen} title="Registrar Ocorrência SAC" onClose={() => setModalOpen(false)}>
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
              {saving ? 'Salvando...' : 'Abrir ocorrência'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal: Resolver Ocorrência */}
      <ModalShell
        open={Boolean(resolving)}
        title={`Resolver ocorrência (${resolving?.minutaNumero ?? ''})`}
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
          <Field label="Parecer / Solução aplicada" required>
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
              {saving ? 'Salvando...' : 'Concluir tratativa'}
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
