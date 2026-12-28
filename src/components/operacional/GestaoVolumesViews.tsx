import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Barcode,
  Boxes,
  Camera,
  CheckCircle2,
  Download,
  History,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Truck,
} from 'lucide-react';
import { addMinutaEventAndStatus, createRecord, listMinutaEventos } from '../../lib/tmsService';
import {
  clampStr,
  exportToCsv,
  formatDateBR,
  formatKg,
  formatTimestampBR,
  generateDocId,
  isOcorrenciaAtiva,
  matchMinutaByBarcodeWithFilter,
  MINUTA_STATUS_META,
  parseNfeBarcode,
  todayISO,
} from '../../lib/tmsUtils';
import {
  ConferenciaVolumeOrigem,
  ConferenciaVolumeTipo,
  Minuta,
  MinutaEvento,
  TmsDataState,
} from '../../lib/types';
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { VolumeLabelsModal } from '../BarcodeLabelsModal';
import { ConferenteAppShareModal } from '../screens/AppConferenteScreen';
import { ModalShell, btnSecondaryCls } from '../UiPrimitives';

export type VolumeOperationMode = 'carregamento' | 'descarga';

interface VolumeLogEntry {
  id: string;
  tipo: VolumeOperationMode;
  minutaId: string;
  minutaNumero: string;
  numeroNfe: string;
  destinatario: string;
  destino: string;
  volumes: number;
  pesoKg: number;
  doca: string;
  manifestoNumero?: string;
  operador: string;
  codigoLido: string;
  dataHora: string;
}

function loadVolumeLogs(uid: string): VolumeLogEntry[] {
  try {
    const raw = localStorage.getItem(`tms_volume_logs_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveVolumeLogs(uid: string, logs: VolumeLogEntry[]) {
  try {
    localStorage.setItem(`tms_volume_logs_${uid}`, JSON.stringify(logs.slice(0, 300)));
  } catch {
    // ignore storage quota errors
  }
}

function extractVolumeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function parseLabelMinutaMatch(minutas: Minuta[], rawInput: string): Minuta | null {
  const clean = extractVolumeCode(rawInput);
  if (!clean) return null;

  // Suporta etiqueta individual no formato MIN-01001-V01 ou MIN-01001/01
  const stripped = clean.replace(/[-/](?:V|VOL)?\d{1,3}$/i, '');
  if (stripped && stripped !== clean) {
    const byStripped = matchMinutaByBarcodeWithFilter(minutas, stripped, 'todos').doc;
    if (byStripped) return byStripped;
  }

  return matchMinutaByBarcodeWithFilter(minutas, clean, 'todos').doc;
}

const selCls =
  'h-[26px] w-full bg-white border border-[#B8B8B8] rounded-[2px] px-1.5 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';
const inpCls =
  'h-[26px] w-full bg-white border border-[#B8B8B8] rounded-[2px] px-2 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';

// =============================================================================
// 1 & 2. CARREGAMENTO / DESCARGA DE VOLUMES
// =============================================================================
export function CarregamentoDescargaView({
  uid,
  mode,
  data,
  operatorName,
  onRefresh,
  onNotify,
}: {
  uid: string;
  mode: VolumeOperationMode;
  data: TmsDataState;
  operatorName?: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const isLoad = mode === 'carregamento';
  const [selectedManifestoId, setSelectedManifestoId] = useState('');
  const [doca, setDoca] = useState(isLoad ? 'Doca 01' : 'Doca Descarga 01');
  const [barcode, setBarcode] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState(isLoad);
  const [checkedMap, setCheckedMap] = useState<Record<string, { time: string; volCount: number }>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedManifesto = useMemo(
    () => data.manifestos.find((m) => m.id === selectedManifestoId) ?? null,
    [data.manifestos, selectedManifestoId],
  );

  const activeList = useMemo(() => {
    if (selectedManifesto) {
      const idSet = new Set(selectedManifesto.minutaIds);
      return data.minutas.filter((m) => idSet.has(m.id) && m.status !== 'cancelada');
    }
    return data.minutas.filter((m) =>
      isLoad
        ? m.status === 'emitida' || m.status === 'em_transito' || m.status === 'ocorrencia'
        : m.status === 'em_transito' || m.status === 'saiu_entrega' || m.status === 'ocorrencia',
    );
  }, [data.minutas, selectedManifesto, isLoad]);

  const stats = useMemo(() => {
    const totalDocs = activeList.length;
    const totalVol = activeList.reduce((s, m) => s + (m.volumes || 1), 0);
    const totalPeso = activeList.reduce((s, m) => s + (m.pesoKg || 0), 0);
    let doneDocs = 0;
    let doneVol = 0;
    let donePeso = 0;
    activeList.forEach((m) => {
      if (checkedMap[m.id]) {
        doneDocs += 1;
        doneVol += checkedMap[m.id].volCount;
        donePeso += m.pesoKg || 0;
      }
    });
    const pct = totalDocs > 0 ? Math.round((doneDocs / totalDocs) * 100) : 0;
    return { totalDocs, totalVol, totalPeso, doneDocs, doneVol, donePeso, pct };
  }, [activeList, checkedMap]);

  const registerVolumeMove = async (m: Minuta, rawCode: string) => {
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const volTarget = Math.max(1, m.volumes || 1);
    const prev = checkedMap[m.id];
    const nextCount = prev ? Math.min(volTarget, prev.volCount + 1) : volTarget;

    setCheckedMap((cur) => ({
      ...cur,
      [m.id]: { time: nowTime, volCount: nextCount },
    }));

    const entry: VolumeLogEntry = {
      id: `VL-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      tipo: mode,
      minutaId: m.id,
      minutaNumero: m.numero,
      numeroNfe: m.numeroNfe,
      destinatario: m.destinatario,
      destino: m.destino,
      volumes: volTarget,
      pesoKg: m.pesoKg || 0,
      doca,
      manifestoNumero: selectedManifesto?.numero,
      operador: operatorName || 'Operador',
      codigoLido: rawCode || m.numero,
      dataHora: new Date().toISOString(),
    };
    const logs = loadVolumeLogs(uid);
    saveVolumeLogs(uid, [entry, ...logs]);

    const nextStatus =
      isLoad && updateStatus && m.status === 'emitida'
        ? 'em_transito'
        : !isLoad && updateStatus && m.status === 'em_transito'
          ? 'saiu_entrega'
          : m.status;

    try {
      await createRecord('conferencias_volumes', generateDocId('CONF'), uid, {
        tipo: isLoad ? 'carregamento' : 'descarga',
        origem: 'painel_web',
        conferenteNome: clampStr(operatorName || 'Operador', 120),
        doca: clampStr(doca, 60),
        minutaId: m.id,
        minutaNumero: clampStr(m.numero, 30),
        numeroNfe: clampStr(m.numeroNfe || '', 44),
        destinatario: clampStr(m.destinatario || '', 140),
        destino: clampStr(m.destino || '', 100),
        volumes: volTarget,
        pesoKg: m.pesoKg || 0,
        codigoLido: clampStr(rawCode || m.numero, 80),
        manifestoNumero: clampStr(selectedManifesto?.numero || '', 30),
        observacao: '',
        dataHora: entry.dataHora,
      });
      await addMinutaEventAndStatus(uid, m.id, nextStatus, {
        codigo: isLoad ? 'CARG' : 'DESC',
        titulo: isLoad ? 'Volume carregado' : 'Volume descarregado',
        local: `${doca}${selectedManifesto ? ` · ${selectedManifesto.numero}` : ''}`,
        detalhe: `${isLoad ? 'Carregamento' : 'Descarga'} de ${volTarget} volume(s) (${rawCode || m.numero}) por ${operatorName || 'Operador'}.`,
      });
      await onRefresh();
    } catch {
      onNotify(
        `${m.numero} marcado na tela, mas houve falha ao gravar histórico no servidor.`,
        'error',
      );
    }
  };

  const processScan = async (rawValue: string) => {
    const raw = rawValue.trim();
    if (!raw) return;

    const match = parseLabelMinutaMatch(activeList, raw);
    if (!match) {
      const parsed = parseNfeBarcode(raw);
      const anyMatch = parseLabelMinutaMatch(data.minutas, raw);
      const msg = anyMatch
        ? `${anyMatch.numero} existe, mas não faz parte da fila/viagem selecionada.`
        : parsed.isChave44
          ? `NF-e ${parsed.numeroNfe} não localizada para ${isLoad ? 'carregamento' : 'descarga'}.`
          : `Etiqueta/código "${raw}" não localizado nesta fila.`;
      setFeedback({ ok: false, msg });
      onNotify(msg, 'error');
      setBarcode('');
      inputRef.current?.focus();
      return;
    }

    if (checkedMap[match.id]) {
      const msg = `${match.numero} já foi bipado às ${checkedMap[match.id].time}.`;
      setFeedback({ ok: true, msg });
      onNotify(msg);
      setBarcode('');
      inputRef.current?.focus();
      return;
    }

    await registerVolumeMove(match, raw);
    const msg = `${match.numero} (${match.volumes || 1} vol) ${
      isLoad ? 'CARREGADO' : 'DESCARREGADO'
    } em ${doca}!`;
    setFeedback({ ok: true, msg });
    onNotify(msg);
    setBarcode('');
    inputRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await processScan(barcode);
  };

  const handleExport = () => {
    exportToCsv(
      `${mode}_${todayISO()}.csv`,
      ['Processo', 'Doca', 'Manifesto', 'Minuta', 'NF-e', 'Destinatario', 'Destino', 'Volumes', 'PesoKg', 'Status'],
      activeList.map((m) => [
        isLoad ? 'CARREGAMENTO' : 'DESCARGA',
        doca,
        selectedManifesto?.numero || 'Geral',
        m.numero,
        m.numeroNfe,
        m.destinatario,
        m.destino,
        String(m.volumes || 1),
        String(m.pesoKg || 0),
        checkedMap[m.id] ? `OK (${checkedMap[m.id].time})` : 'PENDENTE',
      ]),
    );
    onNotify(`Planilha de ${isLoad ? 'carregamento' : 'descarga'} exportada.`);
  };

  return (
    <div className="space-y-2.5 text-[#222] max-w-6xl mx-auto">
      {/* Cabeçalho e controles */}
      <div className="bg-white border border-[#94ACC7] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#94ACC7] pb-2">
          <div className="flex items-center gap-2">
            {isLoad ? (
              <ArrowDownToLine className="w-4 h-4 text-[#0F2C4C]" />
            ) : (
              <ArrowUpFromLine className="w-4 h-4 text-[#D97706]" />
            )}
            <h2 className="text-[13px] font-bold text-[#0F2C4C]">
              {isLoad
                ? '310 - Carregamento de Volumes'
                : '311 - Descarga de Volumes'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExport}
              className="h-[24px] px-2.5 bg-white border border-[#16A34A] text-[#15803D] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="h-[24px] px-2.5 bg-white border border-[#999] text-[#222] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Atualizar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          <div className="md:col-span-4">
            <label className="block text-[10px] font-bold mb-0.5">Manifesto / Viagem</label>
            <select
              value={selectedManifestoId}
              onChange={(e) => {
                setSelectedManifestoId(e.target.value);
                setCheckedMap({});
                setFeedback(null);
              }}
              className={selCls}
            >
              <option value="">
                {isLoad ? 'Todos pendentes p/ embarque' : 'Todos em trânsito / chegada'}
              </option>
              {data.manifestos
                .filter((mf) => mf.status !== 'cancelado')
                .map((mf) => (
                  <option key={mf.id} value={mf.id}>
                    {mf.numero} · {mf.veiculoPlaca} ({mf.motoristaNome}) — {mf.minutaIds.length} doc(s)
                  </option>
                ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold mb-0.5">Doca / Box</label>
            <input
              value={doca}
              onChange={(e) => setDoca(e.target.value)}
              className={inpCls}
              placeholder="Doca 01"
            />
          </div>
          <form onSubmit={(e) => void handleSubmit(e)} className="md:col-span-6 flex gap-1.5 items-end">
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-bold mb-0.5">
                Bipar etiqueta, minuta ou NF-e (Enter)
              </label>
              <input
                ref={inputRef}
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Ex.: MIN-01001, MIN-01001-V01 ou 44 díg. NF-e..."
                className="h-[26px] w-full bg-white border-2 border-[#0F2C4C] rounded-[2px] px-2 text-[11px] font-mono outline-none"
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="h-[26px] px-3 bg-[#0F2C4C] hover:bg-[#163A63] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
            >
              <Barcode className="w-3.5 h-3.5" />
              {isLoad ? 'Carregar' : 'Descarregar'}
            </button>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="h-[26px] px-2.5 bg-[#F26522] hover:bg-[#D95316] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              Câmera
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={updateStatus}
              onChange={(e) => setUpdateStatus(e.target.checked)}
            />
            <span>
              {isLoad
                ? 'Atualizar status de minutas "Emitidas" para "Em trânsito" ao carregar'
                : 'Atualizar status de minutas "Em trânsito" para "Saiu p/ entrega" ao descarregar'}
            </span>
          </label>
          {Object.keys(checkedMap).length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCheckedMap({});
                setFeedback(null);
              }}
              className="text-[10px] font-bold text-[#B91C1C] hover:underline cursor-pointer"
            >
              Limpar conferência da sessão
            </button>
          )}
        </div>

        {feedback && (
          <div
            className={`px-2.5 py-1.5 border text-[11px] font-semibold flex items-center gap-1.5 ${
              feedback.ok
                ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                : 'bg-red-50 border-red-400 text-red-900'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        )}
      </div>

      {/* KPIs + barra de progresso */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-white border border-[#94ACC7] p-2.5 border-t-4 border-t-[#0F2C4C]">
          <div className="text-[10px] font-bold uppercase text-[#45607B]">Documentos</div>
          <div className="text-lg font-bold font-mono text-[#0F2C4C]">
            {stats.doneDocs} / {stats.totalDocs}
          </div>
        </div>
        <div className="bg-white border border-[#94ACC7] p-2.5 border-t-4 border-t-[#15803D]">
          <div className="text-[10px] font-bold uppercase text-[#45607B]">Volumes</div>
          <div className="text-lg font-bold font-mono text-[#15803D]">
            {stats.doneVol} / {stats.totalVol}
          </div>
        </div>
        <div className="bg-white border border-[#94ACC7] p-2.5 border-t-4 border-t-[#D97706]">
          <div className="text-[10px] font-bold uppercase text-[#45607B]">Peso Processado</div>
          <div className="text-lg font-bold font-mono text-[#B45309]">
            {formatKg(stats.donePeso)}
          </div>
          <div className="text-[10px] text-slate-500">de {formatKg(stats.totalPeso)}</div>
        </div>
        <div className="bg-white border border-[#94ACC7] p-2.5 border-t-4 border-t-[#1D4ED8]">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#45607B]">
            <span>Progresso</span>
            <span className="font-mono text-[#1D4ED8]">{stats.pct}%</span>
          </div>
          <div className="h-3 bg-slate-200 rounded-[2px] overflow-hidden mt-2">
            <div
              className="h-full bg-[#1D4ED8] transition-all"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px] min-w-[820px]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-[125px]">
                {isLoad ? 'CARREGAMENTO' : 'DESCARGA'}
              </th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MINUTA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">NF-e</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINATÁRIO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINO</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">VOL</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">PESO</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">STATUS</th>
              <th className="px-2 py-1.5 text-center">AÇÕES</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {activeList.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-[#666]">
                  Nenhum documento disponível nesta fila de {isLoad ? 'carregamento' : 'descarga'}.
                </td>
              </tr>
            ) : (
              activeList.map((m) => {
                const done = checkedMap[m.id];
                const stMeta = MINUTA_STATUS_META[m.status];
                return (
                  <tr
                    key={m.id}
                    className={done ? 'bg-emerald-50/70' : 'hover:bg-[#EBF3FB]'}
                  >
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                      {done ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-emerald-100 border border-emerald-400 text-emerald-900 font-bold text-[10px]">
                          <CheckCircle2 className="w-3 h-3" />
                          OK {done.time}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void registerVolumeMove(m, m.numero)}
                          className="px-2 py-0.5 bg-[#0F2C4C] hover:bg-[#163A63] text-white text-[10px] font-bold cursor-pointer"
                        >
                          {isLoad ? 'Carregar' : 'Descarregar'}
                        </button>
                      )}
                    </td>
                    <td className="px-2 py-1.5 font-mono font-bold text-[#1565C0] border-r border-[#EAEAEA]">
                      {m.numero}
                    </td>
                    <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA] max-w-[140px] truncate" title={m.numeroNfe}>
                      {m.numeroNfe || '—'}
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA] max-w-[200px] truncate" title={m.destinatario}>
                      {m.destinatario}
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA] whitespace-nowrap">
                      {m.destino}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">
                      {m.volumes || 1}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA] whitespace-nowrap">
                      {formatKg(m.pesoKg)}
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA] whitespace-nowrap">
                      <span className={`text-[10px] font-bold ${stMeta.colorClass}`}>
                        {stMeta.label}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => setLabelsMinuta(m)}
                        className="px-1.5 py-0.5 bg-white border border-[#0F2C4C] text-[#0F2C4C] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Printer className="w-3 h-3" />
                        Etiquetas
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {labelsMinuta && (
        <VolumeLabelsModal
          open
          minuta={labelsMinuta}
          workspace={data.workspace}
          onClose={() => setLabelsMinuta(null)}
        />
      )}

      <BarcodeScannerModal
        open={cameraOpen}
        continuous
        title={isLoad ? `Bipar Carregamento — ${doca}` : `Bipar Descarga — ${doca}`}
        subtitle="Leia as etiquetas de volume ou NF-e em sequência"
        onScan={(decodedText) => {
          void processScan(decodedText);
        }}
        onClose={() => setCameraOpen(false)}
      />
    </div>
  );
}

// =============================================================================
// 4. PESQUISAR ETIQUETAS (Consulta individual por volume + câmera + histórico)
// =============================================================================
export function PesquisarEtiquetasView({
  uid,
  data,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);
  const [historyMinuta, setHistoryMinuta] = useState<Minuta | null>(null);
  const [events, setEvents] = useState<MinutaEvento[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);

  const manifestoByMinuta = useMemo(() => {
    const map = new Map<string, string>();
    data.manifestos.forEach((mf) => {
      mf.minutaIds.forEach((id) => {
        if (!map.has(id)) map.set(id, `${mf.numero} (${mf.veiculoPlaca})`);
      });
    });
    return map;
  }, [data.manifestos]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Array<{
      key: string;
      etiqueta: string;
      volIndex: number;
      volTotal: number;
      minuta: Minuta;
      manifestoLabel: string;
    }> = [];

    data.minutas.forEach((m) => {
      if (statusFilter !== 'TODOS' && m.status !== statusFilter) return;
      const total = Math.max(1, Math.min(200, m.volumes || 1));
      const mfLabel = manifestoByMinuta.get(m.id) || '—';
      for (let i = 1; i <= total; i += 1) {
        const etiqueta = `${m.numero}-V${String(i).padStart(2, '0')}`;
        if (q) {
          const hay = `${etiqueta} ${m.numero} ${m.numeroNfe} ${m.awb ?? ''} ${m.remetente} ${m.destinatario} ${m.destino} ${mfLabel}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({
          key: `${m.id}-${i}`,
          etiqueta,
          volIndex: i,
          volTotal: total,
          minuta: m,
          manifestoLabel: mfLabel,
        });
      }
    });
    return list.slice(0, 300);
  }, [data.minutas, manifestoByMinuta, query, statusFilter]);

  const openHistory = async (m: Minuta) => {
    setHistoryMinuta(m);
    setLoadingEvents(true);
    try {
      const evs = await listMinutaEventos(uid, m.id);
      setEvents(evs);
    } catch {
      setEvents([]);
      onNotify('Não foi possível carregar o histórico da etiqueta.', 'error');
    } finally {
      setLoadingEvents(false);
    }
  };

  return (
    <div className="space-y-2.5 text-[#222] max-w-6xl mx-auto">
      <div className="bg-white border border-[#94ACC7] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#94ACC7] pb-2">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[#0F2C4C]" />
            <h2 className="text-[13px] font-bold text-[#0F2C4C]">
              312 - Pesquisar Etiquetas de Volumes
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[#555]">
            {rows.length} etiqueta(s) exibida(s)
          </span>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-[10px] font-bold mb-0.5">
              Etiqueta, Minuta, NF-e, Cliente ou Destino
            </label>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex.: MIN-01001-V01, 44 dígitos NF-e, cliente..."
              className={`${inpCls} font-mono`}
            />
          </div>
          <div className="w-[150px] shrink-0">
            <label className="block text-[10px] font-bold mb-0.5">Situação</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={selCls}
            >
              <option value="TODOS">TODAS</option>
              <option value="emitida">Emitida</option>
              <option value="em_transito">Em trânsito</option>
              <option value="saiu_entrega">Saiu p/ entrega</option>
              <option value="entregue">Entregue</option>
              <option value="ocorrencia">Ocorrência</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            className="h-[26px] px-3 bg-[#F26522] hover:bg-[#D95316] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            Bipar Etiqueta
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px] min-w-[820px]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">ETIQUETA</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">VOLUME</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MINUTA / NF-e</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINATÁRIO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MANIFESTO</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">STATUS</th>
              <th className="px-2 py-1.5 text-center">AÇÕES</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-[#666]">
                  Nenhuma etiqueta encontrada para o filtro informado.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const stMeta = MINUTA_STATUS_META[r.minuta.status];
                return (
                  <tr key={r.key} className="hover:bg-[#EBF3FB]">
                    <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA] whitespace-nowrap">
                      {r.etiqueta}
                    </td>
                    <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">
                      {r.volIndex}/{r.volTotal}
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                      <div className="font-mono font-bold text-[#1565C0]">{r.minuta.numero}</div>
                      <div className="font-mono text-[10px] text-slate-500 truncate max-w-[140px]">
                        NF {r.minuta.numeroNfe || '—'}
                      </div>
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA] max-w-[180px] truncate" title={r.minuta.destinatario}>
                      {r.minuta.destinatario}
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA] whitespace-nowrap">
                      {r.minuta.destino}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[10px] border-r border-[#EAEAEA] whitespace-nowrap">
                      {r.manifestoLabel}
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA] whitespace-nowrap">
                      <span className={`text-[10px] font-bold ${stMeta.colorClass}`}>
                        {stMeta.label}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openHistory(r.minuta)}
                          className="px-1.5 py-0.5 bg-white border border-[#94ACC7] text-[#1E3B59] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <History className="w-3 h-3" />
                          Histórico
                        </button>
                        <button
                          type="button"
                          onClick={() => setLabelsMinuta(r.minuta)}
                          className="px-1.5 py-0.5 bg-white border border-[#0F2C4C] text-[#0F2C4C] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Printer className="w-3 h-3" />
                          Imprimir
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

      {labelsMinuta && (
        <VolumeLabelsModal
          open
          minuta={labelsMinuta}
          workspace={data.workspace}
          onClose={() => setLabelsMinuta(null)}
        />
      )}

      <ModalShell
        open={Boolean(historyMinuta)}
        title={`Rastreamento de Volumes — ${historyMinuta?.numero || ''}`}
        subtitle={historyMinuta?.destinatario}
        onClose={() => setHistoryMinuta(null)}
        maxWidth="max-w-lg"
      >
        {loadingEvents ? (
          <div className="py-6 text-center text-xs text-slate-600">Carregando eventos...</div>
        ) : events.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-600">
            Nenhum evento registrado ainda para esta minuta.
          </div>
        ) : (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {events.map((ev) => (
              <div key={ev.id} className="bg-white border border-[#CBD5E1] rounded p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F2C4C]">
                    [{ev.codigo}] {ev.titulo}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {formatTimestampBR(ev.createdAt)}
                  </span>
                </div>
                {ev.local && <div className="text-[11px] text-[#1565C0] mt-0.5">{ev.local}</div>}
                {ev.detalhe && <div className="text-[11px] text-slate-700 mt-0.5">{ev.detalhe}</div>}
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-end pt-3">
          <button type="button" onClick={() => setHistoryMinuta(null)} className={btnSecondaryCls}>
            Fechar
          </button>
        </div>
      </ModalShell>

      <BarcodeScannerModal
        open={cameraOpen}
        title="Pesquisar Etiqueta pela Câmera"
        subtitle="Bipe a etiqueta de volume, minuta ou DANFE"
        onScan={(decodedText) => {
          setQuery(decodedText.trim());
          onNotify(`Filtro aplicado: ${decodedText.trim()}`);
        }}
        onClose={() => setCameraOpen(false)}
      />
    </div>
  );
}

// =============================================================================
// 5. PROCESSOS DE VOLUMES (Resumo operacional + log de carregamento/descarga)
// =============================================================================
export function ProcessosVolumesView({
  uid,
  data,
  onOpenCarregamento,
  onOpenDescarga,
  onOpenAppConferente,
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onOpenCarregamento: () => void;
  onOpenDescarga: () => void;
  onOpenAppConferente?: () => void;
  onRefresh?: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [tipoFilter, setTipoFilter] = useState<'todos' | ConferenciaVolumeTipo>('todos');
  const [origemFilter, setOrigemFilter] = useState<'todas' | ConferenciaVolumeOrigem>('todas');
  const [search, setSearch] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [divFilter, setDivFilter] = useState<'todas' | 'divergentes' | 'falta' | 'sobra' | 'avaria' | 'ok'>('divergentes');
  const [occModalTrip, setOccModalTrip] = useState<{
    manifestoNumero: string;
    veiculoPlaca: string;
    suggestedType: 'falta' | 'sobra' | 'avaria';
    docs: Minuta[];
    diff: number;
  } | null>(null);
  const [occMinutaId, setOccMinutaId] = useState('');
  const [occTipo, setOccTipo] = useState<'falta' | 'sobra' | 'avaria'>('falta');
  const [occQtd, setOccQtd] = useState('1');
  const [occDesc, setOccDesc] = useState('');
  const [occBusy, setOccBusy] = useState(false);

  const logs = useMemo(() => {
    const fromServer = (data.conferenciasVolumes ?? []).map((c) => ({
      id: c.id,
      tipo: c.tipo,
      origem: c.origem,
      doca: c.doca,
      manifestoNumero: c.manifestoNumero,
      minutaNumero: c.minutaNumero,
      numeroNfe: c.numeroNfe || '',
      destinatario: c.destinatario || '',
      volumes: c.volumes || 0,
      pesoKg: c.pesoKg || 0,
      operador: c.conferenteNome,
      codigoLido: c.codigoLido,
      ocorrenciaCodigo: c.ocorrenciaCodigo,
      ocorrenciaMotivo: c.ocorrenciaMotivo,
      observacao: c.observacao,
      dataHora: c.dataHora,
    }));

    const localLegacy = loadVolumeLogs(uid).map((l) => ({
      id: l.id,
      tipo: l.tipo as ConferenciaVolumeTipo,
      origem: 'painel_web' as ConferenciaVolumeOrigem,
      doca: l.doca,
      manifestoNumero: l.manifestoNumero,
      minutaNumero: l.minutaNumero,
      numeroNfe: l.numeroNfe,
      destinatario: l.destinatario,
      volumes: l.volumes,
      pesoKg: l.pesoKg,
      operador: l.operador,
      codigoLido: l.codigoLido,
      ocorrenciaCodigo: undefined as string | undefined,
      ocorrenciaMotivo: undefined as string | undefined,
      observacao: undefined as string | undefined,
      dataHora: l.dataHora,
    }));

    const seenKeys = new Set(
      fromServer.map((x) => `${x.minutaNumero}|${x.tipo}|${x.dataHora.slice(0, 16)}`),
    );
    const merged = [
      ...fromServer,
      ...localLegacy.filter((x) => !seenKeys.has(`${x.minutaNumero}|${x.tipo}|${x.dataHora.slice(0, 16)}`)),
    ];
    merged.sort((a, b) => (b.dataHora || '').localeCompare(a.dataHora || ''));
    return merged;
  }, [uid, data.conferenciasVolumes]);

  const resumo = useMemo(() => {
    let volEmitidos = 0;
    let volTransito = 0;
    let volEntrega = 0;
    let volEntregues = 0;
    let volOcorrencia = 0;
    data.minutas.forEach((m) => {
      if (m.status === 'cancelada') return;
      const v = Math.max(1, m.volumes || 1);
      if (m.status === 'emitida') volEmitidos += v;
      else if (m.status === 'em_transito') volTransito += v;
      else if (m.status === 'saiu_entrega') volEntrega += v;
      else if (m.status === 'entregue') volEntregues += v;
      else if (m.status === 'ocorrencia') volOcorrencia += v;
    });
    const leiturasApp = logs.filter((l) => l.origem === 'app_conferente').length;
    const occLeituras = logs.filter((l) => l.tipo === 'ocorrencia').length;
    return { volEmitidos, volTransito, volEntrega, volEntregues, volOcorrencia, leiturasApp, occLeituras };
  }, [data.minutas, logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (tipoFilter !== 'todos' && l.tipo !== tipoFilter) return false;
      if (origemFilter !== 'todas' && l.origem !== origemFilter) return false;
      if (!q) return true;
      return `${l.minutaNumero} ${l.numeroNfe} ${l.destinatario} ${l.doca} ${l.manifestoNumero ?? ''} ${l.operador} ${l.codigoLido} ${l.ocorrenciaMotivo ?? ''} ${l.observacao ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [logs, tipoFilter, origemFilter, search]);

  const divergencias = useMemo(() => {
    const minutaMap = new Map(data.minutas.map((m) => [m.id, m]));
    const activeOccByMinuta = new Set(
      data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status)).map((o) => o.minutaId),
    );
    const serverConfs = data.conferenciasVolumes ?? [];

    return data.manifestos
      .filter((m) => m.status !== 'cancelado' && m.minutaIds.length > 0)
      .map((m) => {
        const docs = m.minutaIds
          .map((id) => minutaMap.get(id))
          .filter((d): d is Minuta => Boolean(d && d.status !== 'cancelada'));
        const idSet = new Set(docs.map((d) => d.id));

        const volManifestado =
          docs.reduce((s, d) => s + (d.volumes || 0), 0) || m.volumesTotal || 0;

        let volDespachadoScan = 0;
        let volRecebidoScan = 0;
        let hasVehicleReceipt = false;
        let occScanCount = 0;

        for (const c of serverConfs) {
          const sameMan = Boolean(c.manifestoNumero && c.manifestoNumero === m.numero);
          const sameDoc = Boolean(c.minutaId && idSet.has(c.minutaId));
          if (!sameMan && !sameDoc) continue;

          if (c.tipo === 'despacho' || c.tipo === 'carregamento') {
            if (c.minutaId) volDespachadoScan += c.volumes || 0;
          } else if (c.tipo === 'recebimento' || c.tipo === 'descarga') {
            hasVehicleReceipt = true;
            if (c.minutaId) volRecebidoScan += c.volumes || 0;
          } else if (c.tipo === 'ocorrencia') {
            occScanCount += 1;
          }
        }

        const occAtivasCount = docs.filter(
          (d) => d.status === 'ocorrencia' || activeOccByMinuta.has(d.id),
        ).length;
        const totalOcc = Math.max(occScanCount, occAtivasCount);

        const volDespachado =
          volDespachadoScan > 0
            ? volDespachadoScan
            : m.status === 'em_viagem' || m.status === 'encerrado'
              ? volManifestado
              : 0;

        const diff = hasVehicleReceipt ? volRecebidoScan - volManifestado : 0;

        let situacao: 'falta' | 'sobra' | 'avaria' | 'ok' | 'pendente' = 'pendente';
        if (totalOcc > 0) situacao = 'avaria';
        else if (hasVehicleReceipt && diff < 0) situacao = 'falta';
        else if (hasVehicleReceipt && diff > 0) situacao = 'sobra';
        else if (hasVehicleReceipt && volRecebidoScan > 0 && diff === 0) situacao = 'ok';
        else if (m.status === 'encerrado' && !hasVehicleReceipt && volManifestado > 0) situacao = 'falta';

        return {
          manifesto: m,
          docs,
          volManifestado,
          volDespachado,
          volRecebido: volRecebidoScan,
          hasVehicleReceipt,
          diff,
          totalOcc,
          situacao,
        };
      })
      .sort((a, b) => {
        const order = { avaria: 0, falta: 1, sobra: 2, pendente: 3, ok: 4 };
        return order[a.situacao] - order[b.situacao];
      });
  }, [data.manifestos, data.minutas, data.ocorrencias, data.conferenciasVolumes]);

  const divCounts = useMemo(() => {
    let falta = 0;
    let sobra = 0;
    let avaria = 0;
    let ok = 0;
    for (const d of divergencias) {
      if (d.situacao === 'falta') falta++;
      else if (d.situacao === 'sobra') sobra++;
      else if (d.situacao === 'avaria') avaria++;
      else if (d.situacao === 'ok') ok++;
    }
    return { falta, sobra, avaria, ok, totalDiv: falta + sobra + avaria };
  }, [divergencias]);

  const filteredDivergencias = useMemo(() => {
    return divergencias.filter((d) => {
      if (divFilter === 'todas') return true;
      if (divFilter === 'divergentes') {
        return d.situacao === 'falta' || d.situacao === 'sobra' || d.situacao === 'avaria';
      }
      return d.situacao === divFilter;
    });
  }, [divergencias, divFilter]);

  const openDivergenciaOccModal = (item: (typeof divergencias)[number]) => {
    const suggested: 'falta' | 'sobra' | 'avaria' =
      item.situacao === 'sobra' ? 'sobra' : item.situacao === 'avaria' ? 'avaria' : 'falta';
    setOccModalTrip({
      manifestoNumero: item.manifesto.numero,
      veiculoPlaca: item.manifesto.veiculoPlaca,
      suggestedType: suggested,
      docs: item.docs,
      diff: item.diff,
    });
    setOccMinutaId(item.docs[0]?.id ?? '');
    setOccTipo(suggested);
    setOccQtd(String(Math.max(1, Math.abs(item.diff) || 1)));
    setOccDesc(
      suggested === 'falta'
        ? `Falta de volume identificada na conferência da viagem ${item.manifesto.numero} (manifestado ${item.volManifestado}, recebido ${item.volRecebido}).`
        : suggested === 'sobra'
          ? `Sobra de volume identificada na conferência da viagem ${item.manifesto.numero} (manifestado ${item.volManifestado}, recebido ${item.volRecebido}).`
          : `Avaria / divergência identificada na conferência da viagem ${item.manifesto.numero}.`,
    );
  };

  const handleConfirmDivergenciaOcc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!occModalTrip) return;
    const targetMinuta = occModalTrip.docs.find((d) => d.id === occMinutaId);
    if (!targetMinuta) {
      onNotify('Selecione o documento afetado.', 'error');
      return;
    }
    const metaMap = {
      falta: { codigo: '04', motivo: 'Falta de volume na conferência' },
      sobra: { codigo: '19', motivo: 'Sobra de volume na conferência' },
      avaria: { codigo: '12', motivo: 'Avaria de volume na conferência' },
    } as const;
    const info = metaMap[occTipo];
    const qtd = Math.max(1, Math.round(Number(occQtd) || 1));
    const desc = clampStr(occDesc.trim() || `${info.motivo} (${qtd} vol).`, 500);

    setOccBusy(true);
    try {
      await createRecord('conferencias_volumes', generateDocId('CONF'), uid, {
        tipo: 'ocorrencia',
        origem: 'painel_web',
        conferenteNome: 'Painel Volumes',
        doca: 'Conferência',
        minutaId: targetMinuta.id,
        minutaNumero: clampStr(targetMinuta.numero, 30),
        numeroNfe: clampStr(targetMinuta.numeroNfe || '', 44),
        destinatario: clampStr(targetMinuta.destinatario || '', 140),
        destino: clampStr(targetMinuta.destino || '', 100),
        volumes: qtd,
        pesoKg: targetMinuta.pesoKg || 0,
        codigoLido: clampStr(targetMinuta.numero, 80),
        manifestoNumero: clampStr(occModalTrip.manifestoNumero, 30),
        ocorrenciaCodigo: info.codigo,
        ocorrenciaMotivo: info.motivo,
        observacao: clampStr(desc, 400),
        dataHora: new Date().toISOString(),
      });

      if (targetMinuta.status !== 'entregue') {
        await createRecord('ocorrencias', generateDocId('OCC'), uid, {
          minutaId: targetMinuta.id,
          minutaNumero: targetMinuta.numero,
          codigo: info.codigo,
          motivo: info.motivo,
          descricao: desc,
          responsavel: 'Painel Volumes',
          resolucao: '',
          status: 'aberta',
          etapaCrm: 'nova',
          prioridade: occTipo === 'sobra' ? 'media' : 'alta',
          clienteNome: clampStr(targetMinuta.destinatario || '', 140),
          origem: 'interno',
        });
      }

      await addMinutaEventAndStatus(
        uid,
        targetMinuta.id,
        targetMinuta.status === 'entregue' ? 'entregue' : 'ocorrencia',
        {
          codigo: 'CONF_DIV',
          titulo: info.motivo,
          local: `Viagem ${occModalTrip.manifestoNumero}`,
          detalhe: `${desc} (${qtd} vol).`,
        },
      ).catch(() => {});

      setOccModalTrip(null);
      if (onRefresh) await onRefresh();
      onNotify(`Ocorrência de ${occTipo} aberta para ${targetMinuta.numero} e enviada ao CRM!`);
    } catch {
      onNotify('Erro ao abrir ocorrência de divergência.', 'error');
    } finally {
      setOccBusy(false);
    }
  };

  const tipoBadgeClass = (tipo: ConferenciaVolumeTipo) => {
    switch (tipo) {
      case 'recebimento':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300';
      case 'despacho':
        return 'bg-blue-50 text-[#0F4C81] border-blue-300';
      case 'carregamento':
        return 'bg-indigo-50 text-indigo-800 border-indigo-300';
      case 'descarga':
        return 'bg-amber-50 text-amber-900 border-amber-300';
      case 'ocorrencia':
        return 'bg-red-50 text-red-800 border-red-300';
    }
  };

  return (
    <div className="space-y-2.5 text-[#222] max-w-7xl mx-auto">
      <div className="bg-white border border-[#94ACC7] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Boxes className="w-4 h-4 text-[#0F2C4C]" />
          <div>
            <h2 className="text-[13px] font-bold text-[#0F2C4C]">
              313 - Processos & Conferências de Volumes
            </h2>
            <p className="text-[10px] text-slate-600">
              Acompanhe recebimentos, despachos, ocorrências e quem realizou cada leitura no App ou painel web.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenAppConferente && (
            <button
              type="button"
              onClick={onOpenAppConferente}
              className="h-[26px] px-2.5 bg-[#F26522] hover:bg-[#D95314] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <Smartphone className="w-3.5 h-3.5" />
              App Conferente
            </button>
          )}
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="h-[26px] px-2.5 bg-[#232E36] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <QrCode className="w-3.5 h-3.5 text-[#F26522]" />
            QR App
          </button>
          <button
            type="button"
            onClick={onOpenCarregamento}
            className="h-[26px] px-2.5 bg-[#0F2C4C] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            Carregamento
          </button>
          <button
            type="button"
            onClick={onOpenDescarga}
            className="h-[26px] px-2.5 bg-[#D97706] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
            Descarga
          </button>
          {onRefresh && (
            <button
              type="button"
              onClick={async () => {
                setRefreshing(true);
                try {
                  await onRefresh();
                } finally {
                  setRefreshing(false);
                }
              }}
              className="h-[26px] px-2 bg-white border border-[#94ACC7] text-[#0F2C4C] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
              title="Atualizar leituras do servidor"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              exportToCsv(
                `processos_volumes_${todayISO()}.csv`,
                ['DataHora', 'Tipo', 'Origem', 'Conferente', 'Doca', 'Manifesto', 'Minuta', 'NF-e', 'Destinatario', 'Volumes', 'PesoKg', 'CodigoLido', 'Ocorrencia', 'Obs'],
                filteredLogs.map((l) => [
                  formatDateBR(l.dataHora),
                  l.tipo.toUpperCase(),
                  l.origem === 'app_conferente' ? 'APP CONFERENTE' : 'PAINEL WEB',
                  l.operador,
                  l.doca,
                  l.manifestoNumero || '',
                  l.minutaNumero,
                  l.numeroNfe,
                  l.destinatario,
                  String(l.volumes),
                  String(l.pesoKg),
                  l.codigoLido,
                  l.ocorrenciaMotivo || '',
                  l.observacao || '',
                ]),
              );
              onNotify('Log de processos e conferências exportado.');
            }}
            className="h-[26px] px-2.5 bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* KPIs do ciclo de vida dos volumes */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
        <div className="bg-white border border-[#94ACC7] p-2.5 border-l-4 border-l-slate-600">
          <div className="text-[10px] font-bold uppercase text-slate-600">Aguard. Embarque</div>
          <div className="text-xl font-bold font-mono text-slate-800">{resumo.volEmitidos}</div>
        </div>
        <div className="bg-white border border-[#94ACC7] p-2.5 border-l-4 border-l-[#1D4ED8]">
          <div className="text-[10px] font-bold uppercase text-[#1D4ED8]">Em Trânsito</div>
          <div className="text-xl font-bold font-mono text-[#1D4ED8]">{resumo.volTransito}</div>
        </div>
        <div className="bg-white border border-[#94ACC7] p-2.5 border-l-4 border-l-[#EA580C]">
          <div className="text-[10px] font-bold uppercase text-[#EA580C]">Saiu p/ Entrega</div>
          <div className="text-xl font-bold font-mono text-[#EA580C]">{resumo.volEntrega}</div>
        </div>
        <div className="bg-white border border-[#94ACC7] p-2.5 border-l-4 border-l-[#15803D]">
          <div className="text-[10px] font-bold uppercase text-[#15803D]">Entregues</div>
          <div className="text-xl font-bold font-mono text-[#15803D]">{resumo.volEntregues}</div>
        </div>
        <div className="bg-white border border-[#94ACC7] p-2.5 border-l-4 border-l-[#F26522]">
          <div className="text-[10px] font-bold uppercase text-[#C2410C]">Leituras no App</div>
          <div className="text-xl font-bold font-mono text-[#C2410C]">{resumo.leiturasApp}</div>
        </div>
        <div className="bg-white border border-[#94ACC7] p-2.5 border-l-4 border-l-[#B91C1C]">
          <div className="text-[10px] font-bold uppercase text-[#B91C1C]">Ocorrências</div>
          <div className="text-xl font-bold font-mono text-[#B91C1C]">
            {resumo.volOcorrencia}
            {resumo.occLeituras > 0 && (
              <span className="text-[10px] font-normal ml-1 text-red-700">({resumo.occLeituras} conf.)</span>
            )}
          </div>
        </div>
      </div>

      {/* Resumo de Divergências de Volumes (Falta / Sobra / Avaria) */}
      <div className="bg-white border border-[#94ACC7] overflow-hidden">
        <div className="px-3 py-2 bg-[#F4F7FA] border-b border-[#B8C5D3] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#B91C1C]" />
            <div>
              <h3 className="text-[12px] font-bold text-[#0F2C4C]">
                Resumo de Divergências de Volumes (Falta / Sobra / Avaria)
              </h3>
              <p className="text-[10px] text-slate-600">
                Compara volumes manifestados/despachados com os recebidos e permite abrir ocorrência direta no CRM.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
            {([
              ['divergentes', `Divergências (${divCounts.totalDiv})`],
              ['falta', `Falta (${divCounts.falta})`],
              ['sobra', `Sobra (${divCounts.sobra})`],
              ['avaria', `Avaria (${divCounts.avaria})`],
              ['ok', `OK (${divCounts.ok})`],
              ['todas', `Todas (${divergencias.length})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDivFilter(key)}
                className={`px-2 py-1 border cursor-pointer ${
                  divFilter === key
                    ? key === 'falta' || key === 'avaria' || key === 'divergentes'
                      ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                      : key === 'sobra'
                        ? 'bg-[#D97706] text-white border-[#D97706]'
                        : key === 'ok'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                    : 'bg-white text-[#222] border-[#B8B8B8] hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[240px]">
          <table className="w-full border-collapse text-[11px] min-w-[780px]">
            <thead className="sticky top-0 bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <tr>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">VIAGEM / PLACA</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">ROTA</th>
                <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">MANIFESTADO</th>
                <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">DESPACHADO</th>
                <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">RECEBIDO</th>
                <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">DIFERENÇA</th>
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">SITUAÇÃO</th>
                <th className="px-2 py-1.5 text-center">AÇÃO CRM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {filteredDivergencias.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-5 text-center text-slate-600 text-[11px]">
                    {divFilter === 'divergentes'
                      ? 'Nenhuma divergência de volume (falta, sobra ou avaria) encontrada!'
                      : 'Nenhuma viagem encontrada para este filtro.'}
                  </td>
                </tr>
              ) : (
                filteredDivergencias.map((item) => (
                  <tr key={item.manifesto.id} className="hover:bg-[#EBF3FB]">
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA] whitespace-nowrap">
                      <span className="font-mono font-bold text-[#1565C0]">{item.manifesto.numero}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-slate-600">
                        {item.manifesto.veiculoPlaca}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA] max-w-[200px] truncate">
                      {item.manifesto.origem} → {item.manifesto.destino}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold border-r border-[#EAEAEA]">
                      {item.volManifestado}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA]">
                      {item.volDespachado}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">
                      {item.volRecebido}
                    </td>
                    <td
                      className={`px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA] ${
                        !item.hasVehicleReceipt
                          ? 'text-slate-400'
                          : item.diff < 0
                            ? 'text-red-700'
                            : item.diff > 0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                      }`}
                    >
                      {item.hasVehicleReceipt ? (item.diff > 0 ? `+${item.diff}` : item.diff) : '—'}
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA] whitespace-nowrap">
                      {item.situacao === 'falta' && (
                        <span className="px-1.5 py-0.5 border border-red-300 bg-red-50 text-red-800 text-[10px] font-bold">
                          FALTA
                        </span>
                      )}
                      {item.situacao === 'sobra' && (
                        <span className="px-1.5 py-0.5 border border-amber-400 bg-amber-50 text-amber-900 text-[10px] font-bold">
                          SOBRA
                        </span>
                      )}
                      {item.situacao === 'avaria' && (
                        <span className="px-1.5 py-0.5 border border-red-400 bg-red-100 text-red-900 text-[10px] font-bold">
                          AVARIA / OCOR. ({item.totalOcc})
                        </span>
                      )}
                      {item.situacao === 'ok' && (
                        <span className="px-1.5 py-0.5 border border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px] font-bold">
                          CONFERIDO OK
                        </span>
                      )}
                      {item.situacao === 'pendente' && (
                        <span className="px-1.5 py-0.5 border border-slate-300 bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          AGUARD. CONF.
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      {item.docs.length > 0 && item.situacao !== 'ok' ? (
                        <button
                          type="button"
                          onClick={() => openDivergenciaOccModal(item)}
                          className="px-2 py-0.5 bg-[#B91C1C] hover:bg-red-800 text-white text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Abrir Ocor./CRM
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filtro do log */}
      <div className="bg-white border border-[#B0B0B0] p-2.5 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por conferente, minuta, NF-e, doca, manifesto ou ocorrência..."
            className={`${inpCls} pl-7`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
          {([
            ['todos', 'Todos'],
            ['recebimento', 'Recebimento'],
            ['despacho', 'Despacho'],
            ['carregamento', 'Carregamento'],
            ['descarga', 'Descarga'],
            ['ocorrencia', 'Ocorrência'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTipoFilter(key)}
              className={`px-2 py-1 border cursor-pointer ${
                tipoFilter === key
                  ? key === 'ocorrencia'
                    ? 'bg-red-700 text-white border-red-700'
                    : 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                  : 'bg-white text-[#222] border-[#B8B8B8] hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          value={origemFilter}
          onChange={(e) => setOrigemFilter(e.target.value as 'todas' | ConferenciaVolumeOrigem)}
          className="h-[26px] bg-white border border-[#B8B8B8] rounded-[2px] px-1.5 text-[11px] text-[#222]"
        >
          <option value="todas">Todas origens</option>
          <option value="app_conferente">App Conferente</option>
          <option value="painel_web">Painel Web</option>
        </select>
      </div>

      {/* Tabela de movimentações */}
      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px] min-w-[980px]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DATA / HORA</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">TIPO</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">ORIGEM</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DOCA / MANIFESTO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MINUTA / NF-e</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINATÁRIO</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">VOL</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">CONFERENTE / LEITURA</th>
              <th className="px-2 py-1.5 text-left">OCORRÊNCIA / OBS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-[#666]">
                  <Truck className="w-6 h-6 mx-auto mb-1 text-slate-400" />
                  Nenhuma conferência ou movimentação registrada para os filtros atuais.
                </td>
              </tr>
            ) : (
              filteredLogs.map((l) => (
                <tr key={l.id} className="hover:bg-[#EBF3FB]">
                  <td className="px-2 py-1.5 font-mono text-[10px] border-r border-[#EAEAEA] whitespace-nowrap">
                    {new Date(l.dataHora).toLocaleString('pt-BR')}
                  </td>
                  <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                    <span className={`px-1.5 py-0.5 border text-[10px] font-bold uppercase ${tipoBadgeClass(l.tipo)}`}>
                      {l.tipo}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                    {l.origem === 'app_conferente' ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FFF7F3] border border-[#F26522]/40 text-[#C2410C] text-[10px] font-bold whitespace-nowrap">
                        <Smartphone className="w-2.5 h-2.5" />
                        App
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-semibold">
                        Web
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                    <div className="font-semibold">{l.doca}</div>
                    {l.manifestoNumero && (
                      <div className="font-mono text-[10px] text-slate-500">{l.manifestoNumero}</div>
                    )}
                  </td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                    <div className="font-mono font-bold text-[#1565C0]">{l.minutaNumero}</div>
                    <div className="font-mono text-[10px] text-slate-500">NF {l.numeroNfe || '—'}</div>
                  </td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA] max-w-[180px] truncate">
                    {l.destinatario || '—'}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">
                    {l.volumes}
                  </td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">
                    <div className="font-bold text-[#0F2C4C]">{l.operador}</div>
                    <div className="font-mono text-[10px] text-slate-500 truncate max-w-[140px]">
                      {l.codigoLido}
                    </div>
                  </td>
                  <td className="px-2 py-1.5 max-w-[210px]">
                    {l.ocorrenciaMotivo ? (
                      <div className="text-[10px] text-red-700 font-semibold leading-tight">
                        {l.ocorrenciaCodigo} — {l.ocorrenciaMotivo}
                        {l.observacao && (
                          <div className="text-[10px] font-normal text-slate-600 truncate">{l.observacao}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-500">{l.observacao || 'OK'}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConferenteAppShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        onNotify={(msg, tone) => onNotify(msg, tone)}
      />

      <ModalShell
        open={Boolean(occModalTrip)}
        onClose={() => setOccModalTrip(null)}
        maxWidth="max-w-md"
        title={`Abrir Ocorrência / CRM — ${occModalTrip?.manifestoNumero || ''}`}
        subtitle={`Veículo ${occModalTrip?.veiculoPlaca || ''} · Registrará na conferência e no Kanban de CRM`}
      >
        {occModalTrip && (
          <form onSubmit={handleConfirmDivergenciaOcc} className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-[#0F2C4C] mb-1">Documento (Minuta / CT-e)</label>
              <select
                required
                value={occMinutaId}
                onChange={(e) => setOccMinutaId(e.target.value)}
                className={inpCls}
              >
                {occModalTrip.docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.numero} — {d.destinatario} ({d.volumes} vol)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#0F2C4C] mb-1">Tipo de Divergência</label>
                <select
                  value={occTipo}
                  onChange={(e) => setOccTipo(e.target.value as 'falta' | 'sobra' | 'avaria')}
                  className={inpCls}
                >
                  <option value="falta">04 — Falta de volume</option>
                  <option value="sobra">19 — Sobra de volume</option>
                  <option value="avaria">12 — Avaria de volume</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#0F2C4C] mb-1">Qtd. Volumes</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={occQtd}
                  onChange={(e) => setOccQtd(e.target.value)}
                  className={`${inpCls} font-mono`}
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#0F2C4C] mb-1">Descrição para o CRM</label>
              <textarea
                rows={3}
                required
                value={occDesc}
                onChange={(e) => setOccDesc(e.target.value)}
                className="w-full bg-white border border-[#B8B8B8] rounded-[2px] px-2 py-1.5 text-[11px] text-[#222] focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                disabled={occBusy}
                onClick={() => setOccModalTrip(null)}
                className={btnSecondaryCls}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={occBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#B91C1C] hover:bg-red-800 rounded disabled:opacity-50 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {occBusy ? 'Abrindo...' : 'Abrir Ocorrência no CRM'}
              </button>
            </div>
          </form>
        )}
      </ModalShell>
    </div>
  );
}
