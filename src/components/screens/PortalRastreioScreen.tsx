import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, FileCheck2, Link2, MapPin, MessageCircle, Package, Printer, Search, Truck } from 'lucide-react';
import { loadPodProofCloud, publishLivePublicTracking } from '../../lib/cloudStore';
import { Minuta, MinutaEvento, Workspace } from '../../lib/types';
import {
  formatBRL,
  formatDateBR,
  formatKg,
  formatTimestampBR,
  getCanhotoPreviewLocal,
  getSignaturePreviewLocal,
  MINUTA_STATUS_META,
} from '../../lib/tmsUtils';
import {
  buildLivePublicTrackingUrl,
  buildPublicTrackingSnapshot,
  buildPublicTrackingUrl,
} from '../../lib/publicTrackingLink';
import { listMinutaEventos } from '../../lib/tmsService';
import { PodPrintModal } from '../documentos/PodPrintModal';
import { ShipmentRouteMap } from '../maps/ShipmentRouteMap';
import { btnPrimaryCls, btnSecondaryCls, inputCls, PageHeader, Panel } from '../UiPrimitives';

const STEPS: Array<{ key: Minuta['status']; label: string }> = [
  { key: 'emitida', label: 'Emitida' },
  { key: 'em_transito', label: 'Em trânsito' },
  { key: 'saiu_entrega', label: 'Saiu p/ entrega' },
  { key: 'entregue', label: 'Entregue' },
];

function getStepIndex(status: Minuta['status']): number {
  if (status === 'entregue') return 3;
  if (status === 'saiu_entrega') return 2;
  if (status === 'em_transito' || status === 'ocorrencia') return 1;
  return 0;
}

export function PortalRastreioScreen({
  uid,
  minutas,
  workspace,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  minutas: Minuta[];
  workspace?: Workspace | null;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Minuta | null>(null);
  const [searched, setSearched] = useState(false);
  const [eventos, setEventos] = useState<MinutaEvento[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [podOpen, setPodOpen] = useState(false);
  const [cloudPreviewUrl, setCloudPreviewUrl] = useState<string | null>(null);
  const [cloudSigUrl, setCloudSigUrl] = useState<string | null>(null);
  const [liveTokenUrl, setLiveTokenUrl] = useState<string>('');
  const [publishingLink, setPublishingLink] = useState(false);

  useEffect(() => {
    if (!found) {
      setCloudPreviewUrl(null);
      setCloudSigUrl(null);
      setLiveTokenUrl('');
      return;
    }
    let active = true;
    const ownerId = found.ownerId || uid;
    setCloudPreviewUrl(getCanhotoPreviewLocal(found.id));
    setCloudSigUrl(getSignaturePreviewLocal(found.id));
    setLiveTokenUrl('');
    void loadPodProofCloud(ownerId, found.id, 'photo').then((url) => {
      if (active && url) setCloudPreviewUrl(url);
    });
    void loadPodProofCloud(ownerId, found.id, 'signature').then((url) => {
      if (active && url) setCloudSigUrl(url);
    });
    return () => {
      active = false;
    };
  }, [found, uid]);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) {
      onNotify('Digite o número da minuta, NF-e ou AWB.', 'err');
      return;
    }
    setSearched(true);
    const match = minutas.find(
      (m) =>
        m.numero.toLowerCase() === q ||
        m.numero.toLowerCase().includes(q) ||
        (m.numeroNfe && m.numeroNfe.toLowerCase().includes(q)) ||
        (m.awb && m.awb.toLowerCase().includes(q)),
    );
    setFound(match ?? null);
    if (match) {
      setLoadingEvents(true);
      try {
        const list = await listMinutaEventos(uid, match.id);
        setEventos(list);
      } catch {
        setEventos([]);
      } finally {
        setLoadingEvents(false);
      }
    } else {
      setEventos([]);
    }
  };

  const handleCopySummary = async () => {
    if (!found) return;
    const meta = MINUTA_STATUS_META[found.status];
    const text = `Rastreamento ${found.numero} | NF-e: ${found.numeroNfe || '—'} | Rota: ${found.origem} -> ${found.destino} | Status: ${meta.label} | Previsão: ${formatDateBR(found.previsaoEntrega)}${found.recebedorNome ? ` | Recebedor: ${found.recebedorNome}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Resumo de rastreio copiado para a área de transferência.');
    } catch {
      onNotify('Não foi possível copiar automaticamente.', 'err');
    }
  };

  const previewUrl = cloudPreviewUrl ?? (found ? getCanhotoPreviewLocal(found.id) : null);
  const sigUrl = cloudSigUrl ?? (found ? getSignaturePreviewLocal(found.id) : null);

  const fallbackTrackingUrl = found
    ? buildPublicTrackingUrl(buildPublicTrackingSnapshot(found, eventos, workspace))
    : '';
  const publicTrackingUrl = liveTokenUrl || fallbackTrackingUrl;

  const handleCopyPublicLink = async () => {
    if (!found) return;
    setPublishingLink(true);
    try {
      const token = await publishLivePublicTracking(found.ownerId || uid, found, eventos, workspace);
      const urlToCopy = token ? buildLivePublicTrackingUrl(token) : fallbackTrackingUrl;
      if (token) setLiveTokenUrl(urlToCopy);
      await navigator.clipboard.writeText(urlToCopy);
      onNotify(
        token
          ? 'Link público em tempo real copiado! O cliente verá atualizações automáticas sem login.'
          : 'Link público de rastreio copiado! O cliente pode abrir sem login.',
      );
    } catch {
      onNotify('Não foi possível copiar o link automaticamente.', 'err');
    } finally {
      setPublishingLink(false);
    }
  };

  const whatsappHref = found
    ? `https://wa.me/?text=${encodeURIComponent(
        `Acompanhamento ${found.numero} (${MINUTA_STATUS_META[found.status].label})\n` +
          `NF-e: ${found.numeroNfe || '—'}\n` +
          `Rota: ${found.origem} → ${found.destino}\n` +
          `Previsão: ${formatDateBR(found.previsaoEntrega)}` +
          (found.recebedorNome ? `\nRecebedor: ${found.recebedorNome}` : '') +
          (found.dataEntrega ? ` em ${formatDateBR(found.dataEntrega)}` : '') +
          (publicTrackingUrl ? `\n\nAcompanhe no mapa:\n${publicTrackingUrl}` : ''),
      )}`
    : '#';

  return (
    <div>
      <PageHeader
        code="127"
        moduleName="Operacional"
        title="Consulta do Cliente"
        description="Portal simplificado de acompanhamento por número da minuta, chave/número de NF-e ou AWB."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
      />

      <Panel className="p-4 sm:p-5 mb-4">
        <form onSubmit={handleSearch} className="max-w-3xl mx-auto">
          <label className="block text-sm font-bold text-[#1E293B] mb-2">
            Localize sua remessa
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex.: MIN-04821, 048211 ou 957-48102934"
              className={`${inputCls} py-3 px-3.5 text-sm font-mono flex-1`}
            />
            <button
              type="submit"
              className={`${btnPrimaryCls} px-7 py-3 text-sm font-bold shrink-0`}
            >
              <Search className="w-4 h-4" />
              Rastrear
            </button>
          </div>
          {minutas.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-700">
              <span className="font-semibold">Consultas rápidas:</span>
              {minutas.slice(0, 5).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setQuery(m.numero);
                    setFound(m);
                    setSearched(true);
                    setLoadingEvents(true);
                    listMinutaEventos(uid, m.id)
                      .then(setEventos)
                      .catch(() => setEventos([]))
                      .finally(() => setLoadingEvents(false));
                  }}
                  className="px-2.5 py-1 rounded border border-[#F26522]/45 bg-[#FFF7F3] text-[#D95314] hover:bg-[#F26522] hover:text-white font-mono text-xs font-bold transition-colors cursor-pointer"
                >
                  {m.numero}
                </button>
              ))}
            </div>
          )}
        </form>
      </Panel>

      {searched && !found && (
        <Panel className="p-6 text-center border-red-200 bg-red-50/40 max-w-2xl mx-auto">
          <Package className="w-8 h-8 text-red-600 mx-auto mb-2" />
          <div className="text-base font-bold text-[#1E293B]">Nenhuma remessa localizada</div>
          <p className="text-xs text-slate-700 mt-1">
            Verifique o número informado e tente pesquisar pela minuta, NF-e ou AWB.
          </p>
        </Panel>
      )}

      {!searched && !found && minutas.length > 0 && (
        <Panel className="p-4">
          <div className="text-xs font-bold text-[#1E293B] mb-3">
            Últimas remessas disponíveis para consulta rápida
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {minutas.slice(0, 6).map((m) => {
              const st = MINUTA_STATUS_META[m.status];
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setQuery(m.numero);
                    setFound(m);
                    setSearched(true);
                    setLoadingEvents(true);
                    listMinutaEventos(uid, m.id)
                      .then(setEventos)
                      .catch(() => setEventos([]))
                      .finally(() => setLoadingEvents(false));
                  }}
                  className="text-left p-3 rounded border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#F26522] hover:bg-[#FFF7F3] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-xs font-bold text-[#1565C0]">{m.numero}</span>
                    <span className={`text-[11px] font-bold ${st.colorClass}`}>{st.label}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#111827] truncate">
                    {m.destinatario}
                  </div>
                  <div className="text-[11px] text-slate-700 truncate mt-0.5">
                    {m.origem} → {m.destino}
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>
      )}

      {found && (
        <div className="space-y-4">
          <Panel className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4 mb-5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-bold font-mono text-[#232E36]">{found.numero}</span>
                  <span className={`text-xs font-bold ${MINUTA_STATUS_META[found.status].colorClass}`}>
                    {MINUTA_STATUS_META[found.status].label}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {found.remetente} <span className="mx-1 text-slate-400">→</span> {found.destinatario}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={publishingLink}
                  onClick={() => { void handleCopyPublicLink(); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] border border-[#0B5ED7] bg-[#E8F1FD] hover:bg-[#D5E6FC] text-[#0B5ED7] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60"
                  title="Copiar link externo de rastreio em tempo real (atualiza automaticamente sem login)"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {publishingLink ? 'Gerando...' : 'Link público'}
                </button>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] border border-[#16A34A] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#15803D] text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => setPodOpen(true)}
                  className={btnSecondaryCls}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir POD (PDF)
                </button>
                <button type="button" onClick={handleCopySummary} className={btnSecondaryCls}>
                  <Copy className="w-3.5 h-3.5" />
                  Copiar resumo
                </button>
              </div>
            </div>

            {/* Stepper visual */}
            {found.status !== 'cancelada' && (
              <div className="grid grid-cols-4 gap-2 mb-6">
                {STEPS.map((step, i) => {
                  const activeIdx = getStepIndex(found.status);
                  const done = i <= activeIdx;
                  const isCurrent = i === activeIdx;
                  return (
                    <div key={step.key} className="flex flex-col items-center text-center">
                      <div className="w-full flex items-center">
                        <div className={`h-0.5 flex-1 ${i === 0 ? 'bg-transparent' : done ? 'bg-[#F26522]' : 'bg-[#CBD5E1]'}`} />
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center border-2 ${
                            done
                              ? 'bg-[#F26522] border-[#F26522] text-white'
                              : 'bg-white border-[#CBD5E1] text-slate-400'
                          }`}
                        >
                          {i === 3 ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : i === 2 ? (
                            <MapPin className="w-3.5 h-3.5" />
                          ) : i === 1 ? (
                            <Truck className="w-3.5 h-3.5" />
                          ) : (
                            <Package className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className={`h-0.5 flex-1 ${i === 3 ? 'bg-transparent' : i < activeIdx ? 'bg-[#F26522]' : 'bg-[#CBD5E1]'}`} />
                      </div>
                      <div className={`text-[11px] mt-1.5 ${isCurrent ? 'font-bold text-[#232E36]' : 'text-slate-500'}`}>
                        {step.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3 text-xs">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Origem → Destino</div>
                <div className="font-semibold text-[#232E36] mt-0.5">{found.origem} → {found.destino}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">NF-e / AWB</div>
                <div className="font-mono mt-0.5">{found.numeroNfe ? found.numeroNfe.slice(-9) : '—'} {found.awb ? `· ${found.awb}` : ''}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Volumes / Peso</div>
                <div className="font-mono mt-0.5">{found.volumes} vol · {formatKg(found.pesoKg)}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Previsão / Valor NF</div>
                <div className="font-mono mt-0.5">{formatDateBR(found.previsaoEntrega)} · {formatBRL(found.valorNota)}</div>
              </div>
            </div>
          </Panel>

          <ShipmentRouteMap
            origem={found.origem}
            destino={found.destino}
            status={found.status}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Panel className="lg:col-span-2 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#232E36] mb-3">
                Histórico de movimentações
              </h3>
              {loadingEvents ? (
                <div className="text-xs text-slate-500 py-4">Carregando linha do tempo...</div>
              ) : eventos.length === 0 ? (
                <div className="text-xs text-slate-500 py-4">Nenhum evento adicional registrado.</div>
              ) : (
                <div className="space-y-3 border-l-2 border-[#E2E8F0] pl-4 ml-1.5">
                  {eventos.map((ev) => (
                    <div key={ev.id} className="relative">
                      <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-[#1565C0] border-2 border-white" />
                      <div className="text-xs font-bold text-[#232E36]">
                        {ev.codigo} · {ev.titulo}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ev.local || 'Operacional'} · {formatTimestampBR(ev.createdAt)}
                      </div>
                      {ev.detalhe && <div className="text-xs text-slate-600 mt-0.5">{ev.detalhe}</div>}
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel className="p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#232E36] mb-3 flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />
                Comprovante de Entrega (POD)
              </h3>
              {found.recebedorNome || found.dataEntrega || previewUrl ? (
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-semibold">Recebedor</span>
                    <span className="font-semibold text-[#232E36]">{found.recebedorNome || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-semibold">Documento</span>
                    <span className="font-mono">{found.recebedorDoc || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-semibold">Data da entrega</span>
                    <span className="font-mono">{formatDateBR(found.dataEntrega)}</span>
                  </div>
                  {sigUrl && (
                    <div className="pt-2">
                      <span className="text-slate-500 block text-[10px] uppercase font-semibold mb-1">Assinatura digital</span>
                      <img
                        src={sigUrl}
                        alt={`Assinatura ${found.numero}`}
                        className="w-full max-h-28 object-contain border border-[#CBD5E1] rounded bg-white"
                      />
                    </div>
                  )}
                  {previewUrl && (
                    <div className="pt-2">
                      <span className="text-slate-500 block text-[10px] uppercase font-semibold mb-1">Canhoto</span>
                      <img
                        src={previewUrl}
                        alt={`Canhoto ${found.numero}`}
                        className="w-full max-h-48 object-contain border border-[#CBD5E1] rounded bg-slate-50"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-500 py-4">
                  Aguardando baixa de entrega com canhoto digital na tela #126.
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}

      <PodPrintModal
        open={podOpen}
        minuta={found}
        eventos={eventos}
        workspace={workspace}
        sigUrl={sigUrl}
        previewUrl={previewUrl}
        onClose={() => setPodOpen(false)}
      />
    </div>
  );
}
