import { Manutencao, Vehicle } from './types';

export interface PreventivePlanConfig {
  placa: string;
  intervaloKm: number;
  proximoKm?: number;
  avisoAntesKm: number;
  descricao: string;
}

const STORAGE_PREFIX = 'tms_preventive_plans_';

export function loadPreventivePlans(ownerId?: string): Record<string, PreventivePlanConfig> {
  if (!ownerId) return {};
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${ownerId}`);
    return raw ? (JSON.parse(raw) as Record<string, PreventivePlanConfig>) : {};
  } catch {
    return {};
  }
}

export function savePreventivePlans(
  ownerId: string,
  plans: Record<string, PreventivePlanConfig>,
): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${ownerId}`, JSON.stringify(plans));
  } catch {
    // ignore storage quota errors
  }
}

export interface PreventiveStatus {
  placa: string;
  modelo: string;
  kmAtual: number;
  ultimoKmRevisao: number;
  intervaloKm: number;
  proximoKm: number;
  restanteKm: number;
  status: 'vencida' | 'atencao' | 'ok';
  descricao: string;
}

export function evaluatePreventiveMaintenance(
  vehicles: Vehicle[],
  manutencoes: Manutencao[],
  plansMap: Record<string, PreventivePlanConfig>,
  defaultIntervalKm = 15000,
  defaultWarnKm = 1500,
): PreventiveStatus[] {
  const lastPrevByPlate = new Map<string, number>();
  for (const m of manutencoes) {
    if (m.tipo !== 'Preventiva') continue;
    const plate = m.veiculoPlaca.toUpperCase();
    const km = m.kmOdometro || 0;
    const prev = lastPrevByPlate.get(plate) ?? 0;
    if (km > prev) lastPrevByPlate.set(plate, km);
  }

  return vehicles
    .filter((v) => v.status !== 'inativo')
    .map((v) => {
      const plate = v.placa.toUpperCase();
      const cfg = plansMap[plate];
      const intervaloKm = cfg?.intervaloKm && cfg.intervaloKm > 0 ? cfg.intervaloKm : defaultIntervalKm;
      const avisoAntesKm = cfg?.avisoAntesKm && cfg.avisoAntesKm > 0 ? cfg.avisoAntesKm : defaultWarnKm;
      const ultimoKmRevisao = lastPrevByPlate.get(plate) ?? 0;
      const proximoKm =
        cfg?.proximoKm && cfg.proximoKm > 0
          ? cfg.proximoKm
          : ultimoKmRevisao > 0
            ? ultimoKmRevisao + intervaloKm
            : Math.max(intervaloKm, Math.ceil((v.kmAtual || 0) / intervaloKm) * intervaloKm);
      const restanteKm = proximoKm - (v.kmAtual || 0);
      const status: PreventiveStatus['status'] =
        restanteKm <= 0 ? 'vencida' : restanteKm <= avisoAntesKm ? 'atencao' : 'ok';

      return {
        placa: plate,
        modelo: v.modelo,
        kmAtual: v.kmAtual || 0,
        ultimoKmRevisao,
        intervaloKm,
        proximoKm,
        restanteKm,
        status,
        descricao: cfg?.descricao || 'Revisão preventiva / troca de óleo e filtros',
      };
    });
}
