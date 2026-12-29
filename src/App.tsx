import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  AlertTriangle,
  AppWindow,
  Bell,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  Columns2,
  DollarSign,
  FilePlus2,
  Fuel,
  Headset,
  LayoutDashboard,
  LayoutGrid,
  Layers,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MinusSquare,
  Package,
  Plug,
  QrCode,
  Radio,
  RefreshCw,
  Rows2,
  Search,
  Settings,
  ShieldAlert,
  Smartphone,
  Truck,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { auth, formatFirestoreErrorMessage } from './lib/firebase';
import {
  BrandingConfig,
  cacheBranding,
  formatBrandTabTitle,
  getBrandInitial,
  getCachedBranding,
  loadPublicBranding,
  normalizeBranding,
  sanitizeHexColor,
} from './lib/branding';
import {
  canAccessGerencia,
  canManageUsers,
  canModifyDeliveredDoc,
  canSwitchFiliais,
  getEffectiveScreens,
  isWorkspaceAdminRole,
  ROLE_META,
} from './lib/permissions';
import {
  FilialContext,
  FilialOption,
  matchesActiveFilial,
  MATRIZ_FILIAL_ID,
  TODAS_FILIAIS_ID,
} from './components/FilialContext';
import { getMyAppUserProfile } from './lib/userService';
import {
  createColetaFromCotacao,
  loadAllTmsData,
  seedDemoWorkspace,
  updateRecord,
} from './lib/tmsService';
import {
  APPROVAL_CHANNEL_LABEL,
  addDaysISO,
  formatBRL,
  isOcorrenciaAtiva,
  SCREEN_MODULES,
  SCREENS,
  todayISO,
} from './lib/tmsUtils';
import {
  AppUser,
  Cotacao,
  CotacaoApprovalChannel,
  CrmUsuario,
  MinutaPrefill,
  ScreenCode,
  TmsDataState,
} from './lib/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { QuickJumpModal } from './components/QuickJumpModal';
import { CotacaoApprovalModal } from './components/CotacaoApprovalModal';
import { DriverAppShareModal } from './components/DriverAppShareCard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MdiWindow, MdiWindowGeom } from './components/MdiWindow';
import { ModuleSubnavProvider } from './components/ModuleSubnavContext';
import { PortalRastreioScreen } from './components/screens/PortalRastreioScreen';
import { ControleViagensScreen } from './components/screens/ControleViagensScreen';
import { CriarViagemScreen } from './components/screens/CriarViagemScreen';
import { OcorrenciasScreen } from './components/screens/OcorrenciasScreen';
import { AppMotoristaScreen } from './components/screens/AppMotoristaScreen';
import { AppConferenteScreen } from './components/screens/AppConferenteScreen';
import { ConfiguracoesScreen } from './components/screens/ConfiguracoesScreen';
import { UsuariosPermissoesScreen } from './components/screens/UsuariosPermissoesScreen';
import { AuditoriaDestravamentoScreen } from './components/screens/AuditoriaDestravamentoScreen';
import { OperacionalHub } from './components/operacional/OperacionalHub';
import { FrotaHub } from './components/modulos/FrotaHub';
import { FiscalHub } from './components/modulos/FiscalHub';
import { GerenciaHub } from './components/modulos/GerenciaHub';
import { FinanceiroHub } from './components/modulos/FinanceiroHub';
import { ComercialHub } from './components/modulos/ComercialHub';
import { CadastrosHub } from './components/modulos/CadastrosHub';
import { RhHub } from './components/modulos/RhHub';
import { TorreControleScreen } from './components/screens/TorreControleScreen';
import { IntegracoesScreen } from './components/screens/IntegracoesScreen';

type MdiMode = 'tabbed' | 'windowed';

const EMPTY_DATA: TmsDataState = {
  workspace: null,
  clients: [],
  vehicles: [],
  drivers: [],
  abastecimentos: [],
  manutencoes: [],
  tabelas: [],
  cotacoes: [],
  coletas: [],
  minutas: [],
  manifestos: [],
  ocorrencias: [],
  financeiro: [],
  crmUsuarios: [],
  cadastrosGerais: [],
  integracoesConectores: [],
  integracoesWebhooks: [],
  integracoesLogs: [],
  conferenciasVolumes: [],
};

const COMMERCIAL_ALLOWED_CODES: ScreenCode[] = ['230', '210', '410', '126', '127'];

const DEFAULT_FAVORITES: ScreenCode[] = [];

const DESKTOP_SHORTCUTS: ScreenCode[] = ['001', '131', '127', '700', '910'];

function getScreenIcon(code: ScreenCode, className = 'w-4 h-4') {
  switch (code) {
    case '000':
      return <LayoutDashboard className={`${className} text-[#1565C0]`} />;
    case '001':
      return <FilePlus2 className={`${className} text-[#F26522]`} />;
    case '126':
    case '127':
      return <MapPin className={`${className} text-[#0F766E]`} />;
    case '129':
    case '130':
      return <Truck className={`${className} text-[#B91C1C]`} />;
    case '131':
      return <Package className={`${className} text-[#1565C0]`} />;
    case '140':
      return <Radio className={`${className} text-[#0D7A5F]`} />;
    case '350':
      return <Users className={`${className} text-[#0F766E]`} />;
    case '382':
      return <Package className={`${className} text-[#D97706]`} />;
    case '210':
    case '220':
      return <Calculator className={`${className} text-[#1D4ED8]`} />;
    case '230':
      return <Headset className={`${className} text-[#F26522]`} />;
    case '400':
    case '410':
    case '450':
      return <Users className={`${className} text-[#334155]`} />;
    case '437':
      return <Truck className={`${className} text-[#334155]`} />;
    case '438':
      return <Fuel className={`${className} text-[#B45309]`} />;
    case '439':
      return <Wrench className={`${className} text-[#475569]`} />;
    case '510':
      return <AlertTriangle className={`${className} text-[#DC2626]`} />;
    case '610':
    case '620':
    case '630':
      return <DollarSign className={`${className} text-[#15803D]`} />;
    case '700':
      return <Smartphone className={`${className} text-[#F26522]`} />;
    case '710':
      return <Package className={`${className} text-[#0F2C4C]`} />;
    case '800':
      return <Plug className={`${className} text-[#0B4F9C]`} />;
    case '900':
      return <Settings className={`${className} text-[#475569]`} />;
    case '910':
      return <UserCog className={`${className} text-[#1565C0]`} />;
    case '920':
      return <ShieldAlert className={`${className} text-[#F26522]`} />;
    default:
      return <AppWindow className={`${className} text-[#1565C0]`} />;
  }
}

const MENUBAR_PRIMARY_CODES = new Set<ScreenCode>([
  '000', '382', '140', '130', '210', '400', '437', '350', '510', '610', '800', '900',
]);

function loadFavoritesLocal(uid: string): ScreenCode[] {
  try {
    const raw = localStorage.getItem(`brudam_favorites_${uid}`);
    if (!raw) return DEFAULT_FAVORITES;
    const parsed = JSON.parse(raw) as string[];
    const validCodes = new Set(SCREENS.map((s) => s.code));
    return parsed.filter(
      (c): c is ScreenCode =>
        validCodes.has(c as ScreenCode) && !MENUBAR_PRIMARY_CODES.has(c as ScreenCode),
    );
  } catch {
    return DEFAULT_FAVORITES;
  }
}

const MDI_MODE_STORAGE_KEY = 'brudam_mdi_mode_v3';

function loadMdiModeLocal(): MdiMode {
  try {
    const raw = localStorage.getItem(MDI_MODE_STORAGE_KEY);
    return raw === 'tabbed' ? 'tabbed' : 'windowed';
  } catch {
    return 'windowed';
  }
}

function useDesktopClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const dateStr = now.toLocaleDateString('pt-BR');
  const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return { dateStr, timeStr };
}

function useIsMobileViewport() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return isMobile;
}

function makeDefaultGeom(
  workspaceEl: HTMLDivElement | null,
  existingCount: number,
  nextZ: number,
  mode: MdiMode,
  code?: ScreenCode | '301',
): MdiWindowGeom {
  const cw = workspaceEl?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200);
  const ch =
    workspaceEl?.clientHeight ||
    (typeof window !== 'undefined' ? Math.max(460, window.innerHeight - 150) : 620);

  // Tela inicial (Gerência) preenche o fundo; demais telas abrem sobrepostas e centralizadas
  if (mode === 'windowed' && existingCount === 0 && code === '000') {
    return {
      x: 4,
      y: 4,
      w: Math.max(540, cw - 8),
      h: Math.max(400, ch - 8),
      zIndex: nextZ,
      minimized: false,
      maximized: false,
    };
  }

  const targetMaxW =
    code === '130' || code === '131' || code === '126' || code === '382'
      ? 1100
      : 1140;
  const w = Math.max(540, Math.min(cw - 72, Math.min(targetMaxW, Math.round(cw * 0.84))));
  const h = Math.max(400, Math.min(ch - 36, Math.min(760, Math.round(ch * 0.88))));
  const staggerIdx = Math.max(0, existingCount - 1) % 5;
  const stagger = staggerIdx === 0 ? 0 : staggerIdx * 16 - 16;
  const x = Math.max(18, Math.min(Math.max(18, cw - w - 18), Math.round((cw - w) / 2) + stagger));
  const y = Math.max(14, Math.min(Math.max(14, ch - h - 14), Math.round((ch - h) / 2) + stagger));
  return {
    x,
    y,
    w,
    h,
    zIndex: nextZ,
    minimized: false,
    maximized: mode === 'tabbed',
  };
}

function TmsWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [appUserProfile, setAppUserProfile] = useState<AppUser | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [workspaceOwnerId, setWorkspaceOwnerId] = useState<string | null>(null);
  const [isWorkspaceOwner, setIsWorkspaceOwner] = useState(false);
  const [data, setData] = useState<TmsDataState>(EMPTY_DATA);
  const [loadingData, setLoadingData] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [branding, setBranding] = useState<BrandingConfig>(() => getCachedBranding());

  // Desktop MDI Window Manager state
  const [mdiMode, setMdiMode] = useState<MdiMode>(loadMdiModeLocal);
  const [openTabs, setOpenTabs] = useState<ScreenCode[]>(['000']);
  const [activeScreen, setActiveScreen] = useState<ScreenCode | null>('000');
  const [windowGeoms, setWindowGeoms] = useState<Partial<Record<ScreenCode, MdiWindowGeom>>>(() => ({
    '000': makeDefaultGeom(null, 0, 10, loadMdiModeLocal(), '000'),
  }));
  const zCounterRef = useRef(20);
  const mdiCanvasRef = useRef<HTMLDivElement>(null);
  const hasCenteredInitialRef = useRef(false);
  const [subnavSlot, setSubnavSlot] = useState<HTMLDivElement | null>(null);

  const [favoriteScreens, setFavoriteScreens] = useState<ScreenCode[]>(DEFAULT_FAVORITES);
  const [prefill, setPrefill] = useState<MinutaPrefill | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [filialMenuOpen, setFilialMenuOpen] = useState(false);
  const [activeFilialId, setActiveFilialIdState] = useState<string>(TODAS_FILIAIS_ID);
  const [driverFullscreen, setDriverFullscreen] = useState(false);
  const [driverShareModalOpen, setDriverShareModalOpen] = useState(false);
  const [shortcutInput, setShortcutInput] = useState('');
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [urlApprovalCotacao, setUrlApprovalCotacao] = useState<Cotacao | null>(null);
  const [urlApprovalSubmitting, setUrlApprovalSubmitting] = useState(false);
  const [activeCrmUser, setActiveCrmUser] = useState<CrmUsuario | null>(null);
  const [commercialOnlyMode, setCommercialOnlyMode] = useState(false);
  const [fiscalOpen, setFiscalOpen] = useState(false);
  const [fiscalFocused, setFiscalFocused] = useState(false);
  const [fiscalGeom, setFiscalGeom] = useState<MdiWindowGeom>(() =>
    makeDefaultGeom(null, 1, 15, loadMdiModeLocal(), '301'),
  );
  const navRef = useRef<HTMLDivElement>(null);

  const isDriverStandaloneApp = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('app') === 'motorista';
  }, []);

  const isConferenteStandaloneApp = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('app') === 'conferente';
  }, []);

  const isMobile = useIsMobileViewport();
  const clock = useDesktopClock();

  const notify = useCallback((msg: string, tone: 'success' | 'error' | 'ok' | 'err' = 'success') => {
    const normalized: 'success' | 'error' = tone === 'error' || tone === 'err' ? 'error' : 'success';
    setToast({ msg, tone: normalized });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3500);
  }, []);

  const persistMdiMode = useCallback((next: MdiMode) => {
    setMdiMode(next);
    try {
      localStorage.setItem(MDI_MODE_STORAGE_KEY, next);
    } catch {
      // ignore storage failure
    }
  }, []);

  useEffect(() => {
    if (hasCenteredInitialRef.current || !authReady || !user || !mdiCanvasRef.current) return;
    if (mdiMode !== 'windowed' || !activeScreen) return;
    hasCenteredInitialRef.current = true;
    const nextGeom = makeDefaultGeom(mdiCanvasRef.current, 0, zCounterRef.current, 'windowed', activeScreen);
    setWindowGeoms((prev) => ({ ...prev, [activeScreen]: nextGeom }));
  }, [authReady, user, mdiMode, activeScreen]);

  useEffect(() => {
    let active = true;
    void loadPublicBranding().then((loaded) => {
      if (active) setBranding(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const ws = data.workspace;
    if (!ws) return;
    if (ws.nomeSistema || ws.logoUrl || ws.corPrimaria) {
      setBranding((prev) => {
        const merged = normalizeBranding({
          nomeEmpresa: prev.nomeEmpresa || ws.companyName,
          nomeSistema: ws.nomeSistema || prev.nomeSistema,
          subtitulo: prev.subtitulo,
          logoUrl: ws.logoUrl ?? prev.logoUrl,
          corPrimaria: ws.corPrimaria || prev.corPrimaria,
        });
        cacheBranding(merged);
        return merged;
      });
    }
  }, [data.workspace]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setFavoriteScreens(loadFavoritesLocal(nextUser.uid));
        setProfileLoaded(false);
        setData(EMPTY_DATA);
        setDataLoaded(false);
        void (async () => {
          try {
            const profile = await getMyAppUserProfile(nextUser.uid);
            setAppUserProfile(profile);
            setWorkspaceOwnerId(profile?.workspaceOwnerId ?? nextUser.uid);
            setIsWorkspaceOwner(!profile);
            const effective = getEffectiveScreens(profile, !profile);
            if (effective.length > 0 && !effective.includes('000')) {
              const first = effective[0];
              setOpenTabs([first]);
              setActiveScreen(first);
              setWindowGeoms({
                [first]: makeDefaultGeom(mdiCanvasRef.current, 0, 10, loadMdiModeLocal(), first),
              });
            }
          } catch {
            setAppUserProfile(null);
            setWorkspaceOwnerId(nextUser.uid);
            setIsWorkspaceOwner(true);
          } finally {
            setProfileLoaded(true);
          }
        })();
      } else {
        setAppUserProfile(null);
        setProfileLoaded(false);
        setWorkspaceOwnerId(null);
        setIsWorkspaceOwner(false);
        setData(EMPTY_DATA);
        setDataLoaded(false);
        setActiveCrmUser(null);
        setCommercialOnlyMode(false);
        setOpenTabs(['000']);
        setActiveScreen('000');
        hasCenteredInitialRef.current = false;
        setWindowGeoms({
          '000': makeDefaultGeom(null, 0, 10, loadMdiModeLocal(), '000'),
        });
      }
    });
    return unsub;
  }, []);

  const effectiveOwnerId = workspaceOwnerId ?? user?.uid ?? '';
  const operatorDisplayName =
    appUserProfile?.nome || user?.displayName || user?.email?.split('@')[0] || 'Operador';
  const currentRoleLabel = isWorkspaceOwner
    ? 'Proprietário'
    : appUserProfile
      ? ROLE_META[appUserProfile.cargo].label
      : 'Usuário';

  const allowedByRole = useMemo(
    () => getEffectiveScreens(appUserProfile, isWorkspaceOwner),
    [appUserProfile, isWorkspaceOwner],
  );
  const allowedByRoleSet = useMemo(() => new Set<ScreenCode>(allowedByRole), [allowedByRole]);
  const isMotoristaOnly =
    !isWorkspaceOwner &&
    appUserProfile !== null &&
    allowedByRole.length === 1 &&
    allowedByRole[0] === '700';
  const canEditDelivered = canModifyDeliveredDoc(appUserProfile?.cargo, isWorkspaceOwner);
  const canManageUsersAccess = canManageUsers(appUserProfile?.cargo, isWorkspaceOwner);
  const isAdminOrOwner = isWorkspaceAdminRole(appUserProfile?.cargo, isWorkspaceOwner);
  const canSwitchBranches = canSwitchFiliais(appUserProfile?.cargo, isWorkspaceOwner);

  const filialOptions = useMemo<FilialOption[]>(() => {
    const matrizName = data.workspace?.companyName || branding.nomeEmpresa || 'Matriz';
    const base: FilialOption[] = [
      {
        id: TODAS_FILIAIS_ID,
        nome: 'Todas as Filiais',
        sigla: 'TODAS',
        isTodas: true,
      },
      {
        id: MATRIZ_FILIAL_ID,
        nome: matrizName,
        sigla: 'MATRIZ',
        cnpj: data.workspace?.cnpj || undefined,
        ie: data.workspace?.ie || undefined,
        rntrc: data.workspace?.rntrc || undefined,
        telefone: data.workspace?.telefone || undefined,
        cidadeUf: data.workspace?.city
          ? `${data.workspace.city}${data.workspace.state ? `/${data.workspace.state}` : ''}`
          : undefined,
        perfilOperacional: 'Operação Principal (Matriz)',
        emiteCteProprio: true,
        isMatriz: true,
      },
    ];
    const registered = (data.cadastrosGerais ?? []).filter(
      (c) => c.categoria === 'filial' && c.ativo,
    );
    for (const f of registered) {
      base.push({
        id: f.id,
        nome: f.nome,
        sigla: f.codigo || undefined,
        cnpj: f.documento || undefined,
        ie: f.ie || undefined,
        rntrc: f.referencia || undefined,
        serieCte: f.setor || undefined,
        serieMdfe: f.valorNum ? String(f.valorNum) : undefined,
        perfilOperacional: f.statusLabel || undefined,
        horarioOperacao: f.dataRef || undefined,
        responsavel: f.contato || undefined,
        telefone: f.telefone || undefined,
        email: f.email || undefined,
        endereco: f.endereco || undefined,
        cidadeUf: f.cidade ? `${f.cidade}${f.uf ? `/${f.uf}` : ''}` : undefined,
        emiteCteProprio: Boolean(f.flag1),
        operacao24h: Boolean(f.flag2),
        observacoes: f.observacoes || undefined,
      });
    }
    return base;
  }, [data.workspace, branding.nomeEmpresa, data.cadastrosGerais]);

  // Restore / clamp selected branch according to user permission
  useEffect(() => {
    if (!effectiveOwnerId) return;
    if (!canSwitchBranches) {
      const assigned = appUserProfile?.unidadePrincipal?.trim().toLowerCase();
      if (assigned) {
        const matched = filialOptions.find(
          (f) =>
            !f.isTodas &&
            (f.nome.toLowerCase() === assigned ||
              (f.sigla && f.sigla.toLowerCase() === assigned)),
        );
        if (matched) {
          setActiveFilialIdState(matched.id);
          return;
        }
      }
      setActiveFilialIdState(MATRIZ_FILIAL_ID);
      return;
    }
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(`tms_active_filial_${effectiveOwnerId}`);
    } catch {
      // ignore storage errors
    }
    if (stored && filialOptions.some((f) => f.id === stored)) {
      setActiveFilialIdState(stored);
    } else if (!filialOptions.some((f) => f.id === activeFilialId)) {
      setActiveFilialIdState(TODAS_FILIAIS_ID);
    }
  }, [effectiveOwnerId, canSwitchBranches, appUserProfile?.unidadePrincipal, filialOptions, activeFilialId]);

  const setActiveFilialId = useCallback(
    (id: string) => {
      if (!canSwitchBranches) return;
      const target = filialOptions.find((f) => f.id === id);
      if (!target) return;
      setActiveFilialIdState(id);
      setFilialMenuOpen(false);
      if (effectiveOwnerId) {
        try {
          window.localStorage.setItem(`tms_active_filial_${effectiveOwnerId}`, id);
        } catch {
          // ignore
        }
      }
      notify(
        target.isTodas
          ? 'Contexto alterado para Todas as Filiais (visão global).'
          : `Filial ativa alterada para: ${target.nome}${target.sigla ? ` (${target.sigla})` : ''}.`,
      );
    },
    [canSwitchBranches, filialOptions, effectiveOwnerId, notify],
  );

  const activeFilial = useMemo<FilialOption | null>(
    () => filialOptions.find((f) => f.id === activeFilialId) ?? filialOptions[0] ?? null,
    [filialOptions, activeFilialId],
  );

  const activeFilialLabel = activeFilial?.isTodas
    ? 'Todas as Filiais'
    : activeFilial?.nome || data.workspace?.companyName || 'Matriz';

  const filialCtxValue = useMemo(
    () => ({
      filiais: filialOptions,
      activeFilialId,
      activeFilial,
      activeFilialLabel,
      canSwitch: canSwitchBranches,
      setActiveFilialId,
    }),
    [filialOptions, activeFilialId, activeFilial, activeFilialLabel, canSwitchBranches, setActiveFilialId],
  );

  // Isolamento real de dados operacionais por filial selecionada
  const scopedData = useMemo<TmsDataState>(() => {
    if (!activeFilial || activeFilial.isTodas) return data;

    const minutas = data.minutas.filter((m) => matchesActiveFilial(m, activeFilial));
    const minutaIdSet = new Set(minutas.map((m) => m.id));
    const minutaNumSet = new Set(minutas.map((m) => m.numero));

    const manifestos = data.manifestos.filter((m) => matchesActiveFilial(m, activeFilial));
    const manifestoNumSet = new Set(manifestos.map((m) => m.numero));

    const coletas = data.coletas.filter((c) => matchesActiveFilial(c, activeFilial));
    const cotacoes = data.cotacoes.filter((c) => matchesActiveFilial(c, activeFilial));
    const financeiro = data.financeiro.filter((f) => matchesActiveFilial(f, activeFilial));
    const ocorrencias = data.ocorrencias.filter(
      (o) => matchesActiveFilial(o, activeFilial) || minutaIdSet.has(o.minutaId),
    );
    const conferenciasVolumes = data.conferenciasVolumes.filter(
      (cv) =>
        (cv.minutaId && minutaIdSet.has(cv.minutaId)) ||
        (cv.minutaNumero && (minutaNumSet.has(cv.minutaNumero) || manifestoNumSet.has(cv.minutaNumero))) ||
        (cv.manifestoNumero && manifestoNumSet.has(cv.manifestoNumero)),
    );

    return {
      ...data,
      minutas,
      manifestos,
      coletas,
      cotacoes,
      financeiro,
      ocorrencias,
      conferenciasVolumes,
    };
  }, [data, activeFilial]);

  const refreshData = useCallback(async () => {
    if (!user || !effectiveOwnerId || (appUserProfile && !appUserProfile.ativo)) return;
    setLoadingData(true);
    try {
      const loaded = await loadAllTmsData(effectiveOwnerId, operatorDisplayName);
      setData(loaded);
      setDataLoaded(true);
    } catch {
      notify('Erro ao sincronizar dados com o servidor.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [user, effectiveOwnerId, appUserProfile, operatorDisplayName, notify]);

  useEffect(() => {
    if (authReady && user && profileLoaded && effectiveOwnerId) {
      if (appUserProfile && !appUserProfile.ativo) return;
      void refreshData();
    }
  }, [authReady, user, profileLoaded, effectiveOwnerId, appUserProfile, refreshData]);

  // Keep activeCrmUser synced with latest Firestore record
  useEffect(() => {
    if (!activeCrmUser) return;
    const latest = data.crmUsuarios.find((u) => u.id === activeCrmUser.id);
    if (!latest) {
      setActiveCrmUser(null);
    } else if (latest !== activeCrmUser) {
      setActiveCrmUser(latest);
    }
  }, [data.crmUsuarios, activeCrmUser]);

  // Detect ?aprovarCotacao=<token> inside authenticated workspace
  useEffect(() => {
    if (!authReady || !user || data.cotacoes.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('aprovarCotacao')?.trim();
    if (!token) return;
    const found = data.cotacoes.find((c) => c.tokenAprovacao === token);
    if (found) {
      setUrlApprovalCotacao(found);
    } else {
      notify('Link de cotação não encontrado neste workspace.', 'error');
      params.delete('aprovarCotacao');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', next);
    }
  }, [authReady, user, data.cotacoes, notify]);

  const closeUrlApproval = useCallback(() => {
    setUrlApprovalCotacao(null);
    const params = new URLSearchParams(window.location.search);
    if (params.has('aprovarCotacao')) {
      params.delete('aprovarCotacao');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', next);
    }
  }, []);

  // Close dropdown menus when clicking outside
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setAlertsOpen(false);
        setFilialMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Global Brudam Ctrl + Espaço shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
        e.preventDefault();
        setQuickOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleFavorite = useCallback(
    (code: ScreenCode) => {
      if (!user) return;
      setFavoriteScreens((prev) => {
        const exists = prev.includes(code);
        const next = exists ? prev.filter((c) => c !== code) : [...prev, code];
        try {
          localStorage.setItem(`brudam_favorites_${user.uid}`, JSON.stringify(next));
        } catch {
          // ignore quota error
        }
        return next;
      });
    },
    [user],
  );

  // Live Alerts Center computations
  const alerts = useMemo(() => {
    const list: Array<{
      id: string;
      icon: 'occ' | 'col' | 'fin';
      title: string;
      detail: string;
      target: ScreenCode;
    }> = [];

    const openOccs = data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status));
    openOccs.slice(0, 5).forEach((o) => {
      list.push({
        id: `occ-${o.id}`,
        icon: 'occ',
        title: `Ocorrência em aberto — ${o.minutaNumero}`,
        detail: `${o.codigo} · ${o.motivo}`,
        target: commercialOnlyMode ? '230' : '510',
      });
    });

    if (!commercialOnlyMode) {
      const pendingAckTrips = data.manifestos.filter(
        (m) => m.status === 'em_viagem' && !m.motoristaCiente,
      );
      pendingAckTrips.slice(0, 5).forEach((m) => {
        list.push({
          id: `ack-${m.id}`,
          icon: 'col',
          title: `Aguardando CIENTE — ${m.numero} (${m.veiculoPlaca})`,
          detail: `Motorista: ${m.motoristaNome} · ${m.origem} → ${m.destino}`,
          target: '700',
        });
      });

      const pendingCol = data.coletas.filter((c) => c.status === 'pendente' || c.status === 'agendada');
      pendingCol.slice(0, 6).forEach((c) => {
        list.push({
          id: `col-${c.id}`,
          icon: 'col',
          title: c.origemCotacaoNumero
            ? `Nova coleta gerada! Cotação ${c.origemCotacaoNumero}`
            : `Coleta ${c.status === 'pendente' ? 'pendente' : 'agendada'} — ${c.numero}`,
          detail: c.origemCotacaoNumero
            ? `${c.numero} · aprovada por ${APPROVAL_CHANNEL_LABEL[c.aprovadoPorCanal || 'manual'] || 'Cliente'}`
            : `${c.solicitante} · ${c.cidadeUf}`,
          target: '382',
        });
      });

      const soonDate = addDaysISO(3);
      const today = todayISO();
      const dueTitles = data.financeiro.filter(
        (f) => f.status === 'vencido' || (f.status === 'aberto' && f.vencimento && f.vencimento <= soonDate),
      );
      dueTitles.slice(0, 5).forEach((f) => {
        const overdue = f.status === 'vencido' || f.vencimento < today;
        list.push({
          id: `fin-${f.id}`,
          icon: 'fin',
          title: `${overdue ? 'Título vencido' : 'Vence em breve'} — ${f.numero}`,
          detail: `${f.parceiro} · ${formatBRL(f.valor)}`,
          target: f.kind === 'receber' ? '610' : '620',
        });
      });

      return {
        totalCount: openOccs.length + pendingAckTrips.length + pendingCol.length + dueTitles.length,
        items: list,
      };
    }

    return {
      totalCount: openOccs.length,
      items: list,
    };
  }, [data.ocorrencias, data.manifestos, data.coletas, data.financeiro, commercialOnlyMode]);

  const handleSeedDemo = async () => {
    if (!user || !effectiveOwnerId || seeding || data.workspace?.seeded) return;
    setSeeding(true);
    try {
      await seedDemoWorkspace(effectiveOwnerId);
      await refreshData();
      notify('Base de demonstração carregada com 10 registros.');
    } catch {
      notify('Não foi possível carregar os dados de exemplo.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  // ---- MDI Window Actions ----
  const focusWindow = useCallback((code: ScreenCode) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setActiveScreen(code);
    setWindowGeoms((prev) => {
      const curr = prev[code];
      if (!curr) return prev;
      return {
        ...prev,
        [code]: { ...curr, zIndex: nextZ, minimized: false },
      };
    });
  }, []);

  const openScreenRaw = useCallback(
    (code: ScreenCode) => {
      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;
      setOpenTabs((prev) => {
        const exists = prev.includes(code);
        if (!exists) {
          setWindowGeoms((gPrev) => ({
            ...gPrev,
            [code]: makeDefaultGeom(mdiCanvasRef.current, prev.length, nextZ, mdiMode, code),
          }));
          return [...prev, code];
        }
        setWindowGeoms((gPrev) => {
          const curr = gPrev[code];
          return {
            ...gPrev,
            [code]: curr
              ? {
                  ...curr,
                  zIndex: nextZ,
                  minimized: false,
                  maximized: mdiMode === 'tabbed' ? curr.maximized : false,
                }
              : makeDefaultGeom(mdiCanvasRef.current, prev.length, nextZ, mdiMode, code),
          };
        });
        return prev;
      });
      setActiveScreen(code);
      setFiscalFocused(false);
      setOpenMenu(null);
      setAlertsOpen(false);
      setFilialMenuOpen(false);
      setMobileMenuOpen(false);
    },
    [mdiMode],
  );

  const openFiscalWindow = useCallback(() => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    const wasClosed = !fiscalOpen;
    setFiscalOpen(true);
    setFiscalFocused(true);
    setFiscalGeom((prev) =>
      wasClosed
        ? makeDefaultGeom(mdiCanvasRef.current, openTabs.length, nextZ, mdiMode, '301')
        : {
            ...prev,
            minimized: false,
            maximized: mdiMode === 'tabbed' ? true : prev.maximized,
            zIndex: nextZ,
          },
    );
    setOpenMenu(null);
    setAlertsOpen(false);
    setFilialMenuOpen(false);
    setMobileMenuOpen(false);
  }, [fiscalOpen, mdiMode, openTabs.length]);

  const handleNavigate = useCallback(
    (code: ScreenCode) => {
      if (code === '000' && !canAccessGerencia(appUserProfile?.cargo, isWorkspaceOwner)) {
        notify('Área Gerência restrita a Administradores e Gerentes.', 'error');
        return;
      }
      if (code === '910' && !canManageUsers(appUserProfile?.cargo, isWorkspaceOwner)) {
        notify('Gestão de usuários restrita a TI, Administrador, Gerente e Proprietário.', 'error');
        return;
      }
      if (!allowedByRoleSet.has(code)) {
        notify(`Acesso à rotina #${code} não está liberado para o seu usuário.`, 'error');
        return;
      }
      if (commercialOnlyMode && !COMMERCIAL_ALLOWED_CODES.includes(code)) {
        notify(`Rotina #${code} bloqueada na Área Exclusiva Comercial.`, 'error');
        return;
      }
      openScreenRaw(code);
    },
    [allowedByRoleSet, appUserProfile?.cargo, commercialOnlyMode, isWorkspaceOwner, notify, openScreenRaw],
  );

  const handleOpenGerenciarFiliais = useCallback(() => {
    setFilialMenuOpen(false);
    setOpenMenu(null);
    setAlertsOpen(false);
    try {
      sessionStorage.setItem('tms_cadastros_initial_tab', 'filiais');
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent('tms:cadastros-tab', { detail: 'filiais' }));
    handleNavigate('400');
  }, [handleNavigate]);

  const handleToggleCommercialMode = useCallback(
    (enabled: boolean) => {
      setCommercialOnlyMode(enabled);
      setOpenMenu(null);
      setAlertsOpen(false);
      setFilialMenuOpen(false);
      setMobileMenuOpen(false);
      if (enabled) {
        if (!activeScreen || !COMMERCIAL_ALLOWED_CODES.includes(activeScreen)) {
          openScreenRaw('230');
        }
        notify('Área Exclusiva Comercial ativada (rotinas #230, #210, #410, #126 e #127).');
      } else {
        setActiveCrmUser(null);
        notify('Retornando ao modo completo do sistema.');
      }
    },
    [activeScreen, notify, openScreenRaw],
  );

  const handleMinimizeWindow = useCallback((code: ScreenCode) => {
    setWindowGeoms((prev) => {
      const curr = prev[code];
      if (!curr) return prev;
      return { ...prev, [code]: { ...curr, minimized: true } };
    });
    setActiveScreen((currActive) => (currActive === code ? null : currActive));
  }, []);

  const handleToggleMaximize = useCallback(
    (code: ScreenCode) => {
      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;
      setWindowGeoms((prev) => {
        const curr = prev[code];
        if (!curr) return prev;
        const nextMax = !curr.maximized;
        if (!nextMax) persistMdiMode('windowed');
        return {
          ...prev,
          [code]: { ...curr, maximized: nextMax, minimized: false, zIndex: nextZ },
        };
      });
      setActiveScreen(code);
    },
    [persistMdiMode],
  );

  const handleCloseTab = useCallback(
    (code: ScreenCode, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      setOpenTabs((prev) => {
        const idx = prev.indexOf(code);
        const next = prev.filter((c) => c !== code);
        setActiveScreen((curr) => {
          if (curr !== code) return curr;
          return next[Math.max(0, idx - 1)] ?? null;
        });
        return next;
      });
      setWindowGeoms((prev) => {
        const next = { ...prev };
        delete next[code];
        return next;
      });
    },
    [],
  );

  const handleMoveResize = useCallback(
    (code: ScreenCode, patch: Partial<Pick<MdiWindowGeom, 'x' | 'y' | 'w' | 'h'>>) => {
      setWindowGeoms((prev) => {
        const curr = prev[code];
        if (!curr) return prev;
        return { ...prev, [code]: { ...curr, ...patch } };
      });
    },
    [],
  );

  const handleTaskbarClick = useCallback(
    (code: ScreenCode) => {
      const geom = windowGeoms[code];
      if (!geom || geom.minimized) {
        focusWindow(code);
      } else if (activeScreen === code) {
        handleMinimizeWindow(code);
      } else {
        focusWindow(code);
      }
    },
    [windowGeoms, activeScreen, focusWindow, handleMinimizeWindow],
  );

  const arrangeMaximizeAll = useCallback(() => {
    persistMdiMode('tabbed');
    setWindowGeoms((prev) => {
      const next = { ...prev };
      openTabs.forEach((c) => {
        if (next[c]) next[c] = { ...next[c]!, maximized: true, minimized: false };
      });
      return next;
    });
    setFiscalGeom((prev) => ({ ...prev, maximized: true, minimized: false }));
    if (!activeScreen && openTabs.length > 0) {
      setActiveScreen(openTabs[openTabs.length - 1]);
    }
    setOpenMenu(null);
  }, [openTabs, activeScreen, persistMdiMode]);

  const arrangeCascade = useCallback(() => {
    if (openTabs.length === 0) return;
    persistMdiMode('windowed');
    const cw = mdiCanvasRef.current?.clientWidth ?? 1200;
    const ch = mdiCanvasRef.current?.clientHeight ?? 680;
    const w = Math.max(520, Math.min(cw - 140, Math.round(cw * 0.72)));
    const h = Math.max(360, Math.min(ch - 100, Math.round(ch * 0.76)));
    setWindowGeoms((prev) => {
      const next = { ...prev };
      openTabs.forEach((c, i) => {
        const step = (i % 7) * 28;
        zCounterRef.current += 1;
        next[c] = {
          x: Math.min(Math.max(8, cw - w - 8), 16 + step),
          y: Math.min(Math.max(8, ch - h - 8), 12 + step),
          w,
          h,
          zIndex: zCounterRef.current,
          minimized: false,
          maximized: false,
        };
      });
      return next;
    });
    setActiveScreen(openTabs[openTabs.length - 1]);
    setOpenMenu(null);
  }, [openTabs, persistMdiMode]);

  const arrangeTileVertical = useCallback(() => {
    if (openTabs.length === 0) return;
    persistMdiMode('windowed');
    const cw = mdiCanvasRef.current?.clientWidth ?? 1200;
    const ch = mdiCanvasRef.current?.clientHeight ?? 680;
    const count = openTabs.length;
    const tileW = Math.max(380, Math.floor((cw - (count + 1) * 6) / count));
    setWindowGeoms((prev) => {
      const next = { ...prev };
      openTabs.forEach((c, i) => {
        zCounterRef.current += 1;
        next[c] = {
          x: 6 + i * (tileW + 6),
          y: 6,
          w: tileW,
          h: Math.max(300, ch - 12),
          zIndex: zCounterRef.current,
          minimized: false,
          maximized: false,
        };
      });
      return next;
    });
    setOpenMenu(null);
  }, [openTabs, persistMdiMode]);

  const arrangeTileHorizontal = useCallback(() => {
    if (openTabs.length === 0) return;
    persistMdiMode('windowed');
    const cw = mdiCanvasRef.current?.clientWidth ?? 1200;
    const ch = mdiCanvasRef.current?.clientHeight ?? 680;
    const count = openTabs.length;
    const tileH = Math.max(220, Math.floor((ch - (count + 1) * 6) / count));
    setWindowGeoms((prev) => {
      const next = { ...prev };
      openTabs.forEach((c, i) => {
        zCounterRef.current += 1;
        next[c] = {
          x: 6,
          y: 6 + i * (tileH + 6),
          w: Math.max(460, cw - 12),
          h: tileH,
          zIndex: zCounterRef.current,
          minimized: false,
          maximized: false,
        };
      });
      return next;
    });
    setOpenMenu(null);
  }, [openTabs, persistMdiMode]);

  const minimizeAllWindows = useCallback(() => {
    setWindowGeoms((prev) => {
      const next = { ...prev };
      openTabs.forEach((c) => {
        if (next[c]) next[c] = { ...next[c]!, minimized: true };
      });
      return next;
    });
    setFiscalGeom((prev) => ({ ...prev, minimized: true }));
    setFiscalFocused(false);
    setActiveScreen(null);
    setOpenMenu(null);
  }, [openTabs]);

  const closeAllWindows = useCallback(() => {
    setOpenTabs([]);
    setActiveScreen(null);
    setWindowGeoms({});
    setFiscalOpen(false);
    setFiscalFocused(false);
    setOpenMenu(null);
  }, []);

  const handleConvertToMinuta = (nextPrefill: MinutaPrefill) => {
    setPrefill(nextPrefill);
    handleNavigate('001');
  };

  const handleShortcutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = shortcutInput.trim().replace(/^#/, '');
    if (!raw) {
      setQuickOpen(true);
      return;
    }
    const found = SCREENS.find(
      (s) => s.code === raw || s.code === raw.padStart(3, '0') || s.label.toLowerCase().includes(raw.toLowerCase()),
    );
    if (found) {
      handleNavigate(found.code);
      setShortcutInput('');
    } else {
      notify(`Atalho "${raw}" não encontrado. Use Ctrl + Espaço para buscar.`, 'error');
    }
  };

  const brandPrimary = sanitizeHexColor(branding.corPrimaria);
  const brandInitial = getBrandInitial(branding.nomeEmpresa);
  const brandHeaderLabel = /\btms\b/i.test(branding.nomeEmpresa)
    ? branding.nomeEmpresa
    : `${branding.nomeEmpresa} TMS`;

  useEffect(() => {
    if (!authReady) {
      document.title = formatBrandTabTitle(branding, 'Carregando');
      return;
    }
    if (!user) {
      document.title = formatBrandTabTitle(branding, 'Autenticação');
      return;
    }
    if (isDriverStandaloneApp || isMotoristaOnly) {
      document.title = `${branding.nomeEmpresa} - App Motorista`;
      return;
    }
    if (isConferenteStandaloneApp) {
      document.title = `${branding.nomeEmpresa} - App Conferente`;
      return;
    }
    const meta = activeScreen ? SCREENS.find((s) => s.code === activeScreen) : null;
    document.title = meta
      ? formatBrandTabTitle(branding, `${meta.label} [${meta.code}]`)
      : formatBrandTabTitle(branding, 'Área de Trabalho');
  }, [authReady, user, branding, activeScreen, isDriverStandaloneApp, isConferenteStandaloneApp, isMotoristaOnly]);

  if (!authReady) {
    return (
      <div className="min-h-screen brudam-desktop-canvas flex items-center justify-center">
        <div className="bg-[#F2F6FB] border border-[#6E8EB4] px-5 py-3 rounded-[2px] brudam-window-shadow text-xs font-semibold text-[#173049]">
          Inicializando {brandHeaderLabel}...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView branding={branding} />
        <OfflineIndicator />
      </>
    );
  }

  if (!profileLoaded) {
    return (
      <div className="min-h-screen brudam-desktop-canvas flex items-center justify-center">
        <div className="bg-[#F2F6FB] border border-[#6E8EB4] px-5 py-3 rounded-[2px] brudam-window-shadow text-xs font-semibold text-[#173049]">
          Verificando permissões do usuário...
        </div>
      </div>
    );
  }

  if (appUserProfile && !appUserProfile.ativo) {
    return (
      <div className="min-h-screen brudam-desktop-canvas flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#EBF1F8] border border-[#5B7A9E] rounded-[2px] brudam-window-shadow overflow-hidden">
          <div className="brudam-titlebar-active px-3 py-1.5 flex items-center gap-2">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.nomeEmpresa}
                className="w-4 h-4 rounded-[2px] object-contain bg-white p-[1px]"
              />
            ) : (
              <span
                className="w-4 h-4 rounded-[2px] text-white text-[10px] font-extrabold flex items-center justify-center"
                style={{ backgroundColor: brandPrimary }}
              >
                {brandInitial}
              </span>
            )}
            <span className="text-[12px] font-bold text-[#0E233A]">Acesso Bloqueado</span>
          </div>
          <div className="p-5 bg-white space-y-3 text-center">
            <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center mx-auto text-red-700">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-bold text-[#0F2438]">
              Sua conta está temporariamente bloqueada
            </h2>
            <p className="text-xs text-[#45607B] leading-relaxed">
              O usuário <span className="font-mono font-bold text-[#173049]">{appUserProfile.username}</span> está inativo no momento. Solicite a liberação ao administrador da transportadora.
            </p>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-[#232E36] hover:bg-[#173049] rounded-[2px] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair e trocar de usuário
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isConferenteStandaloneApp) {
    return (
      <div className="min-h-screen bg-[#0F2C4C] text-[#0F172A]">
        {!dataLoaded && !data.workspace ? (
          <div className="fixed inset-0 bg-[#0F2C4C] flex items-center justify-center p-6">
            <div className="bg-white rounded-xl px-5 py-4 text-xs font-bold text-[#0F2C4C] shadow-xl flex items-center gap-2.5">
              <div
                className="w-6 h-6 rounded text-white font-extrabold flex items-center justify-center"
                style={{ backgroundColor: brandPrimary }}
              >
                {brandInitial}
              </div>
              <span>Carregando {branding.nomeEmpresa} Conferente...</span>
            </div>
          </div>
        ) : (
          <AppConferenteScreen
            uid={effectiveOwnerId}
            data={data}
            operatorName={operatorDisplayName}
            onRefresh={refreshData}
            onNotify={notify}
            fullscreen
            standalone
          />
        )}
        {toast && (
          <div
            role="status"
            className={`fixed top-3 left-1/2 -translate-x-1/2 z-[150] px-4 py-2 rounded-lg text-xs font-bold shadow-xl border ${
              toast.tone === 'error'
                ? 'bg-red-700 text-white border-red-900'
                : 'bg-[#0F2C4C] text-white border-white/20'
            }`}
          >
            {toast.msg}
          </div>
        )}
      </div>
    );
  }

  if (isDriverStandaloneApp || isMotoristaOnly) {
    return (
      <div className="min-h-screen bg-[#232E36] text-[#0F172A]">
        {!dataLoaded && !data.workspace ? (
          <div className="fixed inset-0 bg-[#232E36] flex items-center justify-center p-6">
            <div className="bg-white rounded-xl px-5 py-4 text-xs font-bold text-[#173049] shadow-xl flex items-center gap-2.5">
              <div
                className="w-6 h-6 rounded text-white font-extrabold flex items-center justify-center"
                style={{ backgroundColor: brandPrimary }}
              >
                {brandInitial}
              </div>
              <span>Carregando {branding.nomeEmpresa} Motorista...</span>
            </div>
          </div>
        ) : (
          <AppMotoristaScreen
            uid={effectiveOwnerId}
            data={data}
            onRefresh={refreshData}
            onNotify={notify}
            fullscreen
            standalone
          />
        )}

        {isMotoristaOnly && (
          <button
            type="button"
            onClick={() => void signOut(auth)}
            title="Sair da conta"
            className="fixed bottom-3 right-3 z-[110] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#232E36]/90 text-white border border-white/20 text-[11px] font-bold shadow-lg hover:bg-red-700 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        )}

        {toast && (
          <div
            role="status"
            className={`fixed top-3 left-3 right-3 mx-auto max-w-md z-[120] px-3 py-2 text-xs font-semibold rounded-lg border shadow-lg flex items-center justify-between gap-2 ${
              toast.tone === 'error'
                ? 'bg-red-50 text-red-900 border-red-400'
                : 'bg-[#ECFDF5] text-emerald-950 border-emerald-500'
            }`}
          >
            <span>{toast.msg}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Fechar aviso"
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <OfflineIndicator />
      </div>
    );
  }

  const effectiveAllowedCodes: ScreenCode[] = commercialOnlyMode
    ? COMMERCIAL_ALLOWED_CODES.filter((c) => allowedByRoleSet.has(c))
    : allowedByRole;
  const allowedScreenSet = new Set<ScreenCode>(effectiveAllowedCodes);
  const visibleScreens = SCREENS.filter((s) => allowedScreenSet.has(s.code));
  const canViewGerencia = canAccessGerencia(appUserProfile?.cargo, isWorkspaceOwner);
  const visibleModules = SCREEN_MODULES.filter(
    (mod) =>
      (mod !== 'Gerência' || canViewGerencia) &&
      visibleScreens.some((s) => s.module === mod),
  );
  const DUPLICATE_LEGACY_CODES = new Set<ScreenCode>([
    '001', '126', '127', '129', '131', '220', '230', '410', '438', '439', '450', '620', '630', '700', '910',
  ]);
  const visibleFavorites = (commercialOnlyMode ? [] : favoriteScreens).filter(
    (c) =>
      allowedScreenSet.has(c) &&
      !DUPLICATE_LEGACY_CODES.has(c) &&
      !MENUBAR_PRIMARY_CODES.has(c),
  );
  const visibleDesktopShortcuts = (
    commercialOnlyMode ? COMMERCIAL_ALLOWED_CODES : DESKTOP_SHORTCUTS
  ).filter((c) => allowedScreenSet.has(c));
  const visibleOpenTabs = openTabs.filter((c) => allowedScreenSet.has(c));

  const activeMeta = activeScreen ? SCREENS.find((s) => s.code === activeScreen) : null;
  const anyVisibleMaximized =
    !isMobile &&
    visibleOpenTabs.some((c) => {
      const g = windowGeoms[c];
      return g && !g.minimized && g.maximized && activeScreen === c;
    });

  const renderScreenByCode = (code: ScreenCode) => {
    const isFav = favoriteScreens.includes(code);
    const onToggleFav = () => toggleFavorite(code);

    switch (code) {
      case '000':
        return (
          <GerenciaHub
            uid={effectiveOwnerId}
            data={scopedData}
            seeding={seeding}
            onSeedDemo={handleSeedDemo}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        );
      case '001':
        return (
          <OperacionalHub
            initialGroup="emissao"
            initialCode="001"
            initialLabel="001 - Emitir Minuta"
            uid={effectiveOwnerId}
            data={scopedData}
            prefill={prefill}
            onClearPrefill={() => setPrefill(null)}
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      case '126':
        return (
          <OperacionalHub
            initialGroup="rastreamento"
            initialCode="126"
            initialLabel="126 - Rastreamento de Remessas"
            uid={effectiveOwnerId}
            data={scopedData}
            canEditDelivered={canEditDelivered}
            operatorName={operatorDisplayName}
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      case '127':
        return (
          <PortalRastreioScreen
            uid={effectiveOwnerId}
            minutas={scopedData.minutas}
            onNotify={notify}
            isFavorite={isFav}
            onToggleFavorite={onToggleFav}
          />
        );
      case '129':
        return (
          <OperacionalHub
            initialGroup="manifestos"
            initialCode="186"
            initialLabel="186 - Manifestos > Agentes representantes"
            uid={effectiveOwnerId}
            data={scopedData}
            canEditDelivered={canEditDelivered}
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      case '130':
        return (
          <ControleViagensScreen
            uid={effectiveOwnerId}
            operatorName={operatorDisplayName}
            data={scopedData}
            canEditDelivered={canEditDelivered}
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
            isFavorite={isFav}
            onToggleFavorite={onToggleFav}
          />
        );
      case '131':
        return (
          <CriarViagemScreen
            uid={effectiveOwnerId}
            data={scopedData}
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
            isFavorite={isFav}
            onToggleFavorite={onToggleFav}
          />
        );
      case '382':
        return (
          <OperacionalHub
            initialGroup="coletas"
            initialCode="138"
            initialLabel="138 - Lista de Coletas"
            uid={effectiveOwnerId}
            data={scopedData}
            prefill={prefill}
            onClearPrefill={() => setPrefill(null)}
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      case '210':
        return (
          <ComercialHub
            uid={effectiveOwnerId}
            operatorEmail={user.email ?? ''}
            data={scopedData}
            activeCrmUser={activeCrmUser}
            commercialOnlyMode={commercialOnlyMode}
            onSelectCrmUser={setActiveCrmUser}
            onToggleCommercialMode={handleToggleCommercialMode}
            initialGroup="cotacoes"
            initialCode="026"
            onRefresh={refreshData}
            onNotify={notify}
            onConvertToMinuta={handleConvertToMinuta}
            onNavigate={handleNavigate}
          />
        );
      case '220':
        return (
          <CadastrosHub
            uid={effectiveOwnerId}
            data={data}
            initialTab="tabelas"
            canManageUsers={canManageUsersAccess}
            currentAuthUid={user.uid}
            isAdminOrOwner={isAdminOrOwner}
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '230':
        return (
          <ComercialHub
            uid={effectiveOwnerId}
            operatorEmail={user.email ?? ''}
            data={scopedData}
            activeCrmUser={activeCrmUser}
            commercialOnlyMode={commercialOnlyMode}
            onSelectCrmUser={setActiveCrmUser}
            onToggleCommercialMode={handleToggleCommercialMode}
            initialGroup="crm"
            initialCode="crm"
            onRefresh={refreshData}
            onNotify={notify}
            onConvertToMinuta={handleConvertToMinuta}
            onNavigate={handleNavigate}
          />
        );
      case '400':
        return (
          <CadastrosHub
            uid={effectiveOwnerId}
            data={data}
            canManageUsers={canManageUsersAccess}
            currentAuthUid={user.uid}
            isAdminOrOwner={isAdminOrOwner}
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '410':
        return (
          <CadastrosHub
            uid={effectiveOwnerId}
            data={data}
            initialTab="clientes"
            canManageUsers={canManageUsersAccess}
            currentAuthUid={user.uid}
            isAdminOrOwner={isAdminOrOwner}
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '437':
        return (
          <FrotaHub
            uid={effectiveOwnerId}
            data={data}
            initialGroup="cadastro"
            initialCode="437"
            initialLabel="437 - Veiculos"
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '438':
        return (
          <FrotaHub
            uid={effectiveOwnerId}
            data={data}
            initialGroup="abastecimento"
            initialCode="abastecimento"
            initialLabel="Abastecimento"
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '439':
        return (
          <FrotaHub
            uid={effectiveOwnerId}
            data={data}
            initialGroup="manutencao"
            initialCode="manutencao"
            initialLabel="Manutenção"
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '450':
        return (
          <CadastrosHub
            uid={effectiveOwnerId}
            data={data}
            initialTab="motoristas"
            canManageUsers={canManageUsersAccess}
            currentAuthUid={user.uid}
            isAdminOrOwner={isAdminOrOwner}
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '510':
        return (
          <OcorrenciasScreen
            uid={effectiveOwnerId}
            data={scopedData}
            canEditDelivered={canEditDelivered}
            operatorName={operatorDisplayName}
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '610':
        return (
          <FinanceiroHub
            uid={effectiveOwnerId}
            data={scopedData}
            initialGroup="notas"
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      case '620':
        return (
          <FinanceiroHub
            uid={effectiveOwnerId}
            data={scopedData}
            initialGroup="lancamentos"
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      case '630':
        return (
          <FinanceiroHub
            uid={effectiveOwnerId}
            data={scopedData}
            initialGroup="contrafatura"
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      case '140':
        return (
          <TorreControleScreen
            uid={effectiveOwnerId}
            data={scopedData}
            onRefresh={refreshData}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        );
      case '700':
        return (
          <AppMotoristaScreen
            uid={effectiveOwnerId}
            data={data}
            onRefresh={refreshData}
            onNotify={notify}
            isFavorite={isFav}
            onToggleFavorite={onToggleFav}
            fullscreen={driverFullscreen && activeScreen === '700'}
            onToggleFullscreen={() => setDriverFullscreen((v) => !v)}
          />
        );
      case '710':
        return (
          <AppConferenteScreen
            uid={effectiveOwnerId}
            data={data}
            operatorName={operatorDisplayName}
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '350':
        return (
          <RhHub
            uid={effectiveOwnerId}
            data={data}
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      case '800':
        return (
          <IntegracoesScreen
            uid={effectiveOwnerId}
            operatorLabel={operatorDisplayName}
            data={data}
            canEdit={canEditDelivered}
            onRefresh={refreshData}
            onNotify={notify}
          />
        );
      case '900':
        return (
          <ConfiguracoesScreen
            uid={effectiveOwnerId}
            workspace={data.workspace}
            branding={branding}
            clients={data.clients}
            onBrandingChanged={(next) => {
              setBranding(next);
              cacheBranding(next);
            }}
            onChanged={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
            isFavorite={isFav}
            onToggleFavorite={onToggleFav}
          />
        );
      case '910':
        return (
          <UsuariosPermissoesScreen
            workspaceOwnerId={effectiveOwnerId}
            currentAuthUid={user.uid}
            currentUserName={operatorDisplayName}
            isWorkspaceOwner={isWorkspaceOwner}
            canManageUsers={canManageUsersAccess}
            isAdminOrOwner={isAdminOrOwner}
            workspace={data.workspace}
            branding={branding}
            clients={data.clients}
            onNotify={notify}
            onNavigate={handleNavigate}
            isFavorite={isFav}
            onToggleFavorite={onToggleFav}
          />
        );
      case '920':
        return (
          <AuditoriaDestravamentoScreen
            uid={effectiveOwnerId}
            operatorName={operatorDisplayName}
            data={data}
            canEditDelivered={canEditDelivered}
            onRefresh={refreshData}
            onNotify={notify}
            onNavigate={handleNavigate}
          />
        );
      default:
        return null;
    }
  };

  return (
    <FilialContext.Provider value={filialCtxValue}>
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#B5CBE3] text-[#0F172A] select-none sm:select-auto">
      {/* 1. Native Desktop Top Application Chrome */}
      <header ref={navRef} className="shrink-0 z-40 no-print">
        <div className="h-[28px] brudam-app-titlebar px-2.5 flex items-center justify-between gap-2 select-none">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden p-0.5 text-slate-200 hover:text-white rounded-[2px] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.nomeEmpresa}
                className="w-4 h-4 rounded-[2px] object-contain bg-white p-[1px] shrink-0"
              />
            ) : (
              <span
                className="w-4 h-4 rounded-[2px] flex items-center justify-center font-extrabold text-[10px] text-white shrink-0"
                style={{ backgroundColor: brandPrimary }}
              >
                {brandInitial}
              </span>
            )}
            <span className="text-[12px] font-bold tracking-tight text-white whitespace-nowrap truncate">
              {brandHeaderLabel}
              {activeMeta ? ` — ${activeMeta.label} [${activeMeta.code}]` : ' — Área de Trabalho'}
            </span>
            <span className="text-[11px] text-slate-300 hidden md:inline truncate">
              ({data.workspace?.companyName || branding.nomeEmpresa})
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {allowedByRoleSet.has('230') && (
              <button
                type="button"
                onClick={() => handleToggleCommercialMode(!commercialOnlyMode)}
                title={
                  commercialOnlyMode
                    ? 'Sair da Área Exclusiva Comercial e exibir todos os módulos'
                    : 'Entrar na Área Exclusiva Comercial / CRM (#230)'
                }
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-[2px] cursor-pointer transition-colors border ${
                  commercialOnlyMode
                    ? 'bg-[#F26522] border-[#FFB088] text-white hover:bg-[#D95314]'
                    : 'bg-[#2C4764] border-[#5D7EA1] text-orange-200 hover:bg-[#36577B] hover:text-white'
                }`}
              >
                <Headset className="w-3 h-3" />
                <span className="hidden sm:inline">
                  {commercialOnlyMode
                    ? `Comercial${activeCrmUser ? `: ${activeCrmUser.nome.split(' ')[0]}` : ''} · Sair`
                    : 'Área Comercial'}
                </span>
              </button>
            )}
            {(isWorkspaceOwner || appUserProfile?.cargo === 'admin' || allowedByRoleSet.has('700')) && (
              <button
                type="button"
                onClick={() => setDriverShareModalOpen(true)}
                title="Link e QR Code para baixar o App do Motorista"
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-[2px] cursor-pointer transition-colors border bg-[#2C4764] border-[#5D7EA1] text-white hover:bg-[#36577B]"
              >
                <QrCode className="w-3 h-3 text-[#F26522]" />
                <span className="hidden sm:inline">QR App</span>
              </button>
            )}
            <button
              type="button"
              onClick={minimizeAllWindows}
              title="Minimizar todas e mostrar área de trabalho"
              className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-slate-200 hover:text-white hover:bg-white/15 rounded-[2px] cursor-pointer"
            >
              <MinusSquare className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              title="Sair do sistema"
              aria-label="Sair do sistema"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 hover:text-white hover:bg-red-600/80 rounded-[2px] cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
        <div className="h-[2px] bg-[#F26522]" />

        {/* 2. Classic Windows Desktop Menu Bar */}
        <div className="hidden lg:flex h-[29px] brudam-menubar px-2 items-center justify-between gap-2 text-[11px] select-none relative z-[60]">
          <div className="flex items-center gap-0.5 min-w-0">
          {visibleModules.map((mod) => {
            const items = visibleScreens.filter((s) => s.module === mod);
            const isActiveModule =
              !fiscalFocused && activeScreen
                ? mod === 'Operacional'
                  ? activeScreen !== '140' && items.some((i) => i.code === activeScreen)
                  : items.some((i) => i.code === activeScreen)
                : false;
            const directCode: ScreenCode =
              mod === 'Gerência'
                ? (allowedScreenSet.has('000') ? '000' : items[0].code)
                : mod === 'Operacional'
                  ? (allowedScreenSet.has('382') ? '382' : items[0].code)
                  : mod === 'Viagens'
                    ? (allowedScreenSet.has('130') ? '130' : items[0].code)
                    : mod === 'Comercial'
                      ? (allowedScreenSet.has('210') ? '210' : items[0].code)
                      : mod === 'Cadastro'
                        ? (allowedScreenSet.has('400') ? '400' : items[0].code)
                        : mod === 'Frota & Cadastros'
                          ? (allowedScreenSet.has('437') ? '437' : items[0].code)
                          : mod === 'RH'
                            ? (allowedScreenSet.has('350') ? '350' : items[0].code)
                            : mod === 'SAC'
                              ? (allowedScreenSet.has('510') ? '510' : items[0].code)
                              : mod === 'Financeiro'
                                ? (allowedScreenSet.has('610') ? '610' : items[0].code)
                                : mod === 'Integrações'
                                  ? (allowedScreenSet.has('800') ? '800' : items[0].code)
                                  : mod === 'Sistema'
                                    ? (allowedScreenSet.has('900') ? '900' : items[0].code)
                                    : items[0].code;
            const displayLabel = mod === 'Frota & Cadastros' ? 'Frota' : mod;
            return (
              <React.Fragment key={mod}>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setFiscalFocused(false);
                    handleNavigate(directCode);
                  }}
                  className={`px-2 py-0.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap border ${
                    isActiveModule
                      ? 'bg-[#FFEFC8] border-[#D4A23A] text-[#0E233A] font-semibold'
                      : 'border-transparent text-[#16304A] hover:bg-[#D7E6F7] hover:border-[#8FAAC8]'
                  }`}
                >
                  {displayLabel}
                </button>
                {mod === 'Operacional' && allowedScreenSet.has('140') && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setFiscalFocused(false);
                      handleNavigate('140');
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap border ${
                      !fiscalFocused && activeScreen === '140'
                        ? 'bg-[#FFEFC8] border-[#D4A23A] text-[#0E233A] font-semibold'
                        : 'border-transparent text-[#16304A] hover:bg-[#D7E6F7] hover:border-[#8FAAC8]'
                    }`}
                  >
                    <Radio className="w-3 h-3 text-[#0D7A5F]" />
                    <span>Torre ao Vivo</span>
                  </button>
                )}
                {mod === 'Frota & Cadastros' && !commercialOnlyMode && (
                  <button
                    type="button"
                    onClick={openFiscalWindow}
                    className={`px-2 py-0.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap border ${
                      fiscalOpen && fiscalFocused && !fiscalGeom.minimized
                        ? 'bg-[#FFEFC8] border-[#D4A23A] text-[#0E233A] font-semibold'
                        : 'border-transparent text-[#16304A] hover:bg-[#D7E6F7] hover:border-[#8FAAC8]'
                    }`}
                  >
                    Fiscal
                  </button>
                )}
              </React.Fragment>
            );
          })}

          {/* Menu "Janelas" — Controle real de modos de abertura MDI */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setAlertsOpen(false);
                setOpenMenu(openMenu === 'Janelas' ? null : 'Janelas');
              }}
              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-[2px] transition-colors cursor-pointer whitespace-nowrap border ${
                openMenu === 'Janelas'
                  ? 'bg-[#CBE0F7] border-[#769AC2] text-[#0E233A] font-semibold'
                  : 'border-transparent text-[#16304A] hover:bg-[#D7E6F7] hover:border-[#8FAAC8]'
              }`}
            >
              <span>Janelas</span>
              <ChevronDown className="w-2.5 h-2.5 opacity-70" />
            </button>

            {openMenu === 'Janelas' && (
              <div className="absolute left-0 top-full mt-[1px] w-64 bg-[#F6F9FC] border border-[#7E98B7] rounded-[2px] brudam-window-shadow py-1 z-50 text-[11px] text-[#0F2438]">
                <button
                  type="button"
                  onClick={arrangeMaximizeAll}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#0078D7] hover:text-white cursor-pointer"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Maximizar em Abas {mdiMode === 'tabbed' ? '(ativo)' : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={arrangeCascade}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#0078D7] hover:text-white cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Janelas em Cascata</span>
                </button>
                <button
                  type="button"
                  onClick={arrangeTileVertical}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#0078D7] hover:text-white cursor-pointer"
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Lado a lado (Vertical)</span>
                </button>
                <button
                  type="button"
                  onClick={arrangeTileHorizontal}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#0078D7] hover:text-white cursor-pointer"
                >
                  <Rows2 className="w-3.5 h-3.5" />
                  <span>Lado a lado (Horizontal)</span>
                </button>
                <div className="my-1 border-t border-[#C4D3E5]" />
                <button
                  type="button"
                  onClick={minimizeAllWindows}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#0078D7] hover:text-white cursor-pointer"
                >
                  <MinusSquare className="w-3.5 h-3.5" />
                  <span>Minimizar todas</span>
                </button>
                <button
                  type="button"
                  onClick={closeAllWindows}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-red-700 hover:bg-red-600 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Fechar todas as janelas</span>
                </button>

                {visibleOpenTabs.length > 0 && (
                  <>
                    <div className="my-1 border-t border-[#C4D3E5]" />
                    <div className="px-3 py-0.5 text-[10px] font-bold text-[#4B637C]">
                      Abertas ({visibleOpenTabs.length})
                    </div>
                    {visibleOpenTabs.map((code) => {
                      const s = SCREENS.find((x) => x.code === code);
                      if (!s) return null;
                      const g = windowGeoms[code];
                      return (
                        <button
                          key={`win-menu-${code}`}
                          type="button"
                          onClick={() => {
                            focusWindow(code);
                            setOpenMenu(null);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-1 text-left hover:bg-[#0078D7] hover:text-white cursor-pointer ${
                            activeScreen === code ? 'font-bold bg-[#FFEFC8]' : ''
                          }`}
                        >
                          <span className="truncate">
                            <span className="font-mono mr-1.5">{s.code}</span>
                            {s.shortLabel}
                          </span>
                          {g?.minimized && <span className="text-[10px] opacity-70">(min)</span>}
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Seletor de Filiais (Topo) */}
            <div className="relative hidden sm:block">
              {canSwitchBranches ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setAlertsOpen(false);
                      setFilialMenuOpen((v) => !v);
                    }}
                    title={`Filial ativa: ${activeFilialLabel} — clique para alternar`}
                    className={`inline-flex items-center gap-1 h-[21px] px-1.5 rounded-[2px] border text-[10px] font-semibold cursor-pointer transition-colors max-w-[175px] ${
                      activeFilial && !activeFilial.isTodas
                        ? 'bg-[#FFEFC8] border-[#D4A23A] text-[#0E233A]'
                        : 'brudam-desk-btn text-[#173049]'
                    }`}
                  >
                    <Building2 className="w-3 h-3 text-[#0B4F9C] shrink-0" />
                    <span className="truncate">
                      {activeFilial?.isTodas
                        ? 'Todas as Filiais'
                        : activeFilial?.sigla || activeFilialLabel}
                    </span>
                    <ChevronDown className="w-2.5 h-2.5 opacity-70 shrink-0" />
                  </button>

                  {filialMenuOpen && (
                    <div className="absolute right-0 top-full mt-1 w-72 bg-[#F6F9FC] border border-[#7E98B7] rounded-[2px] brudam-window-shadow z-[75] overflow-hidden">
                      <div className="brudam-titlebar-active px-2.5 py-1 flex items-center justify-between text-[11px] font-bold">
                        <span className="inline-flex items-center gap-1.5">
                          <Building2 className="w-3 h-3" />
                          Trocar Filial Ativa
                        </span>
                        <span className="font-mono text-[10px] text-[#173049]">
                          {Math.max(0, filialOptions.length - 1)} unidade(s)
                        </span>
                      </div>
                      <div className="max-h-72 overflow-y-auto brudam-scroll bg-white divide-y divide-[#E4ECF5]">
                        {filialOptions.map((opt) => {
                          const selected = opt.id === activeFilialId;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setActiveFilialId(opt.id)}
                              className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#E7F0FA] text-[#0B4F9C]'
                                  : 'hover:bg-[#F1F6FC] text-[#0F2438]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold truncate flex items-center gap-1.5">
                                  <span>{opt.nome}</span>
                                  {opt.isTodas && (
                                    <span className="text-[9px] font-mono px-1 py-[1px] rounded-[2px] bg-[#0B4F9C] text-white">
                                      GLOBAL
                                    </span>
                                  )}
                                  {opt.isMatriz && (
                                    <span className="text-[9px] font-mono px-1 py-[1px] rounded-[2px] bg-[#E2ECFA] text-[#0B4F9C]">
                                      MATRIZ
                                    </span>
                                  )}
                                  {!opt.isTodas && !opt.isMatriz && opt.sigla && (
                                    <span className="text-[9px] font-mono px-1 py-[1px] rounded-[2px] bg-[#F1F5F9] text-[#334155]">
                                      {opt.sigla}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-[#45607B] truncate">
                                  {opt.isTodas
                                    ? 'Visualizar e ajustar viagens e documentos de todas as filiais'
                                    : [opt.cidadeUf, opt.cnpj].filter(Boolean).join(' • ') ||
                                      (opt.isMatriz ? 'Unidade principal da empresa' : 'Filial ativa')}
                                </div>
                              </div>
                              {selected && <Check className="w-3.5 h-3.5 text-[#0B4F9C] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                      <div className="bg-[#EDF3FA] border-t border-[#C4D3E5] px-2 py-1.5">
                        <button
                          type="button"
                          onClick={handleOpenGerenciarFiliais}
                          className="w-full flex items-center justify-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-[#0B4F9C] bg-white hover:bg-[#EFF6FF] border border-[#93B4DC] rounded-[2px] cursor-pointer transition-colors"
                        >
                          <Building2 className="w-3 h-3" />
                          <span>Gerenciar Filiais (Cadastro #400)</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div
                  title={`Unidade vinculada: ${activeFilialLabel} (troca restrita a Admin / TI / Gerência)`}
                  className="inline-flex items-center gap-1 h-[21px] px-1.5 rounded-[2px] border border-[#A8B9CC] bg-[#E8EEF5] text-[10px] font-semibold text-[#334B66] max-w-[160px]"
                >
                  <Lock className="w-2.5 h-2.5 shrink-0 opacity-75" />
                  <span className="truncate">{activeFilial?.sigla || activeFilialLabel}</span>
                </div>
              )}
            </div>

            <form onSubmit={handleShortcutSubmit} className="hidden xl:flex items-center relative">
              <Search className="w-3 h-3 text-[#45607B] absolute left-1.5 pointer-events-none" />
              <input
                type="text"
                value={shortcutInput}
                onChange={(e) => setShortcutInput(e.target.value)}
                placeholder="#Atalho (130)"
                className="w-28 pl-5 pr-1.5 py-0.5 h-[21px] text-[10px] bg-white text-[#0F172A] placeholder:text-slate-500 border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:border-[#F26522] font-mono"
              />
            </form>

            {/* Central de Alertas (Desktop) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setFilialMenuOpen(false);
                  setAlertsOpen((v) => !v);
                }}
                title="Alertas operacionais e financeiros"
                aria-label="Abrir alertas"
                className="relative inline-flex items-center justify-center h-[21px] w-[24px] brudam-desk-btn rounded-[2px] cursor-pointer"
              >
                <Bell className="w-3 h-3 text-[#173049]" />
                {alerts.totalCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-[2px] bg-[#D95314] text-white text-[8px] font-bold font-mono flex items-center justify-center leading-none border border-white">
                    {alerts.totalCount > 99 ? '99+' : alerts.totalCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 top-full mt-1 w-80 bg-[#F6F9FC] border border-[#7E98B7] rounded-[2px] brudam-window-shadow z-[70] overflow-hidden">
                  <div className="brudam-titlebar-active px-2.5 py-1 flex items-center justify-between text-[11px] font-bold">
                    <span>Central de Alertas</span>
                    <span className="font-mono text-[#173049]">{alerts.totalCount}</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto brudam-scroll bg-white divide-y divide-[#E4ECF5]">
                    {alerts.items.length === 0 ? (
                      <div className="p-4 text-xs text-[#45607B] text-center">
                        Nenhuma pendência no momento.
                      </div>
                    ) : (
                      alerts.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigate(item.target)}
                          className="w-full px-3 py-2 text-left hover:bg-[#E7F0FA] flex items-start gap-2 transition-colors cursor-pointer"
                        >
                          {item.icon === 'occ' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          ) : item.icon === 'col' ? (
                            <Truck className="w-3.5 h-3.5 text-[#1565C0] shrink-0 mt-0.5" />
                          ) : (
                            <DollarSign className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[#0F2438] truncate">
                              {item.title}
                            </div>
                            <div className="text-[10px] text-[#45607B] truncate">{item.detail}</div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={loadingData}
              title="Atualizar dados"
              aria-label="Atualizar dados"
              className="inline-flex items-center justify-center h-[21px] w-[24px] brudam-desk-btn rounded-[2px] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 text-[#173049] ${loadingData ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Submenu horizontal do módulo ativo colado logo abaixo do menu principal */}
        <div ref={setSubnavSlot} className="w-full relative z-50 empty:hidden" />

        {/* Faixa de particularidades e isolamento da filial ativa */}
        {activeFilial && !activeFilial.isTodas && (
          <div className="bg-[#FFF9E6] border-b border-[#DFC97B] px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#4B3800]">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 font-bold text-[#3A2B00]">
                <Building2 className="w-3 h-3 text-[#9A6F00]" />
                {activeFilial.nome}
                {activeFilial.sigla ? ` (${activeFilial.sigla})` : ''}
              </span>
              {activeFilial.cnpj && (
                <span className="font-mono text-[#614900]">{activeFilial.cnpj}</span>
              )}
              {activeFilial.perfilOperacional && (
                <span className="px-1.5 py-[1px] rounded-[2px] bg-white border border-[#DFC97B] font-semibold text-[#5C4400]">
                  {activeFilial.perfilOperacional}
                </span>
              )}
              {activeFilial.serieCte && (
                <span className="px-1.5 py-[1px] rounded-[2px] bg-blue-50 border border-blue-200 font-semibold text-[#0B4F9C]">
                  {activeFilial.serieCte}
                </span>
              )}
              {activeFilial.rntrc && (
                <span className="font-mono text-[#614900]">RNTRC {activeFilial.rntrc}</span>
              )}
              {activeFilial.horarioOperacao && (
                <span className="hidden md:inline text-[#614900]">
                  Horário: {activeFilial.horarioOperacao}
                </span>
              )}
              {activeFilial.emiteCteProprio && (
                <span className="px-1.5 py-[1px] rounded-[2px] bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
                  CT-e Próprio
                </span>
              )}
              {activeFilial.operacao24h && (
                <span className="px-1.5 py-[1px] rounded-[2px] bg-purple-50 border border-purple-200 font-semibold text-purple-800">
                  24h
                </span>
              )}
              <span className="hidden lg:inline text-[#7A5C00] border-l border-[#DFC97B] pl-2 font-mono">
                {scopedData.manifestos.length} viagem(ns) · {scopedData.minutas.length} doc(s) · {scopedData.coletas.length} coleta(s)
              </span>
            </div>
            {canSwitchBranches && (
              <button
                type="button"
                onClick={() => setActiveFilialId(TODAS_FILIAIS_ID)}
                className="text-[10px] font-bold text-[#0B4F9C] hover:underline cursor-pointer shrink-0"
              >
                Ver Todas as Filiais
              </button>
            )}
          </div>
        )}

        {/* 3. Barra auxiliar exibida apenas no mobile ou quando há atalhos favoritos */}
        <div
          className={`brudam-toolbar px-2 py-1 items-center justify-between gap-2 ${
            visibleFavorites.length > 0 ? 'flex' : 'flex lg:hidden'
          }`}
        >
          <div className="flex items-center gap-1 overflow-x-auto brudam-scroll min-w-0">
            {visibleFavorites.map((code) => {
              const screen = SCREENS.find((s) => s.code === code);
              if (!screen) return null;
              const isOpen = visibleOpenTabs.includes(code);
              const active = activeScreen === code && !windowGeoms[code]?.minimized;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleNavigate(code)}
                  title={`${screen.label} (#${screen.code})`}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[2px] text-[11px] whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#FFEFC8] border-[#D49E2A] text-[#0F2438] font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
                      : isOpen
                        ? 'bg-[#E5EFFA] border-[#87A5C8] text-[#173049] font-semibold'
                        : 'brudam-desk-btn text-[#173049] font-medium'
                  }`}
                >
                  {getScreenIcon(code, 'w-3.5 h-3.5 shrink-0')}
                  <span className="hidden xl:inline">{screen.shortLabel}</span>
                  <span className="xl:hidden font-mono text-[10px]">{screen.code}</span>
                </button>
              );
            })}
          </div>

          <div className="flex lg:hidden items-center gap-1 shrink-0">
            <form onSubmit={handleShortcutSubmit} className="hidden sm:flex items-center relative">
              <Search className="w-3 h-3 text-[#45607B] absolute left-2 pointer-events-none" />
              <input
                type="text"
                value={shortcutInput}
                onChange={(e) => setShortcutInput(e.target.value)}
                placeholder="#Atalho (ex: 130)"
                className="w-32 pl-6 pr-2 py-1 text-[11px] bg-white text-[#0F172A] placeholder:text-slate-500 border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:border-[#F26522] font-mono"
              />
            </form>

            {/* Central de Alertas (Mobile) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setAlertsOpen((v) => !v);
                }}
                title="Alertas operacionais e financeiros"
                aria-label="Abrir alertas"
                className="relative inline-flex items-center justify-center p-1.5 brudam-desk-btn rounded-[2px] cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-[#173049]" />
                {alerts.totalCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-0.5 rounded-[2px] bg-[#D95314] text-white text-[9px] font-bold font-mono flex items-center justify-center leading-none border border-white">
                    {alerts.totalCount > 99 ? '99+' : alerts.totalCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 top-full mt-1 w-80 bg-[#F6F9FC] border border-[#7E98B7] rounded-[2px] brudam-window-shadow z-50 overflow-hidden">
                  <div className="brudam-titlebar-active px-2.5 py-1 flex items-center justify-between text-[11px] font-bold">
                    <span>Central de Alertas</span>
                    <span className="font-mono text-[#173049]">{alerts.totalCount}</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto brudam-scroll bg-white divide-y divide-[#E4ECF5]">
                    {alerts.items.length === 0 ? (
                      <div className="p-4 text-xs text-[#45607B] text-center">
                        Nenhuma pendência no momento.
                      </div>
                    ) : (
                      alerts.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigate(item.target)}
                          className="w-full px-3 py-2 text-left hover:bg-[#E7F0FA] flex items-start gap-2 transition-colors cursor-pointer"
                        >
                          {item.icon === 'occ' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          ) : item.icon === 'col' ? (
                            <Truck className="w-3.5 h-3.5 text-[#1565C0] shrink-0 mt-0.5" />
                          ) : (
                            <DollarSign className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[#0F2438] truncate">
                              {item.title}
                            </div>
                            <div className="text-[10px] text-[#45607B] truncate">{item.detail}</div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={loadingData}
              title="Atualizar dados"
              aria-label="Atualizar dados"
              className="p-1.5 brudam-desk-btn rounded-[2px] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#173049] ${loadingData ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 4. Classic Brudam Folder Tab Bar (active tab uses #F5B942 gold top edge!) */}
        {(visibleOpenTabs.length > 0 || fiscalOpen) && (mdiMode === 'tabbed' || anyVisibleMaximized || fiscalGeom.maximized || isMobile) && (
          <div className="bg-[#DCE6F2] border-b border-[#8FA6C2] px-2 pt-1 flex items-end gap-0.5 overflow-x-auto brudam-scroll">
            {visibleOpenTabs.map((code) => {
              const screen = SCREENS.find((s) => s.code === code);
              if (!screen) return null;
              const active = !fiscalFocused && activeScreen === code && !windowGeoms[code]?.minimized;
              return (
                <div
                  key={`tab-${code}`}
                  onClick={() => {
                    setFiscalFocused(false);
                    focusWindow(code);
                  }}
                  className={`group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-t-[2px] text-[11px] cursor-pointer whitespace-nowrap border border-b-0 transition-colors ${
                    active
                      ? 'bg-[#FFFFFF] border-[#7D97B5] border-t-2 border-t-[#F5B942] text-[#0E233A] font-bold -mb-[1px] pb-[5px] z-10'
                      : 'bg-[#CAD8E8] border-[#93ABCA] text-[#2A4460] hover:bg-[#E2ECF7]'
                  }`}
                >
                  {getScreenIcon(code, 'w-3 h-3 shrink-0')}
                  <span className={`font-mono tabular-nums ${active ? 'text-[#F26522]' : 'text-[#4B6682]'}`}>
                    {screen.code}
                  </span>
                  <span>{screen.shortLabel}</span>
                  <button
                    type="button"
                    onClick={(e) => handleCloseTab(code, e)}
                    aria-label={`Fechar ${screen.shortLabel}`}
                    className="ml-0.5 p-0.5 rounded-[2px] hover:bg-red-100 text-slate-500 hover:text-red-700 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
            {fiscalOpen && (
              <div
                onClick={openFiscalWindow}
                className={`group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-t-[2px] text-[11px] cursor-pointer whitespace-nowrap border border-b-0 transition-colors ${
                  fiscalFocused && !fiscalGeom.minimized
                    ? 'bg-[#FFFFFF] border-[#7D97B5] border-t-2 border-t-[#F5B942] text-[#0E233A] font-bold -mb-[1px] pb-[5px] z-10'
                    : 'bg-[#CAD8E8] border-[#93ABCA] text-[#2A4460] hover:bg-[#E2ECF7]'
                }`}
              >
                <Calculator className="w-3 h-3 text-[#1565C0] shrink-0" />
                <span className={`font-mono tabular-nums ${fiscalFocused ? 'text-[#F26522]' : 'text-[#4B6682]'}`}>
                  301
                </span>
                <span>Fiscal</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFiscalOpen(false);
                    setFiscalFocused(false);
                  }}
                  aria-label="Fechar Fiscal"
                  className="ml-0.5 p-0.5 rounded-[2px] hover:bg-red-100 text-slate-500 hover:text-red-700 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[90] lg:hidden flex no-print">
          <div className="fixed inset-0 bg-[#162638]/55" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] bg-[#1E3246] text-white h-full flex flex-col border-r border-[#0E1B28]">
            <div className="h-[2px] bg-[#F26522]" />
            <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-white/10">
              <span className="font-bold text-sm">brudam TMS Desktop</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
              {visibleModules.map((mod) => {
                const items = visibleScreens.filter((s) => s.module === mod);
                const targetCode: ScreenCode =
                  mod === 'Gerência'
                    ? (allowedScreenSet.has('000') ? '000' : items[0].code)
                    : mod === 'Operacional'
                      ? (allowedScreenSet.has('382') ? '382' : items[0].code)
                      : mod === 'Viagens'
                        ? (allowedScreenSet.has('130') ? '130' : items[0].code)
                        : mod === 'Comercial'
                          ? (allowedScreenSet.has('210') ? '210' : items[0].code)
                          : mod === 'Cadastro'
                            ? (allowedScreenSet.has('400') ? '400' : items[0].code)
                            : mod === 'Frota & Cadastros'
                              ? (allowedScreenSet.has('437') ? '437' : items[0].code)
                              : mod === 'RH'
                                ? (allowedScreenSet.has('350') ? '350' : items[0].code)
                            : mod === 'SAC'
                              ? (allowedScreenSet.has('510') ? '510' : items[0].code)
                            : mod === 'Financeiro'
                              ? (allowedScreenSet.has('610') ? '610' : items[0].code)
                              : mod === 'Integrações'
                                ? (allowedScreenSet.has('800') ? '800' : items[0].code)
                                : mod === 'Sistema'
                                  ? (allowedScreenSet.has('900') ? '900' : items[0].code)
                                  : items[0].code;
                const displayLabel = mod === 'Frota & Cadastros' ? 'Frota' : mod;
                const isAct = !fiscalFocused && activeScreen === targetCode;
                return (
                  <React.Fragment key={mod}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(targetCode)}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[2px] text-xs text-left cursor-pointer ${
                        isAct
                          ? 'bg-[#F26522] text-white font-bold'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <span>{displayLabel}</span>
                    </button>
                    {mod === 'Operacional' && allowedScreenSet.has('140') && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('140')}
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[2px] text-xs text-left cursor-pointer ${
                          !fiscalFocused && activeScreen === '140'
                            ? 'bg-[#0D7A5F] text-white font-bold'
                            : 'text-emerald-200 hover:bg-white/10'
                        }`}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>Torre ao Vivo</span>
                      </button>
                    )}
                    {mod === 'Frota & Cadastros' && !commercialOnlyMode && (
                      <button
                        type="button"
                        onClick={openFiscalWindow}
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[2px] text-xs text-left cursor-pointer ${
                          fiscalOpen && fiscalFocused
                            ? 'bg-[#F26522] text-white font-bold'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <span>Fiscal</span>
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
            <div className="p-2.5 border-t border-white/10 flex items-center justify-between text-xs">
              <span className="text-slate-300 truncate">{user.email}</span>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="inline-flex items-center gap-1 text-orange-300 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Main MDI Desktop Canvas Workspace */}
      <main
        ref={mdiCanvasRef}
        className="flex-1 min-h-0 relative isolate overflow-hidden brudam-desktop-canvas"
      >
        {/* Authentic Desktop Shortcut Icons on MDI Backdrop */}
        <div className="absolute inset-0 p-4 overflow-auto brudam-scroll pointer-events-auto no-print">
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:flex lg:flex-col lg:flex-wrap lg:content-start lg:h-full gap-2.5">
            {visibleDesktopShortcuts.map((code) => {
              const s = SCREENS.find((x) => x.code === code);
              if (!s) return null;
              return (
                <button
                  key={`desk-${code}`}
                  type="button"
                  onClick={() => handleNavigate(code)}
                  className="w-24 flex flex-col items-center gap-1 p-2 rounded-[2px] text-center hover:bg-white/30 active:bg-white/45 border border-transparent hover:border-[#6B8DB5]/60 transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-[2px] bg-[#F4F8FD] border border-[#7C9BBF] shadow-sm flex items-center justify-center">
                    {getScreenIcon(code, 'w-5 h-5')}
                  </div>
                  <span className="text-[11px] font-bold text-[#0E243B] leading-tight drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
                    {s.shortLabel}
                  </span>
                  <span className="text-[10px] font-mono text-[#1E3B59] leading-none">
                    #{s.code}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toast Notification pinned inside desktop viewport */}
        {toast && (
          <div
            role="status"
            className={`absolute top-2 right-2 z-[999] max-w-sm px-3 py-1.5 text-xs font-semibold rounded-[2px] border flex items-center gap-2 brudam-window-shadow no-print ${
              toast.tone === 'error'
                ? 'bg-red-50 text-red-900 border-red-400'
                : 'bg-[#ECFDF5] text-emerald-950 border-emerald-500'
            }`}
          >
            <span>{toast.msg}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Fechar aviso"
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Mounted MDI Child Windows */}
        {loadingData && !data.workspace ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#DCE6F2]/80">
            <div className="bg-white border border-[#7D97B5] rounded-[2px] px-5 py-3 brudam-window-shadow text-xs font-semibold text-[#173049]">
              Carregando base operacional...
            </div>
          </div>
        ) : (
          visibleOpenTabs.map((code) => {
            const screen = SCREENS.find((s) => s.code === code);
            if (!screen) return null;
            const geom =
              windowGeoms[code] ??
              makeDefaultGeom(mdiCanvasRef.current, 0, zCounterRef.current, mdiMode, code);
            const winTitle =
              code === '000'
                ? 'Gerência'
                : code === '382' || code === '126' || code === '129' || code === '001'
                  ? 'Operacional'
                  : code === '210' || code === '220' || code === '230'
                    ? 'Comercial'
                    : code === '410' || code === '437' || code === '438' || code === '439' || code === '450'
                      ? 'Frota'
                      : code === '610' || code === '620' || code === '630'
                        ? 'Financeiro'
                        : code === '350'
                          ? 'RH'
                          : code === '900' || code === '910' || code === '920'
                            ? 'Sistema'
                            : screen.label;
            return (
              <MdiWindow
                key={`win-${code}`}
                code={screen.code}
                title={winTitle}
                moduleName={screen.module === 'Frota & Cadastros' ? 'Frota' : screen.module}
                geom={geom}
                isActive={!fiscalFocused && activeScreen === code}
                isMobile={isMobile}
                hideWhenInactive={mdiMode === 'tabbed'}
                workspaceRef={mdiCanvasRef}
                onFocus={() => {
                  setFiscalFocused(false);
                  focusWindow(code);
                }}
                onMinimize={() => handleMinimizeWindow(code)}
                onToggleMaximize={() => handleToggleMaximize(code)}
                onClose={() => handleCloseTab(code)}
                onMoveResize={(patch) => handleMoveResize(code, patch)}
              >
                <ModuleSubnavProvider
                  slot={subnavSlot}
                  active={!fiscalFocused && activeScreen === code && !geom.minimized}
                >
                  {renderScreenByCode(code)}
                </ModuleSubnavProvider>
              </MdiWindow>
            );
          })
        )}

        {fiscalOpen && (
          <MdiWindow
            code="301"
            title="Fiscal"
            moduleName="Fiscal"
            geom={fiscalGeom}
            isActive={fiscalFocused}
            isMobile={isMobile}
            hideWhenInactive={mdiMode === 'tabbed'}
            workspaceRef={mdiCanvasRef}
            onFocus={() => {
              zCounterRef.current += 1;
              const nextZ = zCounterRef.current;
              setFiscalFocused(true);
              setFiscalGeom((prev) => ({ ...prev, zIndex: nextZ, minimized: false }));
            }}
            onMinimize={() => {
              setFiscalFocused(false);
              setFiscalGeom((prev) => ({ ...prev, minimized: true }));
            }}
            onToggleMaximize={() => {
              zCounterRef.current += 1;
              const nextZ = zCounterRef.current;
              setFiscalFocused(true);
              setFiscalGeom((prev) => ({
                ...prev,
                maximized: !prev.maximized,
                minimized: false,
                zIndex: nextZ,
              }));
            }}
            onClose={() => {
              setFiscalOpen(false);
              setFiscalFocused(false);
            }}
            onMoveResize={(patch) => setFiscalGeom((prev) => ({ ...prev, ...patch }))}
          >
            <ModuleSubnavProvider
              slot={subnavSlot}
              active={fiscalFocused && !fiscalGeom.minimized}
            >
              <FiscalHub data={data} onNotify={notify} />
            </ModuleSubnavProvider>
          </MdiWindow>
        )}
      </main>

      {/* 6. Authentic Bottom Windows MDI Taskbar */}
      <footer className="h-[30px] brudam-taskbar px-1.5 flex items-center justify-between gap-2 shrink-0 select-none no-print">
        <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto brudam-scroll">
          <button
            type="button"
            onClick={() => setQuickOpen(true)}
            title="Abrir menu de rotinas (Ctrl + Espaço)"
            className="inline-flex items-center gap-1.5 px-2.5 h-[22px] rounded-[2px] bg-gradient-to-b from-[#FF7B3B] to-[#E55615] hover:from-[#F26522] hover:to-[#C8470F] border border-[#B83C0B] text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            <span className="font-extrabold">B</span>
            <span>Rotinas</span>
          </button>

          <div className="h-[18px] w-[1px] bg-[#8EA6C2] mx-0.5 shrink-0" />

          {visibleOpenTabs.map((code) => {
            const screen = SCREENS.find((s) => s.code === code);
            if (!screen) return null;
            const g = windowGeoms[code];
            const isAct = !fiscalFocused && activeScreen === code && !g?.minimized;
            return (
              <button
                key={`tb-${code}`}
                type="button"
                onClick={() => {
                  setFiscalFocused(false);
                  handleTaskbarClick(code);
                }}
                title={`${screen.label} (#${screen.code})${g?.minimized ? ' — Minimizada' : ''}`}
                className={`inline-flex items-center gap-1.5 px-2 h-[22px] max-w-[165px] rounded-[2px] text-[11px] border shrink-0 cursor-pointer transition-colors ${
                  isAct
                    ? 'bg-gradient-to-b from-[#D2E4F8] to-[#AFCBE9] border-[#4B7099] border-t-2 border-t-[#F5B942] text-[#0E233A] font-bold shadow-[inset_0_1px_2px_rgba(14,35,58,0.18)]'
                    : g?.minimized
                      ? 'bg-[#E1E8F2] border-[#8EA4BE] text-[#455F7A] hover:bg-[#EDF3FA]'
                      : 'brudam-desk-btn text-[#173049] font-medium'
                }`}
              >
                {getScreenIcon(code, 'w-3 h-3 shrink-0')}
                <span className="truncate">
                  <span className="font-mono mr-1">{screen.code}</span>
                  {screen.shortLabel}
                </span>
              </button>
            );
          })}
          {fiscalOpen && (
            <button
              type="button"
              onClick={() => {
                if (fiscalFocused && !fiscalGeom.minimized) {
                  setFiscalFocused(false);
                  setFiscalGeom((prev) => ({ ...prev, minimized: true }));
                } else {
                  openFiscalWindow();
                }
              }}
              title="Fiscal (#301)"
              className={`inline-flex items-center gap-1.5 px-2 h-[22px] max-w-[165px] rounded-[2px] text-[11px] border shrink-0 cursor-pointer transition-colors ${
                fiscalFocused && !fiscalGeom.minimized
                  ? 'bg-gradient-to-b from-[#D2E4F8] to-[#AFCBE9] border-[#4B7099] border-t-2 border-t-[#F5B942] text-[#0E233A] font-bold shadow-[inset_0_1px_2px_rgba(14,35,58,0.18)]'
                  : fiscalGeom.minimized
                    ? 'bg-[#E1E8F2] border-[#8EA4BE] text-[#455F7A] hover:bg-[#EDF3FA]'
                    : 'brudam-desk-btn text-[#173049] font-medium'
              }`}
            >
              <Calculator className="w-3 h-3 text-[#1565C0] shrink-0" />
              <span className="truncate">
                <span className="font-mono mr-1">301</span>
                Fiscal
              </span>
            </button>
          )}
        </div>

        <div className="hidden md:flex items-center gap-2 shrink-0 text-[11px] text-[#173049]">
          <div className="flex items-center border border-[#8EA4BE] rounded-[2px] overflow-hidden bg-white">
            <button
              type="button"
              onClick={arrangeMaximizeAll}
              className={`px-2 h-[20px] text-[10px] font-semibold cursor-pointer ${
                mdiMode === 'tabbed'
                  ? 'bg-[#243C54] text-white'
                  : 'text-[#28425C] hover:bg-[#E7F0FA]'
              }`}
            >
              Abas
            </button>
            <button
              type="button"
              onClick={arrangeCascade}
              className={`px-2 h-[20px] text-[10px] font-semibold cursor-pointer border-l border-[#8EA4BE] ${
                mdiMode === 'windowed'
                  ? 'bg-[#243C54] text-white'
                  : 'text-[#28425C] hover:bg-[#E7F0FA]'
              }`}
            >
              Janelas
            </button>
          </div>
          <div className="h-[16px] w-[1px] bg-[#8EA6C2]" />
          <span className="truncate max-w-[160px] font-medium" title={`${operatorDisplayName} (${currentRoleLabel})`}>
            {operatorDisplayName.split(' ')[0]}
            <span className="ml-1 text-[10px] text-[#45607B] font-normal">({currentRoleLabel})</span>
          </span>
          <div className="h-[16px] w-[1px] bg-[#8EA6C2]" />
          <span className="font-mono tabular-nums font-semibold">
            {clock.dateStr} {clock.timeStr}
          </span>
        </div>
      </footer>

      <QuickJumpModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        onSelect={handleNavigate}
        allowedCodes={effectiveAllowedCodes}
      />

      <CotacaoApprovalModal
        open={Boolean(urlApprovalCotacao)}
        cotacao={urlApprovalCotacao}
        workspace={data.workspace}
        defaultChannel="whatsapp"
        submitting={urlApprovalSubmitting}
        onApprove={async (cot: Cotacao, canal: CotacaoApprovalChannel) => {
          setUrlApprovalSubmitting(true);
          try {
            const seqCol = data.workspace?.proximoColeta ?? 1001;
            const { coletaId, coletaNumero } = await createColetaFromCotacao({
              uid: effectiveOwnerId,
              cotacao: cot,
              nextColetaSeq: seqCol,
              canal,
            });
            setUrlApprovalCotacao({
              ...cot,
              status: 'coleta_gerada',
              coletaId,
              coletaNumero,
              aprovadoPorCanal: canal,
            });
            void refreshData();
            notify(
              `Nova coleta gerada! ${coletaNumero} (Cotação ${cot.numero} aprovada por ${APPROVAL_CHANNEL_LABEL[canal]}).`,
            );
            return { coletaNumero };
          } catch (err) {
            notify(
              formatFirestoreErrorMessage(err, 'Erro ao aprovar cotação e criar coleta.'),
              'error',
            );
            return null;
          } finally {
            setUrlApprovalSubmitting(false);
          }
        }}
        onReject={async (cot: Cotacao, canal: CotacaoApprovalChannel) => {
          setUrlApprovalSubmitting(true);
          try {
            await updateRecord('cotacoes', cot.id, {
              status: 'recusada',
              aprovadoPorCanal: canal,
            });
            setUrlApprovalCotacao({ ...cot, status: 'recusada', aprovadoPorCanal: canal });
            await refreshData();
            notify(`Cotação ${cot.numero} recusada.`);
          } catch {
            notify('Erro ao recusar cotação.', 'error');
          } finally {
            setUrlApprovalSubmitting(false);
          }
        }}
        onGoToColetas={() => handleNavigate('382')}
        onClose={closeUrlApproval}
      />

      <DriverAppShareModal
        open={driverShareModalOpen}
        drivers={data.drivers}
        onClose={() => setDriverShareModalOpen(false)}
        onNotify={notify}
      />

      <OfflineIndicator />
    </div>
    </FilialContext.Provider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TmsWorkspace />
    </ErrorBoundary>
  );
}
