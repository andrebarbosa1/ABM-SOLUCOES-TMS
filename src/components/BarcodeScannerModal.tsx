import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Flashlight,
  ImagePlus,
  Keyboard,
  RefreshCw,
  ScanBarcode,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  Html5Qrcode,
  Html5QrcodeSupportedFormats,
  type CameraDevice,
} from 'html5-qrcode';

export interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  continuous?: boolean;
  onScan: (decodedText: string) => void | Promise<void>;
  onClose: () => void;
}

const SUPPORTED_FORMATS: Html5QrcodeSupportedFormats[] = [
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
];

function playBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 250);
  } catch {
    // Ignore audio context restriction errors
  }
}

function triggerHaptic(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(90);
    }
  } catch {
    // Ignore unsupported vibration API
  }
}

export function BarcodeScannerModal({
  open,
  title = 'Leitor de Código de Barras',
  subtitle = 'Aponte a câmera para o código de barras da NF-e, Minuta ou etiqueta',
  continuous = false,
  onScan,
  onClose,
}: BarcodeScannerModalProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const readerId = `tms-barcode-reader-${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastReadRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const mountedRef = useRef(true);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);
  const soundEnabledRef = useRef(true);
  const continuousRef = useRef(continuous);

  onScanRef.current = onScan;
  onCloseRef.current = onClose;
  continuousRef.current = continuous;

  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [activeCameraIdx, setActiveCameraIdx] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastScanned, setLastScanned] = useState<string>('');
  const [manualMode, setManualMode] = useState(false);
  const [manualValue, setManualValue] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);

  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stopScanner = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
    } catch {
      // Ignore stop error if already stopped
    }
    try {
      inst.clear();
    } catch {
      // Ignore clear error
    }
  };

  const handleDecoded = (decodedText: string) => {
    const clean = decodedText.trim();
    if (!clean) return;

    const now = Date.now();
    // Prevent duplicate rapid reads of the exact same label
    if (
      lastReadRef.current.code === clean &&
      now - lastReadRef.current.at < (continuousRef.current ? 1600 : 1200)
    ) {
      return;
    }
    lastReadRef.current = { code: clean, at: now };

    if (soundEnabledRef.current) playBeep();
    triggerHaptic();

    if (mountedRef.current) {
      setLastScanned(clean);
      setSessionCount((prev) => prev + 1);
    }

    if (continuousRef.current) {
      void Promise.resolve(onScanRef.current(clean));
    } else {
      void stopScanner().finally(() => {
        void Promise.resolve(onScanRef.current(clean));
        onCloseRef.current();
      });
    }
  };

  const startScanner = async (preferredCameraId?: string) => {
    setStatus('starting');
    setErrorMsg('');
    setTorchOn(false);
    setTorchSupported(false);

    await stopScanner();

    if (!mountedRef.current) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setStatus('error');
      setErrorMsg(
        'Este navegador não permite acesso à câmera ao vivo. Use "Ler de foto" ou digite o código manualmente.',
      );
      return;
    }

    const html5Qrcode = new Html5Qrcode(readerId, {
      formatsToSupport: SUPPORTED_FORMATS,
      verbose: false,
    });
    scannerRef.current = html5Qrcode;

    const qrConfig = {
      fps: 12,
      qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
        const w = Math.min(Math.floor(viewfinderWidth * 0.88), 360);
        const h = Math.min(Math.floor(viewfinderHeight * 0.52), 200);
        return { width: Math.max(200, w), height: Math.max(110, h) };
      },
      aspectRatio: 1.5,
      disableFlip: false,
    };

    try {
      if (preferredCameraId) {
        await html5Qrcode.start(
          preferredCameraId,
          qrConfig,
          (text) => handleDecoded(text),
          () => undefined,
        );
      } else {
        try {
          await html5Qrcode.start(
            { facingMode: 'environment' },
            qrConfig,
            (text) => handleDecoded(text),
            () => undefined,
          );
        } catch {
          // Fallback to any available camera (e.g., laptop webcam)
          const list = await Html5Qrcode.getCameras().catch(() => []);
          if (!list.length) throw new Error('Nenhuma câmera encontrada neste dispositivo.');
          setCameras(list);
          await html5Qrcode.start(
            list[0].id,
            qrConfig,
            (text) => handleDecoded(text),
            () => undefined,
          );
        }
      }

      if (!mountedRef.current) {
        await stopScanner();
        return;
      }

      setStatus('scanning');

      // Populate available cameras list for switching (non-blocking)
      void Html5Qrcode.getCameras()
        .then((list) => {
          if (mountedRef.current && list.length > 0) {
            setCameras(list);
          }
        })
        .catch(() => undefined);

      // Check torch capability if supported on mobile
      try {
        const caps = html5Qrcode.getRunningTrackCameraCapabilities();
        const torchFeature = caps?.torchFeature?.();
        if (mountedRef.current && torchFeature && torchFeature.isSupported()) {
          setTorchSupported(true);
        }
      } catch {
        // Torch not supported on this camera/browser
      }
    } catch (err) {
      await stopScanner();
      if (!mountedRef.current) return;
      const raw = err instanceof Error ? err.message : String(err ?? '');
      const low = raw.toLowerCase();
      let msg =
        'Não foi possível iniciar a câmera. Use "Ler de foto" ou digite o código abaixo.';
      if (low.includes('permission') || low.includes('denied') || low.includes('notallowed')) {
        msg =
          'Permissão da câmera bloqueada. Autorize a câmera nas configurações do navegador ou use "Ler de foto".';
      } else if (low.includes('notfound') || low.includes('nenhuma câmera')) {
        msg =
          'Nenhuma câmera detectada neste dispositivo. Você pode ler de uma foto ou digitar o código.';
      } else if (low.includes('notreadable') || low.includes('in use')) {
        msg =
          'A câmera está em uso por outro aplicativo. Feche o outro app e tente novamente.';
      }
      setStatus('error');
      setErrorMsg(msg);
    }
  };

  useEffect(() => {
    if (!open) {
      void stopScanner();
      setLastScanned('');
      setSessionCount(0);
      setManualMode(false);
      setManualValue('');
      lastReadRef.current = { code: '', at: 0 };
      return;
    }

    const timer = window.setTimeout(() => {
      void startScanner();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      void stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, readerId]);

  if (!open) return null;

  const handleToggleTorch = async () => {
    const inst = scannerRef.current;
    if (!inst || !torchSupported) return;
    try {
      const caps = inst.getRunningTrackCameraCapabilities();
      const torchFeature = caps?.torchFeature?.();
      if (!torchFeature) return;
      const next = !torchOn;
      await torchFeature.apply(next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSwitchCamera = async () => {
    if (cameras.length < 2) return;
    const nextIdx = (activeCameraIdx + 1) % cameras.length;
    setActiveCameraIdx(nextIdx);
    await startScanner(cameras[nextIdx].id);
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReadingFile(true);
    setErrorMsg('');
    try {
      const tempScanner =
        scannerRef.current ??
        new Html5Qrcode(readerId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
      const result = await tempScanner.scanFile(file, false);
      if (result) {
        handleDecoded(result);
      } else {
        setErrorMsg('Nenhum código de barras encontrado na imagem.');
      }
    } catch {
      setErrorMsg(
        'Não foi possível ler o código nessa foto. Tente uma imagem mais nítida e bem iluminada.',
      );
      if (status !== 'scanning') setStatus('error');
    } finally {
      setReadingFile(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = manualValue.trim();
    if (!val) return;
    setManualValue('');
    handleDecoded(val);
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg bg-[#0F1B29] border border-[#334E68] rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[94vh] text-white">
        {/* Topo */}
        <div className="px-4 py-3 bg-[#0B1622] border-b border-[#243B53] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F26522] flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black leading-tight truncate">{title}</h2>
              <p className="text-[11px] text-slate-300 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar leitor"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Área da câmera */}
        <div className="relative bg-black flex-1 min-h-[270px] flex items-center justify-center overflow-hidden">
          <div
            id={readerId}
            className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
          />

          {status === 'starting' && (
            <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-2.5 px-6 text-center">
              <Camera className="w-8 h-8 text-[#F26522] animate-pulse" />
              <div className="text-sm font-bold">Abrindo câmera...</div>
              <div className="text-xs text-slate-300">
                Autorize o acesso à câmera caso o navegador solicite.
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="absolute inset-0 bg-[#0B1622]/95 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <Camera className="w-10 h-10 text-amber-400" />
              <div className="text-sm font-bold text-amber-200">{errorMsg}</div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void startScanner()}
                  className="px-3.5 py-2 rounded-lg bg-[#F26522] hover:bg-[#D95316] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Tentar câmera novamente
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  Ler de foto
                </button>
              </div>
            </div>
          )}

          {/* Feedback do último código bipado */}
          {lastScanned && (
            <div className="absolute top-3 left-3 right-3 px-3 py-2 rounded-xl bg-emerald-600/95 text-white shadow-lg flex items-center gap-2 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate font-mono">Lido: {lastScanned}</span>
              {continuous && sessionCount > 0 && (
                <span className="ml-auto bg-black/25 px-1.5 py-0.5 rounded font-mono text-[10px] shrink-0">
                  {sessionCount}x
                </span>
              )}
            </div>
          )}
        </div>

        {/* Barra de controles */}
        <div className="px-3 py-2.5 bg-[#0B1622] border-t border-[#243B53] space-y-2.5 shrink-0">
          <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold">
            <button
              type="button"
              disabled={!torchSupported}
              onClick={() => void handleToggleTorch()}
              className={`py-2 px-1 rounded-lg border flex flex-col items-center gap-1 cursor-pointer disabled:opacity-40 ${
                torchOn
                  ? 'bg-amber-400 text-[#0B1622] border-amber-300'
                  : 'bg-[#162739] text-slate-100 border-[#2C4763] hover:bg-[#1E354D]'
              }`}
            >
              <Flashlight className="w-4 h-4" />
              <span>Lanterna</span>
            </button>

            <button
              type="button"
              disabled={cameras.length < 2}
              onClick={() => void handleSwitchCamera()}
              className="py-2 px-1 rounded-lg border bg-[#162739] text-slate-100 border-[#2C4763] hover:bg-[#1E354D] flex flex-col items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Câmera</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="py-2 px-1 rounded-lg border bg-[#162739] text-slate-100 border-[#2C4763] hover:bg-[#1E354D] flex flex-col items-center gap-1 cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              <span>{soundEnabled ? 'Som ON' : 'Som OFF'}</span>
            </button>

            <button
              type="button"
              disabled={readingFile}
              onClick={() => fileInputRef.current?.click()}
              className="py-2 px-1 rounded-lg border bg-[#162739] text-slate-100 border-[#2C4763] hover:bg-[#1E354D] flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <ImagePlus className="w-4 h-4 text-[#F26522]" />
              <span>{readingFile ? 'Lendo...' : 'Foto'}</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handlePickFile(e)}
            className="hidden"
          />

          {/* Digitação manual rápida */}
          {manualMode ? (
            <form onSubmit={handleManualSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={manualValue}
                onChange={(e) => setManualValue(e.target.value)}
                placeholder="Digite a chave NF-e (44 díg.), Minuta ou AWB..."
                className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-white text-[#0F172A] text-xs font-mono font-bold outline-none"
              />
              <button
                type="submit"
                className="h-10 px-3.5 rounded-lg bg-[#F26522] hover:bg-[#D95316] text-white text-xs font-bold cursor-pointer shrink-0"
              >
                Usar
              </button>
              <button
                type="button"
                onClick={() => setManualMode(false)}
                className="h-10 px-2.5 rounded-lg bg-white/10 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                Cancelar
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setManualMode(true)}
                className="text-[11px] font-bold text-slate-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
                Digitar código manualmente
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                {continuous ? 'Concluir leitura' : 'Fechar'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
