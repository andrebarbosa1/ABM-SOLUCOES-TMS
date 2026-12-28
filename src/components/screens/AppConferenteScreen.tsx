import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Barcode,
  Boxes,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  History,
  Lock,
  Maximize2,
  MessageCircle,
  Minimize2,
  Package,
  QrCode,
  RefreshCw,
  ScanBarcode,
  Search,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import {
  addMinutaEventAndStatus,
  createRecord,
} from '../../lib/tmsService';
import {
  clampStr,
  formatKg,
  generateDocId,
  matchMinutaByBarcodeWithFilter,
  MINUTA_STATUS_META,
  OCORRENCIA_CODIGOS,
  parseNfeBarcode,
} from '../../lib/tmsUtils';
import {
  ConferenciaVolume,
  ConferenciaVolumeTipo,
  Minuta,
  TmsDataState,
} from '../../lib/types';
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { SHARED_APP_ORIGIN } from '../DriverAppShareCard';
import { PWAInstallButton } from '../PWAInstallButton';

type ConferenteTab = 'recebimento' | 'despacho' | 'ocorrencia' | 'historico';

const DOCAS_PADRAO = [
  'Recebimento 01',
  'Recebimento 02',
  'Doca 01',
  'Doca 02',
  'Doca 03',
  'Expedição 01',
  'Cross-Docking',
];

const OCORRENCIAS_CONFERENCIA = [
  { codigo: '04', motivo: 'Avaria parcial ou total de carga' },
  { codigo: '12', motivo: 'Falta de volume na conferência' },
  { codigo: '13', motivo: 'Sobra de volume não manifestado' },
  { codigo: '14', motivo: 'Etiqueta danificada ou ilegível' },
  { codigo: '15', motivo: 'Divergência de nota fiscal / peso' },
  ...OCORRENCIA_CODIGOS.filter((o) => !['01', '04'].includes(o.codigo)),
];

const TIPO_BADGE_META: Record<
  ConferenciaVolumeTipo,
  { label: string; cls: string }
> = {
  recebimento: { label: 'Recebimento', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  despacho: { label: 'Despacho', cls: 'bg-blue-100 text-[#0F4C81] border-blue-300' },
  carregamento: { label: 'Carregamento', cls: 'bg-indigo-100 text-indigo-900 border-indigo-300' },
  descarga: { label: 'Descarga', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  ocorrencia: { label: 'Ocorrência', cls: 'bg-red-100 text-red-900 border-red-300' },
};

function parseMinutaFromScan(minutas: Minuta[], rawInput: string): Minuta | null {
  const clean = rawInput.trim().toUpperCase();
  if (!clean) return null;
  const stripped = clean.replace(/[-/](?:V|VOL)?\d{1,3}$/i, '');
  if (stripped && stripped !== clean) {
    const byStripped = matchMinutaByBarcodeWithFilter(minutas, stripped, 'todos').doc;
    if (byStripped) return byStripped;
  }
  return matchMinutaByBarcodeWithFilter(minutas, clean, 'todos').doc;
}

interface ConferenteIdent {
  nome: string;
  doca: string;
  locked: boolean;
}

function loadIdent(uid: string, fallbackName?: string): ConferenteIdent {
  try {
    const raw = localStorage.getItem(`tms_conferente_ident_${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ConferenteIdent>;
      if (parsed && typeof parsed.nome === 'string') {
        return {
          nome: parsed.nome,
          doca: parsed.doca || 'Recebimento 01',
          locked: Boolean(parsed.locked && parsed.nome.trim().length >= 2),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    nome: fallbackName || '',
    doca: 'Recebimento 01',
    locked: false,
  };
}

function saveIdent(uid: string, ident: ConferenteIdent) {
  try {
    localStorage.setItem(`tms_conferente_ident_${uid}`, JSON.stringify(ident));
  } catch {
    // ignore storage errors
  }
}

export function ConferenteAppShareModal({
  open,
  onClose,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  onNotify?: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [originMode, setOriginMode] = useState<'current' | 'public'>(() => {
    if (typeof window === 'undefined') return 'public';
    const h = window.location.hostname;
    return h === 'localhost' || h === '127.0.0.1' ? 'public' : 'current';
  });
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const appUrl = useMemo(() => {
    const base =
      originMode === 'public'
        ? SHARED_APP_ORIGIN
        : typeof window !== 'undefined'
          ? window.location.origin
          : SHARED_APP_ORIGIN;
    return `${base.replace(/\/$/, '')}/?app=conferente`;
  }, [originMode]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toDataURL(appUrl, { width: 260, margin: 2, color: { dark: '#0F2C4C', light: '#FFFFFF' } })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, appUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      onNotify?.('Link do App do Conferente copiado!');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('Não foi possível copiar automaticamente.', 'error');
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Acesse e instale o *App de Conferência de Volumes* no celular:\n${appUrl}\n\nIdentifique seu nome e a doca para bipar recebimentos, despachos e ocorrências em tempo real.`,
  )}`;

  return (
    <div className="fixed inset-0 z-[130] bg-[#0E1E30]/65 flex items-center justify-center p-4 no-print">
      <div className="bg-white w-full max-w-lg rounded-xl border border-[#7D97B5] shadow-2xl overflow-hidden">
        <div className="bg-[#0F2C4C] text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-[#F26522] flex items-center justify-center">
              <ClipboardCheck className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-xs font-bold">App de Conferência de Volumes</div>
              <div className="text-[10px] text-slate-300">
                QR Code e link direto para conferentes biparem no celular
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col sm:flex-row gap-4 items-center">
          <div className="shrink-0 flex flex-col items-center gap-2">
            <div className="w-[160px] h-[160px] bg-white border-2 border-[#0F2C4C] rounded-lg p-2 flex items-center justify-center">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR Code App Conferente" className="w-full h-full object-contain" />
              ) : (
                <span className="text-[11px] text-slate-500">Gerando QR...</span>
              )}
            </div>
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download="qr-app-conferente.png"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1565C0] hover:underline"
              >
                <Download className="w-3 h-3" />
                Baixar QR Code
              </a>
            )}
          </div>

          <div className="flex-1 min-w-0 w-full space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0F2C4C]">Link direto</span>
              <div className="inline-flex rounded border border-[#B8C5D3] overflow-hidden text-[10px]">
                <button
                  type="button"
                  onClick={() => setOriginMode('public')}
                  className={`px-2 py-0.5 font-semibold cursor-pointer ${
                    originMode === 'public' ? 'bg-[#0F2C4C] text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  Público
                </button>
                <button
                  type="button"
                  onClick={() => setOriginMode('current')}
                  className={`px-2 py-0.5 font-semibold cursor-pointer border-l border-[#B8C5D3] ${
                    originMode === 'current' ? 'bg-[#0F2C4C] text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  Atual
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                readOnly
                value={appUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-[30px] flex-1 min-w-0 px-2 bg-[#F8FAFC] border border-[#94A3B8] rounded text-[11px] font-mono"
              />
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="h-[30px] px-2.5 rounded bg-[#0F2C4C] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
              <a
                href="/?app=conferente"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#94A3B8] text-[#0F2C4C] text-xs font-bold hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir App
              </a>
            </div>

            <PWAInstallButton label="Instalar neste aparelho" showManualHint />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AppConferenteScreen({
  uid,
  data,
  operatorName,
  onRefresh,
  onNotify,
  fullscreen = false,
  standalone = false,
  onToggleFullscreen,
}: {
  uid: string;
  data: TmsDataState;
  operatorName?: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  fullscreen?: boolean;
  standalone?: boolean;
  onToggleFullscreen?: () => void;
}) {
  const initialIdent = useMemo(() => loadIdent(uid, operatorName), [uid, operatorName]);
  const [conferenteNome, setConferenteNome] = useState(initialIdent.nome);
  const [doca, setDoca] = useState(initialIdent.doca);
  const [identLocked, setIdentLocked] = useState(initialIdent.locked);

  const [tab, setTab] = useState<ConferenteTab>('recebimento');
  const [selectedManifestoId, setSelectedManifestoId] = useState('');
  const [updateStatus, setUpdateStatus] = useState(true);
  const [barcode, setBarcode] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'todos' | ConferenciaVolumeTipo>('todos');
  const [historySearch, setHistorySearch] = useState('');

  // Campos de ocorrência
  const [occCodigo, setOccCodigo] = useState('04');
  const [occObs, setOccObs] = useState('');
  const [occManualMinutaId, setOccManualMinutaId] = useState('');
  const [occVolumesAfetados, setOccVolumesAfetados] = useState('1');

  const inputRef = useRef<HTMLInputElement>(null);

  const funcionarios = useMemo(
    () =>
      data.cadastrosGerais
        .filter((c) => c.categoria === 'funcionario' && c.ativo)
        .sort((a, b) => a.nome.localeCompare(b.nome)),
    [data.cadastrosGerais],
  );

  const activeManifestos = useMemo(
    () => data.manifestos.filter((mf) => mf.status === 'aberto' || mf.status === 'em_viagem'),
    [data.manifestos],
  );

  const selectedManifesto = useMemo(
    () => activeManifestos.find((mf) => mf.id === selectedManifestoId) ?? null,
    [activeManifestos, selectedManifestoId],
  );

  const queueMinutas = useMemo(() => {
    const valid = data.minutas.filter((m) => m.status !== 'cancelada');
    if (tab === 'despacho' && selectedManifesto) {
      const idSet = new Set(selectedManifesto.minutaIds);
      return valid.filter((m) => idSet.has(m.id));
    }
    return valid;
  }, [data.minutas, tab, selectedManifesto]);

  // Leituras salvas no Firestore (ordenadas da mais recente para a mais antiga)
  const conferencias = useMemo(() => {
    const list = [...(data.conferenciasVolumes ?? [])];
    list.sort((a, b) => (b.dataHora || '').localeCompare(a.dataHora || ''));
    return list;
  }, [data.conferenciasVolumes]);

  // Mapa rápido das minutas conferidas hoje ou no modo atual
  const scannedIdsInSession = useMemo(() => {
    const map = new Map<string, ConferenciaVolume>();
    conferencias.forEach((c) => {
      if (!c.minutaId) return;
      if (tab === 'recebimento' && (c.tipo === 'recebimento' || c.tipo === 'descarga')) {
        if (!map.has(c.minutaId)) map.set(c.minutaId, c);
      } else if (tab === 'despacho' && (c.tipo === 'despacho' || c.tipo === 'carregamento')) {
        if (!map.has(c.minutaId)) map.set(c.minutaId, c);
      }
    });
    return map;
  }, [conferencias, tab]);

  const myStatsToday = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const todayList = conferencias.filter((c) => (c.dataHora || '').slice(0, 10) === today);
    return {
      recebimentos: todayList.filter((c) => c.tipo === 'recebimento' || c.tipo === 'descarga').length,
      despachos: todayList.filter((c) => c.tipo === 'despacho' || c.tipo === 'carregamento').length,
      ocorrencias: todayList.filter((c) => c.tipo === 'ocorrencia').length,
      volumesTotal: todayList.reduce((acc, c) => acc + (c.volumes || 0), 0),
    };
  }, [conferencias]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return conferencias.filter((c) => {
      if (historyFilter !== 'todos' && c.tipo !== historyFilter) return false;
      if (!q) return true;
      return `${c.conferenteNome} ${c.minutaNumero} ${c.numeroNfe ?? ''} ${c.doca} ${c.manifestoNumero ?? ''} ${c.destinatario ?? ''} ${c.ocorrenciaMotivo ?? ''} ${c.observacao ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [conferencias, historyFilter, historySearch]);

  const handleLockIdent = () => {
    const cleanNome = conferenteNome.trim();
    if (cleanNome.length < 2) {
      onNotify('Informe o nome do conferente para iniciar.', 'error');
      return;
    }
    const next: ConferenteIdent = { nome: cleanNome, doca, locked: true };
    setIdentLocked(true);
    saveIdent(uid, next);
    onNotify(`Conferente ${cleanNome} identificado em ${doca}.`);
  };

  const handleUnlockIdent = () => {
    setIdentLocked(false);
    saveIdent(uid, { nome: conferenteNome, doca, locked: false });
  };

  const effectiveNome = conferenteNome.trim() || operatorName || 'Conferente';

  const registerScan = async (rawValue: string) => {
    const raw = rawValue.trim();
    if (!raw) return;

    if (!identLocked) {
      setFeedback({ ok: false, msg: 'Confirme o nome do conferente acima antes de bipar.' });
      onNotify('Confirme seu nome antes de iniciar a bipagem.', 'error');
      return;
    }

    if (tab === 'ocorrencia') {
      const m = parseMinutaFromScan(data.minutas, raw);
      if (m) {
        setOccManualMinutaId(m.id);
        setOccVolumesAfetados(String(Math.max(1, m.volumes || 1)));
        setFeedback({ ok: true, msg: `${m.numero} selecionada. Preencha o motivo e salve a ocorrência.` });
      } else {
        setFeedback({ ok: false, msg: `Código "${raw}" não localizado. Selecione a minuta na lista abaixo.` });
      }
      setBarcode('');
      return;
    }

    const isRec = tab === 'recebimento';
    const match = parseMinutaFromScan(queueMinutas, raw);
    const anyMatch = match ? null : parseMinutaFromScan(data.minutas, raw);

    if (!match) {
      const parsed = parseNfeBarcode(raw);
      const msg = anyMatch
        ? `${anyMatch.numero} encontrada, mas não pertence ao manifesto selecionado.`
        : parsed.isChave44
          ? `NF-e ${parsed.numeroNfe} não localizada no sistema.`
          : `Código "${raw}" não localizado nas minutas ativas.`;
      setFeedback({ ok: false, msg });
      onNotify(msg, 'error');
      setBarcode('');
      inputRef.current?.focus();
      return;
    }

    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const confId = generateDocId('CONF');
      const volQty = Math.max(1, match.volumes || 1);
      await createRecord('conferencias_volumes', confId, uid, {
        tipo: isRec ? 'recebimento' : 'despacho',
        origem: 'app_conferente',
        conferenteNome: clampStr(effectiveNome, 120),
        doca: clampStr(doca, 60),
        minutaId: match.id,
        minutaNumero: clampStr(match.numero, 30),
        numeroNfe: clampStr(match.numeroNfe || '', 44),
        destinatario: clampStr(match.destinatario || '', 140),
        destino: clampStr(match.destino || '', 100),
        volumes: volQty,
        pesoKg: match.pesoKg || 0,
        codigoLido: clampStr(raw, 80),
        manifestoNumero: clampStr(selectedManifesto?.numero || '', 30),
        observacao: '',
        dataHora: nowIso,
      });

      const nextStatus =
        !isRec && updateStatus && match.status === 'emitida'
          ? 'em_transito'
          : match.status;

      await addMinutaEventAndStatus(uid, match.id, nextStatus, {
        codigo: isRec ? 'CONF_REC' : 'CONF_DESP',
        titulo: isRec ? 'Conferência de recebimento' : 'Conferência de despacho',
        local: `${doca}${selectedManifesto ? ` · ${selectedManifesto.numero}` : ''}`,
        detalhe: `${isRec ? 'Recebido' : 'Despachado'} (${volQty} vol) por ${effectiveNome} via App Conferente. Código: ${raw}.`,
      });

      const msg = `${match.numero} (${volQty} vol) ${isRec ? 'RECEBIDO' : 'DESPACHADO'} por ${effectiveNome}!`;
      setFeedback({ ok: true, msg });
      onNotify(msg);
      await onRefresh();
    } catch {
      const msg = 'Erro ao salvar conferência no servidor.';
      setFeedback({ ok: false, msg });
      onNotify(msg, 'error');
    } finally {
      setBusy(false);
      setBarcode('');
      inputRef.current?.focus();
    }
  };

  const handleSaveOcorrencia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identLocked) {
      onNotify('Confirme seu nome antes de registrar a ocorrência.', 'error');
      return;
    }
    const targetMinuta = data.minutas.find((m) => m.id === occManualMinutaId);
    if (!targetMinuta) {
      onNotify('Selecione ou bipe uma minuta.', 'error');
      return;
    }
    const occInfo =
      OCORRENCIAS_CONFERENCIA.find((o) => o.codigo === occCodigo) ?? OCORRENCIAS_CONFERENCIA[0];
    const obsClean = occObs.trim() || occInfo.motivo;
    const volAfetados = Math.max(1, Math.round(Number(occVolumesAfetados) || 1));

    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const confId = generateDocId('CONF');
      await createRecord('conferencias_volumes', confId, uid, {
        tipo: 'ocorrencia',
        origem: 'app_conferente',
        conferenteNome: clampStr(effectiveNome, 120),
        doca: clampStr(doca, 60),
        minutaId: targetMinuta.id,
        minutaNumero: clampStr(targetMinuta.numero, 30),
        numeroNfe: clampStr(targetMinuta.numeroNfe || '', 44),
        destinatario: clampStr(targetMinuta.destinatario || '', 140),
        destino: clampStr(targetMinuta.destino || '', 100),
        volumes: volAfetados,
        pesoKg: targetMinuta.pesoKg || 0,
        codigoLido: clampStr(targetMinuta.numero, 80),
        manifestoNumero: clampStr(selectedManifesto?.numero || '', 30),
        ocorrenciaCodigo: occInfo.codigo,
        ocorrenciaMotivo: clampStr(occInfo.motivo, 120),
        observacao: clampStr(obsClean, 400),
        dataHora: nowIso,
      });

      // Também cria ocorrência real no módulo Ocorrências / CRM (se a minuta não estiver entregue)
      if (targetMinuta.status !== 'entregue') {
        const occId = generateDocId('OCC');
        await createRecord('ocorrencias', occId, uid, {
          minutaId: targetMinuta.id,
          minutaNumero: targetMinuta.numero,
          codigo: occInfo.codigo.slice(0, 10),
          motivo: clampStr(occInfo.motivo, 120),
          descricao: clampStr(`[App Conferente · ${doca} · ${effectiveNome}] ${obsClean}`, 500),
          responsavel: clampStr(effectiveNome, 100),
          resolucao: '',
          status: 'aberta',
          etapaCrm: 'nova',
          prioridade: occInfo.codigo === '04' || occInfo.codigo === '12' ? 'alta' : 'media',
          clienteNome: clampStr(targetMinuta.destinatario || '', 140),
          origem: 'interno',
        });
      }

      await addMinutaEventAndStatus(
        uid,
        targetMinuta.id,
        targetMinuta.status === 'entregue' ? 'entregue' : 'ocorrencia',
        {
          codigo: 'CONF_OCORR',
          titulo: `Ocorrência conferência (${occInfo.codigo})`,
          local: doca,
          detalhe: `${occInfo.motivo} — ${obsClean} (${volAfetados} vol). Registrado por ${effectiveNome} via App Conferente.`,
        },
      );

      setFeedback({ ok: true, msg: `Ocorrência registrada em ${targetMinuta.numero} por ${effectiveNome}!` });
      onNotify(`Ocorrência registrada em ${targetMinuta.numero}.`);
      setOccObs('');
      setOccManualMinutaId('');
      await onRefresh();
    } catch {
      onNotify('Falha ao registrar ocorrência.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const shellClass = fullscreen
    ? 'fixed inset-0 z-[90] bg-[#EEF3F8] flex flex-col overflow-hidden'
    : 'w-full max-w-[460px] mx-auto bg-[#EEF3F8] border-2 border-[#0F2C4C] rounded-2xl shadow-2xl overflow-hidden flex flex-col min-h-[620px] max-h-[82vh]';

  return (
    <div className={standalone ? 'min-h-screen bg-[#0F2C4C]' : 'py-2'}>
      <div className={shellClass}>
        {/* Cabeçalho do App */}
        <div className="bg-[#0F2C4C] text-white px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F26522] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4.5 h-4.5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-bold leading-tight truncate">
                App do Conferente
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                {identLocked ? `${effectiveNome} · ${doca}` : 'Identifique-se para iniciar'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              title="QR Code e Link do App"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              title="Atualizar dados"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            {onToggleFullscreen && !standalone && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                title={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Bloco de identificação do Conferente */}
        <div className="bg-white border-b border-[#CBD5E1] px-3 py-2 shrink-0">
          {!identLocked ? (
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase text-[#0F2C4C] flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-[#F26522]" />
                Quem está conferindo?
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <input
                  list="lista-conferentes-app"
                  value={conferenteNome}
                  onChange={(e) => setConferenteNome(e.target.value)}
                  placeholder="Nome do conferente..."
                  className="h-[34px] px-2.5 border border-[#94A3B8] rounded-lg text-xs text-[#0F172A] bg-white outline-none focus:border-[#F26522]"
                />
                <datalist id="lista-conferentes-app">
                  {funcionarios.map((f) => (
                    <option key={f.id} value={f.nome} />
                  ))}
                </datalist>
                <select
                  value={doca}
                  onChange={(e) => setDoca(e.target.value)}
                  className="h-[34px] px-2 border border-[#94A3B8] rounded-lg text-xs text-[#0F172A] bg-white outline-none focus:border-[#F26522]"
                >
                  {DOCAS_PADRAO.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleLockIdent}
                className="w-full h-[34px] rounded-lg bg-[#0F2C4C] hover:bg-[#163B63] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Confirmar e Travar Conferente
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs shrink-0">
                  {effectiveNome.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0F2C4C] truncate flex items-center gap-1">
                    {effectiveNome}
                    <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
                  </div>
                  <div className="text-[10px] text-slate-600 truncate">Posto: {doca}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleUnlockIdent}
                className="px-2 py-1 rounded border border-[#CBD5E1] bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Unlock className="w-3 h-3" />
                Trocar
              </button>
            </div>
          )}
        </div>

        {/* Mini KPIs do dia */}
        <div className="grid grid-cols-4 gap-1 px-3 py-1.5 bg-[#DCE6F2] border-b border-[#B8CBE0] shrink-0 text-center">
          <div className="bg-white/90 rounded py-1 border border-[#C0D1E4]">
            <div className="text-[9px] font-bold uppercase text-emerald-700">Receb.</div>
            <div className="text-sm font-bold font-mono text-emerald-800">{myStatsToday.recebimentos}</div>
          </div>
          <div className="bg-white/90 rounded py-1 border border-[#C0D1E4]">
            <div className="text-[9px] font-bold uppercase text-[#0F4C81]">Desp.</div>
            <div className="text-sm font-bold font-mono text-[#0F4C81]">{myStatsToday.despachos}</div>
          </div>
          <div className="bg-white/90 rounded py-1 border border-[#C0D1E4]">
            <div className="text-[9px] font-bold uppercase text-red-700">Ocorr.</div>
            <div className="text-sm font-bold font-mono text-red-700">{myStatsToday.ocorrencias}</div>
          </div>
          <div className="bg-white/90 rounded py-1 border border-[#C0D1E4]">
            <div className="text-[9px] font-bold uppercase text-slate-600">Vols</div>
            <div className="text-sm font-bold font-mono text-slate-800">{myStatsToday.volumesTotal}</div>
          </div>
        </div>

        {/* Conteúdo da aba */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {feedback && (
            <div
              className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 border ${
                feedback.ok
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                  : 'bg-red-50 text-red-900 border-red-300'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-700" />
              )}
              <span className="flex-1">{feedback.msg}</span>
              <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {(tab === 'recebimento' || tab === 'despacho') && (
            <>
              <div className="bg-white border border-[#CBD5E1] rounded-xl p-3 space-y-2.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                    {tab === 'recebimento' ? (
                      <ArrowDownToLine className="w-4 h-4 text-emerald-700" />
                    ) : (
                      <ArrowUpFromLine className="w-4 h-4 text-[#0F4C81]" />
                    )}
                    {tab === 'recebimento' ? 'Receber Volumes' : 'Despachar Volumes'}
                  </span>
                  {tab === 'despacho' && (
                    <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={updateStatus}
                        onChange={(e) => setUpdateStatus(e.target.checked)}
                        className="accent-[#0F2C4C]"
                      />
                      Em trânsito
                    </label>
                  )}
                </div>

                {tab === 'despacho' && (
                  <select
                    value={selectedManifestoId}
                    onChange={(e) => setSelectedManifestoId(e.target.value)}
                    className="w-full h-[36px] px-2.5 border border-[#94A3B8] rounded-lg text-xs bg-white text-[#0F172A]"
                  >
                    <option value="">Todos os volumes (sem filtro de manifesto)</option>
                    {activeManifestos.map((mf) => (
                      <option key={mf.id} value={mf.id}>
                        {mf.numero} · {mf.veiculoPlaca} ({mf.minutaIds.length} doc)
                      </option>
                    ))}
                  </select>
                )}

                {/* Botão principal grande para câmera (mobile) */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (!identLocked) {
                      onNotify('Confirme seu nome antes de abrir a câmera.', 'error');
                      return;
                    }
                    setCameraOpen(true);
                  }}
                  className="w-full h-[52px] rounded-xl bg-[#F26522] hover:bg-[#D95314] text-white text-sm font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-5 h-5" />
                  Bipar com Câmera (Contínuo)
                </button>

                {/* Entrada manual / leitor USB */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void registerScan(barcode);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <div className="relative flex-1 min-w-0">
                    <Barcode className="w-4 h-4 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      ref={inputRef}
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      placeholder="Etiqueta, MIN-01001 ou NF-e..."
                      className="w-full h-[38px] pl-8 pr-2.5 border border-[#94A3B8] rounded-lg text-xs font-mono bg-white text-[#0F172A] outline-none focus:border-[#F26522]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-[38px] px-3.5 rounded-lg bg-[#0F2C4C] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    <ScanBarcode className="w-4 h-4" />
                    OK
                  </button>
                </form>
              </div>

              {/* Lista de volumes/minutas da fila */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#334155] px-0.5">
                  <span>Fila ({queueMinutas.length} doc)</span>
                  <span className="text-[10px] font-normal text-slate-500">Toque para conferir rápido</span>
                </div>
                {queueMinutas.length === 0 ? (
                  <div className="bg-white border border-dashed border-[#94A3B8] rounded-xl p-6 text-center text-xs text-slate-500">
                    <Boxes className="w-6 h-6 mx-auto mb-1 text-slate-400" />
                    Nenhum documento na fila.
                  </div>
                ) : (
                  queueMinutas.slice(0, 40).map((m) => {
                    const checked = scannedIdsInSession.get(m.id);
                    const meta = MINUTA_STATUS_META[m.status];
                    return (
                      <div
                        key={m.id}
                        className={`bg-white border rounded-xl p-2.5 flex items-center justify-between gap-2 ${
                          checked ? 'border-emerald-400 bg-emerald-50/40' : 'border-[#CBD5E1]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-xs text-[#0F2C4C]">
                              {m.numero}
                            </span>
                            <span className="text-[10px] font-mono bg-slate-100 px-1.5 rounded text-slate-700">
                              {m.volumes || 1} vol · {formatKg(m.pesoKg || 0)}
                            </span>
                            <span className={`px-1.5 rounded border text-[9px] font-bold ${meta.colorClass}`}>
                              {meta.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-700 truncate mt-0.5">
                            {m.destinatario}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            NF {m.numeroNfe || '—'} · {m.destino}
                          </div>
                          {checked && (
                            <div className="text-[10px] text-emerald-800 font-semibold mt-0.5 truncate">
                              ✓ {TIPO_BADGE_META[checked.tipo].label} por {checked.conferenteNome} ({new Date(checked.dataHora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void registerScan(m.numero)}
                          className={`h-[34px] px-2.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-60 ${
                            checked
                              ? 'bg-emerald-600 text-white'
                              : tab === 'recebimento'
                                ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                : 'bg-[#0F2C4C] hover:bg-[#163B63] text-white'
                          }`}
                        >
                          {checked ? 'Rebipar' : tab === 'recebimento' ? 'Receber' : 'Despachar'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {tab === 'ocorrencia' && (
            <form
              onSubmit={handleSaveOcorrencia}
              className="bg-white border border-red-200 rounded-xl p-3 space-y-2.5 shadow-sm"
            >
              <div className="text-xs font-bold text-red-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Registrar Ocorrência na Conferência
              </div>

              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="w-full h-[42px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Bipar Volume com Problema
              </button>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                  Minuta / Documento *
                </label>
                <select
                  required
                  value={occManualMinutaId}
                  onChange={(e) => {
                    setOccManualMinutaId(e.target.value);
                    const found = data.minutas.find((m) => m.id === e.target.value);
                    if (found) setOccVolumesAfetados(String(Math.max(1, found.volumes || 1)));
                  }}
                  className="w-full h-[36px] px-2 border border-[#94A3B8] rounded-lg text-xs bg-white"
                >
                  <option value="">Selecione a minuta...</option>
                  {data.minutas
                    .filter((m) => m.status !== 'cancelada')
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.numero} — {m.destinatario} ({m.volumes || 1} vol)
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    Motivo da Ocorrência *
                  </label>
                  <select
                    value={occCodigo}
                    onChange={(e) => setOccCodigo(e.target.value)}
                    className="w-full h-[36px] px-2 border border-[#94A3B8] rounded-lg text-xs bg-white"
                  >
                    {OCORRENCIAS_CONFERENCIA.map((o) => (
                      <option key={o.codigo} value={o.codigo}>
                        {o.codigo} — {o.motivo}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    Vols afetados
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={occVolumesAfetados}
                    onChange={(e) => setOccVolumesAfetados(e.target.value)}
                    className="w-full h-[36px] px-2 border border-[#94A3B8] rounded-lg text-xs font-mono bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                  Descrição / Observação
                </label>
                <textarea
                  rows={3}
                  value={occObs}
                  onChange={(e) => setOccObs(e.target.value)}
                  placeholder="Descreva avaria, falta, divergência..."
                  className="w-full p-2 border border-[#94A3B8] rounded-lg text-xs bg-white outline-none focus:border-red-500"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-[40px] rounded-lg bg-[#0F2C4C] hover:bg-[#163B63] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Salvar Ocorrência (Conferência + SAC)
              </button>
            </form>
          )}

          {tab === 'historico' && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Buscar por conferente, minuta, doca..."
                  className="w-full h-[34px] pl-8 pr-2 bg-white border border-[#94A3B8] rounded-lg text-xs"
                />
              </div>
              <div className="flex gap-1 overflow-x-auto pb-0.5 text-[10px] font-bold">
                {([
                  ['todos', 'Todas'],
                  ['recebimento', 'Receb.'],
                  ['despacho', 'Desp.'],
                  ['ocorrencia', 'Ocorr.'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setHistoryFilter(key)}
                    className={`px-2.5 py-1 rounded-full border whitespace-nowrap cursor-pointer ${
                      historyFilter === key
                        ? 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                        : 'bg-white text-slate-700 border-[#CBD5E1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {filteredHistory.length === 0 ? (
                <div className="bg-white border border-dashed border-[#94A3B8] rounded-xl p-6 text-center text-xs text-slate-500">
                  <Package className="w-6 h-6 mx-auto mb-1 text-slate-400" />
                  Nenhuma leitura registrada ainda.
                </div>
              ) : (
                filteredHistory.slice(0, 80).map((c) => {
                  const meta = TIPO_BADGE_META[c.tipo];
                  return (
                    <div key={c.id} className="bg-white border border-[#CBD5E1] rounded-xl p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {new Date(c.dataHora).toLocaleString('pt-BR')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="font-mono font-bold text-[#0F2C4C]">{c.minutaNumero}</span>
                        <span className="font-mono text-[11px] font-bold">{c.volumes} vol</span>
                      </div>
                      <div className="text-[11px] text-slate-700 mt-0.5">
                        <strong>{c.conferenteNome}</strong> · {c.doca}
                        {c.manifestoNumero ? ` · ${c.manifestoNumero}` : ''}
                      </div>
                      {c.ocorrenciaMotivo && (
                        <div className="text-[10px] text-red-700 font-semibold mt-0.5">
                          {c.ocorrenciaCodigo} — {c.ocorrenciaMotivo}
                          {c.observacao ? `: ${c.observacao}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Navegação inferior mobile */}
        <div className="bg-white border-t border-[#CBD5E1] grid grid-cols-4 shrink-0">
          {([
            ['recebimento', 'Receber', ArrowDownToLine],
            ['despacho', 'Despachar', ArrowUpFromLine],
            ['ocorrencia', 'Ocorrência', AlertTriangle],
            ['historico', 'Leituras', History],
          ] as const).map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  setFeedback(null);
                }}
                className={`py-2 flex flex-col items-center gap-0.5 text-[10px] font-bold cursor-pointer transition-colors ${
                  active
                    ? key === 'ocorrencia'
                      ? 'text-red-700 bg-red-50'
                      : 'text-[#0F2C4C] bg-[#EAF2FA]'
                    : 'text-slate-500 hover:text-[#0F2C4C]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <BarcodeScannerModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        title={
          tab === 'recebimento'
            ? 'Bipar Recebimento'
            : tab === 'despacho'
              ? 'Bipar Despacho'
              : 'Bipar Volume (Ocorrência)'
        }
        subtitle={`Conferente: ${effectiveNome} · ${doca}`}
        continuous={tab !== 'ocorrencia'}
        onScan={(code) => void registerScan(code)}
      />

      <ConferenteAppShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        onNotify={(msg, tone) => onNotify(msg, tone)}
      />
    </div>
  );
}
