import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  loadPodProofCloud,
  savePodProofCloud,
  syncLiveTrackingIfPublished,
} from '../../lib/cloudStore';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellRing,
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eraser,
  FileText,
  Fuel,
  Home,
  LocateFixed,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  MoreHorizontal,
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
  isOcorrenciaAtiva,
  MANIFESTO_STATUS_META,
  matchMinutaByBarcodeWithFilter,
  MINUTA_STATUS_META,
  OCORRENCIA_CODIGOS,
  saveCanhotoPreviewLocal,
  saveSignaturePreviewLocal,
  todayISO,
} from '../../lib/tmsUtils';
import { addMinutaEventAndStatus, createRecord, loadAllTmsData, updateRecord } from '../../lib/tmsService';
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { TripDocumentsModal } from '../TripDocumentsModal';
import { DriverAppShareCard, DriverAppShareModal } from '../DriverAppShareCard';
import { PWAInstallButton } from '../PWAInstallButton';
import { btnPrimaryCls, btnSecondaryCls, inputCls, PageHeader, Panel } from '../UiPrimitives';

type DriverTab = 'inicio' | 'coletas' | 'entregas' | 'mais' | 'viagem' | 'despesas';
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
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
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
  const [taskDonePrompt, setTaskDonePrompt] = useState<{
    title: string;
    subtitle: string;
    stayLabel: string;
  } | null>(null);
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
  const driverFirstName = useMemo(() => {
    const clean = (selectedDriver || '').trim();
    if (!clean) return 'Motorista';
    const first = clean.split(/\s+/)[0] || 'Motorista';
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  }, [selectedDriver]);
  const driverInitial = driverFirstName.charAt(0).toUpperCase() || 'M';
  const greetingText = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Bom dia! Boa viagem.';
    if (h < 18) return 'Boa tarde! Boa viagem.';
    return 'Boa noite! Boa viagem.';
  }, []);
  const nextColeta = coletasPendentes[0] ?? null;
  const nextEntrega = entregasPendentes[0] ?? null;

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
    const ownerId = m.ownerId || uid;
    void loadPodProofCloud(ownerId, m.id, 'photo').then((url) => {
      if (url) setPodPhotoUrl(url);
    });
    void loadPodProofCloud(ownerId, m.id, 'signature').then((url) => {
      if (url) setPodSigUrl(url);
    });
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
      if (podPhotoUrl) {
        saveCanhotoPreviewLocal(podMinuta.id, podPhotoUrl);
        await savePodProofCloud(targetOwnerId, podMinuta.id, 'photo', podPhotoUrl, podPhotoName);
      }
      if (podSigUrl) {
        saveSignaturePreviewLocal(podMinuta.id, podSigUrl);
        await savePodProofCloud(targetOwnerId, podMinuta.id, 'signature', podSigUrl, 'assinatura-digital.png');
      }
      void syncLiveTrackingIfPublished(
        targetOwnerId,
        {
          ...podMinuta,
          status: 'entregue',
          recebedorNome: recebedorNome.trim(),
          recebedorDoc: recebedorDoc.trim(),
          dataEntrega: today,
          comprovanteNome: podPhotoName || (podSigUrl ? 'assinatura-digital.png' : ''),
        },
        [],
        null,
      );
      const remainingEntregas = entregasPendentes.filter((item) => item.id !== podMinuta.id).length;
      setPodMinuta(null);
      await onRefresh();
      onNotify(`Entrega ${podMinuta.numero} baixada e comprovante salvo na nuvem!`);
      if (remainingEntregas === 0 && coletasPendentes.length === 0) {
        setTaskDonePrompt({
          title: 'Todas as tarefas concluídas!',
          subtitle: `Entrega ${podMinuta.numero} baixada. Não há mais coletas ou entregas pendentes.`,
          stayLabel: 'Ficar aqui',
        });
      } else if (remainingEntregas === 0 && tab !== 'inicio') {
        setTaskDonePrompt({
          title: 'Entregas concluídas!',
          subtitle: `Entrega ${podMinuta.numero} baixada. Todas as entregas foram finalizadas.`,
          stayLabel: 'Ver entregas',
        });
      }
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
        origem: 'motorista',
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
      const remainingColetas =
        status === 'coletada'
          ? coletasPendentes.filter((item) => item.id !== c.id).length
          : coletasPendentes.length;
      await onRefresh();
      onNotify(`Coleta ${c.numero} atualizada para "${COLETA_STATUS_META[status].label}".`);
      if (status === 'coletada') {
        if (remainingColetas === 0 && entregasPendentes.length === 0) {
          setTaskDonePrompt({
            title: 'Todas as tarefas concluídas!',
            subtitle: `Coleta ${c.numero} finalizada. Não há mais coletas ou entregas pendentes.`,
            stayLabel: 'Ficar aqui',
          });
        } else if (remainingColetas === 0 && tab !== 'inicio') {
          setTaskDonePrompt({
            title: 'Coletas concluídas!',
            subtitle: `Coleta ${c.numero} finalizada. Você já pode voltar para o início.`,
            stayLabel: 'Ver coletas',
          });
        }
      }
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
    if (m.status !== 'aberto') {
      onNotify(
        `A viagem ${m.numero} já está em trânsito e não aceita inclusão de novos documentos.`,
        'error',
      );
      return;
    }
    const nextIds = Array.from(new Set([...m.minutaIds, doc.id])).slice(0, 50);
    const picked = data.minutas.filter((item) => nextIds.includes(item.id));
    await updateRecord('manifestos', m.id, {
      minutaIds: nextIds,
      pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
      volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
      valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
    });
    await addMinutaEventAndStatus(uid, doc.id, doc.status, {
      codigo: 'TR',
      titulo: `CT-e lido na viagem ${m.numero} (App Motorista)`,
      local: m.origem,
      detalhe: `Veículo ${m.veiculoPlaca} · Motorista ${m.motoristaNome}`,
    }).catch(() => {});
    await onRefresh();
    onNotify(`CT-e ${doc.numero} incluído na viagem ${m.numero}!`);
  };

  const handleAddColetaToTrip = async (m: Manifesto, coleta: Coleta) => {
    if (m.status !== 'aberto') {
      onNotify(
        `A viagem ${m.numero} já está em trânsito e não aceita inclusão de novas coletas.`,
        'error',
      );
      return;
    }
    await updateRecord('coletas', coleta.id, {
      motoristaNome: clampStr(m.motoristaNome, 120),
      veiculoPlaca: clampStr(m.veiculoPlaca.toUpperCase(), 12),
      status: 'agendada',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} incluída na viagem ${m.numero}!`);
  };

  const handleRemoveColetaFromTrip = async (m: Manifesto, coleta: Coleta) => {
    if (m.status !== 'aberto') {
      onNotify(
        `A viagem ${m.numero} já está em trânsito e não permite desvincular coletas.`,
        'error',
      );
      return;
    }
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
        setTaskDonePrompt({
          title: 'Abastecimento enviado!',
          subtitle: 'Lançamento registrado para a central.',
          stayLabel: 'Fazer outro lançamento',
        });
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
        setTaskDonePrompt({
          title: 'Despesa enviada!',
          subtitle: 'Lançamento registrado para a central.',
          stayLabel: 'Fazer outro lançamento',
        });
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
      className={`flex flex-col bg-[#F4F7FB] overflow-hidden ${
        fullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen'
          : 'mx-auto w-full max-w-[460px] h-[760px] rounded-[28px] border-[8px] border-[#0B2245] shadow-2xl'
      }`}
    >
      {/* Topo limpo e de alto contraste (leitura sob sol) */}
      <header className="bg-white/95 backdrop-blur border-b border-[#E3EAF3] px-4 py-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {data.workspace?.logoUrl ? (
              <img
                src={data.workspace.logoUrl}
                alt={data.workspace.companyName || 'Logo'}
                className="h-8 max-w-[140px] object-contain shrink-0"
              />
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#0B2245] text-white flex items-center justify-center font-black text-base shrink-0 border-b-2 border-[#F26522]">
                  {(data.workspace?.companyName?.trim()?.[0] || 'A').toUpperCase()}
                </div>
                <div className="min-w-0 leading-none">
                  <div className="text-[15px] font-black tracking-tight text-[#0B2245] truncate uppercase">
                    {(data.workspace?.companyName || 'ABM TRANSPORTES').split(/\s+/)[0]}
                  </div>
                  <div className="text-[9px] font-bold tracking-[0.18em] text-[#4A607A] uppercase truncate mt-0.5">
                    {(data.workspace?.companyName || 'ABM TRANSPORTES').split(/\s+/).slice(1).join(' ') || 'TRANSPORTES'}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleFullscreen && !standalone && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                title={fullscreen ? 'Sair do modo tela cheia' : 'Abrir em tela cheia'}
                className="w-9 h-9 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0B2245] flex items-center justify-center cursor-pointer"
              >
                {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
            <div
              title={selectedDriver || 'Motorista'}
              className="relative w-9 h-9 rounded-full bg-[#0B2245] text-white flex items-center justify-center font-extrabold text-sm border-2 border-[#DDE6F2]"
            >
              {driverInitial}
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#F26522] border-2 border-white" />
            </div>
            <button
              type="button"
              onClick={() => {
                if (pendingAckTrip) {
                  setTab('inicio');
                } else {
                  setTab('mais');
                }
              }}
              aria-label="Avisos e alertas"
              className="relative w-9 h-9 rounded-full bg-[#F4F7FB] hover:bg-[#E7EEF7] text-[#0B2245] flex items-center justify-center cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" />
              {pendingAckTrip && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#E53935] border-2 border-white" />
              )}
            </button>
          </div>
        </div>
      </header>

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

        {/* ABA 1: INÍCIO — ESSENCIAL E LEGÍVEL NO SOL */}
        {tab === 'inicio' && (
          <div className="space-y-4">
            {/* Saudação + Placa */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="min-w-0">
                <h1 className="text-[26px] leading-tight font-black text-[#0B2245] tracking-tight truncate">
                  Olá, {driverFirstName}
                </h1>
                <p className="text-[13px] text-[#52657E] font-medium mt-0.5">
                  {greetingText}
                </p>
              </div>
              <div className="bg-[#EAF0F7] border border-[#D4E0EE] rounded-2xl px-3 py-2 flex items-center gap-2 shrink-0">
                <Truck className="w-5 h-5 text-[#0B2245]" />
                <div className="leading-tight">
                  <div className="text-[10px] font-semibold text-[#5B708B]">Placa</div>
                  <div className="text-[15px] font-mono font-black text-[#0B2245] tracking-wide">
                    {selectedPlate || '---'}
                  </div>
                </div>
              </div>
            </div>

            {/* Card Principal: PRÓXIMA TAREFA (1 único botão que avança sozinho conforme a etapa) */}
            {isRouteUnlocked && viagemAtiva && (
              <>
                {nextColeta ? (
                  <section className="bg-white border border-[#DCE5F0] rounded-3xl p-4 shadow-[0_6px_22px_rgba(11,34,69,0.08)] space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF2E8] border border-[#FFCFA8] text-[#D9530A] text-[11px] font-black tracking-wide uppercase">
                        <Truck className="w-3.5 h-3.5" />
                        Próxima Tarefa
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F1F5FA] border border-[#D8E2EE] text-[#0B2245] text-[12px] font-mono font-extrabold">
                        <Clock className="w-3.5 h-3.5 text-[#0B2245]" />
                        {nextColeta.janela || formatDateBR(nextColeta.dataColeta)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-[32px] leading-none font-black text-[#0B2245] tracking-tight">
                          COLETA
                        </h2>
                        <div className="h-1.5 w-14 rounded-full bg-gradient-to-r from-[#FF6A00] to-[#FFB076] mt-2" />
                      </div>
                      <div className="w-16 h-16 rounded-2xl bg-[#FFF3EB] border border-[#FFE0CC] flex items-center justify-center shrink-0">
                        <Package className="w-9 h-9 text-[#0B2245] stroke-[1.9]" />
                      </div>
                    </div>

                    <div className="divide-y divide-[#EDF2F8] border-t border-[#EDF2F8] pt-1">
                      <div className="py-2.5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#EEF3FA] flex items-center justify-center shrink-0">
                          <ClipboardCheck className="w-5 h-5 text-[#0B2245]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                            Cliente
                          </div>
                          <div className="text-[15px] font-extrabold text-[#0B2245] leading-snug break-words">
                            {nextColeta.solicitante}
                          </div>
                        </div>
                      </div>

                      <div className="py-2.5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#EEF3FA] flex items-center justify-center shrink-0">
                          <MapPin className="w-5 h-5 text-[#0B2245]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                            Endereço
                          </div>
                          <div className="text-[15px] font-extrabold text-[#0B2245] leading-snug break-words">
                            {nextColeta.endereco}
                          </div>
                          <div className="text-[12px] font-medium text-[#52657E] truncate">
                            {nextColeta.cidadeUf}
                          </div>
                        </div>
                        <a
                          href={mapsUrl(`${nextColeta.endereco}, ${nextColeta.cidadeUf}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Abrir rota no mapa"
                          className="w-11 h-11 rounded-full bg-white border-2 border-[#C8D5E5] hover:border-[#0B2245] flex items-center justify-center text-[#0B2245] shrink-0"
                        >
                          <Navigation className="w-5 h-5" />
                        </a>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === nextColeta.id}
                      onClick={() => void handleColetaStatus(nextColeta, 'coletada')}
                      className="w-full h-[60px] rounded-2xl bg-gradient-to-b from-[#FF6E0A] to-[#EC5600] hover:from-[#F26505] hover:to-[#D94D00] active:scale-[0.99] text-white text-[20px] font-black tracking-wide uppercase shadow-[0_8px_18px_rgba(242,101,34,0.35)] inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 transition"
                    >
                      <CheckCircle2 className="w-7 h-7 stroke-[2.5]" />
                      {busyId === nextColeta.id ? 'SALVANDO...' : 'CHEGUEI / COLETADO'}
                    </button>
                  </section>
                ) : nextEntrega ? (
                  <section className="bg-white border border-[#DCE5F0] rounded-3xl p-4 shadow-[0_6px_22px_rgba(11,34,69,0.08)] space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[11px] font-black tracking-wide uppercase">
                        <MapPin className="w-3.5 h-3.5" />
                        Próxima Tarefa
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F1F5FA] border border-[#D8E2EE] text-[#0B2245] text-[12px] font-mono font-extrabold">
                        <Clock className="w-3.5 h-3.5 text-[#0B2245]" />
                        {formatDateBR(nextEntrega.previsaoEntrega)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-[32px] leading-none font-black text-[#0B2245] tracking-tight">
                          ENTREGA
                        </h2>
                        <div className="h-1.5 w-14 rounded-full bg-gradient-to-r from-[#059669] to-[#6EE7B7] mt-2" />
                      </div>
                      <div className="w-16 h-16 rounded-2xl bg-[#ECFDF5] border border-[#C6F6DF] flex items-center justify-center shrink-0">
                        <MapPin className="w-9 h-9 text-[#0B2245] stroke-[1.9]" />
                      </div>
                    </div>

                    <div className="divide-y divide-[#EDF2F8] border-t border-[#EDF2F8] pt-1">
                      <div className="py-2.5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#EEF3FA] flex items-center justify-center shrink-0">
                          <ClipboardCheck className="w-5 h-5 text-[#0B2245]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                            Cliente
                          </div>
                          <div className="text-[15px] font-extrabold text-[#0B2245] leading-snug break-words">
                            {nextEntrega.destinatario}
                          </div>
                        </div>
                      </div>

                      <div className="py-2.5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#EEF3FA] flex items-center justify-center shrink-0">
                          <MapPin className="w-5 h-5 text-[#0B2245]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                            Endereço
                          </div>
                          <div className="text-[15px] font-extrabold text-[#0B2245] leading-snug break-words">
                            {nextEntrega.destino}
                          </div>
                          <div className="text-[12px] font-mono text-[#52657E] truncate">
                            {nextEntrega.numero} · {nextEntrega.volumes} vol
                          </div>
                        </div>
                        <a
                          href={mapsUrl(`${nextEntrega.destinatario}, ${nextEntrega.destino}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Abrir rota no mapa"
                          className="w-11 h-11 rounded-full bg-white border-2 border-[#C8D5E5] hover:border-[#0B2245] flex items-center justify-center text-[#0B2245] shrink-0"
                        >
                          <Navigation className="w-5 h-5" />
                        </a>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openPodModal(nextEntrega)}
                      className="w-full h-[60px] rounded-2xl bg-gradient-to-b from-[#10B981] to-[#047857] hover:from-[#0EA372] hover:to-[#036649] active:scale-[0.99] text-white text-[20px] font-black tracking-wide uppercase shadow-[0_8px_18px_rgba(4,120,87,0.32)] inline-flex items-center justify-center gap-2.5 cursor-pointer transition"
                    >
                      <CheckCircle2 className="w-7 h-7 stroke-[2.5]" />
                      ENTREGUE
                    </button>
                  </section>
                ) : (
                  <section className="bg-white border border-[#DCE5F0] rounded-3xl p-6 text-center shadow-sm space-y-3">
                    <div className="w-14 h-14 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-8 h-8 text-[#059669]" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-xl font-black text-[#0B2245]">Tudo concluído!</h2>
                      <p className="text-xs text-[#52657E]">
                        Nenhuma coleta ou entrega pendente nesta viagem.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={refreshingTrips}
                      onClick={() => void handleManualRefreshTrips()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2245] hover:bg-[#13325F] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-4 h-4 ${refreshingTrips ? 'animate-spin' : ''}`} />
                      {refreshingTrips ? 'Verificando...' : 'Verificar nova viagem'}
                    </button>
                  </section>
                )}

                {/* 2 números clicáveis: Coletas e Entregas */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('coletas')}
                    className="bg-white border border-[#DCE5F0] hover:border-[#F26522] rounded-2xl p-3.5 flex items-center justify-between gap-2 text-left shadow-sm cursor-pointer transition"
                  >
                    <div className="leading-none">
                      <div className="text-[36px] font-black text-[#0B2245] tabular-nums">
                        {coletasPendentes.length}
                      </div>
                      <div className="text-[14px] font-bold text-[#3E526C] mt-1">Coletas</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="w-12 h-12 rounded-full bg-[#FFF2E8] flex items-center justify-center">
                        <Package className="w-6 h-6 text-[#0B2245]" />
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#0B2245]" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('entregas')}
                    className="bg-white border border-[#DCE5F0] hover:border-[#059669] rounded-2xl p-3.5 flex items-center justify-between gap-2 text-left shadow-sm cursor-pointer transition"
                  >
                    <div className="leading-none">
                      <div className="text-[36px] font-black text-[#0B2245] tabular-nums">
                        {entregasPendentes.length}
                      </div>
                      <div className="text-[14px] font-bold text-[#3E526C] mt-1">Entregas</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="w-12 h-12 rounded-full bg-[#E8F7F0] flex items-center justify-center">
                        <MapPin className="w-6 h-6 text-[#F26522]" />
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#0B2245]" />
                    </div>
                  </button>
                </div>

                {/* Atalhos rápidos — 4 botões grandes */}
                <div className="space-y-2.5 pt-0.5">
                  <div className="text-[12px] font-black uppercase tracking-wider text-[#0B2245] px-0.5">
                    Atalhos Rápidos
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isRouteUnlocked && entregasPendentes.length > 0) {
                          setCameraScannerOpen(true);
                        } else {
                          setTab('entregas');
                        }
                      }}
                      className="bg-white border border-[#DCE5F0] hover:border-[#1565C0] rounded-2xl py-3 px-1.5 flex flex-col items-center justify-start gap-2 shadow-sm cursor-pointer transition"
                    >
                      <div className="w-12 h-12 rounded-full bg-[#E6F0FD] flex items-center justify-center">
                        <ScanBarcode className="w-6 h-6 text-[#0B2245]" />
                      </div>
                      <span className="text-[11px] font-extrabold text-[#0B2245] text-center leading-tight">
                        Bipar / Baixar
                      </span>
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
                      className="bg-white border border-[#DCE5F0] hover:border-[#F26522] rounded-2xl py-3 px-1.5 flex flex-col items-center justify-start gap-2 shadow-sm cursor-pointer transition"
                    >
                      <div className="w-12 h-12 rounded-full bg-[#FFF0E6] flex items-center justify-center">
                        <AlertTriangle className="w-6 h-6 text-[#F26522]" />
                      </div>
                      <span className="text-[11px] font-extrabold text-[#0B2245] text-center leading-tight">
                        Ocorrência
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setExpenseMode('abastecimento');
                        setTab('despesas');
                      }}
                      className="bg-white border border-[#DCE5F0] hover:border-[#059669] rounded-2xl py-3 px-1.5 flex flex-col items-center justify-start gap-2 shadow-sm cursor-pointer transition"
                    >
                      <div className="w-12 h-12 rounded-full bg-[#E6F7EE] flex items-center justify-center">
                        <Fuel className="w-6 h-6 text-[#059669]" />
                      </div>
                      <span className="text-[10.5px] font-extrabold text-[#0B2245] text-center leading-tight tracking-tight">
                        Abastecimento
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (viagemAtiva) {
                          setDocsManifestoId(viagemAtiva.id);
                        } else {
                          setTab('viagem');
                        }
                      }}
                      className="bg-white border border-[#DCE5F0] hover:border-[#6366F1] rounded-2xl py-3 px-1.5 flex flex-col items-center justify-start gap-2 shadow-sm cursor-pointer transition"
                    >
                      <div className="w-12 h-12 rounded-full bg-[#EFEAFE] flex items-center justify-center">
                        <FileText className="w-6 h-6 text-[#0B2245]" />
                      </div>
                      <span className="text-[11px] font-extrabold text-[#0B2245] text-center leading-tight">
                        Documentos
                      </span>
                    </button>
                  </div>
                </div>

                {/* Linha única e discreta da viagem ativa (1x só) */}
                <div className="text-center text-[11px] font-mono text-[#64748B] pt-0.5">
                  {viagemAtiva.numero} · CIOT {viagemAtiva.ciot || '--'}
                </div>
              </>
            )}
          </div>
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

            {driverColetas.length > 0 && coletasPendentes.length === 0 && (
              <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-4 text-center space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-sm font-black text-[#065F46]">
                  <CheckCircle2 className="w-5 h-5 text-[#059669]" />
                  Coletas concluídas!
                </div>
                <p className="text-xs text-[#047857]">
                  Todas as coletas desta viagem foram finalizadas.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('inicio')}
                  className="w-full h-11 rounded-xl bg-[#0B2245] hover:bg-[#13325F] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  Voltar para o Início
                </button>
              </div>
            )}

            {driverColetas.length === 0 ? (
              <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#EEF3FA] flex items-center justify-center mx-auto">
                  <Package className="w-6 h-6 text-[#52657E]" />
                </div>
                <div className="text-sm font-bold text-[#0B2245]">
                  Nenhuma coleta pendente
                </div>
                <p className="text-xs text-[#52657E]">
                  Nenhuma coleta atribuída no momento.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('inicio')}
                  className="w-full h-11 rounded-xl bg-[#0B2245] hover:bg-[#13325F] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  Voltar para o Início
                </button>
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
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <ScanBarcode className="w-4 h-4 text-[#F26522] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={scanQuery}
                    onChange={(e) => setScanQuery(e.target.value)}
                    placeholder="Bipar / buscar minuta, NF-e ou AWB..."
                    className={`${inputCls} pl-8 font-mono`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setCameraScannerOpen(true)}
                  aria-label="Abrir leitor de código de barras pela câmera"
                  className="h-[34px] px-3 rounded-lg bg-[#F26522] hover:bg-[#D95316] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Bipar
                </button>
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

            {entregasPendentes.length === 0 && deliveriesBase.length > 0 && deliveryFilter !== 'pendentes' && (
              <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                  <span className="text-xs font-black text-[#065F46] truncate">
                    Entregas concluídas!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('inicio')}
                  className="px-3 py-2 rounded-xl bg-[#0B2245] hover:bg-[#13325F] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  Início
                </button>
              </div>
            )}

            {visibleDeliveries.length === 0 ? (
              deliveryFilter === 'pendentes' && entregasPendentes.length === 0 && !scanQuery.trim() ? (
                <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 text-center space-y-3 shadow-sm">
                  <div className="w-12 h-12 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7 text-[#059669]" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-base font-black text-[#0B2245]">
                      Entregas concluídas!
                    </div>
                    <p className="text-xs text-[#52657E]">
                      {deliveriesBase.length > 0
                        ? 'Todas as entregas desta viagem foram baixadas.'
                        : 'Nenhuma entrega pendente no momento.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('inicio')}
                    className="w-full h-12 rounded-xl bg-gradient-to-b from-[#FF6E0A] to-[#EC5600] hover:from-[#F26505] hover:to-[#D94D00] text-white text-sm font-black inline-flex items-center justify-center gap-2 shadow cursor-pointer"
                  >
                    <Home className="w-4 h-4" />
                    Voltar para o Início
                  </button>
                  {entregasFeitas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDeliveryFilter('entregues')}
                      className="w-full py-2 text-xs font-bold text-[#0B2245] hover:underline cursor-pointer"
                    >
                      Ver entregas baixadas ({entregasFeitas.length})
                    </button>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-[#DCE5F0] rounded-2xl p-6 text-center space-y-3">
                  <div className="text-xs font-semibold text-[#52657E]">
                    Nenhuma entrega encontrada nesse filtro.
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('inicio')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2245] hover:bg-[#13325F] text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Home className="w-4 h-4" />
                    Voltar para o Início
                  </button>
                </div>
              )
            ) : (
              visibleDeliveries.map((m) => {
                const st = MINUTA_STATUS_META[m.status];
                const isDone = m.status === 'entregue';
                const openOcc = data.ocorrencias.find((o) => o.minutaId === m.id && isOcorrenciaAtiva(o.status));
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

        {/* ABA MAIS (Viagem, Documentos, Despesas, Atualizar e Instalar) */}
        {tab === 'mais' && (
          <div className="space-y-3">
            <h2 className="text-lg font-black text-[#0B2245] px-1">Mais opções</h2>

            <div className="bg-white border border-[#DCE5F0] rounded-2xl divide-y divide-[#EDF2F8] overflow-hidden shadow-sm">
              <button
                type="button"
                onClick={() => setTab('viagem')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#E6F0FD] flex items-center justify-center shrink-0">
                    <Route className="w-5 h-5 text-[#0B2245]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#0B2245]">Viagem & Manifestos</div>
                    <div className="text-[11px] text-[#52657E] truncate">
                      {viagemEmTransito
                        ? `${viagemEmTransito.numero} · CIOT ${viagemEmTransito.ciot || '--'}`
                        : 'Histórico e detalhes da viagem'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {pendingAckTrip && (
                    <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-bold">
                      CIENTE
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-[#64748B]" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (viagemAtiva) {
                    setDocsManifestoId(viagemAtiva.id);
                  } else {
                    setTab('viagem');
                  }
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#EFEAFE] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-[#0B2245]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#0B2245]">Documentos da Viagem</div>
                    <div className="text-[11px] text-[#52657E] truncate">
                      CT-e, MDF-e e notas para fiscalização
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setExpenseMode('despesa');
                  setTab('despesas');
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#E6F7EE] flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5 text-[#059669]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#0B2245]">Despesas & Abastecimento</div>
                    <div className="text-[11px] text-[#52657E] truncate">
                      Diesel, pedágio, pneus e manutenção
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </button>

              <button
                type="button"
                disabled={refreshingTrips}
                onClick={() => void handleManualRefreshTrips()}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#FFF2E8] flex items-center justify-center shrink-0">
                    <RefreshCw className={`w-5 h-5 text-[#F26522] ${refreshingTrips ? 'animate-spin' : ''}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#0B2245]">
                      {refreshingTrips ? 'Atualizando viagens...' : 'Atualizar Viagens'}
                    </div>
                    <div className="text-[11px] text-[#52657E]">Buscar novos despachos da central</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </button>
            </div>

            <div className="bg-white border border-[#DCE5F0] rounded-2xl p-3.5 space-y-2.5 shadow-sm">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#52657E] font-semibold">Motorista vinculado</span>
                <span className="font-bold text-[#0B2245]">{selectedDriver || '—'}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#52657E] font-semibold">Placa vinculada</span>
                <span className="font-mono font-bold text-[#F26522]">{selectedPlate || '—'}</span>
              </div>
              {activeDriverObj?.telefone && (
                <div className="flex items-center justify-between text-xs pt-1 border-t border-[#EDF2F8]">
                  <span className="text-[#52657E] font-semibold inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#1565C0]" /> Telefone
                  </span>
                  <span className="font-mono font-semibold text-[#0B2245]">{activeDriverObj.telefone}</span>
                </div>
              )}
              <div className="pt-1">
                <PWAInstallButton label="Instalar App no Celular" className="w-full" />
              </div>
            </div>
          </div>
        )}

        {/* ABA 4: VIAGEM / MANIFESTOS */}
        {tab === 'viagem' && (
          <>
            <div className="flex items-center justify-between px-0.5">
              <button
                type="button"
                onClick={() => setTab('mais')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0B2245] hover:text-[#F26522] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </button>
              <span className="text-xs font-extrabold text-[#0B2245]">
                Manifestos ({driverManifestos.length})
              </span>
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
                          className="w-full py-2.5 rounded-xl bg-[#0B2245] hover:bg-[#13325F] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-4 h-4" />
                          Ver documentos da viagem ({m.minutaIds.length})
                        </button>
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
            <div className="flex items-center justify-between px-0.5">
              <button
                type="button"
                onClick={() => setTab('mais')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0B2245] hover:text-[#F26522] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </button>
              <span className="text-xs font-extrabold text-[#0B2245]">
                Despesas & Abastecimento
              </span>
            </div>
            <form onSubmit={handleSaveExpense} className="bg-white border border-[#DCE5F0] rounded-2xl p-3 space-y-2.5 shadow-sm">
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

      {/* Rodapé limpo — 4 ícones apenas (Início | Coletas | Entregas | Mais) */}
      <nav className="bg-white border-t border-[#DCE5F0] grid grid-cols-4 shrink-0 pb-1.5 pt-0.5 shadow-[0_-2px_10px_rgba(11,34,69,0.05)]">
        {(
          [
            { id: 'inicio', label: 'Início', icon: Home, badge: pendingAckTrip ? '!' : 0 },
            { id: 'coletas', label: 'Coletas', icon: Package, badge: isRouteUnlocked ? coletasPendentes.length : 0 },
            { id: 'entregas', label: 'Entregas', icon: MapPin, badge: isRouteUnlocked ? entregasPendentes.length : 0 },
            { id: 'mais', label: 'Mais', icon: MoreHorizontal, badge: pendingAckTrip ? '!' : 0 },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active =
            tab === item.id ||
            (item.id === 'mais' && (tab === 'viagem' || tab === 'despesas'));
          const showBadge = item.badge === '!' || (typeof item.badge === 'number' && item.badge > 0);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative py-2 flex flex-col items-center gap-0.5 text-[11px] font-bold cursor-pointer transition-colors ${
                active ? 'text-[#F26522]' : 'text-[#52657E] hover:text-[#0B2245]'
              }`}
            >
              {active && (
                <span className="absolute top-0 left-6 right-6 h-[3px] bg-[#F26522] rounded-b-full" />
              )}
              <div className="relative">
                <Icon className="w-5 h-5" />
                {showBadge && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold font-mono flex items-center justify-center leading-none ${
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
      {/* Modal de Conclusão de Tarefa: Voltar para o Início */}
      {taskDonePrompt && (
        <div className="fixed inset-0 z-[70] bg-[#0B2245]/60 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white w-full sm:max-w-sm rounded-3xl p-6 text-center space-y-4 shadow-2xl border border-[#DCE5F0]">
            <div className="w-16 h-16 rounded-full bg-[#ECFDF5] border-2 border-[#A7F3D0] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9 text-[#059669]" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-black text-[#0B2245]">{taskDonePrompt.title}</h3>
              <p className="text-sm text-[#52657E] leading-snug">{taskDonePrompt.subtitle}</p>
            </div>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setTaskDonePrompt(null);
                  setTab('inicio');
                }}
                className="w-full h-14 rounded-2xl bg-gradient-to-b from-[#FF6E0A] to-[#EC5600] hover:from-[#F26505] hover:to-[#D94D00] text-white text-base font-black uppercase tracking-wide inline-flex items-center justify-center gap-2 shadow-[0_8px_18px_rgba(242,101,34,0.3)] cursor-pointer"
              >
                <Home className="w-5 h-5" />
                Voltar para o Início
              </button>
              <button
                type="button"
                onClick={() => setTaskDonePrompt(null)}
                className="w-full h-11 rounded-xl bg-[#F1F5FA] hover:bg-[#E2E8F0] text-[#0B2245] text-sm font-bold cursor-pointer"
              >
                {taskDonePrompt.stayLabel}
              </button>
            </div>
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

      <BarcodeScannerModal
        open={cameraScannerOpen}
        title="Bipar Entrega / NF-e"
        subtitle="Aponte a câmera para o código de barras da DANFE, etiqueta ou Minuta"
        onScan={(decodedText) => {
          const clean = decodedText.trim();
          const { doc } = matchMinutaByBarcodeWithFilter(deliveriesBase, clean, 'todos');
          if (doc) {
            if (doc.status === 'entregue') {
              setTab('entregas');
              setDeliveryFilter('entregues');
              setScanQuery(doc.numero);
              onNotify(`${doc.numero} já foi baixada anteriormente.`);
            } else if (doc.status === 'cancelada') {
              onNotify(`${doc.numero} está cancelada e não pode ser baixada.`, 'error');
            } else {
              setTab('entregas');
              setScanQuery('');
              openPodModal(doc);
              onNotify(`Documento localizado: ${doc.numero} — pronto para baixa!`);
            }
          } else {
            setTab('entregas');
            setDeliveryFilter('todas');
            setScanQuery(clean);
            onNotify(`Código "${clean.slice(0, 20)}" não encontrado nesta viagem.`, 'error');
          }
        }}
        onClose={() => setCameraScannerOpen(false)}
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
