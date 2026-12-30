import React, { useEffect } from 'react';
import { Printer } from 'lucide-react';
import { formatBRL, formatDateBR } from '../../lib/tmsUtils';
import { Workspace } from '../../lib/types';
import { ModalShell, btnPrimaryCls, btnSecondaryCls } from '../UiPrimitives';

export interface ReciboItem {
  tipo: 'Minuta' | 'Manifesto';
  numero: string;
  rota: string;
  data: string;
  valorBase: number;
}

export interface ReciboDesconto {
  descricao: string;
  valor: number;
}

export function ReciboAcertoModal({
  open,
  workspace,
  beneficiario,
  cpf,
  vinculo,
  percentual,
  valorFixoEntrega,
  vencimento,
  itens,
  descontos,
  totalBruto,
  totalDescontos,
  totalLiquido,
  onClose,
}: {
  open: boolean;
  workspace?: Workspace | null;
  beneficiario: string;
  cpf?: string;
  vinculo?: string;
  percentual: number;
  valorFixoEntrega: number;
  vencimento: string;
  itens: ReciboItem[];
  descontos: ReciboDesconto[];
  totalBruto: number;
  totalDescontos: number;
  totalLiquido: number;
  onClose: () => void;
}) {
  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-recibo');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!open) return null;

  const handlePrint = () => {
    document.body.classList.add('printing-recibo');
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  return (
    <ModalShell
      open={open}
      title={`Recibo de Acerto de Frete — ${beneficiario || 'Beneficiário'}`}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-3">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DCE3EC]">
          <p className="text-xs text-[#475569]">
            Confira créditos, descontos e assinaturas antes de imprimir ou salvar em PDF.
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
          id="recibo-pdf-print-area"
          className="bg-white border border-[#CBD5E1] p-6 text-[#0F172A] space-y-4 text-xs"
        >
          {/* Cabeçalho */}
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
                Recibo de Acerto / Repasse
              </div>
              <div className="text-lg font-extrabold font-mono text-[#0F2C4C]">
                {formatBRL(totalLiquido)}
              </div>
              <div className="text-[11px] text-[#475569]">
                Vencimento: <span className="font-mono font-semibold">{formatDateBR(vencimento)}</span>
              </div>
            </div>
          </div>

          {/* Beneficiário */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8FAFC] border border-[#DCE3EC] p-3">
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Beneficiário</div>
              <div className="font-bold mt-0.5">{beneficiario || '—'}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">CPF / Documento</div>
              <div className="font-mono mt-0.5">{cpf || '—'}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748B]">Vínculo / Parâmetros</div>
              <div className="mt-0.5">
                {vinculo || 'Agregado / Terceiro'} · {percentual}% + {formatBRL(valorFixoEntrega)}/item
              </div>
            </div>
          </div>

          {/* Créditos / Itens */}
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wide text-[#0F2C4C] border-b border-[#CBD5E1] pb-1 mb-1.5">
              1. Documentos / Viagens Apuradas ({itens.length})
            </div>
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F2F6FB] border-b border-[#CBD5E1] text-[10px] uppercase text-[#334155]">
                  <th className="py-1.5 px-2">Tipo</th>
                  <th className="py-1.5 px-2">Número</th>
                  <th className="py-1.5 px-2">Rota</th>
                  <th className="py-1.5 px-2">Data</th>
                  <th className="py-1.5 px-2 text-right">Base cálculo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4]">
                {itens.map((it) => (
                  <tr key={`${it.tipo}-${it.numero}`}>
                    <td className="py-1.5 px-2 font-semibold">{it.tipo}</td>
                    <td className="py-1.5 px-2 font-mono">{it.numero}</td>
                    <td className="py-1.5 px-2">{it.rota}</td>
                    <td className="py-1.5 px-2 font-mono">{formatDateBR(it.data)}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatBRL(it.valorBase)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Descontos */}
          {descontos.length > 0 && (
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#991B1B] border-b border-[#FECACA] pb-1 mb-1.5">
                2. Descontos e Adiantamentos ({descontos.length})
              </div>
              <table className="w-full text-left border-collapse text-[11px]">
                <tbody className="divide-y divide-[#FEE2E2]">
                  {descontos.map((d, idx) => (
                    <tr key={`${d.descricao}-${idx}`}>
                      <td className="py-1.5 px-2">{d.descricao}</td>
                      <td className="py-1.5 px-2 text-right font-mono text-red-700 font-semibold">
                        - {formatBRL(d.valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Totais */}
          <div className="ml-auto max-w-xs border border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="text-[#475569]">Total bruto (repasse):</span>
              <span className="font-mono font-semibold">{formatBRL(totalBruto)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#475569]">Descontos / adiantamentos:</span>
              <span className="font-mono font-semibold text-red-700">- {formatBRL(totalDescontos)}</span>
            </div>
            <div className="flex justify-between border-t border-[#94A3B8] pt-1.5 text-sm font-extrabold text-[#0F2C4C]">
              <span>Líquido a pagar:</span>
              <span className="font-mono">{formatBRL(totalLiquido)}</span>
            </div>
          </div>

          {/* Declaração + Assinaturas */}
          <p className="text-[11px] text-[#475569] leading-relaxed pt-2">
            Declaro ter conferido e recebido (ou estar de acordo com o agendamento de pagamento) o valor líquido de{' '}
            <strong>{formatBRL(totalLiquido)}</strong> referente aos documentos discriminados acima, dando plena e geral quitação dos serviços prestados.
          </p>

          <div className="grid grid-cols-2 gap-8 pt-8 text-center text-[11px]">
            <div>
              <div className="border-t border-[#334155] pt-1 font-semibold">
                {workspace?.companyName || 'Transportadora'}
              </div>
              <div className="text-[10px] text-[#64748B]">Financeiro / Responsável</div>
            </div>
            <div>
              <div className="border-t border-[#334155] pt-1 font-semibold">
                {beneficiario || 'Beneficiário'}
              </div>
              <div className="text-[10px] text-[#64748B]">{cpf ? `CPF: ${cpf}` : 'Assinatura do recebedor'}</div>
            </div>
          </div>

          <div className="pt-2 text-[10px] text-[#64748B] flex items-center justify-between border-t border-[#E2E8F0]">
            <span>Emitido em {new Date().toLocaleString('pt-BR')}</span>
            <span>Acerto operacional de frete</span>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
