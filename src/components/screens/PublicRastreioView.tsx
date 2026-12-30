import React, { useEffect, useState } from 'react';
import { CheckCircle2, MapPin, Package, Truck } from 'lucide-react';
import { subscribePublicTracking } from '../../lib/cloudStore';
import { PublicTrackingSnapshot } from '../../lib/publicTrackingLink';
import { MINUTA_STATUS_META, formatDateBR, formatKg } from '../../lib/tmsUtils';
import { MinutaStatus } from '../../lib/types';
import { ShipmentRouteMap } from '../maps/ShipmentRouteMap';

const STEPS: Array<{ key: MinutaStatus; label: string }> = [
  { key: 'emitida', label: 'Emitida' },
  { key: 'em_transito', label: 'Em trânsito' },
  { key: 'saiu_entrega', label: 'Saiu p/ entrega' },
  { key: 'entregue', label: 'Entregue' },
];

function getStepIndex(status: MinutaStatus): number {
  if (status === 'entregue') return 3;
  if (status === 'saiu_entrega') return 2;
  if (status === 'em_transito' || status === 'ocorrencia') return 1;
  return 0;
}

export function PublicRastreioView({
  snapshot: initialSnapshot,
  token,
}: {
  snapshot?: PublicTrackingSnapshot | null;
  token?: string | null;
}) {
  const [liveSnapshot, setLiveSnapshot] = useState<PublicTrackingSnapshot | null>(initialSnapshot ?? null);
  const [loading, setLoading] = useState<boolean>(Boolean(token && !initialSnapshot));
  const [notFound, setNotFound] = useState<boolean>(false);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setNotFound(false);
    const unsub = subscribePublicTracking(
      token,
      (data) => {
        setLoading(false);
        if (!data) {
          setNotFound(true);
          setLiveSnapshot(null);
        } else {
          setNotFound(false);
          setLiveSnapshot(data);
        }
      },
      () => {
        setLoading(false);
        setNotFound(true);
      },
    );
    return unsub;
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#EDF2F7] text-[#0F172A] flex items-center justify-center p-6">
        <div className="bg-white border border-[#CBD5E1] rounded-[4px] px-6 py-5 text-sm text-[#334155] shadow-sm">
          Consultando status atualizado da remessa...
        </div>
      </div>
    );
  }

  if (notFound || !liveSnapshot) {
    return (
      <div className="min-h-screen bg-[#EDF2F7] text-[#0F172A] flex items-center justify-center p-6">
        <div className="bg-white border border-[#CBD5E1] rounded-[4px] px-6 py-6 max-w-md text-center space-y-2 shadow-sm">
          <Package className="w-8 h-8 text-[#64748B] mx-auto" />
          <h1 className="text-base font-bold text-[#0F2438]">Link de rastreamento não encontrado</h1>
          <p className="text-xs text-[#64748B]">
            Este link pode ter sido removido ou ainda não foi sincronizado. Solicite um novo link à transportadora.
          </p>
        </div>
      </div>
    );
  }

  const snapshot = liveSnapshot;
  const statusMeta = MINUTA_STATUS_META[snapshot.status];
  const activeIdx = getStepIndex(snapshot.status);

  return (
    <div className="min-h-screen bg-[#EDF2F7] text-[#0F172A] py-6 px-4">
      <div className="max-w-4xl mx-auto space-y-4">
        <header className="bg-[#0F2C4C] text-white rounded-[4px] px-5 py-4 flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold">
              Portal Público de Rastreamento
            </div>
            <h1 className="text-lg font-extrabold tracking-tight">{snapshot.empresa}</h1>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-blue-200">Remessa</div>
            <div className="text-xl font-mono font-extrabold">{snapshot.numero}</div>
          </div>
        </header>

        <section className="bg-white border border-[#CBD5E1] rounded-[4px] p-5 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <div className="text-xs text-[#64748B]">Status atual</div>
              <div className={`text-base font-extrabold ${statusMeta.colorClass}`}>
                {statusMeta.label}
              </div>
            </div>
            <div className="text-right text-xs text-[#475569]">
              <div>
                Rota: <strong className="text-[#0F2438]">{snapshot.origem} → {snapshot.destino}</strong>
              </div>
              <div>
                {snapshot.dataEntrega
                  ? `Entregue em ${formatDateBR(snapshot.dataEntrega)}`
                  : `Previsão: ${formatDateBR(snapshot.previsaoEntrega)}`}
              </div>
            </div>
          </div>

          {snapshot.status !== 'cancelada' && (
            <div className="grid grid-cols-4 gap-2">
              {STEPS.map((step, i) => {
                const done = i <= activeIdx;
                return (
                  <div key={step.key} className="flex flex-col items-center text-center">
                    <div className="w-full flex items-center">
                      <div className={`h-0.5 flex-1 ${i === 0 ? 'bg-transparent' : done ? 'bg-[#F26522]' : 'bg-[#CBD5E1]'}`} />
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center border-2 ${
                          done ? 'bg-[#F26522] border-[#F26522] text-white' : 'bg-white border-[#CBD5E1] text-slate-400'
                        }`}
                      >
                        {i === 3 ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : i === 2 ? (
                          <MapPin className="w-4 h-4" />
                        ) : i === 1 ? (
                          <Truck className="w-4 h-4" />
                        ) : (
                          <Package className="w-4 h-4" />
                        )}
                      </div>
                      <div className={`h-0.5 flex-1 ${i === 3 ? 'bg-transparent' : i < activeIdx ? 'bg-[#F26522]' : 'bg-[#CBD5E1]'}`} />
                    </div>
                    <div className={`text-[11px] mt-1.5 ${i === activeIdx ? 'font-bold text-[#0F2438]' : 'text-[#64748B]'}`}>
                      {step.label}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">NF-e</div>
              <div className="font-mono font-semibold mt-0.5">{snapshot.nfeFinal}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Volumes / Peso</div>
              <div className="font-mono mt-0.5">{snapshot.volumes} vol · {formatKg(snapshot.pesoKg)}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Previsão</div>
              <div className="font-mono mt-0.5">{formatDateBR(snapshot.previsaoEntrega)}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Recebedor</div>
              <div className="font-semibold mt-0.5">{snapshot.recebedorPrimeiroNome || 'Aguardando'}</div>
            </div>
          </div>
        </section>

        <ShipmentRouteMap
          origem={snapshot.origem}
          destino={snapshot.destino}
          status={snapshot.status}
        />

        <section className="bg-white border border-[#CBD5E1] rounded-[4px] p-5 shadow-2xs">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#0F2438] mb-3">
            Histórico de movimentações
          </h2>
          {snapshot.eventos.length === 0 ? (
            <div className="text-xs text-[#64748B]">Nenhum evento adicional registrado até o momento.</div>
          ) : (
            <div className="space-y-3 border-l-2 border-[#E2E8F0] pl-4 ml-1.5">
              {snapshot.eventos.map((ev, idx) => (
                <div key={`${ev.codigo}-${idx}`} className="relative">
                  <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-[#1565C0] border-2 border-white" />
                  <div className="text-xs font-bold text-[#0F2438]">
                    {ev.codigo} · {ev.titulo}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {ev.local || 'Operacional'}{ev.dataHora ? ` · ${ev.dataHora}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="text-center text-[11px] text-[#64748B] pb-4">
          {token
            ? `Consulta atualizada automaticamente em tempo real · Última sincronização: ${snapshot.geradoEm}`
            : `Link de consulta gerado em ${snapshot.geradoEm} · Para nova posição atualizada, solicite ao atendimento da transportadora.`}
        </footer>
      </div>
    </div>
  );
}
