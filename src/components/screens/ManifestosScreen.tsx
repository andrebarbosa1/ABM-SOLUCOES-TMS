import React, { useMemo, useState } from 'react';
import { Download, Lock, Plus, Printer, RotateCcw, Trash2 } from 'lucide-react';
import {
  MANIFESTO_STATUS_META,
  UFS,
  addDaysISO,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatIsoDateTimeBR,
  formatKg,
  generateDocId,
  generateSeqCode,
  getManifestoStartLock,
  todayISO,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  bumpWorkspaceCounter,
  createRecord,
  deleteRecord,
  estornarViagem,
  updateRecord,
} from '../../lib/tmsService';
import { Coleta, Manifesto, ManifestoStatus, Minuta, TmsDataState } from '../../lib/types';
import { ManifestoPrintModal, VolumeLabelsModal } from '../BarcodeLabelsModal';
import { EstornarViagemModal } from '../EstornarViagemModal';
import { TripDocumentsModal } from '../TripDocumentsModal';
import { TripKmModal } from '../TripKmModal';
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  SortHeader,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

export function ManifestosScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  isFavorite,
  onToggleFavorite,
  canEditDelivered = false,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  canEditDelivered?: boolean;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [printManifesto, setPrintManifesto] = useState<Manifesto | null>(null);
  const [docsManifestoId, setDocsManifestoId] = useState<string | null>(null);
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);
  const docsManifesto = docsManifestoId
    ? data.manifestos.find((m) => m.id === docsManifestoId) ?? null
    : null;
  const [sortBy, setSortBy] = useState<'numero' | 'dataSaida' | 'pesoTotalKg' | 'valorCargaTotal'>('dataSaida');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [origem, setOrigem] = useState('Guarulhos / SP');
  const [destino, setDestino] = useState('Curitiba / PR');
  const [veiculoPlaca, setVeiculoPlaca] = useState('');
  const [motoristaNome, setMotoristaNome] = useState('');
  const [ciot, setCiot] = useState('');
  const [dataSaida, setDataSaida] = useState(todayISO());
  const [previsaoChegada, setPrevisaoChegada] = useState(addDaysISO(2));
  const [ufDescarga, setUfDescarga] = useState('PR');
  const [freteTerceiro, setFreteTerceiro] = useState('0');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [kmModal, setKmModal] = useState<{
    manifesto: Manifesto;
    mode: 'iniciar' | 'finalizar';
  } | null>(null);
  const [estornoTripTarget, setEstornoTripTarget] = useState<Manifesto | null>(null);
  const [kmBusy, setKmBusy] = useState(false);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const sortedManifestos = useMemo(() => {
    return [...data.manifestos].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'pesoTotalKg' || sortBy === 'valorCargaTotal') {
        return ((a[sortBy] ?? 0) - (b[sortBy] ?? 0)) * mul;
      }
      return String(a[sortBy] ?? '').localeCompare(String(b[sortBy] ?? '')) * mul;
    });
  }, [data.manifestos, sortBy, sortDir]);

  const totalPesoGeral = sortedManifestos.reduce((s, m) => s + (m.pesoTotalKg || 0), 0);
  const totalValorGeral = sortedManifestos.reduce((s, m) => s + (m.valorCargaTotal || 0), 0);

  const availableMinutas = useMemo(
    () => data.minutas.filter((m) => m.status !== 'cancelada' && m.status !== 'entregue'),
    [data.minutas],
  );

  const totals = useMemo(() => {
    const picked = availableMinutas.filter((m) => selectedIds.includes(m.id));
    return {
      pesoTotalKg: Number(picked.reduce((acc, m) => acc + (m.pesoKg || 0), 0).toFixed(2)),
      volumesTotal: picked.reduce((acc, m) => acc + (m.volumes || 0), 0),
      valorCargaTotal: Number(picked.reduce((acc, m) => acc + (m.valorNota || 0), 0).toFixed(2)),
    };
  }, [availableMinutas, selectedIds]);

  const toggleMinuta = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 50 ? [...prev, id] : prev,
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!veiculoPlaca.trim() || !motoristaNome.trim()) {
      onNotify('Informe veículo e motorista para gerar o manifesto.', 'error');
      return;
    }
    setSaving(true);
    try {
      const id = generateDocId('MDF');
      const seqMdf = data.workspace?.proximoManifesto ?? 1001;
      const numero = generateSeqCode('MDF', seqMdf);
      await createRecord('manifestos', id, uid, {
        numero,
        origem: clampStr(origem, 90),
        destino: clampStr(destino, 90),
        veiculoPlaca: clampStr(veiculoPlaca.toUpperCase(), 12),
        motoristaNome: clampStr(motoristaNome, 120),
        ciot: clampStr(ciot, 30),
        dataSaida: clampStr(dataSaida, 20),
        previsaoChegada: clampStr(previsaoChegada, 20),
        ufDescarga: clampStr(ufDescarga.toUpperCase(), 2),
        freteTerceiro: clampNum(freteTerceiro, 10000000),
        minutaIds: selectedIds.slice(0, 50),
        pesoTotalKg: totals.pesoTotalKg,
        volumesTotal: totals.volumesTotal,
        valorCargaTotal: totals.valorCargaTotal,
        status: 'aberto',
      });
      await bumpWorkspaceCounter(uid, 'proximoManifesto', seqMdf + 1).catch(() => {});
      setModalOpen(false);
      setSelectedIds([]);
      setCiot('');
      setPrevisaoChegada(addDaysISO(2));
      setFreteTerceiro('0');
      await onRefresh();
      onNotify(`Manifesto ${numero} criado com sucesso.`);
    } catch {
      onNotify('Não foi possível criar o manifesto.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmKm = async (km: number) => {
    if (!kmModal) return;
    const { manifesto: m, mode } = kmModal;
    if (mode === 'iniciar') {
      const lock = getManifestoStartLock(m, data.minutas);
      if (lock.locked) {
        onNotify(lock.reason, 'error');
        setKmModal(null);
        return;
      }
    }
    const next: ManifestoStatus = mode === 'iniciar' ? 'em_viagem' : 'encerrado';
    setKmBusy(true);
    try {
      await updateRecord(
        'manifestos',
        m.id,
        mode === 'iniciar'
          ? { status: next, kmSaida: km, motoristaCiente: false, motoristaCienteEm: '' }
          : { status: next, kmChegada: km },
      );
      const vehicle = data.vehicles.find(
        (v) => v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() === m.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
      );
      if (vehicle) {
        await updateRecord('vehicles', vehicle.id, {
          kmAtual: km,
          status: mode === 'iniciar' ? 'em_viagem' : 'disponivel',
        }).catch(() => {});
      }
      setKmModal(null);
      await onRefresh();
      onNotify(
        mode === 'iniciar'
          ? `Viagem ${m.numero} em trânsito (${km.toLocaleString('pt-BR')} km). Alerta enviado no App para ${m.motoristaNome} (Placa ${m.veiculoPlaca}).`
          : `Viagem ${m.numero} finalizada com ${km.toLocaleString('pt-BR')} km.`,
      );
    } catch {
      onNotify('Falha ao atualizar status/KM do manifesto.', 'error');
    } finally {
      setKmBusy(false);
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
    setKmBusy(true);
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
      onNotify('Não foi possível estornar a viagem finalizada.', 'error');
    } finally {
      setKmBusy(false);
    }
  };

  const handleDelete = async (m: Manifesto) => {
    if (m.status !== 'aberto') return;
    try {
      await deleteRecord('manifestos', m.id);
      await onRefresh();
      onNotify(`Manifesto ${m.numero} excluído.`);
    } catch {
      onNotify('Somente manifestos abertos podem ser excluídos.', 'error');
    }
  };

  const handleAddDocToTrip = async (m: Manifesto, doc: Minuta) => {
    const nextIds = Array.from(new Set([...m.minutaIds, doc.id])).slice(0, 50);
    const picked = data.minutas.filter((item) => nextIds.includes(item.id));
    await updateRecord('manifestos', m.id, {
      minutaIds: nextIds,
      pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
      volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
      valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
    });
    const nextMinStatus =
      m.status === 'em_viagem' && (doc.status === 'emitida' || doc.status === 'ocorrencia')
        ? 'em_transito'
        : doc.status;
    await addMinutaEventAndStatus(uid, doc.id, nextMinStatus, {
      codigo: 'TR',
      titulo: `CT-e lido na viagem ${m.numero}`,
      local: m.origem,
      detalhe: `Veículo ${m.veiculoPlaca} · Motorista ${m.motoristaNome}`,
    }).catch(() => {});
    await onRefresh();
    onNotify(`CT-e ${doc.numero} incluído no manifesto ${m.numero}.`);
  };

  const handleRemoveDocFromTrip = async (m: Manifesto, doc: Minuta) => {
    const nextIds = m.minutaIds.filter((id) => id !== doc.id);
    const picked = data.minutas.filter((item) => nextIds.includes(item.id));
    await updateRecord('manifestos', m.id, {
      minutaIds: nextIds,
      pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
      volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
      valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
    });
    await onRefresh();
    onNotify(`CT-e ${doc.numero} removido do manifesto ${m.numero}.`);
  };

  const handleAddColetaToTrip = async (m: Manifesto, coleta: Coleta) => {
    await updateRecord('coletas', coleta.id, {
      motoristaNome: clampStr(m.motoristaNome, 120),
      veiculoPlaca: clampStr(m.veiculoPlaca.toUpperCase(), 12),
      status: m.status === 'em_viagem' ? 'em_rota' : 'agendada',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} incluída no manifesto ${m.numero}.`);
  };

  const handleRemoveColetaFromTrip = async (m: Manifesto, coleta: Coleta) => {
    await updateRecord('coletas', coleta.id, {
      motoristaNome: '',
      veiculoPlaca: '',
      status: 'pendente',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} removida do manifesto ${m.numero}.`);
  };

  return (
    <div>
      <PageHeader
        code="129"
        moduleName="Operacional"
        title="Despachos & Manifestos (MDF-e)"
        description="Consolide minutas por viagem, vincule frota e motorista, imprima o manifesto e exporte CSV."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button
              type="button"
              disabled={sortedManifestos.length === 0}
              onClick={() =>
                exportToCsv(
                  `manifestos-${todayISO()}.csv`,
                  ['Manifesto', 'Origem', 'Destino', 'Placa', 'Motorista', 'CIOT', 'Saída', 'Peso (kg)', 'Valor Carga', 'Status'],
                  sortedManifestos.map((m) => [
                    m.numero,
                    m.origem,
                    m.destino,
                    m.veiculoPlaca,
                    m.motoristaNome,
                    m.ciot ?? '',
                    formatDateBR(m.dataSaida),
                    m.pesoTotalKg.toFixed(2).replace('.', ','),
                    m.valorCargaTotal.toFixed(2).replace('.', ','),
                    MANIFESTO_STATUS_META[m.status].label,
                  ]),
                )
              }
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => {
                if (data.vehicles[0] && !veiculoPlaca) setVeiculoPlaca(data.vehicles[0].placa);
                if (data.drivers[0] && !motoristaNome) setMotoristaNome(data.drivers[0].nome);
                setModalOpen(true);
              }}
              className={btnPrimaryCls}
            >
              <Plus className="w-4 h-4" />
              Novo manifesto
            </button>
          </>
        }
      />

      <Panel>
        {sortedManifestos.length === 0 ? (
          <EmptyState
            title="Nenhum manifesto emitido"
            description="Agrupe minutas ativas em um romaneio/MDF-e vinculando veículo e motorista."
            actionLabel="Gerar primeiro manifesto"
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-4">
                    <SortHeader label="Manifesto" active={sortBy === 'numero'} dir={sortDir} onClick={() => toggleSort('numero')} />
                  </th>
                  <th className="py-2.5 px-4">Trecho</th>
                  <th className="py-2.5 px-4">Veículo / Motorista</th>
                  <th className="py-2.5 px-4">CIOT</th>
                  <th className="py-2.5 px-4 text-right">Minutas</th>
                  <th className="py-2.5 px-4 text-right">
                    <SortHeader label="Peso" active={sortBy === 'pesoTotalKg'} dir={sortDir} onClick={() => toggleSort('pesoTotalKg')} align="right" />
                  </th>
                  <th className="py-2.5 px-4 text-right">
                    <SortHeader label="Valor Carga" active={sortBy === 'valorCargaTotal'} dir={sortDir} onClick={() => toggleSort('valorCargaTotal')} align="right" />
                  </th>
                  <th className="py-2.5 px-4">
                    <SortHeader label="Saída" active={sortBy === 'dataSaida'} dir={sortDir} onClick={() => toggleSort('dataSaida')} />
                  </th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {sortedManifestos.map((m) => {
                  const st = MANIFESTO_STATUS_META[m.status];
                  return (
                    <tr
                      key={m.id}
                      onClick={() => setDocsManifestoId(m.id)}
                      title="Clique para abrir todos os documentos desta viagem"
                      className="hover:bg-[#FFF7F3] cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#F26522] whitespace-nowrap">
                        {m.numero}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800 max-w-[220px] truncate" title={`${m.origem} → ${m.destino}`}>
                        {m.origem} → {m.destino}
                        {m.ufDescarga ? (
                          <span className="ml-1.5 font-mono text-[10px] font-bold text-slate-700">
                            ({m.ufDescarga})
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-semibold text-[#111827]">{m.veiculoPlaca}</div>
                        <div className="text-[11px] text-slate-700 truncate max-w-[160px]" title={m.motoristaNome}>
                          {m.motoristaNome}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {m.ciot || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#111827]">
                        {m.minutaIds.length}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#111827] whitespace-nowrap">
                        {formatKg(m.pesoTotalKg)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#111827] whitespace-nowrap">
                        {formatBRL(m.valorCargaTotal)}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        <div>{formatDateBR(m.dataSaida)}</div>
                        {m.previsaoChegada && (
                          <div className="text-[10px] text-slate-600">
                            Prev: {formatDateBR(m.previsaoChegada)}
                          </div>
                        )}
                        {(m.kmSaida || m.kmChegada) && (
                          <div className="text-[10px] text-[#1565C0] font-semibold">
                            {m.kmSaida ? `${m.kmSaida.toLocaleString('pt-BR')} km` : '—'}
                            {m.kmChegada ? ` → ${m.kmChegada.toLocaleString('pt-BR')} km` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText label={st.label} colorClass={st.colorClass} />
                        {m.status === 'em_viagem' && (
                          <div
                            title={
                              m.motoristaCiente
                                ? `Ciente em ${formatIsoDateTimeBR(m.motoristaCienteEm)}`
                                : 'Aguardando motorista dar CIENTE no App (#700)'
                            }
                            className={`text-[10px] font-bold mt-0.5 ${
                              m.motoristaCiente ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {m.motoristaCiente ? 'Ciente confirmado' : 'Aguardando ciente'}
                          </div>
                        )}
                      </td>
                      <td
                        className="py-2.5 px-4 text-right whitespace-nowrap space-x-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setPrintManifesto(m)}
                          title="Imprimir Manifesto / MDF-e"
                          className="text-[#1565C0] hover:text-[#0D47A1] inline-flex align-middle cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {m.status === 'aberto' && (() => {
                          const startLock = getManifestoStartLock(m, data.minutas);
                          return (
                            <>
                              {!startLock.locked ? (
                                <button
                                  type="button"
                                  onClick={() => setKmModal({ manifesto: m, mode: 'iniciar' })}
                                  className="text-[#F26522] hover:underline font-medium cursor-pointer"
                                >
                                  Despachar
                                </button>
                              ) : (
                                <span
                                  title={startLock.reason}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700"
                                >
                                  <Lock className="w-3 h-3" />
                                  Docs ok
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDelete(m)}
                                aria-label={`Excluir ${m.numero}`}
                                className="text-red-600 hover:text-red-800 inline-flex align-middle cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          );
                        })()}
                        {m.status === 'em_viagem' && (
                          <button
                            type="button"
                            onClick={() => setKmModal({ manifesto: m, mode: 'finalizar' })}
                            className="text-emerald-700 hover:underline font-medium cursor-pointer"
                          >
                            Encerrar
                          </button>
                        )}
                        {m.status === 'encerrado' &&
                          (canEditDelivered ? (
                            <button
                              type="button"
                              onClick={() => setEstornoTripTarget(m)}
                              className="inline-flex items-center gap-1 text-[#C2410C] hover:underline font-medium cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Estornar
                            </button>
                          ) : (
                            <span
                              title="Viagem finalizada — estorno restrito a Admin / Gerência"
                              className="inline-flex items-center text-slate-400"
                            >
                              <Lock className="w-3 h-3" />
                            </span>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#EEF1F4] border-t border-[#CBD5E1] text-[11px] font-semibold text-[#232E36]">
                <tr>
                  <td colSpan={5} className="py-2 px-4">
                    Total: <span className="font-mono">{sortedManifestos.length}</span> manifesto(s)
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums">{formatKg(totalPesoGeral)}</td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums text-[#F26522]">{formatBRL(totalValorGeral)}</td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell
        open={modalOpen}
        title="Novo Manifesto / MDF-e"
        subtitle="Selecione as minutas que embarcarão neste veículo"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Origem" required>
              <input
                type="text"
                required
                maxLength={90}
                value={origem}
                onChange={(e) => setOrigem(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Destino" required>
              <input
                type="text"
                required
                maxLength={90}
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Placa do veículo (437)" required>
              <input
                type="text"
                required
                maxLength={12}
                list="vehicles-datalist"
                value={veiculoPlaca}
                onChange={(e) => setVeiculoPlaca(e.target.value.toUpperCase())}
                placeholder="Ex: BRA2E19"
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Motorista (450)" required>
              <input
                type="text"
                required
                maxLength={120}
                list="drivers-datalist"
                value={motoristaNome}
                onChange={(e) => setMotoristaNome(e.target.value)}
                placeholder="Nome do condutor"
                className={inputCls}
              />
            </Field>
            <Field label="Data de saída" required>
              <input
                type="date"
                required
                value={dataSaida}
                onChange={(e) => setDataSaida(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Previsão de chegada" required>
              <input
                type="date"
                required
                value={previsaoChegada}
                onChange={(e) => setPrevisaoChegada(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="UF de descarga" required>
              <select
                required
                value={ufDescarga}
                onChange={(e) => setUfDescarga(e.target.value)}
                className={`${inputCls} font-mono font-semibold`}
              >
                {UFS.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="CIOT (opcional)">
              <input
                type="text"
                maxLength={30}
                value={ciot}
                onChange={(e) => setCiot(e.target.value)}
                placeholder="Ex: 8829401122"
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Frete terceiro / agregado (R$)">
              <input
                type="number"
                min={0}
                step={0.01}
                value={freteTerceiro}
                onChange={(e) => setFreteTerceiro(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>

          <datalist id="vehicles-datalist">
            {data.vehicles.map((v) => (
              <option key={v.id} value={v.placa}>
                {v.modelo}
              </option>
            ))}
          </datalist>
          <datalist id="drivers-datalist">
            {data.drivers.map((d) => (
              <option key={d.id} value={d.nome} />
            ))}
          </datalist>

          <div className="pt-2 border-t border-[#EEF2F6]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#232E36]">
                Minutas vinculadas ({selectedIds.length}/50)
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {totals.volumesTotal} vol · {formatKg(totals.pesoTotalKg)} ·{' '}
                {formatBRL(totals.valorCargaTotal)}
              </span>
            </div>

            {availableMinutas.length === 0 ? (
              <div className="text-xs text-red-700 font-medium bg-red-50 p-3 border border-red-200 rounded-md">
                Nenhuma minuta ativa disponível para vínculo. Você pode abrir o manifesto mesmo assim.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto brudam-scroll border border-[#D4DCE4] rounded-md divide-y divide-[#EEF2F6]">
                {availableMinutas.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(m.id)}
                        onChange={() => toggleMinuta(m.id)}
                        className="rounded border-slate-300 text-[#F26522]"
                      />
                      <span className="font-mono font-semibold text-[#F26522]">{m.numero}</span>
                      <span className="text-slate-700 truncate">
                        {m.origem} → {m.destino}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 shrink-0">
                      {formatKg(m.pesoKg)}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Gerar manifesto'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ManifestoPrintModal
        open={Boolean(printManifesto)}
        manifesto={printManifesto}
        minutas={data.minutas}
        workspace={data.workspace}
        onClose={() => setPrintManifesto(null)}
      />

      <TripDocumentsModal
        open={Boolean(docsManifesto)}
        manifesto={docsManifesto}
        minutas={data.minutas}
        coletas={data.coletas}
        ocorrencias={data.ocorrencias}
        vehicle={
          docsManifesto
            ? data.vehicles.find(
                (v) =>
                  v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
                  docsManifesto.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
              ) ?? null
            : null
        }
        onClose={() => setDocsManifestoId(null)}
        onPrintManifesto={(m) => setPrintManifesto(m)}
        onPrintLabels={(min) => setLabelsMinuta(min)}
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
          setDocsManifestoId(null);
          setKmModal({ manifesto: m, mode: 'iniciar' });
        }}
        onFinishTrip={(m) => {
          setDocsManifestoId(null);
          setKmModal({ manifesto: m, mode: 'finalizar' });
        }}
        onEstornarTrip={(m) => {
          setDocsManifestoId(null);
          setEstornoTripTarget(m);
        }}
      />

      <EstornarViagemModal
        open={Boolean(estornoTripTarget)}
        manifesto={estornoTripTarget}
        busy={kmBusy}
        onClose={() => setEstornoTripTarget(null)}
        onConfirm={handleConfirmEstornoViagem}
      />

      <VolumeLabelsModal
        open={Boolean(labelsMinuta)}
        minuta={labelsMinuta}
        workspace={data.workspace}
        onClose={() => setLabelsMinuta(null)}
      />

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
        busy={kmBusy}
        onClose={() => setKmModal(null)}
        onConfirm={handleConfirmKm}
      />
    </div>
  );
}
