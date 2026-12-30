import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  saveCanhotoPreviewLocal,
  saveSignaturePreviewLocal,
  getCanhotoPreviewLocal,
  getSignaturePreviewLocal,
} from './tmsUtils';
import { Minuta, MinutaEvento, MinutaStatus, Workspace } from './types';

export type WorkspaceKvNamespace =
  | 'cotacao_meta'
  | 'metas_filial'
  | 'preventive_plans'
  | 'viagem_meta'
  | 'viagem_extras'
  | 'fluxo_saldo'
  | 'cargos'
  | 'rh_ponto'
  | 'volume_logs'
  | 'fiscal_lotes'
  | 'ocorrencia_meta'
  | 'comercial_extras'
  | 'frota_extras'
  | 'sistema_config'
  | 'public_tracking_tokens';

const MAX_KV_CHARS = 690000;
const MAX_POD_CHARS = 440000;

function readLocalRaw(key?: string): string | null {
  if (!key) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocalRaw(key: string | undefined, value: string): void {
  if (!key) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage quota errors
  }
}

export async function saveWorkspaceKv<T>(
  ownerId: string,
  namespace: WorkspaceKvNamespace,
  value: T,
  localCacheKey?: string,
): Promise<boolean> {
  if (!ownerId) return false;
  const payloadJson = JSON.stringify(value);
  writeLocalRaw(localCacheKey, payloadJson);
  if (payloadJson.length > MAX_KV_CHARS) {
    console.warn(`WorkspaceKv ${namespace} excedeu o limite seguro (${payloadJson.length} chars).`);
    return false;
  }
  const path = `workspaces/${ownerId}/kv/${namespace}`;
  const ref = doc(db, 'workspaces', ownerId, 'kv', namespace);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        payloadJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId,
        namespace,
        payloadJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // handled & logged
    }
    return false;
  }
}

export async function loadWorkspaceKv<T>(
  ownerId: string,
  namespace: WorkspaceKvNamespace,
  fallback: T,
  localCacheKey?: string,
): Promise<T> {
  if (!ownerId) return fallback;
  const path = `workspaces/${ownerId}/kv/${namespace}`;
  const ref = doc(db, 'workspaces', ownerId, 'kv', namespace);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const raw = snap.data()?.payloadJson as string | undefined;
      if (raw) {
        writeLocalRaw(localCacheKey, raw);
        return JSON.parse(raw) as T;
      }
      return fallback;
    }
    // One-time auto-migration from localStorage to Firestore
    const localRaw = readLocalRaw(localCacheKey);
    if (localRaw) {
      const parsed = JSON.parse(localRaw) as T;
      await saveWorkspaceKv(ownerId, namespace, parsed, localCacheKey);
      return parsed;
    }
    return fallback;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, path);
    } catch {
      // handled & logged
    }
    const localRaw = readLocalRaw(localCacheKey);
    if (localRaw) {
      try {
        return JSON.parse(localRaw) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

// ---- Cloud POD Photos & Signatures ----

function compressImageDataUrl(dataUrl: string, maxChars = MAX_POD_CHARS): Promise<string> {
  if (dataUrl.length <= maxChars) return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1024;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, maxChars));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      let out = canvas.toDataURL('image/jpeg', 0.72);
      if (out.length > maxChars) {
        out = canvas.toDataURL('image/jpeg', 0.52);
      }
      resolve(out);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export type PodProofKind = 'photo' | 'signature';

export async function savePodProofCloud(
  ownerId: string,
  minutaId: string,
  kind: PodProofKind,
  rawDataUrl: string,
  fileName?: string,
): Promise<boolean> {
  if (!ownerId || !minutaId || !rawDataUrl) return false;
  if (kind === 'photo') saveCanhotoPreviewLocal(minutaId, rawDataUrl);
  else saveSignaturePreviewLocal(minutaId, rawDataUrl);

  let dataUrl = rawDataUrl;
  if (dataUrl.length > MAX_POD_CHARS) {
    dataUrl = await compressImageDataUrl(rawDataUrl, MAX_POD_CHARS);
    if (kind === 'photo') saveCanhotoPreviewLocal(minutaId, dataUrl);
    else saveSignaturePreviewLocal(minutaId, dataUrl);
  }

  if (
    !dataUrl.startsWith('data:image/png;base64,') &&
    !dataUrl.startsWith('data:image/jpeg;base64,') &&
    !dataUrl.startsWith('data:image/jpg;base64,') &&
    !dataUrl.startsWith('data:image/webp;base64,')
  ) {
    return false;
  }
  if (dataUrl.length > 450000) return false;

  const proofId = `${minutaId}_${kind}`;
  const path = `workspaces/${ownerId}/pod/${proofId}`;
  const ref = doc(db, 'workspaces', ownerId, 'pod', proofId);
  const safeFile = (fileName || '').slice(0, 140);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        dataUrl,
        ...(safeFile ? { fileName: safeFile } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId,
        minutaId,
        kind,
        dataUrl,
        ...(safeFile ? { fileName: safeFile } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // handled & logged
    }
    return false;
  }
}

export async function loadPodProofCloud(
  ownerId: string,
  minutaId: string,
  kind: PodProofKind,
): Promise<string | null> {
  const local = kind === 'photo' ? getCanhotoPreviewLocal(minutaId) : getSignaturePreviewLocal(minutaId);
  if (!ownerId || !minutaId) return local;

  const proofId = `${minutaId}_${kind}`;
  const path = `workspaces/${ownerId}/pod/${proofId}`;
  const ref = doc(db, 'workspaces', ownerId, 'pod', proofId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const url = snap.data()?.dataUrl as string | undefined;
      if (url) {
        if (kind === 'photo') saveCanhotoPreviewLocal(minutaId, url);
        else saveSignaturePreviewLocal(minutaId, url);
        return url;
      }
    }
    // Migrate local-only proof to cloud automatically once
    if (local) {
      void savePodProofCloud(ownerId, minutaId, kind, local);
    }
    return local;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, path);
    } catch {
      // handled & logged
    }
    return local;
  }
}

// ---- Live Public Tracking (PII-free token-based snapshots) ----

export interface LivePublicTrackingPayload {
  empresa: string;
  numero: string;
  status: MinutaStatus;
  origem: string;
  destino: string;
  nfeFinal: string;
  volumes: number;
  pesoKg: number;
  previsaoEntrega: string;
  dataEntrega?: string;
  recebedorPrimeiroNome?: string;
  eventos: Array<{
    codigo: string;
    titulo: string;
    local?: string;
    dataHora?: string;
  }>;
  geradoEm: string;
}

function generateSecureToken(length = 22): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  window.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export async function getOrCreateTrackingToken(ownerId: string, minutaId: string): Promise<string> {
  const cacheKey = `tms_public_tracking_tokens_${ownerId}`;
  const map = await loadWorkspaceKv<Record<string, string>>(
    ownerId,
    'public_tracking_tokens',
    {},
    cacheKey,
  );
  if (map[minutaId] && map[minutaId].length >= 12) {
    return map[minutaId];
  }
  const token = generateSecureToken(22);
  const next = { ...map, [minutaId]: token };
  await saveWorkspaceKv(ownerId, 'public_tracking_tokens', next, cacheKey);
  return token;
}

export async function publishLivePublicTracking(
  ownerId: string,
  minuta: Minuta,
  eventos: MinutaEvento[],
  workspace?: Workspace | null,
): Promise<string | null> {
  if (!ownerId || !minuta.id) return null;
  try {
    const token = await getOrCreateTrackingToken(ownerId, minuta.id);
    const nfeDigits = (minuta.numeroNfe || '').replace(/\D/g, '');
    const nfeFinal = (nfeDigits.length >= 6 ? nfeDigits.slice(-9) : minuta.numeroNfe || '—').slice(0, 44);
    const recebedorPrimeiroNome = minuta.recebedorNome
      ? minuta.recebedorNome.trim().split(/\s+/)[0].slice(0, 60)
      : '';
    const compactEventos = eventos.slice(0, 20).map((ev) => ({
      codigo: String(ev.codigo || '').slice(0, 20),
      titulo: String(ev.titulo || '').slice(0, 120),
      local: ev.local ? String(ev.local).slice(0, 90) : undefined,
      dataHora: ev.createdAt?.toMillis
        ? new Date(ev.createdAt.toMillis()).toLocaleString('pt-BR')
        : undefined,
    }));
    const eventosJson = JSON.stringify(compactEventos).slice(0, 19900);
    const geradoEm = new Date().toLocaleString('pt-BR').slice(0, 40);

    const ref = doc(db, 'public_tracking', token);
    const payload = {
      empresa: (workspace?.companyName || 'Transportadora').slice(0, 120),
      numero: (minuta.numero || '—').slice(0, 30),
      status: minuta.status,
      origem: (minuta.origem || '—').slice(0, 90),
      destino: (minuta.destino || '—').slice(0, 90),
      nfeFinal,
      volumes: Math.max(0, Math.min(100000, Number(minuta.volumes) || 0)),
      pesoKg: Math.max(0, Math.min(500000, Number(minuta.pesoKg) || 0)),
      previsaoEntrega: (minuta.previsaoEntrega || '').slice(0, 30),
      dataEntrega: (minuta.dataEntrega || '').slice(0, 30),
      recebedorPrimeiroNome,
      eventosJson,
      geradoEm,
      updatedAt: serverTimestamp(),
    };

    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ownerId,
        trackingToken: token,
        minutaId: minuta.id,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return token;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, 'public_tracking');
    } catch {
      // handled & logged
    }
    return null;
  }
}

export async function syncLiveTrackingIfPublished(
  ownerId: string,
  minuta: Minuta,
  eventos: MinutaEvento[],
  workspace?: Workspace | null,
): Promise<void> {
  if (!ownerId || !minuta.id) return;
  try {
    const cacheKey = `tms_public_tracking_tokens_${ownerId}`;
    const localRaw = readLocalRaw(cacheKey);
    const map = localRaw ? (JSON.parse(localRaw) as Record<string, string>) : {};
    if (!map[minuta.id]) return;
    await publishLivePublicTracking(ownerId, minuta, eventos, workspace);
  } catch {
    // ignore background sync failures
  }
}

export function subscribePublicTracking(
  token: string,
  onData: (snapshot: LivePublicTrackingPayload | null) => void,
  onError?: () => void,
): Unsubscribe {
  const ref = doc(db, 'public_tracking', token);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      let eventos: LivePublicTrackingPayload['eventos'] = [];
      try {
        const parsed = d.eventosJson ? JSON.parse(String(d.eventosJson)) : [];
        eventos = Array.isArray(parsed)
          ? parsed.slice(0, 20).map((ev) => {
              const obj = (ev && typeof ev === 'object' ? ev : {}) as Record<string, unknown>;
              return {
                codigo: typeof obj.codigo === 'string' ? obj.codigo.slice(0, 20) : '',
                titulo: typeof obj.titulo === 'string' ? obj.titulo.slice(0, 120) : '',
                local: typeof obj.local === 'string' ? obj.local.slice(0, 90) : undefined,
                dataHora: typeof obj.dataHora === 'string' ? obj.dataHora.slice(0, 40) : undefined,
              };
            })
          : [];
      } catch {
        eventos = [];
      }
      const allowedStatuses: MinutaStatus[] = [
        'emitida',
        'em_transito',
        'saiu_entrega',
        'entregue',
        'ocorrencia',
        'cancelada',
      ];
      const safeStatus: MinutaStatus = allowedStatuses.includes(d.status as MinutaStatus)
        ? (d.status as MinutaStatus)
        : 'emitida';
      onData({
        empresa: String(d.empresa || 'Transportadora').slice(0, 120),
        numero: String(d.numero || '—').slice(0, 30),
        status: safeStatus,
        origem: String(d.origem || '—').slice(0, 90),
        destino: String(d.destino || '—').slice(0, 90),
        nfeFinal: String(d.nfeFinal || '—').slice(0, 44),
        volumes: Math.max(0, Math.min(100000, Number(d.volumes || 0))),
        pesoKg: Math.max(0, Math.min(500000, Number(d.pesoKg || 0))),
        previsaoEntrega: String(d.previsaoEntrega || '').slice(0, 30),
        dataEntrega: d.dataEntrega ? String(d.dataEntrega).slice(0, 30) : undefined,
        recebedorPrimeiroNome: d.recebedorPrimeiroNome
          ? String(d.recebedorPrimeiroNome).slice(0, 60)
          : undefined,
        eventos,
        geradoEm: String(d.geradoEm || '').slice(0, 40),
      });
    },
    (err) => {
      console.error('Erro ao escutar rastreamento público:', err);
      onError?.();
    },
  );
}
