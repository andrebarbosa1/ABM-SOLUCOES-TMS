import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  OCORRENCIA_CODIGOS,
  OCORRENCIA_STATUS_META,
  clampStr,
  formatTimestampBR,
  generateDocId,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  createRecord,
  deleteRecord,
  updateRecord,
} from '../../lib/tmsService';
import { Ocorrencia, TmsDataState } from '../../lib/types';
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

export function OcorrenciasScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  canEditDelivered = false,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  canEditDelivered?: boolean;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [minutaId, setMinutaId] = useState('');
  const [codigo, setCodigo] = useState('02');
  const [descricao, setDescricao] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [saving, setSaving] = useState(false);

  const [resolving, setResolving] = useState<Ocorrencia | null>(null);
  const [resolucao, setResolucao] = useState('');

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
    } catch {
      onNotify('Erro ao registrar ocorrência.', 'error');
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
    } catch {
      onNotify('Falha ao resolver ocorrência.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        code="510"
        moduleName="SAC"
        title="Ocorrências de Entrega"
        description="Abertura e tratativa de anomalias, recusas, avarias e atrasos vinculados diretamente às minutas."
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

      <Panel>
        {data.ocorrencias.length === 0 ? (
          <EmptyState
            title="Nenhuma ocorrência registrada"
            description={
              data.minutas.length === 0
                ? 'Emita uma minuta na tela 001 antes de registrar chamados de ocorrência.'
                : 'Todas as entregas seguem sem anomalias abertas no momento.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-4">Minuta</th>
                  <th className="py-2.5 px-4">Código / Motivo</th>
                  <th className="py-2.5 px-4">Descrição</th>
                  <th className="py-2.5 px-4">Responsável</th>
                  <th className="py-2.5 px-4">Registro</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {data.ocorrencias.map((oc) => {
                  const st = OCORRENCIA_STATUS_META[oc.status];
                  return (
                    <tr key={oc.id} className="hover:bg-[#FFF7F3]">
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#F26522] whitespace-nowrap">
                        {oc.minutaNumero}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="font-mono text-slate-500 mr-1.5">{oc.codigo}</span>
                        <span className="font-medium text-[#232E36]">{oc.motivo}</span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 max-w-[260px]">
                        <div className="truncate">{oc.descricao}</div>
                        {oc.resolucao && (
                          <div className="text-[11px] text-emerald-700 truncate">
                            Solução: {oc.resolucao}
                          </div>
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
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                        {oc.status !== 'resolvida' && (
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
                        {oc.status === 'aberta' && (
                          <button
                            type="button"
                            aria-label={`Excluir ocorrência ${oc.minutaNumero}`}
                            onClick={() =>
                              void deleteRecord('ocorrencias', oc.id).then(() => {
                                void onRefresh();
                                onNotify('Ocorrência excluída.');
                              })
                            }
                            className="text-red-600 hover:text-red-800 inline-flex align-middle cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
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
    </div>
  );
}
