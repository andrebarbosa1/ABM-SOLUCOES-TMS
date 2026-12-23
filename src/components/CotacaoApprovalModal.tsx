import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Truck,
  Plane,
  Calendar,
  MapPin,
  Package,
  Clock,
  MessageCircle,
  ArrowRight,
  X,
} from 'lucide-react';
import {
  APPROVAL_CHANNEL_LABEL,
  formatBRL,
  formatDateBR,
  formatKg,
  mapJanelaColetaToHorario,
  normalizePhoneForWhatsApp,
} from '../lib/tmsUtils';
import { Cotacao, CotacaoApprovalChannel, Workspace } from '../lib/types';
import { btnPrimaryCls, btnSecondaryCls } from './UiPrimitives';

export function CotacaoApprovalModal({
  open,
  cotacao,
  workspace,
  defaultChannel = 'whatsapp',
  submitting = false,
  onApprove,
  onReject,
  onGoToColetas,
  onClose,
}: {
  open: boolean;
  cotacao: Cotacao | null;
  workspace: Workspace | null;
  defaultChannel?: CotacaoApprovalChannel;
  submitting?: boolean;
  onApprove: (cotacao: Cotacao, canal: CotacaoApprovalChannel) => Promise<{ coletaNumero: string } | null>;
  onReject: (cotacao: Cotacao, canal: CotacaoApprovalChannel) => Promise<void>;
  onGoToColetas: () => void;
  onClose: () => void;
}) {
  const [channel, setChannel] = useState<CotacaoApprovalChannel>(defaultChannel);
  const [createdColetaNumero, setCreatedColetaNumero] = useState<string | null>(null);
  const [rejectedDone, setRejectedDone] = useState(false);

  useEffect(() => {
    setChannel(defaultChannel);
    setCreatedColetaNumero(null);
    setRejectedDone(false);
  }, [cotacao?.id, open, defaultChannel]);

  if (!open || !cotacao) return null;

  const isColetaGerada = Boolean(cotacao.coletaId || cotacao.status === 'coleta_gerada' || createdColetaNumero);
  const coletaNumeroFinal = createdColetaNumero || cotacao.coletaNumero || '';
  const isRecusada = cotacao.status === 'recusada' || cotacao.status === 'perdida' || rejectedDone;
  const companyLabel = workspace?.companyName || 'Transportadora';

  const handleApproveClick = async () => {
    const res = await onApprove(cotacao, channel);
    if (res?.coletaNumero) {
      setCreatedColetaNumero(res.coletaNumero);
    }
  };

  const handleRejectClick = async () => {
    await onReject(cotacao, channel);
    setRejectedDone(true);
  };

  const operatorWaPhone = normalizePhoneForWhatsApp(workspace?.telefone || '');
  const waConfirmText = `Coleta ${coletaNumeroFinal} criada automaticamente! Cotação ${cotacao.numero} (${cotacao.origem} -> ${cotacao.destino} · ${formatBRL(cotacao.valorFrete)}) aprovada por ${APPROVAL_CHANNEL_LABEL[channel] || 'Cliente'}.`;
  const waConfirmUrl = operatorWaPhone
    ? `https://wa.me/${operatorWaPhone}?text=${encodeURIComponent(waConfirmText)}`
    : `https://wa.me/?text=${encodeURIComponent(waConfirmText)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#182127]/70 backdrop-blur-[1px]">
      <div className="w-full max-w-xl bg-white border border-[#CBD5E1] rounded-md shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="h-1 bg-[#F26522]" />

        {/* Header */}
        <div className="bg-[#232E36] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-orange-300">
              Aprovação de Proposta de Frete
            </div>
            <h2 className="text-base font-bold truncate">
              {companyLabel} · <span className="font-mono text-[#F26522]">{cotacao.numero}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar aprovação"
            className="p-1.5 text-slate-300 hover:text-white rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Route & Price Highlight */}
          <div className="p-4 rounded-md bg-[#FFF7F3] border border-[#F6C4A9]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-700">Cliente</div>
                <div className="text-sm font-bold text-[#0F172A]">{cotacao.clienteNome}</div>
                <div className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[#232E36]">
                  {cotacao.modal === 'aereo' ? (
                    <Plane className="w-4 h-4 text-[#F26522]" />
                  ) : (
                    <Truck className="w-4 h-4 text-[#F26522]" />
                  )}
                  <span>{cotacao.origem}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#F26522]" />
                  <span>{cotacao.destino}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-semibold text-slate-700">Valor do Frete</div>
                <div className="text-2xl font-extrabold font-mono tabular-nums text-[#F26522]">
                  {formatBRL(cotacao.valorFrete)}
                </div>
                <div className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1 justify-end mt-0.5">
                  <Clock className="w-3.5 h-3.5" />
                  {cotacao.prazoDias} dia(s) útil(eis)
                </div>
              </div>
            </div>
          </div>

          {/* Quote Specs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-[#F8FAFC] border border-[#D4DCE4] rounded">
              <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
                <Package className="w-3.5 h-3.5 text-[#232E36]" />
                Carga & Modal
              </div>
              <div className="font-semibold text-[#0F172A]">
                {cotacao.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'}
              </div>
              <div className="font-mono text-slate-800 mt-0.5">
                {formatKg(cotacao.pesoKg)} · {cotacao.cubagemM3} m³
              </div>
              <div className="text-[11px] text-slate-700 mt-0.5">
                Mercadoria: <span className="font-mono font-semibold">{formatBRL(cotacao.valorNota)}</span>
              </div>
            </div>

            <div className="p-3 bg-[#F8FAFC] border border-[#D4DCE4] rounded">
              <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mb-1">
                <MapPin className="w-3.5 h-3.5 text-[#F26522]" />
                Coleta Programada
              </div>
              <div className="font-semibold text-[#0F172A] break-words">
                {cotacao.enderecoColeta || 'Endereço a confirmar com o cliente'}
              </div>
              <div className="text-slate-800 mt-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-600" />
                <span className="font-mono">{formatDateBR(cotacao.dataColetaPreferida)}</span>
                <span>· {mapJanelaColetaToHorario(cotacao.janelaColeta)}</span>
              </div>
            </div>
          </div>

          {cotacao.observacoes && (
            <div className="p-3 bg-white border border-[#D4DCE4] rounded text-xs text-slate-800">
              <span className="font-semibold text-[#232E36]">Observações: </span>
              {cotacao.observacoes}
            </div>
          )}

          {/* Result states */}
          {isColetaGerada ? (
            <div className="p-4 rounded-md bg-emerald-50 border border-emerald-300 space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-emerald-900">
                    Cotação aprovada! Coleta {coletaNumeroFinal} criada automaticamente
                  </div>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    O pedido de coleta já está em <span className="font-semibold">#382 Coletas & Ordens</span> com
                    status <span className="font-semibold">Aguardando Agendamento</span> e selo{' '}
                    <span className="font-semibold">Gerada pela Cotação {cotacao.numero}</span>.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToColetas();
                  }}
                  className={btnPrimaryCls}
                >
                  Ver Coleta {coletaNumeroFinal} (#382)
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <a
                  href={waConfirmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Avisar no WhatsApp
                </a>
              </div>
            </div>
          ) : isRecusada ? (
            <div className="p-4 rounded-md bg-red-50 border border-red-200 flex items-center gap-2.5">
              <XCircle className="w-5 h-5 text-red-700 shrink-0" />
              <div className="text-xs font-semibold text-red-900">
                Esta cotação foi recusada pelo cliente. Nenhuma coleta foi gerada.
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              {cotacao.status === 'aprovada' && (
                <div className="p-2.5 rounded bg-emerald-50 border border-emerald-300 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Cotação já aprovada pelo cliente — confirme abaixo para gerar o pedido de coleta em #382.</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">Canal da resposta:</span>
                <div className="flex items-center gap-1.5">
                  {(['whatsapp', 'email', 'manual'] as CotacaoApprovalChannel[]).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setChannel(ch)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                        channel === ch
                          ? 'bg-[#232E36] text-white border-[#232E36]'
                          : 'bg-white text-slate-700 border-[#CBD5E1] hover:bg-slate-50'
                      }`}
                    >
                      {APPROVAL_CHANNEL_LABEL[ch]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRejectClick()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md text-sm font-bold border-2 border-red-600 text-red-700 bg-white hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" />
                  RECUSAR
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleApproveClick()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md text-sm font-bold bg-[#16A34A] hover:bg-[#15803D] text-white shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting
                    ? 'Gerando coleta...'
                    : cotacao.status === 'aprovada'
                      ? 'GERAR PEDIDO DE COLETA'
                      : 'APROVAR E GERAR COLETA'}
                </button>
              </div>
              <p className="text-[11px] text-slate-600 text-center">
                Ao clicar em <strong>{cotacao.status === 'aprovada' ? 'GERAR PEDIDO DE COLETA' : 'APROVAR'}</strong>, o pedido de coleta nasce automaticamente no sistema com todos os dados desta cotação.
              </p>
            </div>
          )}
        </div>

        <div className="px-5 py-2.5 bg-[#F8FAFC] border-t border-[#D4DCE4] flex justify-end">
          <button type="button" onClick={onClose} className={btnSecondaryCls}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
