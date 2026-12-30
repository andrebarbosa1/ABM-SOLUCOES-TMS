import { Minuta, MinutaEvento, MinutaStatus, Workspace } from './types';

export interface PublicTrackingSnapshot {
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

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string | null {
  try {
    const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function buildPublicTrackingSnapshot(
  minuta: Minuta,
  eventos: MinutaEvento[],
  workspace?: Workspace | null,
): PublicTrackingSnapshot {
  const nfeDigits = (minuta.numeroNfe || '').replace(/\D/g, '');
  const nfeFinal = nfeDigits.length >= 6 ? nfeDigits.slice(-9) : minuta.numeroNfe || '—';
  const recebedorPrimeiroNome = minuta.recebedorNome
    ? minuta.recebedorNome.trim().split(/\s+/)[0]
    : undefined;

  return {
    empresa: workspace?.companyName || 'Transportadora',
    numero: minuta.numero,
    status: minuta.status,
    origem: minuta.origem,
    destino: minuta.destino,
    nfeFinal,
    volumes: minuta.volumes,
    pesoKg: minuta.pesoKg,
    previsaoEntrega: minuta.previsaoEntrega,
    dataEntrega: minuta.dataEntrega,
    recebedorPrimeiroNome,
    eventos: eventos.slice(0, 12).map((ev) => ({
      codigo: ev.codigo,
      titulo: ev.titulo,
      local: ev.local,
      dataHora: ev.createdAt?.toMillis ? new Date(ev.createdAt.toMillis()).toLocaleString('pt-BR') : undefined,
    })),
    geradoEm: new Date().toLocaleString('pt-BR'),
  };
}

export function buildPublicTrackingUrl(snapshot: PublicTrackingSnapshot): string {
  const encoded = toBase64Url(JSON.stringify(snapshot));
  return `${window.location.origin}${window.location.pathname}#rastreio=${encoded}`;
}

export function buildLivePublicTrackingUrl(token: string): string {
  return `${window.location.origin}${window.location.pathname}#rastreio=${encodeURIComponent(token)}`;
}

const ALLOWED_STATUSES: ReadonlySet<MinutaStatus> = new Set<MinutaStatus>([
  'emitida',
  'em_transito',
  'saiu_entrega',
  'entregue',
  'ocorrencia',
  'cancelada',
]);

export function parsePublicTrackingTokenFromHash(): string | null {
  const hash = window.location.hash || '';
  if (!hash.includes('rastreio=')) return null;
  const match = hash.match(/rastreio=([A-Za-z0-9\-_]+)/);
  if (!match) return null;
  const raw = match[1];
  // Live Firestore tokens are unguessable alphanumeric identifiers (18..64 chars)
  if (raw.length >= 18 && raw.length <= 64 && !fromBase64Url(raw)?.trim().startsWith('{')) {
    return raw;
  }
  return null;
}

export function parsePublicTrackingHash(): PublicTrackingSnapshot | null {
  const hash = window.location.hash || '';
  if (!hash.includes('rastreio=')) return null;
  const match = hash.match(/rastreio=([A-Za-z0-9\-_]+)/);
  if (!match || match[1].length > 16000) return null;
  const decoded = fromBase64Url(match[1]);
  if (!decoded) return null;
  try {
    const raw = JSON.parse(decoded) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') return null;
    const numero = typeof raw.numero === 'string' ? raw.numero.trim().slice(0, 30) : '';
    const origem = typeof raw.origem === 'string' ? raw.origem.trim().slice(0, 90) : '';
    const destino = typeof raw.destino === 'string' ? raw.destino.trim().slice(0, 90) : '';
    if (!numero || !origem || !destino) return null;
    const statusRaw = typeof raw.status === 'string' ? (raw.status as MinutaStatus) : 'emitida';
    const status: MinutaStatus = ALLOWED_STATUSES.has(statusRaw) ? statusRaw : 'emitida';
    const eventosRaw = Array.isArray(raw.eventos) ? raw.eventos : [];
    const eventos = eventosRaw.slice(0, 20).map((ev) => {
      const obj = (ev && typeof ev === 'object' ? ev : {}) as Record<string, unknown>;
      return {
        codigo: typeof obj.codigo === 'string' ? obj.codigo.slice(0, 20) : '',
        titulo: typeof obj.titulo === 'string' ? obj.titulo.slice(0, 120) : '',
        local: typeof obj.local === 'string' ? obj.local.slice(0, 90) : undefined,
        dataHora: typeof obj.dataHora === 'string' ? obj.dataHora.slice(0, 40) : undefined,
      };
    });
    return {
      empresa: typeof raw.empresa === 'string' ? raw.empresa.slice(0, 120) : 'Transportadora',
      numero,
      status,
      origem,
      destino,
      nfeFinal: typeof raw.nfeFinal === 'string' ? raw.nfeFinal.slice(0, 44) : '—',
      volumes: Math.max(0, Math.min(100000, Number(raw.volumes) || 0)),
      pesoKg: Math.max(0, Math.min(500000, Number(raw.pesoKg) || 0)),
      previsaoEntrega: typeof raw.previsaoEntrega === 'string' ? raw.previsaoEntrega.slice(0, 30) : '',
      dataEntrega: typeof raw.dataEntrega === 'string' ? raw.dataEntrega.slice(0, 30) : undefined,
      recebedorPrimeiroNome:
        typeof raw.recebedorPrimeiroNome === 'string'
          ? raw.recebedorPrimeiroNome.slice(0, 60)
          : undefined,
      eventos,
      geradoEm: typeof raw.geradoEm === 'string' ? raw.geradoEm.slice(0, 40) : '',
    };
  } catch {
    return null;
  }
}
