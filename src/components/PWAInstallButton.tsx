import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({
  variant = 'primary',
  label = 'Instalar App',
  className = '',
  showManualHint = false,
}: {
  variant?: 'primary' | 'light' | 'compact';
  label?: string;
  className?: string;
  showManualHint?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const baseCls =
    variant === 'compact'
      ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F26522] hover:bg-[#D95314] text-white text-[11px] font-bold cursor-pointer transition-colors shrink-0'
      : variant === 'light'
        ? 'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold cursor-pointer transition-colors'
        : 'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F26522] hover:bg-[#D95314] text-white text-xs font-bold cursor-pointer shadow-sm transition-colors';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`${baseCls} ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS || showManualHint) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`${baseCls} ${className}`}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>{isIOS ? 'Instalar no iPhone' : label}</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-[120] bg-[#162638]/70 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-sm rounded-xl overflow-hidden shadow-2xl border border-[#CBD5E1] text-[#0F172A]">
              <div className="bg-[#232E36] text-white px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Smartphone className="w-4 h-4 text-[#F26522]" />
                  <span>Instalar App do Motorista</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                  aria-label="Fechar instruções"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs leading-relaxed text-slate-700">
                {isIOS ? (
                  <>
                    <div className="font-bold text-[#173049]">No iPhone / iPad (Safari):</div>
                    <ol className="space-y-2 list-decimal list-inside">
                      <li>
                        Toque no botão <strong className="inline-flex items-center gap-1"><Share className="w-3 h-3 text-[#1565C0]" /> Compartilhar</strong> na barra do Safari.
                      </li>
                      <li>
                        Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
                      </li>
                      <li>
                        Confirme em <strong>Adicionar</strong> para criar o ícone do aplicativo.
                      </li>
                    </ol>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-[#173049]">No Android (Chrome) ou iPhone (Safari):</div>
                    <ol className="space-y-2 list-decimal list-inside">
                      <li>
                        <strong>Android / Chrome:</strong> abra o menu <strong>⋮</strong> do navegador e toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.
                      </li>
                      <li>
                        <strong>iPhone / Safari:</strong> toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.
                      </li>
                    </ol>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="w-full py-2 rounded-lg bg-[#232E36] hover:bg-[#1B242B] text-white text-xs font-bold cursor-pointer"
                >
                  Entendi
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
