import {
  APPROVAL_CHANNEL_LABEL,
  addDaysISO,
  formatBRL,
  formatDateBR,
  isOcorrenciaAtiva,
  todayISO,
} from './tmsUtils';
import { ScreenCode, TmsDataState } from './types';
import { evaluatePreventiveMaintenance, loadPreventivePlans } from './preventivePlans';

export type AlertCategory = 'vencimentos' | 'financeiro' | 'operacao';
export type AlertSeverity = 'critico' | 'atencao' | 'pendente';

export interface WorkspaceAlertItem {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  kindLabel: string;
  title: string;
  detail: string;
  dueDate?: string;
  target: ScreenCode;
}

export interface WorkspaceAlertsSummary {
  totalCount: number;
  criticalCount: number;
  vencimentosCount: number;
  financeiroCount: number;
  operacaoCount: number;
  items: WorkspaceAlertItem[];
}

function daysDiffFromToday(isoDate?: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return null;
  const todayStr = todayISO();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const utcToday = Date.UTC(ty, tm - 1, td);
  const utcTarget = Date.UTC(y, m - 1, d);
  return Math.round((utcTarget - utcToday) / 86400000);
}

function formatDueHint(diff: number, isoDate: string): string {
  const dateLabel = formatDateBR(isoDate);
  if (diff < 0) return `Vencido há ${Math.abs(diff)} dia(s) · ${dateLabel}`;
  if (diff === 0) return `Vence hoje · ${dateLabel}`;
  if (diff === 1) return `Vence amanhã · ${dateLabel}`;
  return `Vence em ${diff} dias · ${dateLabel}`;
}

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  critico: 0,
  atencao: 1,
  pendente: 2,
};

export function buildWorkspaceAlerts(
  data: TmsDataState,
  options?: {
    commercialOnlyMode?: boolean;
    expiringDaysWindow?: number;
  },
): WorkspaceAlertsSummary {
  const commercialOnlyMode = Boolean(options?.commercialOnlyMode);
  const vehicleWindowDays = options?.expiringDaysWindow ?? 30;
  const today = todayISO();
  const soonFinDate = addDaysISO(7);

  const items: WorkspaceAlertItem[] = [];

  // 1) Ocorrências abertas / SLA estourado ou próximo
  const openOccs = data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status));
  for (const o of openOccs) {
    const slaDiff = daysDiffFromToday(o.slaLimite);
    const isSlaAlert = slaDiff !== null && slaDiff <= 1;
    items.push({
      id: `occ-${o.id}`,
      category: isSlaAlert ? 'vencimentos' : 'operacao',
      severity:
        slaDiff !== null && slaDiff < 0
          ? 'critico'
          : isSlaAlert || o.prioridade === 'urgente'
            ? 'atencao'
            : 'pendente',
      kindLabel: isSlaAlert
        ? slaDiff < 0
          ? 'SLA vencido'
          : 'SLA próximo'
        : 'Ocorrência',
      title: `Ocorrência — ${o.minutaNumero}`,
      detail: `${o.codigo} · ${o.motivo}${o.slaLimite ? ` · SLA ${formatDateBR(o.slaLimite)}` : ''}`,
      dueDate: o.slaLimite || undefined,
      target: commercialOnlyMode ? '230' : '510',
    });
  }

  if (!commercialOnlyMode) {
    // 2) Vencimentos de Frota: Licenciamento e Seguro
    for (const v of data.vehicles) {
      if (v.status === 'inativo') continue;
      const licDiff = daysDiffFromToday(v.vencimentoLicenciamento);
      if (licDiff !== null && licDiff <= vehicleWindowDays && v.vencimentoLicenciamento) {
        items.push({
          id: `veh-lic-${v.id}`,
          category: 'vencimentos',
          severity: licDiff < 0 ? 'critico' : licDiff <= 10 ? 'atencao' : 'pendente',
          kindLabel: licDiff < 0 ? 'Licenc. vencido' : 'Licenciamento',
          title: `Licenciamento — ${v.placa}`,
          detail: `${v.modelo} · ${formatDueHint(licDiff, v.vencimentoLicenciamento)}`,
          dueDate: v.vencimentoLicenciamento,
          target: '437',
        });
      }

      const segDiff = daysDiffFromToday(v.vencimentoSeguro);
      if (segDiff !== null && segDiff <= vehicleWindowDays && v.vencimentoSeguro) {
        items.push({
          id: `veh-seg-${v.id}`,
          category: 'vencimentos',
          severity: segDiff < 0 ? 'critico' : segDiff <= 10 ? 'atencao' : 'pendente',
          kindLabel: segDiff < 0 ? 'Seguro vencido' : 'Seguro frota',
          title: `Seguro do veículo — ${v.placa}`,
          detail: `${v.modelo} · ${formatDueHint(segDiff, v.vencimentoSeguro)}`,
          dueDate: v.vencimentoSeguro,
          target: '437',
        });
      }
    }

    // 2.1) Plano de Revisão Preventiva por KM
    const prevPlans = loadPreventivePlans(data.workspace?.ownerId);
    const prevStatuses = evaluatePreventiveMaintenance(data.vehicles, data.manutencoes, prevPlans);
    for (const st of prevStatuses) {
      if (st.status === 'ok') continue;
      items.push({
        id: `veh-prev-km-${st.placa}`,
        category: 'vencimentos',
        severity: st.status === 'vencida' ? 'critico' : 'atencao',
        kindLabel: st.status === 'vencida' ? 'Revisão vencida' : 'Revisão próxima',
        title: `Preventiva por KM — ${st.placa}`,
        detail:
          st.status === 'vencida'
            ? `${st.modelo} · Passou ${Math.abs(st.restanteKm).toLocaleString('pt-BR')} km da revisão (${st.proximoKm.toLocaleString('pt-BR')} km)`
            : `${st.modelo} · Faltam ${st.restanteKm.toLocaleString('pt-BR')} km (meta ${st.proximoKm.toLocaleString('pt-BR')} km)`,
        target: '439',
      });
    }

    // 3) Viagens em trânsito atrasadas ou aguardando CIENTE
    for (const m of data.manifestos) {
      if (m.status !== 'em_viagem') continue;
      const chegadaDiff = daysDiffFromToday(m.previsaoChegada);
      if (chegadaDiff !== null && chegadaDiff < 0 && m.previsaoChegada) {
        items.push({
          id: `trip-late-${m.id}`,
          category: 'vencimentos',
          severity: 'critico',
          kindLabel: 'Viagem atrasada',
          title: `Viagem atrasada — ${m.numero} (${m.veiculoPlaca})`,
          detail: `${m.motoristaNome} · Previsto ${formatDateBR(m.previsaoChegada)} · ${m.origem} → ${m.destino}`,
          dueDate: m.previsaoChegada,
          target: '130',
        });
      }
      if (!m.motoristaCiente) {
        items.push({
          id: `ack-${m.id}`,
          category: 'operacao',
          severity: 'atencao',
          kindLabel: 'Sem CIENTE',
          title: `Aguardando CIENTE — ${m.numero} (${m.veiculoPlaca})`,
          detail: `Motorista: ${m.motoristaNome} · ${m.origem} → ${m.destino}`,
          target: '700',
        });
      }
    }

    // 4) Coletas pendentes / agendadas
    for (const c of data.coletas) {
      if (c.status !== 'pendente' && c.status !== 'agendada') continue;
      const colDiff = daysDiffFromToday(c.dataColeta);
      const isLate = colDiff !== null && colDiff < 0;
      items.push({
        id: `col-${c.id}`,
        category: 'operacao',
        severity: isLate ? 'atencao' : 'pendente',
        kindLabel: isLate ? 'Coleta atrasada' : c.status === 'pendente' ? 'Coleta pendente' : 'Coleta agendada',
        title: c.origemCotacaoNumero
          ? `Nova coleta — Cotação ${c.origemCotacaoNumero}`
          : `Coleta — ${c.numero}`,
        detail: c.origemCotacaoNumero
          ? `${c.numero} · aprovada por ${APPROVAL_CHANNEL_LABEL[c.aprovadoPorCanal || 'manual'] || 'Cliente'}`
          : `${c.solicitante} · ${c.cidadeUf}${c.dataColeta ? ` · ${formatDateBR(c.dataColeta)}` : ''}`,
        dueDate: c.dataColeta || undefined,
        target: '382',
      });
    }

    // 5) Títulos financeiros vencidos ou a vencer em 7 dias
    for (const f of data.financeiro) {
      if (f.status === 'pago' || f.status === 'cancelado') continue;
      const isOverdue = f.status === 'vencido' || (Boolean(f.vencimento) && f.vencimento < today);
      const isDueSoon = Boolean(f.vencimento) && f.vencimento <= soonFinDate;
      if (!isOverdue && !isDueSoon) continue;
      const diff = daysDiffFromToday(f.vencimento);
      items.push({
        id: `fin-${f.id}`,
        category: 'financeiro',
        severity: isOverdue ? 'critico' : diff !== null && diff <= 2 ? 'atencao' : 'pendente',
        kindLabel: isOverdue
          ? f.kind === 'receber'
            ? 'Receber vencido'
            : 'Pagar vencido'
          : f.kind === 'receber'
            ? 'A receber'
            : 'A pagar',
        title: `${f.numero} — ${f.parceiro}`,
        detail: `${formatBRL(f.valor)} · ${diff !== null ? formatDueHint(diff, f.vencimento) : formatDateBR(f.vencimento)}`,
        dueDate: f.vencimento || undefined,
        target: f.kind === 'receber' ? '610' : '620',
      });
    }
  }

  items.sort((a, b) => {
    const sDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sDiff !== 0) return sDiff;
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return a.title.localeCompare(b.title, 'pt-BR');
  });

  return {
    totalCount: items.length,
    criticalCount: items.filter((i) => i.severity === 'critico').length,
    vencimentosCount: items.filter((i) => i.category === 'vencimentos').length,
    financeiroCount: items.filter((i) => i.category === 'financeiro').length,
    operacaoCount: items.filter((i) => i.category === 'operacao').length,
    items,
  };
}
