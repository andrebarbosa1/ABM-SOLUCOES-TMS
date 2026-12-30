import React, { useMemo, useState } from 'react';
import { Plus, Trash2, CheckCircle2, Download, Printer } from 'lucide-react';
import {
  DESPESA_CATEGORIAS,
  FINANCEIRO_STATUS_META,
  addDaysISO,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  generateDocId,
  generateSeqCode,
  todayISO,
} from '../../lib/tmsUtils';
import { bumpWorkspaceCounter, createRecord, deleteRecord, updateRecord } from '../../lib/tmsService';
import { FinanceiroEntry, FinanceiroKind, TmsDataState } from '../../lib/types';
import {
  EmptyState,
  Field,
  KpiMetric,
  ModalShell,
  PageHeader,
  Panel,
  SortHeader,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';
import { resolveFilialFields, useFilial } from '../FilialContext';
import { FaturaPdfModal } from '../financeiro/FaturaPdfModal';

export function FinanceiroScreen({
  uid,
  kind,
  data,
  onRefresh,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  kind: FinanceiroKind;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const { filiais: ctxFiliais, activeFilial } = useFilial();
  const isReceber = kind === 'receber';
  const [modalOpen, setModalOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'numero' | 'vencimento' | 'valor' | 'status'>('vencimento');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [categoria, setCategoria] = useState(isReceber ? 'Frete Rodoviário' : DESPESA_CATEGORIAS[0]);
  const [parceiro, setParceiro] = useState('');
  const [descricao, setDescricao] = useState('');
  const [referencia, setReferencia] = useState('');
  const [vencimento, setVencimento] = useState(addDaysISO(15));
  const [valor, setValor] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pdfEntries, setPdfEntries] = useState<FinanceiroEntry[]>([]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir(col === 'valor' ? 'desc' : 'asc');
    }
  };

  const items = useMemo(() => {
    const filtered = data.financeiro.filter((f) => f.kind === kind);
    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'valor') return (a.valor - b.valor) * mul;
      return String(a[sortBy] ?? '').localeCompare(String(b[sortBy] ?? '')) * mul;
    });
  }, [data.financeiro, kind, sortBy, sortDir]);

  const totals = useMemo(() => {
    const emAberto = items
      .filter((i) => i.status === 'aberto' || i.status === 'vencido')
      .reduce((acc, i) => acc + i.valor, 0);
    const pago = items
      .filter((i) => i.status === 'pago')
      .reduce((acc, i) => acc + i.valor, 0);
    const geral = items
      .filter((i) => i.status !== 'cancelado')
      .reduce((acc, i) => acc + i.valor, 0);
    return { emAberto, pago, geral };
  }, [items]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parceiro.trim() || Number(valor) <= 0) {
      onNotify('Informe parceiro e valor maior que zero.', 'error');
      return;
    }
    setSaving(true);
    try {
      const seqFat = data.workspace?.proximoFatura ?? 1001;
      const numero = isReceber ? generateSeqCode('FAT', seqFat) : generateSeqCode('DES');
      await createRecord('financeiro', generateDocId('FIN'), uid, {
        numero,
        kind,
        categoria: clampStr(categoria, 60),
        parceiro: clampStr(parceiro, 140),
        descricao: clampStr(descricao, 240),
        referencia: clampStr(referencia, 40),
        vencimento: clampStr(vencimento, 20),
        valor: clampNum(valor, 100000000),
        status: 'aberto',
        ...resolveFilialFields(activeFilial, ctxFiliais),
      });
      if (isReceber) {
        await bumpWorkspaceCounter(uid, 'proximoFatura', seqFat + 1).catch(() => {});
      }
      setModalOpen(false);
      setParceiro('');
      setDescricao('');
      setReferencia('');
      setValor('');
      await onRefresh();
      onNotify(`Lançamento ${numero} criado.`);
    } catch {
      onNotify('Erro ao salvar lançamento financeiro.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBaixar = async (entry: FinanceiroEntry) => {
    try {
      await updateRecord('financeiro', entry.id, { status: 'pago' });
      await onRefresh();
      onNotify(`${entry.numero} baixado como pago.`);
    } catch {
      onNotify('Falha ao baixar título.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        code={isReceber ? '610' : '620'}
        moduleName="Financeiro"
        title={isReceber ? 'Contas a Receber / Faturas' : 'Contas a Pagar / Despesas'}
        description={
          isReceber
            ? 'Controle faturas geradas pelas minutas (001), vencimentos, baixas e exportação CSV.'
            : 'Abastecimento, pedágio, manutenção, seguro RCTR-C, repasses (#630) e fretes terceiros.'
        }
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            {isReceber && selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setPdfEntries(items.filter((i) => selectedIds.includes(i.id)))
                }
                className={btnSecondaryCls}
              >
                <Printer className="w-3.5 h-3.5 text-[#1565C0]" />
                Fatura consolidada ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() =>
                exportToCsv(
                  `${isReceber ? 'contas-receber' : 'contas-pagar'}-${todayISO()}.csv`,
                  ['Título', 'Categoria', 'Parceiro', 'Descrição', 'Referência', 'Vencimento', 'Valor', 'Status'],
                  items.map((i) => [
                    i.numero,
                    i.categoria,
                    i.parceiro,
                    i.descricao ?? '',
                    i.referencia ?? '',
                    formatDateBR(i.vencimento),
                    i.valor.toFixed(2).replace('.', ','),
                    FINANCEIRO_STATUS_META[i.status].label,
                  ]),
                )
              }
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoria(isReceber ? 'Frete Rodoviário' : DESPESA_CATEGORIAS[0]);
                setModalOpen(true);
              }}
              className={btnPrimaryCls}
            >
              <Plus className="w-4 h-4" />
              {isReceber ? 'Nova fatura' : 'Nova despesa'}
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <KpiMetric
          label={isReceber ? 'Total a receber' : 'Total a pagar'}
          value={formatBRL(totals.emAberto)}
          accentClass={isReceber ? 'text-[#F26522]' : 'text-[#B45309]'}
        />
        <KpiMetric
          label={isReceber ? 'Total recebido' : 'Total pago'}
          value={formatBRL(totals.pago)}
          accentClass="text-[#15803D]"
        />
        <KpiMetric
          label="Volume movimentado"
          value={formatBRL(totals.geral)}
          meta={`${items.length} lançamentos`}
        />
      </div>

      <Panel>
        {items.length === 0 ? (
          <EmptyState
            title={isReceber ? 'Nenhuma fatura registrada' : 'Nenhuma despesa registrada'}
            description={
              isReceber
                ? 'As minutas emitidas com faturamento automático aparecem aqui automaticamente.'
                : 'Cadastre custos de frota, combustível, pedágios ou fechamento de terceiros.'
            }
            actionLabel={isReceber ? 'Lançar fatura' : 'Lançar despesa'}
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  {isReceber && (
                    <th className="py-2.5 px-3 w-9 text-center">
                      <input
                        type="checkbox"
                        aria-label="Selecionar todos"
                        checked={items.length > 0 && selectedIds.length === items.length}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.length === items.length ? [] : items.map((i) => i.id),
                          )
                        }
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-4">
                    <SortHeader label="Título" active={sortBy === 'numero'} dir={sortDir} onClick={() => toggleSort('numero')} />
                  </th>
                  <th className="py-2.5 px-4">Categoria</th>
                  <th className="py-2.5 px-4">{isReceber ? 'Cliente' : 'Fornecedor / Favorecido'}</th>
                  <th className="py-2.5 px-4">Referência</th>
                  <th className="py-2.5 px-4">
                    <SortHeader label="Vencimento" active={sortBy === 'vencimento'} dir={sortDir} onClick={() => toggleSort('vencimento')} />
                  </th>
                  <th className="py-2.5 px-4 text-right">
                    <SortHeader label="Valor" active={sortBy === 'valor'} dir={sortDir} onClick={() => toggleSort('valor')} align="right" />
                  </th>
                  <th className="py-2.5 px-4">
                    <SortHeader label="Status" active={sortBy === 'status'} dir={sortDir} onClick={() => toggleSort('status')} />
                  </th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {items.map((item) => {
                  const st = FINANCEIRO_STATUS_META[item.status];
                  return (
                    <tr key={item.id} className={selectedIds.includes(item.id) ? 'bg-[#DCEBFA]/70' : 'hover:bg-[#F3F8FD]'}>
                      {isReceber && (
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${item.numero}`}
                            checked={selectedIds.includes(item.id)}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                prev.includes(item.id)
                                  ? prev.filter((id) => id !== item.id)
                                  : [...prev, item.id],
                              )
                            }
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#1565C0] whitespace-nowrap">
                        {item.numero}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                        {item.categoria}
                      </td>
                      <td className="py-2.5 px-4 max-w-[230px]">
                        <div className="font-medium text-[#232E36] truncate">{item.parceiro}</div>
                        {item.descricao && (
                          <div className="text-[11px] text-slate-500 truncate">
                            {item.descricao}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {item.referencia || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDateBR(item.vencimento)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                        {formatBRL(item.valor)}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText label={st.label} colorClass={st.colorClass} />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2.5">
                        {isReceber && (
                          <button
                            type="button"
                            onClick={() => setPdfEntries([item])}
                            title="Visualizar e salvar fatura em PDF"
                            className="inline-flex items-center gap-1 text-[#1565C0] hover:underline font-semibold cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        )}
                        {item.status !== 'pago' && item.status !== 'cancelado' && (
                          <button
                            type="button"
                            onClick={() => void handleBaixar(item)}
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-medium cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Baixar
                          </button>
                        )}
                        {item.status === 'aberto' && (
                          <button
                            type="button"
                            aria-label={`Excluir ${item.numero}`}
                            onClick={() =>
                              void deleteRecord('financeiro', item.id).then(() => {
                                void onRefresh();
                                onNotify('Lançamento excluído.');
                              })
                            }
                            className="text-red-600 hover:text-red-800 inline-flex align-middle cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#EEF1F4] border-t border-[#CBD5E1] text-[11px] font-semibold text-[#232E36]">
                <tr>
                  <td colSpan={isReceber ? 6 : 5} className="py-2 px-4">
                    Total ({items.length} títulos · em aberto {formatBRL(totals.emAberto)})
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums text-[#0F2438]">
                    {formatBRL(totals.geral)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell
        open={modalOpen}
        title={isReceber ? 'Nova Fatura a Receber' : 'Nova Despesa a Pagar'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Categoria" required>
              {isReceber ? (
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className={inputCls}
                >
                  <option value="Frete Rodoviário">Frete Rodoviário</option>
                  <option value="Frete Aéreo">Frete Aéreo</option>
                  <option value="Armazenagem">Armazenagem</option>
                  <option value="Outros Serviços">Outros Serviços</option>
                </select>
              ) : (
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className={inputCls}
                >
                  {DESPESA_CATEGORIAS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={isReceber ? 'Cliente / Pagador' : 'Fornecedor / Favorecido'} required>
              <input
                type="text"
                required
                maxLength={140}
                list="fin-clients"
                value={parceiro}
                onChange={(e) => setParceiro(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Valor (R$)" required>
              <input
                type="number"
                min={0.01}
                step={0.01}
                required
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Vencimento" required>
              <input
                type="date"
                required
                value={vencimento}
                onChange={(e) => setVencimento(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Referência (Minuta / MDF-e / NF)">
              <input
                type="text"
                maxLength={40}
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                placeholder="Ex: MIN-4821"
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Descrição">
              <input
                type="text"
                maxLength={240}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <datalist id="fin-clients">
            {data.clients.map((c) => (
              <option key={c.id} value={c.razaoSocial} />
            ))}
          </datalist>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar lançamento'}
            </button>
          </div>
        </form>
      </ModalShell>

      <FaturaPdfModal
        open={pdfEntries.length > 0}
        entries={pdfEntries}
        data={data}
        onClose={() => setPdfEntries([])}
      />
    </div>
  );
}
