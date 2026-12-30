import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { formatAuthErrorPtBr } from '../../lib/firebase';
import {
  ALL_SCREEN_CODES,
  getEffectiveScreens,
  isSubAreaCode,
  normalizePermissionDraft,
  resolveLoginEmail,
  ROLE_META,
  ROLE_ORDER,
  sanitizeUsername,
  USERNAME_EMAIL_DOMAIN,
} from '../../lib/permissions';
import { getSelectableFiliais, matchFilialByValue, useFilial } from '../FilialContext';
import { PermissionsMatrix } from '../PermissionsMatrix';
import { BrandingConfig } from '../../lib/branding';
import { SCREENS } from '../../lib/tmsUtils';
import { AppUser, AppUserRole, Client, ScreenCode, Workspace } from '../../lib/types';
import {
  createWorkspaceUserAccount,
  deleteWorkspaceUser,
  listWorkspaceUsers,
  updateWorkspaceUser,
} from '../../lib/userService';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  EmptyState,
  Field,
  inputCls,
  KpiMetric,
  ModalShell,
  PageHeader,
  Panel,
} from '../UiPrimitives';

import { SistemaClientesView } from '../sistema/SistemaClientesView';
import { SistemaConfigSubPanel } from '../sistema/SistemaConfigPanels';
import { SistemaSection, SistemaTopNav } from '../sistema/SistemaTopNav';
import { GruposUsuariosView, IncluirUsuarioView } from '../sistema/SistemaUsuariosViews';

interface UsuariosPermissoesScreenProps {
  workspaceOwnerId: string;
  currentAuthUid: string;
  currentUserName: string;
  isWorkspaceOwner: boolean;
  canManageUsers?: boolean;
  isAdminOrOwner?: boolean;
  workspace?: Workspace | null;
  branding?: BrandingConfig;
  clients?: Client[];
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  onNavigate?: (code: ScreenCode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

function readInitialSection(): SistemaSection {
  try {
    const raw = sessionStorage.getItem('tms_usuarios_initial_tab');
    if (raw) {
      sessionStorage.removeItem('tms_usuarios_initial_tab');
      if (raw === '253' || raw === '254' || raw === '115' || raw === '116' || raw === '681') {
        return { group: 'usuarios', key: raw };
      }
    }
  } catch {
    // Ignora indisponibilidade de storage
  }
  return { group: 'usuarios', key: '116' };
}

export function UsuariosPermissoesScreen({
  workspaceOwnerId,
  currentAuthUid,
  currentUserName,
  isWorkspaceOwner,
  canManageUsers = true,
  isAdminOrOwner,
  workspace = null,
  branding,
  clients = [],
  onNotify,
  onNavigate,
  isFavorite,
  onToggleFavorite,
}: UsuariosPermissoesScreenProps) {
  const { filiais: ctxFiliais, activeFilial } = useFilial();
  const selectableFiliais = useMemo(() => getSelectableFiliais(ctxFiliais), [ctxFiliais]);
  const defaultUnidade = useMemo(() => {
    if (activeFilial && !activeFilial.isTodas) return activeFilial.nome.slice(0, 60);
    if (selectableFiliais.length === 1) return selectableFiliais[0].nome.slice(0, 60);
    return '';
  }, [activeFilial, selectableFiliais]);

  const effectiveIsAdminOrOwner = isAdminOrOwner ?? isWorkspaceOwner;
  const assignableRoles = useMemo(
    () => (effectiveIsAdminOrOwner ? ROLE_ORDER : ROLE_ORDER.filter((r) => r !== 'admin')),
    [effectiveIsAdminOrOwner],
  );
  const [section, setSection] = useState<SistemaSection>(() => readInitialSection());
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'todos' | AppUserRole>('todos');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create user modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newNome, setNewNome] = useState('');
  const [newLogin, setNewLogin] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newCargo, setNewCargo] = useState<AppUserRole>('operacional');
  const [newUnidade, setNewUnidade] = useState('');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Permissions modal state
  const [permUser, setPermUser] = useState<AppUser | null>(null);
  const [draftExtras, setDraftExtras] = useState<string[]>([]);
  const [draftBlocked, setDraftBlocked] = useState<string[]>([]);
  const [draftUnidade, setDraftUnidade] = useState('');
  const [savingPerms, setSavingPerms] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await listWorkspaceUsers(workspaceOwnerId);
      setUsers(list);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('permission')
          ? 'Sem permissão para listar os usuários deste workspace.'
          : 'Erro ao carregar a lista de usuários.';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [workspaceOwnerId]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const isAppUsersMode = section.group === 'usuarios' && section.key === '681';

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return users.filter((u) => {
      if (isAppUsersMode) {
        const tipos = (u.tiposAcesso ?? '').toLowerCase();
        const isAppUser =
          u.cargo === 'motorista' || tipos.includes('mobile') || tipos.includes('conferencia');
        if (!isAppUser) return false;
      }
      if (roleFilter !== 'todos' && u.cargo !== roleFilter) return false;
      if (!q) return true;
      return (
        u.nome.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.unidadePrincipal ?? '').toLowerCase().includes(q) ||
        ROLE_META[u.cargo].label.toLowerCase().includes(q)
      );
    });
  }, [users, searchTerm, roleFilter, isAppUsersMode]);

  const kpis = useMemo(() => {
    const total = users.length;
    const ativos = users.filter((u) => u.ativo).length;
    const bloqueados = total - ativos;
    const admins = users.filter((u) => u.cargo === 'admin').length + (isWorkspaceOwner ? 1 : 0);
    return { total, ativos, bloqueados, admins };
  }, [users, isWorkspaceOwner]);

  const resolvedPreviewEmail = useMemo(() => resolveLoginEmail(newLogin), [newLogin]);
  const isShortUsernameInput = newLogin.trim().length > 0 && !newLogin.includes('@');

  const openCreateModal = () => {
    setNewNome('');
    setNewLogin('');
    setNewPassword('');
    setShowNewPassword(false);
    setNewCargo('operacional');
    setNewUnidade(defaultUnidade);
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');

    const nomeClean = newNome.trim();
    if (nomeClean.length < 2) {
      setCreateError('Informe o nome completo do usuário.');
      return;
    }
    const loginClean = newLogin.trim();
    if (!loginClean) {
      setCreateError('Informe um nome de usuário (ex.: joao.silva) ou e-mail.');
      return;
    }
    if (!loginClean.includes('@') && sanitizeUsername(loginClean).length < 3) {
      setCreateError('O usuário deve ter pelo menos 3 caracteres (letras, números, ponto, hífen ou _).');
      return;
    }
    if (newPassword.length < 6) {
      setCreateError('A senha inicial deve ter pelo menos 6 caracteres.');
      return;
    }
    const unidadeClean = newUnidade.trim().slice(0, 60);
    if (!unidadeClean) {
      setCreateError('Selecione a Unidade / Filial à qual o usuário pertence.');
      return;
    }

    setCreating(true);
    try {
      const created = await createWorkspaceUserAccount({
        workspaceOwnerId,
        nome: nomeClean,
        loginIdentifier: loginClean,
        password: newPassword,
        cargo: newCargo,
        unidadePrincipal: unidadeClean,
      });
      setUsers((prev) =>
        [...prev, created].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      );
      setCreateOpen(false);
      onNotify(`Usuário "${created.username}" (${ROLE_META[created.cargo].label}) criado com sucesso.`);
    } catch (err) {
      const authMsg = formatAuthErrorPtBr(err);
      if (authMsg && authMsg !== 'Não foi possível concluir a autenticação. Verifique os dados e tente novamente.') {
        setCreateError(authMsg);
      } else if (err instanceof Error && err.message && !err.message.startsWith('{')) {
        setCreateError(err.message);
      } else {
        setCreateError(authMsg || 'Erro ao criar usuário. Verifique as permissões e tente novamente.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (user: AppUser, nextCargo: AppUserRole) => {
    if (user.cargo === nextCargo) return;
    setBusyId(user.id);
    try {
      await updateWorkspaceUser(user.id, { cargo: nextCargo });
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, cargo: nextCargo } : u)),
      );
      onNotify(`Cargo de ${user.nome} alterado para ${ROLE_META[nextCargo].label}.`);
    } catch {
      onNotify('Não foi possível alterar o cargo do usuário.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnidadeChange = async (user: AppUser, nextUnidade: string) => {
    const clean = nextUnidade.trim().slice(0, 60);
    if (!clean || (user.unidadePrincipal ?? '').trim() === clean) return;
    setBusyId(user.id);
    try {
      await updateWorkspaceUser(user.id, { unidadePrincipal: clean });
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, unidadePrincipal: clean } : u)),
      );
      onNotify(`Unidade de ${user.nome} definida para "${clean}".`);
    } catch {
      onNotify('Não foi possível alterar a unidade do usuário.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (user: AppUser) => {
    const nextAtivo = !user.ativo;
    setBusyId(user.id);
    try {
      await updateWorkspaceUser(user.id, { ativo: nextAtivo });
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, ativo: nextAtivo } : u)),
      );
      onNotify(
        nextAtivo
          ? `Acesso de ${user.nome} reativado.`
          : `Acesso de ${user.nome} bloqueado imediatamente.`,
      );
    } catch {
      onNotify('Não foi possível atualizar o status do usuário.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  const openPermissionsModal = (user: AppUser) => {
    const matched = matchFilialByValue(ctxFiliais, user.unidadePrincipal);
    setPermUser(user);
    setDraftExtras([...(user.permissoesExtras ?? [])]);
    setDraftBlocked([...(user.permissoesBloqueadas ?? [])]);
    setDraftUnidade(matched ? matched.nome.slice(0, 60) : (user.unidadePrincipal ?? '').slice(0, 60));
  };

  const resetToRoleDefaults = () => {
    setDraftExtras([]);
    setDraftBlocked([]);
  };

  const grantAllScreens = () => {
    if (!permUser) return;
    const roleSet = new Set(ROLE_META[permUser.cargo].defaultScreens);
    setDraftBlocked([]);
    setDraftExtras(ALL_SCREEN_CODES.filter((c) => !roleSet.has(c)));
  };

  const handleSavePermissions = async () => {
    if (!permUser) return;
    setSavingPerms(true);
    try {
      const { extras: cleanExtras, blocked: cleanBlocked } = normalizePermissionDraft(
        permUser.cargo,
        draftExtras,
        draftBlocked,
      );
      const unidadeClean = draftUnidade.trim().slice(0, 60);
      await updateWorkspaceUser(permUser.id, {
        permissoesExtras: cleanExtras,
        permissoesBloqueadas: cleanBlocked,
        ...(unidadeClean ? { unidadePrincipal: unidadeClean } : {}),
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === permUser.id
            ? {
                ...u,
                permissoesExtras: cleanExtras,
                permissoesBloqueadas: cleanBlocked,
                ...(unidadeClean ? { unidadePrincipal: unidadeClean } : {}),
              }
            : u,
        ),
      );
      setPermUser(null);
      onNotify(`Permissões individuais de ${permUser.nome} salvas.`);
    } catch {
      onNotify('Erro ao salvar permissões individuais.', 'err');
    } finally {
      setSavingPerms(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteWorkspaceUser(deleteTarget.id);
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      onNotify(`Usuário ${deleteTarget.nome} removido. O acesso aos dados foi revogado.`);
      setDeleteTarget(null);
    } catch {
      onNotify('Erro ao remover o usuário.', 'err');
    } finally {
      setDeleting(false);
    }
  };

  const draftEffectiveCount = permUser
    ? getEffectiveScreens(
        {
          cargo: permUser.cargo,
          permissoesExtras: draftExtras,
          permissoesBloqueadas: draftBlocked,
        },
        false,
      ).length
    : 0;

  const brandName = branding?.nomeEmpresa || workspace?.companyName || 'Sistema';

  const handleSelectSection = (next: SistemaSection) => {
    if (next.group === 'config' && next.key === 'geral' && onNavigate) {
      onNavigate('900');
      return;
    }
    setSection(next);
  };

  if (!canManageUsers) {
    return (
      <div className="p-6 bg-[#E2E2E2] min-h-full">
        <Panel className="max-w-lg mx-auto p-6 text-center space-y-2">
          <Lock className="w-8 h-8 text-red-600 mx-auto" />
          <h2 className="text-sm font-bold text-[#0F2C4C]">Acesso Restrito — Dados de Usuários</h2>
          <p className="text-xs text-slate-600">
            Apenas usuários com perfil <strong>TI</strong>, <strong>Administrador</strong>, <strong>Gerente</strong> ou <strong>Proprietário</strong> podem visualizar, criar ou editar acessos ao sistema.
          </p>
        </Panel>
      </div>
    );
  }

  return (
    <div className="bg-[#E2E2E2] min-h-full flex flex-col">
      <SistemaTopNav
        activeSection={section}
        brandName={brandName}
        onSelect={handleSelectSection}
      />

      <div className="p-2.5 flex-1">
        {section.group === 'clientes' ? (
          <SistemaClientesView
            workspaceOwnerId={workspaceOwnerId}
            clients={clients}
            onNotify={onNotify}
          />
        ) : section.group === 'config' && section.key !== 'geral' ? (
          <SistemaConfigSubPanel
            subKey={section.key}
            uid={workspaceOwnerId}
            workspace={workspace}
            onNotify={onNotify}
          />
        ) : section.group === 'usuarios' && section.key === '115' ? (
          <IncluirUsuarioView
            workspaceOwnerId={workspaceOwnerId}
            workspace={workspace}
            brandName={brandName}
            existingUsers={users}
            onCreated={(created) => {
              setUsers((prev) =>
                [...prev, created].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
              );
            }}
            onOpenList={() => setSection({ group: 'usuarios', key: '116' })}
            onNotify={onNotify}
          />
        ) : section.group === 'usuarios' && (section.key === '253' || section.key === '254') ? (
          <GruposUsuariosView
            workspaceOwnerId={workspaceOwnerId}
            brandName={brandName}
            mode={section.key === '253' ? 'create' : 'list'}
            onModeChange={(nextMode) =>
              setSection({ group: 'usuarios', key: nextMode === 'create' ? '253' : '254' })
            }
            onNotify={onNotify}
          />
        ) : (
          <div className="space-y-3">
            <PageHeader
              code={isAppUsersMode ? '681' : '116'}
              moduleName="Sistema"
              title={isAppUsersMode ? 'Usuários APP (Mobile / Conferência)' : 'Usuários & Permissões'}
              description={
                isAppUsersMode
                  ? 'Motoristas e operadores habilitados para uso nos aplicativos móveis e de conferência.'
                  : 'Crie contas com usuário e senha, defina o cargo inicial e libere ou bloqueie telas individualmente.'
              }
              isFavorite={isFavorite}
              onToggleFavorite={onToggleFavorite}
              actions={
                <>
                  <button
                    type="button"
                    onClick={() => void loadUsers()}
                    disabled={loading}
                    className={btnSecondaryCls}
                    title="Recarregar lista de usuários"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    Atualizar
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection({ group: 'usuarios', key: '115' })}
                    className={btnPrimaryCls}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    115 - Incluir usuário
                  </button>
                </>
              }
            />

      {/* Aviso único de ativação do provedor Email/Senha */}
      <div className="bg-amber-50 border border-amber-300 rounded-[2px] px-3 py-2 flex items-start gap-2 text-[11px] text-amber-950">
        <KeyRound className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-bold">Requisito para login com Usuário e Senha:</span> ative o provedor{' '}
          <span className="font-semibold">E-mail/senha</span> uma única vez em{' '}
          <span className="font-mono font-semibold">
            Firebase Console → Authentication → Sign-in method → E-mail/senha → Ativar
          </span>
          . Nomes de usuário curtos (ex.: <span className="font-mono">joao.silva</span>) são convertidos automaticamente para{' '}
          <span className="font-mono">@{USERNAME_EMAIL_DOMAIN}</span>.
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <KpiMetric
          label="Usuários criados"
          value={String(kpis.total)}
          meta="Contas vinculadas à empresa"
          accentClass="text-[#173049]"
        />
        <KpiMetric
          label="Ativos"
          value={String(kpis.ativos)}
          meta="Com acesso liberado"
          accentClass="text-emerald-700"
        />
        <KpiMetric
          label="Bloqueados"
          value={String(kpis.bloqueados)}
          meta="Acesso suspenso"
          accentClass={kpis.bloqueados > 0 ? 'text-red-700' : 'text-slate-500'}
        />
        <KpiMetric
          label="Administradores"
          value={String(kpis.admins)}
          meta={isWorkspaceOwner ? 'Inclui a conta proprietária' : 'Com gestão de usuários'}
          accentClass="text-[#D95314]"
        />
      </div>

      {/* Barra de filtros */}
      <Panel className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-[#45607B] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nome, usuário, e-mail, unidade ou cargo..."
            className={`${inputCls} pl-7`}
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-semibold text-[#354E68]">Cargo:</span>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'todos' | AppUserRole)}
            className="px-2 py-1 text-[12px] text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] min-w-[160px] shrink-0"
          >
            <option value="todos">Todos os cargos</option>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {ROLE_META[r].label}
              </option>
            ))}
          </select>
        </div>
      </Panel>

      {/* Tabela de usuários */}
      <Panel className="overflow-hidden">
        {isWorkspaceOwner && (
          <div className="px-3 py-2 bg-[#EEF4FB] border-b border-[#C5D5E8] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#1565C0] shrink-0" />
              <span className="font-bold text-[#0F2438] truncate">
                {currentUserName || 'Conta Proprietária'}
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] bg-[#232E36] text-white shrink-0">
                Proprietário · Admin Total
              </span>
            </div>
            <span className="text-[#45607B]">
              Sua conta principal sempre mantém acesso total ao sistema.
            </span>
          </div>
        )}

        {loadError && (
          <div className="p-3 bg-red-50 border-b border-red-200 text-xs text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-xs text-[#45607B]">
            Carregando usuários da transportadora...
          </div>
        ) : filteredUsers.length === 0 ? (
          <EmptyState
            title={
              users.length === 0
                ? 'Nenhum usuário criado ainda'
                : 'Nenhum usuário encontrado para o filtro aplicado'
            }
            description={
              users.length === 0
                ? 'Crie contas individuais com usuário e senha para cada colaborador (comercial, operacional, financeiro, motorista etc.) e personalize as telas permitidas.'
                : 'Ajuste o termo de busca ou selecione "Todos os cargos".'
            }
            actionLabel={users.length === 0 ? '+ Criar primeiro usuário' : undefined}
            onAction={users.length === 0 ? openCreateModal : undefined}
          />
        ) : (
          <div className="overflow-x-auto brudam-scroll">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] uppercase tracking-wide">
                  <th className="px-3 py-2 font-semibold">Nome</th>
                  <th className="px-3 py-2 font-semibold">Usuário / E-mail</th>
                  <th className="px-3 py-2 font-semibold">Unidade / Filial</th>
                  <th className="px-3 py-2 font-semibold">Cargo inicial</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Acesso às telas</th>
                  <th className="px-3 py-2 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE7F3]">
                {filteredUsers.map((u) => {
                  const isSelf = u.authUid === currentAuthUid;
                  const roleScreens = ROLE_META[u.cargo].defaultScreens;
                  const effective = getEffectiveScreens(u, false);
                  const extrasCount = (u.permissoesExtras ?? []).filter(
                    (c) => isSubAreaCode(c) || !roleScreens.includes(c as ScreenCode),
                  ).length;
                  const blockedCount = (u.permissoesBloqueadas ?? []).filter(
                    (c) => isSubAreaCode(c) || roleScreens.includes(c as ScreenCode),
                  ).length;
                  const busy = busyId === u.id;

                  return (
                    <tr
                      key={u.id}
                      className={`hover:bg-[#F3F8FD] transition-colors ${!u.ativo ? 'bg-slate-50/80 opacity-80' : 'bg-white'}`}
                    >
                      <td className="px-3 py-2.5 align-middle">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-[#0F2438]">{u.nome}</span>
                          {isSelf && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] bg-blue-100 text-[#1565C0]">
                              Você
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 align-middle">
                        <div className="font-mono text-[11px] font-bold text-[#173049]">
                          {u.username}
                        </div>
                        {u.email && u.email !== u.username && (
                          <div className="text-[10px] text-[#4B637C] font-mono truncate max-w-[200px]">
                            {u.email.endsWith(`@${USERNAME_EMAIL_DOMAIN}`)
                              ? `Login: ${u.username}`
                              : u.email}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-2.5 align-middle">
                        {(() => {
                          const matchedFilial = matchFilialByValue(ctxFiliais, u.unidadePrincipal);
                          const currentVal = matchedFilial
                            ? matchedFilial.nome.slice(0, 60)
                            : (u.unidadePrincipal ?? '').slice(0, 60);
                          const isUnset = !currentVal;
                          const isLegacyValue =
                            Boolean(currentVal) && !matchedFilial;
                          return (
                            <select
                              value={currentVal}
                              disabled={busy}
                              onChange={(e) => void handleUnidadeChange(u, e.target.value)}
                              className={`px-2 py-1 text-[11px] font-semibold rounded-[2px] border focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] min-w-[165px] max-w-[210px] shrink-0 disabled:opacity-60 ${
                                isUnset
                                  ? 'bg-amber-50 text-amber-900 border-amber-400'
                                  : 'bg-white text-[#0F172A] border-[#8EA4BE]'
                              }`}
                              title={
                                isUnset
                                  ? 'Usuário sem unidade definida — selecione a filial correta'
                                  : `Unidade / Filial vinculada: ${currentVal}`
                              }
                            >
                              {isUnset && (
                                <option value="" disabled>
                                  Selecionar unidade...
                                </option>
                              )}
                              {isLegacyValue && (
                                <option value={currentVal}>{currentVal} (atual)</option>
                              )}
                              {selectableFiliais.map((f) => {
                                const optVal = f.nome.slice(0, 60);
                                const optLabel = f.sigla ? `${f.nome} (${f.sigla})` : f.nome;
                                return (
                                  <option key={f.id} value={optVal}>
                                    {optLabel}
                                  </option>
                                );
                              })}
                            </select>
                          );
                        })()}
                      </td>

                      <td className="px-3 py-2.5 align-middle">
                        <select
                          value={u.cargo}
                          disabled={busy || isSelf || (u.cargo === 'admin' && !effectiveIsAdminOrOwner)}
                          onChange={(e) => void handleRoleChange(u, e.target.value as AppUserRole)}
                          className="px-2 py-1 text-[11px] font-semibold text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] min-w-[148px] shrink-0 disabled:opacity-60"
                          title={isSelf ? 'Você não pode alterar seu próprio cargo' : 'Alterar cargo base do usuário'}
                        >
                          {assignableRoles.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_META[r].label}
                            </option>
                          ))}
                          {!assignableRoles.includes(u.cargo) && (
                            <option value={u.cargo}>{ROLE_META[u.cargo].label}</option>
                          )}
                        </select>
                      </td>

                      <td className="px-3 py-2.5 align-middle">
                        <button
                          type="button"
                          disabled={busy || isSelf}
                          onClick={() => void handleToggleActive(u)}
                          title={
                            isSelf
                              ? 'Você não pode bloquear a própria conta'
                              : u.ativo
                                ? 'Clique para bloquear o acesso'
                                : 'Clique para reativar o acesso'
                          }
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-[2px] border cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                            u.ativo
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                              : 'bg-red-50 text-red-800 border-red-300 hover:bg-red-100'
                          }`}
                        >
                          {u.ativo ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              Ativo
                            </>
                          ) : (
                            <>
                              <Ban className="w-3 h-3" />
                              Bloqueado
                            </>
                          )}
                        </button>
                      </td>

                      <td className="px-3 py-2.5 align-middle">
                        <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#E8F0F9] text-[#173049] font-mono">
                            {effective.length}/{ALL_SCREEN_CODES.length} telas
                          </span>
                          {extrasCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-[2px] bg-emerald-100 text-emerald-800 font-mono">
                              +{extrasCount} extra
                            </span>
                          )}
                          {blockedCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-[2px] bg-red-100 text-red-800 font-mono">
                              -{blockedCount} bloq.
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 align-middle text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPermissionsModal(u)}
                            className={`${btnSecondaryCls} px-2 py-1 text-[11px]`}
                            title="Liberar ou bloquear telas individualmente"
                          >
                            <Shield className="w-3.5 h-3.5 text-[#1565C0]" />
                            Permissões
                          </button>
                          {effectiveIsAdminOrOwner && (
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setDeleteTarget(u)}
                              title={isSelf ? 'Você não pode excluir a própria conta' : 'Remover usuário'}
                              aria-label={`Remover ${u.nome}`}
                              className="p-1.5 rounded-[2px] border border-transparent text-slate-500 hover:text-red-700 hover:bg-red-50 hover:border-red-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Legenda dos cargos padrão */}
      <Panel className="p-3">
        <div className="text-[11px] font-bold uppercase tracking-wide text-[#232E36] mb-2">
          Permissões iniciais por cargo (personalizáveis por usuário)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
          {ROLE_ORDER.map((r) => {
            const meta = ROLE_META[r];
            return (
              <div
                key={r}
                className="border border-[#C9D8EA] bg-[#F8FAFD] rounded-[2px] p-2 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-[2px] border ${meta.colorClass}`}>
                    {meta.label}
                  </span>
                  <span className="font-mono text-[10px] text-[#4B637C]">
                    {meta.defaultScreens.length} telas
                  </span>
                </div>
                <p className="text-[10px] text-[#354E68] leading-snug mb-1.5">{meta.description}</p>
                <div className="font-mono text-[10px] text-[#173049] truncate">
                  {meta.defaultScreens.map((c) => `#${c}`).join(' ')}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Modal: Criar novo usuário */}
      <ModalShell
        open={createOpen}
        title="Novo Usuário"
        subtitle="Acesso com Usuário/E-mail e Senha"
        onClose={() => !creating && setCreateOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateUser} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Field label="Nome completo" required>
                <input
                  type="text"
                  value={newNome}
                  onChange={(e) => setNewNome(e.target.value)}
                  placeholder="Ex.: João Silva"
                  className={inputCls}
                  required
                  autoFocus
                />
              </Field>
            </div>

            <Field
              label="Usuário (login) ou E-mail"
              required
              hint={
                isShortUsernameInput && resolvedPreviewEmail
                  ? `Identificador interno: ${resolvedPreviewEmail}`
                  : 'Ex.: joao.silva ou joao@empresa.com'
              }
            >
              <input
                type="text"
                value={newLogin}
                onChange={(e) => setNewLogin(e.target.value)}
                placeholder="joao.silva"
                autoComplete="off"
                className={`${inputCls} font-mono`}
                required
              />
            </Field>

            <Field label="Senha inicial" required hint="Mínimo de 6 caracteres">
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••"
                  autoComplete="new-password"
                  className={`${inputCls} pr-8`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#173049] cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </Field>

            <div className="sm:col-span-2">
              <Field
                label="Unidade / Filial do usuário"
                required
                hint="Define exatamente em qual unidade o usuário entrará ao fazer login."
              >
                <div className="relative">
                  <Building2 className="w-3.5 h-3.5 text-[#45607B] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={newUnidade}
                    onChange={(e) => setNewUnidade(e.target.value)}
                    className={`${inputCls} pl-7 font-semibold`}
                    required
                  >
                    <option value="" disabled>
                      Selecione a unidade / filial...
                    </option>
                    {selectableFiliais.map((f) => {
                      const optVal = f.nome.slice(0, 60);
                      const optLabel = f.sigla ? `${f.nome} (${f.sigla})` : f.nome;
                      return (
                        <option key={f.id} value={optVal}>
                          {optLabel}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </Field>
            </div>

            <div className="sm:col-span-2">
              <Field label="Cargo inicial (define as permissões padrão)" required>
                <select
                  value={newCargo}
                  onChange={(e) => setNewCargo(e.target.value as AppUserRole)}
                  className={`${inputCls} font-semibold`}
                >
                  {ROLE_ORDER.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label} ({ROLE_META[r].defaultScreens.length} telas)
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          {/* Preview das telas padrão do cargo selecionado */}
          <div className="bg-white border border-[#B7C9DF] rounded-[2px] p-2.5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-bold text-[#173049]">
                Telas liberadas inicialmente para {ROLE_META[newCargo].label}:
              </span>
              <span className="text-[10px] font-mono text-[#4B637C]">
                {ROLE_META[newCargo].defaultScreens.length} rotinas
              </span>
            </div>
            <p className="text-[10px] text-[#45607B] mb-2">{ROLE_META[newCargo].description}</p>
            <div className="flex flex-wrap gap-1">
              {ROLE_META[newCargo].defaultScreens.map((code) => {
                const screen = SCREENS.find((s) => s.code === code);
                if (!screen) return null;
                return (
                  <span
                    key={code}
                    className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#EEF4FB] border border-[#C3D4E8] text-[#173049] rounded-[2px]"
                  >
                    <span className="font-mono text-[#F26522] mr-1">#{code}</span>
                    {screen.shortLabel}
                  </span>
                );
              })}
            </div>
            <p className="text-[10px] text-[#4B637C] mt-2">
              Após criar o usuário, clique em <span className="font-bold">Permissões</span> para liberar ou bloquear qualquer tela individualmente.
            </p>
          </div>

          {createError && (
            <div className="bg-red-50 border border-red-300 rounded-[2px] px-3 py-2 text-[11px] font-semibold text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{createError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#C9D8EA]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
              className={btnSecondaryCls}
            >
              Cancelar
            </button>
            <button type="submit" disabled={creating} className={btnPrimaryCls}>
              <UserPlus className="w-3.5 h-3.5" />
              {creating ? 'Criando usuário...' : 'Criar usuário'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal: Permissões individuais */}
      <ModalShell
        open={Boolean(permUser)}
        title={`Permissões Individuais — ${permUser?.nome ?? ''}`}
        subtitle={permUser ? `Cargo base: ${ROLE_META[permUser.cargo].label}` : undefined}
        onClose={() => !savingPerms && setPermUser(null)}
        maxWidth="max-w-3xl"
      >
        {permUser && (
          <div className="space-y-3">
            <div className="bg-white border border-[#B7C9DF] rounded-[2px] p-2.5 flex flex-col gap-2 text-[11px]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-2 py-0.5 text-[10px] font-bold rounded-[2px] border ${ROLE_META[permUser.cargo].colorClass}`}>
                    {ROLE_META[permUser.cargo].label}
                  </span>
                  <span className="font-mono text-[#173049] font-bold">
                    {draftEffectiveCount}/{ALL_SCREEN_CODES.length} telas liberadas
                  </span>
                  <span className="text-[#4B637C]">· Usuário: {permUser.username}</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={grantAllScreens}
                    className={`${btnSecondaryCls} px-2 py-1 text-[10px]`}
                  >
                    Liberar todas
                  </button>
                  <button
                    type="button"
                    onClick={resetToRoleDefaults}
                    className={`${btnSecondaryCls} px-2 py-1 text-[10px]`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restaurar padrão do cargo
                  </button>
                </div>
              </div>
              <div className="pt-2 border-t border-[#E2EBF5] flex flex-col sm:flex-row sm:items-center gap-2">
                <label className="text-[11px] font-bold text-[#173049] flex items-center gap-1.5 shrink-0">
                  <Building2 className="w-3.5 h-3.5 text-[#1565C0]" />
                  Unidade / Filial vinculada:
                </label>
                <select
                  value={draftUnidade}
                  onChange={(e) => setDraftUnidade(e.target.value)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-[2px] border focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] flex-1 max-w-xs ${
                    !draftUnidade
                      ? 'bg-amber-50 text-amber-900 border-amber-400'
                      : 'bg-white text-[#0F172A] border-[#8EA4BE]'
                  }`}
                >
                  {!draftUnidade && (
                    <option value="" disabled>
                      Selecione a unidade / filial...
                    </option>
                  )}
                  {Boolean(draftUnidade) && !matchFilialByValue(ctxFiliais, draftUnidade) && (
                    <option value={draftUnidade}>{draftUnidade} (atual)</option>
                  )}
                  {selectableFiliais.map((f) => {
                    const optVal = f.nome.slice(0, 60);
                    const optLabel = f.sigla ? `${f.nome} (${f.sigla})` : f.nome;
                    return (
                      <option key={f.id} value={optVal}>
                        {optLabel}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <PermissionsMatrix
              cargo={permUser.cargo}
              extras={draftExtras}
              blocked={draftBlocked}
              onChange={(nextExtras, nextBlocked) => {
                setDraftExtras(nextExtras);
                setDraftBlocked(nextBlocked);
              }}
            />

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#C9D8EA]">
              <button
                type="button"
                onClick={() => setPermUser(null)}
                disabled={savingPerms}
                className={btnSecondaryCls}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleSavePermissions()}
                disabled={savingPerms}
                className={btnPrimaryCls}
              >
                <Save className="w-3.5 h-3.5" />
                {savingPerms ? 'Salvando...' : 'Salvar permissões'}
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal: Confirmação de exclusão */}
      <ModalShell
        open={Boolean(deleteTarget)}
        title="Remover usuário"
        subtitle={deleteTarget?.username}
        onClose={() => !deleting && setDeleteTarget(null)}
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-3 text-xs text-[#173049]">
            <div className="bg-red-50 border border-red-300 rounded-[2px] p-3 flex items-start gap-2.5 text-red-900">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">
                  Confirmar remoção de "{deleteTarget.nome}" ({deleteTarget.username})?
                </p>
                <p className="text-[11px] leading-relaxed">
                  O vínculo com a transportadora será removido e o usuário perderá imediatamente o acesso aos dados. Se preferir apenas suspender temporariamente, use o botão <span className="font-bold">Bloqueado</span> na tabela.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className={btnSecondaryCls}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-[12px] font-bold text-white bg-red-600 hover:bg-red-700 border border-red-800 rounded-[2px] cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Removendo...' : 'Remover usuário'}
              </button>
            </div>
          </div>
        )}
      </ModalShell>
          </div>
        )}
      </div>
    </div>
  );
}
