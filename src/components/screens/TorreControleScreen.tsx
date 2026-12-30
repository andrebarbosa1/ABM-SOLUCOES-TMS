import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  MapPin,
  Package,
  Radio,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import {
  COLETA_STATUS_META,
  MANIFESTO_STATUS_META,
  MINUTA_STATUS_META,
  formatDateBR,
  formatTimestampBR,
  isOcorrenciaAtiva,
  todayISO,
} from '../../lib/tmsUtils';
import {
  Coleta,
  Driver,
  Manifesto,
  Minuta,
  Ocorrencia,
  ScreenCode,
  TmsDataState,
  Vehicle,
} from '../../lib/types';
import { TorreLiveMap } from '../maps/TorreLiveMap';

function formatClock(d: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

function getSeveridadeBadge(prioridade?: Ocorrencia['prioridade'], codigo?: string): {
  label: string;
  cls: string;
} {
  if (prioridade === 'urgente' || codigo === '07' || codigo === '04') {
    return { label: 'ALTA / URGENTE', cls: 'bg-red-50 text-red-700 border-red-200' };
  }
  if (prioridade === 'alta' || codigo === '05') {
    return { label: 'ALTA', cls: 'bg-orange-50 text-orange-700 border-orange-200' };
  }
  if (prioridade === 'baixa') {
    return { label: 'BAIXA', cls: 'bg-slate-100 text-slate-700 border-slate-300' };
  }
  return { label: 'MÉDIA', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
}

export function TorreControleScreen({
  uid,
  data,
  onRefresh,
  onNavigate,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNavigate: (code: ScreenCode) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [liveMinutas, setLiveMinutas] = useState<Minuta[]>(data.minutas);
  const [liveColetas, setLiveColetas] = useState<Coleta[]>(data.coletas);
  const [liveOcorrencias, setLiveOcorrencias] = useState<Ocorrencia[]>(data.ocorrencias);
  const [liveManifestos, setLiveManifestos] = useState<Manifesto[]>(data.manifestos);
  const [liveVehicles, setLiveVehicles] = useState<Vehicle[]>(data.vehicles);
  const [liveDrivers, setLiveDrivers] = useState<Driver[]>(data.drivers);

  const [channelStatus, setChannelStatus] = useState<'live' | 'syncing' | 'error'>('live');
  const [lastUpdate, setLastUpdate] = useState<Date>(() => new Date());
  const [manualSyncing, setManualSyncing] = useState(false);
  const [showMap, setShowMap] = useState(true);

  // Mantém sincronizado com o estado inicial do App quando recarregado externamente
  useEffect(() => {
    setLiveMinutas(data.minutas);
    setLiveColetas(data.coletas);
    setLiveOcorrencias(data.ocorrencias);
    setLiveManifestos(data.manifestos);
    setLiveVehicles(data.vehicles);
    setLiveDrivers(data.drivers);
  }, [data.minutas, data.coletas, data.ocorrencias, data.manifestos, data.vehicles, data.drivers]);

  // Assinaturas em tempo real (Firestore onSnapshot) com limite para eficiência de quota
  useEffect(() => {
    if (!uid) return;
    setChannelStatus('syncing');
    const unsubs: Array<() => void> = [];
    let errored = false;

    const markUpdated = () => {
      if (!errored) setChannelStatus('live');
      setLastUpdate(new Date());
    };

    const handleSnapErr = (col: string, err: unknown) => {
      errored = true;
      setChannelStatus('error');
      console.warn(`Torre de Controle — falha ao assinar ${col}:`, err);
    };

    const subscribeCol = <T,>(
      colName: string,
      maxItems: number,
      setter: (rows: T[]) => void,
    ) => {
      const q = query(
        collection(db, colName),
        where('ownerId', '==', uid),
        limit(maxItems),
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
          setter(rows);
          markUpdated();
        },
        (err) => handleSnapErr(colName, err),
      );
      unsubs.push(unsub);
    };

    subscribeCol<Minuta>('minutas', 150, setLiveMinutas);
    subscribeCol<Coleta>('coletas', 150, setLiveColetas);
    subscribeCol<Ocorrencia>('ocorrencias', 150, setLiveOcorrencias);
    subscribeCol<Manifesto>('manifestos', 100, setLiveManifestos);
    subscribeCol<Vehicle>('vehicles', 100, setLiveVehicles);
    subscribeCol<Driver>('drivers', 100, setLiveDrivers);

    return () => {
      for (const u of unsubs) u();
    };
  }, [uid]);

  const handleManualSync = async () => {
    setManualSyncing(true);
    try {
      await onRefresh();
      setLastUpdate(new Date());
      setChannelStatus('live');
      onNotify('Torre de Controle sincronizada com sucesso.');
    } catch {
      onNotify('Não foi possível sincronizar a Torre de Controle.', 'error');
    } finally {
      setManualSyncing(false);
    }
  };

  const today = todayISO();

  const metrics = useMemo(() => {
    const cargasEmTransito = liveMinutas.filter(
      (m) => m.status === 'em_transito' || m.status === 'saiu_entrega',
    );
    const cargasAtrasadas = cargasEmTransito.filter(
      (m) => Boolean(m.previsaoEntrega) && m.previsaoEntrega.slice(0, 10) < today,
    );
    const veiculosEmOperacao = liveVehicles.filter((v) => v.status === 'em_viagem');
    const coletasPendentes = liveColetas.filter(
      (c) => c.status === 'pendente' || c.status === 'agendada' || c.status === 'em_rota',
    );
    const ocorrenciasAbertas = liveOcorrencias.filter((o) => isOcorrenciaAtiva(o.status));
    const motoristasDisponiveis = liveDrivers.filter((d) => d.status === 'ativo');
    const manifestosAtivos = liveManifestos.filter(
      (m) => m.status === 'aberto' || m.status === 'em_viagem',
    );
    const motoristasEmViagem = liveDrivers.filter((d) => d.status === 'em_viagem');

    return {
      cargasEmTransito,
      cargasAtrasadas,
      veiculosEmOperacao,
      coletasPendentes,
      ocorrenciasAbertas,
      motoristasDisponiveis,
      manifestosAtivos,
      motoristasEmViagem,
    };
  }, [liveMinutas, liveVehicles, liveColetas, liveOcorrencias, liveDrivers, liveManifestos, today]);

  const channelLabel =
    channelStatus === 'live'
      ? 'Inscrito ao vivo'
      : channelStatus === 'syncing'
        ? 'Conectando...'
        : 'Reconectando';

  const channelDotColor =
    channelStatus === 'live'
      ? 'text-[#0D7A5F]'
      : channelStatus === 'syncing'
        ? 'text-amber-600'
        : 'text-red-600';

  return (
    <div className="min-h-full bg-[#F1F5F9] p-2.5 sm:p-3.5 text-[#0F172A]">
      {/* Header idêntico ao layout de referência */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#DCE3EC]">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className={`w-4 h-4 shrink-0 ${channelDotColor}`} />
          <div className="min-w-0">
            <h1 className="text-[13px] sm:text-[14px] font-extrabold tracking-tight text-[#0F172A] leading-tight uppercase">
              Torre de Controle Operacional (Firestore Realtime)
            </h1>
            <p className="text-[11px] text-[#475569] leading-tight mt-0.5">
              Status canal:{' '}
              <span className={`font-semibold ${channelDotColor}`}>{channelLabel}</span>
              {' • '}Última atualização:{' '}
              <span className="font-mono tabular-nums">{formatClock(lastUpdate)}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-[3px] text-[12px] font-semibold shadow-2xs cursor-pointer transition-colors ${
              showMap
                ? 'bg-[#E8F1FD] border-[#0B5ED7] text-[#0B5ED7] hover:bg-[#D5E6FC]'
                : 'bg-white border-[#CBD5E1] text-[#1E293B] hover:bg-[#F8FAFC]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>{showMap ? 'Ocultar mapa' : 'Mostrar mapa'}</span>
          </button>
          <button
            type="button"
            onClick={handleManualSync}
            disabled={manualSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-[3px] text-[12px] font-semibold text-[#1E293B] shadow-2xs cursor-pointer disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#475569] ${manualSyncing ? 'animate-spin' : ''}`} />
            <span>Sincronizar Agora</span>
          </button>
        </div>
      </div>

      {/* 6 KPI Cards horizontais com borda superior colorida */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 mb-3">
        <button
          type="button"
          onClick={() => onNavigate('126')}
          className="text-left bg-white border border-[#CBD5E1] border-t-[3px] border-t-[#0B5ED7] rounded-[3px] px-3 py-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569] truncate">
            Em Trânsito / Rota
          </div>
          <div className="text-[22px] font-extrabold font-mono tabular-nums leading-tight text-[#0B5ED7] mt-1">
            {metrics.cargasEmTransito.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('437')}
          className="text-left bg-white border border-[#CBD5E1] border-t-[3px] border-t-[#0A4A9E] rounded-[3px] px-3 py-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569] truncate">
            Veículos em Operação
          </div>
          <div className="text-[22px] font-extrabold font-mono tabular-nums leading-tight text-[#0A4A9E] mt-1">
            {metrics.veiculosEmOperacao.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('126')}
          className={`text-left bg-white border border-[#CBD5E1] border-t-[3px] rounded-[3px] px-3 py-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer ${
            metrics.cargasAtrasadas.length > 0 ? 'border-t-[#DC2626]' : 'border-t-[#0D7A5F]'
          }`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569] truncate">
            Entregas Atrasadas
          </div>
          <div
            className={`text-[22px] font-extrabold font-mono tabular-nums leading-tight mt-1 ${
              metrics.cargasAtrasadas.length > 0 ? 'text-[#DC2626]' : 'text-[#0D7A5F]'
            }`}
          >
            {metrics.cargasAtrasadas.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('382')}
          className="text-left bg-white border border-[#CBD5E1] border-t-[3px] border-t-[#D97706] rounded-[3px] px-3 py-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569] truncate">
            Coletas Pendentes
          </div>
          <div className="text-[22px] font-extrabold font-mono tabular-nums leading-tight text-[#B45309] mt-1">
            {metrics.coletasPendentes.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('510')}
          className={`text-left bg-white border border-[#CBD5E1] border-t-[3px] rounded-[3px] px-3 py-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer ${
            metrics.ocorrenciasAbertas.length > 0 ? 'border-t-[#DC2626]' : 'border-t-[#0F172A]'
          }`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569] truncate">
            Ocorrências Abertas
          </div>
          <div
            className={`text-[22px] font-extrabold font-mono tabular-nums leading-tight mt-1 ${
              metrics.ocorrenciasAbertas.length > 0 ? 'text-[#DC2626]' : 'text-[#0F172A]'
            }`}
          >
            {metrics.ocorrenciasAbertas.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('450')}
          className="text-left bg-white border border-[#CBD5E1] border-t-[3px] border-t-[#0D7A5F] rounded-[3px] px-3 py-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer"
        >
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569] truncate">
            Motoristas Disponíveis
          </div>
          <div className="text-[22px] font-extrabold font-mono tabular-nums leading-tight text-[#0D7A5F] mt-1">
            {metrics.motoristasDisponiveis.length}
          </div>
        </button>
      </div>

      {showMap && (
        <div className="mb-3">
          <TorreLiveMap
            manifestos={metrics.manifestosAtivos}
            coletas={metrics.coletasPendentes}
            ocorrencias={metrics.ocorrenciasAbertas}
            today={today}
          />
        </div>
      )}

      {/* Grid 2x2 de tabelas operacionais */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* 1. CARGAS EM TRÂNSITO */}
        <section className="bg-white border border-[#CBD5E1] rounded-[3px] overflow-hidden flex flex-col">
          <header className="px-3 py-2 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Package className="w-3.5 h-3.5 text-[#334155] shrink-0" />
              <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-[#0F172A] truncate">
                Cargas em Trânsito ({metrics.cargasEmTransito.length})
              </h2>
            </div>
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#B91C1C] shrink-0">
              Atrasadas: {metrics.cargasAtrasadas.length}
            </span>
          </header>
          <div className="overflow-x-auto flex-1">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[10px] font-bold uppercase text-[#334155] text-left">
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Remessa</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Destino</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Prev. Entrega</th>
                  <th className="py-1.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {metrics.cargasEmTransito.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-5 px-3 text-center text-[#64748B]">
                      Nenhuma carga em trânsito.
                    </td>
                  </tr>
                ) : (
                  metrics.cargasEmTransito.slice(0, 12).map((m) => {
                    const late = Boolean(m.previsaoEntrega) && m.previsaoEntrega.slice(0, 10) < today;
                    const meta = MINUTA_STATUS_META[m.status];
                    return (
                      <tr
                        key={m.id}
                        onClick={() => onNavigate('126')}
                        className="hover:bg-[#EFF6FF] cursor-pointer transition-colors"
                      >
                        <td className="py-1.5 px-3 font-mono font-bold text-[#0F172A] border-r border-[#F1F5F9] whitespace-nowrap">
                          {m.numero}
                        </td>
                        <td className="py-1.5 px-3 text-[#334155] border-r border-[#F1F5F9] truncate max-w-[180px]">
                          {m.destino}
                        </td>
                        <td
                          className={`py-1.5 px-3 font-mono tabular-nums border-r border-[#F1F5F9] whitespace-nowrap ${
                            late ? 'text-red-700 font-bold' : 'text-[#334155]'
                          }`}
                        >
                          {formatDateBR(m.previsaoEntrega)}
                          {late ? ' • ATRASADA' : ''}
                        </td>
                        <td className="py-1.5 px-3 whitespace-nowrap">
                          <span className={`font-bold ${late ? 'text-red-700' : meta.colorClass}`}>
                            {meta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* 2. OCORRÊNCIAS EM ABERTO */}
        <section className="bg-white border border-[#CBD5E1] rounded-[3px] overflow-hidden flex flex-col">
          <header className="px-3 py-2 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
              <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-[#0F172A] truncate">
                Ocorrências em Aberto ({metrics.ocorrenciasAbertas.length})
              </h2>
            </div>
          </header>
          <div className="overflow-x-auto flex-1">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[10px] font-bold uppercase text-[#334155] text-left">
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Nº</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Título</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Severidade</th>
                  <th className="py-1.5 px-3">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {metrics.ocorrenciasAbertas.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-5 px-3 text-center text-[#64748B]">
                      Nenhuma ocorrência aberta.
                    </td>
                  </tr>
                ) : (
                  metrics.ocorrenciasAbertas.slice(0, 12).map((o) => {
                    const sev = getSeveridadeBadge(o.prioridade, o.codigo);
                    return (
                      <tr
                        key={o.id}
                        onClick={() => onNavigate('510')}
                        className="hover:bg-[#FEF2F2] cursor-pointer transition-colors"
                      >
                        <td className="py-1.5 px-3 font-mono font-bold text-[#0F172A] border-r border-[#F1F5F9] whitespace-nowrap">
                          {o.minutaNumero}
                        </td>
                        <td className="py-1.5 px-3 text-[#334155] border-r border-[#F1F5F9] truncate max-w-[200px]">
                          {o.codigo} - {o.motivo}
                        </td>
                        <td className="py-1.5 px-3 border-r border-[#F1F5F9] whitespace-nowrap">
                          <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold border rounded-[2px] ${sev.cls}`}>
                            {sev.label}
                          </span>
                        </td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                          {formatTimestampBR(o.createdAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. COLETAS PENDENTES */}
        <section className="bg-white border border-[#CBD5E1] rounded-[3px] overflow-hidden flex flex-col">
          <header className="px-3 py-2 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-[#0F172A] truncate">
              Coletas Pendentes ({metrics.coletasPendentes.length})
            </h2>
          </header>
          <div className="overflow-x-auto flex-1">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[10px] font-bold uppercase text-[#334155] text-left">
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Ordem</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Remetente</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Cidade/UF</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Agenda</th>
                  <th className="py-1.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {metrics.coletasPendentes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-5 px-3 text-center text-[#64748B]">
                      Sem coletas pendentes.
                    </td>
                  </tr>
                ) : (
                  metrics.coletasPendentes.slice(0, 12).map((c) => {
                    const meta = COLETA_STATUS_META[c.status];
                    return (
                      <tr
                        key={c.id}
                        onClick={() => onNavigate('382')}
                        className="hover:bg-[#FFF7ED] cursor-pointer transition-colors"
                      >
                        <td className="py-1.5 px-3 font-mono font-bold text-[#0F172A] border-r border-[#F1F5F9] whitespace-nowrap">
                          {c.numero}
                        </td>
                        <td className="py-1.5 px-3 text-[#334155] border-r border-[#F1F5F9] truncate max-w-[160px]">
                          {c.solicitante}
                        </td>
                        <td className="py-1.5 px-3 text-[#475569] border-r border-[#F1F5F9] whitespace-nowrap">
                          {c.cidadeUf}
                        </td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-[#334155] border-r border-[#F1F5F9] whitespace-nowrap">
                          {formatDateBR(c.dataColeta)}
                        </td>
                        <td className="py-1.5 px-3 whitespace-nowrap">
                          <span className={`font-bold ${meta.colorClass}`}>{meta.label}</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. MANIFESTOS ATIVOS & MOTORISTAS */}
        <section className="bg-white border border-[#CBD5E1] rounded-[3px] overflow-hidden flex flex-col">
          <header className="px-3 py-2 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Truck className="w-3.5 h-3.5 text-[#334155] shrink-0" />
              <h2 className="text-[11px] font-extrabold uppercase tracking-wide text-[#0F172A] truncate">
                Manifestos Ativos ({metrics.manifestosAtivos.length}) &amp; Motoristas (
                {metrics.motoristasEmViagem.length})
              </h2>
            </div>
          </header>
          <div className="overflow-x-auto flex-1">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[10px] font-bold uppercase text-[#334155] text-left">
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Manifesto</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Rota</th>
                  <th className="py-1.5 px-3 border-r border-[#E2E8F0]">Cargas</th>
                  <th className="py-1.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {metrics.manifestosAtivos.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-5 px-3 text-center text-[#64748B]">
                      Nenhum manifesto em andamento.
                    </td>
                  </tr>
                ) : (
                  metrics.manifestosAtivos.slice(0, 12).map((m) => {
                    const meta = MANIFESTO_STATUS_META[m.status];
                    return (
                      <tr
                        key={m.id}
                        onClick={() => onNavigate('130')}
                        className="hover:bg-[#EFF6FF] cursor-pointer transition-colors"
                      >
                        <td className="py-1.5 px-3 border-r border-[#F1F5F9] whitespace-nowrap">
                          <div className="font-mono font-bold text-[#0F172A]">{m.numero}</div>
                          <div className="text-[10px] text-[#64748B] truncate max-w-[140px]">
                            {m.motoristaNome} · {m.veiculoPlaca}
                          </div>
                        </td>
                        <td className="py-1.5 px-3 text-[#334155] border-r border-[#F1F5F9] truncate max-w-[170px]">
                          {m.origem} → {m.destino}
                        </td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-[#334155] border-r border-[#F1F5F9] whitespace-nowrap">
                          {Array.isArray(m.minutaIds) ? m.minutaIds.length : 0} doc(s)
                        </td>
                        <td className="py-1.5 px-3 whitespace-nowrap">
                          <span className={`font-bold ${meta.colorClass}`}>{meta.label}</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
