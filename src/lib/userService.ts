import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  createAuthUserWithSecondaryApp,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { resolveLoginEmail, sanitizeUsername } from './permissions';
import { clampNum, clampStr, generateDocId } from './tmsUtils';
import {
  AppUser,
  AppUserRole,
  ClientPortalUser,
  ScreenCode,
  UserGroup,
} from './types';

export interface AppUserProfileExtra {
  primeiroNome?: string;
  dataNascimento?: string;
  celular?: string;
  unidadePrincipal?: string;
  grupoNome?: string;
  tiposAcesso?: string;
  ipsPermitidos?: string;
  sessaoExpiraMin?: number;
  validadeSenhaDias?: number;
  vigencia?: string;
  controleHorario?: string;
  trocarSenhaPrimeiroAcesso?: boolean;
}

export async function getMyAppUserProfile(authUid: string): Promise<AppUser | null> {
  const path = `app_users/${authUid}`;
  try {
    const snap = await getDoc(doc(db, 'app_users', authUid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() } as AppUser;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listWorkspaceUsers(workspaceOwnerId: string): Promise<AppUser[]> {
  const path = 'app_users';
  try {
    const q = query(
      collection(db, 'app_users'),
      where('workspaceOwnerId', '==', workspaceOwnerId),
      limit(100),
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AppUser);
    return list.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createWorkspaceUserAccount(
  params: {
    workspaceOwnerId: string;
    nome: string;
    loginIdentifier: string;
    password: string;
    cargo: AppUserRole;
    permissoesExtras?: ScreenCode[];
    permissoesBloqueadas?: ScreenCode[];
  } & AppUserProfileExtra,
): Promise<AppUser> {
  const email = resolveLoginEmail(params.loginIdentifier);
  if (!email) {
    throw new Error('Informe um nome de usuário ou e-mail válido.');
  }
  const usernameBase = params.loginIdentifier.includes('@')
    ? params.loginIdentifier.trim().toLowerCase()
    : sanitizeUsername(params.loginIdentifier);
  const username = clampStr(usernameBase || email.split('@')[0], 60);
  if (username.length < 3) {
    throw new Error('O usuário deve ter pelo menos 3 caracteres.');
  }
  if (params.password.length < 6) {
    throw new Error('A senha deve ter pelo menos 6 caracteres.');
  }

  // Cria primeiro no Firebase Auth sem deslogar o admin
  const newAuthUid = await createAuthUserWithSecondaryApp(email, params.password);

  const path = `app_users/${newAuthUid}`;
  const extras = Array.from(new Set(params.permissoesExtras ?? [])).slice(0, 30);
  const blocked = Array.from(new Set(params.permissoesBloqueadas ?? [])).slice(0, 30);

  const optionalPayload: AppUserProfileExtra = {};
  if (params.primeiroNome !== undefined) optionalPayload.primeiroNome = clampStr(params.primeiroNome, 60);
  if (params.dataNascimento !== undefined) optionalPayload.dataNascimento = clampStr(params.dataNascimento, 20);
  if (params.celular !== undefined) optionalPayload.celular = clampStr(params.celular, 30);
  if (params.unidadePrincipal !== undefined) optionalPayload.unidadePrincipal = clampStr(params.unidadePrincipal, 60);
  if (params.grupoNome !== undefined) optionalPayload.grupoNome = clampStr(params.grupoNome, 60);
  if (params.tiposAcesso !== undefined) optionalPayload.tiposAcesso = clampStr(params.tiposAcesso, 120);
  if (params.ipsPermitidos !== undefined) optionalPayload.ipsPermitidos = clampStr(params.ipsPermitidos, 200);
  if (params.sessaoExpiraMin !== undefined) optionalPayload.sessaoExpiraMin = Math.round(clampNum(String(params.sessaoExpiraMin), 10080));
  if (params.validadeSenhaDias !== undefined) optionalPayload.validadeSenhaDias = Math.round(clampNum(String(params.validadeSenhaDias), 3650));
  if (params.vigencia !== undefined) optionalPayload.vigencia = clampStr(params.vigencia, 20);
  if (params.controleHorario !== undefined) optionalPayload.controleHorario = clampStr(params.controleHorario, 80);
  if (params.trocarSenhaPrimeiroAcesso !== undefined) optionalPayload.trocarSenhaPrimeiroAcesso = Boolean(params.trocarSenhaPrimeiroAcesso);

  try {
    await setDoc(doc(db, 'app_users', newAuthUid), {
      ownerId: params.workspaceOwnerId,
      workspaceOwnerId: params.workspaceOwnerId,
      authUid: newAuthUid,
      nome: clampStr(params.nome, 120),
      username,
      email: clampStr(email, 120),
      cargo: params.cargo,
      permissoesExtras: extras,
      permissoesBloqueadas: blocked,
      ativo: true,
      ...optionalPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    id: newAuthUid,
    ownerId: params.workspaceOwnerId,
    workspaceOwnerId: params.workspaceOwnerId,
    authUid: newAuthUid,
    nome: clampStr(params.nome, 120),
    username,
    email: clampStr(email, 120),
    cargo: params.cargo,
    permissoesExtras: extras,
    permissoesBloqueadas: blocked,
    ativo: true,
    ...optionalPayload,
  };
}

export async function updateWorkspaceUser(
  userId: string,
  patch: Partial<
    Pick<AppUser, 'nome' | 'cargo' | 'permissoesExtras' | 'permissoesBloqueadas' | 'ativo'> &
      AppUserProfileExtra
  >,
): Promise<void> {
  const path = `app_users/${userId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.nome !== undefined) payload.nome = clampStr(patch.nome, 120);
  if (patch.cargo !== undefined) payload.cargo = patch.cargo;
  if (patch.permissoesExtras !== undefined) {
    payload.permissoesExtras = Array.from(new Set(patch.permissoesExtras)).slice(0, 30);
  }
  if (patch.permissoesBloqueadas !== undefined) {
    payload.permissoesBloqueadas = Array.from(new Set(patch.permissoesBloqueadas)).slice(0, 30);
  }
  if (patch.ativo !== undefined) payload.ativo = patch.ativo;
  if (patch.primeiroNome !== undefined) payload.primeiroNome = clampStr(patch.primeiroNome, 60);
  if (patch.dataNascimento !== undefined) payload.dataNascimento = clampStr(patch.dataNascimento, 20);
  if (patch.celular !== undefined) payload.celular = clampStr(patch.celular, 30);
  if (patch.unidadePrincipal !== undefined) payload.unidadePrincipal = clampStr(patch.unidadePrincipal, 60);
  if (patch.grupoNome !== undefined) payload.grupoNome = clampStr(patch.grupoNome, 60);
  if (patch.tiposAcesso !== undefined) payload.tiposAcesso = clampStr(patch.tiposAcesso, 120);
  if (patch.ipsPermitidos !== undefined) payload.ipsPermitidos = clampStr(patch.ipsPermitidos, 200);
  if (patch.sessaoExpiraMin !== undefined) payload.sessaoExpiraMin = Math.round(clampNum(String(patch.sessaoExpiraMin), 10080));
  if (patch.validadeSenhaDias !== undefined) payload.validadeSenhaDias = Math.round(clampNum(String(patch.validadeSenhaDias), 3650));
  if (patch.vigencia !== undefined) payload.vigencia = clampStr(patch.vigencia, 20);
  if (patch.controleHorario !== undefined) payload.controleHorario = clampStr(patch.controleHorario, 80);
  if (patch.trocarSenhaPrimeiroAcesso !== undefined) payload.trocarSenhaPrimeiroAcesso = Boolean(patch.trocarSenhaPrimeiroAcesso);

  try {
    await updateDoc(doc(db, 'app_users', userId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteWorkspaceUser(userId: string): Promise<void> {
  const path = `app_users/${userId}`;
  try {
    await deleteDoc(doc(db, 'app_users', userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---- User Groups (253 / 254) ----
export async function listUserGroups(workspaceOwnerId: string): Promise<UserGroup[]> {
  const path = 'user_groups';
  try {
    const q = query(
      collection(db, 'user_groups'),
      where('ownerId', '==', workspaceOwnerId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as UserGroup)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createUserGroup(
  workspaceOwnerId: string,
  input: Omit<UserGroup, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<UserGroup> {
  const id = generateDocId('GRP');
  const path = `user_groups/${id}`;
  const docData = {
    ownerId: workspaceOwnerId,
    nome: clampStr(input.nome, 60),
    descricao: clampStr(input.descricao ?? '', 200),
    cargoBase: input.cargoBase,
    horarioInicio: clampStr(input.horarioInicio ?? '08:00', 10),
    horarioFim: clampStr(input.horarioFim ?? '18:00', 10),
    ativo: Boolean(input.ativo),
  };
  try {
    await setDoc(doc(db, 'user_groups', id), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { id, ...docData };
}

export async function deleteUserGroup(id: string): Promise<void> {
  const path = `user_groups/${id}`;
  try {
    await deleteDoc(doc(db, 'user_groups', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---- Client Portal Users (aba Clientes em Sistema) ----
export async function listClientPortalUsers(
  workspaceOwnerId: string,
): Promise<ClientPortalUser[]> {
  const path = 'client_portal_users';
  try {
    const q = query(
      collection(db, 'client_portal_users'),
      where('ownerId', '==', workspaceOwnerId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as ClientPortalUser)
      .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, 'pt-BR'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createClientPortalUser(
  workspaceOwnerId: string,
  input: Omit<ClientPortalUser, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<ClientPortalUser> {
  const id = generateDocId('CPU');
  const path = `client_portal_users/${id}`;
  const docData = {
    ownerId: workspaceOwnerId,
    nomeCompleto: clampStr(input.nomeCompleto, 120),
    email: clampStr(input.email, 120),
    clienteId: clampStr(input.clienteId ?? '', 128),
    clienteNome: clampStr(input.clienteNome, 140),
    login: clampStr(input.login, 60),
    validade: clampStr(input.validade ?? '', 20),
    ativo: Boolean(input.ativo),
    visRemetente: Boolean(input.visRemetente),
    visDestinatario: Boolean(input.visDestinatario),
    visTomador: Boolean(input.visTomador),
    visControlador: Boolean(input.visControlador),
    permAnaliseFaturamento: Boolean(input.permAnaliseFaturamento),
    permGraficoNegocio: Boolean(input.permGraficoNegocio),
    permPerformanceEntrega: Boolean(input.permPerformanceEntrega),
    permVisualizaTabela: Boolean(input.permVisualizaTabela),
    permEstoque: Boolean(input.permEstoque),
    permEmitirCotacao: Boolean(input.permEmitirCotacao),
    permVisualizaCotacoes: Boolean(input.permVisualizaCotacoes),
    permEmiteColeta: Boolean(input.permEmiteColeta),
    permVisualizaColetasEmitidas: Boolean(input.permVisualizaColetasEmitidas),
    permVisualizaObsMinuta: Boolean(input.permVisualizaObsMinuta),
    permVisualizaAnexos: Boolean(input.permVisualizaAnexos),
    permDownloadXmlCte: Boolean(input.permDownloadXmlCte),
    permImprimirDacte: Boolean(input.permImprimirDacte),
  };
  try {
    await setDoc(doc(db, 'client_portal_users', id), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return { id, ...docData };
}

export async function updateClientPortalUser(
  id: string,
  patch: Omit<ClientPortalUser, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `client_portal_users/${id}`;
  try {
    await updateDoc(doc(db, 'client_portal_users', id), {
      nomeCompleto: clampStr(patch.nomeCompleto, 120),
      email: clampStr(patch.email, 120),
      clienteId: clampStr(patch.clienteId ?? '', 128),
      clienteNome: clampStr(patch.clienteNome, 140),
      login: clampStr(patch.login, 60),
      validade: clampStr(patch.validade ?? '', 20),
      ativo: Boolean(patch.ativo),
      visRemetente: Boolean(patch.visRemetente),
      visDestinatario: Boolean(patch.visDestinatario),
      visTomador: Boolean(patch.visTomador),
      visControlador: Boolean(patch.visControlador),
      permAnaliseFaturamento: Boolean(patch.permAnaliseFaturamento),
      permGraficoNegocio: Boolean(patch.permGraficoNegocio),
      permPerformanceEntrega: Boolean(patch.permPerformanceEntrega),
      permVisualizaTabela: Boolean(patch.permVisualizaTabela),
      permEstoque: Boolean(patch.permEstoque),
      permEmitirCotacao: Boolean(patch.permEmitirCotacao),
      permVisualizaCotacoes: Boolean(patch.permVisualizaCotacoes),
      permEmiteColeta: Boolean(patch.permEmiteColeta),
      permVisualizaColetasEmitidas: Boolean(patch.permVisualizaColetasEmitidas),
      permVisualizaObsMinuta: Boolean(patch.permVisualizaObsMinuta),
      permVisualizaAnexos: Boolean(patch.permVisualizaAnexos),
      permDownloadXmlCte: Boolean(patch.permDownloadXmlCte),
      permImprimirDacte: Boolean(patch.permImprimirDacte),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteClientPortalUser(id: string): Promise<void> {
  const path = `client_portal_users/${id}`;
  try {
    await deleteDoc(doc(db, 'client_portal_users', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
