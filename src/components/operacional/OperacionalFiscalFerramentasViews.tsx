import React, { useMemo, useState } from 'react';
import {
  Download,
  FileCheck2,
  FileSpreadsheet,
  Mail,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatKg,
  todayISO,
} from '../../lib/tmsUtils';
import { Minuta, TmsDataState } from '../../lib/types';
import { VolumeLabelsModal } from '../BarcodeLabelsModal';
import { DactePreviewModal } from '../DactePreviewModal';
import { copyTextToClipboard } from '../coletas/coletaDesktopHelpers';

const reqCls =
  'h-[24px] w-full bg-white border border-[#E05252] rounded-[1px] px-1.5 text-[11px] text-[#222] outline-none focus:border-[#B91C1C]';
const whiteInputCls =
  'h-[24px] w-full bg-white border border-[#B8B8B8] rounded-[1px] px-1.5 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';
const selCls =
  'h-[24px] w-full bg-white border border-[#B8B8B8] rounded-[1px] px-1 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';

function downloadTextFile(filename: string, content: string, mime = 'application/xml;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// -----------------------------------------------------------------------------
// 092 - Gerar CT-e (image_c295f653.png)
// -----------------------------------------------------------------------------
export function GerarCteView({
  data,
  title = '092 - Gerar CT-e',
  onRefresh,
  onNotify,
}: {
  data: TmsDataState;
  title?: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [search, setSearch] = useState('');
  const [modalFilter, setModalFilter] = useState('TODOS');
  const [dataDe, setDataDe] = useState('');
  const [dataAte, setDataAte] = useState('');
  const [centroCusto, setCentroCusto] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dacteMinuta, setDacteMinuta] = useState<Minuta | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.minutas.filter((m) => {
      if (modalFilter !== 'TODOS' && m.modal !== modalFilter) return false;
      if (dataDe && m.previsaoEntrega < dataDe) return false;
      if (dataAte && m.previsaoEntrega > dataAte) return false;
      if (!q) return true;
      return (
        m.numero.toLowerCase().includes(q) ||
        m.numeroNfe.toLowerCase().includes(q) ||
        m.remetente.toLowerCase().includes(q) ||
        m.destinatario.toLowerCase().includes(q) ||
        (m.coletaNumero ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.minutas, search, modalFilter, dataDe, dataAte]);

  const handleDownloadXml = (m: Minuta) => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<cteProc versao="4.00">
  <CTe>
    <infCte>
      <ide>
        <nCT>${m.numero.replace(/\D/g, '') || '1'}</nCT>
        <dhEmi>${new Date().toISOString()}</dhEmi>
        <modal>${m.modal === 'aereo' ? '02' : '01'}</modal>
      </ide>
      <emit><xNome>${data.workspace?.companyName || 'Transportadora'}</xNome><CNPJ>${data.workspace?.cnpj || ''}</CNPJ></emit>
      <rem><xNome>${m.remetente}</xNome><CNPJ>${m.remetenteDoc || ''}</CNPJ></rem>
      <dest><xNome>${m.destinatario}</xNome><CNPJ>${m.destinatarioDoc || ''}</CNPJ></dest>
      <vPrest><vTPrest>${m.valorFrete.toFixed(2)}</vTPrest></vPrest>
      <infCTeNorm><infDoc><infNFe><chave>${m.numeroNfe}</chave></infNFe></infDoc></infCTeNorm>
    </infCte>
  </CTe>
</cteProc>`;
    downloadTextFile(`CTe_${m.numero}.xml`, xml);
    onNotify(`XML do CT-e ${m.numero} gerado com sucesso.`);
  };

  const handleCopyEmail = () => {
    const chosen = filtered.filter((m) => selectedIds.includes(m.id));
    const list = chosen.length > 0 ? chosen : filtered;
    const text = list
      .map((m) => `${m.numero} | NF-e: ${m.numeroNfe} | ${m.destinatario} | ${formatBRL(m.valorFrete)}`)
      .join('\n');
    void copyTextToClipboard(text || 'Nenhum CT-e listado.');
    onNotify(`Resumo de ${list.length} CT-e(s) copiado para envio por e-mail.`);
  };

  return (
    <div className="space-y-2 text-[#222]">
      <div className="bg-white border border-[#C8C8C8] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#888] pb-1 mb-2">
          <h2 className="text-[13px] font-bold text-[#111]">{title}</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyEmail}
              className="h-[24px] px-2.5 bg-[#F5F5F5] border border-[#999] text-[10px] font-bold hover:bg-[#EAEAEA] cursor-pointer inline-flex items-center gap-1"
            >
              <Mail className="w-3 h-3" />
              Copiar p/ E-mail
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="w-full sm:w-[210px]">
            <label className="block text-[10px] font-bold mb-0.5">Cliente / Coleta / Documento</label>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className={whiteInputCls} />
          </div>
          <div className="w-[115px]">
            <label className="block text-[10px] font-bold mb-0.5">Modal</label>
            <select value={modalFilter} onChange={(e) => setModalFilter(e.target.value)} className={selCls}>
              <option value="TODOS">TODOS</option>
              <option value="rodoviario">RODOVIÁRIO</option>
              <option value="aereo">AÉREO</option>
            </select>
          </div>
          <div className="w-[140px]">
            <label className="block text-[10px] font-bold mb-0.5">Emissor</label>
            <input value={data.workspace?.companyName || 'MATRIZ'} readOnly className={`${whiteInputCls} bg-[#F3F4F6]`} />
          </div>
          <div className="w-[115px]">
            <label className="block text-[10px] font-bold mb-0.5">Centro custo</label>
            <input value={centroCusto} onChange={(e) => setCentroCusto(e.target.value)} className={whiteInputCls} />
          </div>
          <div className="w-[122px]">
            <label className="block text-[10px] font-bold mb-0.5">De</label>
            <input type="date" value={dataDe} onChange={(e) => setDataDe(e.target.value)} className={whiteInputCls} />
          </div>
          <div className="w-[122px]">
            <label className="block text-[10px] font-bold mb-0.5">Até</label>
            <input type="date" value={dataAte} onChange={(e) => setDataAte(e.target.value)} className={whiteInputCls} />
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="h-[24px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer shrink-0 inline-flex items-center gap-1"
          >
            <Search className="w-3 h-3" />
            Pesquisar
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="py-3 text-center text-[11px] font-bold bg-[#F7F7F7] border-b border-[#CCC]">
            Nenhum resultado encontrado.
          </div>
        ) : (
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
                <th className="w-7 py-1.5 px-1 border-r border-[#D6D2C4]">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedIds.length === filtered.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((m) => m.id) : [])}
                  />
                </th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MINUTA / CT-e</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MODAL</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">NF-e</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">REMETENTE</th>
                <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINATÁRIO</th>
                <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">PESO</th>
                <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">VALOR FRETE</th>
                <th className="px-2 py-1.5 text-center">AÇÕES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {filtered.map((m) => (
                <tr key={m.id} className="hover:bg-[#EBF3FB]">
                  <td className="text-center py-1.5 border-r border-[#EAEAEA]">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(m.id)}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id],
                        )
                      }
                    />
                  </td>
                  <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA]">{m.numero}</td>
                  <td className="px-2 py-1.5 uppercase border-r border-[#EAEAEA]">{m.modal}</td>
                  <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA]">{m.numeroNfe}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.remetente}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.destinatario}</td>
                  <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA]">{formatKg(m.pesoKg)}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">{formatBRL(m.valorFrete)}</td>
                  <td className="px-2 py-1.5 text-center">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDacteMinuta(m)}
                        className="px-1.5 py-0.5 bg-[#EFF6FF] border border-[#2563EB] text-[#1D4ED8] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                        title="Gerar / Visualizar DACTE"
                      >
                        <Printer className="w-3 h-3" />
                        DACTE
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadXml(m)}
                        className="px-1.5 py-0.5 bg-[#F0FDF4] border border-[#16A34A] text-[#15803D] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                        title="Baixar XML"
                      >
                        <Download className="w-3 h-3" />
                        XML
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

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
}

// -----------------------------------------------------------------------------
// 232 - Arquivo de comprovantes (image_158850c7.png)
// -----------------------------------------------------------------------------
export function ArquivoComprovantesView({
  data,
  title = '232 - Arquivo de comprovantes',
  onNotify,
}: {
  data: TmsDataState;
  title?: string;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [cliente, setCliente] = useState('');
  const [loteFilter, setLoteFilter] = useState('');
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const [protocolOpen, setProtocolOpen] = useState(false);

  const delivered = useMemo(() => {
    const q = cliente.trim().toLowerCase();
    const l = loteFilter.trim().toLowerCase();
    return data.minutas
      .filter((m) => m.status === 'entregue' || Boolean(m.recebedorNome) || Boolean(m.comprovanteNome))
      .filter((m) => {
        const dt = (m.dataEntrega || m.previsaoEntrega || '').slice(0, 10);
        if (dataInicial && dt < dataInicial) return false;
        if (dataFinal && dt > dataFinal) return false;
        if (l && !m.numero.toLowerCase().includes(l)) return false;
        if (!q) return true;
        return (
          m.remetente.toLowerCase().includes(q) ||
          m.destinatario.toLowerCase().includes(q) ||
          (m.recebedorNome ?? '').toLowerCase().includes(q)
        );
      });
  }, [data.minutas, cliente, loteFilter, dataInicial, dataFinal]);

  return (
    <div className="space-y-2 text-[#222]">
      <div className="flex flex-col xl:flex-row gap-2 items-stretch">
        <div className="flex-1 bg-white border border-[#C8C8C8] p-3">
          <div className="border-b border-dotted border-[#888] pb-1 mb-2">
            <h2 className="text-[13px] font-bold text-[#111]">{title}</h2>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="w-[140px]">
              <label className="block text-[10px] font-bold mb-0.5">LOTE / Minuta</label>
              <input value={loteFilter} onChange={(e) => setLoteFilter(e.target.value)} className={whiteInputCls} placeholder="Ex.: MIN-..." />
            </div>
            <div className="w-[125px]">
              <label className="block text-[10px] font-bold mb-0.5">Data Inicial</label>
              <input type="date" value={dataInicial} onChange={(e) => setDataInicial(e.target.value)} className={reqCls} />
            </div>
            <div className="w-[125px]">
              <label className="block text-[10px] font-bold mb-0.5">Data Final</label>
              <input type="date" value={dataFinal} onChange={(e) => setDataFinal(e.target.value)} className={reqCls} />
            </div>
            <div className="w-[200px]">
              <label className="block text-[10px] font-bold mb-0.5">Cliente / Recebedor</label>
              <input value={cliente} onChange={(e) => setCliente(e.target.value)} className={whiteInputCls} />
            </div>
            <button
              type="button"
              onClick={() => onNotify(`${delivered.length} comprovante(s) encontrado(s).`)}
              className="h-[24px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer shrink-0"
            >
              PESQUISAR
            </button>
          </div>
        </div>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setProtocolOpen(true)}
            className="h-[38px] px-3 bg-white border-2 border-[#333] text-[11px] font-bold hover:bg-[#F3F4F6] cursor-pointer inline-flex items-center gap-1.5"
          >
            <FileCheck2 className="w-4 h-4" />
            <span>Protocolo de entregas</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">LOTE</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">DATA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">OPERADOR / RECEBEDOR</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">REMESSAS</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">CLIENTE</th>
              <th className="px-2 py-1.5 text-left">REFERÊNCIA / POD</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {delivered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[#666]">
                  Nenhum comprovante de entrega registrado até o momento.
                </td>
              </tr>
            ) : (
              delivered.map((m, idx) => (
                <tr key={m.id} className="hover:bg-[#EBF3FB]">
                  <td className="px-2 py-1.5 font-mono font-bold border-r border-[#EAEAEA]">LT-{String(idx + 1).padStart(4, '0')}</td>
                  <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">
                    {formatDateBR((m.dataEntrega || m.previsaoEntrega).slice(0, 10))}
                  </td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.recebedorNome || 'Baixa Operacional'}</td>
                  <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA]">{m.numero}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.destinatario}</td>
                  <td className="px-2 py-1.5 text-[#444]">{m.comprovanteNome || `NF-e ${m.numeroNfe}`}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {protocolOpen && (
        <div className="fixed inset-0 z-[90] bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#999] shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="px-3 py-2 bg-[#F2F2F2] border-b border-[#CCC] flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#111]">Protocolo de Entregas ({delivered.length})</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-[24px] px-2.5 bg-[#0F2C4C] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Printer className="w-3 h-3" />
                  Imprimir
                </button>
                <button type="button" onClick={() => setProtocolOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="p-4 overflow-y-auto text-[11px] space-y-2">
              <div className="font-bold text-[13px]">{data.workspace?.companyName || 'Transportadora'} — Emitido em {formatDateBR(todayISO())}</div>
              <table className="w-full border-collapse border border-[#999]">
                <thead>
                  <tr className="bg-[#F6F2E4] text-left">
                    <th className="p-1.5 border border-[#999]">Minuta</th>
                    <th className="p-1.5 border border-[#999]">NF-e</th>
                    <th className="p-1.5 border border-[#999]">Destinatário</th>
                    <th className="p-1.5 border border-[#999]">Recebedor</th>
                    <th className="p-1.5 border border-[#999]">Data</th>
                  </tr>
                </thead>
                <tbody>
                  {delivered.map((m) => (
                    <tr key={m.id}>
                      <td className="p-1.5 border border-[#999] font-mono">{m.numero}</td>
                      <td className="p-1.5 border border-[#999] font-mono">{m.numeroNfe}</td>
                      <td className="p-1.5 border border-[#999]">{m.destinatario}</td>
                      <td className="p-1.5 border border-[#999]">{m.recebedorNome || '—'}</td>
                      <td className="p-1.5 border border-[#999] font-mono">{formatDateBR((m.dataEntrega || m.previsaoEntrega).slice(0, 10))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Relatórios Operacionais
// -----------------------------------------------------------------------------
export function RelatoriosOperacionalView({
  data,
  onNotify,
}: {
  data: TmsDataState;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const reports = [
    {
      title: 'Minutas / CT-e Emitidos',
      count: data.minutas.length,
      action: () =>
        exportToCsv(
          'relatorio_minutas.csv',
          ['Numero', 'Modal', 'NF-e', 'Remetente', 'Destinatario', 'Origem', 'Destino', 'Peso', 'Frete', 'Status'],
          data.minutas.map((m) => [
            m.numero, m.modal, m.numeroNfe, m.remetente, m.destinatario, m.origem, m.destino,
            String(m.pesoKg), String(m.valorFrete), m.status,
          ]),
        ),
    },
    {
      title: 'Ordens de Coleta',
      count: data.coletas.length,
      action: () =>
        exportToCsv(
          'relatorio_coletas.csv',
          ['Numero', 'Solicitante', 'Endereco', 'Cidade/UF', 'Data', 'Volumes', 'Peso', 'Status'],
          data.coletas.map((c) => [
            c.numero, c.solicitante, c.endereco, c.cidadeUf, c.dataColeta, String(c.volumes), String(c.pesoKg), c.status,
          ]),
        ),
    },
    {
      title: 'Manifestos / Viagens',
      count: data.manifestos.length,
      action: () =>
        exportToCsv(
          'relatorio_manifestos.csv',
          ['Numero', 'Origem', 'Destino', 'Placa', 'Motorista', 'Data', 'Entregas', 'Status'],
          data.manifestos.map((m) => [
            m.numero, m.origem, m.destino, m.veiculoPlaca, m.motoristaNome, m.dataSaida, String(m.minutaIds.length), m.status,
          ]),
        ),
    },
    {
      title: 'Ocorrências / SAC',
      count: data.ocorrencias.length,
      action: () =>
        exportToCsv(
          'relatorio_ocorrencias.csv',
          ['Minuta', 'Codigo', 'Motivo', 'Responsavel', 'Status'],
          data.ocorrencias.map((o) => [o.minutaNumero, o.codigo, o.motivo, o.responsavel || '', o.status]),
        ),
    },
    {
      title: 'Cotações Comerciais',
      count: data.cotacoes.length,
      action: () =>
        exportToCsv(
          'relatorio_cotacoes.csv',
          ['Numero', 'Cliente', 'Modal', 'Origem', 'Destino', 'Peso', 'Frete', 'Status'],
          data.cotacoes.map((c) => [
            c.numero, c.clienteNome, c.modal, c.origem, c.destino, String(c.pesoKg), String(c.valorFrete), c.status,
          ]),
        ),
    },
  ];

  return (
    <div className="bg-white border border-[#C8C8C8] p-4 text-[#222]">
      <div className="border-b border-[#666] pb-1.5 mb-3">
        <h2 className="text-[14px] font-bold text-[#111]">Relatórios Operacionais</h2>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {reports.map((r) => (
          <div key={r.title} className="border border-[#CFCFCF] bg-[#FAFAFA] p-3 flex flex-col justify-between gap-3">
            <div>
              <div className="text-[12px] font-bold text-[#111]">{r.title}</div>
              <div className="text-[11px] text-[#555] font-mono mt-0.5">{r.count} registro(s) na base</div>
            </div>
            <button
              type="button"
              onClick={() => {
                r.action();
                onNotify(`Relatório "${r.title}" exportado em CSV.`);
              }}
              className="h-[28px] px-3 bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold hover:bg-[#F0FDF4] cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Exportar Excel (CSV)
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 104 - Gerar Etiquetas de Volume (Code 39 térmico 100×150mm)
// -----------------------------------------------------------------------------
export function GerarEtiquetasView({
  data,
  onNotify,
}: {
  data: TmsDataState;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [search, setSearch] = useState('');
  const [modalFilter, setModalFilter] = useState('TODOS');
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.minutas
      .filter((m) => m.status !== 'cancelada')
      .filter((m) => modalFilter === 'TODOS' || m.modal === modalFilter)
      .filter((m) => {
        if (!q) return true;
        return (
          m.numero.toLowerCase().includes(q) ||
          m.numeroNfe.toLowerCase().includes(q) ||
          m.destinatario.toLowerCase().includes(q) ||
          m.destino.toLowerCase().includes(q)
        );
      });
  }, [data.minutas, search, modalFilter]);

  return (
    <div className="space-y-2 text-[#222]">
      <div className="bg-white border border-[#C8C8C8] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#888] pb-1 mb-2">
          <h2 className="text-[13px] font-bold text-[#111]">104 - Gerar Etiquetas de Volume</h2>
          <span className="text-[10px] text-[#555]">Impressão térmica 100×150mm · Código de barras Code 39</span>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-[230px]">
            <label className="block text-[10px] font-bold mb-0.5">Minuta / NF-e / Destinatário</label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar..."
              className={whiteInputCls}
            />
          </div>
          <div className="w-[120px]">
            <label className="block text-[10px] font-bold mb-0.5">Modal</label>
            <select value={modalFilter} onChange={(e) => setModalFilter(e.target.value)} className={selCls}>
              <option value="TODOS">TODOS</option>
              <option value="rodoviario">RODOVIÁRIO</option>
              <option value="aereo">AÉREO</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => onNotify(`${filtered.length} documento(s) pronto(s) para etiqueta.`)}
            className="h-[24px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer inline-flex items-center gap-1"
          >
            <Search className="w-3 h-3" />
            Filtrar
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MINUTA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">NF-e</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINATÁRIO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINO</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">VOL</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">PESO</th>
              <th className="px-2 py-1.5 text-center">ETIQUETA</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#666]">
                  Nenhum documento disponível para emissão de etiqueta.
                </td>
              </tr>
            ) : (
              filtered.map((m) => (
                <tr key={m.id} className="hover:bg-[#EBF3FB]">
                  <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA]">{m.numero}</td>
                  <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA]">{m.numeroNfe || '—'}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.destinatario}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.destino}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">{m.volumes}</td>
                  <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA]">{formatKg(m.pesoKg)}</td>
                  <td className="px-2 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => setLabelsMinuta(m)}
                      className="px-2 py-0.5 bg-[#EFF6FF] border border-[#2563EB] text-[#1D4ED8] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                    >
                      <Printer className="w-3 h-3" />
                      Imprimir ({m.volumes})
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {labelsMinuta && (
        <VolumeLabelsModal
          open
          minuta={labelsMinuta}
          workspace={data.workspace}
          onClose={() => setLabelsMinuta(null)}
        />
      )}
    </div>
  );
}

