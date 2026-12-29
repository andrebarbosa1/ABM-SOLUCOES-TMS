import { AppUser, AppUserRole, ScreenCode } from './types';

export const USERNAME_EMAIL_DOMAIN = 'abmtms.local';

export const ALL_SCREEN_CODES: ScreenCode[] = [
  '000',
  '001',
  '126',
  '127',
  '129',
  '130',
  '131',
  '140',
  '350',
  '382',
  '210',
  '220',
  '230',
  '400',
  '410',
  '437',
  '438',
  '439',
  '450',
  '510',
  '610',
  '620',
  '630',
  '700',
  '710',
  '800',
  '900',
  '910',
  '920',
];

export const ROLE_META: Record<
  AppUserRole,
  { label: string; description: string; colorClass: string; defaultScreens: ScreenCode[] }
> = {
  admin: {
    label: 'Administrador',
    description: 'Acesso total ao sistema, configurações e gestão de usuários/permissões.',
    colorClass: 'bg-[#232E36] text-white border-[#232E36]',
    defaultScreens: [...ALL_SCREEN_CODES],
  },
  ti: {
    label: 'TI / Suporte',
    description: 'Gestão de usuários, acessos, permissões, integrações, auditoria e configurações.',
    colorClass: 'bg-cyan-50 text-cyan-900 border-cyan-300',
    defaultScreens: [...ALL_SCREEN_CODES],
  },
  gerente: {
    label: 'Gerente',
    description: 'Acesso gerencial a todas as rotinas operacionais, comerciais, financeiras e gestão de usuários.',
    colorClass: 'bg-blue-50 text-[#1565C0] border-blue-300',
    defaultScreens: [...ALL_SCREEN_CODES],
  },
  operacional: {
    label: 'Operacional',
    description: 'Minutas, CT-e, coletas, manifestos, viagens, rastreamento e cadastros básicos.',
    colorClass: 'bg-orange-50 text-[#C2410C] border-orange-300',
    defaultScreens: ['001', '126', '127', '129', '130', '131', '140', '382', '400', '410', '437', '450', '510', '710'],
  },
  comercial: {
    label: 'Comercial / CRM',
    description: 'Cotações, tabelas de preço, CRM de ocorrências, clientes e rastreamento.',
    colorClass: 'bg-amber-50 text-amber-900 border-amber-300',
    defaultScreens: ['210', '220', '230', '400', '410', '126', '127'],
  },
  sac: {
    label: 'SAC / Atendimento',
    description: 'Tratativa de ocorrências, CRM comercial, rastreamento e consulta de clientes.',
    colorClass: 'bg-purple-50 text-purple-800 border-purple-300',
    defaultScreens: ['126', '127', '140', '230', '510', '400', '410'],
  },
  financeiro: {
    label: 'Financeiro',
    description: 'Contas a receber, contas a pagar, fechamento e consulta de clientes.',
    colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    defaultScreens: ['610', '620', '630', '400', '410', '210', '126'],
  },
  frota: {
    label: 'Frota & Manutenção',
    description: 'Veículos, abastecimentos, manutenção, motoristas e acompanhamento de viagens.',
    colorClass: 'bg-slate-100 text-slate-800 border-slate-300',
    defaultScreens: ['400', '437', '438', '439', '450', '129', '130', '140'],
  },
  motorista: {
    label: 'Motorista (App)',
    description: 'Acesso exclusivo ao App do Motorista (#700) para coletas, baixas e ocorrências.',
    colorClass: 'bg-[#FFF7F3] text-[#D95314] border-[#F26522]/50',
    defaultScreens: ['700'],
  },
};

export const ROLE_ORDER: AppUserRole[] = [
  'admin',
  'ti',
  'gerente',
  'operacional',
  'comercial',
  'sac',
  'financeiro',
  'frota',
  'motorista',
];

export function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '');
}

/**
 * Converte "usuário" (ex.: joao.silva) ou e-mail completo para o e-mail usado no Firebase Auth.
 */
export function resolveLoginEmail(rawIdentifier: string): string {
  const cleaned = rawIdentifier.trim().toLowerCase();
  if (cleaned.includes('@')) return cleaned;
  const userPart = sanitizeUsername(cleaned);
  return userPart ? `${userPart}@${USERNAME_EMAIL_DOMAIN}` : '';
}

export function canAccessGerencia(
  role?: AppUserRole | null,
  isOwner?: boolean,
): boolean {
  return Boolean(isOwner || role === 'admin' || role === 'gerente');
}

export function getEffectiveScreens(
  profile: Pick<AppUser, 'cargo' | 'permissoesExtras' | 'permissoesBloqueadas'> | null,
  isWorkspaceOwner: boolean,
): ScreenCode[] {
  if (isWorkspaceOwner) return [...ALL_SCREEN_CODES];
  if (!profile) return [];
  const base = new Set<ScreenCode>(ROLE_META[profile.cargo]?.defaultScreens ?? []);
  for (const extra of profile.permissoesExtras ?? []) {
    base.add(extra);
  }
  for (const blocked of profile.permissoesBloqueadas ?? []) {
    base.delete(blocked);
  }
  if (!canAccessGerencia(profile.cargo, isWorkspaceOwner)) {
    base.delete('000');
  }
  if (!canManageUsers(profile.cargo, isWorkspaceOwner)) {
    base.delete('910');
  }
  return ALL_SCREEN_CODES.filter((code) => base.has(code));
}

export function getScreenPermissionState(
  cargo: AppUserRole,
  extras: ScreenCode[],
  blocked: ScreenCode[],
  code: ScreenCode,
): 'role' | 'extra' | 'blocked' | 'none' {
  const inRole = ROLE_META[cargo].defaultScreens.includes(code);
  const inExtras = extras.includes(code);
  const inBlocked = blocked.includes(code);
  if (inBlocked) return 'blocked';
  if (inExtras && !inRole) return 'extra';
  if (inRole) return 'role';
  return 'none';
}

/**
 * Somente o proprietário do workspace, Administrador ou Gerente pode alterar
 * ou registrar ocorrências em documentos com status "entregue".
 */
export function canModifyDeliveredDoc(
  role?: AppUserRole | null,
  isOwner?: boolean,
): boolean {
  return Boolean(isOwner || role === 'admin' || role === 'gerente');
}

/**
 * Somente Proprietário, Administrador, TI e Gerente podem visualizar,
 * criar ou editar dados de acesso de usuários do sistema (#910 e Cadastro/Funcionários).
 */
export function canManageUsers(
  role?: AppUserRole | null,
  isOwner?: boolean,
): boolean {
  return Boolean(isOwner || role === 'admin' || role === 'ti' || role === 'gerente');
}

/**
 * Somente Proprietário ou Administrador pode excluir contas ou alterar contas admin.
 */
export function isWorkspaceAdminRole(
  role?: AppUserRole | null,
  isOwner?: boolean,
): boolean {
  return Boolean(isOwner || role === 'admin');
}

/**
 * Somente Proprietário, Administrador, TI e Gerente podem alternar entre todas as filiais
 * no seletor do topo para consultar e ajustar viagens, documentos e cadastros.
 */
export function canSwitchFiliais(
  role?: AppUserRole | null,
  isOwner?: boolean,
): boolean {
  return Boolean(isOwner || role === 'admin' || role === 'ti' || role === 'gerente');
}


