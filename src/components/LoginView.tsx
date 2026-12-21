import React, { useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { auth, formatAuthErrorPtBr, googleProvider } from '../lib/firebase';
import { resolveLoginEmail } from '../lib/permissions';

const HUB_IMAGE_URL = '/src/assets/images/brudam_login_hub_1797619600082.jpg';

export function LoginView() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'none' | 'credentials' | 'google'>('none');
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleCredentialsSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const email = resolveLoginEmail(identifier);
    if (!email) {
      setError('Informe seu usuário ou e-mail.');
      return;
    }
    if (password.length < 6) {
      setError('Informe uma senha com pelo menos 6 caracteres.');
      return;
    }
    setLoadingMode('credentials');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      const msg = formatAuthErrorPtBr(err);
      if (msg) setError(msg);
    } finally {
      setLoadingMode('none');
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoadingMode('google');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = formatAuthErrorPtBr(err);
      if (msg) setError(msg);
    } finally {
      setLoadingMode('none');
    }
  };

  const busy = loadingMode !== 'none';

  return (
    <div className="relative min-h-screen brudam-desktop-canvas flex flex-col items-center justify-center p-4 overflow-hidden">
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

        <div className="px-6 pt-5 pb-5 bg-[#F4F7FC]">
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

          <form onSubmit={(e) => void handleCredentialsSignIn(e)} className="space-y-3">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-[11px] font-bold text-[#28425C] mb-1"
              >
                Usuário ou e-mail
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-[#45607B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Ex.: joao.silva ou joao@empresa.com"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white text-[#0F172A] border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:border-[#F26522]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[11px] font-bold text-[#28425C] mb-1"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-[#45607B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Digite sua senha"
                  className="w-full pl-8 pr-9 py-1.5 text-xs bg-white text-[#0F172A] border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:border-[#F26522]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#45607B] hover:text-[#162C42] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-2 text-[11px] leading-snug text-red-800 bg-red-50 border border-red-300 rounded-[2px]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-b from-[#FF7B3B] to-[#E55615] hover:from-[#F26522] hover:to-[#C8470F] border border-[#C2410C] rounded-[2px] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{loadingMode === 'credentials' ? 'Entrando...' : 'Entrar com Usuário e Senha'}</span>
              {loadingMode !== 'credentials' && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </form>

          <div className="my-3.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-[#5B7A9E]">
            <span className="h-[1px] flex-1 bg-[#B9CAE0]" />
            <span>ou</span>
            <span className="h-[1px] flex-1 bg-[#B9CAE0]" />
          </div>

          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-[#173049] bg-white hover:bg-[#E7F0FA] border border-[#8EA4BE] rounded-[2px] transition-colors cursor-pointer disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>{loadingMode === 'google' ? 'Autenticando...' : 'Entrar com Google'}</span>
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
              <span className="font-mono font-bold text-[#F26522]">#910</span> Usuários &amp; Acesso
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
