import { useMemo, useState } from 'react';
import { Banknote, CheckSquare, Plus, Printer, Trash2 } from 'lucide-react';
import { Driver, Manifesto, Minuta, ScreenCode, Workspace } from '../../lib/types';
import {
  addDaysISO,
  clampStr,
  formatBRL,
  formatDateBR,
  generateDocId,
  generateSeqCode,
} from '../../lib/tmsUtils';
import { createRecord } from '../../lib/tmsService';
import { ReciboAcertoModal, ReciboDesconto } from '../documentos/ReciboAcertoModal';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  EmptyState,
  Field,
  inputCls,
  PageHeader,
  Panel,
} from '../UiPrimitives';

export function FechamentoScreen({
  uid,
  workspace,
  drivers,
  minutas,
  manifestos,
  onChanged,
  onNavigate,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  workspace?: Workspace | null;
  drivers: Driver[];
  minutas: Minuta[];
  manifestos: Manifesto[];
  onChanged: () => Promise<void>;
  onNavigate: (code: ScreenCode) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [parceiro, setParceiro] = useState(drivers[0]?.nome ?? '');
  const [percentual, setPercentual] = useState('12');
  const [valorFixoEntrega, setValorFixoEntrega] = useState('0');
  const [vencimento, setVencimento] = useState(addDaysISO(5));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [descontos, setDescontos] = useState<ReciboDesconto[]>([]);
  const [descLabel, setDescLabel] = useState('');
  const [descValor, setDescValor] = useState('');
  const [reciboOpen, setReciboOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Itens elegíveis para fechamento: minutas entregues + manifestos encerrados
  const elegiveis = useMemo(() => {
    const items: Array<{
      id: string;
      tipo: 'Minuta' | 'Manifesto';
      numero: string;
      rota: string;
      data: string;
      responsavel: string;
      valorBase: number;
    }> = [];

    manifestos
      .filter((m) => m.status === 'encerrado' || m.status === 'em_viagem')
      .forEach((m) => {
        items.push({
          id: `MDF:${m.id}`,
          tipo: 'Manifesto',
          numero: m.numero,
          rota: `${m.origem} → ${m.destino}`,
          data: m.dataSaida,
          responsavel: m.motoristaNome,
          valorBase: m.freteTerceiro && m.freteTerceiro > 0 ? m.freteTerceiro : m.valorCargaTotal * 0.05,
        });
      });

    minutas
      .filter((m) => m.status === 'entregue')
      .forEach((m) => {
        items.push({
          id: `MIN:${m.id}`,
          tipo: 'Minuta',
          numero: m.numero,
          rota: `${m.origem} → ${m.destino}`,
          data: m.dataEntrega || m.previsaoEntrega,
          responsavel: m.destinatario,
          valorBase: m.valorFrete,
        });
      });

    return items;
  }, [manifestos, minutas]);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    if (selectedIds.length === elegiveis.length) setSelectedIds([]);
    else setSelectedIds(elegiveis.map((i) => i.id));
  };

  const selectedItems = elegiveis.filter((i) => selectedIds.includes(i.id));
  const somaBase = selectedItems.reduce((s, i) => s + i.valorBase, 0);
  const pctNum = Math.max(0, Number(String(percentual).replace(',', '.')) || 0);
  const fixoNum = Math.max(0, Number(String(valorFixoEntrega).replace(',', '.')) || 0);
  const totalBruto = Number(((somaBase * pctNum) / 100 + selectedItems.length * fixoNum).toFixed(2));
  const totalDescontos = Number(descontos.reduce((s, d) => s + d.valor, 0).toFixed(2));
  const totalRepasse = Math.max(0, Number((totalBruto - totalDescontos).toFixed(2)));
  const matchedDriver = drivers.find((d) => d.nome.trim().toLowerCase() === parceiro.trim().toLowerCase());

  const handleAddDesconto = () => {
    const val = Math.max(0, Number(String(descValor).replace(',', '.')) || 0);
    if (!descLabel.trim() || val <= 0) {
      onNotify('Informe descrição e valor do desconto/adiantamento.', 'err');
      return;
    }
    setDescontos((prev) => [...prev, { descricao: descLabel.trim(), valor: val }]);
    setDescLabel('');
    setDescValor('');
  };

  const handleGerarTitulo = async () => {
    if (!parceiro.trim()) {
      onNotify('Informe o motorista ou agente beneficiário.', 'err');
      return;
    }
    if (selectedItems.length === 0) {
      onNotify('Selecione ao menos uma minuta entregue ou manifesto.', 'err');
      return;
    }
    if (totalRepasse <= 0) {
      onNotify('O valor líquido de repasse deve ser maior que zero.', 'err');
      return;
    }
    setSaving(true);
    try {
      const refs = selectedItems.map((i) => i.numero).join(', ');
      const descTxt = totalDescontos > 0 ? ` | Desc.: ${formatBRL(totalDescontos)}` : '';
      await createRecord('financeiro', generateDocId('FIN'), uid, {
        numero: generateSeqCode('REP'),
        kind: 'pagar',
        categoria: 'Comissão / Repasse',
        parceiro: clampStr(parceiro, 140),
        descricao: clampStr(
          `Fechamento (${selectedItems.length} item/ns · ${pctNum}% + R$ ${fixoNum.toFixed(2)}/un${descTxt}): ${refs}`,
          240,
        ),
        referencia: clampStr(selectedItems[0]?.numero, 40),
        vencimento: clampStr(vencimento, 20),
        valor: totalRepasse,
        status: 'aberto',
      });
      setSelectedIds([]);
      setDescontos([]);
      await onChanged();
      onNotify(`Repasse líquido de ${formatBRL(totalRepasse)} enviado ao Contas a Pagar (#620)!`);
      onNavigate('620');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao gerar fechamento.', 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        code="630"
        moduleName="Financeiro"
        title="Fechamento & Repasses"
        description="Apuração de comissão sobre minutas entregues e manifestos para pagamento direto ao motorista ou agente."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel className="lg:col-span-2 overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#D4DCE4] flex items-center justify-between">
            <div className="text-xs font-bold text-[#232E36]">
              Documentos elegíveis ({elegiveis.length})
            </div>
            {elegiveis.length > 0 && (
              <button
                type="button"
                onClick={toggleAll}
                className="text-[11px] font-semibold text-[#1565C0] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                {selectedIds.length === elegiveis.length ? 'Desmarcar todos' : 'Selecionar todos'}
              </button>
            )}
          </div>

          {elegiveis.length === 0 ? (
            <EmptyState
              title="Nenhum documento elegível"
              description="Marque minutas como Entregue (#126) ou encerre/emita manifestos (#129) para apurar repasses."
              actionLabel="Ir para Rastreamento (#126)"
              onAction={() => onNavigate('126')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <tr>
                    <th className="py-2 px-3 w-8" />
                    <th className="py-2 px-3">Tipo</th>
                    <th className="py-2 px-3">Número</th>
                    <th className="py-2 px-3">Rota</th>
                    <th className="py-2 px-3">Data</th>
                    <th className="py-2 px-3 text-right">Base cálculo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {elegiveis.map((item, idx) => {
                    const checked = selectedIds.includes(item.id);
                    return (
                      <tr
                        key={item.id}
                        onClick={() => toggleItem(item.id)}
                        className={`cursor-pointer ${
                          checked ? 'bg-orange-50' : idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'
                        } hover:bg-orange-50/60`}
                      >
                        <td className="py-2 px-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {}}
                            className="accent-[#F26522]"
                          />
                        </td>
                        <td className="py-2 px-3 font-semibold text-[#232E36]">{item.tipo}</td>
                        <td className="py-2 px-3 font-mono font-semibold text-[#1565C0]">{item.numero}</td>
                        <td className="py-2 px-3 text-slate-600">{item.rota}</td>
                        <td className="py-2 px-3 font-mono tabular-nums">{formatDateBR(item.data)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                          {formatBRL(item.valorBase)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="p-4 h-fit space-y-3">
          <div className="border-b border-[#E2E8F0] pb-2">
            <h2 className="text-sm font-bold text-[#232E36]">Parâmetros do Repasse</h2>
            <p className="text-[11px] text-slate-500">Gera título automático no Contas a Pagar (#620).</p>
          </div>

          <Field label="Motorista / Agente beneficiário" required>
            <input
              list="fechamento-motoristas"
              value={parceiro}
              onChange={(e) => setParceiro(e.target.value)}
              placeholder="Nome do motorista ou agente"
              className={inputCls}
            />
            <datalist id="fechamento-motoristas">
              {drivers.map((d) => (
                <option key={d.id} value={d.nome}>{d.vinculo}</option>
              ))}
            </datalist>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Comissão (%)">
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={percentual}
                onChange={(e) => setPercentual(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Fixo / entrega (R$)">
              <input
                type="number"
                step="1"
                min="0"
                value={valorFixoEntrega}
                onChange={(e) => setValorFixoEntrega(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>

          <Field label="Vencimento do pagamento">
            <input
              type="date"
              value={vencimento}
              onChange={(e) => setVencimento(e.target.value)}
              className={inputCls}
            />
          </Field>

          {/* Descontos e Adiantamentos */}
          <div className="border-t border-[#E2E8F0] pt-2.5 space-y-2">
            <div className="text-[11px] font-bold text-[#232E36]">Descontos / Adiantamentos</div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={descLabel}
                onChange={(e) => setDescLabel(e.target.value)}
                placeholder="Ex.: Vale combustível, adiantamento"
                className={`${inputCls} flex-1 text-[11px]`}
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={descValor}
                onChange={(e) => setDescValor(e.target.value)}
                placeholder="R$"
                className={`${inputCls} w-20 font-mono text-[11px]`}
              />
              <button
                type="button"
                onClick={handleAddDesconto}
                className={`${btnSecondaryCls} px-2`}
                title="Adicionar desconto"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {descontos.length > 0 && (
              <div className="space-y-1 text-[11px]">
                {descontos.map((d, idx) => (
                  <div key={`${d.descricao}-${idx}`} className="flex items-center justify-between bg-red-50/70 border border-red-200 px-2 py-1 rounded-[2px]">
                    <span className="truncate">{d.descricao}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono font-semibold text-red-700">- {formatBRL(d.valor)}</span>
                      <button
                        type="button"
                        onClick={() => setDescontos((p) => p.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#EEF1F4] border border-[#D4DCE4] rounded p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Itens selecionados:</span>
              <span className="font-mono font-semibold">{selectedItems.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Base de cálculo:</span>
              <span className="font-mono font-semibold">{formatBRL(somaBase)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Total bruto (repasse):</span>
              <span className="font-mono font-semibold">{formatBRL(totalBruto)}</span>
            </div>
            {totalDescontos > 0 && (
              <div className="flex justify-between text-red-700">
                <span>Descontos / adiant.:</span>
                <span className="font-mono font-semibold">- {formatBRL(totalDescontos)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#CBD5E1] pt-1.5 text-sm font-bold text-[#232E36]">
              <span>Líquido a pagar:</span>
              <span className="font-mono text-[#F26522]">{formatBRL(totalRepasse)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setReciboOpen(true)}
            disabled={selectedItems.length === 0}
            className={`${btnSecondaryCls} w-full py-2 justify-center`}
          >
            <Printer className="w-4 h-4" />
            Gerar Recibo de Acerto (PDF)
          </button>

          <button
            type="button"
            onClick={handleGerarTitulo}
            disabled={saving || selectedItems.length === 0 || totalRepasse <= 0}
            className={`${btnPrimaryCls} w-full py-2.5`}
          >
            <Banknote className="w-4 h-4" />
            {saving ? 'Gerando título...' : 'Gerar conta a pagar (#620)'}
          </button>
        </Panel>
      </div>

      <ReciboAcertoModal
        open={reciboOpen}
        workspace={workspace}
        beneficiario={parceiro}
        cpf={matchedDriver?.cpf}
        vinculo={matchedDriver?.vinculo}
        percentual={pctNum}
        valorFixoEntrega={fixoNum}
        vencimento={vencimento}
        itens={selectedItems}
        descontos={descontos}
        totalBruto={totalBruto}
        totalDescontos={totalDescontos}
        totalLiquido={totalRepasse}
        onClose={() => setReciboOpen(false)}
      />
    </div>
  );
}
