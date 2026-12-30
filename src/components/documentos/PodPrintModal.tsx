import React, { useEffect } from 'react';
import { Printer } from 'lucide-react';
import {
  MINUTA_STATUS_META,
  formatBRL,
  formatDateBR,
  formatKg,
  formatTimestampBR,
} from '../../lib/tmsUtils';
import { Minuta, MinutaEvento, Workspace } from '../../lib/types';
import { ModalShell, btnPrimaryCls, btnSecondaryCls } from '../UiPrimitives';

export function PodPrintModal({
  open,
  minuta,
  eventos,
  workspace,
  sigUrl,
  previewUrl,
  onClose,
}: {
  open: boolean;
  minuta: Minuta | null;
  eventos: MinutaEvento[];
  workspace?: Workspace | null;
  sigUrl: string | null;
  previewUrl: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-pod');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!open || !minuta) return null;

  const handlePrint = () => {
    document.body.classList.add('printing-pod');
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const statusMeta = MINUTA_STATUS_META[minuta.status];

  return (
    <ModalShell
      open={open}
      title={`Comprovante de Entrega (POD) — ${minuta.numero}`}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-3">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DCE3EC]">
          <p className="text-xs text-[#475569]">
            Visualize o comprovante oficial da remessa e clique em <strong>Imprimir / Salvar PDF</strong>.
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint} className={btnPrimaryCls}>
              <Printer className="w-3.5 h-3.5" />
              Imprimir / Salvar PDF
            </button>
            <button type="button" onClick={onClose} className={btnSecondaryCls}>
              Fechar
            </button>
          </div>
        </div>

        <div
          id="pod-pdf-print-area"
          className="bg-white border border-[#CBD5E1] p-6 text-[#0F172A] space-y-4 text-xs"
        >
          {/* Cabeçalho empresa */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0F2C4C] pb-3">
            <div>
              <div className="text-base font-extrabold uppercase tracking-tight text-[#0F2C4C]">
                {workspace?.companyName || 'Transportadora'}
              </div>
              <div className="text-[11px] text-[#475569] mt-0.5">
                {workspace?.cnpj ? `CNPJ: ${workspace.cnpj}` : ''}
                {workspace?.city ? ` · ${workspace.city}/${workspace.state || ''}` : ''}
                {workspace?.rntrc ? ` · RNTRC: ${workspace.rntrc}` : ''}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569]">
                Comprovante de Entrega (POD)
              </div>
              <div className="text-lg font-extrabold font-mono text-[#0F2C4C]">
                {minuta.numero}
              </div>
              <div className={`text-[11px] font-bold ${statusMeta.colorClass}`}>
                {statusMeta.label}
              </div>
            </div>
          </div>

          {/* Dados da remessa */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F8FAFC] border border-[#DCE3EC] p-3">
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Remetente</div>
              <div className="font-semibold mt-0.5">{minuta.remetente}</div>
              {minuta.remetenteDoc && <div className="font-mono text-[10px] text-[#64748B]">{minuta.remetenteDoc}</div>}
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Destinatário</div>
              <div className="font-semibold mt-0.5">{minuta.destinatario}</div>
              {minuta.destinatarioDoc && <div className="font-mono text-[10px] text-[#64748B]">{minuta.destinatarioDoc}</div>}
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Rota</div>
              <div className="font-semibold mt-0.5">{minuta.origem} → {minuta.destino}</div>
              <div className="text-[10px] text-[#64748B]">{minuta.modal === 'aereo' ? 'Modal Aéreo' : 'Modal Rodoviário'}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Carga / Frete</div>
              <div className="font-mono mt-0.5">{minuta.volumes} vol · {formatKg(minuta.pesoKg)}</div>
              <div className="font-mono text-[10px] text-[#64748B]">
                NF: {minuta.numeroNfe ? minuta.numeroNfe.slice(-9) : '—'} · {formatBRL(minuta.valorFrete)}
              </div>
            </div>
          </div>

          {/* Dados da entrega */}
          <div className="border border-[#CBD5E1] p-3 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wide text-[#0F2C4C] border-b border-[#E2E8F0] pb-1">
              Confirmação de Recebimento
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="text-[10px] uppercase text-[#64748B]">Recebedor</div>
                <div className="font-bold text-sm mt-0.5">{minuta.recebedorNome || '__________________________'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[#64748B]">Documento (RG / CPF)</div>
                <div className="font-mono mt-0.5">{minuta.recebedorDoc || '__________________'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[#64748B]">Data / Previsão</div>
                <div className="font-mono mt-0.5">
                  {minuta.dataEntrega ? formatDateBR(minuta.dataEntrega) : `Prev. ${formatDateBR(minuta.previsaoEntrega)}`}
                </div>
              </div>
            </div>

            {(sigUrl || previewUrl) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {sigUrl && (
                  <div className="border border-[#DCE3EC] p-2 bg-white">
                    <div className="text-[10px] font-bold uppercase text-[#64748B] mb-1">Assinatura Digital</div>
                    <img src={sigUrl} alt="Assinatura" className="w-full max-h-28 object-contain" />
                  </div>
                )}
                {previewUrl && (
                  <div className="border border-[#DCE3EC] p-2 bg-[#F8FAFC]">
                    <div className="text-[10px] font-bold uppercase text-[#64748B] mb-1">Canhoto Digitalizado</div>
                    <img src={previewUrl} alt="Canhoto" className="w-full max-h-40 object-contain" />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Linha do tempo */}
          {eventos.length > 0 && (
            <div className="border border-[#CBD5E1] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#0F2C4C] border-b border-[#E2E8F0] pb-1 mb-2">
                Histórico de Movimentações
              </div>
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[10px] uppercase text-[#64748B]">
                    <th className="py-1 pr-2">Data / Hora</th>
                    <th className="py-1 pr-2">Evento</th>
                    <th className="py-1 pr-2">Local</th>
                    <th className="py-1">Detalhe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {eventos.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-1 pr-2 font-mono whitespace-nowrap">{formatTimestampBR(ev.createdAt)}</td>
                      <td className="py-1 pr-2 font-semibold">{ev.codigo} · {ev.titulo}</td>
                      <td className="py-1 pr-2">{ev.local || 'Operacional'}</td>
                      <td className="py-1 text-[#475569]">{ev.detalhe || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-2 text-[10px] text-[#64748B] flex items-center justify-between border-t border-[#E2E8F0]">
            <span>Emitido em {new Date().toLocaleString('pt-BR')}</span>
            <span>Documento eletrônico de acompanhamento e comprovação de entrega</span>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
