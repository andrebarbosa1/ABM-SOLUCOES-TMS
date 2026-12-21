import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  QrCode,
  Smartphone,
  X,
} from 'lucide-react';
import { Driver } from '../lib/types';
import { PWAInstallButton } from './PWAInstallButton';
import { btnSecondaryCls, inputCls, Panel } from './UiPrimitives';

export const SHARED_APP_ORIGIN = (
  import.meta.env.VITE_APP_URL || 'https://abmsolucoes-tms.vercel.app'
).replace(/\/$/, '');

function getInitialOriginMode(): 'current' | 'public' {
  if (typeof window === 'undefined') return 'public';
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    return 'public';
  }
  return 'current';
}

function onlyDigits(raw?: string): string {
  return (raw ?? '').replace(/\D/g, '');
}

function normalizeWhatsPhone(raw?: string): string {
  const d = onlyDigits(raw);
  if (!d) return '';
  if (d.startsWith('55') && d.length >= 12) return d;
  if (d.length >= 10) return `55${d}`;
  return d;
}

export function DriverAppShareContent({
  drivers,
  onNotify,
  compact = false,
}: {
  drivers: Driver[];
  onNotify?: (msg: string, tone?: 'success' | 'error') => void;
  compact?: boolean;
}) {
  const [originMode, setOriginMode] = useState<'current' | 'public'>(getInitialOriginMode);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState(false);

  const driverAppUrl = useMemo(() => {
    const base =
      originMode === 'public'
        ? SHARED_APP_ORIGIN
        : typeof window !== 'undefined'
          ? window.location.origin
          : SHARED_APP_ORIGIN;
    return `${base.replace(/\/$/, '')}/?app=motorista`;
  }, [originMode]);

  useEffect(() => {
    let active = true;
    setQrError(false);
    QRCode.toDataURL(driverAppUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#1B242B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) {
          setQrDataUrl('');
          setQrError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [driverAppUrl]);

  const targetDriver = useMemo(
    () => drivers.find((d) => d.id === selectedDriverId) ?? null,
    [drivers, selectedDriverId],
  );

  const whatsappHref = useMemo(() => {
    const phone = normalizeWhatsPhone(targetDriver?.telefone);
    const greeting = targetDriver ? `Olá, ${targetDriver.nome.split(' ')[0]}!` : 'Olá!';
    const msg =
      `${greeting} Baixe e instale o *Brudam Motorista* pelo link:\n${driverAppUrl}\n\n` +
      'Ao abrir o app pela primeira vez, digite a *placa do seu veículo* cadastrada no sistema para vincular automaticamente suas viagens, entregas e coletas.';
    return phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [driverAppUrl, targetDriver]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(driverAppUrl);
      setCopied(true);
      onNotify?.('Link do App do Motorista copiado!');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onNotify?.('Não foi possível copiar automaticamente. Selecione e copie o campo.', 'error');
    }
  };

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      <div className={`flex ${compact ? 'flex-col sm:flex-row' : 'flex-col sm:flex-row'} gap-4 items-center`}>
        {/* QR Code */}
        <div className="shrink-0 flex flex-col items-center gap-2">
          <div className="w-[168px] h-[168px] bg-white border-2 border-[#232E36] rounded-lg p-2 flex items-center justify-center shadow-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR Code para baixar o App do Motorista"
                className="w-full h-full object-contain"
              />
            ) : qrError ? (
              <div className="text-[11px] text-red-700 text-center px-2">
                Erro ao gerar QR Code
              </div>
            ) : (
              <div className="text-[11px] text-slate-500">Gerando QR...</div>
            )}
          </div>
          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download="qr-brudam-motorista.png"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1565C0] hover:underline"
            >
              <Download className="w-3 h-3" />
              Baixar QR Code (PNG)
            </a>
          )}
        </div>

        {/* Link & Actions */}
        <div className="flex-1 min-w-0 w-full space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-bold text-[#173049] flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 text-[#F26522]" />
              Link direto de instalação
            </span>
            <div className="inline-flex rounded border border-[#B8C5D3] overflow-hidden text-[10px] bg-white">
              <button
                type="button"
                onClick={() => setOriginMode('public')}
                className={`px-2 py-0.5 font-semibold cursor-pointer ${
                  originMode === 'public' ? 'bg-[#232E36] text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Link público
              </button>
              <button
                type="button"
                onClick={() => setOriginMode('current')}
                className={`px-2 py-0.5 font-semibold cursor-pointer border-l border-[#B8C5D3] ${
                  originMode === 'current' ? 'bg-[#232E36] text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Endereço atual
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              readOnly
              value={driverAppUrl}
              onFocus={(e) => e.currentTarget.select()}
              className={`${inputCls} font-mono text-[11px] flex-1 min-w-0 bg-[#F8FAFC]`}
              aria-label="Link do App do Motorista"
            />
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="px-2.5 py-1.5 rounded bg-[#232E36] hover:bg-[#1B242B] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-600 mb-1">
              Enviar para um motorista específico (WhatsApp opcional):
            </label>
            <select
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className={`${inputCls} text-[11px]`}
            >
              <option value="">Escolher contato no WhatsApp</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}{d.telefone ? ` · ${d.telefone}` : ' (sem telefone)'}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2 pt-0.5">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              Enviar no WhatsApp
            </a>
            <a
              href="/?app=motorista"
              target="_blank"
              rel="noopener noreferrer"
              className={`${btnSecondaryCls} px-3 py-2 inline-flex items-center justify-center gap-1.5`}
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              Testar modo app
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <PWAInstallButton label="Instalar neste aparelho" showManualHint />
          </div>
        </div>
      </div>

      <div className="bg-[#FFF7F3] border border-[#FAD4BE] rounded-lg px-3 py-2 text-[11px] text-[#7C2D12] leading-relaxed">
        <strong>Como funciona para o motorista:</strong> ao escanear o QR Code ou abrir o link no celular,
        o app pode ser instalado na tela inicial. No primeiro acesso, o motorista digita a{' '}
        <strong>placa do veículo</strong> cadastrada no sistema (#437 / viagens) — após validar, a placa e o
        nome do motorista ficam <strong>bloqueados</strong> no aplicativo.
      </div>
    </div>
  );
}

export function DriverAppShareCard({
  drivers,
  onNotify,
  onOpenModal,
}: {
  drivers: Driver[];
  onNotify?: (msg: string, tone?: 'success' | 'error') => void;
  onOpenModal?: () => void;
}) {
  return (
    <Panel className="p-4 border-[#F26522]/45 bg-[#FFFDFB]">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#173049] flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-[#F26522]" />
            Baixar App do Motorista (Link & QR Code)
          </h2>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Envie para o motorista instalar no celular e ativar inserindo a placa cadastrada.
          </p>
        </div>
        {onOpenModal && (
          <button
            type="button"
            onClick={onOpenModal}
            className="px-2 py-1 rounded bg-[#232E36] hover:bg-[#1B242B] text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <QrCode className="w-3 h-3" />
            Ampliar QR
          </button>
        )}
      </div>
      <DriverAppShareContent drivers={drivers} onNotify={onNotify} compact />
    </Panel>
  );
}

export function DriverAppShareModal({
  open,
  drivers,
  onClose,
  onNotify,
}: {
  open: boolean;
  drivers: Driver[];
  onClose: () => void;
  onNotify?: (msg: string, tone?: 'success' | 'error') => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[110] bg-[#162638]/65 flex items-center justify-center p-4 no-print">
      <div className="bg-white w-full max-w-xl rounded-xl border border-[#7D97B5] shadow-2xl overflow-hidden">
        <div className="bg-[#232E36] text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-[#F26522] flex items-center justify-center font-extrabold text-xs">
              B
            </div>
            <div>
              <div className="text-xs font-bold">Baixar App do Motorista (Brudam Mobile)</div>
              <div className="text-[10px] text-slate-300">
                QR Code e link direto com ativação obrigatória pela placa do veículo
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
        <div className="p-5">
          <DriverAppShareContent drivers={drivers} onNotify={onNotify} />
        </div>
      </div>
    </div>
  );
}
