import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { clampStr } from './tmsUtils';

export interface BrandingConfig {
  nomeEmpresa: string;
  nomeSistema: string;
  subtitulo: string;
  logoUrl: string;
  corPrimaria: string;
}

export const BRANDING_DOC_ID = 'default';
const CACHE_KEY = 'tms_branding_cache_v1';

export const DEFAULT_BRANDING: BrandingConfig = {
  nomeEmpresa: 'ABM Soluções',
  nomeSistema: 'TMS Rodoviário & Aéreo',
  subtitulo: 'Sistema Integrado de Gestão de Transportes',
  logoUrl: '',
  corPrimaria: '#F26522',
};

export const BRAND_COLOR_PRESETS = [
  { label: 'Laranja', value: '#F26522' },
  { label: 'Azul Royal', value: '#1565C0' },
  { label: 'Azul Marinho', value: '#1B3A5C' },
  { label: 'Verde', value: '#0F766E' },
  { label: 'Vermelho', value: '#B91C1C' },
  { label: 'Roxo', value: '#6D28D9' },
  { label: 'Grafite', value: '#334155' },
];

export function sanitizeHexColor(raw: string | undefined, fallback = '#F26522'): string {
  const val = (raw ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val.toUpperCase() : fallback;
}

export function isValidLogoUrl(raw: string | undefined): boolean {
  const val = (raw ?? '').trim();
  if (!val) return true;
  if (val.length > 120_000) return false;
  return (
    val.startsWith('https://') ||
    /^data:image\/(png|jpeg|jpg|webp);base64,/.test(val)
  );
}

export function getBrandInitial(nomeEmpresa: string | undefined): string {
  const cleaned = (nomeEmpresa ?? '').trim();
  const match = cleaned.match(/[A-Za-zÀ-ÿ0-9]/);
  return match ? match[0].toUpperCase() : 'T';
}

export function formatBrandTabTitle(
  branding: Pick<BrandingConfig, 'nomeEmpresa'>,
  suffix: string,
): string {
  const base = (branding.nomeEmpresa || 'TMS').trim();
  const hasTms = /\btms\b/i.test(base);
  const label = hasTms ? base : `${base} TMS`;
  return suffix ? `${label} - ${suffix}` : label;
}

function clampChannel(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = sanitizeHexColor(hex).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((c) => clampChannel(c).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

export function shiftHexColor(hex: string, delta: number): string {
  const [r, g, b] = hexToRgb(hex);
  if (delta >= 0) {
    return rgbToHex(
      r + (255 - r) * delta,
      g + (255 - g) * delta,
      b + (255 - b) * delta,
    );
  }
  const f = 1 + delta;
  return rgbToHex(r * f, g * f, b * f);
}

export function normalizeBranding(raw?: Partial<BrandingConfig> | null): BrandingConfig {
  const logoCandidate = (raw?.logoUrl ?? '').trim();
  return {
    nomeEmpresa: clampStr(raw?.nomeEmpresa, 80) || DEFAULT_BRANDING.nomeEmpresa,
    nomeSistema: clampStr(raw?.nomeSistema, 100) || DEFAULT_BRANDING.nomeSistema,
    subtitulo: clampStr(raw?.subtitulo, 120) || DEFAULT_BRANDING.subtitulo,
    logoUrl: isValidLogoUrl(logoCandidate) ? logoCandidate : '',
    corPrimaria: sanitizeHexColor(raw?.corPrimaria, DEFAULT_BRANDING.corPrimaria),
  };
}

export function getCachedBranding(): BrandingConfig {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return DEFAULT_BRANDING;
    const parsed = JSON.parse(raw) as Partial<BrandingConfig>;
    return normalizeBranding(parsed);
  } catch {
    return DEFAULT_BRANDING;
  }
}

export function cacheBranding(config: BrandingConfig): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(normalizeBranding(config)));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadPublicBranding(docId = BRANDING_DOC_ID): Promise<BrandingConfig> {
  try {
    const snap = await getDoc(doc(db, 'branding', docId));
    if (!snap.exists()) return getCachedBranding();
    const data = snap.data() as Partial<BrandingConfig>;
    const normalized = normalizeBranding(data);
    cacheBranding(normalized);
    return normalized;
  } catch {
    return getCachedBranding();
  }
}

export async function savePublicBranding(
  ownerId: string,
  config: BrandingConfig,
  docId = BRANDING_DOC_ID,
): Promise<BrandingConfig> {
  const normalized = normalizeBranding(config);
  const ref = doc(db, 'branding', docId);
  const existing = await getDoc(ref);

  if (existing.exists()) {
    await updateDoc(ref, {
      nomeEmpresa: normalized.nomeEmpresa,
      nomeSistema: normalized.nomeSistema,
      subtitulo: normalized.subtitulo,
      logoUrl: normalized.logoUrl,
      corPrimaria: normalized.corPrimaria,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      ownerId,
      nomeEmpresa: normalized.nomeEmpresa,
      nomeSistema: normalized.nomeSistema,
      subtitulo: normalized.subtitulo,
      logoUrl: normalized.logoUrl,
      corPrimaria: normalized.corPrimaria,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  cacheBranding(normalized);
  return normalized;
}

/**
 * Redimensiona e comprime a logo enviada pelo usuário para caber com folga
 * nos limites de documento do Firestore (<= 120 KB em base64).
 */
export async function compressLogoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem (PNG, JPG ou WebP).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = objectUrl;
    });

    const maxDim = 220;
    const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * ratio));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Falha ao processar a imagem da logo.');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const attempts = [
      canvas.toDataURL('image/webp', 0.86),
      canvas.toDataURL('image/png'),
      canvas.toDataURL('image/jpeg', 0.84),
      canvas.toDataURL('image/jpeg', 0.65),
    ];

    const fitting = attempts.find((url) => url.length <= 110_000 && isValidLogoUrl(url));
    if (!fitting) {
      throw new Error('A imagem ficou muito grande. Tente uma logo mais simples ou use um link HTTPS.');
    }
    return fitting;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
