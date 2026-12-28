import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Barcode,
  CheckCircle2,
  DollarSign,
  FileWarning,
  Gauge,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Unlock,
} from 'lucide-react';
import {
  FinanceiroEntry,
  Manifesto,
  Minuta,
  Ocorrencia,
  ScreenCode,
  TmsDataState,
  Vehicle,
} from '../../lib/types';
import {
  addDaysISO,
  clampNum,
  clampStr,
  formatBRL,
  formatDateBR,
  formatTimestampBR,
  generateDocId,
  generateSeqCode,
  getManifestoCancelLock,
  getManifestoStartLock,
  isOcorrenciaAtiva,
  MINUTA_STATUS_META,
  OCORRENCIA_STATUS_META,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  createRecord,
  estornarViagem,
  updateRecord,
} from '../../lib/tmsService';
import { EstornarViagemModal } from '../EstornarViagemModal';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  Field,
  inputCls,
  ModalShell,
} from '../UiPrimitives';

type AuditoriaTab = 'viagens' | 'veiculos' | 'documentos' | 'financeiro' | 'diagnostico';

function normalizePlaca(placa?: string): string {
  return (placa ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

export function AuditoriaDestravamentoScreen({
  uid,
  operatorName,
  data,
  canEditDelivered,
  onRefresh,
  onNotify,
  onNavigate,
}: {
  uid: string;
  operatorName: string;
  data: TmsDataState;
  canEditDelivered: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const [tab, setTab] = useState<AuditoriaTab>('viagens');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Estorno de viagem
  const [estornoTarget, setEstornoTarget] = useState<Manifesto | null>(null);

  // Correção de KM
  const [kmFixTarget, setKmFixTarget] = useState<Manifesto | null>(null);
  const [kmFixSaida, setKmFixSaida] = useState('');
  const [kmFixChegada, setKmFixChegada] = useState('');

  // Estorno de ocorrência
  const [occEstornoTarget, setOccEstornoTarget] = useState<Ocorrencia | null>(null);
  const [occEstornoMotivo, setOccEstornoMotivo] = useState('');

  // Estorno de baixa (documento entregue)
  const [minutaEstornoTarget, setMinutaEstornoTarget] = useState<Minuta | null>(null);
  const [minutaEstornoMotivo, setMinutaEstornoMotivo] = useState('');
  const [searchDelivered, setSearchDelivered] = useState('');

  // Diagnósticos automáticos
  const audit = useMemo(() => {
    const activeTripPlates = new Set(
      data.manifestos
        .filter((m) => m.status === 'em_viagem')
        .map((m) => normalizePlaca(m.veiculoPlaca))
        .filter(Boolean),
    );

    const activeOccByMinuta = new Map<string, Ocorrencia[]>();
    for (const o of data.ocorrencias) {
      if (!isOcorrenciaAtiva(o.status)) continue;
      const list = activeOccByMinuta.get(o.minutaId) ?? [];
      list.push(o);
      activeOccByMinuta.set(o.minutaId, list);
    }

    // 1. Viagens travadas / finalizadas
    const viagensFinalizadas = data.manifestos.filter((m) => m.status === 'encerrado');
    const viagensBloqueadas = data.manifestos
      .filter((m) => m.status === 'aberto')
      .map((m) => ({
        manifesto: m,
        startLock: getManifestoStartLock(m, data.minutas),
        cancelLock: getManifestoCancelLock(m, data.minutas, data.ocorrencias),
      }))
      .filter((x) => x.startLock.allDocsFinished || x.cancelLock.locked);

    // 2. Veículos presos em trânsito & KM inconsistente
    const veiculosPresos = data.vehicles.filter(
      (v) => v.status === 'em_viagem' && !activeTripPlates.has(normalizePlaca(v.placa)),
    );
    const viagensKmInconsistente = data.manifestos.filter((m) => {
      if (m.status === 'cancelado') return false;
      const hasBadOrder =
        m.kmSaida !== undefined &&
        m.kmChegada !== undefined &&
        m.kmChegada > 0 &&
        m.kmSaida > 0 &&
        m.kmChegada < m.kmSaida;
      const missingStartKm = m.status === 'em_viagem' && (!m.kmSaida || m.kmSaida <= 0);
      return hasBadOrder || missingStartKm;
    });

    // 3. Minutas presas em ocorrência & ocorrências ativas
    const minutasPresasSemOcc = data.minutas.filter(
      (m) => m.status === 'ocorrencia' && !activeOccByMinuta.has(m.id),
    );
    const ocorrenciasAtivas = data.ocorrencias.filter((o) => isOcorrenciaAtiva(o.status));
    const minutasEntregues = data.minutas.filter((m) => m.status === 'entregue');

    // 4. Acerto financeiro (sem lançamento & duplicados)
    const pagarEntries = data.financeiro.filter(
      (f) => f.kind === 'pagar' && f.status !== 'cancelado',
    );
    const viagensSemAcerto = data.manifestos.filter((m) => {
      if (m.status !== 'encerrado') return false;
      if (!m.freteTerceiro || m.freteTerceiro <= 0) return false;
      return !pagarEntries.some((f) => f.referencia === m.numero);
    });

    const dupGroups = new Map<string, FinanceiroEntry[]>();
    for (const f of pagarEntries) {
      if (!f.referencia) continue;
      const key = `${f.referencia}|${f.categoria}`;
      const list = dupGroups.get(key) ?? [];
      list.push(f);
      dupGroups.set(key, list);
    }
    const duplicatasFinanceiras = Array.from(dupGroups.values()).filter((g) => g.length > 1);

    return {
      viagensFinalizadas,
      viagensBloqueadas,
      veiculosPresos,
      viagensKmInconsistente,
      minutasPresasSemOcc,
      ocorrenciasAtivas,
      minutasEntregues,
      viagensSemAcerto,
      duplicatasFinanceiras,
    };
  }, [data]);

  const filteredDelivered = useMemo(() => {
    const q = searchDelivered.trim().toLowerCase();
    const list = audit.minutasEntregues;
    if (!q) return list.slice(0, 25);
    return list
      .filter((m) =>
        `${m.numero} ${m.numeroNfe ?? ''} ${m.destinatario} ${m.recebedorNome ?? ''}`
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 25);
  }, [audit.minutasEntregues, searchDelivered]);

  if (!canEditDelivered) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-6 text-center space-y-2">
          <Lock className="w-8 h-8 text-amber-700 mx-auto" />
          <h2 className="text-base font-bold text-amber-950">
            Acesso restrito à equipe autorizada
          </h2>
          <p className="text-xs text-amber-900">
            A tela de <strong>Auditoria & Destravamento (#920)</strong> é exclusiva para{' '}
            <strong>Administrador, Gerência ou Proprietário</strong>, pois permite estornar viagens,
            liberar veículos e corrigir documentos bloqueados.
          </p>
        </div>
      </div>
    );
  }

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  // --- AÇÕES ---
  const handleConfirmEstornoViagem = async (params: {
    destinoStatus: 'aberto' | 'em_viagem';
    motivo: string;
  }) => {
    if (!estornoTarget) return;
    setBusyKey(estornoTarget.id);
    try {
      await estornarViagem({
        manifesto: estornoTarget,
        destinoStatus: params.destinoStatus,
        vehicles: data.vehicles,
      });
      if (params.motivo.trim()) {
        const safeOp = (operatorName || 'Admin').trim();
        await createRecord('conferencias_volumes', generateDocId('CONF'), uid, {
          tipo: 'ocorrencia',
          origem: 'painel_web',
          conferenteNome: clampStr(safeOp.length >= 2 ? safeOp : 'Admin', 120),
          doca: 'Auditoria',
          minutaNumero: clampStr(estornoTarget.numero, 30),
          volumes: Math.max(0, Math.round(estornoTarget.volumesTotal || 0)),
          pesoKg: estornoTarget.pesoTotalKg || 0,
          codigoLido: clampStr(estornoTarget.veiculoPlaca || estornoTarget.numero, 80),
          manifestoNumero: clampStr(estornoTarget.numero, 30),
          ocorrenciaCodigo: 'EST',
          ocorrenciaMotivo: 'Estorno de viagem (Auditoria)',
          observacao: clampStr(params.motivo.trim(), 400),
          dataHora: new Date().toISOString(),
        }).catch(() => {});
      }
      setEstornoTarget(null);
      await onRefresh();
      onNotify(
        `Viagem ${estornoTarget.numero} estornada para ${params.destinoStatus === 'aberto' ? 'Em elaboração' : 'Em trânsito'}.`,
      );
    } catch {
      onNotify('Erro ao estornar viagem.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnlinkDocsFromManifesto = async (m: Manifesto) => {
    setBusyKey(`unlink-${m.id}`);
    try {
      await updateRecord('manifestos', m.id, {
        minutaIds: [],
        pesoTotalKg: 0,
        volumesTotal: 0,
        valorCargaTotal: 0,
      });
      await onRefresh();
      onNotify(`Documentos desvinculados da viagem ${m.numero}. Agora ela pode ser cancelada.`);
    } catch {
      onNotify('Erro ao desvincular documentos.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelManifesto = async (m: Manifesto) => {
    const lock = getManifestoCancelLock(m, data.minutas, data.ocorrencias);
    if (lock.locked) {
      onNotify(lock.reason, 'error');
      return;
    }
    setBusyKey(`cancel-${m.id}`);
    try {
      await updateRecord('manifestos', m.id, { status: 'cancelado' });
      await onRefresh();
      onNotify(`Viagem ${m.numero} cancelada com sucesso.`);
    } catch {
      onNotify('Erro ao cancelar viagem.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReleaseVehicle = async (v: Vehicle) => {
    setBusyKey(`veh-${v.id}`);
    try {
      await updateRecord('vehicles', v.id, { status: 'disponivel' });
      await onRefresh();
      onNotify(`Veículo ${v.placa} liberado para Disponível.`);
    } catch {
      onNotify('Erro ao liberar veículo.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveKmFix = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kmFixTarget) return;
    const saida = kmFixSaida.trim() ? Number(kmFixSaida.replace(',', '.')) : 0;
    const chegada = kmFixChegada.trim() ? Number(kmFixChegada.replace(',', '.')) : 0;
    if (!Number.isFinite(saida) || saida < 0) {
      onNotify('Informe um KM de saída válido.', 'error');
      return;
    }
    if (chegada > 0 && chegada < saida) {
      onNotify('KM de chegada não pode ser menor que o KM de saída.', 'error');
      return;
    }
    setBusyKey(`km-${kmFixTarget.id}`);
    try {
      await updateRecord('manifestos', kmFixTarget.id, {
        kmSaida: saida,
        ...(chegada > 0 ? { kmChegada: chegada } : {}),
      });
      setKmFixTarget(null);
      await onRefresh();
      onNotify(`KM da viagem ${kmFixTarget.numero} corrigido.`);
    } catch {
      onNotify('Erro ao corrigir KM (viagens finalizadas exigem estorno antes).', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleNormalizeMinuta = async (min: Minuta) => {
    setBusyKey(`min-${min.id}`);
    try {
      await addMinutaEventAndStatus(uid, min.id, 'em_transito', {
        codigo: 'DESTRAV',
        titulo: 'Status normalizado (Auditoria)',
        local: 'Central Admin',
        detalhe: `Minuta liberada de "Ocorrência" para "Em trânsito" por ${operatorName}.`,
      });
      await onRefresh();
      onNotify(`Minuta ${min.numero} normalizada para Em trânsito.`);
    } catch {
      onNotify('Erro ao normalizar minuta.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResolveOcorrencia = async (o: Ocorrencia) => {
    setBusyKey(`occ-res-${o.id}`);
    try {
      await updateRecord('ocorrencias', o.id, {
        status: 'resolvida',
        etapaCrm: 'resolvida',
        resolucao: `Resolvida via Auditoria & Destravamento por ${operatorName}.`,
        responsavel: clampStr(operatorName || 'Gerência', 100),
      });
      const min = data.minutas.find((m) => m.id === o.minutaId);
      if (min && min.status === 'ocorrencia') {
        const otherActive = data.ocorrencias.some(
          (x) => x.id !== o.id && x.minutaId === min.id && isOcorrenciaAtiva(x.status),
        );
        if (!otherActive) {
          await addMinutaEventAndStatus(uid, min.id, 'em_transito', {
            codigo: 'OCC_RES',
            titulo: 'Ocorrência resolvida — documento liberado',
            local: 'Auditoria',
            detalhe: `Ocorrência ${o.codigo} resolvida por ${operatorName}.`,
          }).catch(() => {});
        }
      }
      await onRefresh();
      onNotify(`Ocorrência ${o.codigo} (${o.minutaNumero}) resolvida.`);
    } catch {
      onNotify('Erro ao resolver ocorrência.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmEstornoOcc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!occEstornoTarget) return;
    const motivo = occEstornoMotivo.trim();
    if (motivo.length < 3) {
      onNotify('Informe o motivo do estorno (mín. 3 caracteres).', 'error');
      return;
    }
    setBusyKey(`occ-est-${occEstornoTarget.id}`);
    try {
      await updateRecord('ocorrencias', occEstornoTarget.id, {
        status: 'estornada',
        estornadaMotivo: clampStr(motivo, 300),
        estornadaPor: clampStr(operatorName || 'Admin', 100),
        estornadaEm: new Date().toISOString(),
      });
      const min = data.minutas.find((m) => m.id === occEstornoTarget.minutaId);
      if (min && min.status === 'ocorrencia') {
        const otherActive = data.ocorrencias.some(
          (x) =>
            x.id !== occEstornoTarget.id &&
            x.minutaId === min.id &&
            isOcorrenciaAtiva(x.status),
        );
        if (!otherActive) {
          await addMinutaEventAndStatus(uid, min.id, 'em_transito', {
            codigo: 'OCC_EST',
            titulo: 'Ocorrência estornada (Admin)',
            local: 'Auditoria',
            detalhe: `${motivo} (por ${operatorName}).`,
          }).catch(() => {});
        }
      }
      setOccEstornoTarget(null);
      setOccEstornoMotivo('');
      await onRefresh();
      onNotify(`Ocorrência ${occEstornoTarget.codigo} estornada.`);
    } catch {
      onNotify('Erro ao estornar ocorrência.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmEstornoBaixa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!minutaEstornoTarget) return;
    const motivo = minutaEstornoMotivo.trim();
    if (motivo.length < 3) {
      onNotify('Informe o motivo do estorno da baixa.', 'error');
      return;
    }
    setBusyKey(`min-est-${minutaEstornoTarget.id}`);
    try {
      await addMinutaEventAndStatus(uid, minutaEstornoTarget.id, 'em_transito', {
        codigo: 'EST_BAIXA',
        titulo: 'Baixa de entrega estornada',
        local: 'Auditoria Admin',
        detalhe: `Reaberta para ajustes por ${operatorName}. Motivo: ${motivo}.`,
      });
      setMinutaEstornoTarget(null);
      setMinutaEstornoMotivo('');
      await onRefresh();
      onNotify(`Baixa da minuta ${minutaEstornoTarget.numero} estornada para Em trânsito.`);
    } catch {
      onNotify('Erro ao estornar baixa do documento.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleLancarAcerto = async (m: Manifesto) => {
    setBusyKey(`fin-add-${m.id}`);
    try {
      await createRecord('financeiro', generateDocId('FIN'), uid, {
        numero: generateSeqCode('FRT'),
        kind: 'pagar',
        categoria: 'Frete Terceiro',
        parceiro: clampStr(m.motoristaNome || `Placa ${m.veiculoPlaca}`, 140),
        descricao: clampStr(`Acerto retroativo viagem ${m.numero} (${m.origem} → ${m.destino})`, 240),
        referencia: clampStr(m.numero, 40),
        vencimento: addDaysISO(7),
        valor: clampNum(m.freteTerceiro || 0, 100000000),
        status: 'aberto',
      });
      await onRefresh();
      onNotify(`Acerto de ${formatBRL(m.freteTerceiro || 0)} lançado para ${m.numero}!`);
    } catch {
      onNotify('Erro ao lançar acerto financeiro.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelarDuplicata = async (f: FinanceiroEntry) => {
    if (f.status === 'pago' || f.status === 'cancelado') {
      onNotify('Títulos pagos não podem ser cancelados aqui.', 'error');
      return;
    }
    setBusyKey(`fin-can-${f.id}`);
    try {
      await updateRecord('financeiro', f.id, { status: 'cancelado' });
      await onRefresh();
      onNotify(`Título ${f.numero} cancelado.`);
    } catch {
      onNotify('Erro ao cancelar título.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const kpis = [
    {
      id: 'viagens' as AuditoriaTab,
      label: 'Viagens Travadas / Encerr.',
      count: audit.viagensBloqueadas.length,
      sub: `${audit.viagensFinalizadas.length} finalizada(s) estornáveis`,
      accent: audit.viagensBloqueadas.length > 0 ? 'border-l-[#C2410C]' : 'border-l-slate-400',
    },
    {
      id: 'veiculos' as AuditoriaTab,
      label: 'Veículos Presos / KM',
      count: audit.veiculosPresos.length + audit.viagensKmInconsistente.length,
      sub: `${audit.veiculosPresos.length} placa(s) · ${audit.viagensKmInconsistente.length} KM`,
      accent:
        audit.veiculosPresos.length + audit.viagensKmInconsistente.length > 0
          ? 'border-l-amber-600'
          : 'border-l-emerald-600',
    },
    {
      id: 'documentos' as AuditoriaTab,
      label: 'Docs & Ocorrências Presas',
      count: audit.minutasPresasSemOcc.length + audit.ocorrenciasAtivas.length,
      sub: `${audit.minutasEntregues.length} entregue(s) protegidas`,
      accent:
        audit.minutasPresasSemOcc.length + audit.ocorrenciasAtivas.length > 0
          ? 'border-l-red-600'
          : 'border-l-emerald-600',
    },
    {
      id: 'financeiro' as AuditoriaTab,
      label: 'Pendências Financeiras',
      count: audit.viagensSemAcerto.length + audit.duplicatasFinanceiras.length,
      sub: `${audit.viagensSemAcerto.length} sem acerto · ${audit.duplicatasFinanceiras.length} dup.`,
      accent:
        audit.viagensSemAcerto.length + audit.duplicatasFinanceiras.length > 0
          ? 'border-l-[#1565C0]'
          : 'border-l-emerald-600',
    },
  ];

  return (
    <div className="p-3 sm:p-4 max-w-6xl mx-auto space-y-3 text-[#1E293B]">
      {/* Cabeçalho */}
      <div className="bg-white border border-[#94ACC7] rounded p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-[#232E36] text-[#F26522] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-[#0F2C4C]">
              #920 — Auditoria & Destravamento (Admin / Gerência)
            </h1>
            <p className="text-[11px] text-slate-600">
              Central única para resolver viagens bloqueadas, veículos presos, KM inconsistente, ocorrências antigas, baixas entregues e acertos financeiros.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className={btnSecondaryCls}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Atualizar diagnóstico
        </button>
      </div>

      {/* KPIs clicáveis */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {kpis.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setTab(k.id)}
            className={`text-left bg-white border border-[#CBD5E1] border-l-4 ${k.accent} rounded p-2.5 cursor-pointer transition-colors hover:bg-[#F8FAFC] ${
              tab === k.id ? 'ring-2 ring-[#1565C0]/30' : ''
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-slate-600">{k.label}</div>
            <div className="text-xl font-extrabold font-mono text-[#0F2C4C] mt-0.5">{k.count}</div>
            <div className="text-[10px] text-slate-500">{k.sub}</div>
          </button>
        ))}
      </div>

      {/* Abas */}
      <div className="flex flex-wrap gap-1 border-b border-[#CBD5E1]">
        {([
          ['viagens', 'Viagens & Estornos', Truck],
          ['veiculos', 'Veículos & KM', Gauge],
          ['documentos', 'Docs & Ocorrências', FileWarning],
          ['financeiro', 'Acerto Financeiro', DollarSign],
          ['diagnostico', 'Guia de Leitura / Códigos', Barcode],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-t border border-b-0 inline-flex items-center gap-1.5 cursor-pointer ${
              tab === id
                ? 'bg-white border-[#94ACC7] text-[#0F2C4C] -mb-px'
                : 'bg-[#E6EDF5] border-transparent text-slate-600 hover:text-[#0F2C4C]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Conteúdo das abas */}
      <div className="bg-white border border-[#94ACC7] rounded-b p-3 space-y-4">
        {/* ABA 1: VIAGENS */}
        {tab === 'viagens' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#C2410C]" />
                Viagens em elaboração travadas para início ou cancelamento ({audit.viagensBloqueadas.length})
              </h2>
              {audit.viagensBloqueadas.length === 0 ? (
                <div className="p-4 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" /> Nenhuma viagem em elaboração está travada.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#CBD5E1] rounded">
                  <table className="w-full text-[11px] border-collapse min-w-[680px]">
                    <thead className="bg-[#F4F7FA] border-b border-[#CBD5E1] text-[10px] font-bold">
                      <tr>
                        <th className="px-2 py-1.5 text-left">VIAGEM</th>
                        <th className="px-2 py-1.5 text-left">ROTA / PLACA</th>
                        <th className="px-2 py-1.5 text-left">MOTIVO DO BLOQUEIO</th>
                        <th className="px-2 py-1.5 text-right">AÇÕES</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {audit.viagensBloqueadas.map(({ manifesto: m, startLock, cancelLock }) => (
                        <tr key={m.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-2 py-1.5 font-mono font-bold text-[#1565C0] whitespace-nowrap">
                            {m.numero}
                          </td>
                          <td className="px-2 py-1.5">
                            <div className="font-medium">{m.origem} → {m.destino}</div>
                            <div className="text-[10px] text-slate-500 font-mono">{m.veiculoPlaca} · {m.motoristaNome}</div>
                          </td>
                          <td className="px-2 py-1.5 text-[11px] text-amber-900">
                            {startLock.allDocsFinished && <div className="font-semibold">Início: {startLock.reason}</div>}
                            {cancelLock.locked && <div>Cancelamento: {cancelLock.reason}</div>}
                          </td>
                          <td className="px-2 py-1.5 text-right whitespace-nowrap space-x-1">
                            {m.minutaIds.length > 0 && cancelLock.ocorrenciasCount === 0 && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void handleUnlinkDocsFromManifesto(m)}
                                className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold rounded cursor-pointer"
                              >
                                Desvincular docs ({m.minutaIds.length})
                              </button>
                            )}
                            {!cancelLock.locked && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void handleCancelManifesto(m)}
                                className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold rounded cursor-pointer"
                              >
                                Cancelar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onNavigate('130')}
                              className="px-2 py-1 bg-white border border-[#94ACC7] text-[#0F2C4C] text-[10px] font-bold rounded cursor-pointer"
                            >
                              Abrir #130
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-[#1565C0]" />
                Viagens finalizadas (estorno restrito para ajustes) ({audit.viagensFinalizadas.length})
              </h2>
              {audit.viagensFinalizadas.length === 0 ? (
                <div className="p-3 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded">
                  Nenhuma viagem finalizada no momento.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#CBD5E1] rounded max-h-[260px]">
                  <table className="w-full text-[11px] border-collapse min-w-[640px]">
                    <thead className="bg-[#F4F7FA] border-b border-[#CBD5E1] text-[10px] font-bold sticky top-0">
                      <tr>
                        <th className="px-2 py-1.5 text-left">VIAGEM</th>
                        <th className="px-2 py-1.5 text-left">PLACA / MOTORISTA</th>
                        <th className="px-2 py-1.5 text-left">ROTA</th>
                        <th className="px-2 py-1.5 text-center">SAÍDA</th>
                        <th className="px-2 py-1.5 text-right">AÇÃO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {audit.viagensFinalizadas.map((m) => (
                        <tr key={m.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-2 py-1.5 font-mono font-bold text-emerald-800">{m.numero}</td>
                          <td className="px-2 py-1.5">
                            <span className="font-mono font-semibold">{m.veiculoPlaca}</span> · {m.motoristaNome}
                          </td>
                          <td className="px-2 py-1.5">{m.origem} → {m.destino}</td>
                          <td className="px-2 py-1.5 text-center font-mono">{formatDateBR(m.dataSaida)}</td>
                          <td className="px-2 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => setEstornoTarget(m)}
                              className="px-2 py-1 bg-[#C2410C] hover:bg-[#9A3412] text-white text-[10px] font-bold rounded inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Estornar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ABA 2: VEÍCULOS & KM */}
        {tab === 'veiculos' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-amber-600" />
                Veículos presos com status "Em viagem" sem viagem ativa ({audit.veiculosPresos.length})
              </h2>
              {audit.veiculosPresos.length === 0 ? (
                <div className="p-4 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" /> Todos os veículos estão sincronizados com as viagens ativas.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#CBD5E1] rounded">
                  {audit.veiculosPresos.map((v) => (
                    <div key={v.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-bold text-[#0F2C4C]">{v.placa}</span>
                        <span className="ml-2 text-slate-700">{v.tipoVeiculo} · {v.modelo}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">KM {v.kmAtual}</span>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleReleaseVehicle(v)}
                        className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Unlock className="w-3 h-3" /> Liberar p/ Disponível
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-red-600" />
                Viagens com KM inconsistente ou sem KM de saída ({audit.viagensKmInconsistente.length})
              </h2>
              {audit.viagensKmInconsistente.length === 0 ? (
                <div className="p-4 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" /> Nenhuma inconsistência de odômetro encontrada.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#CBD5E1] rounded">
                  {audit.viagensKmInconsistente.map((m) => (
                    <div key={m.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-bold text-[#1565C0]">{m.numero}</span>
                        <span className="ml-2 font-mono">{m.veiculoPlaca}</span>
                        <span className="ml-2 text-red-700 font-semibold">
                          Saída: {m.kmSaida ?? 0} km · Chegada: {m.kmChegada ?? 0} km
                        </span>
                      </div>
                      {m.status === 'encerrado' ? (
                        <button
                          type="button"
                          onClick={() => setEstornoTarget(m)}
                          className="px-2.5 py-1 bg-[#C2410C] text-white text-[11px] font-bold rounded cursor-pointer"
                        >
                          Estornar p/ corrigir
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setKmFixTarget(m);
                            setKmFixSaida(String(m.kmSaida ?? 0));
                            setKmFixChegada(String(m.kmChegada ?? 0));
                          }}
                          className="px-2.5 py-1 bg-[#1565C0] hover:bg-[#0D47A1] text-white text-[11px] font-bold rounded cursor-pointer"
                        >
                          Corrigir KM
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ABA 3: DOCUMENTOS & OCORRÊNCIAS */}
        {tab === 'documentos' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <FileWarning className="w-3.5 h-3.5 text-amber-600" />
                Minutas presas em "Ocorrência" sem ocorrência ativa ({audit.minutasPresasSemOcc.length})
              </h2>
              {audit.minutasPresasSemOcc.length === 0 ? (
                <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Nenhuma minuta presa sem ocorrência ativa.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#CBD5E1] rounded">
                  {audit.minutasPresasSemOcc.map((min) => (
                    <div key={min.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-bold text-[#1565C0]">{min.numero}</span>
                        <span className="ml-2">{min.destinatario}</span>
                        <span className="ml-2 text-amber-800 font-semibold">({MINUTA_STATUS_META[min.status].label})</span>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleNormalizeMinuta(min)}
                        className="px-2.5 py-1 bg-[#1565C0] hover:bg-[#0D47A1] text-white text-[11px] font-bold rounded cursor-pointer"
                      >
                        Normalizar p/ Em trânsito
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                Ocorrências ativas travando documentos/viagens ({audit.ocorrenciasAtivas.length})
              </h2>
              {audit.ocorrenciasAtivas.length === 0 ? (
                <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded">
                  Nenhuma ocorrência em aberto.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#CBD5E1] rounded max-h-[240px] overflow-y-auto">
                  {audit.ocorrenciasAtivas.map((o) => (
                    <div key={o.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-[#1565C0]">{o.minutaNumero}</span>
                        <span className="ml-2 font-bold text-red-800">{o.codigo} — {o.motivo}</span>
                        <span className="ml-2 text-[10px] text-slate-500">
                          {OCORRENCIA_STATUS_META[o.status].label} · {formatTimestampBR(o.createdAt)}
                        </span>
                        <div className="text-[11px] text-slate-600 truncate max-w-lg">{o.descricao}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => void handleResolveOcorrencia(o)}
                          className="px-2 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold rounded cursor-pointer"
                        >
                          Resolver
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOccEstornoTarget(o);
                            setOccEstornoMotivo('');
                          }}
                          className="px-2 py-1 bg-[#C2410C] hover:bg-[#9A3412] text-white text-[10px] font-bold rounded cursor-pointer"
                        >
                          Estornar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-700" />
                  Documentos entregues protegidos — Estorno de baixa
                </h2>
                <input
                  value={searchDelivered}
                  onChange={(e) => setSearchDelivered(e.target.value)}
                  placeholder="Filtrar minuta, NF-e ou destinatário..."
                  className={`${inputCls} max-w-xs py-1 text-[11px]`}
                />
              </div>
              {filteredDelivered.length === 0 ? (
                <div className="p-3 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded">
                  Nenhum documento entregue encontrado.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#CBD5E1] rounded max-h-[220px] overflow-y-auto">
                  {filteredDelivered.map((m) => (
                    <div key={m.id} className="p-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-bold text-emerald-800">{m.numero}</span>
                        <span className="ml-2 font-medium">{m.destinatario}</span>
                        <span className="ml-2 text-[10px] text-slate-500">
                          Baixa: {m.recebedorNome || '—'} · {formatDateBR(m.dataEntrega)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMinutaEstornoTarget(m);
                          setMinutaEstornoMotivo('');
                        }}
                        className="px-2 py-1 bg-[#C2410C] hover:bg-[#9A3412] text-white text-[10px] font-bold rounded inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Estornar Baixa
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ABA 4: FINANCEIRO */}
        {tab === 'financeiro' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-[#1565C0]" />
                Viagens finalizadas sem lançamento de Frete Terceiro ({audit.viagensSemAcerto.length})
              </h2>
              {audit.viagensSemAcerto.length === 0 ? (
                <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" /> Todas as viagens finalizadas com frete de terceiro estão lançadas no Financeiro.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#CBD5E1] rounded">
                  {audit.viagensSemAcerto.map((m) => (
                    <div key={m.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-bold text-[#1565C0]">{m.numero}</span>
                        <span className="ml-2">{m.motoristaNome} ({m.veiculoPlaca})</span>
                        <span className="ml-2 font-mono font-bold text-red-700">
                          {formatBRL(m.freteTerceiro || 0)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleLancarAcerto(m)}
                        className="px-2.5 py-1 bg-[#F26522] hover:bg-[#D95314] text-white text-[11px] font-bold rounded cursor-pointer"
                      >
                        Lançar no Contas a Pagar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <h2 className="text-xs font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5 text-red-600" />
                Lançamentos potencialmente duplicados ({audit.duplicatasFinanceiras.length} grupo(s))
              </h2>
              {audit.duplicatasFinanceiras.length === 0 ? (
                <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded">
                  Nenhuma duplicidade detectada no Contas a Pagar.
                </div>
              ) : (
                <div className="space-y-2">
                  {audit.duplicatasFinanceiras.map((group) => (
                    <div key={`${group[0].referencia}-${group[0].categoria}`} className="border border-amber-300 bg-amber-50/60 rounded p-2.5 space-y-1.5">
                      <div className="text-[11px] font-bold text-amber-950">
                        Ref: <span className="font-mono">{group[0].referencia}</span> · {group[0].categoria} ({group.length} títulos)
                      </div>
                      {group.map((f) => (
                        <div key={f.id} className="bg-white border border-amber-200 rounded px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-mono font-bold text-[#0F2C4C]">{f.numero}</span>
                            <span className="ml-2 font-mono font-semibold">{formatBRL(f.valor)}</span>
                            <span className="ml-2 text-[10px] text-slate-600">Status: {f.status}</span>
                          </div>
                          {f.status !== 'pago' && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => void handleCancelarDuplicata(f)}
                              className="px-2 py-0.5 bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold rounded cursor-pointer"
                            >
                              Cancelar duplicata
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ABA 5: GUIA DE LEITURA */}
        {tab === 'diagnostico' && (
          <div className="space-y-3 text-xs">
            <div className="bg-[#F4F7FA] border border-[#CBD5E1] rounded p-3 space-y-1.5">
              <h2 className="font-bold text-[#0F2C4C] flex items-center gap-1.5">
                <Barcode className="w-4 h-4 text-[#F26522]" />
                Por que uma leitura de código de barras pode ser bloqueada?
              </h2>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                <li><strong>Filtro de tipo incorreto:</strong> se o seletor estiver em <em>CT-e</em> e for bipada uma <em>NF-e</em> ou <em>Minuta</em>, mude o seletor para o tipo correto ou <strong>Todos</strong>.</li>
                <li><strong>Documento já vinculado ou concluído:</strong> minutas já entregues, canceladas ou já presentes na viagem são bloqueadas automaticamente.</li>
                <li><strong>Leitor USB vs. Câmera:</strong> leitores físicos precisam finalizar com <em>Enter</em>. No celular, use o botão <strong>Câmera</strong> em ambiente bem iluminado.</li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => onNavigate('131')} className={btnPrimaryCls}>
                Abrir Criar Viagem (#131)
              </button>
              <button type="button" onClick={() => onNavigate('130')} className={btnSecondaryCls}>
                Controle de Viagens (#130)
              </button>
              <button type="button" onClick={() => onNavigate('710')} className={btnSecondaryCls}>
                App do Conferente (#710)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modais */}
      <EstornarViagemModal
        open={Boolean(estornoTarget)}
        manifesto={estornoTarget}
        busy={busyKey !== null}
        onClose={() => setEstornoTarget(null)}
        onConfirm={handleConfirmEstornoViagem}
      />

      <ModalShell
        open={Boolean(kmFixTarget)}
        onClose={() => setKmFixTarget(null)}
        maxWidth="max-w-sm"
        title={`Corrigir KM — ${kmFixTarget?.numero || ''}`}
      >
        <form onSubmit={handleSaveKmFix} className="space-y-3">
          <Field label="KM de Saída" required>
            <input
              type="number"
              min="0"
              step="0.1"
              required
              value={kmFixSaida}
              onChange={(e) => setKmFixSaida(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </Field>
          <Field label="KM de Chegada (opcional)">
            <input
              type="number"
              min="0"
              step="0.1"
              value={kmFixChegada}
              onChange={(e) => setKmFixChegada(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setKmFixTarget(null)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={busyKey !== null} className={btnPrimaryCls}>
              Salvar KM
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(occEstornoTarget)}
        onClose={() => setOccEstornoTarget(null)}
        maxWidth="max-w-md"
        title={`Estornar Ocorrência — ${occEstornoTarget?.minutaNumero || ''}`}
      >
        <form onSubmit={handleConfirmEstornoOcc} className="space-y-3">
          <p className="text-xs text-slate-600">
            Esta ação é exclusiva da equipe autorizada e reverte o bloqueio causado pela ocorrência{' '}
            <strong>{occEstornoTarget?.codigo}</strong>.
          </p>
          <Field label="Motivo do estorno" required>
            <textarea
              rows={3}
              required
              value={occEstornoMotivo}
              onChange={(e) => setOccEstornoMotivo(e.target.value)}
              placeholder="Ex.: Ocorrência lançada por engano no documento..."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setOccEstornoTarget(null)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busyKey !== null}
              className="px-3 py-1.5 text-xs font-bold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded cursor-pointer"
            >
              Confirmar Estorno
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(minutaEstornoTarget)}
        onClose={() => setMinutaEstornoTarget(null)}
        maxWidth="max-w-md"
        title={`Estornar Baixa de Entrega — ${minutaEstornoTarget?.numero || ''}`}
      >
        <form onSubmit={handleConfirmEstornoBaixa} className="space-y-3">
          <p className="text-xs text-slate-600">
            A minuta voltará para o status <strong>Em trânsito</strong> para permitir correções ou nova baixa.
          </p>
          <Field label="Motivo do estorno da baixa" required>
            <textarea
              rows={3}
              required
              value={minutaEstornoMotivo}
              onChange={(e) => setMinutaEstornoMotivo(e.target.value)}
              placeholder="Ex.: Baixa realizada em minuta errada / comprovante incorreto..."
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setMinutaEstornoTarget(null)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busyKey !== null}
              className="px-3 py-1.5 text-xs font-bold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded cursor-pointer"
            >
              Estornar para Em trânsito
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
