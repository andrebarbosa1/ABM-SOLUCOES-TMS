import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Lock, ArrowRight, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

const HUB_IMAGE_URL = '/src/assets/images/brudam_login_hub_1797619600082.jpg';

export function LoginView() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao entrar com Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Não foi possível concluir o acesso com sua conta Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen brudam-desktop-canvas flex flex-col items-center justify-center p-4 overflow-hidden">
      {/* Subtle architectural logistics background */}
      {!imgFailed && (
        <img
          src={HUB_IMAGE_URL}
          alt="Centro de distribuição logística"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-multiply"
        />
      )}

      {/* Classic Desktop Login Dialog */}
      <div className="relative z-10 w-full max-w-[420px] bg-[#EBF1F8] rounded-[2px] overflow-hidden border border-[#5B7A9E] brudam-window-shadow">
        <div className="brudam-app-titlebar px-3 py-1.5 flex items-center justify-between select-none">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-[2px] bg-[#F26522] text-white text-[10px] font-extrabold flex items-center justify-center">
              B
            </span>
            <span className="text-[12px] font-bold tracking-tight text-white">
              Brudam TMS — Autenticação
            </span>
          </div>
          <span className="text-[10px] text-slate-300 font-mono">Desktop MDI</span>
        </div>
        <div className="h-[2px] bg-[#F26522]" />

        <div className="px-6 pt-6 pb-5 bg-[#F4F7FC]">
          {/* Brudam Signature Wordmark */}
          <div className="flex items-center gap-3 pb-4 mb-4 border-b border-[#B9CAE0]">
            <div className="w-11 h-11 rounded-[2px] bg-[#F26522] border border-[#C2410C] text-white flex items-center justify-center font-extrabold text-2xl tracking-tight shrink-0">
              B
            </div>
            <div className="leading-tight">
              <div className="text-xl font-extrabold tracking-tight text-[#162C42]">
                brudam
              </div>
              <div className="text-[11px] font-bold text-[#F26522]">
                TMS Rodoviário &amp; Aéreo
              </div>
              <div className="text-[11px] text-[#45607B]">
                Sistema Integrado de Gestão de Transportes
              </div>
            </div>
          </div>

          <p className="text-xs text-[#28425C] mb-4 leading-relaxed">
            Informe sua credencial Google para inicializar o ambiente operacional da transportadora.
          </p>

          {error && (
            <div className="mb-3 p-2 text-xs text-red-800 bg-red-50 border border-red-300 rounded-[2px]">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-b from-[#FF7B3B] to-[#E55615] hover:from-[#F26522] hover:to-[#C8470F] border border-[#C2410C] rounded-[2px] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{loading ? 'Autenticando...' : 'Entrar com Google'}</span>
            {!loading && <ArrowRight className="w-3.5 h-3.5" />}
          </button>

          <div className="mt-4 pt-3 border-t border-[#C5D4E5] grid grid-cols-2 gap-y-1.5 text-[11px] text-[#2B4662]">
            <div>
              <span className="font-mono font-bold text-[#F26522]">#001</span> Emitir Minuta / CT-e
            </div>
            <div>
              <span className="font-mono font-bold text-[#F26522]">#126</span> Rastreamento
            </div>
            <div>
              <span className="font-mono font-bold text-[#F26522]">#130</span> Controle de Viagens
            </div>
            <div>
              <span className="font-mono font-bold text-[#F26522]">#382</span> Coletas &amp; Ordens
            </div>
          </div>
        </div>

        <div className="px-4 py-2 bg-[#DCE6F2] border-t border-[#9EB4CF] flex items-center justify-between text-[11px] text-[#28425C]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            Acesso autenticado
          </span>
          <span className="font-mono text-[#45607B]">Ctrl + Espaço</span>
        </div>
      </div>
    </div>
  );
}
