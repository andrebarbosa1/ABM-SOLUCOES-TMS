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

export interface SubAreaMeta {
  key: string;
  code: string;
  label: string;
  description?: string;
}

function buildSubAreas(
  screenCode: ScreenCode,
  items: Array<{ key: string; label: string; description?: string }>,
): SubAreaMeta[] {
  return items.map((item) => ({
    ...item,
    code: `${screenCode}:${item.key}`,
  }));
}

/**
 * Catálogo único de áreas internas por módulo/tela.
 * Permite liberar ou bloquear áreas específicas dentro de cada módulo
 * (ex.: apenas Cotações dentro de Comercial, ou apenas Clientes dentro de Cadastro).
 */
export const SCREEN_SUBAREAS: Partial<Record<ScreenCode, SubAreaMeta[]>> = {
  '000': buildSubAreas('000', [
    { key: 'funcionarios', label: 'Funcionários / Cargos' },
    { key: 'metas', label: 'Metas & Faturamento' },
    { key: 'seguro', label: 'Seguro' },
    { key: 'unidades', label: 'Unidades' },
    { key: 'graficos', label: 'Gráficos' },
    { key: 'relatorios', label: 'Relatórios Gerenciais' },
  ]),
  '382': buildSubAreas('382', [
    { key: 'painel', label: 'Painel Operacional' },
    { key: 'emissao', label: 'Emissão (CT-e / AWB)' },
    { key: 'coletas', label: 'Coletas' },
    { key: 'rastreamento', label: 'Rastreamento' },
    { key: 'manifestos', label: 'Manifestos' },
    { key: 'despachos', label: 'Despachos' },
    { key: 'volumes', label: 'Volumes & Conferência' },
    { key: 'cte', label: 'CT-e / Fila Fiscal' },
    { key: 'ferramentas', label: 'Ferramentas / POD' },
    { key: 'relatorios', label: 'Relatórios Operacionais' },
  ]),
  '210': buildSubAreas('210', [
    { key: 'cotacoes', label: 'Cotações de Frete' },
    { key: 'clientes', label: 'Clientes' },
    { key: 'campanha', label: 'Campanha' },
    { key: 'tabelas', label: 'Tabelas de Preço' },
    { key: 'servicos', label: 'Serviços' },
    { key: 'vendedor', label: 'Vendedor' },
    { key: 'crm', label: 'CRM Comercial' },
    { key: 'adicional', label: 'Adicional Minuta' },
    { key: 'relatorios', label: 'Relatórios Comercial' },
  ]),
  '400': buildSubAreas('400', [
    { key: 'clientes', label: 'Clientes / Remet. / Dest.' },
    { key: 'fornecedores', label: 'Fornecedores' },
    { key: 'motoristas', label: 'Motoristas' },
    { key: 'funcionarios', label: 'Funcionários' },
    { key: 'veiculos', label: 'Veículos' },
    { key: 'carretas', label: 'Carretas / Reboques' },
    { key: 'parceiras', label: 'Parceiras & Agentes' },
    { key: 'filiais', label: 'Filiais' },
    { key: 'unidades', label: 'Unidades Operacionais' },
    { key: 'mercadorias', label: 'Tipos de Mercadorias' },
    { key: 'tabelas', label: 'Tabelas de Preço' },
  ]),
  '437': buildSubAreas('437', [
    { key: 'cadastro', label: 'Cadastro Frota' },
    { key: 'abastecimento', label: 'Abastecimento' },
    { key: 'pedagio', label: 'Pedágio' },
    { key: 'manutencao', label: 'Manutenção' },
    { key: 'infracoes', label: 'Infrações' },
    { key: 'sinistros', label: 'Sinistros' },
    { key: 'pneus', label: 'Pneus' },
    { key: 'relatorios', label: 'Relatórios Frota' },
  ]),
  '610': buildSubAreas('610', [
    { key: 'cadastros', label: 'Cadastros Financeiros' },
    { key: 'lancamentos', label: 'Lançamentos (Pagar/Receber)' },
    { key: 'faturamento', label: 'Faturamento' },
    { key: 'contrafatura', label: 'Contra Fatura' },
    { key: 'contraawb', label: 'Contra AWB' },
    { key: 'notas', label: 'Notas de Serviço' },
    { key: 'cfe', label: 'CF-e' },
    { key: 'dre', label: 'DRE (Filial / Placa)' },
    { key: 'fluxo', label: 'Fluxo de Caixa' },
    { key: 'relatorios', label: 'Relatórios Financeiros' },
  ]),
  '350': buildSubAreas('350', [
    { key: 'painel', label: 'Painel RH' },
    { key: 'colaboradores', label: 'Colaboradores' },
    { key: 'motoristas', label: 'Motoristas & CNH' },
    { key: 'ponto', label: 'Ponto & Frequência' },
    { key: 'folha', label: 'Folha & Pagamentos' },
    { key: 'ferias', label: 'Férias & Afastamentos' },
  ]),
};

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

export type PermissionState = 'role' | 'extra' | 'blocked' | 'none';

export function makeSubAreaCode(screenCode: ScreenCode, subKey: string): string {
  return `${screenCode}:${subKey}`;
}

export function isSubAreaCode(code: string): boolean {
  return code.includes(':');
}

export function parseSubAreaCode(code: string): { screenCode: ScreenCode; subKey: string } | null {
  const idx = code.indexOf(':');
  if (idx <= 0 || idx >= code.length - 1) return null;
  const screenCode = code.slice(0, idx) as ScreenCode;
  if (!ALL_SCREEN_CODES.includes(screenCode)) return null;
  return { screenCode, subKey: code.slice(idx + 1) };
}

export function getSubAreasForScreen(screenCode: ScreenCode): SubAreaMeta[] {
  return SCREEN_SUBAREAS[screenCode] ?? [];
}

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

  const extras = profile.permissoesExtras ?? [];
  const blocked = profile.permissoesBloqueadas ?? [];
  const blockedSet = new Set<string>(blocked);
  const extrasSet = new Set<string>(extras);

  const base = new Set<ScreenCode>(ROLE_META[profile.cargo]?.defaultScreens ?? []);
  for (const extra of extras) {
    if (!isSubAreaCode(extra) && ALL_SCREEN_CODES.includes(extra as ScreenCode)) {
      base.add(extra as ScreenCode);
    }
  }
  for (const blk of blocked) {
    if (!isSubAreaCode(blk) && ALL_SCREEN_CODES.includes(blk as ScreenCode)) {
      base.delete(blk as ScreenCode);
    }
  }

  // Se o usuário recebeu alguma subárea extra dentro de uma tela que não estava liberada,
  // a tela pai fica acessível para que ele possa entrar nessa área específica.
  for (const extra of extras) {
    const parsed = parseSubAreaCode(extra);
    if (parsed && !blockedSet.has(parsed.screenCode) && !blockedSet.has(extra)) {
      base.add(parsed.screenCode);
    }
  }

  // Se TODAS as subáreas de uma tela foram explicitamente bloqueadas, oculta a tela pai.
  for (const screenCode of Array.from(base)) {
    const subAreas = getSubAreasForScreen(screenCode);
    if (subAreas.length > 0) {
      const hasAnyAllowed = subAreas.some((sub) => {
        if (blockedSet.has(sub.code)) return false;
        if (extrasSet.has(sub.code)) return true;
        return true;
      });
      if (!hasAnyAllowed) {
        base.delete(screenCode);
      }
    }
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
  extras: string[],
  blocked: string[],
  code: ScreenCode,
): PermissionState {
  const inRole = ROLE_META[cargo].defaultScreens.includes(code);
  const inExtras = extras.includes(code);
  const inBlocked = blocked.includes(code);
  const subAreas = getSubAreasForScreen(code);

  if (inBlocked) return 'blocked';
  if (inExtras && !inRole) return 'extra';
  if (inRole) {
    // Se todas as subáreas estiverem bloqueadas, trata a tela como bloqueada
    if (subAreas.length > 0 && subAreas.every((s) => blocked.includes(s.code) && !extras.includes(s.code))) {
      return 'blocked';
    }
    return 'role';
  }
  if (subAreas.some((s) => extras.includes(s.code) && !blocked.includes(s.code))) {
    return 'extra';
  }
  return 'none';
}

export function getSubAreaPermissionState(
  cargo: AppUserRole,
  extras: string[],
  blocked: string[],
  screenCode: ScreenCode,
  subKey: string,
): PermissionState {
  const subCode = makeSubAreaCode(screenCode, subKey);
  if (blocked.includes(subCode)) return 'blocked';
  if (extras.includes(subCode)) return 'extra';
  if (blocked.includes(screenCode)) return 'blocked';
  const inRole = ROLE_META[cargo].defaultScreens.includes(screenCode);
  const screenExtra = extras.includes(screenCode);
  if (inRole) return 'role';
  if (screenExtra) return 'extra';
  return 'none';
}

export function countAllowedSubAreas(
  cargo: AppUserRole,
  extras: string[],
  blocked: string[],
  screenCode: ScreenCode,
): { allowed: number; total: number } {
  const subAreas = getSubAreasForScreen(screenCode);
  if (subAreas.length === 0) {
    const state = getScreenPermissionState(cargo, extras, blocked, screenCode);
    return { allowed: state === 'role' || state === 'extra' ? 1 : 0, total: 0 };
  }
  const allowed = subAreas.filter((sub) => {
    const st = getSubAreaPermissionState(cargo, extras, blocked, screenCode, sub.key);
    return st === 'role' || st === 'extra';
  }).length;
  return { allowed, total: subAreas.length };
}

export function isSubAreaAllowed(
  profile: Pick<AppUser, 'cargo' | 'permissoesExtras' | 'permissoesBloqueadas'> | null,
  isWorkspaceOwner: boolean,
  screenCode: ScreenCode,
  subKey: string,
): boolean {
  if (isWorkspaceOwner) return true;
  if (!profile) return false;
  if (screenCode === '000' && !canAccessGerencia(profile.cargo, isWorkspaceOwner)) return false;
  if (screenCode === '910' && !canManageUsers(profile.cargo, isWorkspaceOwner)) return false;

  const state = getSubAreaPermissionState(
    profile.cargo,
    profile.permissoesExtras ?? [],
    profile.permissoesBloqueadas ?? [],
    screenCode,
    subKey,
  );
  return state === 'role' || state === 'extra';
}

export function toggleScreenInDraft(
  cargo: AppUserRole,
  extras: string[],
  blocked: string[],
  code: ScreenCode,
): { extras: string[]; blocked: string[] } {
  const subPrefix = `${code}:`;
  const nextExtras = extras.filter((c) => !c.startsWith(subPrefix));
  const nextBlocked = blocked.filter((c) => !c.startsWith(subPrefix));
  const inRole = ROLE_META[cargo].defaultScreens.includes(code);
  const currentState = getScreenPermissionState(cargo, extras, blocked, code);

  if (inRole) {
    if (currentState === 'blocked') {
      return {
        extras: nextExtras.filter((c) => c !== code),
        blocked: nextBlocked.filter((c) => c !== code),
      };
    }
    return {
      extras: nextExtras.filter((c) => c !== code),
      blocked: Array.from(new Set([...nextBlocked, code])),
    };
  }

  if (currentState === 'extra') {
    return {
      extras: nextExtras.filter((c) => c !== code),
      blocked: nextBlocked.filter((c) => c !== code),
    };
  }
  return {
    extras: Array.from(new Set([...nextExtras, code])),
    blocked: nextBlocked.filter((c) => c !== code),
  };
}

export function toggleSubAreaInDraft(
  cargo: AppUserRole,
  extras: string[],
  blocked: string[],
  screenCode: ScreenCode,
  subKey: string,
): { extras: string[]; blocked: string[] } {
  const subCode = makeSubAreaCode(screenCode, subKey);
  const inRole = ROLE_META[cargo].defaultScreens.includes(screenCode);
  const screenExplicitlyBlocked = blocked.includes(screenCode);
  const allSubs = getSubAreasForScreen(screenCode);
  const current = getSubAreaPermissionState(cargo, extras, blocked, screenCode, subKey);

  let nextExtras = [...extras];
  let nextBlocked = [...blocked];

  // Se o módulo pai está bloqueado por inteiro e o admin clicou em uma subárea para liberá-la:
  // remove o bloqueio do módulo pai e bloqueia todas as OUTRAS subáreas, liberando apenas a clicada.
  if (inRole && screenExplicitlyBlocked) {
    nextBlocked = nextBlocked.filter((c) => c !== screenCode && !c.startsWith(`${screenCode}:`));
    nextExtras = nextExtras.filter((c) => c !== screenCode && !c.startsWith(`${screenCode}:`));
    for (const s of allSubs) {
      if (s.key !== subKey) nextBlocked.push(s.code);
    }
    return normalizePermissionDraft(cargo, nextExtras, nextBlocked);
  }

  if (current === 'role' || (current === 'extra' && !nextExtras.includes(subCode))) {
    // Estava liberada via módulo pai -> bloqueia somente esta subárea
    nextExtras = nextExtras.filter((c) => c !== subCode);
    if (!nextBlocked.includes(subCode)) nextBlocked.push(subCode);
  } else if (current === 'extra') {
    // Estava liberada como subárea extra -> remove o extra
    nextExtras = nextExtras.filter((c) => c !== subCode);
  } else if (current === 'blocked') {
    // Estava bloqueada -> remove do bloqueio (se não estiver no cargo/tela extra, adiciona em extra)
    nextBlocked = nextBlocked.filter((c) => c !== subCode);
    if (!inRole && !nextExtras.includes(screenCode)) {
      if (!nextExtras.includes(subCode)) nextExtras.push(subCode);
    }
  } else {
    // Sem acesso -> libera somente esta subárea como extra (sem liberar o módulo inteiro!)
    nextBlocked = nextBlocked.filter((c) => c !== subCode && c !== screenCode);
    if (!nextExtras.includes(subCode)) nextExtras.push(subCode);
  }

  return normalizePermissionDraft(cargo, nextExtras, nextBlocked);
}

export function setOnlySubAreaInDraft(
  cargo: AppUserRole,
  extras: string[],
  blocked: string[],
  screenCode: ScreenCode,
  subKey: string,
): { extras: string[]; blocked: string[] } {
  const inRole = ROLE_META[cargo].defaultScreens.includes(screenCode);
  const subPrefix = `${screenCode}:`;
  const allSubs = getSubAreasForScreen(screenCode);
  const nextExtras = extras.filter((c) => c !== screenCode && !c.startsWith(subPrefix));
  const nextBlocked = blocked.filter((c) => c !== screenCode && !c.startsWith(subPrefix));

  if (inRole) {
    for (const s of allSubs) {
      if (s.key !== subKey) nextBlocked.push(s.code);
    }
  } else {
    nextExtras.push(makeSubAreaCode(screenCode, subKey));
  }
  return normalizePermissionDraft(cargo, nextExtras, nextBlocked);
}

export function setAllSubAreasInDraft(
  cargo: AppUserRole,
  extras: string[],
  blocked: string[],
  screenCode: ScreenCode,
  allow: boolean,
): { extras: string[]; blocked: string[] } {
  const inRole = ROLE_META[cargo].defaultScreens.includes(screenCode);
  const subPrefix = `${screenCode}:`;
  const nextExtras = extras.filter((c) => c !== screenCode && !c.startsWith(subPrefix));
  const nextBlocked = blocked.filter((c) => c !== screenCode && !c.startsWith(subPrefix));

  if (allow) {
    if (!inRole) nextExtras.push(screenCode);
  } else if (inRole) {
    nextBlocked.push(screenCode);
  }
  return normalizePermissionDraft(cargo, nextExtras, nextBlocked);
}

export function normalizePermissionDraft(
  cargo: AppUserRole,
  extras: string[],
  blocked: string[],
): { extras: string[]; blocked: string[] } {
  const roleSet = new Set<string>(ROLE_META[cargo].defaultScreens);
  const cleanExtras = Array.from(
    new Set(
      extras.filter((code) => {
        if (!code || code.length > 40) return false;
        if (isSubAreaCode(code)) {
          const parsed = parseSubAreaCode(code);
          if (!parsed) return false;
          // Subárea só precisa ficar em extras se o módulo pai não estiver no cargo nem em extras
          return !roleSet.has(parsed.screenCode) && !extras.includes(parsed.screenCode);
        }
        return ALL_SCREEN_CODES.includes(code as ScreenCode) && !roleSet.has(code);
      }),
    ),
  ).slice(0, 150);

  const cleanBlocked = Array.from(
    new Set(
      blocked.filter((code) => {
        if (!code || code.length > 40) return false;
        if (isSubAreaCode(code)) {
          const parsed = parseSubAreaCode(code);
          if (!parsed) return false;
          // Subárea só precisa ficar em blocked se o módulo pai estiver no cargo ou em cleanExtras
          return (
            (roleSet.has(parsed.screenCode) || cleanExtras.includes(parsed.screenCode)) &&
            !blocked.includes(parsed.screenCode)
          );
        }
        return ALL_SCREEN_CODES.includes(code as ScreenCode) && roleSet.has(code);
      }),
    ),
  ).slice(0, 150);

  return { extras: cleanExtras, blocked: cleanBlocked };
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
