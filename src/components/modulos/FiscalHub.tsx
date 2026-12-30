import React, { useEffect, useMemo, useState } from 'react';
import { loadWorkspaceKv, saveWorkspaceKv } from '../../lib/cloudStore';
import {
  CloudUpload,
  DollarSign,
  Download,
  FileText,
  Home,
  ListChecks,
  Printer,
} from 'lucide-react';
import { UFS, exportToCsv, formatBRL, formatDateBR, formatKg, todayISO } from '../../lib/tmsUtils';
import { Minuta, TmsDataState } from '../../lib/types';
import { DactePreviewModal } from '../DactePreviewModal';
import { ModuleMenuTab, ModuleTopNav } from './ModuleTopNav';

const FISCAL_TABS: ModuleMenuTab[] = [
  {
    key: 'gnre',
    label: 'GNRE',
    icon: <CloudUpload className="w-3.5 h-3.5 text-[#666]" />,
    items: [
      { code: '419', label: '419 - Gerar Guias' },
      { code: '420', label: '420 - Consultar lotes' },
      { code: '510', label: '510 - Relatorio GNRE' },
    ],
  },
  { key: 'cfop', label: 'CFOP por Unidade UF', icon: <Home className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'ferramentas', label: 'Ferramentas', icon: <DollarSign className="w-3.5 h-3.5 text-[#666]" /> },
  {
    key: 'cte',
    label: 'CTe',
    icon: <FileText className="w-3.5 h-3.5 text-[#666]" />,
    items: [
      { code: '301', label: '301 - CTES Emitidos' },
      { code: '157', label: '157 - Baixar XML' },
      { code: '673', label: '673 - CTEs não emitidos' },
      { code: '070', label: '070 - Ferramenta de captura de XML' },
    ],
  },
  {
    key: 'arquivos',
    label: 'Arquivos financeiros',
    icon: <ListChecks className="w-3.5 h-3.5 text-[#666]" />,
    alignRight: true,
  },
];

const reqCls =
  'h-[26px] w-full bg-white border border-[#E05252] rounded-[1px] px-1.5 text-[11px] text-[#222] outline-none';
const selCls =
  'h-[26px] w-full bg-white border border-[#B8B8B8] rounded-[1px] px-1.5 text-[11px] text-[#222] font-semibold outline-none';

function downloadXml(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface GnreLote {
  id: string;
  numero: string;
  data: string;
  ufFavorecida: string;
  unidade: string;
  tipoImposto: string;
  qtdCtes: number;
  valorTotal: number;
  status: 'GERADO' | 'TRANSMITIDO' | 'PAGO';
  minutas: string[];
}

function loadGnreLotes(key: string): GnreLote[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as GnreLote[]) : [];
  } catch {
    return [];
  }
}

export function FiscalHub({
  data,
  onNotify,
}: {
  data: TmsDataState;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [active, setActive] = useState({ group: 'cte', code: '301', label: '301 - CTES Emitidos' });
  const loteStorageKey = `tms_gnre_lotes_${data.workspace?.ownerId || 'default'}`;

  // 419 - Gerar Guias GNRE
  const defaultUnidade = data.workspace
    ? `${(data.workspace.cnpj || '').replace(/\D/g, '') || '00000000000000'} - ${data.workspace.companyName}`
    : 'MATRIZ';
  const [gnreUf, setGnreUf] = useState('');
  const [gnreUnidade, setGnreUnidade] = useState(defaultUnidade);
  const [gnreImposto, setGnreImposto] = useState('Antecipado');
  const [gnrePagamento, setGnrePagamento] = useState('TODAS');
  const [gnreMinuta, setGnreMinuta] = useState('');
  const [gnreCte, setGnreCte] = useState('');
  const [gnreManifesto, setGnreManifesto] = useState('');
  const [gnreDtIni, setGnreDtIni] = useState('');
  const [gnreDtFim, setGnreDtFim] = useState('');
  const [gnreCliente, setGnreCliente] = useState('');
  const [gnreShowList, setGnreShowList] = useState(false);
  const [gnreSelected, setGnreSelected] = useState<string[]>([]);
  const [gnreLotes, setGnreLotes] = useState<GnreLote[]>(() => loadGnreLotes(loteStorageKey));

  // 301 - Relatório de CT-Es emitidos
  const [modalFilter, setModalFilter] = useState('TODOS');
  const [serie, setSerie] = useState('');
  const [ambiente, setAmbiente] = useState('TODOS');
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const [formato, setFormato] = useState<'EXCEL' | 'TELA'>('EXCEL');
  const [statusCte, setStatusCte] = useState('AUTORIZADOS');
  const [ufOrigem, setUfOrigem] = useState('TODAS');
  const [showTable, setShowTable] = useState(false);
  const [dacteMinuta, setDacteMinuta] = useState<Minuta | null>(null);

  const gnreMinutas = useMemo(() => {
    return data.minutas.filter((m) => {
      if (gnreUf && !m.destino.toUpperCase().endsWith(gnreUf.toUpperCase())) return false;
      if (gnrePagamento !== 'TODAS' && m.tipoFrete !== gnrePagamento) return false;
      if (gnreMinuta.trim() && !m.numero.toLowerCase().includes(gnreMinuta.trim().toLowerCase())) return false;
      if (gnreCte.trim() && !m.numeroNfe.toLowerCase().includes(gnreCte.trim().toLowerCase())) return false;
      if (gnreCliente.trim()) {
        const q = gnreCliente.trim().toLowerCase();
        if (!m.remetente.toLowerCase().includes(q) && !m.destinatario.toLowerCase().includes(q)) return false;
      }
      if (gnreDtIni && m.previsaoEntrega < gnreDtIni) return false;
      if (gnreDtFim && m.previsaoEntrega > gnreDtFim) return false;
      return true;
    });
  }, [data.minutas, gnreUf, gnrePagamento, gnreMinuta, gnreCte, gnreCliente, gnreDtIni, gnreDtFim]);

  const fiscalOwnerId = data.workspace?.ownerId || '';
  useEffect(() => {
    if (!fiscalOwnerId) return;
    let active = true;
    void loadWorkspaceKv<GnreLote[]>(
      fiscalOwnerId,
      'fiscal_lotes',
      [],
      loteStorageKey,
    ).then((cloud) => {
      if (active && Array.isArray(cloud)) setGnreLotes(cloud);
    });
    return () => {
      active = false;
    };
  }, [fiscalOwnerId, loteStorageKey]);

  const persistLotes = (next: GnreLote[]) => {
    setGnreLotes(next);
    if (fiscalOwnerId) {
      void saveWorkspaceKv(fiscalOwnerId, 'fiscal_lotes', next, loteStorageKey);
    } else {
      try {
        localStorage.setItem(loteStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    }
  };

  const handleGerarLoteGnre = () => {
    const escolhidas = gnreMinutas.filter((m) => gnreSelected.includes(m.id));
    if (escolhidas.length === 0) {
      onNotify('Selecione ao menos um CT-e para gerar a guia GNRE.', 'error');
      return;
    }
    const valorTotal = escolhidas.reduce((s, m) => s + m.valorFrete * 0.12, 0);
    const numero = `GNRE-${new Date().getFullYear()}/${String(gnreLotes.length + 1).padStart(4, '0')}`;
    const novo: GnreLote = {
      id: `lote-${Date.now()}`,
      numero,
      data: todayISO(),
      ufFavorecida: gnreUf || 'TODAS',
      unidade: gnreUnidade,
      tipoImposto: gnreImposto,
      qtdCtes: escolhidas.length,
      valorTotal,
      status: 'GERADO',
      minutas: escolhidas.map((m) => m.numero),
    };
    persistLotes([novo, ...gnreLotes]);
    setGnreSelected([]);
    onNotify(`Lote ${numero} gerado com ${escolhidas.length} guia(s) (${formatBRL(valorTotal)}).`);
  };

  const filteredMinutas = useMemo(() => {
    return data.minutas.filter((m) => {
      if (active.code === '673' && m.status !== 'emitida') return false;
      if (modalFilter !== 'TODOS' && m.modal !== modalFilter) return false;
      if (ufOrigem !== 'TODAS' && !m.origem.toUpperCase().endsWith(ufOrigem)) return false;
      if (dataInicial && m.previsaoEntrega < dataInicial) return false;
      if (dataFinal && m.previsaoEntrega > dataFinal) return false;
      if (statusCte === 'CANCELADOS' && m.status !== 'cancelada') return false;
      return true;
    });
  }, [data.minutas, active.code, modalFilter, ufOrigem, dataInicial, dataFinal, statusCte]);

  const handleGerar = () => {
    if (formato === 'EXCEL') {
      exportToCsv(
        'relatorio_ctes_emitidos.csv',
        ['Numero', 'Modal', 'NF-e', 'Remetente', 'Destinatario', 'Origem', 'Destino', 'Peso', 'Valor Frete', 'Status'],
        filteredMinutas.map((m) => [
          m.numero, m.modal, m.numeroNfe, m.remetente, m.destinatario,
          m.origem, m.destino, formatKg(m.pesoKg), m.valorFrete.toFixed(2), m.status.toUpperCase(),
        ]),
      );
      onNotify(`Relatório gerado com ${filteredMinutas.length} CT-e(s).`);
    }
    setShowTable(true);
  };

  const handleBulkXml = () => {
    const xmlBundle = `<?xml version="1.0" encoding="UTF-8"?>\n<loteCTe total="${filteredMinutas.length}">\n${filteredMinutas
      .map(
        (m) =>
          `  <CTe nCT="${m.numero}" modal="${m.modal}" chaveNFe="${m.numeroNfe}" valor="${m.valorFrete.toFixed(2)}" status="${m.status}" />`,
      )
      .join('\n')}\n</loteCTe>`;
    downloadXml('lote_ctes.xml', xmlBundle);
    onNotify(`Lote XML exportado com ${filteredMinutas.length} documento(s).`);
  };

  const renderContent = () => {
    if (active.group === 'cfop') {
      const cfops = [
        { uf: 'Interno (mesma UF)', cfop: '5.353', desc: 'Prestação de serviço de transporte a estabelecimento comercial' },
        { uf: 'Interestadual (outra UF)', cfop: '6.353', desc: 'Prestação de serviço de transporte interestadual' },
        { uf: 'Exterior / Exportação', cfop: '7.358', desc: 'Prestação de serviço de transporte para exportação' },
        { uf: 'Indústria (Interno)', cfop: '5.352', desc: 'Prestação de serviço de transporte a estabelecimento industrial' },
        { uf: 'Indústria (Interestadual)', cfop: '6.352', desc: 'Prestação de serviço interestadual a indústria' },
      ];
      return (
        <div className="bg-white border border-[#C8C8C8] p-4 max-w-4xl mx-auto text-[#222]">
          <h2 className="text-[13px] font-bold border-b border-dotted border-[#888] pb-1 mb-3">
            CFOP por Unidade UF
          </h2>
          <table className="w-full border-collapse text-[11px] border border-[#B0B0B0]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-left font-bold">
                <th className="p-2 border-r border-[#D6D2C4]">OPERAÇÃO / UF</th>
                <th className="p-2 border-r border-[#D6D2C4] w-24 text-center">CFOP</th>
                <th className="p-2">DESCRIÇÃO FISCAL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {cfops.map((c) => (
                <tr key={c.cfop} className="hover:bg-[#EBF3FB]">
                  <td className="p-2 font-semibold border-r border-[#EAEAEA]">{c.uf}</td>
                  <td className="p-2 font-mono font-bold text-center border-r border-[#EAEAEA]">{c.cfop}</td>
                  <td className="p-2">{c.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (active.group === 'gnre') {
      if (active.code === '420') {
        return (
          <div className="bg-white border border-[#666] p-4 max-w-5xl mx-auto text-[#222] space-y-3">
            <div className="flex items-center justify-between border-b border-dotted border-[#888] pb-1.5">
              <h2 className="text-[13px] font-bold">420 - Consultar lotes GNRE</h2>
              <button
                type="button"
                onClick={() => setActive({ group: 'gnre', code: '419', label: '419 - Gerar Guias' })}
                className="h-[24px] px-3 bg-[#EFEFEF] border border-[#999] text-[11px] font-bold cursor-pointer"
              >
                + 419 - Gerar Guias
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px] border border-[#B0B0B0]">
                <thead>
                  <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] font-bold text-[10px]">
                    <th className="p-2 text-left border-r border-[#D6D2C4]">LOTE</th>
                    <th className="p-2 text-center border-r border-[#D6D2C4]">DATA</th>
                    <th className="p-2 text-center border-r border-[#D6D2C4]">UF</th>
                    <th className="p-2 text-left border-r border-[#D6D2C4]">IMPOSTO</th>
                    <th className="p-2 text-center border-r border-[#D6D2C4]">QTD CT-ES</th>
                    <th className="p-2 text-right border-r border-[#D6D2C4]">VALOR TOTAL</th>
                    <th className="p-2 text-center border-r border-[#D6D2C4]">STATUS</th>
                    <th className="p-2 text-center">AÇÃO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {gnreLotes.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-[#666]">
                        Nenhum lote GNRE gerado ainda. Use a rotina 419 - Gerar Guias.
                      </td>
                    </tr>
                  ) : (
                    gnreLotes.map((l) => (
                      <tr key={l.id} className="hover:bg-[#EBF3FB]">
                        <td className="p-2 font-mono font-bold border-r border-[#EAEAEA]">{l.numero}</td>
                        <td className="p-2 text-center font-mono border-r border-[#EAEAEA]">{formatDateBR(l.data)}</td>
                        <td className="p-2 text-center font-bold border-r border-[#EAEAEA]">{l.ufFavorecida}</td>
                        <td className="p-2 border-r border-[#EAEAEA]">{l.tipoImposto}</td>
                        <td className="p-2 text-center font-mono border-r border-[#EAEAEA]">{l.qtdCtes}</td>
                        <td className="p-2 text-right font-mono font-bold border-r border-[#EAEAEA]">{formatBRL(l.valorTotal)}</td>
                        <td className="p-2 text-center font-bold text-[#15803D] border-r border-[#EAEAEA]">{l.status}</td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              const next = gnreLotes.map((x) =>
                                x.id === l.id ? { ...x, status: x.status === 'PAGO' ? ('GERADO' as const) : ('PAGO' as const) } : x,
                              );
                              persistLotes(next);
                              onNotify(`Status do lote ${l.numero} atualizado.`);
                            }}
                            className="px-2 py-0.5 bg-[#F2F2F2] border border-[#999] text-[10px] font-bold cursor-pointer"
                          >
                            {l.status === 'PAGO' ? 'Reabrir' : 'Baixar Pago'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      if (active.code === '510') {
        const totalGuias = gnreLotes.reduce((s, l) => s + l.valorTotal, 0);
        return (
          <div className="bg-white border border-[#666] p-4 max-w-4xl mx-auto text-[#222] space-y-3">
            <div className="flex items-center justify-between border-b border-dotted border-[#888] pb-1.5">
              <h2 className="text-[13px] font-bold">510 - Relatorio GNRE</h2>
              <button
                type="button"
                onClick={() => {
                  exportToCsv(
                    'relatorio_gnre_510.csv',
                    ['Lote', 'Data', 'UF', 'Tipo Imposto', 'Qtd CT-es', 'Valor Total', 'Status'],
                    gnreLotes.map((l) => [l.numero, l.data, l.ufFavorecida, l.tipoImposto, String(l.qtdCtes), l.valorTotal.toFixed(2), l.status]),
                  );
                  onNotify('Relatório GNRE exportado em CSV.');
                }}
                className="h-[26px] px-3 bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold cursor-pointer"
              >
                Exportar Excel (CSV)
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
              <div className="border border-[#CFCFCF] bg-[#FAFAFA] p-3">
                <div className="text-[10px] font-bold text-[#666]">LOTES GERADOS</div>
                <div className="text-lg font-mono font-bold">{gnreLotes.length}</div>
              </div>
              <div className="border border-[#CFCFCF] bg-[#FAFAFA] p-3">
                <div className="text-[10px] font-bold text-[#666]">VALOR TOTAL GNRE</div>
                <div className="text-lg font-mono font-bold text-[#15803D]">{formatBRL(totalGuias)}</div>
              </div>
              <div className="border border-[#CFCFCF] bg-[#FAFAFA] p-3">
                <div className="text-[10px] font-bold text-[#666]">CT-ES DISPONÍVEIS</div>
                <div className="text-lg font-mono font-bold">{data.minutas.length}</div>
              </div>
            </div>
          </div>
        );
      }

      // Exact centered card: 419 - Gerar Guias (image_426391dc.png)
      return (
        <div className="space-y-4">
          <div className="flex justify-center pt-4">
            <div className="w-full max-w-[680px] bg-white border border-[#666] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.08)] text-[#222]">
              <h2 className="text-[13px] font-bold text-[#111] border-b border-dotted border-[#888] pb-1.5 mb-3">
                419 - Gerar Guias
              </h2>

              <div className="grid grid-cols-12 gap-2.5 mb-2.5">
                <div className="col-span-12 sm:col-span-3">
                  <label className="block text-[10px] font-bold mb-0.5">Estado favorecido</label>
                  <select value={gnreUf} onChange={(e) => setGnreUf(e.target.value)} className={reqCls}>
                    <option value="">Selecione</option>
                    {UFS.map((uf) => (
                      <option key={uf} value={uf}>{uf}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-12 sm:col-span-6">
                  <label className="block text-[10px] font-bold mb-0.5">Unidade</label>
                  <select value={gnreUnidade} onChange={(e) => setGnreUnidade(e.target.value)} className={reqCls}>
                    <option value={defaultUnidade}>{defaultUnidade}</option>
                    <option value="TODAS">TODAS AS UNIDADES</option>
                  </select>
                </div>
                <div className="col-span-12 sm:col-span-3">
                  <label className="block text-[10px] font-bold mb-0.5">Tipo de Imposto</label>
                  <select value={gnreImposto} onChange={(e) => setGnreImposto(e.target.value)} className={reqCls}>
                    <option value="Antecipado">Antecipado</option>
                    <option value="Por Apuração">Por Apuração</option>
                    <option value="ST">ST</option>
                    <option value="DIFAL">DIFAL</option>
                  </select>
                </div>

                <div className="col-span-12 sm:col-span-3">
                  <label className="block text-[10px] font-bold mb-0.5">Forma de pagamento</label>
                  <select value={gnrePagamento} onChange={(e) => setGnrePagamento(e.target.value)} className={reqCls}>
                    <option value="TODAS">TODAS</option>
                    <option value="CIF">CIF</option>
                    <option value="FOB">FOB</option>
                  </select>
                </div>
                <div className="col-span-4 sm:col-span-3">
                  <label className="block text-[10px] font-bold mb-0.5">Minuta</label>
                  <input value={gnreMinuta} onChange={(e) => setGnreMinuta(e.target.value)} className="h-[26px] w-full border border-[#9FB3C8] px-1.5 text-[11px] outline-none" />
                </div>
                <div className="col-span-4 sm:col-span-3">
                  <label className="block text-[10px] font-bold mb-0.5">CT-e</label>
                  <input value={gnreCte} onChange={(e) => setGnreCte(e.target.value)} className="h-[26px] w-full border border-[#9FB3C8] px-1.5 text-[11px] outline-none" />
                </div>
                <div className="col-span-4 sm:col-span-3">
                  <label className="block text-[10px] font-bold mb-0.5">Manifesto</label>
                  <input value={gnreManifesto} onChange={(e) => setGnreManifesto(e.target.value)} className="h-[26px] w-full border border-[#9FB3C8] px-1.5 text-[11px] outline-none" />
                </div>

                <div className="col-span-12 sm:col-span-4">
                  <label className="block text-[10px] font-bold mb-0.5">Data de Emissão do CT-e</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input type="date" value={gnreDtIni} onChange={(e) => setGnreDtIni(e.target.value)} className={reqCls} />
                    <input type="date" value={gnreDtFim} onChange={(e) => setGnreDtFim(e.target.value)} className={reqCls} />
                  </div>
                </div>
                <div className="col-span-12 sm:col-span-6">
                  <label className="block text-[10px] font-bold mb-0.5">Cliente</label>
                  <input value={gnreCliente} onChange={(e) => setGnreCliente(e.target.value)} className="h-[26px] w-full border border-[#9FB3C8] px-1.5 text-[11px] outline-none" />
                </div>
              </div>

              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setGnreShowList(true);
                    onNotify(`${gnreMinutas.length} CT-e(s) listado(s) para GNRE.`);
                  }}
                  className="h-[36px] px-5 bg-[#F2EFE4] hover:bg-[#E7E2D2] border border-[#666] text-[11px] font-bold text-[#111] cursor-pointer inline-flex items-center gap-1.5"
                >
                  <ListChecks className="w-4 h-4" />
                  Listar CT-es
                </button>
              </div>
            </div>
          </div>

          {gnreShowList && (
            <div className="bg-white border border-[#666] max-w-5xl mx-auto p-3 space-y-2 text-[#222]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold">
                  CT-es encontrados ({gnreMinutas.length}) · Selecionados: {gnreSelected.length}
                </span>
                <button
                  type="button"
                  onClick={handleGerarLoteGnre}
                  className="h-[28px] px-4 bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-bold cursor-pointer"
                >
                  Gerar Lote GNRE
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px] border border-[#B0B0B0]">
                  <thead>
                    <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] font-bold text-[10px]">
                      <th className="w-8 p-1.5 text-center border-r border-[#D6D2C4]">
                        <input
                          type="checkbox"
                          checked={gnreMinutas.length > 0 && gnreSelected.length === gnreMinutas.length}
                          onChange={() =>
                            setGnreSelected(
                              gnreSelected.length === gnreMinutas.length ? [] : gnreMinutas.map((m) => m.id),
                            )
                          }
                        />
                      </th>
                      <th className="p-1.5 text-left border-r border-[#D6D2C4]">CT-e / MINUTA</th>
                      <th className="p-1.5 text-left border-r border-[#D6D2C4]">REMETENTE</th>
                      <th className="p-1.5 text-left border-r border-[#D6D2C4]">ORIGEM → DESTINO</th>
                      <th className="p-1.5 text-right border-r border-[#D6D2C4]">FRETE</th>
                      <th className="p-1.5 text-right">GNRE EST. (12%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA]">
                    {gnreMinutas.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-5 text-center text-[#666]">
                          Nenhum CT-e encontrado para os filtros informados.
                        </td>
                      </tr>
                    ) : (
                      gnreMinutas.map((m) => (
                        <tr key={m.id} className={gnreSelected.includes(m.id) ? 'bg-[#DCEBFA]' : 'hover:bg-[#F5F9FD]'}>
                          <td className="p-1.5 text-center border-r border-[#EAEAEA]">
                            <input
                              type="checkbox"
                              checked={gnreSelected.includes(m.id)}
                              onChange={() =>
                                setGnreSelected((prev) =>
                                  prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id],
                                )
                              }
                            />
                          </td>
                          <td className="p-1.5 font-mono font-bold border-r border-[#EAEAEA]">{m.numero}</td>
                          <td className="p-1.5 border-r border-[#EAEAEA]">{m.remetente}</td>
                          <td className="p-1.5 border-r border-[#EAEAEA]">{m.origem} → {m.destino}</td>
                          <td className="p-1.5 text-right font-mono border-r border-[#EAEAEA]">{formatBRL(m.valorFrete)}</td>
                          <td className="p-1.5 text-right font-mono font-bold">{formatBRL(m.valorFrete * 0.12)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (active.group === 'arquivos' || active.group === 'ferramentas') {
      return (
        <div className="bg-white border border-[#C8C8C8] p-4 max-w-3xl mx-auto text-[#222] space-y-3">
          <h2 className="text-[13px] font-bold border-b border-dotted border-[#888] pb-1">
            {active.label}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleBulkXml}
              className="h-[36px] bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold hover:bg-[#F0FDF4] cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Exportar Lote XML ({filteredMinutas.length})
            </button>
            <button
              type="button"
              onClick={() => {
                exportToCsv(
                  'arquivos_financeiros_fiscais.csv',
                  ['Numero', 'Tipo', 'Parceiro', 'Vencimento', 'Valor', 'Status'],
                  data.financeiro.map((f) => [f.numero, f.kind, f.parceiro, f.vencimento, f.valor.toFixed(2), f.status]),
                );
                onNotify('Arquivo financeiro/fiscal exportado em CSV.');
              }}
              className="h-[36px] bg-white border border-[#2563EB] text-[#1D4ED8] text-[11px] font-bold hover:bg-[#EFF6FF] cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Exportar SPED / Financeiro (CSV)
            </button>
          </div>
        </div>
      );
    }

    // Exact centered card: 301 - Relatório de CT-Es emitidos (image_6e66c17d.png)
    const cardTitle =
      active.code === '301'
        ? '301 - Relatório de CT-Es emitidos'
        : active.label;

    return (
      <div className="space-y-4">
        <div className="flex justify-center pt-4">
          <div className="w-full max-w-[490px] bg-white border border-[#666] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.08)] text-[#222]">
            <h2 className="text-[13px] font-bold text-[#111] border-b border-dotted border-[#888] pb-1.5 mb-3">
              {cardTitle}
            </h2>

            <div className="grid grid-cols-12 gap-2 mb-2">
              <div className="col-span-5">
                <label className="block text-[10px] font-bold mb-0.5">Unidade Emissora</label>
                <select className={selCls} defaultValue="TODAS">
                  <option value="TODAS">TODAS</option>
                  {data.workspace?.city && <option value={data.workspace.city}>{data.workspace.city}</option>}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-bold mb-0.5">Modal</label>
                <select value={modalFilter} onChange={(e) => setModalFilter(e.target.value)} className={selCls}>
                  <option value="TODOS">TODOS</option>
                  <option value="rodoviario">RODO</option>
                  <option value="aereo">AÉREO</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-bold mb-0.5">Serie</label>
                <input value={serie} onChange={(e) => setSerie(e.target.value)} className="h-[26px] w-full border border-[#9FB3C8] px-1.5 text-[11px] outline-none" />
              </div>
              <div className="col-span-3">
                <label className="block text-[10px] font-bold mb-0.5">Ambiente</label>
                <select value={ambiente} onChange={(e) => setAmbiente(e.target.value)} className={selCls}>
                  <option value="TODOS">TODOS</option>
                  <option value="PRODUCAO">PRODUÇÃO</option>
                  <option value="HOMOLOGACAO">HOMOLOG.</option>
                </select>
              </div>

              <div className="col-span-4">
                <label className="block text-[10px] font-bold mb-0.5">Tipo de data</label>
                <select className={selCls} defaultValue="AUTORIZADO">
                  <option value="AUTORIZADO">DT. AUTORIZADO</option>
                  <option value="EMISSAO">DT. EMISSÃO</option>
                </select>
              </div>
              <div className="col-span-3">
                <label className="block text-[10px] font-bold mb-0.5">Data Inicial:</label>
                <input type="date" value={dataInicial} onChange={(e) => setDataInicial(e.target.value)} className={reqCls} />
              </div>
              <div className="col-span-3">
                <label className="block text-[10px] font-bold mb-0.5">Data Final:</label>
                <input type="date" value={dataFinal} onChange={(e) => setDataFinal(e.target.value)} className={reqCls} />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-bold mb-0.5">Formato</label>
                <select value={formato} onChange={(e) => setFormato(e.target.value as 'EXCEL' | 'TELA')} className={selCls}>
                  <option value="EXCEL">EXCEL</option>
                  <option value="TELA">TELA</option>
                </select>
              </div>

              <div className="col-span-5">
                <label className="block text-[10px] font-bold mb-0.5">Status CTE</label>
                <select value={statusCte} onChange={(e) => setStatusCte(e.target.value)} className={selCls}>
                  <option value="AUTORIZADOS">AUTORIZADOS / INUTILIZADOS</option>
                  <option value="CANCELADOS">CANCELADOS</option>
                </select>
              </div>
              <div className="col-span-3">
                <label className="block text-[10px] font-bold mb-0.5">UF Origem</label>
                <select value={ufOrigem} onChange={(e) => setUfOrigem(e.target.value)} className="h-[26px] w-full bg-[#ECECEC] border border-[#999] px-1 text-[11px] font-bold">
                  <option value="TODAS">Selecionar</option>
                  {UFS.map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-4 flex items-end justify-end gap-1.5">
                {(active.code === '157' || active.code === '070') && (
                  <button
                    type="button"
                    onClick={handleBulkXml}
                    className="h-[26px] px-2.5 bg-[#E6F4EA] border border-[#16A34A] text-[#15803D] text-[10px] font-bold cursor-pointer"
                  >
                    XML
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGerar}
                  className="h-[26px] w-full bg-[#F2F2F2] hover:bg-[#E5E5E5] border border-[#999] text-[11px] font-bold text-[#333] cursor-pointer"
                >
                  GERAR
                </button>
              </div>
            </div>
          </div>
        </div>

        {showTable && (
          <div className="bg-white border border-[#B0B0B0] overflow-x-auto max-w-5xl mx-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
                  <th className="p-2 text-left">CT-e / MINUTA</th>
                  <th className="p-2 text-left">MODAL</th>
                  <th className="p-2 text-left">REMETENTE</th>
                  <th className="p-2 text-left">DESTINATÁRIO</th>
                  <th className="p-2 text-center">PREVISÃO</th>
                  <th className="p-2 text-right">VALOR</th>
                  <th className="p-2 text-center">DACTE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {filteredMinutas.map((m) => (
                  <tr key={m.id} className="hover:bg-[#EBF3FB]">
                    <td className="p-2 font-mono font-bold">{m.numero}</td>
                    <td className="p-2 uppercase">{m.modal}</td>
                    <td className="p-2">{m.remetente}</td>
                    <td className="p-2">{m.destinatario}</td>
                    <td className="p-2 text-center font-mono">{formatDateBR(m.previsaoEntrega)}</td>
                    <td className="p-2 text-right font-mono">{formatBRL(m.valorFrete)}</td>
                    <td className="p-2 text-center">
                      <button type="button" onClick={() => setDacteMinuta(m)} className="cursor-pointer hover:text-[#1D4ED8]">
                        <Printer className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {dacteMinuta && (
          <DactePreviewModal
            open
            minuta={dacteMinuta}
            workspace={data.workspace}
            onNotify={(msg, tone) => onNotify(msg, tone === 'error' ? 'error' : 'success')}
            onClose={() => setDacteMinuta(null)}
          />
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col min-h-full bg-[#E2E2E2]">
      <ModuleTopNav
        tabs={FISCAL_TABS}
        activeGroup={active.group}
        activeCode={active.code}
        onSelect={(group, code, label) => setActive({ group, code, label })}
      />
      <div className="p-2.5 flex-1">{renderContent()}</div>
    </div>
  );
}
