import React, { useMemo, useState } from 'react';
import { Edit3, Lock, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  OCORRENCIA_CODIGOS,
  OCORRENCIA_STATUS_META,
  clampStr,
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
  const [minutaId, setMinutaId] = useState('');
  const [codigo, setCodigo] = useState('02');
  const [descricao, setDescricao] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [saving, setSaving] = useState(false);

  const [filter, setFilter] = useState<OccFilter>('todas');
  const [resolving, setResolving] = useState<Ocorrencia | null>(null);
  const [resolucao, setResolucao] = useState('');

  const [estornoTarget, setEstornoTarget] = useState<{
    oc: Ocorrencia;
    mode: EstornoModalMode;
  } | null>(null);

  const autorNome = operatorName || data.crmUsuarios[0]?.nome || 'Equipe Autorizada';

  const counts = useMemo(() => {
    const pendentes = data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status)).length;
    const resolvidas = data.ocorrencias.filter((o) => o.status === 'resolvida').length;
    const estornadas = data.ocorrencias.filter((o) => o.status === 'estornada').length;
    return { todas: data.ocorrencias.length, pendentes, resolvidas, estornadas };
  }, [data.ocorrencias]);

  const filteredOccs = useMemo(() => {
    if (filter === 'pendentes') return data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status));
    if (filter === 'resolvidas') return data.ocorrencias.filter((o) => o.status === 'resolvida');
    if (filter === 'estornadas') return data.ocorrencias.filter((o) => o.status === 'estornada');
    return data.ocorrencias;
  }, [data.ocorrencias, filter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = data.minutas.find((m) => m.id === minutaId);
    if (!target) {
      onNotify('Selecione uma minuta válida para registrar a ocorrência.', 'error');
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
        responsavel: clampStr(responsavel, 100),
        resolucao: '',
        status: 'aberta',
        origem: 'interno',
      });

      if (target.status !== 'entregue' && target.status !== 'cancelada') {
        await addMinutaEventAndStatus(uid, target.id, codigo === '01' ? 'entregue' : 'ocorrencia', {
          codigo: ocMeta.codigo,
          titulo: ocMeta.motivo,
          local: target.destino,
          detalhe: clampStr(descricao, 300),
        });
      }

      setModalOpen(false);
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
      setResolving(null);
      setResolucao('');
      await onRefresh();
      onNotify(`Ocorrência da minuta ${resolving.minutaNumero} resolvida.`);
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
      await onRefresh();
      onNotify(`Ocorrência da minuta ${oc.minutaNumero} corrigida.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Falha ao corrigir ocorrência.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const estornoMinuta = estornoTarget
    ? data.minutas.find((m) => m.id === estornoTarget.oc.minutaId) ?? null
    : null;
  const estornoHasOtherActive = estornoTarget
    ? data.ocorrencias.some(
        (o) =>
          o.minutaId === estornoTarget.oc.minutaId &&
          o.id !== estornoTarget.oc.id &&
          isOcorrenciaAtiva(o.status),
      )
    : false;

  return (
    <div>
      <PageHeader
        code="510"
        moduleName="SAC"
        title="Ocorrências de Entrega"
        description="Abertura, tratativa, correção e estorno com auditoria de anomalias vinculadas às minutas."
        actions={
          <button
            type="button"
            onClick={() => {
              if (!minutaId && data.minutas[0]) setMinutaId(data.minutas[0].id);
              setModalOpen(true);
            }}
            disabled={data.minutas.length === 0}
            className={btnPrimaryCls}
          >
            <Plus className="w-4 h-4" />
            Registrar ocorrência
          </button>
        }
      />

      {/* Filter Tabs */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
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
                  : 'bg-white text-[#232E36] border-[#CBD5E1] hover:bg-slate-50'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
        {!canEditDelivered && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded">
            <Lock className="w-3 h-3" />
            Estorno/correção restrito a Admin / Gerência
          </span>
        )}
      </div>

      <Panel>
        {filteredOccs.length === 0 ? (
          <EmptyState
            title="Nenhuma ocorrência encontrada"
            description={
              data.minutas.length === 0
                ? 'Emita uma minuta na tela 001 antes de registrar chamados de ocorrência.'
                : filter === 'todas'
                  ? 'Todas as entregas seguem sem anomalias abertas no momento.'
                  : 'Nenhum registro corresponde ao filtro selecionado.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-4">Minuta</th>
                  <th className="py-2.5 px-4">Código / Motivo</th>
                  <th className="py-2.5 px-4">Descrição / Auditoria</th>
                  <th className="py-2.5 px-4">Responsável</th>
                  <th className="py-2.5 px-4">Registro</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {filteredOccs.map((oc) => {
                  const st = OCORRENCIA_STATUS_META[oc.status];
                  const isDriver = isDriverOccurrence(oc);
                  const isEstornada = oc.status === 'estornada';
                  return (
                    <tr
                      key={oc.id}
                      className={isEstornada ? 'bg-slate-50/75 text-slate-500' : 'hover:bg-[#FFF7F3]'}
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#F26522] whitespace-nowrap">
                        {oc.minutaNumero}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-slate-500">{oc.codigo}</span>
                          <span
                            className={`font-medium ${isEstornada ? 'line-through text-slate-500' : 'text-[#232E36]'}`}
                          >
                            {oc.motivo}
                          </span>
                          {isDriver && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-orange-50 text-[#C2410C] border border-orange-300 rounded">
                              App Motorista
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 max-w-[300px]">
                        <div className={`truncate ${isEstornada ? 'line-through text-slate-400' : ''}`}>
                          {oc.descricao}
                        </div>
                        {isEstornada ? (
                          <div className="text-[11px] text-[#9A3412] mt-0.5">
                            Estornada{oc.estornadaPor ? ` por ${oc.estornadaPor}` : ''}
                            {oc.estornadaEm ? ` em ${new Date(oc.estornadaEm).toLocaleString('pt-BR')}` : ''}
                            {oc.estornadaMotivo ? ` — ${oc.estornadaMotivo}` : ''}
                          </div>
                        ) : (
                          oc.resolucao && (
                            <div className="text-[11px] text-emerald-700 truncate">
                              Solução: {oc.resolucao}
                            </div>
                          )
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {oc.responsavel || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                        {formatTimestampBR(oc.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText label={st.label} colorClass={st.colorClass} />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {isOcorrenciaAtiva(oc.status) && (
                            <button
                              type="button"
                              onClick={() => {
                                setResolving(oc);
                                setResolucao('');
                              }}
                              className="text-emerald-700 hover:underline font-medium cursor-pointer"
                            >
                              Resolver
                            </button>
                          )}
                          {!isEstornada &&
                            (canEditDelivered ? (
                              <>
                                <button
                                  type="button"
                                  title="Corrigir dados da ocorrência"
                                  onClick={() => setEstornoTarget({ oc, mode: 'corrigir' })}
                                  className="inline-flex items-center gap-1 text-[#1565C0] hover:underline font-medium cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Corrigir
                                </button>
                                <button
                                  type="button"
                                  title="Estornar ocorrência e reverter status"
                                  onClick={() => setEstornoTarget({ oc, mode: 'estornar' })}
                                  className="inline-flex items-center gap-1 text-[#C2410C] hover:underline font-medium cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Estornar
                                </button>
                              </>
                            ) : (
                              <span
                                title="Somente Admin / Gerência / Proprietário pode corrigir ou estornar"
                                className="inline-flex items-center gap-0.5 text-slate-400 cursor-not-allowed"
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
                              className="text-red-600 hover:text-red-800 inline-flex align-middle cursor-pointer"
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

      <ModalShell open={modalOpen} title="Registrar Ocorrência SAC" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Minuta afetada" required>
              <select
                required
                value={minutaId}
                onChange={(e) => setMinutaId(e.target.value)}
                className={inputCls}
              >
                <option value="">Selecione...</option>
                {data.minutas.map((m) => {
                  const locked = m.status === 'entregue' && !canEditDelivered;
                  return (
                    <option key={m.id} value={m.id} disabled={locked}>
                      {m.numero} · {m.remetente} → {m.destino}
                      {m.status === 'entregue' ? (locked ? ' [ENTREGUE - BLOQUEADO]' : ' [ENTREGUE]') : ''}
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

      <ModalShell
        open={Boolean(resolving)}
        title={`Resolver ocorrência (${resolving?.minutaNumero ?? ''})`}
        onClose={() => setResolving(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleResolve} className="space-y-4">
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
