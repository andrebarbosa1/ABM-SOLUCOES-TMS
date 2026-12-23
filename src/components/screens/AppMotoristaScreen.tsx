import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eraser,
  Fuel,
  Home,
  LocateFixed,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Package,
  Phone,
  QrCode,
  RefreshCw,
  RotateCcw,
  Route,
  ScanBarcode,
  ShieldAlert,
  Truck,
  UserCheck,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import {
  Coleta,
  Manifesto,
  Minuta,
  TmsDataState,
} from '../../lib/types';
import {
  addDaysISO,
  clampNum,
  clampStr,
  COLETA_STATUS_META,
  formatBRL,
  formatDateBR,
  formatIsoDateTimeBR,
  formatKg,
  generateDocId,
  generateSeqCode,
  getCanhotoPreviewLocal,
  getSignaturePreviewLocal,
  MANIFESTO_STATUS_META,
  MINUTA_STATUS_META,
  OCORRENCIA_CODIGOS,
  saveCanhotoPreviewLocal,
  saveSignaturePreviewLocal,
  todayISO,
} from '../../lib/tmsUtils';
import { addMinutaEventAndStatus, createRecord, loadAllTmsData, updateRecord } from '../../lib/tmsService';
import { TripDocumentsModal } from '../TripDocumentsModal';
import { DriverAppShareCard, DriverAppShareModal } from '../DriverAppShareCard';
import { PWAInstallButton } from '../PWAInstallButton';
import { btnPrimaryCls, btnSecondaryCls, inputCls, PageHeader, Panel } from '../UiPrimitives';

type DriverTab = 'inicio' | 'coletas' | 'entregas' | 'viagem' | 'despesas';
type ExpenseMode = 'abastecimento' | 'despesa';

/**
 * Canvas de Assinatura Digital com suporte real a mouse e toque (touch / pointer)
 */
function SignaturePad({
  onChange,
}: {
  onChange: (dataUrl: string | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    if (!hasStroke) setHasStroke(true);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      onChange(canvas.toDataURL('image/png'));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    onChange(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[#334155]">
          Assinatura digital do recebedor
        </span>
        <button
          type="button"
          onClick={clear}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
        >
          <Eraser className="w-3 h-3" />
          Limpar
        </button>
      </div>
      <div className="relative border-2 border-dashed border-[#94A3B8] rounded bg-white overflow-hidden">
        <canvas
          ref={canvasRef}
          width={560}
          height={150}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-[115px] touch-none cursor-crosshair block"
        />
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-slate-400">
            Assine aqui com o dedo ou mouse
          </div>
        )}
      </div>
    </div>
  );
}

function mapsUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function normalizeText(raw?: string): string {
  return (raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizePlate(raw?: string): string {
  return (raw ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

function platesMatchLoose(a?: string, b?: string): boolean {
  const na = normalizePlate(a);
  const nb = normalizePlate(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length !== nb.length) return false;
  // Tolera confusão comum entre letra "O" e dígito "0" / "I" e "1" na digitação da placa
  const fold = (s: string) => s.replace(/O/g, '0').replace(/I/g, '1');
  return fold(na) === fold(nb);
}

function loadBoundDriverLocal(uid: string): string {
  try {
    return localStorage.getItem(`brudam_app_driver_${uid}`) ?? '';
  } catch {
    return '';
  }
}

function loadBoundPlateLocal(uid: string): string {
  try {
    return normalizePlate(localStorage.getItem(`brudam_app_plate_${uid}`) ?? '');
  } catch {
    return '';
  }
}

function saveDeviceBindingLocal(uid: string, driverName: string, plate: string) {
  try {
    if (driverName) localStorage.setItem(`brudam_app_driver_${uid}`, driverName);
    else localStorage.removeItem(`brudam_app_driver_${uid}`);
    if (plate) localStorage.setItem(`brudam_app_plate_${uid}`, normalizePlate(plate));
    else localStorage.removeItem(`brudam_app_plate_${uid}`);
  } catch {
    // ignore storage failure
  }
}

export function AppMotoristaScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  isFavorite,
  onToggleFavorite,
  fullscreen,
  onToggleFullscreen,
  standalone = false,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
  standalone?: boolean;
}) {
  const [tab, setTab] = useState<DriverTab>('inicio');
  const [boundDriver, setBoundDriver] = useState<string>(() => loadBoundDriverLocal(uid));
  const [boundPlate, setBoundPlate] = useState<string>(() => loadBoundPlateLocal(uid));
  const [plateInput, setPlateInput] = useState('');
  const [activationError, setActivationError] = useState('');
  const [activatingPlate, setActivatingPlate] = useState(false);
  const [refreshingTrips, setRefreshingTrips] = useState(false);
  const [testingActivation, setTestingActivation] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [scanQuery, setScanQuery] = useState('');
  const [deliveryFilter, setDeliveryFilter] = useState<'pendentes' | 'entregues' | 'todas'>('pendentes');
  const [ackingTripId, setAckingTripId] = useState<string | null>(null);

  // POD (Baixa de Entrega) modal state
  const [podMinuta, setPodMinuta] = useState<Minuta | null>(null);
  const [recebedorNome, setRecebedorNome] = useState('');
  const [recebedorDoc, setRecebedorDoc] = useState('');
  const [podObs, setPodObs] = useState('');
  const [podPhotoName, setPodPhotoName] = useState('');
  const [podPhotoUrl, setPodPhotoUrl] = useState<string | null>(null);
  const [podSigUrl, setPodSigUrl] = useState<string | null>(null);
  const [gpsText, setGpsText] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [savingPod, setSavingPod] = useState(false);

  // Occurrence modal state
  const [occMinuta, setOccMinuta] = useState<Minuta | null>(null);
  const [occCodigo, setOccCodigo] = useState<string>(OCORRENCIA_CODIGOS[1].codigo);
  const [occDescricao, setOccDescricao] = useState('');
  const [occGps, setOccGps] = useState('');
  const [savingOcc, setSavingOcc] = useState(false);

  // Despesas rápidas na rota
  const [expenseMode, setExpenseMode] = useState<ExpenseMode>('abastecimento');
  const [expCombustivel, setExpCombustivel] = useState<'Diesel S10' | 'Diesel S500' | 'Arla 32' | 'Gasolina' | 'Etanol'>('Diesel S10');
  const [expLitros, setExpLitros] = useState('150');
  const [expValor, setExpValor] = useState('900');
  const [expKm, setExpKm] = useState('0');
  const [expPosto, setExpPosto] = useState('');
  const [expTipo, setExpTipo] = useState<'Pedágio' | 'Manutenção' | 'Pneus' | 'Corretiva' | 'Preventiva'>('Pedágio');
  const [expDesc, setExpDesc] = useState('');
  const [expGerarPagar, setExpGerarPagar] = useState(true);
  const [savingExp, setSavingExp] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [docsManifestoId, setDocsManifestoId] = useState<string | null>(null);
  const docsManifesto = docsManifestoId
    ? data.manifestos.find((m) => m.id === docsManifestoId) ?? null
    : null;

  // Lista única de motoristas (cadastro #450 + vinculados em manifestos em trânsito)
  const availableDriverNames = useMemo(() => {
    const names = new Map<string, string>();
    data.drivers.forEach((d) => {
      if (d.nome.trim()) names.set(normalizeText(d.nome), d.nome.trim());
    });
    data.manifestos.forEach((m) => {
      if (m.motoristaNome.trim() && !names.has(normalizeText(m.motoristaNome))) {
        names.set(normalizeText(m.motoristaNome), m.motoristaNome.trim());
      }
    });
    return Array.from(names.values());
  }, [data.drivers, data.manifestos]);

  // Em modo desktop (central), auto-seleciona um motorista para pré-visualização;
  // em modo standalone (?app=motorista), o motorista OBRIGATORIAMENTE insere a placa no primeiro acesso.
  useEffect(() => {
    if (standalone || testingActivation) return;
    if (boundDriver && availableDriverNames.some((n) => normalizeText(n) === normalizeText(boundDriver))) {
      return;
    }
    const activeTrip = data.manifestos.find((m) => m.status === 'em_viagem' && m.motoristaNome.trim());
    const fallback = activeTrip?.motoristaNome || availableDriverNames[0] || '';
    if (fallback) {
      setBoundDriver(fallback);
    }
  }, [standalone, testingActivation, boundDriver, availableDriverNames, data.manifestos]);

  const needsPlateActivation = (standalone && !boundPlate) || testingActivation;

  const handleActivateByPlate = async (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizePlate(plateInput);
    setActivationError('');
    if (norm.length < 7) {
      setActivationError('Informe uma placa válida (ex.: BRA2E19 ou ANE0781).');
      return;
    }

    const findInSource = (src: TmsDataState) => {
      const findPlateVehicle = (exact: boolean) =>
        src.vehicles.find((v) =>
          exact ? normalizePlate(v.placa) === norm : platesMatchLoose(v.placa, norm),
        );
      const findPlateTrips = (exact: boolean) =>
        src.manifestos.filter(
          (m) =>
            m.status !== 'cancelado' &&
            (exact ? normalizePlate(m.veiculoPlaca) === norm : platesMatchLoose(m.veiculoPlaca, norm)),
        );
      const findPlateColetas = (exact: boolean) =>
        src.coletas.filter(
          (c) =>
            c.status !== 'cancelada' &&
            (exact ? normalizePlate(c.veiculoPlaca) === norm : platesMatchLoose(c.veiculoPlaca, norm)),
        );

      const vExact = findPlateVehicle(true);
      const tExact = findPlateTrips(true);
      const cExact = findPlateColetas(true);
      if (vExact || tExact.length > 0 || cExact.length > 0) {
        return { vehicleMatch: vExact, plateTrips: tExact, plateColetas: cExact };
      }
      return {
        vehicleMatch: findPlateVehicle(false),
        plateTrips: findPlateTrips(false),
        plateColetas: findPlateColetas(false),
      };
    };

    setActivatingPlate(true);
    try {
      let match = findInSource(data);

      // Sempre reconsulta o Firestore se não encontrar em memória (evita lista desatualizada ou recém-cadastrada)
      if (!match.vehicleMatch && match.plateTrips.length === 0 && match.plateColetas.length === 0) {
        const fresh = await loadAllTmsData(uid);
        match = findInSource(fresh);
        void onRefresh();
      }

      const { vehicleMatch, plateTrips, plateColetas } = match;

      if (!vehicleMatch && plateTrips.length === 0 && plateColetas.length === 0) {
        setActivationError(
          `Placa ${norm} não encontrada no sistema. Verifique o cadastro de veículos (#437) com a central.`,
        );
        return;
      }

      // Prioriza viagem em trânsito (aguardando ciente primeiro), depois última viagem, depois última coleta
      const activeTrip =
        plateTrips.find((m) => m.status === 'em_viagem' && !m.motoristaCiente && m.motoristaNome.trim()) ??
        plateTrips.find((m) => m.status === 'em_viagem' && m.motoristaNome.trim()) ??
        plateTrips.find((m) => m.motoristaNome.trim());
      const coletaWithDriver = plateColetas.find((c) => c.motoristaNome?.trim());
      const resolvedDriver = (activeTrip?.motoristaNome || coletaWithDriver?.motoristaNome || '').trim();

      const canonicalPlate = normalizePlate(
        vehicleMatch?.placa || activeTrip?.veiculoPlaca || coletaWithDriver?.veiculoPlaca || norm,
      );
      setBoundPlate(canonicalPlate);
      setBoundDriver(resolvedDriver);
      setTestingActivation(false);
      setPlateInput('');
      setTab('inicio');
      saveDeviceBindingLocal(uid, resolvedDriver, canonicalPlate);

      if (resolvedDriver) {
        onNotify(`App ativado e bloqueado para ${resolvedDriver} · Placa ${canonicalPlate}!`);
      } else {
        onNotify(
          `Placa ${canonicalPlate}${vehicleMatch?.modelo ? ` (${vehicleMatch.modelo})` : ''} vinculada! Aguardando a central colocar uma viagem em trânsito.`,
        );
      }
    } catch {
      setActivationError('Erro ao consultar o servidor. Verifique sua conexão e tente novamente.');
    } finally {
      setActivatingPlate(false);
    }
  };

  const handleManualRefreshTrips = async () => {
    setRefreshingTrips(true);
    try {
      await onRefresh();
      onNotify('Viagens atualizadas.');
    } finally {
      setRefreshingTrips(false);
    }
  };

  const selectDeviceDriverFromCentral = (driverName: string) => {
    const trip = data.manifestos.find(
      (m) => m.status === 'em_viagem' && normalizeText(m.motoristaNome) === normalizeText(driverName),
    );
    const nextPlate = normalizePlate(trip?.veiculoPlaca ?? '');
    setBoundDriver(driverName);
    setBoundPlate(nextPlate);
    setTestingActivation(false);
    setActivationError('');
    setDocsManifestoId(null);
    setTab('inicio');
    saveDeviceBindingLocal(uid, driverName, nextPlate);
  };

  const resetActivationFromCentral = () => {
    setBoundPlate('');
    setPlateInput('');
    setActivationError('');
    setTestingActivation(true);
    saveDeviceBindingLocal(uid, '', '');
  };

  // Manifestos SOMENTE do motorista e placa vinculados ao dispositivo
  const driverManifestos = useMemo(() => {
    if (!boundDriver && !boundPlate) return [];
    const targetDriver = normalizeText(boundDriver);
    const targetPlate = normalizePlate(boundPlate);
    return data.manifestos.filter((m) => {
      const mDriver = normalizeText(m.motoristaNome);
      const mPlate = normalizePlate(m.veiculoPlaca);
      if (targetPlate) {
        return platesMatchLoose(mPlate, targetPlate) && (!targetDriver || mDriver === targetDriver);
      }
      return targetDriver ? mDriver === targetDriver : false;
    });
  }, [data.manifestos, boundDriver, boundPlate]);

  // Viagem EM TRÂNSITO vinculada ao motorista/placa (prioriza uma aguardando CIENTE)
  const viagemEmTransito = useMemo(() => {
    const inTransit = driverManifestos.filter((m) => m.status === 'em_viagem');
    return inTransit.find((m) => !m.motoristaCiente) ?? inTransit[0] ?? null;
  }, [driverManifestos]);

  // Nome travado do motorista (resolve automaticamente da viagem caso tenha ativado pela placa antes do despacho)
  const selectedDriver = boundDriver || viagemEmTransito?.motoristaNome || driverManifestos[0]?.motoristaNome || '';
  const activeDriverObj =
    data.drivers.find((d) => normalizeText(d.nome) === normalizeText(selectedDriver)) ?? null;

  const pendingAckTrip = viagemEmTransito && !viagemEmTransito.motoristaCiente ? viagemEmTransito : null;
  const isRouteUnlocked = Boolean(viagemEmTransito && viagemEmTransito.motoristaCiente);

  // Placa SEMPRE travada pela ativação/viagem vinculada — nunca editável pelo motorista
  const selectedPlate = useMemo(() => {
    if (boundPlate) return boundPlate.toUpperCase();
    if (viagemEmTransito?.veiculoPlaca) return viagemEmTransito.veiculoPlaca.toUpperCase();
    const lastTrip = driverManifestos[0];
    if (lastTrip?.veiculoPlaca) return lastTrip.veiculoPlaca.toUpperCase();
    const drvNorm = normalizeText(selectedDriver);
    const lastCol = data.coletas.find(
      (c) => drvNorm && normalizeText(c.motoristaNome) === drvNorm && c.veiculoPlaca,
    );
    return lastCol?.veiculoPlaca ? lastCol.veiculoPlaca.toUpperCase() : '';
  }, [boundPlate, viagemEmTransito, driverManifestos, data.coletas, selectedDriver]);

  useEffect(() => {
    if (!selectedPlate) return;
    const v = data.vehicles.find(
      (item) => normalizePlate(item.placa) === normalizePlate(selectedPlate),
    );
    if (v) setExpKm(String(v.kmAtual ?? 0));
  }, [data.vehicles, selectedPlate]);

  // Coletas do dia SOMENTE após CIENTE na viagem em trânsito da placa vinculada
  const driverColetas = useMemo(() => {
    if (!isRouteUnlocked || !viagemEmTransito) return [];
    const drvNorm = normalizeText(viagemEmTransito.motoristaNome);
    const plateNorm = normalizePlate(viagemEmTransito.veiculoPlaca);
    const today = todayISO();
    return data.coletas.filter((c) => {
      if (c.status === 'cancelada') return false;
      const cDrv = normalizeText(c.motoristaNome);
      const cPlate = normalizePlate(c.veiculoPlaca);
      if (cDrv && cDrv === drvNorm) return true;
      if (cPlate && cPlate === plateNorm) return true;
      // Coleta do dia sem motorista/placa definida ainda pode ser exibida após o motorista dar ciente
      if (!cDrv && !cPlate && c.dataColeta === today) return true;
      return false;
    });
  }, [data.coletas, isRouteUnlocked, viagemEmTransito]);

  // Entregas do dia SOMENTE da viagem em trânsito após o motorista dar CIENTE
  const deliveriesBase = useMemo(() => {
    if (!isRouteUnlocked || !viagemEmTransito) return [];
    const idSet = new Set(viagemEmTransito.minutaIds);
    return data.minutas.filter((m) => idSet.has(m.id));
  }, [data.minutas, isRouteUnlocked, viagemEmTransito]);

  const visibleDeliveries = useMemo(() => {
    const q = scanQuery.trim().toLowerCase();
    return deliveriesBase.filter((m) => {
      if (m.status === 'cancelada') return false;
      if (deliveryFilter === 'pendentes' && m.status === 'entregue') return false;
      if (deliveryFilter === 'entregues' && m.status !== 'entregue') return false;
      if (!q) return true;
      return `${m.numero} ${m.numeroNfe} ${m.awb ?? ''} ${m.destinatario} ${m.destino}`
        .toLowerCase()
        .includes(q);
    });
  }, [deliveriesBase, scanQuery, deliveryFilter]);

  const coletasPendentes = driverColetas.filter(
    (c) => c.status === 'pendente' || c.status === 'agendada' || c.status === 'em_rota',
  );
  const coletasFeitas = driverColetas.filter((c) => c.status === 'coletada');
  const entregasPendentes = deliveriesBase.filter(
    (m) => m.status !== 'entregue' && m.status !== 'cancelada',
  );
  const entregasFeitas = deliveriesBase.filter((m) => m.status === 'entregue');
  const viagemAtiva = isRouteUnlocked ? viagemEmTransito : null;

  const pctEntregas =
    entregasFeitas.length + entregasPendentes.length > 0
      ? Math.round((entregasFeitas.length / (entregasFeitas.length + entregasPendentes.length)) * 100)
      : 0;
  const pctColetas =
    coletasFeitas.length + coletasPendentes.length > 0
      ? Math.round((coletasFeitas.length / (coletasFeitas.length + coletasPendentes.length)) * 100)
      : 0;

  const handleConfirmCiente = async (trip: Manifesto) => {
    setAckingTripId(trip.id);
    try {
      const nowIso = new Date().toISOString();
      await updateRecord('manifestos', trip.id, {
        motoristaCiente: true,
        motoristaCienteEm: nowIso,
      });
      await onRefresh();
      onNotify(
        `CIENTE registrado na viagem ${trip.numero} (Placa ${trip.veiculoPlaca}). Entregas e coletas liberadas!`,
      );
    } catch {
      onNotify('Erro ao registrar CIENTE da viagem. Tente novamente.', 'error');
    } finally {
      setAckingTripId(null);
    }
  };

  const captureGps = (target: 'pod' | 'occ') => {
    if (!navigator.geolocation) {
      onNotify('Geolocalização não suportada neste navegador.', 'error');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
        if (target === 'pod') setGpsText(coords);
        else setOccGps(coords);
        setGpsLoading(false);
        onNotify(`GPS capturado: ${coords}`);
      },
      () => {
        setGpsLoading(false);
        onNotify('Não foi possível obter o GPS (verifique a permissão de localização).', 'error');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      onNotify('Imagem acima de 1,2 MB. Tire/escolha uma foto mais leve.', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPodPhotoUrl(reader.result);
        setPodPhotoName(file.name.slice(0, 120));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openPodModal = (m: Minuta) => {
    setPodMinuta(m);
    setRecebedorNome(m.recebedorNome ?? '');
    setRecebedorDoc(m.recebedorDoc ?? '');
    setPodObs('');
    setPodPhotoName(m.comprovanteNome ?? '');
    setPodPhotoUrl(getCanhotoPreviewLocal(m.id));
    setPodSigUrl(getSignaturePreviewLocal(m.id));
    setGpsText('');
  };

  const handleConfirmPod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podMinuta) return;
    if (podMinuta.status === 'entregue') {
      onNotify('Esta entrega já foi baixada anteriormente.', 'error');
      setPodMinuta(null);
      await onRefresh();
      return;
    }
    if (!recebedorNome.trim()) {
      onNotify('Informe o nome de quem recebeu a carga.', 'error');
      return;
    }
    setSavingPod(true);
    try {
      const today = todayISO();
      const gpsSuffix = gpsText ? ` · GPS: ${gpsText}` : '';
      const obsSuffix = podObs.trim() ? ` · ${podObs.trim()}` : '';
      const sigSuffix = podSigUrl ? ' · Assinado digitalmente' : '';
      const targetOwnerId = podMinuta.ownerId || uid;
      await addMinutaEventAndStatus(
        targetOwnerId,
        podMinuta.id,
        'entregue',
        {
          codigo: '01',
          titulo: 'Entrega confirmada (App Motorista)',
          local: podMinuta.destino,
          detalhe: `Recebido por ${recebedorNome.trim()}${recebedorDoc.trim() ? ` (${recebedorDoc.trim()})` : ''}${sigSuffix}${gpsSuffix}${obsSuffix}`,
        },
        {
          recebedorNome: recebedorNome.trim(),
          recebedorDoc: recebedorDoc.trim(),
          dataEntrega: today,
          comprovanteNome: podPhotoName || (podSigUrl ? 'assinatura-digital.png' : ''),
        },
      );
      if (podPhotoUrl) saveCanhotoPreviewLocal(podMinuta.id, podPhotoUrl);
      if (podSigUrl) saveSignaturePreviewLocal(podMinuta.id, podSigUrl);
      setPodMinuta(null);
      await onRefresh();
      onNotify(`Entrega ${podMinuta.numero} baixada com sucesso!`);
    } catch (err) {
      console.error('Erro ao baixar entrega (POD):', err);
      const raw = err instanceof Error ? err.message : String(err);
      let stepLabel = '';
      try {
        const parsed = JSON.parse(raw) as { path?: string; operationType?: string; error?: string };
        if (parsed.path?.includes('/eventos/')) {
          stepLabel = ' [evento]';
        } else if (parsed.path?.startsWith('minutas/')) {
          stepLabel = ' [minuta]';
        }
      } catch {
        // non-JSON error
      }
      let detailMsg = `Erro ao baixar entrega${stepLabel}. Tente novamente.`;
      if (raw.toLowerCase().includes('permission') || raw.includes('PERMISSION_DENIED')) {
        detailMsg = `Sem permissão para baixar esta entrega${stepLabel}. Verifique seu acesso com a central.`;
      } else if (raw.toLowerCase().includes('not-found') || raw.includes('NOT_FOUND')) {
        detailMsg = 'Documento não encontrado no servidor. Atualize a lista de viagens.';
      } else if (raw.toLowerCase().includes('offline') || raw.toLowerCase().includes('network')) {
        detailMsg = 'Sem conexão com a internet. Tente novamente ao recuperar o sinal.';
      } else if (raw.toLowerCase().includes('quota')) {
        detailMsg = 'Limite diário do banco atingido. Avise o administrador da central.';
      }
      onNotify(detailMsg, 'error');
    } finally {
      setSavingPod(false);
    }
  };

  const handleStartDelivery = async (m: Minuta) => {
    if (m.status === 'entregue') {
      onNotify('Documento entregue é protegido. Somente equipe autorizada pode alterar.', 'error');
      return;
    }
    setBusyId(m.id);
    try {
      await addMinutaEventAndStatus(uid, m.id, 'saiu_entrega', {
        codigo: 'TR',
        titulo: 'Saiu para entrega (App Motorista)',
        local: m.destino,
        detalhe: `${selectedDriver || 'Motorista'}${selectedPlate ? ` · Placa ${selectedPlate}` : ''} em rota de entrega.`,
      });
      await onRefresh();
      onNotify(`${m.numero} marcada como "Saiu p/ entrega".`);
    } catch {
      onNotify('Erro ao atualizar entrega.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmOcc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!occMinuta) return;
    if (occMinuta.status === 'entregue') {
      onNotify('Documento entregue é protegido. Somente equipe autorizada pode registrar ocorrência.', 'error');
      setOccMinuta(null);
      return;
    }
    const item = OCORRENCIA_CODIGOS.find((o) => o.codigo === occCodigo) ?? OCORRENCIA_CODIGOS[1];
    setSavingOcc(true);
    try {
      const gpsInfo = occGps ? ` (GPS: ${occGps})` : '';
      const descFinal = clampStr(`${occDescricao.trim() || item.motivo}${gpsInfo}`, 400);
      await createRecord('ocorrencias', generateDocId('OCC'), uid, {
        minutaId: occMinuta.id,
        minutaNumero: occMinuta.numero,
        codigo: item.codigo,
        motivo: item.motivo,
        descricao: descFinal,
        responsavel: clampStr(selectedDriver || 'Motorista', 90),
        resolucao: '',
        status: 'aberta',
      });
      await addMinutaEventAndStatus(uid, occMinuta.id, 'ocorrencia', {
        codigo: item.codigo,
        titulo: `Ocorrência (App Motorista): ${item.motivo}`,
        local: occMinuta.destino,
        detalhe: descFinal,
      });
      setOccMinuta(null);
      setOccDescricao('');
      setOccGps('');
      await onRefresh();
      onNotify(`Ocorrência ${item.codigo} registrada em ${occMinuta.numero} e enviada ao SAC (#510).`);
    } catch {
      onNotify('Erro ao registrar ocorrência.', 'error');
    } finally {
      setSavingOcc(false);
    }
  };

  const handleColetaStatus = async (c: Coleta, status: Coleta['status']) => {
    if (c.status === 'coletada' || c.status === 'cancelada') {
      onNotify('Esta coleta já está finalizada ou cancelada.', 'error');
      return;
    }
    setBusyId(c.id);
    try {
      await updateRecord('coletas', c.id, {
        status,
        ...(selectedDriver ? { motoristaNome: clampStr(selectedDriver, 120) } : {}),
        ...(selectedPlate ? { veiculoPlaca: clampStr(selectedPlate.toUpperCase(), 12) } : {}),
      });
      await onRefresh();
      onNotify(`Coleta ${c.numero} atualizada para "${COLETA_STATUS_META[status].label}".`);
    } catch {
      onNotify('Erro ao atualizar coleta.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const getNextTripMinuta = (m: Manifesto): Minuta | null => {
    const idSet = new Set(m.minutaIds ?? []);
    return (
      data.minutas.find(
        (doc) => idSet.has(doc.id) && doc.status !== 'entregue' && doc.status !== 'cancelada',
      ) ?? null
    );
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
      titulo: `CT-e lido na viagem ${m.numero} (App Motorista)`,
      local: m.origem,
      detalhe: `Veículo ${m.veiculoPlaca} · Motorista ${m.motoristaNome}`,
    }).catch(() => {});
    await onRefresh();
    onNotify(`CT-e ${doc.numero} incluído na viagem ${m.numero}!`);
  };

  const handleAddColetaToTrip = async (m: Manifesto, coleta: Coleta) => {
    await updateRecord('coletas', coleta.id, {
      motoristaNome: clampStr(m.motoristaNome, 120),
      veiculoPlaca: clampStr(m.veiculoPlaca.toUpperCase(), 12),
      status: m.status === 'em_viagem' ? 'em_rota' : 'agendada',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} incluída na viagem ${m.numero}!`);
  };

  const handleRemoveColetaFromTrip = async (m: Manifesto, coleta: Coleta) => {
    await updateRecord('coletas', coleta.id, {
      motoristaNome: '',
      veiculoPlaca: '',
      status: 'pendente',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} removida da viagem ${m.numero}.`);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const placa = (selectedPlate || data.vehicles[0]?.placa || 'FROTA').toUpperCase();
    const val = clampNum(expValor, 500000);
    if (val <= 0) {
      onNotify('Informe um valor maior que zero.', 'error');
      return;
    }
    setSavingExp(true);
    try {
      if (expenseMode === 'abastecimento') {
        const lit = clampNum(expLitros, 5000);
        if (lit <= 0) {
          onNotify('Informe os litros abastecidos.', 'error');
          setSavingExp(false);
          return;
        }
        const id = generateDocId('ABA');
        await createRecord('abastecimentos', id, uid, {
          veiculoPlaca: clampStr(placa, 12),
          data: todayISO(),
          combustivel: expCombustivel,
          litros: lit,
          valorTotal: val,
          kmOdometro: clampNum(expKm, 5000000),
          posto: clampStr(expPosto || 'Posto na rota', 120),
          observacoes: clampStr(`Lançado via App Motorista (${selectedDriver || 'Condutor'})`, 300),
        });
        if (expGerarPagar) {
          await createRecord('financeiro', generateDocId('FIN'), uid, {
            numero: generateSeqCode('DES'),
            kind: 'pagar',
            categoria: 'Abastecimento',
            parceiro: clampStr(expPosto || `Posto — ${placa}`, 140),
            descricao: `App Motorista · ${expCombustivel} ${lit.toFixed(1)} L · ${placa}`,
            referencia: id,
            vencimento: addDaysISO(7),
            valor: val,
            status: 'aberto',
          });
        }
        setExpPosto('');
        await onRefresh();
        onNotify('Abastecimento enviado para a central (#438)!');
      } else {
        const id = generateDocId('MAN');
        const tipoMapped = expTipo === 'Pedágio' ? 'Pedágio' : expTipo === 'Pneus' ? 'Pneus' : expTipo === 'Corretiva' ? 'Corretiva' : 'Preventiva';
        await createRecord('manutencoes', id, uid, {
          veiculoPlaca: clampStr(placa, 12),
          data: todayISO(),
          tipo: tipoMapped,
          fornecedor: clampStr(expPosto || 'Na rota', 120),
          descricao: clampStr(expDesc || `${expTipo} lançado pelo App Motorista`, 300),
          kmOdometro: clampNum(expKm, 5000000),
          valorTotal: val,
        });
        if (expGerarPagar) {
          await createRecord('financeiro', generateDocId('FIN'), uid, {
            numero: generateSeqCode('DES'),
            kind: 'pagar',
            categoria: expTipo === 'Pedágio' ? 'Pedágio' : 'Manutenção',
            parceiro: clampStr(expPosto || `${expTipo} — ${placa}`, 140),
            descricao: clampStr(`App Motorista · ${expDesc || expTipo}`, 200),
            referencia: id,
            vencimento: addDaysISO(7),
            valor: val,
            status: 'aberto',
          });
        }
        setExpDesc('');
        setExpPosto('');
        await onRefresh();
        onNotify('Despesa enviada para a central (#439)!');
      }
    } catch {
      onNotify('Erro ao enviar despesa.', 'error');
    } finally {
      setSavingExp(false);
    }
  };

  const recentRoadExpenses = useMemo(() => {
    const abas = data.abastecimentos.slice(0, 5).map((a) => ({
      id: a.id,
      kind: 'Abastecimento' as const,
      title: `${a.combustivel} · ${a.litros.toFixed(1)} L`,
      sub: `${a.veiculoPlaca} · ${formatDateBR(a.data)}`,
      valor: a.valorTotal,
    }));
    const mans = data.manutencoes.slice(0, 5).map((m) => ({
      id: m.id,
      kind: m.tipo,
      title: m.descricao,
      sub: `${m.veiculoPlaca} · ${formatDateBR(m.data)}`,
      valor: m.valorTotal,
    }));
    return [...abas, ...mans].slice(0, 8);
  }, [data.abastecimentos, data.manutencoes]);

  // Conteúdo interno do aplicativo mobile (reusado dentro do mockup de celular OU em tela cheia / PWA)
  const appShell = needsPlateActivation ? (
    <div
      className={`flex flex-col bg-[#232E36] overflow-hidden ${
        fullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen'
          : 'mx-auto w-full max-w-[460px] h-[750px] rounded-[28px] border-[8px] border-[#1E293B] shadow-2xl'
      }`}
    >
      <div className="h-[3px] bg-[#F26522] shrink-0" />
      <div className="flex-1 overflow-y-auto brudam-scroll p-6 flex flex-col justify-center">
        <div className="bg-white rounded-2xl p-6 shadow-xl space-y-5 text-[#0F172A]">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-[#232E36] border-2 border-[#F26522] flex items-center justify-center font-extrabold text-2xl text-white mx-auto shadow-md">
              {(data.workspace?.companyName?.trim()?.[0] || 'T').toUpperCase()}
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-[#173049] leading-tight">
                {data.workspace?.companyName ? `${data.workspace.companyName} · Motorista` : 'App do Motorista'}
              </h1>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Informe a <strong>placa do seu veículo</strong> cadastrada no sistema para ativar e vincular sua rota.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleActivateByPlate(e)} className="space-y-3.5">
            <div>
              <label
                htmlFor="driver-plate-input"
                className="block text-[11px] font-bold uppercase tracking-wide text-[#334155] mb-1.5"
              >
                Placa do veículo
              </label>
              <input
                id="driver-plate-input"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={10}
                value={plateInput}
                onChange={(e) => {
                  setPlateInput(e.target.value.toUpperCase());
                  if (activationError) setActivationError('');
                }}
                placeholder="EX.: BRA2E19"
                className="w-full px-4 py-3.5 rounded-xl border-2 border-[#CBD5E1] focus:border-[#F26522] focus:outline-none text-center text-2xl font-mono font-extrabold tracking-[0.18em] text-[#173049] uppercase bg-[#F8FAFC]"
              />
            </div>

            {activationError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-300 rounded-lg px-3 py-2 text-[11px] font-semibold text-red-800 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{activationError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={activatingPlate}
              className="w-full py-3.5 rounded-xl bg-[#F26522] hover:bg-[#D95314] text-white text-xs font-extrabold uppercase tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer shadow-md transition-colors disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              {activatingPlate ? 'Consultando sistema...' : 'Entrar e vincular placa'}
            </button>
          </form>

          <div className="bg-[#F1F5F9] border border-[#CBD5E1] rounded-lg p-3 text-[11px] text-slate-700 leading-relaxed flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-[#1565C0] shrink-0 mt-0.5" />
            <span>
              Após confirmar a placa, o nome do motorista e a placa ficarão <strong>bloqueados</strong> neste aplicativo por segurança.
            </span>
          </div>

          <div className="flex flex-col items-center gap-2 pt-1">
            <PWAInstallButton
              label="Instalar App no Celular"
              showManualHint
              className="w-full"
            />
          </div>
        </div>
      </div>
    </div>
  ) : (
    <div
      className={`flex flex-col bg-[#F1F5F9] overflow-hidden ${
        fullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen'
          : 'mx-auto w-full max-w-[460px] h-[750px] rounded-[28px] border-[8px] border-[#1E293B] shadow-2xl'
      }`}
    >
      {/* Topo do App do Motorista (estilo Brudam Mobile) */}
      <div className="bg-[#232E36] text-white px-4 pt-3 pb-3 shrink-0">
        <div className="h-[2px] bg-[#F26522] -mx-4 -mt-3 mb-2.5" />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F26522] flex items-center justify-center font-extrabold text-sm shrink-0">
              {(data.workspace?.companyName?.trim()?.[0] || 'T').toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-bold leading-tight truncate">
                {data.workspace?.companyName ? `${data.workspace.companyName} · Motorista` : 'App do Motorista'}
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                {selectedDriver || 'Sem motorista'} · {selectedPlate || 'Sem placa'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton variant="compact" label="Instalar" />
            {onToggleFullscreen && !standalone && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                title={fullscreen ? 'Sair do modo tela cheia' : 'Abrir em tela cheia'}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              >
                {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Identificação TRAVADA do motorista e placa (não editável no App) */}
        <div className="grid grid-cols-2 gap-2 mt-2.5">
          <div
            title="Motorista vinculado ao aplicativo — não é permitido alterar no app"
            className="bg-[#1B242B] border border-white/15 rounded px-2 py-1.5 flex items-center gap-1.5 min-w-0"
          >
            <Lock className="w-3 h-3 text-[#F26522] shrink-0" />
            <div className="min-w-0 leading-tight">
              <div className="text-[9px] uppercase tracking-wide text-slate-400">Motorista</div>
              <div className="text-[11px] font-bold text-white truncate">
                {selectedDriver || 'Sem vínculo'}
              </div>
            </div>
          </div>
          <div
            title="Placa vinculada à viagem — não é permitido alterar no app"
            className="bg-[#1B242B] border border-white/15 rounded px-2 py-1.5 flex items-center gap-1.5 min-w-0"
          >
            <Lock className="w-3 h-3 text-[#F26522] shrink-0" />
            <div className="min-w-0 leading-tight">
              <div className="text-[9px] uppercase tracking-wide text-slate-400">Placa vinculada</div>
              <div className="text-[11px] font-mono font-bold text-orange-300 truncate">
                {selectedPlate || 'Aguardando viagem'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Área rolável principal */}
      <div className="flex-1 overflow-y-auto brudam-scroll p-3 space-y-3">
        {/* Bloco reutilizável de ALERTA obrigatório de CIENTE */}
        {pendingAckTrip && (tab === 'inicio' || tab === 'coletas' || tab === 'entregas') && (
          <div className="bg-white border-2 border-[#D95314] rounded-xl overflow-hidden shadow-md">
            <div className="bg-[#D95314] text-white px-3.5 py-2.5 flex items-center gap-2">
              <BellRing className="w-5 h-5 shrink-0 animate-pulse" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold uppercase tracking-wide">
                  Alerta: Viagem em Trânsito!
                </div>
                <div className="text-[10px] text-orange-100">
                  Confirmação obrigatória para liberar entregas e coletas do dia
                </div>
              </div>
            </div>

            <div className="p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-extrabold text-[#1565C0]">
                  {pendingAckTrip.numero}
                </span>
                <span className="px-2 py-0.5 rounded bg-orange-100 text-[#C2410C] text-[10px] font-extrabold uppercase">
                  Aguardando Ciente
                </span>
              </div>

              <div className="text-sm font-bold text-[#232E36] leading-snug">
                {pendingAckTrip.origem} → {pendingAckTrip.destino}
              </div>

              <div className="grid grid-cols-2 gap-2 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-2.5 text-[11px]">
                <div>
                  <div className="text-[9px] uppercase font-semibold text-slate-500">Motorista</div>
                  <div className="font-bold text-[#1E293B] truncate">{pendingAckTrip.motoristaNome}</div>
                </div>
                <div>
                  <div className="text-[9px] uppercase font-semibold text-slate-500">Placa do veículo</div>
                  <div className="font-mono font-extrabold text-[#F26522]">{pendingAckTrip.veiculoPlaca}</div>
                </div>
                <div>
                  <div className="text-[9px] uppercase font-semibold text-slate-500">Entregas / Peso</div>
                  <div className="font-mono font-bold text-[#1E293B]">
                    {pendingAckTrip.minutaIds.length} doc(s) · {formatKg(pendingAckTrip.pesoTotalKg)}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase font-semibold text-slate-500">KM Saída</div>
                  <div className="font-mono font-bold text-[#1565C0]">
                    {pendingAckTrip.kmSaida ? `${pendingAckTrip.kmSaida.toLocaleString('pt-BR')} km` : '—'}
                  </div>
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-2 text-[11px] text-amber-950 font-medium flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  As entregas do dia e coletas estão bloqueadas até você confirmar o recebimento desta viagem.
                </span>
              </div>

              <button
                type="button"
                disabled={ackingTripId === pendingAckTrip.id}
                onClick={() => void handleConfirmCiente(pendingAckTrip)}
                className="w-full py-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold uppercase tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow"
              >
                <CheckCircle2 className="w-4 h-4" />
                {ackingTripId === pendingAckTrip.id
                  ? 'Registrando CIENTE...'
                  : 'CIENTE — Liberar entregas e coletas'}
              </button>
            </div>
          </div>
        )}

        {/* Estado sem viagem em trânsito vinculada */}
        {!pendingAckTrip && !isRouteUnlocked && (tab === 'inicio' || tab === 'coletas' || tab === 'entregas') && (
          <div className="bg-white border border-[#DCE3EB] rounded-xl p-6 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
              <Truck className="w-5 h-5 text-slate-500" />
            </div>
            <div className="text-xs font-bold text-[#232E36]">
              Nenhuma viagem em trânsito vinculada
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Quando a central colocar uma viagem <strong>Em trânsito</strong> para{' '}
              <strong>{selectedDriver || 'seu usuário'}</strong>, você receberá um alerta aqui para dar{' '}
              <strong>CIENTE</strong> e liberar suas entregas e coletas do dia.
            </p>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1 rounded text-slate-700">
              <Lock className="w-3 h-3 text-[#F26522]" />
              Placa vinculada: {selectedPlate || 'Aguardando despacho'}
            </div>
            <div>
              <button
                type="button"
                disabled={refreshingTrips}
                onClick={() => void handleManualRefreshTrips()}
                className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232E36] hover:bg-[#1B242B] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingTrips ? 'animate-spin' : ''}`} />
                {refreshingTrips ? 'Verificando...' : 'Atualizar viagens'}
              </button>
            </div>
          </div>
        )}

        {/* ABA 1: INÍCIO (SÓ mostra entregas e coletas APÓS dar CIENTE) */}
        {tab === 'inicio' && isRouteUnlocked && viagemAtiva && (
          <>
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-emerald-950">
              <span className="inline-flex items-center gap-1.5 font-bold truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                CIENTE confirmado · Placa {viagemAtiva.veiculoPlaca}
              </span>
              <span className="font-mono text-[10px] text-emerald-800 shrink-0">
                {formatIsoDateTimeBR(viagemAtiva.motoristaCienteEm)}
              </span>
            </div>

            <div className="bg-white border border-[#DCE3EB] rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Resumo do Dia — {viagemAtiva.veiculoPlaca}
                </span>
                <span className="text-[10px] font-mono font-bold text-[#1565C0]">
                  {viagemAtiva.numero}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTab('entregas')}
                  className="bg-[#FFF7F3] border border-[#FAD4BE] rounded-lg p-2.5 text-left cursor-pointer"
                >
                  <div className="text-[10px] font-semibold text-[#C2410C]">Entregas pendentes</div>
                  <div className="text-2xl font-extrabold font-mono text-[#232E36] mt-0.5">
                    {entregasPendentes.length}
                  </div>
                  <div className="w-full h-1.5 bg-orange-100 rounded-full mt-1.5 overflow-hidden">
                    <div className="h-full bg-[#F26522]" style={{ width: `${pctEntregas}%` }} />
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">{pctEntregas}% concluído</div>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('coletas')}
                  className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg p-2.5 text-left cursor-pointer"
                >
                  <div className="text-[10px] font-semibold text-[#1565C0]">Coletas abertas</div>
                  <div className="text-2xl font-extrabold font-mono text-[#232E36] mt-0.5">
                    {coletasPendentes.length}
                  </div>
                  <div className="w-full h-1.5 bg-blue-100 rounded-full mt-1.5 overflow-hidden">
                    <div className="h-full bg-[#1565C0]" style={{ width: `${pctColetas}%` }} />
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">{pctColetas}% coletado</div>
                </button>
              </div>
            </div>

            {viagemAtiva && (
              <div
                onClick={() => setDocsManifestoId(viagemAtiva.id)}
                title="Toque para ver todos os documentos desta viagem"
                className="bg-[#232E36] text-white rounded-xl p-3.5 space-y-2.5 cursor-pointer hover:ring-2 hover:ring-[#F26522]/60 transition"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wide text-orange-300 font-bold">
                    Viagem / Manifesto Ativo
                  </span>
                  <span className="font-mono text-xs font-bold text-[#F26522]">
                    {viagemAtiva.numero}
                  </span>
                </div>
                <div className="text-sm font-bold leading-snug">
                  {viagemAtiva.origem} → {viagemAtiva.destino}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-200">
                  <span>{viagemAtiva.minutaIds.length} entrega(s) · {formatKg(viagemAtiva.pesoTotalKg)}</span>
                  <span className="font-mono">CIOT {viagemAtiva.ciot || '—'}</span>
                </div>
                <div
                  className="grid grid-cols-3 gap-1.5 pt-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => {
                      const nextMin = getNextTripMinuta(viagemAtiva);
                      if (nextMin) void handleStartDelivery(nextMin);
                      else setDocsManifestoId(viagemAtiva.id);
                    }}
                    className="py-2.5 rounded-lg bg-[#1565C0] hover:bg-[#0D47A1] text-white text-[10px] font-extrabold tracking-wide cursor-pointer disabled:opacity-50"
                  >
                    A CAMINHO
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextCol = coletasPendentes[0];
                      if (nextCol) void handleColetaStatus(nextCol, 'coletada');
                      else setTab('coletas');
                    }}
                    className="py-2.5 rounded-lg bg-[#F26522] hover:bg-[#D95314] text-white text-[10px] font-extrabold tracking-wide cursor-pointer"
                  >
                    COLETADO
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMin = getNextTripMinuta(viagemAtiva);
                      if (nextMin) openPodModal(nextMin);
                      else setDocsManifestoId(viagemAtiva.id);
                    }}
                    className="py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-extrabold tracking-wide cursor-pointer"
                  >
                    ENTREGUE
                  </button>
                </div>
                <div
                  className="grid grid-cols-2 gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setDocsManifestoId(viagemAtiva.id)}
                    className="w-full py-1.5 rounded-lg bg-[#F26522]/20 hover:bg-[#F26522]/35 text-orange-100 text-[11px] font-semibold cursor-pointer"
                  >
                    Ver documentos ({viagemAtiva.minutaIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('viagem')}
                    className="w-full py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Todos os manifestos
                  </button>
                </div>
              </div>
            )}

            {/* Ações rápidas mobile */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTab('entregas')}
                className="bg-white border border-[#DCE3EB] rounded-xl p-3 flex flex-col items-start gap-1.5 hover:border-[#F26522] cursor-pointer text-left"
              >
                <ScanBarcode className="w-5 h-5 text-[#F26522]" />
                <span className="text-xs font-bold text-[#232E36]">Bipar / Baixar</span>
                <span className="text-[10px] text-slate-500">Assinatura + Foto POD</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('coletas')}
                className="bg-white border border-[#DCE3EB] rounded-xl p-3 flex flex-col items-start gap-1.5 hover:border-[#1565C0] cursor-pointer text-left"
              >
                <Truck className="w-5 h-5 text-[#1565C0]" />
                <span className="text-xs font-bold text-[#232E36]">Minhas Coletas</span>
                <span className="text-[10px] text-slate-500">Confirmar retirada</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpenseMode('abastecimento');
                  setTab('despesas');
                }}
                className="bg-white border border-[#DCE3EB] rounded-xl p-3 flex flex-col items-start gap-1.5 hover:border-emerald-600 cursor-pointer text-left"
              >
                <Fuel className="w-5 h-5 text-emerald-700" />
                <span className="text-xs font-bold text-[#232E36]">Abastecimento</span>
                <span className="text-[10px] text-slate-500">Lançar diesel / km</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const first = entregasPendentes[0];
                  if (first) {
                    setOccMinuta(first);
                    setOccGps('');
                    setOccDescricao('');
                  } else {
                    setTab('entregas');
                    onNotify('Não há entrega pendente para registrar ocorrência.');
                  }
                }}
                className="bg-white border border-[#DCE3EB] rounded-xl p-3 flex flex-col items-start gap-1.5 hover:border-amber-600 cursor-pointer text-left"
              >
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span className="text-xs font-bold text-[#232E36]">Ocorrência</span>
                <span className="text-[10px] text-slate-500">Ausente / Avaria / Recusa</span>
              </button>
            </div>

            {activeDriverObj?.telefone && (
              <div className="bg-white border border-[#DCE3EB] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <Phone className="w-4 h-4 text-[#1565C0]" />
                  <span>Contato cadastrado</span>
                </div>
                <span className="font-mono font-semibold text-[#232E36]">
                  {activeDriverObj.telefone}
                </span>
              </div>
            )}
          </>
        )}

        {/* ABA 2: COLETAS (somente liberada após CIENTE) */}
        {tab === 'coletas' && isRouteUnlocked && (
          <>
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-[#232E36]">
                Ordens de Coleta ({driverColetas.length})
              </span>
              <span className="text-[10px] text-slate-500">Sincronizado com #382</span>
            </div>

            {driverColetas.length === 0 ? (
              <div className="bg-white border border-[#DCE3EB] rounded-xl p-6 text-center text-xs text-slate-500">
                Nenhuma coleta atribuída no momento.
              </div>
            ) : (
              driverColetas.map((c) => {
                const st = COLETA_STATUS_META[c.status];
                const done = c.status === 'coletada' || c.status === 'cancelada';
                return (
                  <div key={c.id} className="bg-white border border-[#DCE3EB] rounded-xl p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs font-bold text-[#F26522]">{c.numero}</div>
                        <div className="text-xs font-bold text-[#232E36]">{c.solicitante}</div>
                      </div>
                      <span className={`text-[10px] font-bold ${st.colorClass}`}>{st.label}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{c.endereco} · {c.cidadeUf}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 bg-[#F8FAFC] px-2.5 py-1.5 rounded">
                      <span>{formatDateBR(c.dataColeta)} {c.janela ? `· ${c.janela}` : ''}</span>
                      <span>{c.volumes} vol · {formatKg(c.pesoKg)}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={mapsUrl(`${c.endereco}, ${c.cidadeUf}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-1.5 px-2 rounded-lg border border-[#CBD5E1] text-[#1565C0] text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:bg-blue-50"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Rota
                      </a>
                      {!done && (
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => void handleColetaStatus(c, 'coletada')}
                          className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          Coletada
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {/* ABA 3: ENTREGAS (somente liberada após CIENTE) */}
        {tab === 'entregas' && isRouteUnlocked && (
          <>
            <div className="bg-white border border-[#DCE3EB] rounded-xl p-2.5 space-y-2">
              <div className="relative">
                <ScanBarcode className="w-4 h-4 text-[#F26522] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={scanQuery}
                  onChange={(e) => setScanQuery(e.target.value)}
                  placeholder="Bipar / buscar minuta, NF-e ou AWB..."
                  className={`${inputCls} pl-8 font-mono`}
                />
              </div>
              <div className="grid grid-cols-3 gap-1 bg-[#EEF1F4] p-0.5 rounded-lg">
                {(
                  [
                    { id: 'pendentes', label: `Pendentes (${entregasPendentes.length})` },
                    { id: 'entregues', label: `Baixadas (${entregasFeitas.length})` },
                    { id: 'todas', label: 'Todas' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDeliveryFilter(f.id)}
                    className={`py-1 rounded text-[10px] font-bold cursor-pointer ${
                      deliveryFilter === f.id ? 'bg-[#232E36] text-white' : 'text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleDeliveries.length === 0 ? (
              <div className="bg-white border border-[#DCE3EB] rounded-xl p-6 text-center text-xs text-slate-500">
                Nenhuma entrega encontrada nesse filtro.
              </div>
            ) : (
              visibleDeliveries.map((m) => {
                const st = MINUTA_STATUS_META[m.status];
                const isDone = m.status === 'entregue';
                const openOcc = data.ocorrencias.find((o) => o.minutaId === m.id && o.status !== 'resolvida');
                const isPendingOcc = !isDone && (m.status === 'ocorrencia' || Boolean(openOcc));
                return (
                  <div
                    key={m.id}
                    className={`bg-white border rounded-xl p-3 space-y-2 ${
                      isPendingOcc ? 'border-amber-400 bg-amber-50/30' : 'border-[#DCE3EB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs font-bold text-[#1565C0]">{m.numero}</div>
                        <div className="text-xs font-bold text-[#232E36]">{m.destinatario}</div>
                      </div>
                      {isPendingOcc ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-400 text-amber-900 text-[10px] font-bold">
                          PENDENTE (Ocorrência)
                        </span>
                      ) : (
                        <span className={`text-[10px] font-bold ${st.colorClass}`}>{st.label}</span>
                      )}
                    </div>

                    {isPendingOcc && openOcc && (
                      <div className="text-[11px] bg-amber-50 border border-amber-300 text-amber-950 rounded-lg px-2.5 py-1.5">
                        <span className="font-bold">Pendente:</span> {openOcc.codigo} — {openOcc.motivo}
                        {openOcc.descricao ? ` (${openOcc.descricao})` : ''}
                      </div>
                    )}

                    <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{m.destino}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 bg-[#F8FAFC] px-2.5 py-1.5 rounded">
                      <span>NF: {m.numeroNfe ? m.numeroNfe.slice(-9) : '—'}</span>
                      <span>{m.volumes} vol · {formatKg(m.pesoKg)}</span>
                      <span>Prev: {formatDateBR(m.previsaoEntrega)}</span>
                    </div>

                    {isDone ? (
                      <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 font-semibold truncate">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          {m.recebedorNome || 'Entrega comprovada'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openPodModal(m)}
                          className="text-[10px] font-bold underline cursor-pointer shrink-0"
                        >
                          Ver POD
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <a
                          href={mapsUrl(`${m.destinatario}, ${m.destino}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-1.5 px-2.5 rounded-lg border border-[#CBD5E1] text-[#1565C0] text-[11px] font-bold inline-flex items-center justify-center gap-1 hover:bg-blue-50"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          Mapa
                        </a>
                        {m.status !== 'saiu_entrega' && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => void handleStartDelivery(m)}
                            className="py-1.5 px-2.5 rounded-lg bg-[#1565C0] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            Em rota
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOccMinuta(m);
                            setOccGps('');
                            setOccDescricao('');
                          }}
                          className="py-1.5 px-2.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Ocorrência
                        </button>
                        <button
                          type="button"
                          onClick={() => openPodModal(m)}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          Baixar POD
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}

        {/* ABA 4: VIAGEM / MANIFESTOS */}
        {tab === 'viagem' && (
          <>
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-[#232E36]">
                Meus Manifestos ({driverManifestos.length})
              </span>
              <span className="text-[10px] text-slate-600">Sincronizado com #129 / #130</span>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5 text-[10px] text-[#1E3A8A] font-medium">
              Abertura e encerramento da viagem são realizados exclusivamente pela central. Aqui você registra coletas, entregas (baixas) e ocorrências.
            </div>

            {driverManifestos.length === 0 ? (
              <div className="bg-white border border-[#DCE3EB] rounded-xl p-6 text-center text-xs text-slate-500">
                Nenhum manifesto/viagem encontrado.
              </div>
            ) : (
              driverManifestos.map((m) => {
                const st = MANIFESTO_STATUS_META[m.status];
                const needsAck = m.status === 'em_viagem' && !m.motoristaCiente;
                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      if (!needsAck) setDocsManifestoId(m.id);
                    }}
                    title={
                      needsAck
                        ? 'Dê CIENTE primeiro para liberar os documentos'
                        : 'Toque para ver todos os documentos desta viagem'
                    }
                    className={`bg-white rounded-xl p-3 space-y-2 transition-colors border ${
                      needsAck
                        ? 'border-2 border-[#D95314]'
                        : 'border-[#DCE3EB] hover:border-[#F26522] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#F26522]">{m.numero}</span>
                      <span className={`text-[10px] font-bold ${needsAck ? 'text-[#C2410C]' : st.colorClass}`}>
                        {needsAck ? 'Aguardando Ciente' : st.label}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-[#232E36]">
                      {m.origem} → {m.destino}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono bg-[#F8FAFC] p-2 rounded text-center">
                      <div>
                        <div className="text-slate-400 font-sans">Placa</div>
                        <div className="font-bold text-[#232E36]">{m.veiculoPlaca}</div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-sans">Minutas</div>
                        <div className="font-bold text-[#1565C0]">{m.minutaIds.length}</div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-sans">Peso</div>
                        <div className="font-bold text-[#232E36]">{formatKg(m.pesoTotalKg)}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-700">
                      <span>Saída: {formatDateBR(m.dataSaida)}</span>
                      <span className="font-mono">CIOT: {m.ciot || '—'}</span>
                    </div>
                    {(m.kmSaida || m.kmChegada) && (
                      <div className="text-[11px] font-mono font-semibold text-[#1565C0] bg-blue-50 border border-blue-200 rounded px-2 py-1">
                        KM: {m.kmSaida ? `${m.kmSaida.toLocaleString('pt-BR')} km` : '—'}
                        {m.kmChegada ? ` → ${m.kmChegada.toLocaleString('pt-BR')} km` : ''}
                      </div>
                    )}
                    {needsAck ? (
                      <button
                        type="button"
                        disabled={ackingTripId === m.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleConfirmCiente(m);
                        }}
                        className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold uppercase tracking-wide inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {ackingTripId === m.id ? 'Registrando...' : 'CIENTE — Liberar rota'}
                      </button>
                    ) : (
                      <>
                        {m.motoristaCiente && (
                          <div className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            Ciente dado em {formatIsoDateTimeBR(m.motoristaCienteEm)}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDocsManifestoId(m.id);
                          }}
                          className="w-full py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-blue-50 text-[#1565C0] text-[11px] font-bold cursor-pointer"
                        >
                          Ver documentos da viagem ({m.minutaIds.length})
                        </button>
                        {m.status === 'em_viagem' && (
                          <div
                            className="grid grid-cols-3 gap-1.5 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={busyId !== null}
                              onClick={() => {
                                const nextMin = getNextTripMinuta(m);
                                if (nextMin) void handleStartDelivery(nextMin);
                                else setDocsManifestoId(m.id);
                              }}
                              className="py-2.5 px-1 rounded-lg bg-[#1565C0] hover:bg-[#0D47A1] text-white text-[10px] font-extrabold tracking-wide cursor-pointer disabled:opacity-45"
                            >
                              A CAMINHO
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextCol = coletasPendentes[0];
                                if (nextCol) void handleColetaStatus(nextCol, 'coletada');
                                else setTab('coletas');
                              }}
                              className="py-2.5 px-1 rounded-lg bg-[#F26522] hover:bg-[#D95314] text-white text-[10px] font-extrabold tracking-wide cursor-pointer"
                            >
                              COLETADO
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextMin = getNextTripMinuta(m);
                                if (nextMin) openPodModal(nextMin);
                                else setDocsManifestoId(m.id);
                              }}
                              className="py-2.5 px-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-extrabold tracking-wide cursor-pointer"
                            >
                              ENTREGUE
                            </button>
                          </div>
                        )}
                        {m.status === 'encerrado' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTab('entregas');
                            }}
                            className="w-full py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold cursor-pointer"
                          >
                            Viagem encerrada — Ver baixas de entrega
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}

        {/* ABA 5: DESPESAS NA ROTA */}
        {tab === 'despesas' && (
          <>
            <form onSubmit={handleSaveExpense} className="bg-white border border-[#DCE3EB] rounded-xl p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-1 bg-[#EEF1F4] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setExpenseMode('abastecimento')}
                  className={`py-1.5 rounded text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                    expenseMode === 'abastecimento' ? 'bg-[#232E36] text-white' : 'text-slate-600'
                  }`}
                >
                  <Fuel className="w-3.5 h-3.5" />
                  Abastecer
                </button>
                <button
                  type="button"
                  onClick={() => setExpenseMode('despesa')}
                  className={`py-1.5 rounded text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                    expenseMode === 'despesa' ? 'bg-[#232E36] text-white' : 'text-slate-600'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Pedágio / Outros
                </button>
              </div>

              {expenseMode === 'abastecimento' ? (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={expCombustivel}
                    onChange={(e) => setExpCombustivel(e.target.value as typeof expCombustivel)}
                    className={`${inputCls} col-span-2`}
                  >
                    <option value="Diesel S10">Diesel S10</option>
                    <option value="Diesel S500">Diesel S500</option>
                    <option value="Arla 32">Arla 32</option>
                    <option value="Gasolina">Gasolina</option>
                    <option value="Etanol">Etanol</option>
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={expLitros}
                    onChange={(e) => setExpLitros(e.target.value)}
                    placeholder="Litros"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={expValor}
                    onChange={(e) => setExpValor(e.target.value)}
                    placeholder="Valor (R$)"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="number"
                    min="0"
                    value={expKm}
                    onChange={(e) => setExpKm(e.target.value)}
                    placeholder="Odômetro km"
                    className={`${inputCls} font-mono col-span-2`}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={expTipo}
                      onChange={(e) => setExpTipo(e.target.value as typeof expTipo)}
                      className={inputCls}
                    >
                      <option value="Pedágio">Pedágio</option>
                      <option value="Manutenção">Manutenção</option>
                      <option value="Pneus">Pneus / Borracharia</option>
                      <option value="Corretiva">Socorro / Corretiva</option>
                      <option value="Preventiva">Preventiva</option>
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={expValor}
                      onChange={(e) => setExpValor(e.target.value)}
                      placeholder="Valor (R$)"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <input
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="Descrição (ex.: Praça km 42)"
                    className={inputCls}
                  />
                </div>
              )}

              <input
                value={expPosto}
                onChange={(e) => setExpPosto(e.target.value)}
                placeholder={expenseMode === 'abastecimento' ? 'Nome do posto' : 'Fornecedor / Concessionária'}
                className={inputCls}
              />

              <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={expGerarPagar}
                  onChange={(e) => setExpGerarPagar(e.target.checked)}
                  className="accent-[#F26522]"
                />
                Enviar automático ao Contas a Pagar (#620)
              </label>

              <button type="submit" disabled={savingExp} className={`${btnPrimaryCls} w-full py-2`}>
                {savingExp ? 'Enviando...' : 'Enviar lançamento para a central'}
              </button>
            </form>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-600 px-1">Últimos lançamentos</div>
              {recentRoadExpenses.length === 0 ? (
                <div className="bg-white border border-[#DCE3EB] rounded-xl p-4 text-center text-xs text-slate-500">
                  Nenhuma despesa registrada ainda.
                </div>
              ) : (
                recentRoadExpenses.map((item) => (
                  <div key={item.id} className="bg-white border border-[#DCE3EB] rounded-lg px-3 py-2 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-[#232E36] truncate">{item.title}</div>
                      <div className="text-[10px] text-slate-500">{item.kind} · {item.sub}</div>
                    </div>
                    <div className="font-mono font-bold text-[#F26522] shrink-0">
                      {formatBRL(item.valor)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* Bottom Navigation Bar (App Nativo) */}
      <nav className="bg-white border-t border-[#D4DCE4] grid grid-cols-5 shrink-0 pb-1">
        {(
          [
            { id: 'inicio', label: 'Início', icon: Home, badge: pendingAckTrip ? '!' : 0 },
            { id: 'coletas', label: 'Coletas', icon: Truck, badge: isRouteUnlocked ? coletasPendentes.length : 0 },
            { id: 'entregas', label: 'Entregas', icon: Package, badge: isRouteUnlocked ? entregasPendentes.length : 0 },
            { id: 'viagem', label: 'Viagem', icon: Route, badge: viagemEmTransito ? (pendingAckTrip ? '!' : 1) : 0 },
            { id: 'despesas', label: 'Despesas', icon: Wallet, badge: 0 },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          const showBadge = item.badge === '!' || (typeof item.badge === 'number' && item.badge > 0);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative py-2 flex flex-col items-center gap-0.5 text-[10px] font-semibold cursor-pointer transition-colors ${
                active ? 'text-[#F26522]' : 'text-slate-500 hover:text-[#232E36]'
              }`}
            >
              {active && <span className="absolute top-0 left-3 right-3 h-0.5 bg-[#F26522] rounded-b" />}
              <div className="relative">
                <Icon className="w-4 h-4" />
                {showBadge && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[14px] h-3.5 px-1 rounded-full text-white text-[9px] font-bold font-mono flex items-center justify-center leading-none ${
                      item.badge === '!' ? 'bg-[#DC2626] animate-pulse' : 'bg-[#F26522]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modal Mobile: Baixa POD + Assinatura Digital + Foto + GPS */}
      {podMinuta && (
        <div className="fixed inset-0 z-[60] bg-[#1B242B]/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-[#232E36] text-white flex items-center justify-between">
              <div>
                <div className="text-xs font-bold">
                  {podMinuta.status === 'entregue' ? `Comprovante POD — ${podMinuta.numero}` : `Baixar Entrega — ${podMinuta.numero}`}
                </div>
                <div className="text-[10px] text-slate-300 truncate">{podMinuta.destinatario}</div>
              </div>
              <button type="button" onClick={() => setPodMinuta(null)} className="p-1 text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {podMinuta.status === 'entregue' ? (
              <div className="p-4 space-y-3 overflow-y-auto text-xs">
                <div className="flex items-center gap-2 text-emerald-700 font-bold">
                  <UserCheck className="w-4 h-4" />
                  Entrega realizada em {formatDateBR(podMinuta.dataEntrega)}
                </div>
                <div className="grid grid-cols-2 gap-2 bg-[#F8FAFC] p-3 rounded border border-[#E2E8F0]">
                  <div>
                    <div className="text-[10px] text-slate-500">Recebedor</div>
                    <div className="font-semibold">{podMinuta.recebedorNome || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Documento</div>
                    <div className="font-mono">{podMinuta.recebedorDoc || '—'}</div>
                  </div>
                </div>
                {podSigUrl && (
                  <div>
                    <div className="text-[10px] font-semibold text-slate-500 mb-1">Assinatura digital</div>
                    <img src={podSigUrl} alt="Assinatura digital" className="w-full h-24 object-contain border border-[#CBD5E1] rounded bg-white" />
                  </div>
                )}
                {podPhotoUrl && (
                  <div>
                    <div className="text-[10px] font-semibold text-slate-500 mb-1">Foto do canhoto</div>
                    <img src={podPhotoUrl} alt="Foto do canhoto" className="w-full max-h-48 object-contain border border-[#CBD5E1] rounded bg-slate-50" />
                  </div>
                )}
                <button type="button" onClick={() => setPodMinuta(null)} className={`${btnSecondaryCls} w-full py-2`}>
                  Fechar
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmPod} className="p-4 space-y-3 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                      Nome do recebedor *
                    </label>
                    <input
                      required
                      value={recebedorNome}
                      onChange={(e) => setRecebedorNome(e.target.value)}
                      placeholder="Ex.: Maria Souza"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                      RG / CPF
                    </label>
                    <input
                      value={recebedorDoc}
                      onChange={(e) => setRecebedorDoc(e.target.value)}
                      placeholder="00.000.000-0"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>

                <SignaturePad onChange={setPodSigUrl} />

                <div className="flex flex-wrap gap-2">
                  <label className="flex-1 py-2 px-3 rounded-lg border border-[#1565C0] text-[#1565C0] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-blue-50">
                    <Camera className="w-4 h-4" />
                    <span>{podPhotoName ? 'Trocar foto' : 'Foto do canhoto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => captureGps('pod')}
                    disabled={gpsLoading}
                    className="py-2 px-3 rounded-lg border border-[#CBD5E1] text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50"
                  >
                    <LocateFixed className="w-4 h-4 text-[#F26522]" />
                    {gpsLoading ? 'Buscando...' : gpsText ? 'GPS OK' : 'Gravar GPS'}
                  </button>
                </div>

                {gpsText && (
                  <div className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                    Localização capturada: {gpsText}
                  </div>
                )}

                {podPhotoUrl && (
                  <img
                    src={podPhotoUrl}
                    alt="Prévia do canhoto"
                    className="w-full max-h-28 object-contain border border-[#CBD5E1] rounded bg-slate-50"
                  />
                )}

                <input
                  value={podObs}
                  onChange={(e) => setPodObs(e.target.value)}
                  placeholder="Observação opcional (ex.: entregue na doca 2)"
                  className={inputCls}
                />

                <button type="submit" disabled={savingPod} className={`${btnPrimaryCls} w-full py-2.5 text-xs`}>
                  <CheckCircle2 className="w-4 h-4" />
                  {savingPod ? 'Confirmando baixa...' : 'Confirmar Entrega'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Mobile: Reportar Ocorrência */}
      {occMinuta && (
        <div className="fixed inset-0 z-[60] bg-[#1B242B]/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-amber-600 text-white flex items-center justify-between">
              <div>
                <div className="text-xs font-bold">Reportar Ocorrência — {occMinuta.numero}</div>
                <div className="text-[10px] text-amber-100">Envia direto ao SAC (#510)</div>
              </div>
              <button type="button" onClick={() => setOccMinuta(null)} className="p-1 text-white/80 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmOcc} className="p-4 space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Motivo da ocorrência
                </label>
                <select
                  value={occCodigo}
                  onChange={(e) => setOccCodigo(e.target.value)}
                  className={inputCls}
                >
                  {OCORRENCIA_CODIGOS.filter((o) => o.codigo !== '01').map((o) => (
                    <option key={o.codigo} value={o.codigo}>
                      {o.codigo} — {o.motivo}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                value={occDescricao}
                onChange={(e) => setOccDescricao(e.target.value)}
                placeholder="Descreva o ocorrido (ex.: local fechado às 14h30)..."
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => captureGps('occ')}
                disabled={gpsLoading}
                className={`${btnSecondaryCls} w-full`}
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#F26522]" />
                {occGps ? `GPS registrado: ${occGps}` : 'Anexar localização GPS atual'}
              </button>
              <button type="submit" disabled={savingOcc} className="w-full py-2.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {savingOcc ? 'Registrando...' : 'Registrar Ocorrência'}
              </button>
            </form>
          </div>
        </div>
      )}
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
        onAddDocument={handleAddDocToTrip}
        onAddColeta={handleAddColetaToTrip}
        onRemoveColeta={handleRemoveColetaFromTrip}
        onMarkEmRota={(doc) => {
          void handleStartDelivery(doc);
        }}
        onOpenBaixa={(doc) => {
          openPodModal(doc);
        }}
        onOpenOcorrencia={(doc) => {
          setOccMinuta(doc);
          setOccGps('');
          setOccDescricao('');
        }}
      />
    </div>
  );

  if (fullscreen) {
    return appShell;
  }

  return (
    <div>
      <PageHeader
        code="700"
        moduleName="Operacional"
        title="App do Motorista (Mobile)"
        description="Versão de celular instalável (PWA) com ativação por placa, alerta de viagem, coletas, entregas com assinatura digital, foto do canhoto, GPS e ocorrências."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className={btnSecondaryCls}
            >
              <QrCode className="w-3.5 h-3.5 text-[#F26522]" />
              QR / Link do App
            </button>
            {onToggleFullscreen && (
              <button type="button" onClick={onToggleFullscreen} className={btnPrimaryCls}>
                <Maximize2 className="w-3.5 h-3.5" />
                Abrir em tela cheia (Celular)
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 min-w-0">{appShell}</div>

        <div className="xl:col-span-6 min-w-0 space-y-4">
          <DriverAppShareCard
            drivers={data.drivers}
            onNotify={onNotify}
            onOpenModal={() => setShareModalOpen(true)}
          />

          <Panel className="p-4 border-[#9FB6D1] bg-[#F4F8FD]">
            <div className="flex items-start justify-between gap-2 mb-2">
              <h2 className="text-xs font-bold uppercase tracking-wide text-[#173049] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#F26522]" />
                Dispositivo vinculado (Controle da Central)
              </h2>
              {pendingAckTrip && (
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                  Aguardando CIENTE
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-700 leading-relaxed mb-3">
              Dentro do app o motorista <strong>não pode alterar</strong> seu nome nem a placa do veículo.
              Use os controles abaixo apenas na central para testar a ativação por placa ou visualizar o celular de outro motorista.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-[#334155] mb-1">
                  Visualizar app do motorista:
                </label>
                <select
                  value={selectedDriver}
                  onChange={(e) => selectDeviceDriverFromCentral(e.target.value)}
                  className={`${inputCls} font-semibold`}
                >
                  {availableDriverNames.length === 0 && <option value="">Nenhum motorista cadastrado</option>}
                  {availableDriverNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#334155] mb-1">
                  Placa vinculada automaticamente:
                </label>
                <div className="px-2.5 py-1.5 rounded bg-[#E6EDF5] border border-[#B8C5D3] text-xs font-mono font-bold text-[#173049] flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-[#F26522] shrink-0" />
                  <span>{selectedPlate || 'Sem viagem vinculada'}</span>
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={resetActivationFromCentral}
                className={`${btnSecondaryCls} text-[11px]`}
              >
                <RotateCcw className="w-3 h-3" />
                {testingActivation ? 'Ativação por placa aberta no simulador' : 'Testar ativação por placa'}
              </button>
              {testingActivation && availableDriverNames[0] && (
                <button
                  type="button"
                  onClick={() => selectDeviceDriverFromCentral(availableDriverNames[0])}
                  className="text-[11px] font-semibold text-[#1565C0] hover:underline cursor-pointer"
                >
                  Voltar para visualização do motorista
                </button>
              )}
            </div>
          </Panel>

          <Panel className="p-5 overflow-hidden">
            <h2 className="text-sm font-bold text-[#1E293B] mb-2 break-words">
              Integrado em tempo real ao {data.workspace?.companyName || 'TMS'}
            </h2>
            <p className="text-xs text-slate-700 leading-relaxed break-words">
              Tudo o que o motorista realiza neste aplicativo atualiza instantaneamente as telas de
              retaguarda no mesmo banco de dados — sem digitação dupla:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3.5 text-xs">
              <div className="border border-[#CBD5E1] rounded p-3 bg-[#F8FAFC]">
                <div className="font-bold text-[#1E293B] flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#1565C0] shrink-0" /> Coletas (#382)
                </div>
                <p className="text-[11px] text-slate-700 mt-1">
                  Opção &ldquo;Coletada&rdquo; para confirmação de retirada, além de rota direta no Google Maps.
                </p>
              </div>
              <div className="border border-[#CBD5E1] rounded p-3 bg-[#F8FAFC]">
                <div className="font-bold text-[#1E293B] flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> Entregas & POD (#126)
                </div>
                <p className="text-[11px] text-slate-700 mt-1">
                  Bipagem rápida, assinatura digital na tela, foto do canhoto pela câmera e GPS real.
                </p>
              </div>
              <div className="border border-[#CBD5E1] rounded p-3 bg-[#F8FAFC]">
                <div className="font-bold text-[#1E293B] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" /> Ocorrências (#510)
                </div>
                <p className="text-[11px] text-slate-700 mt-1">
                  Reporta ausência, recusa ou avaria com coordenadas GPS direto para o SAC.
                </p>
              </div>
              <div className="border border-[#CBD5E1] rounded p-3 bg-[#F8FAFC]">
                <div className="font-bold text-[#1E293B] flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-[#F26522] shrink-0" /> Frota & Pagar (#438 / #439 / #620)
                </div>
                <p className="text-[11px] text-slate-700 mt-1">
                  Lançamento de diesel, pedágio e socorro na estrada com opção de envio ao Contas a Pagar.
                </p>
              </div>
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#1E293B]">
                Resumo rápido do aplicativo
              </h3>
              <span className="text-[11px] text-slate-700 inline-flex items-center gap-1">
                <Clock className="w-3 h-3" /> Atualizado agora
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
              <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded p-4">
                <div className="text-[32px] leading-tight font-extrabold font-mono tabular-nums text-[#1565C0]">
                  {coletasPendentes.length}
                </div>
                <div className="text-xs font-semibold text-slate-700 mt-1">Coletas abertas</div>
              </div>
              <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded p-4">
                <div className="text-[32px] leading-tight font-extrabold font-mono tabular-nums text-[#F26522]">
                  {entregasPendentes.length}
                </div>
                <div className="text-xs font-semibold text-slate-700 mt-1">Entregas pendentes</div>
              </div>
              <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded p-4">
                <div className="text-[32px] leading-tight font-extrabold font-mono tabular-nums text-emerald-700">
                  {entregasFeitas.length}
                </div>
                <div className="text-xs font-semibold text-slate-700 mt-1">Entregas finalizadas</div>
              </div>
            </div>
          </Panel>
        </div>
      </div>
      <DriverAppShareModal
        open={shareModalOpen}
        drivers={data.drivers}
        onClose={() => setShareModalOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
