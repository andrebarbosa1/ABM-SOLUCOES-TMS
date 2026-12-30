import React, { useEffect, useState } from 'react';
import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react';
import hubImageUrl from '../assets/images/login_warehouse_bg_1798669795217.jpg';
import {
  BrandingConfig,
  formatBrandTabTitle,
  getBrandInitial,
  sanitizeHexColor,
  shiftHexColor,
} from '../lib/branding';
import { auth, formatAuthErrorPtBr, googleProvider } from '../lib/firebase';
import { resolveLoginEmail } from '../lib/permissions';

const REMEMBER_USER_KEY = 'tms_login_remembered_user';

export function LoginView({ branding }: { branding: BrandingConfig }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberUser, setRememberUser] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'none' | 'credentials' | 'google' | 'reset'>('none');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_USER_KEY);
      if (saved) {
        setIdentifier(saved);
        setRememberUser(true);
      }
    } catch {
      // ignora erro de leitura local
    }
  }, []);

  const primary = sanitizeHexColor(branding.corPrimaria || '#FF7A0A');
  const accentTop = shiftHexColor(primary, 0.22);
  const accentBottom = shiftHexColor(primary, -0.1);
  const initial = getBrandInitial(branding.nomeEmpresa);
  const hasLogo = Boolean(branding.logoUrl) && !logoFailed;
  const authTitle = formatBrandTabTitle(branding, 'Autenticação');

  const handleCredentialsSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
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
      try {
        if (rememberUser) {
          window.localStorage.setItem(REMEMBER_USER_KEY, identifier.trim());
        } else {
          window.localStorage.removeItem(REMEMBER_USER_KEY);
        }
      } catch {
        // ignora erro de gravação local
      }
    } catch (err) {
      const msg = formatAuthErrorPtBr(err);
      if (msg) setError(msg);
    } finally {
      setLoadingMode('none');
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setInfo(null);
    const email = resolveLoginEmail(identifier);
    if (!email || !email.includes('@')) {
      setError('Digite seu e-mail no campo "Usuário ou e-mail" e clique novamente em "Esqueci minha senha?".');
      return;
    }
    setLoadingMode('reset');
    try {
      await sendPasswordResetEmail(auth, email);
      setInfo(`Enviamos um link de redefinição de senha para ${email}.`);
    } catch (err) {
      const msg = formatAuthErrorPtBr(err);
      setError(msg || 'Não foi possível enviar o e-mail de redefinição agora.');
    } finally {
      setLoadingMode('none');
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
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
    <div className="relative min-h-screen bg-[#051224] flex flex-col items-center justify-center p-4 overflow-hidden select-none">
      {/* Plano de fundo logístico escuro em azul profundo */}
      {!imgFailed && (
        <img
          src={hubImageUrl}
          alt="Centro de distribuição logística"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02] brightness-[0.82] contrast-[1.08]"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#061831]/65 via-[#071D38]/48 to-[#030D1B]/72"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(12,35,64,0.18)_0%,rgba(2,10,22,0.72)_100%)]"
      />

      {/* Janela central escura translúcida de autenticação */}
      <div className="relative z-10 w-full max-w-[440px] rounded-[8px] overflow-hidden border border-[#2F4E70]/85 bg-[#0B1C30]/86 backdrop-blur-[10px] shadow-[0_26px_70px_rgba(0,0,0,0.68),0_0_0_1px_rgba(255,255,255,0.04)_inset]">
        {/* Barra de título superior */}
        <div className="bg-[#0A1A2C]/92 px-3.5 py-2.5 flex items-center gap-2.5">
          {hasLogo ? (
            <img
              src={branding.logoUrl}
              alt={branding.nomeEmpresa}
              onError={() => setLogoFailed(true)}
              className="w-5 h-5 rounded-[3px] object-contain bg-white p-[1px] shrink-0"
            />
          ) : (
            <span
              className="w-5 h-5 rounded-[3px] text-white text-[11px] font-bold flex items-center justify-center shrink-0"
              style={{
                background: `linear-gradient(180deg, ${accentTop} 0%, ${accentBottom} 100%)`,
              }}
            >
              {initial}
            </span>
          )}
          <span className="text-[13px] font-semibold tracking-tight text-white truncate">
            {authTitle}
          </span>
        </div>

        {/* Filete laranja de destaque */}
        <div
          className="h-[2.5px] w-full"
          style={{
            background: `linear-gradient(90deg, ${accentTop} 0%, ${primary} 50%, ${accentTop} 100%)`,
          }}
        />

        {/* Corpo do card */}
        <div className="px-6 pt-5 pb-5">
          {/* Cabeçalho da marca */}
          <div className="flex items-center gap-3.5 mb-5">
            {hasLogo ? (
              <div className="w-[52px] h-[52px] rounded-[6px] bg-white/95 flex items-center justify-center p-1.5 shrink-0 shadow-md overflow-hidden">
                <img
                  src={branding.logoUrl}
                  alt={branding.nomeEmpresa}
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div
                className="w-[52px] h-[52px] rounded-[6px] text-white flex items-center justify-center font-bold text-[28px] leading-none shrink-0 shadow-[0_4px_14px_rgba(255,122,10,0.28)]"
                style={{
                  background: `linear-gradient(180deg, ${accentTop} 0%, ${accentBottom} 100%)`,
                }}
              >
                {initial}
              </div>
            )}
            <div className="min-w-0 leading-tight">
              <h1 className="text-[20px] font-bold tracking-tight text-white truncate">
                {branding.nomeEmpresa}
              </h1>
              {branding.nomeSistema && (
                <div
                  className="text-[12.5px] font-semibold truncate mt-0.5"
                  style={{ color: accentTop }}
                >
                  {branding.nomeSistema}
                </div>
              )}
              <div className="text-[11.5px] text-[#BACCE0] truncate mt-0.5">
                {branding.subtitulo || 'Sistema Integrado de Gestão de Transportes'}
              </div>
            </div>
          </div>

          {/* Formulário */}
          <form
            onSubmit={(e) => void handleCredentialsSignIn(e)}
            autoComplete="off"
            className="space-y-3.5 select-text"
          >
            <div>
              <label
                htmlFor="tms-login-user"
                className="block text-[12px] font-semibold text-white mb-1.5"
              >
                Usuário ou e-mail
              </label>
              <div className="relative">
                <User className="w-[15px] h-[15px] text-[#A2B6CC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="tms-login-user"
                  name="tms_user_identifier"
                  type="text"
                  autoComplete="off"
                  data-lpignore="true"
                  data-form-type="other"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                    if (info) setInfo(null);
                  }}
                  placeholder="Digite seu usuário ou e-mail"
                  className="w-full h-[36px] pl-9 pr-3 text-[12px] bg-[#102237]/82 text-white placeholder-[#7F95AE] border border-[#3B5573] rounded-[4px] focus:outline-none focus:border-[#FF851B] focus:ring-1 focus:ring-[#FF851B]/40 transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="tms-login-pass"
                className="block text-[12px] font-semibold text-white mb-1.5"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="w-[15px] h-[15px] text-[#A2B6CC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="tms-login-pass"
                  name="tms_user_password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                    if (info) setInfo(null);
                  }}
                  placeholder="Digite sua senha"
                  className="w-full h-[36px] pl-9 pr-9 text-[12px] bg-[#102237]/82 text-white placeholder-[#7F95AE] border border-[#3B5573] rounded-[4px] focus:outline-none focus:border-[#FF851B] focus:ring-1 focus:ring-[#FF851B]/40 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#C2D3E5] hover:text-white cursor-pointer transition-colors"
                >
                  {showPassword ? <EyeOff className="w-[15px] h-[15px]" /> : <Eye className="w-[15px] h-[15px]" />}
                </button>
              </div>
            </div>

            {/* Lembrar usuário + Esqueci minha senha */}
            <div className="flex items-center justify-between pt-0.5 text-[11.5px] select-none">
              <label className="inline-flex items-center gap-2 text-[#E2ECF7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberUser}
                  onChange={(e) => setRememberUser(e.target.checked)}
                  className="w-3.5 h-3.5 rounded-[2px] border border-[#5B7694] bg-transparent accent-[#FF7A0A] cursor-pointer"
                />
                <span>Lembrar meu usuário</span>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleForgotPassword()}
                style={{ color: accentTop }}
                className="font-medium hover:underline cursor-pointer disabled:opacity-60"
              >
                {loadingMode === 'reset' ? 'Enviando...' : 'Esqueci minha senha?'}
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="px-3 py-2 text-[11.5px] leading-snug text-red-200 bg-red-950/60 border border-red-400/50 rounded-[4px]"
              >
                {error}
              </div>
            )}

            {info && (
              <div
                role="status"
                className="px-3 py-2 text-[11.5px] leading-snug text-emerald-200 bg-emerald-950/60 border border-emerald-400/50 rounded-[4px]"
              >
                {info}
              </div>
            )}

            {/* Botão Entrar */}
            <button
              type="submit"
              disabled={busy}
              style={{
                background: `linear-gradient(180deg, ${accentTop} 0%, ${primary} 55%, ${accentBottom} 100%)`,
                boxShadow: '0 6px 20px rgba(255, 115, 0, 0.25), inset 0 1px 0 rgba(255,255,255,0.28)',
              }}
              className="w-full h-[38px] flex items-center justify-center gap-2 px-4 text-[13.5px] font-semibold text-white rounded-[5px] border border-white/15 hover:brightness-105 active:brightness-95 transition cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-[15px] h-[15px]" />
              <span>{loadingMode === 'credentials' ? 'Entrando...' : 'Entrar'}</span>
              {loadingMode !== 'credentials' && <ArrowRight className="w-[15px] h-[15px]" />}
            </button>
          </form>

          {/* Separador OU */}
          <div className="my-3.5 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-[#B8CBE0]">
            <span className="h-[1px] flex-1 bg-[#324B67]" />
            <span>OU</span>
            <span className="h-[1px] flex-1 bg-[#324B67]" />
          </div>

          {/* Botão Google */}
          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            disabled={busy}
            className="w-full h-[38px] flex items-center justify-center gap-2.5 px-4 text-[13px] font-semibold text-white bg-[#0D1E32]/75 hover:bg-[#162F4B]/85 border border-[#3B5573] rounded-[5px] transition-colors cursor-pointer disabled:opacity-60"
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
        </div>

        {/* Rodapé do card */}
        <div className="px-5 py-2.5 bg-[#081626]/82 border-t border-[#263F5B] flex items-center justify-between text-[11px] text-[#A8BDD4]">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#8BA3BE]" />
            Acesso restrito
          </span>
          <span className="text-[#BACCE0]">Versão 4.2.1</span>
        </div>
      </div>
    </div>
  );
}
