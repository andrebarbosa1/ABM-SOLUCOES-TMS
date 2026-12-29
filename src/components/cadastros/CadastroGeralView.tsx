import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Power,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AppUser,
  AppUserRole,
  CadastroGeral,
  CadastroGeralCategoria,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import {
  ALL_SCREEN_CODES,
  getEffectiveScreens,
  getScreenPermissionState,
  resolveLoginEmail,
  ROLE_META,
  ROLE_ORDER,
  sanitizeUsername,
} from '../../lib/permissions';
import {
  createWorkspaceUserAccount,
  listWorkspaceUsers,
  updateWorkspaceUser,
} from '../../lib/userService';
import {
  SCREEN_MODULES,
  SCREENS,
  UFS,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatKg,
  generateDocId,
  lookupPartyByDocument,
} from '../../lib/tmsUtils';
import { createRecord, deleteRecord, updateRecord } from '../../lib/tmsService';
import { useFilial } from '../FilialContext';
import { formatAuthErrorPtBr, formatFirestoreErrorMessage } from '../../lib/firebase';
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

interface CategoryConfig {
  code: string;
  title: string;
  singular: string;
  description: string;
  idPrefix: string;
  nameLabel: string;
  namePlaceholder: string;
  fantasiaLabel?: string;
  docLabel?: string;
  docPlaceholder?: string;
  ieLabel?: string;
  codeLabel?: string;
  codePlaceholder?: string;
  subtipoLabel: string;
  subtipoOptions: string[];
  setorLabel?: string;
  setorPlaceholder?: string;
  contatoLabel?: string;
  contatoPlaceholder?: string;
  refLabel?: string;
  refPlaceholder?: string;
  dataLabel?: string;
  dataType?: 'date' | 'text';
  dataPlaceholder?: string;
  valorLabel?: string;
  valorPlaceholder?: string;
  showAddress?: boolean;
  showFleetSpecs?: boolean;
  showStatusSelect?: string[];
  flag1Label?: string;
  flag2Label?: string;
  showFilialSelect?: boolean;
  docColLabel: string;
  extraColLabel: string;
}

const CATEGORY_CONFIG: Record<CadastroGeralCategoria, CategoryConfig> = {
  fornecedor: {
    code: '412',
    title: 'Fornecedores',
    singular: 'Fornecedor',
    description: 'Cadastro de postos, oficinas, borracharias, seguradoras, pedágios e prestadores de serviço.',
    idPrefix: 'FOR',
    nameLabel: 'Razão Social / Nome',
    namePlaceholder: 'Ex.: Auto Posto Rodovia Sul Ltda',
    fantasiaLabel: 'Nome Fantasia',
    docLabel: 'CNPJ / CPF',
    docPlaceholder: '00.000.000/0001-00',
    ieLabel: 'Inscrição Estadual',
    codeLabel: 'Código interno',
    codePlaceholder: 'FOR-001',
    subtipoLabel: 'Categoria',
    subtipoOptions: ['Combustível', 'Oficina / Manutenção', 'Pneus / Borracharia', 'Pedágio', 'Seguradora', 'Peças', 'TI / Sistemas', 'Serviços Gerais'],
    setorLabel: 'Condição de Pagamento',
    setorPlaceholder: 'Ex.: 28 dias / Boleto',
    contatoLabel: 'Pessoa de contato',
    contatoPlaceholder: 'Nome do responsável comercial',
    refLabel: 'Banco / Chave PIX',
    refPlaceholder: 'Chave PIX ou dados bancários',
    showAddress: true,
    docColLabel: 'CNPJ / CPF',
    extraColLabel: 'Contato / Cidade',
  },
  funcionario: {
    code: '414',
    title: 'Funcionários',
    singular: 'Funcionário',
    description: 'Cadastro de colaboradores administrativos, operacionais, comerciais e de pátio.',
    idPrefix: 'FUN',
    nameLabel: 'Nome completo',
    namePlaceholder: 'Ex.: Mariana Oliveira Souza',
    docLabel: 'CPF',
    docPlaceholder: '000.000.000-00',
    ieLabel: 'RG',
    codeLabel: 'Matrícula',
    codePlaceholder: 'MAT-001',
    subtipoLabel: 'Cargo / Função',
    subtipoOptions: ['Aux. Administrativo', 'Aux. Operacional', 'Aux. Financeiro', 'Assistente SAC', 'Conferente', 'Ajudante de Entrega', 'Ajudante de Estoque', 'Vendedor / Comercial', 'Supervisor', 'Gerente', 'Diretor', 'Mecânico', 'TI / Suporte'],
    setorLabel: 'Setor / Departamento',
    setorPlaceholder: 'Ex.: Operacional, Financeiro, Expedição',
    contatoLabel: 'Unidade / Filial',
    contatoPlaceholder: 'Ex.: Matriz SP',
    refLabel: 'Banco / Chave PIX',
    refPlaceholder: 'Chave PIX p/ folha',
    dataLabel: 'Data de admissão',
    dataType: 'date',
    valorLabel: 'Salário base (R$)',
    valorPlaceholder: '0.00',
    showAddress: true,
    docColLabel: 'CPF',
    extraColLabel: 'Setor / Admissão',
  },
  carreta: {
    code: '436',
    title: 'Carretas / Reboques',
    singular: 'Carreta / Reboque',
    description: 'Cadastro de semirreboques, baús, siders, pranchas, graneleiros e dollys vinculados à frota.',
    idPrefix: 'CAR',
    nameLabel: 'Identificação / Descrição',
    namePlaceholder: 'Ex.: Carreta Baú 15m — Randon 2023',
    docLabel: 'Placa',
    docPlaceholder: 'ABC1D23',
    codeLabel: 'Frota / Prefixo',
    codePlaceholder: 'CR-01',
    subtipoLabel: 'Tipo de Carreta',
    subtipoOptions: ['Baú Seco', 'Baú Frigorífico', 'Sider', 'Graneleira', 'Prancha', 'Bitrem', 'Rodotrem', 'Porta-Container', 'Tanque', 'Dolly'],
    setorLabel: 'Vínculo',
    setorPlaceholder: 'Própria, Agregada ou Terceiro',
    contatoLabel: 'Proprietário / Agregado',
    contatoPlaceholder: 'Nome do proprietário ou empresa',
    refLabel: 'RENAVAM / Chassi',
    refPlaceholder: 'Nº RENAVAM',
    dataLabel: 'Ano fab./modelo',
    dataType: 'text',
    dataPlaceholder: '2022/2023',
    showFleetSpecs: true,
    showStatusSelect: ['Disponível', 'Em viagem', 'Manutenção', 'Inativo'],
    flag1Label: 'Possui rastreador / isca',
    flag2Label: 'Refrigeração / Termoking',
    docColLabel: 'Placa',
    extraColLabel: 'Capacidade / Eixos',
  },
  filial: {
    code: '416',
    title: 'Filiais',
    singular: 'Filial',
    description: 'Cadastro das filiais fiscais (CNPJ, IE e endereço) que emitem CT-e, minutas e MDF-e.',
    idPrefix: 'FIL',
    nameLabel: 'Razão Social / Nome da Filial',
    namePlaceholder: 'Ex.: Filial Curitiba — PR',
    fantasiaLabel: 'Nome Fantasia / Apelido',
    docLabel: 'CNPJ',
    docPlaceholder: '00.000.000/0002-00',
    ieLabel: 'Inscrição Estadual',
    codeLabel: 'Sigla / Código',
    codePlaceholder: 'CTB',
    subtipoLabel: 'Tipo',
    subtipoOptions: ['Matriz', 'Filial Fiscal', 'Filial Operacional', 'Escritório Comercial'],
    setorLabel: 'Regime / Série CT-e',
    setorPlaceholder: 'Ex.: Série 1',
    contatoLabel: 'Gerente / Responsável',
    contatoPlaceholder: 'Nome do responsável pela filial',
    refLabel: 'RNTRC / Código ANTT',
    refPlaceholder: 'RNTRC da filial',
    dataLabel: 'Horário de Operação',
    dataType: 'text',
    dataPlaceholder: 'Ex.: Seg-Sex 07:00 às 19:00',
    valorLabel: 'Série MDF-e / Taxa Op.',
    valorPlaceholder: 'Ex.: 1',
    showStatusSelect: [
      'Lotação + Fracionado',
      'Fracionado / Coleta-Entrega',
      'Lotação / Dedicado',
      'Aéreo / Expresso',
      'Cross-Docking / Hub',
      'Armazenagem',
    ],
    flag1Label: 'Emite CT-e / MDF-e próprio',
    flag2Label: 'Operação 24h / Plantão',
    showAddress: true,
    docColLabel: 'CNPJ',
    extraColLabel: 'Cidade / Perfil / Horário',
  },
  unidade: {
    code: '418',
    title: 'Unidades Operacionais',
    singular: 'Unidade Operacional',
    description: 'CDs, hubs, cross-dockings, bases de coleta/entrega e pontos de apoio operacionais.',
    idPrefix: 'UNI',
    nameLabel: 'Nome da Unidade',
    namePlaceholder: 'Ex.: CD Guarulhos — Cross-Docking',
    codeLabel: 'Sigla',
    codePlaceholder: 'GRU-01',
    subtipoLabel: 'Tipo de Unidade',
    subtipoOptions: ['Centro de Distribuição (CD)', 'Hub Regional', 'Cross-Docking', 'Base Coleta / Entrega', 'Ponto de Apoio', 'Base Aeroportuária'],
    contatoLabel: 'Responsável operacional',
    contatoPlaceholder: 'Coordenador ou encarregado',
    refLabel: 'Horário de funcionamento',
    refPlaceholder: 'Ex.: Seg-Sex 07:00 às 19:00',
    showFilialSelect: true,
    showAddress: true,
    docColLabel: 'Sigla / Filial',
    extraColLabel: 'Cidade / Horário',
  },
  tipo_mercadoria: {
    code: '420',
    title: 'Tipos de Mercadorias',
    singular: 'Tipo de Mercadoria',
    description: 'Classificação de naturezas de carga, embalagens padrão, fator de cubagem e requisitos especiais.',
    idPrefix: 'MER',
    nameLabel: 'Descrição do Tipo de Mercadoria',
    namePlaceholder: 'Ex.: Eletrônicos e Equipamentos de TI',
    codeLabel: 'Código',
    codePlaceholder: 'MER-01',
    subtipoLabel: 'Natureza da Carga',
    subtipoOptions: ['Carga Geral', 'Frágil', 'Refrigerada / Fria', 'Perecível', 'Químico / Perigoso', 'Eletrônicos', 'Farmacêutica', 'Líquido', 'Alimentos Secos', 'Máquinas / Peças', 'Têxtil', 'Documentos'],
    setorLabel: 'Embalagem padrão',
    setorPlaceholder: 'Ex.: Caixa papelão, Pallet, Tambor, Saco',
    refLabel: 'NCM / Código ONU',
    refPlaceholder: 'Ex.: 8471.30 / ONU 1203',
    valorLabel: 'Fator de cubagem (kg/m³)',
    valorPlaceholder: '300',
    flag1Label: 'Carga perigosa (MOPP / ONU)',
    flag2Label: 'Exige refrigeração / temperatura controlada',
    docColLabel: 'Código',
    extraColLabel: 'Embalagem / Cubagem',
  },
};

const EMPTY_FORM = {
  codigo: '',
  nome: '',
  nomeFantasia: '',
  documento: '',
  ie: '',
  subtipo: '',
  setor: '',
  contato: '',
  telefone: '',
  email: '',
  cep: '',
  endereco: '',
  bairro: '',
  cidade: '',
  uf: 'SP',
  referencia: '',
  dataRef: '',
  statusLabel: 'Disponível',
  valorNum: '',
  capacidadeKg: '',
  capacidadeM3: '',
  eixos: '',
  flag1: false,
  flag2: false,
  ativo: true,
  observacoes: '',
};

export function CadastroGeralView({
  uid,
  data,
  categoria,
  onRefresh,
  onNotify,
  canManageUsers = false,
  currentAuthUid,
  isAdminOrOwner = false,
}: {
  uid: string;
  data: TmsDataState;
  categoria: CadastroGeralCategoria;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  canManageUsers?: boolean;
  currentAuthUid?: string;
  isAdminOrOwner?: boolean;
}) {
  const cfg = CATEGORY_CONFIG[categoria];
  const { activeFilialId, canSwitch: canSwitchFilial, setActiveFilialId } = useFilial();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativos' | 'inativos'>('todos');
  const [subtipoFilter, setSubtipoFilter] = useState('todos');
  const [ufFilter, setUfFilter] = useState('todas');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CadastroGeral | null>(null);
  const [detailItem, setDetailItem] = useState<CadastroGeral | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, subtipo: cfg.subtipoOptions[0] ?? '' });
  const [saving, setSaving] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [docLoading, setDocLoading] = useState(false);

  // Acesso ao Sistema (Usuário) — carregado apenas quando categoria === 'funcionario' e canManageUsers === true
  const showUserAccess = categoria === 'funcionario' && canManageUsers;
  const [workspaceUsers, setWorkspaceUsers] = useState<AppUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [accessFunc, setAccessFunc] = useState<CadastroGeral | null>(null);
  const [accessLinkedUser, setAccessLinkedUser] = useState<AppUser | null>(null);
  const [accLogin, setAccLogin] = useState('');
  const [accPassword, setAccPassword] = useState('');
  const [showAccPassword, setShowAccPassword] = useState(false);
  const [accCargo, setAccCargo] = useState<AppUserRole>('operacional');
  const [accAtivo, setAccAtivo] = useState(true);
  const [accExtras, setAccExtras] = useState<ScreenCode[]>([]);
  const [accBlocked, setAccBlocked] = useState<ScreenCode[]>([]);
  const [accSaving, setAccSaving] = useState(false);
  const [accError, setAccError] = useState('');

  const availableRolesForEditor = useMemo(
    () => (isAdminOrOwner ? ROLE_ORDER : ROLE_ORDER.filter((r) => r !== 'admin')),
    [isAdminOrOwner],
  );

  const loadWorkspaceUsersForFunc = useCallback(async () => {
    if (!showUserAccess) return;
    setUsersLoading(true);
    try {
      const list = await listWorkspaceUsers(uid);
      setWorkspaceUsers(list);
    } catch {
      setWorkspaceUsers([]);
    } finally {
      setUsersLoading(false);
    }
  }, [showUserAccess, uid]);

  useEffect(() => {
    void loadWorkspaceUsersForFunc();
  }, [loadWorkspaceUsersForFunc]);

  const findLinkedUser = useCallback(
    (func: CadastroGeral): AppUser | null => {
      if (!showUserAccess) return null;
      const emailLow = (func.email || '').trim().toLowerCase();
      const nomeLow = func.nome.trim().toLowerCase();
      const slug = sanitizeUsername(func.nome.replace(/\s+/g, '.'));
      return (
        workspaceUsers.find(
          (u) =>
            (emailLow && u.email.toLowerCase() === emailLow) ||
            u.nome.trim().toLowerCase() === nomeLow ||
            (slug && u.username.toLowerCase() === slug),
        ) ?? null
      );
    },
    [showUserAccess, workspaceUsers],
  );

  const suggestRoleFromFunc = (func: CadastroGeral): AppUserRole => {
    const txt = `${func.subtipo || ''} ${func.setor || ''}`.toLowerCase();
    if (txt.includes('ti') || txt.includes('suporte') || txt.includes('sistema')) return 'ti';
    if (txt.includes('gerente') || txt.includes('diretor') || txt.includes('supervisor')) return 'gerente';
    if (txt.includes('financ')) return 'financeiro';
    if (txt.includes('comercial') || txt.includes('vendedor')) return 'comercial';
    if (txt.includes('sac') || txt.includes('atend')) return 'sac';
    if (txt.includes('mec') || txt.includes('frota')) return 'frota';
    return 'operacional';
  };

  const openAccessModal = (func: CadastroGeral) => {
    if (!showUserAccess) return;
    const existing = findLinkedUser(func);
    setAccessFunc(func);
    setAccessLinkedUser(existing);
    setAccError('');
    setAccPassword('');
    setShowAccPassword(false);
    if (existing) {
      setAccLogin(existing.username);
      setAccCargo(existing.cargo);
      setAccAtivo(existing.ativo);
      setAccExtras([...(existing.permissoesExtras ?? [])]);
      setAccBlocked([...(existing.permissoesBloqueadas ?? [])]);
    } else {
      const emailRaw = (func.email || '').trim().toLowerCase();
      const defaultLogin = emailRaw || sanitizeUsername(func.nome.trim().split(/\s+/).slice(0, 2).join('.'));
      setAccLogin(defaultLogin);
      const suggested = suggestRoleFromFunc(func);
      setAccCargo(availableRolesForEditor.includes(suggested) ? suggested : 'operacional');
      setAccAtivo(true);
      setAccExtras([]);
      setAccBlocked([]);
    }
  };

  const toggleAccScreenPermission = (code: ScreenCode) => {
    const inRole = ROLE_META[accCargo].defaultScreens.includes(code);
    if (inRole) {
      if (accBlocked.includes(code)) {
        setAccBlocked((prev) => prev.filter((c) => c !== code));
      } else {
        setAccBlocked((prev) => [...prev, code]);
        setAccExtras((prev) => prev.filter((c) => c !== code));
      }
    } else {
      if (accExtras.includes(code)) {
        setAccExtras((prev) => prev.filter((c) => c !== code));
      } else {
        setAccExtras((prev) => [...prev, code]);
        setAccBlocked((prev) => prev.filter((c) => c !== code));
      }
    }
  };

  const handleSaveAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessFunc || !showUserAccess) return;
    setAccError('');

    const cleanExtras = accExtras.filter((c) => !ROLE_META[accCargo].defaultScreens.includes(c));
    const cleanBlocked = accBlocked.filter((c) => ROLE_META[accCargo].defaultScreens.includes(c));

    if (!accessLinkedUser) {
      const loginClean = accLogin.trim();
      if (!loginClean) {
        setAccError('Informe o usuário (login) ou e-mail para acesso.');
        return;
      }
      if (!loginClean.includes('@') && sanitizeUsername(loginClean).length < 3) {
        setAccError('O login deve ter pelo menos 3 caracteres.');
        return;
      }
      if (accPassword.length < 6) {
        setAccError('A senha inicial deve ter pelo menos 6 caracteres.');
        return;
      }
      setAccSaving(true);
      try {
        const created = await createWorkspaceUserAccount({
          workspaceOwnerId: uid,
          nome: accessFunc.nome,
          loginIdentifier: loginClean,
          password: accPassword,
          cargo: accCargo,
          permissoesExtras: cleanExtras,
          permissoesBloqueadas: cleanBlocked,
          celular: accessFunc.telefone || undefined,
          unidadePrincipal: accessFunc.contato || undefined,
        });
        setWorkspaceUsers((prev) =>
          [...prev, created].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
        );
        setAccessFunc(null);
        onNotify(`Usuário "${created.username}" (${ROLE_META[created.cargo].label}) criado e vinculado a ${accessFunc.nome}.`);
      } catch (err) {
        const authMsg = formatAuthErrorPtBr(err);
        setAccError(
          authMsg && authMsg !== 'Não foi possível concluir a autenticação. Verifique os dados e tente novamente.'
            ? authMsg
            : err instanceof Error && !err.message.startsWith('{')
              ? err.message
              : 'Erro ao criar conta de usuário.',
        );
      } finally {
        setAccSaving(false);
      }
      return;
    }

    // Atualizar usuário existente
    if (accessLinkedUser.cargo === 'admin' && !isAdminOrOwner) {
      setAccError('Somente Administrador ou Proprietário pode alterar uma conta Administrador.');
      return;
    }
    setAccSaving(true);
    try {
      await updateWorkspaceUser(accessLinkedUser.id, {
        nome: accessFunc.nome,
        cargo: accCargo,
        ativo: accessLinkedUser.authUid === currentAuthUid ? true : accAtivo,
        permissoesExtras: cleanExtras,
        permissoesBloqueadas: cleanBlocked,
      });
      setWorkspaceUsers((prev) =>
        prev.map((u) =>
          u.id === accessLinkedUser.id
            ? {
                ...u,
                nome: accessFunc.nome,
                cargo: accCargo,
                ativo: accessLinkedUser.authUid === currentAuthUid ? true : accAtivo,
                permissoesExtras: cleanExtras,
                permissoesBloqueadas: cleanBlocked,
              }
            : u,
        ),
      );
      setAccessFunc(null);
      onNotify(`Permissões e acesso de ${accessFunc.nome} atualizados.`);
    } catch {
      setAccError('Sem permissão ou erro ao atualizar dados de acesso.');
    } finally {
      setAccSaving(false);
    }
  };

  const items = useMemo(
    () => (data.cadastrosGerais ?? []).filter((item) => item.categoria === categoria),
    [data.cadastrosGerais, categoria],
  );

  const filiais = useMemo(
    () => (data.cadastrosGerais ?? []).filter((item) => item.categoria === 'filial' && item.ativo),
    [data.cadastrosGerais],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'ativos' && !item.ativo) return false;
      if (statusFilter === 'inativos' && item.ativo) return false;
      if (subtipoFilter !== 'todos' && item.subtipo !== subtipoFilter) return false;
      if (cfg.showAddress && ufFilter !== 'todas' && (item.uf || '').toUpperCase() !== ufFilter) {
        return false;
      }
      if (!q) return true;
      return [
        item.codigo ?? '',
        item.nome,
        item.nomeFantasia ?? '',
        item.documento ?? '',
        item.subtipo ?? '',
        item.setor ?? '',
        item.contato ?? '',
        item.cidade ?? '',
        item.uf ?? '',
        item.referencia ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [items, search, statusFilter, subtipoFilter, ufFilter, cfg.showAddress]);

  const ativosCount = items.filter((i) => i.ativo).length;
  const inativosCount = items.length - ativosCount;

  const extraKpi = useMemo(() => {
    if (categoria === 'carreta') {
      const capKg = items.filter((i) => i.ativo).reduce((s, i) => s + (i.capacidadeKg || 0), 0);
      const disp = items.filter((i) => i.ativo && (i.statusLabel || 'Disponível') === 'Disponível').length;
      return {
        label1: 'Disponíveis',
        val1: String(disp),
        label2: 'Capacidade Ativa',
        val2: capKg > 0 ? formatKg(capKg) : '0 kg',
      };
    }
    if (categoria === 'filial') {
      const ufsSet = new Set(items.filter((i) => i.ativo && i.uf).map((i) => i.uf!.toUpperCase()));
      return {
        label1: 'UFs atendidas',
        val1: String(ufsSet.size),
        label2: 'No seletor do topo',
        val2: `${ativosCount + 1}`,
      };
    }
    if (categoria === 'funcionario') {
      const comAcesso = showUserAccess ? items.filter((i) => Boolean(findLinkedUser(i))).length : null;
      return {
        label1: 'Setores',
        val1: String(new Set(items.map((i) => i.setor).filter(Boolean)).size),
        label2: showUserAccess ? 'Com acesso ao sistema' : 'Admitidos ativos',
        val2: comAcesso !== null ? String(comAcesso) : String(ativosCount),
      };
    }
    if (categoria === 'tipo_mercadoria') {
      const perigosas = items.filter((i) => i.flag1).length;
      const refrig = items.filter((i) => i.flag2).length;
      return {
        label1: 'Perigosas / ONU',
        val1: String(perigosas),
        label2: 'Refrigeradas',
        val2: String(refrig),
      };
    }
    if (categoria === 'unidade') {
      const vinculadas = items.filter((i) => Boolean(i.setor)).length;
      return {
        label1: 'Vinculadas a filial',
        val1: String(vinculadas),
        label2: 'Cidades',
        val2: String(new Set(items.map((i) => i.cidade).filter(Boolean)).size),
      };
    }
    const cats = new Set(items.map((i) => i.subtipo).filter(Boolean)).size;
    const ufs = new Set(items.map((i) => i.uf).filter(Boolean)).size;
    return {
      label1: 'Categorias usadas',
      val1: String(cats),
      label2: 'UFs cobertas',
      val2: String(ufs),
    };
  }, [categoria, items, ativosCount, showUserAccess, findLinkedUser]);

  const ufsDisponiveis = useMemo(
    () => Array.from(new Set(items.map((i) => (i.uf || '').toUpperCase()).filter(Boolean))).sort(),
    [items],
  );

  const openNew = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      subtipo: cfg.subtipoOptions[0] ?? '',
      statusLabel: cfg.showStatusSelect?.[0] ?? '',
      valorNum: categoria === 'tipo_mercadoria' ? '300' : '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: CadastroGeral) => {
    setEditing(item);
    setForm({
      codigo: item.codigo ?? '',
      nome: item.nome ?? '',
      nomeFantasia: item.nomeFantasia ?? '',
      documento: item.documento ?? '',
      ie: item.ie ?? '',
      subtipo: item.subtipo ?? cfg.subtipoOptions[0] ?? '',
      setor: item.setor ?? '',
      contato: item.contato ?? '',
      telefone: item.telefone ?? '',
      email: item.email ?? '',
      cep: item.cep ?? '',
      endereco: item.endereco ?? '',
      bairro: item.bairro ?? '',
      cidade: item.cidade ?? '',
      uf: item.uf ?? 'SP',
      referencia: item.referencia ?? '',
      dataRef: item.dataRef ?? '',
      statusLabel: item.statusLabel ?? cfg.showStatusSelect?.[0] ?? '',
      valorNum: item.valorNum !== undefined && item.valorNum > 0 ? String(item.valorNum) : '',
      capacidadeKg: item.capacidadeKg !== undefined && item.capacidadeKg > 0 ? String(item.capacidadeKg) : '',
      capacidadeM3: item.capacidadeM3 !== undefined && item.capacidadeM3 > 0 ? String(item.capacidadeM3) : '',
      eixos: item.eixos !== undefined && item.eixos > 0 ? String(item.eixos) : '',
      flag1: Boolean(item.flag1),
      flag2: Boolean(item.flag2),
      ativo: item.ativo,
      observacoes: item.observacoes ?? '',
    });
    setModalOpen(true);
  };

  const handleDuplicate = (item: CadastroGeral) => {
    setEditing(null);
    setForm({
      codigo: '',
      nome: `${item.nome} (Cópia)`,
      nomeFantasia: item.nomeFantasia ?? '',
      documento: '',
      ie: '',
      subtipo: item.subtipo ?? cfg.subtipoOptions[0] ?? '',
      setor: item.setor ?? '',
      contato: item.contato ?? '',
      telefone: item.telefone ?? '',
      email: item.email ?? '',
      cep: item.cep ?? '',
      endereco: item.endereco ?? '',
      bairro: item.bairro ?? '',
      cidade: item.cidade ?? '',
      uf: item.uf ?? 'SP',
      referencia: item.referencia ?? '',
      dataRef: item.dataRef ?? '',
      statusLabel: item.statusLabel ?? cfg.showStatusSelect?.[0] ?? '',
      valorNum: item.valorNum !== undefined && item.valorNum > 0 ? String(item.valorNum) : '',
      capacidadeKg: item.capacidadeKg !== undefined && item.capacidadeKg > 0 ? String(item.capacidadeKg) : '',
      capacidadeM3: item.capacidadeM3 !== undefined && item.capacidadeM3 > 0 ? String(item.capacidadeM3) : '',
      eixos: item.eixos !== undefined && item.eixos > 0 ? String(item.eixos) : '',
      flag1: Boolean(item.flag1),
      flag2: Boolean(item.flag2),
      ativo: true,
      observacoes: item.observacoes ?? '',
    });
    setDetailItem(null);
    setModalOpen(true);
    onNotify(`Registro duplicado. Ajuste código/documento e salve.`);
  };

  const handleLookupDoc = async () => {
    const digits = form.documento.replace(/\D/g, '');
    if (digits.length !== 14) {
      onNotify('Informe um CNPJ válido com 14 dígitos para consultar.', 'error');
      return;
    }
    setDocLoading(true);
    try {
      const res = await lookupPartyByDocument(digits, data.clients);
      const [cid, uf] = (res.cidadeUf || '').split('/').map((s) => s.trim());
      setForm((prev) => ({
        ...prev,
        documento: res.documento || prev.documento,
        nome: res.nome || prev.nome,
        endereco: res.endereco || prev.endereco,
        cidade: cid || prev.cidade,
        uf: uf ? uf.toUpperCase().slice(0, 2) : prev.uf,
      }));
      onNotify(`CNPJ localizado: ${res.nome}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CNPJ não localizado.', 'error');
    } finally {
      setDocLoading(false);
    }
  };

  const handleLookupCep = async () => {
    const digits = form.cep.replace(/\D/g, '');
    if (digits.length !== 8) {
      onNotify('Informe um CEP válido com 8 dígitos.', 'error');
      return;
    }
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const json = (await res.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (json.erro) {
        onNotify('CEP não encontrado.', 'error');
        return;
      }
      setForm((prev) => ({
        ...prev,
        endereco: json.logradouro || prev.endereco,
        bairro: json.bairro || prev.bairro,
        cidade: json.localidade || prev.cidade,
        uf: (json.uf || prev.uf).toUpperCase().slice(0, 2),
      }));
      onNotify('Endereço preenchido pelo CEP.');
    } catch {
      onNotify('Falha ao consultar CEP.', 'error');
    } finally {
      setCepLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeClean = clampStr(form.nome, 140);
    if (nomeClean.length < 2) {
      onNotify(`Informe ${cfg.nameLabel.toLowerCase()} (mínimo 2 caracteres).`, 'error');
      return;
    }
    setSaving(true);
    try {
      const ufClean = form.uf.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
      const docVal =
        categoria === 'carreta'
          ? clampStr(form.documento.toUpperCase().replace(/[^A-Z0-9-]/g, ''), 30)
          : clampStr(form.documento, 30);

      const payload = {
        codigo: clampStr(form.codigo, 30),
        nome: nomeClean,
        nomeFantasia: clampStr(form.nomeFantasia, 140),
        documento: docVal,
        ie: clampStr(form.ie, 30),
        subtipo: clampStr(form.subtipo, 60),
        setor: clampStr(form.setor, 80),
        contato: clampStr(form.contato, 120),
        telefone: clampStr(form.telefone, 30),
        email: clampStr(form.email, 120),
        cep: clampStr(form.cep, 15),
        endereco: clampStr(form.endereco, 180),
        bairro: clampStr(form.bairro, 80),
        cidade: clampStr(form.cidade, 80),
        uf: ufClean.length === 2 ? ufClean : '',
        referencia: clampStr(form.referencia, 120),
        dataRef: clampStr(form.dataRef, 20),
        statusLabel: clampStr(form.statusLabel, 30),
        valorNum: clampNum(form.valorNum || 0, 10000000),
        capacidadeKg: clampNum(form.capacidadeKg || 0, 1000000),
        capacidadeM3: clampNum(form.capacidadeM3 || 0, 10000),
        eixos: Math.round(clampNum(form.eixos || 0, 30)),
        flag1: Boolean(form.flag1),
        flag2: Boolean(form.flag2),
        ativo: Boolean(form.ativo),
        observacoes: clampStr(form.observacoes, 400),
      };

      if (editing) {
        await updateRecord('cadastros_gerais', editing.id, payload);
        onNotify(`${cfg.singular} "${nomeClean}" atualizado.`);
      } else {
        await createRecord('cadastros_gerais', generateDocId(cfg.idPrefix), uid, {
          categoria,
          ...payload,
        });
        onNotify(`${cfg.singular} "${nomeClean}" cadastrado com sucesso!`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, `Erro ao salvar ${cfg.singular.toLowerCase()}.`), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAtivo = async (item: CadastroGeral) => {
    try {
      await updateRecord('cadastros_gerais', item.id, { ativo: !item.ativo });
      await onRefresh();
      onNotify(`${cfg.singular} "${item.nome}" ${item.ativo ? 'inativado' : 'ativado'}.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao alterar status.'), 'error');
    }
  };

  const handleDelete = async (item: CadastroGeral) => {
    try {
      await deleteRecord('cadastros_gerais', item.id);
      await onRefresh();
      onNotify(`${cfg.singular} "${item.nome}" excluído.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao excluir registro.'), 'error');
    }
  };

  const handleExport = () => {
    exportToCsv(
      `cadastro_${categoria}.csv`,
      ['Codigo', 'Nome', cfg.docColLabel, cfg.subtipoLabel, 'Setor', 'Contato', 'Telefone', 'Email', 'Cidade', 'UF', 'Status'],
      filtered.map((i) => [
        i.codigo ?? '',
        i.nome,
        i.documento ?? '',
        i.subtipo ?? '',
        i.setor ?? '',
        i.contato ?? '',
        i.telefone ?? '',
        i.email ?? '',
        i.cidade ?? '',
        i.uf ?? '',
        i.ativo ? 'Ativo' : 'Inativo',
      ]),
    );
  };

  return (
    <div className="space-y-3">
      <PageHeader
        code={cfg.code}
        moduleName="Cadastro"
        title={cfg.title}
        description={cfg.description}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={filtered.length === 0}
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button type="button" onClick={openNew} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Novo {cfg.singular}
            </button>
          </div>
        }
      />

      {/* KPIs rápidos da categoria */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white border border-[#CBD5E1] rounded-lg px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">Total cadastrado</div>
          <div className="text-xl font-black font-mono tabular-nums text-[#0F2438] mt-0.5">{items.length}</div>
        </div>
        <div className="bg-white border border-[#CBD5E1] rounded-lg px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-emerald-700">Ativos</div>
          <div className="text-xl font-black font-mono tabular-nums text-emerald-700 mt-0.5">
            {ativosCount}
            {inativosCount > 0 && (
              <span className="text-[11px] font-medium text-slate-400 ml-1.5">· {inativosCount} inat.</span>
            )}
          </div>
        </div>
        <div className="bg-white border border-[#CBD5E1] rounded-lg px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-[#0B4F9C]">{extraKpi.label1}</div>
          <div className="text-xl font-black font-mono tabular-nums text-[#0B4F9C] mt-0.5">{extraKpi.val1}</div>
        </div>
        <div className="bg-white border border-[#CBD5E1] rounded-lg px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-[#C2410C]">{extraKpi.label2}</div>
          <div className="text-xl font-black font-mono tabular-nums text-[#C2410C] mt-0.5">{extraKpi.val2}</div>
        </div>
      </div>

      {/* Filtros e busca */}
      <div className="bg-white border border-[#CBD5E1] rounded-lg p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar ${cfg.title.toLowerCase()} por nome, código, documento ou cidade...`}
            className={`${inputCls} pl-8`}
          />
        </div>
        <select
          value={subtipoFilter}
          onChange={(e) => setSubtipoFilter(e.target.value)}
          className="px-2 py-1 text-[12px] text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] min-w-[160px] shrink-0"
        >
          <option value="todos">Todos ({cfg.subtipoLabel})</option>
          {cfg.subtipoOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {cfg.showAddress && ufsDisponiveis.length > 0 && (
          <select
            value={ufFilter}
            onChange={(e) => setUfFilter(e.target.value)}
            className="px-2 py-1 text-[12px] text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] shrink-0"
          >
            <option value="todas">Todas UFs</option>
            {ufsDisponiveis.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </select>
        )}
        <div className="inline-flex rounded border border-[#CBD5E1] overflow-hidden text-xs">
          {(['todos', 'ativos', 'inativos'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 font-semibold capitalize cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0B4F9C] text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        {(search || statusFilter !== 'todos' || subtipoFilter !== 'todos' || ufFilter !== 'todas') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('todos');
              setSubtipoFilter('todos');
              setUfFilter('todas');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Limpar
          </button>
        )}
        <span className="ml-auto text-[11px] font-mono text-slate-500">
          {filtered.length} exibido(s) · {items.length} total
        </span>
      </div>

      <Panel>
        {filtered.length === 0 ? (
          <EmptyState
            title={`Nenhum(a) ${cfg.singular.toLowerCase()} encontrado(a)`}
            description={
              items.length === 0
                ? `Clique em "Novo ${cfg.singular}" para iniciar o cadastro.`
                : 'Nenhum registro corresponde aos filtros aplicados.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-3">Nome / Identificação</th>
                  <th className="py-2.5 px-3">{cfg.docColLabel}</th>
                  <th className="py-2.5 px-3">{cfg.subtipoLabel}</th>
                  <th className="py-2.5 px-3">{cfg.extraColLabel}</th>
                  <th className="py-2.5 px-3">Status</th>
                  {showUserAccess && <th className="py-2.5 px-3">Acesso ao Sistema</th>}
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-[#F5F9FF] ${!item.ativo ? 'opacity-65 bg-slate-50' : ''}`}
                  >
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        {item.codigo && (
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EAF2FA] text-[#0B4F9C] border border-[#BFD7F0]">
                            {item.codigo}
                          </span>
                        )}
                        <span className="font-semibold text-[#232E36]">{item.nome}</span>
                      </div>
                      {item.nomeFantasia && (
                        <div className="text-[11px] text-slate-500">{item.nomeFantasia}</div>
                      )}
                      {(categoria === 'tipo_mercadoria' || categoria === 'carreta') && (item.flag1 || item.flag2) && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.flag1 && (
                            <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${categoria === 'carreta' ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                              {categoria === 'carreta' ? 'Rastreador / Isca' : 'Perigosa / ONU'}
                            </span>
                          )}
                          {item.flag2 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-cyan-50 text-cyan-800 border border-cyan-200">
                              Refrigerada
                            </span>
                          )}
                        </div>
                      )}
                      {categoria === 'filial' && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {activeFilialId === item.id && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#FFF5CC] text-[#7A5900] border border-[#D4B85A]">
                              <Building2 className="w-2.5 h-2.5" /> Filial ativa no topo
                            </span>
                          )}
                          {item.setor && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-blue-50 text-[#0B4F9C] border border-blue-200">
                              {item.setor}
                            </span>
                          )}
                          {item.flag1 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                              CT-e Próprio
                            </span>
                          )}
                          {item.flag2 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-purple-50 text-purple-800 border border-purple-200">
                              24h
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {categoria === 'unidade'
                        ? `${item.codigo || '—'}${item.setor ? ` · ${item.setor}` : ''}`
                        : categoria === 'tipo_mercadoria'
                          ? item.codigo || '—'
                          : item.documento || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      {item.subtipo || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {categoria === 'carreta' ? (
                        <div className="font-mono text-[11px]">
                          {item.capacidadeKg ? formatKg(item.capacidadeKg) : '—'}
                          {item.capacidadeM3 ? ` · ${item.capacidadeM3} m³` : ''}
                          {item.eixos ? ` · ${item.eixos} eixos` : ''}
                        </div>
                      ) : categoria === 'tipo_mercadoria' ? (
                        <div className="text-[11px]">
                          {item.setor || '—'}
                          {item.valorNum ? ` · ${item.valorNum} kg/m³` : ''}
                        </div>
                      ) : categoria === 'funcionario' ? (
                        <div className="text-[11px]">
                          <div>{item.setor || '—'}</div>
                          <div className="text-slate-500 font-mono">
                            {item.dataRef || item.telefone || '—'}
                            {item.valorNum ? ` · ${formatBRL(item.valorNum)}` : ''}
                          </div>
                        </div>
                      ) : categoria === 'filial' ? (
                        <div className="text-[11px]">
                          <div>
                            {item.cidade ? `${item.cidade}${item.uf ? ` / ${item.uf}` : ''}` : '—'}
                          </div>
                          <div className="text-slate-500 truncate max-w-[220px]">
                            {[item.dataRef, item.contato || item.telefone].filter(Boolean).join(' · ') || item.referencia || '—'}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px]">
                          <div>
                            {item.cidade ? `${item.cidade}${item.uf ? ` / ${item.uf}` : ''}` : '—'}
                          </div>
                          <div className="text-slate-500 truncate max-w-[210px]">
                            {item.contato || item.telefone || item.referencia || '—'}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                          item.ativo
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {cfg.showStatusSelect && item.statusLabel
                          ? item.statusLabel
                          : item.ativo
                            ? 'Ativo'
                            : 'Inativo'}
                      </span>
                    </td>
                    {showUserAccess && (
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {usersLoading ? (
                          <span className="text-[10px] text-slate-400">Verificando...</span>
                        ) : (() => {
                          const linked = findLinkedUser(item);
                          if (!linked) {
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-300">
                                <Lock className="w-3 h-3" /> Sem usuário
                              </span>
                            );
                          }
                          const eff = getEffectiveScreens(linked, false);
                          return (
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1">
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${ROLE_META[linked.cargo].colorClass}`}>
                                  {ROLE_META[linked.cargo].label}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${linked.ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                                  {linked.ativo ? 'Ativo' : 'Bloq.'}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-slate-600">
                                {linked.username} · {eff.length} telas
                              </span>
                            </div>
                          );
                        })()}
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                      {categoria === 'filial' && canSwitchFilial && item.ativo && activeFilialId !== item.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveFilialId(item.id);
                            onNotify(`Filial ativa alterada para ${item.codigo ? `${item.codigo} — ` : ''}${item.nome}.`);
                          }}
                          title="Alternar para esta filial no topo"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-[#7A5900] bg-[#FFF5CC] hover:bg-[#FDE68A] border border-[#D4B85A] rounded cursor-pointer"
                        >
                          <Building2 className="w-3 h-3" />
                          Ativar
                        </button>
                      )}
                      {showUserAccess && (
                        <button
                          type="button"
                          onClick={() => openAccessModal(item)}
                          title="Gerenciar usuário e permissões de acesso"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#1565C0] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Acesso
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        title="Visualizar ficha completa"
                        className="inline-flex items-center p-1 text-slate-500 hover:text-[#0B4F9C] hover:bg-blue-50 rounded cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(item)}
                        title="Duplicar registro"
                        className="inline-flex items-center p-1 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        title="Editar"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#0B4F9C] hover:bg-blue-50 rounded cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleAtivo(item)}
                        title={item.ativo ? 'Inativar' : 'Ativar'}
                        className="inline-flex items-center p-1 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        title="Excluir"
                        className="inline-flex items-center p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell
        open={modalOpen}
        title={`${editing ? 'Editar' : 'Novo'} ${cfg.singular}`}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            {cfg.codeLabel && (
              <div className="sm:col-span-3">
                <Field label={cfg.codeLabel}>
                  <input
                    value={form.codigo}
                    onChange={(e) => setForm((p) => ({ ...p, codigo: e.target.value }))}
                    placeholder={cfg.codePlaceholder}
                    maxLength={30}
                    className={`${inputCls} font-mono uppercase`}
                  />
                </Field>
              </div>
            )}
            <div className={cfg.codeLabel ? 'sm:col-span-9' : 'sm:col-span-12'}>
              <Field label={cfg.nameLabel} required>
                <input
                  required
                  value={form.nome}
                  onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))}
                  placeholder={cfg.namePlaceholder}
                  maxLength={140}
                  className={inputCls}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {cfg.fantasiaLabel && (
              <Field label={cfg.fantasiaLabel}>
                <input
                  value={form.nomeFantasia}
                  onChange={(e) => setForm((p) => ({ ...p, nomeFantasia: e.target.value }))}
                  maxLength={140}
                  className={inputCls}
                />
              </Field>
            )}
            {cfg.docLabel && (
              <Field label={cfg.docLabel}>
                <div className="flex gap-1">
                  <input
                    value={form.documento}
                    onChange={(e) => setForm((p) => ({ ...p, documento: e.target.value }))}
                    placeholder={cfg.docPlaceholder}
                    maxLength={30}
                    className={`${inputCls} font-mono ${categoria === 'carreta' ? 'uppercase' : ''}`}
                  />
                  {(categoria === 'fornecedor' || categoria === 'filial') && (
                    <button
                      type="button"
                      disabled={docLoading}
                      onClick={() => void handleLookupDoc()}
                      title="Consultar CNPJ automaticamente"
                      className="px-2 text-[10px] font-bold bg-[#0B4F9C] hover:bg-[#083B75] text-white rounded cursor-pointer disabled:opacity-50 shrink-0 inline-flex items-center"
                    >
                      {docLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                    </button>
                  )}
                </div>
              </Field>
            )}
            {cfg.ieLabel && (
              <Field label={cfg.ieLabel}>
                <input
                  value={form.ie}
                  onChange={(e) => setForm((p) => ({ ...p, ie: e.target.value }))}
                  maxLength={30}
                  className={`${inputCls} font-mono`}
                />
              </Field>
            )}
            <Field label={cfg.subtipoLabel}>
              <select
                value={form.subtipo}
                onChange={(e) => setForm((p) => ({ ...p, subtipo: e.target.value }))}
                className={inputCls}
              >
                {cfg.subtipoOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </Field>
            {cfg.showFilialSelect && (
              <Field label="Filial vinculada">
                <select
                  value={form.setor}
                  onChange={(e) => setForm((p) => ({ ...p, setor: e.target.value }))}
                  className={inputCls}
                >
                  <option value="">Matriz / Sem vínculo</option>
                  {filiais.map((f) => (
                    <option key={f.id} value={f.codigo || f.nome}>
                      {f.codigo ? `${f.codigo} — ` : ''}{f.nome}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {cfg.setorLabel && !cfg.showFilialSelect && (
              <Field label={cfg.setorLabel}>
                <input
                  value={form.setor}
                  onChange={(e) => setForm((p) => ({ ...p, setor: e.target.value }))}
                  placeholder={cfg.setorPlaceholder}
                  maxLength={80}
                  className={inputCls}
                />
              </Field>
            )}
            {cfg.showStatusSelect && (
              <Field label="Situação operacional">
                <select
                  value={form.statusLabel}
                  onChange={(e) => setForm((p) => ({ ...p, statusLabel: e.target.value }))}
                  className={inputCls}
                >
                  {cfg.showStatusSelect.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          {cfg.showFleetSpecs && (
            <div className="grid grid-cols-3 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
              <Field label="Eixos">
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={form.eixos}
                  onChange={(e) => setForm((p) => ({ ...p, eixos: e.target.value }))}
                  placeholder="3"
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <Field label="Capacidade (kg)">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.capacidadeKg}
                  onChange={(e) => setForm((p) => ({ ...p, capacidadeKg: e.target.value }))}
                  placeholder="25000"
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <Field label="Capacidade (m³)">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.capacidadeM3}
                  onChange={(e) => setForm((p) => ({ ...p, capacidadeM3: e.target.value }))}
                  placeholder="90"
                  className={`${inputCls} font-mono`}
                />
              </Field>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {cfg.contatoLabel && (
              <Field label={cfg.contatoLabel}>
                <input
                  value={form.contato}
                  onChange={(e) => setForm((p) => ({ ...p, contato: e.target.value }))}
                  placeholder={cfg.contatoPlaceholder}
                  maxLength={120}
                  className={inputCls}
                />
              </Field>
            )}
            {categoria !== 'tipo_mercadoria' && categoria !== 'carreta' && (
              <>
                <Field label="Telefone / WhatsApp">
                  <input
                    value={form.telefone}
                    onChange={(e) => setForm((p) => ({ ...p, telefone: e.target.value }))}
                    placeholder="(11) 99999-9999"
                    maxLength={30}
                    className={`${inputCls} font-mono`}
                  />
                </Field>
                <Field label="E-mail">
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    maxLength={120}
                    className={inputCls}
                  />
                </Field>
              </>
            )}
            {cfg.refLabel && (
              <Field label={cfg.refLabel}>
                <input
                  value={form.referencia}
                  onChange={(e) => setForm((p) => ({ ...p, referencia: e.target.value }))}
                  placeholder={cfg.refPlaceholder}
                  maxLength={120}
                  className={inputCls}
                />
              </Field>
            )}
            {cfg.dataLabel && (
              <Field label={cfg.dataLabel}>
                <input
                  type={cfg.dataType || 'text'}
                  value={form.dataRef}
                  onChange={(e) => setForm((p) => ({ ...p, dataRef: e.target.value }))}
                  placeholder={cfg.dataPlaceholder}
                  maxLength={20}
                  className={`${inputCls} font-mono`}
                />
              </Field>
            )}
            {cfg.valorLabel && (
              <Field label={cfg.valorLabel}>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.valorNum}
                  onChange={(e) => setForm((p) => ({ ...p, valorNum: e.target.value }))}
                  placeholder={cfg.valorPlaceholder}
                  className={`${inputCls} font-mono`}
                />
              </Field>
            )}
          </div>

          {cfg.showAddress && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-3">
                  <Field label="CEP">
                    <div className="flex gap-1">
                      <input
                        value={form.cep}
                        onChange={(e) => setForm((p) => ({ ...p, cep: e.target.value }))}
                        placeholder="00000-000"
                        maxLength={15}
                        className={`${inputCls} font-mono`}
                      />
                      <button
                        type="button"
                        disabled={cepLoading}
                        onClick={() => void handleLookupCep()}
                        className="px-2 text-[10px] font-bold bg-[#0B4F9C] hover:bg-[#083B75] text-white rounded cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {cepLoading ? '...' : 'OK'}
                      </button>
                    </div>
                  </Field>
                </div>
                <div className="sm:col-span-6">
                  <Field label="Endereço">
                    <input
                      value={form.endereco}
                      onChange={(e) => setForm((p) => ({ ...p, endereco: e.target.value }))}
                      maxLength={180}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="Bairro">
                    <input
                      value={form.bairro}
                      onChange={(e) => setForm((p) => ({ ...p, bairro: e.target.value }))}
                      maxLength={80}
                      className={inputCls}
                    />
                  </Field>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-9">
                  <Field label="Cidade">
                    <input
                      value={form.cidade}
                      onChange={(e) => setForm((p) => ({ ...p, cidade: e.target.value }))}
                      maxLength={80}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="UF">
                    <select
                      value={form.uf}
                      onChange={(e) => setForm((p) => ({ ...p, uf: e.target.value }))}
                      className={inputCls}
                    >
                      <option value="">—</option>
                      {UFS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>
            </div>
          )}

          {(cfg.flag1Label || cfg.flag2Label) && (
            <div className="flex flex-wrap gap-4 pt-1">
              {cfg.flag1Label && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#232E36] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.flag1}
                    onChange={(e) => setForm((p) => ({ ...p, flag1: e.target.checked }))}
                    className="accent-[#0B4F9C]"
                  />
                  {cfg.flag1Label}
                </label>
              )}
              {cfg.flag2Label && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#232E36] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.flag2}
                    onChange={(e) => setForm((p) => ({ ...p, flag2: e.target.checked }))}
                    className="accent-[#0B4F9C]"
                  />
                  {cfg.flag2Label}
                </label>
              )}
            </div>
          )}

          <Field label="Observações">
            <textarea
              rows={2}
              maxLength={400}
              value={form.observacoes}
              onChange={(e) => setForm((p) => ({ ...p, observacoes: e.target.value }))}
              className={inputCls}
            />
          </Field>

          {categoria === 'funcionario' && (
            <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 text-xs">
              {showUserAccess ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#1565C0] shrink-0" />
                    <div>
                      <div className="font-bold text-[#0F2C4C]">Acesso ao Sistema (Usuário / Permissões)</div>
                      <div className="text-[11px] text-slate-600">
                        {editing
                          ? (() => {
                              const linked = findLinkedUser(editing);
                              return linked
                                ? `Login vinculado: ${linked.username} · Cargo: ${ROLE_META[linked.cargo].label} (${linked.ativo ? 'Ativo' : 'Bloqueado'})`
                                : 'Nenhum usuário vinculado a este funcionário ainda.';
                            })()
                          : 'Salve o funcionário primeiro e clique em "Acesso" na tabela para criar o login.'}
                      </div>
                    </div>
                  </div>
                  {editing && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = editing;
                        setModalOpen(false);
                        openAccessModal(target);
                      }}
                      className={btnSecondaryCls}
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#1565C0]" />
                      Gerenciar Acesso
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[11px] text-slate-600">
                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Dados de acesso e permissões de usuário são restritos a TI, Admin e Gerência.</span>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-[#EEF2F6]">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#232E36] cursor-pointer">
              <input
                type="checkbox"
                checked={form.ativo}
                onChange={(e) => setForm((p) => ({ ...p, ativo: e.target.checked }))}
                className="accent-emerald-600"
              />
              Cadastro ativo
            </label>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={btnPrimaryCls}>
                {saving ? 'Salvando...' : editing ? 'Salvar alterações' : `Cadastrar ${cfg.singular}`}
              </button>
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Modal de Acesso ao Sistema (Exclusivo TI / Admin / Gerência) */}
      <ModalShell
        open={Boolean(accessFunc)}
        title={accessLinkedUser ? `Acesso & Permissões — ${accessFunc?.nome ?? ''}` : `Criar Usuário do Sistema — ${accessFunc?.nome ?? ''}`}
        subtitle="Cadastro → Funcionários · Exclusivo TI, Administrador e Gerência"
        onClose={() => !accSaving && setAccessFunc(null)}
        maxWidth="max-w-3xl"
      >
        {accessFunc && (
          <form onSubmit={(e) => void handleSaveAccess(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded p-2.5">
              <Field
                label="Usuário (login) ou E-mail"
                required={!accessLinkedUser}
                hint={!accessLinkedUser && accLogin.trim() ? `Acesso: ${resolveLoginEmail(accLogin)}` : undefined}
              >
                <input
                  value={accLogin}
                  readOnly={Boolean(accessLinkedUser)}
                  onChange={(e) => setAccLogin(e.target.value)}
                  placeholder="nome.sobrenome"
                  className={`${inputCls} font-mono ${accessLinkedUser ? 'bg-slate-100 text-slate-600' : ''}`}
                />
              </Field>

              {!accessLinkedUser ? (
                <Field label="Senha inicial" required hint="Mínimo 6 caracteres">
                  <div className="relative">
                    <input
                      type={showAccPassword ? 'text' : 'password'}
                      value={accPassword}
                      onChange={(e) => setAccPassword(e.target.value)}
                      placeholder="••••••"
                      autoComplete="new-password"
                      className={`${inputCls} pr-8`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 cursor-pointer"
                    >
                      {showAccPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </Field>
              ) : (
                <Field label="Status do acesso">
                  <button
                    type="button"
                    disabled={accessLinkedUser.authUid === currentAuthUid}
                    onClick={() => setAccAtivo((v) => !v)}
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-bold border rounded-[2px] cursor-pointer disabled:opacity-60 ${
                      accAtivo
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-red-50 text-red-800 border-red-300'
                    }`}
                  >
                    {accAtivo ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                    {accAtivo ? 'Acesso Ativo' : 'Acesso Bloqueado'}
                  </button>
                </Field>
              )}

              <Field label="Cargo base (permissões padrão)">
                <select
                  value={accCargo}
                  disabled={Boolean(accessLinkedUser && accessLinkedUser.cargo === 'admin' && !isAdminOrOwner)}
                  onChange={(e) => {
                    const next = e.target.value as AppUserRole;
                    setAccCargo(next);
                  }}
                  className={inputCls}
                >
                  {availableRolesForEditor.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label} ({ROLE_META[r].defaultScreens.length} telas)
                    </option>
                  ))}
                  {accessLinkedUser && !availableRolesForEditor.includes(accessLinkedUser.cargo) && (
                    <option value={accessLinkedUser.cargo}>{ROLE_META[accessLinkedUser.cargo].label}</option>
                  )}
                </select>
              </Field>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#173049]">
                Telas efetivas:{' '}
                <strong className="font-mono text-[#1565C0]">
                  {getEffectiveScreens({ cargo: accCargo, permissoesExtras: accExtras, permissoesBloqueadas: accBlocked }, false).length}
                  /{ALL_SCREEN_CODES.length}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const roleSet = new Set(ROLE_META[accCargo].defaultScreens);
                    setAccBlocked([]);
                    setAccExtras(ALL_SCREEN_CODES.filter((c) => !roleSet.has(c)));
                  }}
                  className={`${btnSecondaryCls} px-2 py-1 text-[10px]`}
                >
                  Liberar todas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccExtras([]);
                    setAccBlocked([]);
                  }}
                  className={`${btnSecondaryCls} px-2 py-1 text-[10px]`}
                >
                  <RotateCcw className="w-3 h-3" />
                  Padrão do cargo
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-[42vh] overflow-y-auto brudam-scroll pr-1">
              {SCREEN_MODULES.map((mod) => {
                const modScreens = SCREENS.filter((s) => s.module === mod);
                if (modScreens.length === 0) return null;
                return (
                  <div key={mod} className="bg-white border border-[#C3D3E6] rounded-[2px] overflow-hidden">
                    <div className="px-2.5 py-1 bg-[#DCE6F2] border-b border-[#B8CBE0] text-[10px] font-bold text-[#173049]">
                      {mod}
                    </div>
                    <div className="p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                      {modScreens.map((screen) => {
                        const state = getScreenPermissionState(accCargo, accExtras, accBlocked, screen.code);
                        const styleMap = {
                          role: 'bg-[#E8F1FC] border-[#7EA5D1] text-[#0F2438]',
                          extra: 'bg-emerald-50 border-emerald-500 text-emerald-950',
                          blocked: 'bg-red-50 border-red-300 text-red-900',
                          none: 'bg-slate-50 border-slate-300 text-slate-500',
                        };
                        const badgeMap = {
                          role: 'Padrão',
                          extra: '+Extra',
                          blocked: '-Bloq.',
                          none: 'Sem acesso',
                        };
                        return (
                          <button
                            key={screen.code}
                            type="button"
                            onClick={() => toggleAccScreenPermission(screen.code)}
                            className={`text-left px-2 py-1 rounded-[2px] border cursor-pointer flex items-center justify-between gap-1 text-[10px] ${styleMap[state]}`}
                          >
                            <span className={`font-bold truncate ${state === 'blocked' ? 'line-through' : ''}`}>
                              <span className="font-mono text-[#F26522] mr-1">#{screen.code}</span>
                              {screen.shortLabel}
                            </span>
                            <span className="text-[9px] font-bold shrink-0">{badgeMap[state]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {accError && (
              <div className="bg-red-50 border border-red-300 rounded-[2px] px-3 py-2 text-[11px] font-semibold text-red-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {accError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#CBD5E1]">
              <button
                type="button"
                disabled={accSaving}
                onClick={() => setAccessFunc(null)}
                className={btnSecondaryCls}
              >
                Cancelar
              </button>
              <button type="submit" disabled={accSaving} className={btnPrimaryCls}>
                {accessLinkedUser ? <Save className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                {accSaving ? 'Salvando...' : accessLinkedUser ? 'Salvar acesso e permissões' : 'Criar usuário e vincular'}
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Modal: Ficha completa do registro */}
      <ModalShell
        open={Boolean(detailItem)}
        title={`Ficha — ${detailItem?.nome ?? ''}`}
        onClose={() => setDetailItem(null)}
        maxWidth="max-w-xl"
      >
        {detailItem && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Código / Sigla</div>
                <div className="font-mono font-bold text-[#0B4F9C]">{detailItem.codigo || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Status</div>
                <div className={`font-bold ${detailItem.ativo ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {cfg.showStatusSelect && detailItem.statusLabel ? detailItem.statusLabel : detailItem.ativo ? 'Ativo' : 'Inativo'}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-[10px] font-semibold uppercase text-slate-500">{cfg.nameLabel}</div>
                <div className="font-bold text-[#0F2438] text-sm">{detailItem.nome}</div>
                {detailItem.nomeFantasia && <div className="text-slate-500">{detailItem.nomeFantasia}</div>}
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">{cfg.docColLabel}</div>
                <div className="font-mono text-slate-800">{detailItem.documento || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">{cfg.subtipoLabel}</div>
                <div className="text-slate-800">{detailItem.subtipo || '—'}</div>
              </div>
              {detailItem.ie && (
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">{cfg.ieLabel || 'IE / RG'}</div>
                  <div className="font-mono text-slate-800">{detailItem.ie}</div>
                </div>
              )}
              {detailItem.setor && (
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">{cfg.showFilialSelect ? 'Filial vinculada' : cfg.setorLabel || 'Setor'}</div>
                  <div className="text-slate-800">{detailItem.setor}</div>
                </div>
              )}
              {detailItem.contato && (
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">{cfg.contatoLabel || 'Contato'}</div>
                  <div className="text-slate-800">{detailItem.contato}</div>
                </div>
              )}
              {detailItem.telefone && (
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Telefone</div>
                  <div className="font-mono text-slate-800">{detailItem.telefone}</div>
                </div>
              )}
              {detailItem.email && (
                <div className="col-span-2">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">E-mail</div>
                  <div className="text-slate-800">{detailItem.email}</div>
                </div>
              )}
              {cfg.showFleetSpecs && (
                <div className="col-span-2 grid grid-cols-3 gap-2 pt-2 border-t border-[#E2E8F0]">
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Eixos</div>
                    <div className="font-mono font-bold">{detailItem.eixos || 0}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Capacidade (kg)</div>
                    <div className="font-mono font-bold">{detailItem.capacidadeKg ? formatKg(detailItem.capacidadeKg) : '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Volume (m³)</div>
                    <div className="font-mono font-bold">{detailItem.capacidadeM3 || '—'}</div>
                  </div>
                </div>
              )}
              {cfg.showAddress && (detailItem.endereco || detailItem.cidade) && (
                <div className="col-span-2 pt-2 border-t border-[#E2E8F0]">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Endereço</div>
                  <div className="text-slate-800">
                    {[detailItem.endereco, detailItem.bairro].filter(Boolean).join(' - ')}
                    {detailItem.cidade ? ` · ${detailItem.cidade}${detailItem.uf ? ` / ${detailItem.uf}` : ''}` : ''}
                    {detailItem.cep ? ` · CEP ${detailItem.cep}` : ''}
                  </div>
                </div>
              )}
              {detailItem.referencia && (
                <div className="col-span-2">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">{cfg.refLabel || 'Referência'}</div>
                  <div className="text-slate-800">{detailItem.referencia}</div>
                </div>
              )}
              {detailItem.observacoes && (
                <div className="col-span-2">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Observações</div>
                  <div className="text-slate-700 whitespace-pre-wrap">{detailItem.observacoes}</div>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EEF2F6]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailItem;
                    setDetailItem(null);
                    openEdit(target);
                  }}
                  className={btnPrimaryCls}
                >
                  <Edit3 className="w-3.5 h-3.5" /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(detailItem)}
                  className={btnSecondaryCls}
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicar
                </button>
              </div>
              <button type="button" onClick={() => setDetailItem(null)} className={btnSecondaryCls}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}
