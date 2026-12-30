import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  ClipboardList,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Search,
  Send,
  Trash2,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Coleta,
  Manifesto,
  Minuta,
  ScreenCode,
  TmsDataState,
  Vehicle,
} from '../../lib/types';
import {
  COLETA_STATUS_META,
  DOC_READ_FILTERS,
  DocReadFilter,
  MINUTA_STATUS_META,
  UFS,
  addDaysISO,
  clampNum,
  clampStr,
  findActiveTripForDriver,
  findDriverByPlate,
  formatBRL,
  formatDateBR,
  formatKg,
  generateDocId,
  generateSeqCode,
  matchMinutaByBarcodeWithFilter,
  subtractDaysISO,
  timestampToISODate,
  todayISO,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  bumpWorkspaceCounter,
  createRecord,
  updateRecord,
} from '../../lib/tmsService';
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { ManifestoPrintModal } from '../BarcodeLabelsModal';
import { ColetaPickerModal } from '../ColetaPickerModal';
import { TripKmModal } from '../TripKmModal';
import { resolveFilialFields, useFilial } from '../FilialContext';
import {
  Field,
  ModalShell,
  PageHeader,
  Panel,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function statusBadgeCls(status: Minuta['status']): string {
  switch (status) {
    case 'entregue':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'em_transito':
      return 'bg-blue-100 text-[#1565C0] border-blue-300';
    case 'saiu_entrega':
      return 'bg-orange-100 text-[#C2410C] border-orange-300';
    case 'ocorrencia':
    case 'cancelada':
      return 'bg-red-100 text-red-800 border-red-300';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300';
  }
}

export function CriarViagemScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  onNavigate,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onNavigate: (code: ScreenCode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [veiculoPlaca, setVeiculoPlaca] = useState('');
  const [motoristaNome, setMotoristaNome] = useState('');
  const [autoFillInfo, setAutoFillInfo] = useState<{
    tone: 'ok' | 'warn';
    text: string;
  } | null>(null);
  const [matchedVehicle, setMatchedVehicle] = useState<Vehicle | null>(null);

  const [origem, setOrigem] = useState(
    data.workspace?.city && data.workspace?.state
      ? `${data.workspace.city} / ${data.workspace.state}`
      : 'Guarulhos / SP',
  );
  const [destino, setDestino] = useState('Curitiba / PR');
  const [ufDescarga, setUfDescarga] = useState('PR');
  const [dataSaida, setDataSaida] = useState(todayISO());
  const [previsaoChegada, setPrevisaoChegada] = useState(addDaysISO(2));
  const [ciot, setCiot] = useState('');
  const [freteTerceiro, setFreteTerceiro] = useState('0');
  const [marcarEmTransito, setMarcarEmTransito] = useState(true);

  const [docTypeFilter, setDocTypeFilter] = useState<DocReadFilter>('todos');
  const [scanInput, setScanInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedColetaIds, setSelectedColetaIds] = useState<string[]>([]);
  const [coletaPickerOpen, setColetaPickerOpen] = useState(false);
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const today = todayISO();
  const [docSearch, setDocSearch] = useState('');
  const [docDateFrom, setDocDateFrom] = useState('');
  const [docDateTo, setDocDateTo] = useState(today);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState('');

  const { filiais: ctxFiliais, activeFilial } = useFilial();
  const [saving, setSaving] = useState(false);
  const [createdManifesto, setCreatedManifesto] = useState<Manifesto | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [dispatchKmOpen, setDispatchKmOpen] = useState(false);

  const driverInputRef = useRef<HTMLInputElement>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);

  const availableMinutas = useMemo(
    () => data.minutas.filter((m) => m.status !== 'cancelada' && m.status !== 'entregue'),
    [data.minutas],
  );

  const selectedMinutas = useMemo(
    () =>
      selectedIds
        .map((id) => data.minutas.find((m) => m.id === id))
        .filter((m): m is Minuta => Boolean(m)),
    [selectedIds, data.minutas],
  );

  const selectedColetas = useMemo(
    () =>
      selectedColetaIds
        .map((id) => data.coletas.find((c) => c.id === id))
        .filter((c): c is Coleta => Boolean(c))
        .filter((c) => c.status !== 'cancelada' && c.status !== 'coletada'),
    [selectedColetaIds, data.coletas],
  );

  const filteredAvailable = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return availableMinutas.filter((m) => {
      if (selectedIds.includes(m.id)) return false;
      const emDate = timestampToISODate(m.createdAt, today);
      if (docDateFrom && emDate < docDateFrom) return false;
      if (docDateTo && emDate > docDateTo) return false;
      if (!q) return true;
      return `${m.numero} ${m.numeroNfe} ${m.awb ?? ''} ${m.remetente} ${m.destinatario} ${m.origem} ${m.destino}`
        .toLowerCase()
        .includes(q);
    });
  }, [availableMinutas, selectedIds, docSearch, docDateFrom, docDateTo, today]);

  const totals = useMemo(() => {
    return {
      volumes: selectedMinutas.reduce((acc, m) => acc + (m.volumes || 0), 0),
      pesoKg: Number(
        selectedMinutas.reduce((acc, m) => acc + (m.pesoKg || 0), 0).toFixed(2),
      ),
      pesoTaxado: Number(
        selectedMinutas.reduce((acc, m) => acc + (m.pesoTaxado || m.pesoKg || 0), 0).toFixed(2),
      ),
      valorNota: Number(
        selectedMinutas.reduce((acc, m) => acc + (m.valorNota || 0), 0).toFixed(2),
      ),
      valorFrete: Number(
        selectedMinutas.reduce((acc, m) => acc + (m.valorFrete || 0), 0).toFixed(2),
      ),
    };
  }, [selectedMinutas]);

  const capacityPct = matchedVehicle?.capacidadeKg
    ? Math.min(100, Math.round((totals.pesoKg / matchedVehicle.capacidadeKg) * 100))
    : 0;
  const overCapacity = Boolean(
    matchedVehicle?.capacidadeKg && totals.pesoKg > matchedVehicle.capacidadeKg,
  );

  const activeTripForSelectedDriver = useMemo(
    () => findActiveTripForDriver(data.manifestos, motoristaNome),
    [data.manifestos, motoristaNome],
  );

  /**
   * Busca o veículo cadastrado e o motorista vinculado à placa
   * (Manifesto anterior, Coleta anterior ou Proprietário do veículo).
   */
  const resolveDriverByPlate = (
    rawPlate: string,
    moveFocusOnEnter: boolean,
  ): void => {
    const norm = normalizePlate(rawPlate);
    if (!norm || norm.length < 4) {
      setMatchedVehicle(null);
      setAutoFillInfo(null);
      return;
    }

    const res = findDriverByPlate({
      rawPlate,
      vehicles: data.vehicles,
      drivers: data.drivers,
      manifestos: data.manifestos,
      coletas: data.coletas,
    });
    const fullVehicle =
      data.vehicles.find((v) => normalizePlate(v.placa) === norm) ?? null;
    setMatchedVehicle(fullVehicle);

    if (res.motoristaNome) {
      setMotoristaNome(res.motoristaNome);
      const conflict = findActiveTripForDriver(data.manifestos, res.motoristaNome);
      setAutoFillInfo({
        tone: conflict ? 'warn' : 'ok',
        text: conflict
          ? `Motorista "${res.motoristaNome}" vinculado (${res.sourceLabel}), mas já está na viagem ${conflict.numero} (${conflict.veiculoPlaca}) em trânsito.`
          : `Motorista preenchido automaticamente (${res.sourceLabel})${fullVehicle ? ` · ${fullVehicle.modelo} (${fullVehicle.tipoVeiculo})` : ''}.`,
      });
      if (moveFocusOnEnter) {
        window.setTimeout(
          () => (conflict ? driverInputRef.current?.focus() : scanInputRef.current?.focus()),
          20,
        );
      }
    } else if (fullVehicle) {
      setAutoFillInfo({
        tone: 'warn',
        text: `Veículo encontrado: ${fullVehicle.modelo} (${fullVehicle.tipoVeiculo} · ${formatKg(fullVehicle.capacidadeKg)}). Nenhum motorista vinculado — selecione o motorista.`,
      });
      if (moveFocusOnEnter) {
        window.setTimeout(() => driverInputRef.current?.focus(), 20);
      }
    } else {
      setAutoFillInfo({
        tone: 'warn',
        text: 'Placa sem histórico anterior. Você pode informar o motorista manualmente.',
      });
      if (moveFocusOnEnter) {
        window.setTimeout(() => driverInputRef.current?.focus(), 20);
      }
    }
  };

  const handlePlateKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      resolveDriverByPlate(veiculoPlaca, true);
    } else if (e.key === 'Tab') {
      // Preenche imediatamente antes de passar o foco
      resolveDriverByPlate(veiculoPlaca, false);
    }
  };

  const addMinutaById = (minuta: Minuta): 'added' | 'dup' | 'full' | 'invalid' => {
    if (minuta.status === 'entregue' || minuta.status === 'cancelada') {
      return 'invalid';
    }
    if (selectedIds.includes(minuta.id)) {
      return 'dup';
    }
    if (selectedIds.length >= 50) {
      return 'full';
    }
    setSelectedIds((prev) => [minuta.id, ...prev]);

    // Auto-sugere destino/UF com base na primeira minuta bipada se ainda não tiver sido editado
    if (selectedIds.length === 0 && minuta.destino) {
      const ufMatch = minuta.destino.match(/\/\s*([A-Z]{2})\s*$/i);
      if (ufMatch) {
        setUfDescarga(ufMatch[1].toUpperCase());
      }
    }
    return 'added';
  };

  const handleScanSubmit = (rawValue?: string) => {
    const value = (rawValue ?? scanInput).trim();
    if (!value) return;

    const { doc: match, error } = matchMinutaByBarcodeWithFilter(
      data.minutas,
      value,
      docTypeFilter,
    );
    if (!match) {
      setScanFeedback({
        tone: 'err',
        text: error || `Documento "${value}" não encontrado na base de minutas/CT-es/NF-e.`,
      });
      setScanInput('');
      scanInputRef.current?.focus();
      return;
    }

    const result = addMinutaById(match);
    if (result === 'added') {
      setScanFeedback({
        tone: 'ok',
        text: `Documento lido: ${match.numero} · NF-e ${match.numeroNfe} · ${match.destinatario} (${formatKg(match.pesoKg)})`,
      });
    } else if (result === 'dup') {
      setScanFeedback({
        tone: 'warn',
        text: `${match.numero} já foi adicionado nesta viagem.`,
      });
    } else if (result === 'full') {
      setScanFeedback({
        tone: 'warn',
        text: 'Limite máximo de 50 documentos por viagem atingido.',
      });
    } else {
      setScanFeedback({
        tone: 'err',
        text: `${match.numero} está com status "${MINUTA_STATUS_META[match.status].label}" e não pode embarcar.`,
      });
    }

    setScanInput('');
    scanInputRef.current?.focus();
  };

  const handleBatchRead = () => {
    const tokens = batchText
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;

    let added = 0;
    let dups = 0;
    let missing = 0;
    let blocked = 0;

    const nextIds = [...selectedIds];
    for (const token of tokens) {
      const { doc: m, error } = matchMinutaByBarcodeWithFilter(
        data.minutas,
        token,
        docTypeFilter,
      );
      if (!m) {
        if (error && error.startsWith('Leitura bloqueada:')) {
          blocked += 1;
        } else {
          missing += 1;
        }
        continue;
      }
      if (m.status === 'entregue' || m.status === 'cancelada') {
        missing += 1;
        continue;
      }
      if (nextIds.includes(m.id)) {
        dups += 1;
        continue;
      }
      if (nextIds.length < 50) {
        nextIds.unshift(m.id);
        added += 1;
      }
    }

    setSelectedIds(nextIds);
    setBatchOpen(false);
    setBatchText('');
    setScanFeedback({
      tone: added > 0 ? 'ok' : blocked > 0 || missing > 0 ? 'err' : 'warn',
      text: `Leitura em lote: ${added} adicionado(s), ${dups} repetido(s), ${blocked} bloqueado(s) pelo filtro, ${missing} não localizado(s)/inválido(s).`,
    });
    onNotify(`${added} documento(s) lido(s) em lote.`);
  };

  const handleAddAllFiltered = () => {
    const remaining = Math.max(0, 50 - selectedIds.length);
    const toAdd = filteredAvailable.slice(0, remaining).map((m) => m.id);
    if (toAdd.length === 0) return;
    setSelectedIds((prev) => [...toAdd, ...prev]);
    setScanFeedback({
      tone: 'ok',
      text: `${toAdd.length} documento(s) adicionado(s) à viagem.`,
    });
  };

  const resetForm = () => {
    setVeiculoPlaca('');
    setMotoristaNome('');
    setAutoFillInfo(null);
    setMatchedVehicle(null);
    setCiot('');
    setFreteTerceiro('0');
    setSelectedIds([]);
    setSelectedColetaIds([]);
    setColetaPickerOpen(false);
    setScanInput('');
    setScanFeedback(null);
    setCreatedManifesto(null);
  };

  const requestCreateOrDispatch = (targetStatus: 'aberto' | 'em_viagem') => {
    if (!veiculoPlaca.trim()) {
      onNotify('Informe a placa do veículo.', 'error');
      return;
    }
    if (!motoristaNome.trim()) {
      onNotify('Informe o nome do motorista.', 'error');
      driverInputRef.current?.focus();
      return;
    }
    const conflict = findActiveTripForDriver(data.manifestos, motoristaNome);
    if (conflict) {
      onNotify(
        `O motorista ${motoristaNome.trim()} já possui a viagem ${conflict.numero} (${conflict.veiculoPlaca}) em trânsito. Finalize-a antes de criar outra viagem.`,
        'error',
      );
      driverInputRef.current?.focus();
      return;
    }
    if (!origem.trim() || !destino.trim()) {
      onNotify('Informe origem e destino da viagem.', 'error');
      return;
    }
    if (targetStatus === 'em_viagem') {
      setDispatchKmOpen(true);
      return;
    }
    void executeCreateTrip('aberto');
  };

  const executeCreateTrip = async (targetStatus: 'aberto' | 'em_viagem', kmSaida?: number) => {
    const conflict = findActiveTripForDriver(data.manifestos, motoristaNome);
    if (conflict) {
      onNotify(
        `O motorista ${motoristaNome.trim()} já possui a viagem ${conflict.numero} (${conflict.veiculoPlaca}) em trânsito. Finalize-a antes de criar outra viagem.`,
        'error',
      );
      setDispatchKmOpen(false);
      return;
    }
    setSaving(true);
    try {
      const id = generateDocId('MDF');
      const seqMdf = data.workspace?.proximoManifesto ?? 1001;
      const numero = generateSeqCode('MDF', seqMdf);

      const payload = {
        numero,
        origem: clampStr(origem, 90),
        destino: clampStr(destino, 90),
        veiculoPlaca: clampStr(veiculoPlaca.toUpperCase(), 12),
        motoristaNome: clampStr(motoristaNome, 120),
        ciot: clampStr(ciot, 30),
        dataSaida: clampStr(dataSaida, 20),
        previsaoChegada: clampStr(previsaoChegada, 20),
        ufDescarga: clampStr(ufDescarga.toUpperCase(), 2),
        ...(kmSaida && kmSaida > 0 ? { kmSaida } : {}),
        freteTerceiro: clampNum(freteTerceiro, 10000000),
        minutaIds: selectedIds.slice(0, 50),
        pesoTotalKg: totals.pesoKg,
        volumesTotal: totals.volumes,
        valorCargaTotal: totals.valorNota,
        status: targetStatus,
        ...(targetStatus === 'em_viagem'
          ? { motoristaCiente: false, motoristaCienteEm: '' }
          : {}),
        ...resolveFilialFields(activeFilial, ctxFiliais),
      };

      await createRecord('manifestos', id, uid, payload);
      await bumpWorkspaceCounter(uid, 'proximoManifesto', seqMdf + 1).catch(() => {});

      if (targetStatus === 'em_viagem' && matchedVehicle && kmSaida && kmSaida > 0) {
        await updateRecord('vehicles', matchedVehicle.id, {
          kmAtual: kmSaida,
          status: 'em_viagem',
        }).catch(() => {});
      }

      // Ao despachar em trânsito, atualiza as minutas vinculadas no rastreamento
      if (targetStatus === 'em_viagem' && marcarEmTransito && selectedMinutas.length > 0) {
        for (const m of selectedMinutas) {
          if (m.status === 'emitida' || m.status === 'ocorrencia') {
            await addMinutaEventAndStatus(uid, m.id, 'em_transito', {
              codigo: 'TR',
              titulo: `Embarcado na viagem ${numero}`,
              local: payload.origem,
              detalhe: `Placa ${payload.veiculoPlaca} · Motorista ${payload.motoristaNome}${kmSaida ? ` · Saída: ${kmSaida.toLocaleString('pt-BR')} km` : ''}`,
            }).catch(() => {});
          }
        }
      }

      // Vincula pedidos de coleta selecionados à viagem (placa + motorista)
      let linkedColetasCount = 0;
      if (selectedColetas.length > 0) {
        const nextColetaStatus = targetStatus === 'em_viagem' ? 'em_rota' : 'agendada';
        for (const c of selectedColetas) {
          try {
            await updateRecord('coletas', c.id, {
              motoristaNome: payload.motoristaNome,
              veiculoPlaca: payload.veiculoPlaca,
              status: nextColetaStatus,
            });
            linkedColetasCount += 1;
          } catch {
            // Ignora coleta já finalizada/removida sem abortar a criação da viagem
          }
        }
      }

      setDispatchKmOpen(false);
      setCreatedManifesto({
        id,
        ownerId: uid,
        ...payload,
      });

      const coletaSuffix =
        linkedColetasCount > 0 ? ` · ${linkedColetasCount} coleta(s) vinculada(s)` : '';

      await onRefresh();
      onNotify(
        targetStatus === 'em_viagem'
          ? `Viagem ${numero} em trânsito (${kmSaida?.toLocaleString('pt-BR')} km)${coletaSuffix}. Alerta enviado para ${payload.motoristaNome} (Placa ${payload.veiculoPlaca})!`
          : `Viagem ${numero} salva como montada (Pré-Viagem)${coletaSuffix}!`,
      );
    } catch {
      onNotify('Erro ao criar viagem. Verifique os campos e tente novamente.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto space-y-3">
      <PageHeader
        code="131"
        moduleName="Viagens"
        title="Criar Viagem & Leitura de Documentos"
        description="Digite a placa (Enter ou Tab) para preencher o motorista automaticamente e bipe as minutas/NF-e da viagem."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('130')}
              className={btnSecondaryCls}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Controle de Viagens (#130)
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => requestCreateOrDispatch('em_viagem')}
              className={btnPrimaryCls}
            >
              <Send className="w-3.5 h-3.5" />
              {saving ? 'Salvando...' : 'Criar e Despachar'}
            </button>
          </>
        }
      />

      {createdManifesto && (
        <Panel className="p-4 bg-emerald-50 border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-emerald-950">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm">
                Viagem {createdManifesto.numero} gravada com sucesso!
              </div>
              <div className="text-emerald-800 mt-0.5">
                {createdManifesto.veiculoPlaca} · {createdManifesto.motoristaNome} ·{' '}
                {createdManifesto.minutaIds.length} documento(s) ·{' '}
                {formatKg(createdManifesto.pesoTotalKg)} ·{' '}
                {createdManifesto.status === 'em_viagem' ? 'Em trânsito' : 'Montada (Pré-Viagem)'}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className={btnSecondaryCls}
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir MDF-e
            </button>
            <button
              type="button"
              onClick={() => onNavigate('130')}
              className={btnSecondaryCls}
            >
              Ver em #130
            </button>
            <button
              type="button"
              onClick={resetForm}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Nova Viagem
            </button>
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Esquerda: Dados + Leitor de Documentos */}
        <div className="lg:col-span-8 space-y-3">
          {/* 1. Dados da Viagem & Placa -> Motorista */}
          <Panel className="overflow-hidden">
            <div className="px-3 py-2 bg-[#232E36] text-white text-xs font-bold flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#F26522]" />
                1. Veículo, Motorista e Trecho
              </span>
              <span className="text-[11px] font-normal text-slate-200">
                Digite a placa + Enter ou Tab
              </span>
            </div>

            <div className="p-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                <div className="sm:col-span-4">
                  <Field
                    label="Placa do veículo"
                    required
                    hint="Pressione Enter ou Tab para buscar o motorista"
                  >
                    <input
                      type="text"
                      required
                      maxLength={12}
                      list="viagem-vehicles-datalist"
                      value={veiculoPlaca}
                      onChange={(e) => {
                        setVeiculoPlaca(e.target.value.toUpperCase());
                        if (autoFillInfo) setAutoFillInfo(null);
                      }}
                      onKeyDown={handlePlateKeyDown}
                      onBlur={() => resolveDriverByPlate(veiculoPlaca, false)}
                      placeholder="Ex.: BRA2E19"
                      className={`${inputCls} font-mono font-bold text-sm uppercase py-2`}
                    />
                  </Field>
                </div>

                <div className="sm:col-span-8">
                  <Field label="Motorista" required>
                    <div className="relative">
                      <input
                        ref={driverInputRef}
                        type="text"
                        required
                        maxLength={120}
                        list="viagem-drivers-datalist"
                        value={motoristaNome}
                        onChange={(e) => setMotoristaNome(e.target.value)}
                        placeholder="Preenchido automaticamente pela placa ou selecione aqui"
                        className={`${inputCls} font-semibold text-sm py-2 pr-8`}
                      />
                      {motoristaNome && (
                        <UserCheck className="w-4 h-4 text-emerald-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      )}
                    </div>
                  </Field>
                </div>
              </div>

              {activeTripForSelectedDriver && (
                <div className="px-3 py-2 rounded border bg-red-50 border-red-300 text-red-900 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                  <span>
                    Motorista bloqueado: <strong>{motoristaNome.trim()}</strong> já está na viagem{' '}
                    <strong className="font-mono">{activeTripForSelectedDriver.numero}</strong> (placa{' '}
                    <strong className="font-mono">{activeTripForSelectedDriver.veiculoPlaca}</strong>) em trânsito.
                    Finalize-a antes de criar outra viagem.
                  </span>
                </div>
              )}

              {autoFillInfo && !activeTripForSelectedDriver && (
                <div
                  className={`px-3 py-2 rounded border text-xs font-medium flex items-center gap-2 ${
                    autoFillInfo.tone === 'ok'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  {autoFillInfo.tone === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  )}
                  <span>{autoFillInfo.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-[#E2E8F0]">
                <div className="sm:col-span-5">
                  <Field label="Filial / Cidade Origem" required>
                    <input
                      value={origem}
                      onChange={(e) => setOrigem(e.target.value)}
                      maxLength={90}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-5">
                  <Field label="Filial / Cidade Destino" required>
                    <input
                      value={destino}
                      onChange={(e) => setDestino(e.target.value)}
                      maxLength={90}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="UF Descarga" required>
                    <select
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
                </div>

                <div className="sm:col-span-3">
                  <Field label="Data de saída" required>
                    <input
                      type="date"
                      value={dataSaida}
                      onChange={(e) => setDataSaida(e.target.value)}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="Previsão chegada" required>
                    <input
                      type="date"
                      value={previsaoChegada}
                      onChange={(e) => setPrevisaoChegada(e.target.value)}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="CIOT (opcional)">
                    <input
                      value={ciot}
                      onChange={(e) => setCiot(e.target.value)}
                      maxLength={30}
                      placeholder="Ex.: 8829401122"
                      className={`${inputCls} font-mono`}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="Frete terceiro (R$)">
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
              </div>
            </div>

            <datalist id="viagem-vehicles-datalist">
              {data.vehicles.map((v) => (
                <option key={v.id} value={v.placa}>
                  {v.modelo} ({v.tipoVeiculo})
                </option>
              ))}
            </datalist>
            <datalist id="viagem-drivers-datalist">
              {data.drivers.map((d) => (
                <option key={d.id} value={d.nome} />
              ))}
            </datalist>
          </Panel>

          {/* 2. Leitor / Bipagem de Documentos */}
          <Panel className="overflow-hidden">
            <div className="px-4 py-2.5 bg-[#232E36] text-white text-xs font-bold flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <ScanBarcode className="w-4 h-4 text-[#F26522]" />
                2. Leitura de Documentos da Viagem ({selectedMinutas.length}/50)
              </span>
              <button
                type="button"
                onClick={() => setBatchOpen(true)}
                className="text-[11px] font-semibold text-orange-300 hover:text-white underline cursor-pointer"
              >
                Colar lista em lote
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Seletor de tipo de documento (padrão: Todos) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tipo de documento para leitura">
                  <span className="text-[11px] font-bold text-[#1E293B] mr-1">
                    Tipo de documento:
                  </span>
                  {DOC_READ_FILTERS.map((opt) => {
                    const active = docTypeFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setDocTypeFilter(opt.id);
                          setScanFeedback(null);
                          scanInputRef.current?.focus();
                        }}
                        className={`px-3 py-1 rounded text-xs font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#232E36] text-white border-[#232E36]'
                            : 'bg-white text-slate-800 border-[#94A3B8] hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {docTypeFilter !== 'todos' && (
                  <span className="text-[11px] font-semibold text-[#C2410C]">
                    Aceita apenas {DOC_READ_FILTERS.find((f) => f.id === docTypeFilter)?.label}
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Barcode className="w-4 h-4 text-[#F26522] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={scanInputRef}
                    type="text"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleScanSubmit();
                      }
                    }}
                    placeholder={
                      docTypeFilter === 'minuta'
                        ? 'Bipe ou digite apenas MINUTA (MIN-...) + Enter'
                        : docTypeFilter === 'cte'
                          ? 'Bipe apenas CT-e (chave 44 dígitos Modelo 57 ou CTE-...) + Enter'
                          : docTypeFilter === 'nfe'
                            ? 'Bipe apenas NF-e (número ou chave 44 dígitos Modelo 55) + Enter'
                            : 'Bipe Minuta, CT-e (44 díg.), NF-e ou AWB + Enter'
                    }
                    className={`${inputCls} pl-9 py-2.5 text-sm font-mono font-semibold`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleScanSubmit()}
                  className={`${btnPrimaryCls} px-4 py-2.5 text-xs font-bold shrink-0`}
                >
                  <ScanBarcode className="w-4 h-4" />
                  Ler / Adicionar
                </button>
                <button
                  type="button"
                  onClick={() => setCameraScannerOpen(true)}
                  title="Abrir leitor de código de barras pela câmera"
                  className={`${btnSecondaryCls} px-3.5 py-2.5 text-xs font-bold shrink-0 border-[#1565C0]/60 text-[#1565C0] hover:bg-blue-50`}
                >
                  <Camera className="w-4 h-4" />
                  Câmera
                </button>
                <button
                  type="button"
                  onClick={() => setColetaPickerOpen(true)}
                  title="Pesquisar apenas pedidos de coleta para incluir nesta viagem"
                  className={`${btnSecondaryCls} px-4 py-2.5 text-xs font-bold shrink-0 border-[#F26522] text-[#C2410C] hover:bg-orange-50`}
                >
                  <Search className="w-4 h-4 text-[#F26522]" />
                  Buscar Coletas
                  {selectedColetas.length > 0 ? ` (${selectedColetas.length})` : ''}
                </button>
              </div>

              {scanFeedback && (
                <div
                  className={`px-3 py-2 rounded border text-xs font-medium flex items-center justify-between gap-2 ${
                    scanFeedback.tone === 'ok'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : scanFeedback.tone === 'warn'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-red-50 border-red-300 text-red-800'
                  }`}
                >
                  <span>{scanFeedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setScanFeedback(null)}
                    className="opacity-70 hover:opacity-100 cursor-pointer"
                    aria-label="Fechar aviso"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Tabela de documentos já lidos */}
              <div className="border border-[#CBD5E1] rounded overflow-hidden">
                <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between text-xs font-bold text-[#1E293B]">
                  <span>Documentos embarcando nesta viagem ({selectedMinutas.length})</span>
                  {selectedMinutas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      Limpar lista
                    </button>
                  )}
                </div>

                {selectedMinutas.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-700">
                    Nenhum documento lido ainda. Bipe no campo acima ou selecione na lista abaixo.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#EEF3F8] text-[#1E293B] border-b border-[#CBD5E1] text-[11px] font-semibold">
                          <th className="py-2 px-3">Minuta</th>
                          <th className="py-2 px-3">NF-e / AWB</th>
                          <th className="py-2 px-3">Destinatário / Trecho</th>
                          <th className="py-2 px-3 text-right">Vol / Peso</th>
                          <th className="py-2 px-3 text-right">Valor NF</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-2 text-center">Remover</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {selectedMinutas.map((m) => {
                          const docRef = m.modal === 'aereo' && m.awb ? m.awb : m.numeroNfe;
                          return (
                            <tr key={m.id} className="hover:bg-[#FFF7F3]">
                              <td className="py-2 px-3 font-mono font-bold text-[#1565C0] whitespace-nowrap">
                                {m.numero}
                              </td>
                              <td
                                title={docRef}
                                className="py-2 px-3 font-mono text-slate-800 max-w-[140px]"
                              >
                                <div className="truncate">{docRef || '—'}</div>
                              </td>
                              <td className="py-2 px-3 max-w-[220px]">
                                <div className="font-semibold text-[#111827] truncate" title={m.destinatario}>
                                  {m.destinatario}
                                </div>
                                <div className="text-[11px] text-slate-700 truncate" title={`${m.origem} → ${m.destino}`}>
                                  {m.origem} → {m.destino}
                                </div>
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-[#111827] whitespace-nowrap">
                                {m.volumes} vol · {formatKg(m.pesoKg)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#111827] whitespace-nowrap">
                                {formatBRL(m.valorNota)}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${statusBadgeCls(m.status)}`}
                                >
                                  {MINUTA_STATUS_META[m.status].label}
                                </span>
                              </td>
                              <td className="py-2 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedIds((prev) => prev.filter((id) => id !== m.id))
                                  }
                                  title="Remover da viagem"
                                  className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Pedidos de Coleta selecionados para esta viagem */}
              {selectedColetas.length > 0 && (
                <div className="border border-orange-300 bg-orange-50/40 rounded overflow-hidden">
                  <div className="px-3 py-2 bg-orange-50 border-b border-orange-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#C2410C] inline-flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-[#F26522]" />
                      Pedidos de Coleta incluídos na viagem ({selectedColetas.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setColetaPickerOpen(true)}
                      className="text-[11px] font-bold text-[#1565C0] hover:underline cursor-pointer"
                    >
                      + Adicionar coleta
                    </button>
                  </div>
                  <div className="divide-y divide-orange-200/70">
                    {selectedColetas.map((c) => (
                      <div
                        key={c.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white/80"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#1565C0]">{c.numero}</span>
                            <span className="px-1.5 py-0.5 rounded border border-orange-300 bg-orange-50 text-[#C2410C] text-[10px] font-bold">
                              {COLETA_STATUS_META[c.status].label}
                            </span>
                            <span className="text-[11px] font-mono text-slate-600">
                              {formatDateBR(c.dataColeta)} · {c.volumes} vol · {formatKg(c.pesoKg)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-800 truncate">
                            <span className="font-semibold">{c.solicitante}</span> · {c.endereco} —{' '}
                            {c.cidadeUf}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedColetaIds((prev) => prev.filter((id) => id !== c.id))
                          }
                          title="Remover coleta da viagem"
                          className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Seleção rápida de minutas disponíveis */}
              <div className="border border-[#CBD5E1] rounded overflow-hidden">
                <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#CBD5E1] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1E293B]">
                      Documentos disponíveis p/ embarque ({filteredAvailable.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-600 absolute left-2 top-1/2 -translate-y-1/2" />
                        <input
                          value={docSearch}
                          onChange={(e) => setDocSearch(e.target.value)}
                          placeholder="Filtrar rota, NF-e..."
                          className="pl-7 pr-2 py-1 text-xs border border-[#94A3B8] rounded bg-white text-[#111827] placeholder:text-slate-600 w-40 focus:outline-none focus:border-[#F26522]"
                        />
                      </div>
                      {filteredAvailable.length > 0 && (
                        <button
                          type="button"
                          onClick={handleAddAllFiltered}
                          className="px-2.5 py-1 text-[11px] font-bold text-[#1565C0] border border-[#1565C0]/40 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer whitespace-nowrap"
                        >
                          + Adicionar todos
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E2E8F0] text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[#334155]">Emissão:</span>
                      <input
                        type="date"
                        value={docDateFrom}
                        max={docDateTo || undefined}
                        onChange={(e) => setDocDateFrom(e.target.value)}
                        aria-label="Data inicial de emissão"
                        className="h-[24px] px-1.5 border border-[#94A3B8] rounded bg-white text-[11px] font-mono text-[#111827]"
                      />
                      <span className="text-slate-600">até</span>
                      <input
                        type="date"
                        value={docDateTo}
                        onChange={(e) => setDocDateTo(e.target.value)}
                        aria-label="Data final de emissão"
                        className="h-[24px] px-1.5 border border-[#94A3B8] rounded bg-white text-[11px] font-mono text-[#111827]"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      {[
                        { label: 'Hoje', from: today, to: today },
                        { label: '7d', from: subtractDaysISO(7), to: today },
                        { label: '30d', from: subtractDaysISO(30), to: today },
                        { label: 'Todas', from: '', to: '' },
                      ].map((p) => {
                        const active = docDateFrom === p.from && docDateTo === p.to;
                        return (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setDocDateFrom(p.from);
                              setDocDateTo(p.to);
                            }}
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                              active
                                ? 'bg-[#232E36] text-white border-[#232E36]'
                                : 'bg-white text-[#1E3246] border-[#94A3B8] hover:bg-slate-100'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {filteredAvailable.length === 0 ? (
                  <div className="p-4 text-xs text-slate-700 text-center">
                    {availableMinutas.length === 0
                      ? 'Nenhuma minuta pendente disponível. Você ainda pode abrir uma viagem vazia ou emitir minutas em #001.'
                      : 'Nenhum documento encontrado no período/filtro selecionado.'}
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto brudam-scroll divide-y divide-[#E2E8F0]">
                    {filteredAvailable.map((m) => {
                      const emDate = timestampToISODate(m.createdAt, '');
                      return (
                      <div
                        key={m.id}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs hover:bg-slate-50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#1565C0]">{m.numero}</span>
                            <span className="font-mono text-[11px] text-slate-700 truncate max-w-[140px]">
                              NF {m.numeroNfe}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${statusBadgeCls(m.status)}`}
                            >
                              {MINUTA_STATUS_META[m.status].label}
                            </span>
                            {emDate && (
                              <span className="font-mono text-[10px] text-slate-500">
                                Emissão {formatDateBR(emDate)}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-700 truncate mt-0.5">
                            {m.destinatario} · {m.origem} → {m.destino}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono text-slate-800 text-[11px] hidden sm:inline">
                            {m.volumes} vol · {formatKg(m.pesoKg)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const res = addMinutaById(m);
                              if (res === 'added') {
                                setScanFeedback({
                                  tone: 'ok',
                                  text: `${m.numero} adicionada à viagem.`,
                                });
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-[#232E36] hover:bg-[#F26522] text-white text-[11px] font-bold cursor-pointer transition-colors"
                          >
                            + Embarcar
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </Panel>
        </div>

        {/* Direita: Resumo fixo da viagem */}
        <div className="lg:col-span-4 lg:sticky lg:top-[136px] space-y-3">
          <Panel className="overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-[#232E36] text-white text-xs font-bold flex items-center justify-between">
              <span>Resumo da Viagem</span>
              <span className="font-mono text-[#F26522]">
                {veiculoPlaca ? veiculoPlaca.toUpperCase() : 'SEM PLACA'}
              </span>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded p-3 space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-700 font-medium">Motorista:</span>
                  <span className="font-bold text-[#111827] truncate max-w-[180px]" title={motoristaNome}>
                    {motoristaNome || 'Não informado'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-700 font-medium">Rota:</span>
                  <span className="font-semibold text-[#111827] truncate max-w-[180px]">
                    {origem} → {destino} ({ufDescarga})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-700 font-medium">Saída / Prev.:</span>
                  <span className="font-mono text-[#111827]">
                    {formatDateBR(dataSaida)} / {formatDateBR(previsaoChegada)}
                  </span>
                </div>
              </div>

              {matchedVehicle && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-slate-700">
                      Ocupação ({matchedVehicle.tipoVeiculo})
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        overCapacity ? 'text-red-700' : 'text-[#111827]'
                      }`}
                    >
                      {formatKg(totals.pesoKg)} / {formatKg(matchedVehicle.capacidadeKg)} ({capacityPct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        overCapacity
                          ? 'bg-red-600'
                          : capacityPct >= 80
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                      style={{ width: `${capacityPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5 pt-2 border-t border-[#CBD5E1]">
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">Documentos lidos</span>
                  <span className="font-mono font-bold text-[#111827]">
                    {selectedMinutas.length} / 50
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">Pedidos de coleta</span>
                  <span className="font-mono font-bold text-[#C2410C]">
                    {selectedColetas.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">Total de volumes</span>
                  <span className="font-mono font-semibold text-[#111827]">
                    {totals.volumes} vol
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">Peso total real</span>
                  <span className="font-mono font-semibold text-[#111827]">
                    {formatKg(totals.pesoKg)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">Valor da carga (NF-e)</span>
                  <span className="font-mono font-semibold text-[#111827]">
                    {formatBRL(totals.valorNota)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#94A3B8] items-baseline">
                  <span className="text-xs font-bold text-[#111827]">Total de Frete</span>
                  <span className="text-xl font-bold font-mono text-[#F26522]">
                    {formatBRL(totals.valorFrete)}
                  </span>
                </div>
              </div>

              <label className="flex items-start gap-2 text-[11px] text-slate-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={marcarEmTransito}
                  onChange={(e) => setMarcarEmTransito(e.target.checked)}
                  className="mt-0.5 accent-[#F26522]"
                />
                <span>
                  Ao despachar, alterar as minutas embarcadas para{' '}
                  <strong className="text-[#1565C0]">Em trânsito</strong> automaticamente.
                </span>
              </label>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => requestCreateOrDispatch('em_viagem')}
                  className={`${btnPrimaryCls} w-full py-2.5 text-xs font-bold`}
                >
                  <Send className="w-4 h-4" />
                  {saving ? 'Gravando...' : 'Criar e Despachar Viagem'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => requestCreateOrDispatch('aberto')}
                  className={`${btnSecondaryCls} w-full py-2 text-xs font-bold`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  Salvar Montada (Pré-Viagem)
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-full py-1.5 text-[11px] font-semibold text-slate-700 hover:text-[#111827] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Limpar formulário
                </button>
              </div>
            </div>
          </Panel>
        </div>
      </div>

      {/* Leitor de código de barras pela câmera (modo contínuo) */}
      <BarcodeScannerModal
        open={cameraScannerOpen}
        continuous
        title="Bipar Documentos da Viagem"
        subtitle="Leia vários códigos em sequência (Minuta, CT-e, NF-e ou AWB)"
        onScan={(decodedText) => {
          handleScanSubmit(decodedText);
        }}
        onClose={() => setCameraScannerOpen(false)}
      />

      {/* Modal: Colar lista em lote */}
      <ModalShell
        open={batchOpen}
        title="Leitura de Documentos em Lote"
        subtitle="Cole vários números de Minuta, NF-e, Chave 44 dígitos ou AWB (um por linha, vírgula ou ponto e vírgula)"
        onClose={() => setBatchOpen(false)}
        maxWidth="max-w-lg"
      >
        <div className="space-y-3">
          <textarea
            rows={8}
            value={batchText}
            onChange={(e) => setBatchText(e.target.value)}
            placeholder={'MIN-01001\nMIN-01002\n482910\n957-48102934'}
            className={`${inputCls} font-mono text-xs`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBatchOpen(false)}
              className={btnSecondaryCls}
            >
              Cancelar
            </button>
            <button type="button" onClick={handleBatchRead} className={btnPrimaryCls}>
              <ScanBarcode className="w-3.5 h-3.5" />
              Processar lista
            </button>
          </div>
        </div>
      </ModalShell>

      <ManifestoPrintModal
        open={printOpen}
        manifesto={createdManifesto}
        minutas={data.minutas}
        workspace={data.workspace}
        onClose={() => setPrintOpen(false)}
      />

      <TripKmModal
        open={dispatchKmOpen}
        mode="iniciar"
        manifesto={{
          numero: generateSeqCode('MDF', data.workspace?.proximoManifesto ?? 1001),
          veiculoPlaca: veiculoPlaca.toUpperCase(),
          motoristaNome,
          origem,
          destino,
        }}
        vehicle={matchedVehicle}
        busy={saving}
        onClose={() => setDispatchKmOpen(false)}
        onConfirm={(km) => executeCreateTrip('em_viagem', km)}
      />

      <ColetaPickerModal
        open={coletaPickerOpen}
        coletas={data.coletas}
        selectedColetaIds={selectedColetaIds}
        title="Buscar Pedidos de Coleta para a Viagem"
        subtitle="Pesquise e selecione apenas pedidos de coleta em aberto para incluir nesta viagem"
        onClose={() => setColetaPickerOpen(false)}
        onSelect={(coleta) => {
          setSelectedColetaIds((prev) =>
            prev.includes(coleta.id) ? prev : [...prev, coleta.id],
          );
          onNotify(`Pedido de coleta ${coleta.numero} selecionado para a viagem.`);
        }}
      />
    </div>
  );
}
