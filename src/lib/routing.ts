export interface GeoPoint {
  lat: number;
  lng: number;
  label: string;
}

export interface RouteResult {
  origem: GeoPoint;
  destino: GeoPoint;
  distanciaKm: number;
  duracaoMin: number;
  pedagioEstimado: number;
  eixos: number;
  prazoSugeridoDias: number;
  source: 'osrm' | 'estimativa';
  geometry: Array<[number, number]>; // [lat, lng]
}

export const VEHICLE_AXLE_OPTIONS: Array<{ label: string; eixos: number; tarifaKmEixo: number }> = [
  { label: 'Utilitário / Fiorino (2 eixos)', eixos: 2, tarifaKmEixo: 0.09 },
  { label: 'VUC / 3/4 (2 eixos)', eixos: 2, tarifaKmEixo: 0.1 },
  { label: 'Toco (2 eixos)', eixos: 2, tarifaKmEixo: 0.11 },
  { label: 'Truck (3 eixos)', eixos: 3, tarifaKmEixo: 0.11 },
  { label: 'Bitruck (4 eixos)', eixos: 4, tarifaKmEixo: 0.11 },
  { label: 'Carreta 2 eixos (5 eixos)', eixos: 5, tarifaKmEixo: 0.11 },
  { label: 'Carreta LS (6 eixos)', eixos: 6, tarifaKmEixo: 0.11 },
  { label: 'Bitrem (7 eixos)', eixos: 7, tarifaKmEixo: 0.11 },
  { label: 'Rodotrem (9 eixos)', eixos: 9, tarifaKmEixo: 0.11 },
];

// Principais polos logísticos e capitais do Brasil (fallback rápido sem depender de API externa)
const BRAZIL_HUBS: Array<{ keys: string[]; lat: number; lng: number; label: string }> = [
  { keys: ['sao paulo', 'sp'], lat: -23.5505, lng: -46.6333, label: 'São Paulo / SP' },
  { keys: ['campinas'], lat: -22.9056, lng: -47.0608, label: 'Campinas / SP' },
  { keys: ['santos'], lat: -23.9608, lng: -46.3336, label: 'Santos / SP' },
  { keys: ['guarulhos'], lat: -23.4543, lng: -46.5337, label: 'Guarulhos / SP' },
  { keys: ['ribeirao preto'], lat: -21.1775, lng: -47.8103, label: 'Ribeirão Preto / SP' },
  { keys: ['sao jose dos campos'], lat: -23.1896, lng: -45.8841, label: 'São José dos Campos / SP' },
  { keys: ['sorocaba'], lat: -23.5015, lng: -47.4526, label: 'Sorocaba / SP' },
  { keys: ['jundiai'], lat: -23.1857, lng: -46.8978, label: 'Jundiaí / SP' },
  { keys: ['bauru'], lat: -22.3145, lng: -49.0606, label: 'Bauru / SP' },
  { keys: ['sao jose do rio preto'], lat: -20.8197, lng: -49.3794, label: 'São José do Rio Preto / SP' },
  { keys: ['rio de janeiro', 'rj'], lat: -22.9068, lng: -43.1729, label: 'Rio de Janeiro / RJ' },
  { keys: ['campos dos goytacazes', 'campos', 'caw'], lat: -21.7545, lng: -41.3244, label: 'Campos dos Goytacazes / RJ' },
  { keys: ['macae'], lat: -22.3768, lng: -41.7848, label: 'Macaé / RJ' },
  { keys: ['niteroi'], lat: -22.8832, lng: -43.1034, label: 'Niterói / RJ' },
  { keys: ['duque de caxias'], lat: -22.7858, lng: -43.3117, label: 'Duque de Caxias / RJ' },
  { keys: ['volta redonda'], lat: -22.5232, lng: -44.1044, label: 'Volta Redonda / RJ' },
  { keys: ['belo horizonte', 'bh', 'mg'], lat: -19.9167, lng: -43.9345, label: 'Belo Horizonte / MG' },
  { keys: ['contagem', 'con'], lat: -19.9321, lng: -44.0539, label: 'Contagem / MG' },
  { keys: ['betim'], lat: -19.9678, lng: -44.1983, label: 'Betim / MG' },
  { keys: ['juiz de fora', 'jdf'], lat: -21.7642, lng: -43.3503, label: 'Juiz de Fora / MG' },
  { keys: ['uberlandia'], lat: -18.9186, lng: -48.2772, label: 'Uberlândia / MG' },
  { keys: ['divinopolis', 'diq'], lat: -20.1389, lng: -44.8839, label: 'Divinópolis / MG' },
  { keys: ['vitoria', 'vix', 'es'], lat: -20.3155, lng: -40.3128, label: 'Vitória / ES' },
  { keys: ['viana'], lat: -20.3903, lng: -40.4961, label: 'Viana / ES' },
  { keys: ['curitiba', 'cwb', 'pr'], lat: -25.4284, lng: -49.2733, label: 'Curitiba / PR' },
  { keys: ['londrina', 'ldb'], lat: -23.3045, lng: -51.1696, label: 'Londrina / PR' },
  { keys: ['maringa'], lat: -23.4205, lng: -51.9333, label: 'Maringá / PR' },
  { keys: ['cascavel'], lat: -24.9578, lng: -53.459, label: 'Cascavel / PR' },
  { keys: ['francisco beltrao'], lat: -26.0811, lng: -53.055, label: 'Francisco Beltrão / PR' },
  { keys: ['florianopolis', 'fln', 'sc'], lat: -27.5954, lng: -48.548, label: 'Florianópolis / SC' },
  { keys: ['joinville'], lat: -26.3045, lng: -48.8487, label: 'Joinville / SC' },
  { keys: ['itajai'], lat: -26.9078, lng: -48.6619, label: 'Itajaí / SC' },
  { keys: ['blumenau'], lat: -26.9194, lng: -49.0661, label: 'Blumenau / SC' },
  { keys: ['criciuma', 'ccm'], lat: -28.6775, lng: -49.3697, label: 'Criciúma / SC' },
  { keys: ['porto alegre', 'poa', 'rs'], lat: -30.0346, lng: -51.2177, label: 'Porto Alegre / RS' },
  { keys: ['caxias do sul'], lat: -29.1678, lng: -51.1794, label: 'Caxias do Sul / RS' },
  { keys: ['novo hamburgo', 'qhv'], lat: -29.6875, lng: -51.1328, label: 'Novo Hamburgo / RS' },
  { keys: ['brasilia', 'bsb', 'df'], lat: -15.7975, lng: -47.8919, label: 'Brasília / DF' },
  { keys: ['goiania', 'gyn', 'go'], lat: -16.6869, lng: -49.2648, label: 'Goiânia / GO' },
  { keys: ['anapolis'], lat: -16.3281, lng: -48.9534, label: 'Anápolis / GO' },
  { keys: ['campo grande', 'ms'], lat: -20.4697, lng: -54.6201, label: 'Campo Grande / MS' },
  { keys: ['cuiaba', 'mt'], lat: -15.6014, lng: -56.0979, label: 'Cuiabá / MT' },
  { keys: ['salvador', 'ssa', 'ba'], lat: -12.9714, lng: -38.5014, label: 'Salvador / BA' },
  { keys: ['feira de santana'], lat: -12.2664, lng: -38.9663, label: 'Feira de Santana / BA' },
  { keys: ['recife', 'rec', 'pe'], lat: -8.0476, lng: -34.877, label: 'Recife / PE' },
  { keys: ['fortaleza', 'for', 'ce'], lat: -3.7319, lng: -38.5267, label: 'Fortaleza / CE' },
  { keys: ['natal', 'rn'], lat: -5.7793, lng: -35.2009, label: 'Natal / RN' },
  { keys: ['joao pessoa', 'pb'], lat: -7.1195, lng: -34.845, label: 'João Pessoa / PB' },
  { keys: ['maceio', 'al'], lat: -9.6658, lng: -35.7353, label: 'Maceió / AL' },
  { keys: ['aracaju', 'se'], lat: -10.9472, lng: -37.0731, label: 'Aracaju / SE' },
  { keys: ['sao luis', 'ma'], lat: -2.5307, lng: -44.3068, label: 'São Luís / MA' },
  { keys: ['teresina', 'pi'], lat: -5.092, lng: -42.8038, label: 'Teresina / PI' },
  { keys: ['belem', 'pa'], lat: -1.4558, lng: -48.5044, label: 'Belém / PA' },
  { keys: ['manaus', 'mao', 'am'], lat: -3.119, lng: -60.0217, label: 'Manaus / AM' },
  { keys: ['porto velho', 'ro'], lat: -8.7612, lng: -63.9004, label: 'Porto Velho / RO' },
  { keys: ['rio branco', 'ac'], lat: -9.9754, lng: -67.8249, label: 'Rio Branco / AC' },
  { keys: ['palmas', 'to'], lat: -10.184, lng: -48.3336, label: 'Palmas / TO' },
  { keys: ['macapa', 'ap'], lat: 0.0349, lng: -51.0694, label: 'Macapá / AP' },
  { keys: ['boa vista', 'rr'], lat: 2.8235, lng: -60.6758, label: 'Boa Vista / RR' },
];

const geoCache = new Map<string, GeoPoint | null>();

function normalizeText(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function findLocalHub(raw: string): GeoPoint | null {
  const n = normalizeText(raw);
  if (!n) return null;

  // Match exact hub name or city prefix before "/" or "-"
  const cityPart = n.split(/[/-]/)[0].trim();
  for (const h of BRAZIL_HUBS) {
    if (h.keys.some((k) => k === cityPart || k === n)) {
      return { lat: h.lat, lng: h.lng, label: h.label };
    }
  }
  for (const h of BRAZIL_HUBS) {
    if (h.keys.some((k) => k.length >= 4 && (n.includes(k) || cityPart.includes(k)))) {
      return { lat: h.lat, lng: h.lng, label: h.label };
    }
  }
  return null;
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

export async function geocodeBrazil(raw: string, allowRemote = true): Promise<GeoPoint | null> {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  const key = normalizeText(cleaned);
  if (geoCache.has(key)) return geoCache.get(key) ?? null;

  const local = findLocalHub(cleaned);
  if (local) {
    geoCache.set(key, local);
    return local;
  }

  if (!allowRemote) return null;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(
      cleaned,
    )}`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) {
      geoCache.set(key, null);
      return null;
    }
    const arr = (await res.json()) as Array<{ lat: string; lon: string; display_name?: string }>;
    if (!arr?.[0]) {
      geoCache.set(key, null);
      return null;
    }
    const pt: GeoPoint = {
      lat: Number(arr[0].lat),
      lng: Number(arr[0].lon),
      label: cleaned,
    };
    geoCache.set(key, pt);
    return pt;
  } catch {
    geoCache.set(key, null);
    return null;
  }
}

export function estimateTollBRL(distanciaKm: number, eixos: number): number {
  if (distanciaKm < 25) return 0;
  const opt = VEHICLE_AXLE_OPTIONS.find((o) => o.eixos === eixos);
  const tarifa = opt?.tarifaKmEixo ?? 0.11;
  // Referência média brasileira de rodovias pedagiadas (proporcional a km e eixos)
  const raw = distanciaKm * eixos * tarifa;
  return Math.round(raw * 100) / 100;
}

export function estimatePrazoDias(distanciaKm: number): number {
  if (distanciaKm <= 300) return 1;
  if (distanciaKm <= 750) return 2;
  return Math.min(15, 2 + Math.ceil((distanciaKm - 750) / 550));
}

export function formatDurationPtBr(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest} min`;
  if (rest === 0) return `${h}h`;
  return `${h}h ${rest}min`;
}

export async function calculateRoadRoute(
  origemRaw: string,
  destinoRaw: string,
  eixos = 3,
): Promise<RouteResult | null> {
  const [origem, destino] = await Promise.all([
    geocodeBrazil(origemRaw, true),
    geocodeBrazil(destinoRaw, true),
  ]);
  if (!origem || !destino) return null;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const url = `https://router.project-osrm.org/route/v1/driving/${origem.lng},${origem.lat};${destino.lng},${destino.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const route = json.routes?.[0];
      if (route && route.distance > 0) {
        const km = Math.round((route.distance / 1000) * 10) / 10;
        // Veículos de carga trafegam ~20% mais devagar que carro de passeio
        const truckMinutes = Math.round((route.duration / 60) * 1.2);
        const coords: Array<[number, number]> = (route.geometry?.coordinates ?? []).map(
          ([lng, lat]) => [lat, lng],
        );
        return {
          origem,
          destino,
          distanciaKm: km,
          duracaoMin: truckMinutes,
          pedagioEstimado: estimateTollBRL(km, eixos),
          eixos,
          prazoSugeridoDias: estimatePrazoDias(km),
          source: 'osrm',
          geometry:
            coords.length > 1
              ? coords
              : [
                  [origem.lat, origem.lng],
                  [destino.lat, destino.lng],
                ],
        };
      }
    }
  } catch {
    // Cai graciosamente para estimativa geodésica
  }

  const straightKm = haversineKm(origem, destino);
  const km = Math.round(straightKm * 1.28 * 10) / 10;
  const truckMinutes = Math.round((km / 65) * 60);
  return {
    origem,
    destino,
    distanciaKm: km,
    duracaoMin: truckMinutes,
    pedagioEstimado: estimateTollBRL(km, eixos),
    eixos,
    prazoSugeridoDias: estimatePrazoDias(km),
    source: 'estimativa',
    geometry: [
      [origem.lat, origem.lng],
      [destino.lat, destino.lng],
    ],
  };
}
