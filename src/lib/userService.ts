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
import { clampStr } from './tmsUtils';
import { AppUser, AppUserRole, ScreenCode } from './types';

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

export async function createWorkspaceUserAccount(params: {
  workspaceOwnerId: string;
  nome: string;
  loginIdentifier: string;
  password: string;
  cargo: AppUserRole;
  permissoesExtras?: ScreenCode[];
  permissoesBloqueadas?: ScreenCode[];
}): Promise<AppUser> {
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
  };
}

export async function updateWorkspaceUser(
  userId: string,
  patch: Partial<
    Pick<AppUser, 'nome' | 'cargo' | 'permissoesExtras' | 'permissoesBloqueadas' | 'ativo'>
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
