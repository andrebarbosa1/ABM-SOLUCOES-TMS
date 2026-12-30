import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FolderCog,
  Plus,
  Printer,
  Receipt,
  Settings,
  Table2,
  TrendingUp,
  Truck,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { createRecord, updateRecord } from '../../lib/tmsService';
import { addDaysISO, exportToCsv, formatBRL, formatDateBR, todayISO } from '../../lib/tmsUtils';
import { FinanceiroEntry, ScreenCode, TmsDataState } from '../../lib/types';
import { ClientesScreen } from '../screens/CadastrosScreens';
import { FechamentoScreen } from '../screens/FechamentoScreen';
import { FinanceiroScreen } from '../screens/FinanceiroScreen';
import { DreFilialPlacaView } from '../financeiro/DreFilialPlacaView';
import { FluxoCaixaView } from '../financeiro/FluxoCaixaView';
import { FaturaPdfModal } from '../financeiro/FaturaPdfModal';
import { usePermissions } from '../PermissionsContext';
import { ModuleMenuTab, ModuleTopNav } from './ModuleTopNav';

const FINANCEIRO_TABS: ModuleMenuTab[] = [
  { key: 'cadastros', label: 'Cadastros', icon: <Settings className="w-3.5 h-3.5 text-[#354E68]" /> },
  { key: 'lancamentos', label: 'Contas a Pagar', icon: <Wallet className="w-3.5 h-3.5 text-[#354E68]" /> },
  { key: 'faturamento', label: 'Contas a Receber', icon: <Receipt className="w-3.5 h-3.5 text-[#354E68]" /> },
  { key: 'dre', label: 'DRE Filial/Placa', icon: <BarChart3 className="w-3.5 h-3.5 text-[#354E68]" /> },
  { key: 'fluxo', label: 'Fluxo de Caixa', icon: <TrendingUp className="w-3.5 h-3.5 text-[#354E68]" /> },
  { key: 'contrafatura', label: 'Fechamento', icon: <FileText className="w-3.5 h-3.5 text-[#354E68]" /> },
  { key: 'notas', label: 'Notas (NFS-e)', icon: <FolderCog className="w-3.5 h-3.5 text-[#354E68]" /> },
  { key: 'cfe', label: 'CF-e', icon: <Truck className="w-3.5 h-3.5 text-[#354E68]" /> },
  { key: 'relatorios', label: 'Relatórios', icon: <Table2 className="w-3.5 h-3.5 text-[#354E68]" /> },
];

function NotasServico150View({
  uid,
  data,
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const defaultStart = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }, []);
  const [unidade, setUnidade] = useState('TODAS');
  const [statusFiltro, setStatusFiltro] = useState('TODOS');
  const [clienteFiltro, setClienteFiltro] = useState('');
  const [tipoData, setTipoData] = useState('Data de Emissao');
  const [dtIni, setDtIni] = useState(defaultStart);
  const [dtFim, setDtFim] = useState(todayISO());
  const [servicoFiltro, setServicoFiltro] = useState('TODOS');
  const [campoBusca, setCampoBusca] = useState('NUMERO');
  const [valorBusca, setValorBusca] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showNewModal, setShowNewModal] = useState(false);
  const [pdfEntries, setPdfEntries] = useState<FinanceiroEntry[]>([]);

  const [newParceiro, setNewParceiro] = useState('');
  const [newRef, setNewRef] = useState('');
  const [newValor, setNewValor] = useState('0');
  const [newDesc, setNewDesc] = useState('NFS-e de Prestação de Serviço de Transporte');
  const [saving, setSaving] = useState(false);

  const baseUnidade = data.workspace?.state ? `MATRIZ - ${data.workspace.state}` : 'MATRIZ';

  const rows = useMemo(() => {
    return data.financeiro.filter((f) => f.kind === 'receber').filter((f) => {
      if (statusFiltro === 'ABERTO' && f.status !== 'aberto') return false;
      if (statusFiltro === 'PAGO' && f.status !== 'pago') return false;
      if (statusFiltro === 'VENCIDO' && f.status !== 'vencido') return false;
      if (statusFiltro === 'CANCELADO' && f.status !== 'cancelado') return false;
      if (clienteFiltro.trim() && !f.parceiro.toLowerCase().includes(clienteFiltro.trim().toLowerCase())) {
        return false;
      }
      if (valorBusca.trim()) {
        const q = valorBusca.trim().toLowerCase();
        if (campoBusca === 'NUMERO' && !f.numero.toLowerCase().includes(q)) return false;
        if (campoBusca === 'MINUTA' && !(f.referencia || '').toLowerCase().includes(q)) return false;
        if (campoBusca === 'CLIENTE' && !f.parceiro.toLowerCase().includes(q)) return false;
      }
      if (dtIni && f.vencimento && f.vencimento < dtIni) return false;
      if (dtFim && f.vencimento && f.vencimento > addDaysISO(90)) return false;
      return true;
    });
  }, [data.financeiro, statusFiltro, clienteFiltro, valorBusca, campoBusca, dtIni, dtFim]);

  const totalValor = useMemo(() => rows.reduce((s, r) => s + (r.valor || 0), 0), [rows]);

  const toggleAll = () => {
    if (selectedIds.length === rows.length && rows.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map((r) => r.id));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateNfse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newParceiro.trim() || (Number(newValor) || 0) <= 0) {
      onNotify('Informe o cliente e um valor maior que zero.', 'error');
      return;
    }
    setSaving(true);
    try {
      const seq = (data.financeiro.length || 0) + 1;
      const numero = `NFS-${String(seq).padStart(5, '0')}`;
      await createRecord('financeiro', `nfse-${Date.now()}`, uid, {
        numero,
        kind: 'receber',
        categoria: 'NFS-e / Frete',
        parceiro: newParceiro.trim().slice(0, 140),
        descricao: newDesc.trim().slice(0, 240),
        referencia: newRef.trim().slice(0, 40),
        vencimento: dtFim || todayISO(),
        valor: Number(newValor) || 0,
        status: 'aberto',
      });
      await onRefresh();
      setShowNewModal(false);
      setNewParceiro('');
      setNewRef('');
      setNewValor('0');
      onNotify(`NFS-e ${numero} incluída com sucesso.`);
    } catch {
      onNotify('Erro ao incluir NFS-e.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCopySelected = async () => {
    const src: FinanceiroEntry | undefined = rows.find((r) => selectedIds.includes(r.id));
    if (!src) {
      onNotify('Selecione uma nota na lista para copiar.', 'error');
      return;
    }
    try {
      const numero = `NFS-${String((data.financeiro.length || 0) + 1).padStart(5, '0')}`;
      await createRecord('financeiro', `nfse-${Date.now()}`, uid, {
        numero,
        kind: 'receber',
        categoria: src.categoria,
        parceiro: src.parceiro,
        descricao: src.descricao || 'Cópia de NFS-e',
        referencia: src.referencia || '',
        vencimento: todayISO(),
        valor: src.valor,
        status: 'aberto',
      });
      await onRefresh();
      onNotify(`Cópia ${numero} gerada a partir de ${src.numero}.`);
    } catch {
      onNotify('Erro ao copiar NFS-e.', 'error');
    }
  };

  const handleAuthorizeBatch = async () => {
    if (selectedIds.length === 0) {
      onNotify('Selecione ao menos uma nota para autorizar/baixar.', 'error');
      return;
    }
    try {
      for (const id of selectedIds) {
        await updateRecord('financeiro', id, { status: 'pago' });
      }
      setSelectedIds([]);
      await onRefresh();
      onNotify(`${selectedIds.length} NFS-e(s) autorizada(s) / quitada(s).`);
    } catch {
      onNotify('Erro ao atualizar status das notas.', 'error');
    }
  };

  const handleExportExcel = () => {
    exportToCsv(
      'notas_fiscais_servico_150.csv',
      ['COD', 'DATA', 'UNIDADE', 'NUMERO', 'RPS', 'FATURA', 'LANCAMENTO', 'MINUTA', 'CLIENTE', 'VALOR', 'STATUS'],
      rows.map((r, i) => [
        String(i + 1),
        formatDateBR(r.vencimento),
        baseUnidade,
        r.numero,
        `RPS-${i + 101}`,
        r.numero,
        r.categoria,
        r.referencia || '',
        r.parceiro,
        r.valor.toFixed(2),
        r.status.toUpperCase(),
      ]),
    );
    onNotify('Planilha de NFS-e exportada (CSV).');
  };

  return (
    <div className="space-y-2 text-[#222]">
      {/* Top Row: Filter card on left, Action buttons on right */}
      <div className="flex flex-wrap lg:flex-nowrap items-end justify-between gap-3">
        <div className="w-full lg:max-w-[660px] bg-white border border-[#94ACC7] rounded-[2px] p-3">
          <h2 className="text-[13px] font-bold text-[#0F2438] border-b border-[#C5D5E8] pb-1 mb-2">
            150 - Notas Fiscais de Serviço
          </h2>
          <div className="grid grid-cols-12 gap-2 text-[11px]">
            <div className="col-span-6 sm:col-span-3">
              <label className="block text-[10px] font-bold mb-0.5">Unidade</label>
              <select
                value={unidade}
                onChange={(e) => setUnidade(e.target.value)}
                className="h-[24px] w-full border border-[#B8B8B8] bg-white px-1 text-[11px]"
              >
                <option value="TODAS">TODAS</option>
                <option value={baseUnidade}>{baseUnidade}</option>
              </select>
            </div>
            <div className="col-span-6 sm:col-span-3">
              <label className="block text-[10px] font-bold mb-0.5">Status</label>
              <select
                value={statusFiltro}
                onChange={(e) => setStatusFiltro(e.target.value)}
                className="h-[24px] w-full border border-[#B8B8B8] bg-white px-1 text-[11px]"
              >
                <option value="TODOS">AUT. /ENV. /REP. /CANC.</option>
                <option value="ABERTO">EM ABERTO</option>
                <option value="PAGO">AUTORIZADO / PAGO</option>
                <option value="VENCIDO">VENCIDO</option>
                <option value="CANCELADO">CANCELADO</option>
              </select>
            </div>
            <div className="col-span-12 sm:col-span-6">
              <label className="block text-[10px] font-bold mb-0.5">Cliente</label>
              <input
                value={clienteFiltro}
                onChange={(e) => setClienteFiltro(e.target.value)}
                className="h-[24px] w-full border border-[#B8B8B8] px-2 text-[11px] outline-none"
              />
            </div>

            <div className="col-span-6 sm:col-span-3">
              <select
                value={tipoData}
                onChange={(e) => setTipoData(e.target.value)}
                className="h-[24px] w-full border border-[#B8B8B8] bg-white px-1 text-[11px]"
              >
                <option value="Data de Emissao">Data de Emissao</option>
                <option value="Data de Vencimento">Data de Vencimento</option>
              </select>
            </div>
            <div className="col-span-6 sm:col-span-3">
              <label className="block text-[10px] font-bold mb-0.5">Serviço</label>
              <select
                value={servicoFiltro}
                onChange={(e) => setServicoFiltro(e.target.value)}
                className="h-[24px] w-full border border-[#B8B8B8] bg-white px-1 text-[11px]"
              >
                <option value="TODOS">Selecione</option>
                <option value="RODOVIARIO">Rodoviário</option>
                <option value="AEREO">Aéreo</option>
                <option value="LOGISTICA">Logística / Armazenagem</option>
              </select>
            </div>
            <div className="col-span-12 sm:col-span-6">
              <select
                value={campoBusca}
                onChange={(e) => setCampoBusca(e.target.value)}
                className="h-[24px] w-[160px] border border-[#B8B8B8] bg-white px-1 text-[11px]"
              >
                <option value="NUMERO">NUMERO</option>
                <option value="MINUTA">MINUTA</option>
                <option value="CLIENTE">CLIENTE</option>
              </select>
            </div>

            <div className="col-span-6 sm:col-span-3">
              <input
                type="date"
                value={dtIni}
                onChange={(e) => setDtIni(e.target.value)}
                className="h-[24px] w-full border border-[#E05252] px-1 text-[11px]"
              />
            </div>
            <div className="col-span-6 sm:col-span-3">
              <input
                type="date"
                value={dtFim}
                onChange={(e) => setDtFim(e.target.value)}
                className="h-[24px] w-full border border-[#E05252] px-1 text-[11px]"
              />
            </div>
            <div className="col-span-8 sm:col-span-4">
              <input
                value={valorBusca}
                onChange={(e) => setValorBusca(e.target.value)}
                placeholder="Digite para buscar..."
                className="h-[24px] w-full border border-[#B8B8B8] px-2 text-[11px] outline-none"
              />
            </div>
            <div className="col-span-4 sm:col-span-2">
              <button
                type="button"
                onClick={() => onNotify(`${rows.length} registro(s) encontrado(s).`)}
                className="h-[24px] w-full bg-[#EFEFEF] hover:bg-[#E2E2E2] border border-[#8E8E8E] text-[10px] font-bold cursor-pointer"
              >
                PESQUISAR
              </button>
            </div>
          </div>
        </div>

        {/* Right Action Button Stack matching screenshot */}
        <div className="flex flex-col gap-1 shrink-0 min-w-[260px]">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleAuthorizeBatch()}
              className="h-[34px] w-[178px] bg-white hover:bg-[#FDF2F2] border border-[#8B1D1D] text-[#7A1818] text-[11px] font-bold cursor-pointer"
            >
              Autorizar NFS-e / Lote
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="h-[34px] px-2 bg-white hover:bg-[#FAF6E8] border border-[#9E8B45] text-[#6B5B1E] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Incluir
            </button>
            <button
              type="button"
              onClick={() => void handleCopySelected()}
              className="h-[34px] px-2 bg-white hover:bg-[#EDF4FC] border border-[#2C5F9E] text-[#1D4B82] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" />
              Copiar
            </button>
            <button
              type="button"
              onClick={() => onNotify('Importação XML/RPS pronta para integração municipal.')}
              className="h-[34px] px-2 bg-white hover:bg-[#EDF4FC] border border-[#2C5F9E] text-[#1D4B82] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="h-[34px] px-2 bg-white hover:bg-[#F3F4F6] border border-[#555] text-[#222] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="h-[34px] px-2 bg-white hover:bg-[#ECFDF5] border border-[#16A34A] text-[#15803D] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedIds.length > 0) {
                  setPdfEntries(rows.filter((r) => selectedIds.includes(r.id)));
                } else {
                  window.print();
                }
              }}
              className="h-[34px] px-2 bg-white hover:bg-[#EDF2F7] border border-[#1E3A5F] text-[#1E3A5F] rounded-[2px] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" />
              {selectedIds.length > 0 ? `Fatura (${selectedIds.length})` : 'Imprimir'}
            </button>
          </div>
        </div>
      </div>

      {/* Data Grid */}
      <div className="bg-white border border-[#94ACC7] rounded-[2px] overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#232E36] text-white text-[10px] font-semibold">
              <th className="w-9 px-2 py-1.5 text-center border-r border-[#D6D2C4]">
                <input
                  type="checkbox"
                  checked={rows.length > 0 && selectedIds.length === rows.length}
                  onChange={toggleAll}
                />
              </th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-14">COD</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-24">DATA</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-28">UNIDADE</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-24">NÚMERO</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-20">RPS</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-24">FATURA</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-28">LANÇAMENTO</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4] w-24">MINUTA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">CLIENTE</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4] w-28">VALOR (R$)</th>
              <th className="px-2 py-1.5 text-center w-24">STATUS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {rows.map((r, idx) => (
              <tr
                key={r.id}
                className={selectedIds.includes(r.id) ? 'bg-[#DCEBFA]' : 'hover:bg-[#F5F9FD]'}
              >
                <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(r.id)}
                    onChange={() => toggleRow(r.id)}
                  />
                </td>
                <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">{idx + 1}</td>
                <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">
                  {formatDateBR(r.vencimento)}
                </td>
                <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">{baseUnidade}</td>
                <td className="px-2 py-1.5 text-center font-mono font-bold border-r border-[#EAEAEA]">{r.numero}</td>
                <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">RPS-{101 + idx}</td>
                <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">{r.numero}</td>
                <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">{r.categoria}</td>
                <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">{r.referencia || '—'}</td>
                <td className="px-2 py-1.5 font-semibold border-r border-[#EAEAEA]">{r.parceiro}</td>
                <td className="px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">
                  {formatBRL(r.valor)}
                </td>
                <td
                  className={`px-2 py-1.5 text-center font-bold text-[10px] uppercase ${
                    r.status === 'pago'
                      ? 'text-[#15803D]'
                      : r.status === 'vencido'
                        ? 'text-red-700'
                        : 'text-[#1D4ED8]'
                  }`}
                >
                  {r.status === 'pago' ? 'AUTORIZADA' : r.status}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-white border-t border-[#888] font-bold text-[11px]">
              <td className="px-2 py-2 text-center font-mono border-r border-[#EAEAEA]">{rows.length}</td>
              <td colSpan={9} className="px-2 py-2 text-right pr-3">
                Valor Total em R$:
              </td>
              <td className="px-2 py-2 text-right font-mono border-r border-[#EAEAEA]">
                {totalValor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Modal: Incluir NFS-e */}
      {showNewModal && (
        <div className="fixed inset-0 z-[120] bg-black/40 flex items-center justify-center p-3">
          <form
            onSubmit={(e) => void handleCreateNfse(e)}
            className="w-full max-w-md bg-white border border-[#555] shadow-xl"
          >
            <div className="bg-[#EFEFEF] border-b border-[#B8B8B8] px-3 py-2 flex items-center justify-between">
              <span className="text-[12px] font-bold">Incluir Nota Fiscal de Serviço (NFS-e)</span>
              <button type="button" onClick={() => setShowNewModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-2.5 text-[11px]">
              <div>
                <label className="block text-[10px] font-bold mb-0.5">Cliente</label>
                <input
                  list="fin-clientes-list"
                  value={newParceiro}
                  onChange={(e) => setNewParceiro(e.target.value)}
                  required
                  className="h-[26px] w-full border border-[#E05252] px-2 outline-none"
                />
                <datalist id="fin-clientes-list">
                  {data.clients.map((c) => (
                    <option key={c.id} value={c.razaoSocial} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold mb-0.5">Minuta / Referência</label>
                  <input value={newRef} onChange={(e) => setNewRef(e.target.value)} className="h-[26px] w-full border border-[#B8B8B8] px-2 font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-0.5">Valor (R$)</label>
                  <input type="number" step="0.01" value={newValor} onChange={(e) => setNewValor(e.target.value)} required className="h-[26px] w-full border border-[#E05252] px-2 text-right font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold mb-0.5">Descrição do Serviço</label>
                <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} className="h-[26px] w-full border border-[#B8B8B8] px-2" />
              </div>
            </div>
            <div className="px-3 py-2 bg-[#F5F5F5] border-t border-[#DCDCDC] flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewModal(false)} className="h-[26px] px-3 bg-white border border-[#B8B8B8] text-[11px] cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="h-[26px] px-4 bg-[#15803D] text-white text-[11px] font-bold cursor-pointer">
                {saving ? 'Salvando...' : 'Gravar NFS-e'}
              </button>
            </div>
          </form>
        </div>
      )}

      <FaturaPdfModal
        open={pdfEntries.length > 0}
        entries={pdfEntries}
        data={data}
        onClose={() => setPdfEntries([])}
      />
    </div>
  );
}

export function FinanceiroHub({
  uid,
  data,
  allData,
  initialGroup = 'notas',
  onRefresh,
  onNotify,
  onNavigate,
}: {
  uid: string;
  data: TmsDataState;
  allData?: TmsDataState;
  initialGroup?: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const { canAccessSubArea } = usePermissions();
  const [activeGroup, setActiveGroup] = useState(initialGroup);
  const allowedFinanceiroTabs = useMemo(
    () => FINANCEIRO_TABS.filter((t) => canAccessSubArea('610', t.key)),
    [canAccessSubArea],
  );
  const effectiveGroup = allowedFinanceiroTabs.some((t) => t.key === activeGroup)
    ? activeGroup
    : (allowedFinanceiroTabs[0]?.key ?? '');

  const renderContent = () => {
    if (effectiveGroup === 'notas') {
      return <NotasServico150View uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (effectiveGroup === 'dre') {
      return <DreFilialPlacaView data={allData ?? data} onNotify={onNotify} />;
    }
    if (effectiveGroup === 'fluxo') {
      return <FluxoCaixaView uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (effectiveGroup === 'cadastros') {
      return <ClientesScreen uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (effectiveGroup === 'lancamentos') {
      return <FinanceiroScreen uid={uid} kind="pagar" data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (effectiveGroup === 'faturamento') {
      return <FinanceiroScreen uid={uid} kind="receber" data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (effectiveGroup === 'contrafatura' || effectiveGroup === 'contraawb') {
      return (
        <FechamentoScreen
          uid={uid}
          workspace={data.workspace}
          drivers={data.drivers}
          minutas={data.minutas}
          manifestos={data.manifestos}
          onChanged={onRefresh}
          onNavigate={onNavigate}
          onNotify={(m, t) => onNotify(m, t === 'err' ? 'error' : 'success')}
        />
      );
    }
    if (effectiveGroup === 'cfe') {
      return (
        <div className="bg-white border border-[#555] p-3 text-[#222]">
          <div className="flex items-center justify-between border-b border-dotted border-[#888] pb-1.5 mb-3">
            <h2 className="text-[13px] font-bold">CF-e — Cupom / Conhecimento Fiscal Eletrônico</h2>
            <button
              type="button"
              onClick={() => {
                exportToCsv(
                  'cfe_emitidos.csv',
                  ['Minuta', 'Data', 'Remetente', 'Destinatario', 'Valor', 'Status'],
                  data.minutas.map((m) => [m.numero, m.previsaoEntrega, m.remetente, m.destinatario, String(m.valorFrete), m.status]),
                );
                onNotify('CF-e exportado em CSV.');
              }}
              className="h-[26px] px-3 bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F6F2E4] border-b border-[#888] text-[10px] font-bold">
                  <th className="px-2 py-1.5 text-left">DOCUMENTO</th>
                  <th className="px-2 py-1.5 text-left">REMETENTE</th>
                  <th className="px-2 py-1.5 text-left">DESTINATÁRIO</th>
                  <th className="px-2 py-1.5 text-right">FRETE</th>
                  <th className="px-2 py-1.5 text-center">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {data.minutas.length === 0 ? (
                  <tr><td colSpan={5} className="py-6 text-center text-[#666]">Nenhum documento encontrado.</td></tr>
                ) : (
                  data.minutas.map((m) => (
                    <tr key={m.id} className="hover:bg-[#EBF3FB]">
                      <td className="px-2 py-1.5 font-mono font-bold">{m.numero}</td>
                      <td className="px-2 py-1.5">{m.remetente}</td>
                      <td className="px-2 py-1.5">{m.destinatario}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{formatBRL(m.valorFrete)}</td>
                      <td className="px-2 py-1.5 text-center uppercase text-[10px] font-bold">{m.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-white border border-[#C8C8C8] p-4 text-[#222]">
        <h2 className="text-[14px] font-bold border-b border-[#666] pb-1.5 mb-3">Relatórios Financeiros</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              title: 'Contas a Receber / NFS-e',
              count: data.financeiro.filter((f) => f.kind === 'receber').length,
              run: () =>
                exportToCsv(
                  'financeiro_receber.csv',
                  ['Numero', 'Categoria', 'Parceiro', 'Vencimento', 'Valor', 'Status'],
                  data.financeiro
                    .filter((f) => f.kind === 'receber')
                    .map((f) => [f.numero, f.categoria, f.parceiro, f.vencimento, String(f.valor), f.status]),
                ),
            },
            {
              title: 'Contas a Pagar / Lançamentos',
              count: data.financeiro.filter((f) => f.kind === 'pagar').length,
              run: () =>
                exportToCsv(
                  'financeiro_pagar.csv',
                  ['Numero', 'Categoria', 'Parceiro', 'Vencimento', 'Valor', 'Status'],
                  data.financeiro
                    .filter((f) => f.kind === 'pagar')
                    .map((f) => [f.numero, f.categoria, f.parceiro, f.vencimento, String(f.valor), f.status]),
                ),
            },
            {
              title: 'Fluxo Consolidado',
              count: data.financeiro.length,
              run: () =>
                exportToCsv(
                  'financeiro_consolidado.csv',
                  ['Tipo', 'Numero', 'Categoria', 'Parceiro', 'Vencimento', 'Valor', 'Status'],
                  data.financeiro.map((f) => [f.kind, f.numero, f.categoria, f.parceiro, f.vencimento, String(f.valor), f.status]),
                ),
            },
          ].map((r) => (
            <div key={r.title} className="border border-[#CFCFCF] bg-[#FAFAFA] p-3 flex flex-col gap-2">
              <div className="text-[12px] font-bold">{r.title}</div>
              <div className="text-[11px] font-mono text-[#555]">{r.count} registro(s)</div>
              <button
                type="button"
                onClick={() => {
                  r.run();
                  onNotify(`Relatório "${r.title}" exportado.`);
                }}
                className="h-[28px] bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel (CSV)
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col min-h-full bg-[#DCE6F2]">
      <ModuleTopNav
        tabs={allowedFinanceiroTabs}
        activeGroup={effectiveGroup}
        activeCode={effectiveGroup}
        onSelect={(group) => setActiveGroup(group)}
      />
      <div className="p-2.5 flex-1">
        {allowedFinanceiroTabs.length === 0 ? (
          <div className="bg-white border border-[#94ACC7] rounded-[2px] p-6 text-center text-xs text-slate-600">
            Nenhuma área do módulo <strong>Financeiro</strong> está liberada para o seu usuário.
          </div>
        ) : (
          renderContent()
        )}
      </div>
    </div>
  );
}
