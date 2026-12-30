import React, { useEffect, useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { formatBRL, formatDateBR, todayISO } from '../../lib/tmsUtils';
import { FinanceiroEntry, TmsDataState } from '../../lib/types';
import { useFilial } from '../FilialContext';
import {
  Field,
  ModalShell,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

export function FaturaPdfModal({
  open,
  entries,
  data,
  onClose,
}: {
  open: boolean;
  entries: FinanceiroEntry[];
  data: TmsDataState;
  onClose: () => void;
}) {
  const { activeFilial } = useFilial();
  const [numeroFatura, setNumeroFatura] = useState('');
  const [dataEmissao, setDataEmissao] = useState(todayISO());
  const [vencimento, setVencimento] = useState(todayISO());
  const [instrucoesPagamento, setInstrucoesPagamento] = useState('');
  const [observacoes, setObservacoes] = useState('');

  useEffect(() => {
    if (!open || entries.length === 0) return;
    const first = entries[0];
    setNumeroFatura(
      entries.length === 1
        ? first.numero
        : `FAT-CONS-${String(Date.now()).slice(-5)}`,
    );
    setDataEmissao(todayISO());
    setVencimento(first.vencimento || todayISO());
    setInstrucoesPagamento(
      'Pagamento via PIX / transferência bancária. Envie o comprovante para o setor financeiro.',
    );
    setObservacoes('');
  }, [open, entries]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-fatura');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  const primaryClient = useMemo(() => {
    if (entries.length === 0) return null;
    const name = (entries[0].parceiro || '').trim().toLowerCase();
    return (
      data.clients.find(
        (c) =>
          c.razaoSocial.trim().toLowerCase() === name ||
          (c.nomeFantasia || '').trim().toLowerCase() === name,
      ) ?? null
    );
  }, [entries, data.clients]);

  const enrichedItems = useMemo(() => {
    return entries.map((e) => {
      const ref = (e.referencia || '').trim().toUpperCase();
      const minuta = ref
        ? data.minutas.find((m) => m.numero.toUpperCase() === ref)
        : undefined;
      return { entry: e, minuta };
    });
  }, [entries, data.minutas]);

  const totalGeral = useMemo(
    () => entries.reduce((sum, e) => sum + (Number(e.valor) || 0), 0),
    [entries],
  );

  const uniquePartners = useMemo(
    () => Array.from(new Set(entries.map((e) => e.parceiro))),
    [entries],
  );

  const companyName =
    data.workspace?.companyName || data.workspace?.nomeSistema || 'Transportadora';
  const companyCnpj = (activeFilial && !activeFilial.isTodas && activeFilial.cnpj) || data.workspace?.cnpj || '';
  const companyIe = (activeFilial && !activeFilial.isTodas && activeFilial.ie) || data.workspace?.ie || '';
  const companyRntrc = (activeFilial && !activeFilial.isTodas && activeFilial.rntrc) || data.workspace?.rntrc || '';
  const companyPhone = (activeFilial && !activeFilial.isTodas && activeFilial.telefone) || data.workspace?.telefone || '';
  const companyCity =
    (activeFilial && !activeFilial.isTodas && activeFilial.cidadeUf) ||
    [data.workspace?.city, data.workspace?.state].filter(Boolean).join(' / ');
  const branchLabel =
    activeFilial && !activeFilial.isTodas ? activeFilial.nome : 'Matriz / Consolidado';

  const handlePrintPdf = () => {
    document.body.classList.add('printing-fatura');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.classList.remove('printing-fatura');
      }, 600);
    }, 80);
  };

  if (!open || entries.length === 0) return null;

  return (
    <ModalShell
      open={open}
      title={entries.length > 1 ? `Fatura Consolidada (${entries.length} títulos)` : `Fatura / Recibo — ${entries[0].numero}`}
      subtitle="Visualização A4 pronta para salvar em PDF"
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-3">
        {/* Campos editáveis antes da impressão */}
        <div className="bg-white border border-[#94ACC7] rounded-[2px] p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 no-print">
          <Field label="Nº da Fatura">
            <input
              type="text"
              value={numeroFatura}
              onChange={(e) => setNumeroFatura(e.target.value)}
              className={`${inputCls} font-mono font-semibold`}
            />
          </Field>
          <Field label="Data de Emissão">
            <input
              type="date"
              value={dataEmissao}
              onChange={(e) => setDataEmissao(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </Field>
          <Field label="Vencimento">
            <input
              type="date"
              value={vencimento}
              onChange={(e) => setVencimento(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </Field>
          <div className="sm:col-span-3">
            <Field label="Instruções de pagamento / Chave PIX / Banco">
              <input
                type="text"
                value={instrucoesPagamento}
                onChange={(e) => setInstrucoesPagamento(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="sm:col-span-3">
            <Field label="Observações adicionais (opcional)">
              <input
                type="text"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex.: Referente aos serviços prestados na quinzena."
                className={inputCls}
              />
            </Field>
          </div>
        </div>

        {/* Folha A4 imprimível */}
        <div
          id="fatura-pdf-print-area"
          className="bg-white border border-[#94ACC7] p-6 text-[#0F172A] space-y-5 shadow-sm"
        >
          {/* Cabeçalho da Empresa */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-[#1E3246]">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2.5">
                {data.workspace?.logoUrl && (
                  <img
                    src={data.workspace.logoUrl}
                    alt={companyName}
                    referrerPolicy="no-referrer"
                    className="h-10 w-auto object-contain"
                  />
                )}
                <div>
                  <h2 className="text-lg font-bold text-[#0F2438] leading-tight">
                    {companyName}
                  </h2>
                  <div className="text-[11px] text-[#45607B]">
                    Unidade: {branchLabel}
                    {companyCity ? ` · ${companyCity}` : ''}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-[#354E68] pt-1 font-mono tabular-nums">
                {companyCnpj && <span className="mr-3">CNPJ: {companyCnpj}</span>}
                {companyIe && <span className="mr-3">IE: {companyIe}</span>}
                {companyRntrc && <span className="mr-3">RNTRC: {companyRntrc}</span>}
                {companyPhone && <span>Tel.: {companyPhone}</span>}
              </div>
            </div>

            <div className="text-left sm:text-right border border-[#94ACC7] bg-[#F6F9FC] px-3.5 py-2 rounded-[2px] min-w-[200px]">
              <div className="text-[10px] font-bold text-[#45607B] uppercase tracking-wider">
                Fatura de Cobrança
              </div>
              <div className="text-base font-bold font-mono text-[#0F2438]">
                {numeroFatura || '—'}
              </div>
              <div className="text-[11px] text-[#354E68] font-mono tabular-nums mt-0.5">
                Emissão: {formatDateBR(dataEmissao)}
              </div>
              <div className="text-[11px] font-bold text-[#C2410C] font-mono tabular-nums">
                Vencimento: {formatDateBR(vencimento)}
              </div>
            </div>
          </div>

          {/* Dados do Sacado / Cliente */}
          <div className="border border-[#CBD5E1] bg-[#FAFCFF] p-3 text-[12px] grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <div className="text-[10px] font-bold text-[#45607B] uppercase">
                Pagador / Sacado
              </div>
              <div className="font-bold text-[#0F2438] mt-0.5">
                {uniquePartners.length === 1
                  ? uniquePartners[0]
                  : `${uniquePartners[0]} (+${uniquePartners.length - 1})`}
              </div>
              {primaryClient?.documento && (
                <div className="text-[11px] font-mono text-[#354E68]">
                  CNPJ/CPF: {primaryClient.documento}
                  {primaryClient.ie ? ` · IE: ${primaryClient.ie}` : ''}
                </div>
              )}
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#45607B] uppercase">
                Endereço / Contato
              </div>
              <div className="text-[11px] text-[#354E68] mt-0.5">
                {primaryClient
                  ? [
                      primaryClient.endereco,
                      primaryClient.bairro,
                      [primaryClient.cidade, primaryClient.uf].filter(Boolean).join('/'),
                      primaryClient.cep ? `CEP ${primaryClient.cep}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Endereço não informado no cadastro'
                  : 'Cliente não vinculado ao cadastro geral'}
              </div>
              {primaryClient?.email && (
                <div className="text-[11px] text-[#45607B]">{primaryClient.email}</div>
              )}
            </div>
          </div>

          {/* Itens da Fatura */}
          <div>
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#1E3246] text-white font-semibold">
                  <th className="py-2 px-2.5">Título</th>
                  <th className="py-2 px-2.5">Ref. / Minuta</th>
                  <th className="py-2 px-2.5">Descrição / Rota</th>
                  <th className="py-2 px-2.5">Venc. Orig.</th>
                  <th className="py-2 px-2.5 text-right">Valor (R$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CBD5E1] border border-[#CBD5E1]">
                {enrichedItems.map(({ entry, minuta }) => (
                  <tr key={entry.id}>
                    <td className="py-2 px-2.5 font-mono font-bold text-[#0F2438] whitespace-nowrap">
                      {entry.numero}
                    </td>
                    <td className="py-2 px-2.5 font-mono text-[#354E68] whitespace-nowrap">
                      {entry.referencia || '—'}
                      {minuta?.numeroNfe && (
                        <div className="text-[10px] text-[#4B637C]">NF {minuta.numeroNfe}</div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-[#1E293B]">
                      <div>{entry.descricao || entry.categoria}</div>
                      {minuta && (
                        <div className="text-[10px] text-[#4B637C]">
                          {minuta.origem} → {minuta.destino} · {minuta.volumes} vol. · {minuta.pesoKg.toFixed(1)} kg
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 font-mono tabular-nums text-[#354E68] whitespace-nowrap">
                      {formatDateBR(entry.vencimento)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#0F2438] whitespace-nowrap">
                      {formatBRL(entry.valor)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#EEF4FB] border border-[#94ACC7] font-bold">
                  <td colSpan={4} className="py-2.5 px-2.5 text-right text-[12px] text-[#0F2438]">
                    TOTAL DA FATURA ({entries.length} {entries.length === 1 ? 'item' : 'itens'}):
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[14px] text-[#0F2438] whitespace-nowrap">
                    {formatBRL(totalGeral)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Instruções e Observações */}
          <div className="border border-[#CBD5E1] p-3 text-[11px] space-y-1.5">
            <div>
              <span className="font-bold text-[#0F2438]">Instruções de pagamento: </span>
              <span className="text-[#354E68]">{instrucoesPagamento || '—'}</span>
            </div>
            {observacoes && (
              <div>
                <span className="font-bold text-[#0F2438]">Observações: </span>
                <span className="text-[#354E68]">{observacoes}</span>
              </div>
            )}
          </div>

          {/* Assinaturas */}
          <div className="grid grid-cols-2 gap-8 pt-6 text-[11px] text-center text-[#354E68]">
            <div className="border-t border-[#64748B] pt-1.5">
              {companyName}
              <div className="text-[10px] text-[#64748B]">Emitente</div>
            </div>
            <div className="border-t border-[#64748B] pt-1.5">
              {uniquePartners[0] || 'Cliente / Pagador'}
              <div className="text-[10px] text-[#64748B]">Aceite / Recebimento</div>
            </div>
          </div>
        </div>

        {/* Botões de ação */}
        <div className="flex items-center justify-end gap-2 pt-1 no-print">
          <button type="button" onClick={onClose} className={btnSecondaryCls}>
            Fechar
          </button>
          <button type="button" onClick={handlePrintPdf} className={btnPrimaryCls}>
            <Printer className="w-3.5 h-3.5" />
            Imprimir / Salvar PDF
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
