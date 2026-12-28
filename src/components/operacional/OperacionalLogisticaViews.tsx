import React, { useMemo, useState } from 'react';
import {
  Ban,
  Barcode,
  FilePlus2,
  FileSpreadsheet,
  Link2,
  Lock,
  MapPin,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatKg,
  generateDocId,
  generateSeqCode,
  getManifestoCancelLock,
  getManifestoStartLock,
  todayISO,
} from '../../lib/tmsUtils';
import { bumpWorkspaceCounter, createRecord, updateRecord } from '../../lib/tmsService';
import { Manifesto, Minuta, ScreenCode, TmsDataState } from '../../lib/types';
import { ManifestoPrintModal, VolumeLabelsModal } from '../BarcodeLabelsModal';
import { DactePreviewModal } from '../DactePreviewModal';

const reqCls =
  'h-[24px] w-full bg-white border border-[#E05252] rounded-[1px] px-1.5 text-[11px] text-[#222] outline-none focus:border-[#B91C1C]';
const whiteInputCls =
  'h-[24px] w-full bg-white border border-[#B8B8B8] rounded-[1px] px-1.5 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';
const selCls =
  'h-[24px] w-full bg-white border border-[#B8B8B8] rounded-[1px] px-1 text-[11px] text-[#222] outline-none focus:border-[#1D4ED8]';

// -----------------------------------------------------------------------------
// 126 - Rastreamento de Remessas (image_e7c2c10a.png)
// -----------------------------------------------------------------------------
export function RastreamentoRemessasView({
  data,
  title = '126 - Rastreamento de Remessas',
  presetMode,
  onRefresh,
  onNotify,
  onNavigate,
  onOpenDespacho,
  onOpenManifestos,
}: {
  data: TmsDataState;
  title?: string;
  presetMode?: 'todos' | 'atrasados' | 'awb' | 'agendadas';
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onNavigate: (code: ScreenCode) => void;
  onOpenDespacho: () => void;
  onOpenManifestos: () => void;
}) {
  const [search, setSearch] = useState('');
  const [situacao, setSituacao] = useState('TODAS');
  const [ufDestino, setUfDestino] = useState('TODAS');
  const [dataDe, setDataDe] = useState('');
  const [dataAte, setDataAte] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dacteMinuta, setDacteMinuta] = useState<Minuta | null>(null);
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);

  const today = todayISO();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.minutas.filter((m) => {
      if (presetMode === 'atrasados' && (m.status === 'entregue' || m.status === 'cancelada' || m.previsaoEntrega >= today)) {
        return false;
      }
      if (presetMode === 'awb' && m.modal !== 'aereo' && !m.awb) {
        return false;
      }
      if (situacao !== 'TODAS') {
        if (situacao === 'ENTREGUE' && m.status !== 'entregue') return false;
        if (situacao === 'EM_TRANSITO' && m.status !== 'em_transito' && m.status !== 'saiu_entrega') return false;
        if (situacao === 'PENDENTE' && m.status !== 'emitida') return false;
        if (situacao === 'OCORRENCIA' && m.status !== 'ocorrencia') return false;
      }
      if (ufDestino !== 'TODAS' && !m.destino.toUpperCase().endsWith(ufDestino)) return false;
      if (dataDe && m.previsaoEntrega < dataDe) return false;
      if (dataAte && m.previsaoEntrega > dataAte) return false;
      if (!q) return true;
      return (
        m.numero.toLowerCase().includes(q) ||
        m.numeroNfe.toLowerCase().includes(q) ||
        m.remetente.toLowerCase().includes(q) ||
        m.destinatario.toLowerCase().includes(q) ||
        (m.awb ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.minutas, presetMode, situacao, ufDestino, dataDe, dataAte, search, today]);

  const counters = useMemo(() => {
    let finalizada = 0;
    let noPrazo = 0;
    let h24 = 0;
    let mesmoDia = 0;
    let mesmoDiaAtrasada = 0;
    filtered.forEach((m) => {
      if (m.status === 'entregue') finalizada += 1;
      else if (m.previsaoEntrega < today) mesmoDiaAtrasada += 1;
      else if (m.previsaoEntrega === today) mesmoDia += 1;
      else if (m.status === 'ocorrencia') h24 += 1;
      else noPrazo += 1;
    });
    return { finalizada, noPrazo, h24, mesmoDia, mesmoDiaAtrasada };
  }, [filtered, today]);

  const firstSelected = filtered.find((m) => selectedIds.includes(m.id)) ?? filtered[0] ?? null;

  return (
    <div className="space-y-2 text-[#222]">
      <div className="flex flex-col xl:flex-row gap-2 items-stretch">
        <div className="flex-1 bg-white border border-[#C8C8C8] p-3">
          <div className="border-b border-dotted border-[#888] pb-1 mb-2">
            <h2 className="text-[13px] font-bold text-[#111]">{title}</h2>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="w-[210px]">
              <label className="block text-[10px] font-bold mb-0.5">Cliente / Minuta / NF-e / AWB</label>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar..." className={whiteInputCls} />
            </div>
            <div className="w-[115px]">
              <label className="block text-[10px] font-bold mb-0.5">Situação</label>
              <select value={situacao} onChange={(e) => setSituacao(e.target.value)} className={selCls}>
                <option value="TODAS">TODAS</option>
                <option value="PENDENTE">EMITIDA</option>
                <option value="EM_TRANSITO">EM TRÂNSITO</option>
                <option value="ENTREGUE">FINALIZADA</option>
                <option value="OCORRENCIA">OCORRÊNCIA</option>
              </select>
            </div>
            <div className="w-[82px]">
              <label className="block text-[10px] font-bold mb-0.5">UF Dest.</label>
              <select value={ufDestino} onChange={(e) => setUfDestino(e.target.value)} className={selCls}>
                <option value="TODAS">TODAS</option>
                {Array.from(new Set(data.minutas.map((m) => m.destino.slice(-2).toUpperCase()).filter(Boolean))).map((uf) => (
                  <option key={uf} value={uf}>{uf}</option>
                ))}
              </select>
            </div>
            <div className="w-[122px]">
              <label className="block text-[10px] font-bold mb-0.5">De</label>
              <input type="date" value={dataDe} onChange={(e) => setDataDe(e.target.value)} className={reqCls} />
            </div>
            <div className="w-[122px]">
              <label className="block text-[10px] font-bold mb-0.5">Até</label>
              <input type="date" value={dataAte} onChange={(e) => setDataAte(e.target.value)} className={reqCls} />
            </div>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="h-[24px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer shrink-0"
              title="Atualizar"
            >
              <Search className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Right action buttons matching image_e7c2c10a.png */}
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-1 shrink-0 xl:w-[270px]">
          <button
            type="button"
            onClick={() => onNotify('Selecione uma coleta na tela 138 para vincular remessas.')}
            className="h-[30px] px-2 bg-white border border-[#999] hover:bg-[#F3F4F6] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-[#CA8A04]" />
            Vincular na coleta
          </button>
          <button
            type="button"
            onClick={() => onNavigate('001')}
            className="h-[30px] px-2 bg-white border border-[#999] hover:bg-[#F3F4F6] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-[#0F2C4C]" />
            Gerar Minuta
          </button>
          <button
            type="button"
            onClick={() => {
              if (!firstSelected) return onNotify('Nenhuma minuta selecionada.', 'error');
              setDacteMinuta(firstSelected);
            }}
            className="h-[30px] px-2 bg-white border border-[#2563EB] text-[#1D4ED8] hover:bg-[#EFF6FF] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir DACTE&apos;s
          </button>
          <button
            type="button"
            onClick={() => {
              if (!firstSelected) return onNotify('Nenhuma minuta selecionada.', 'error');
              setLabelsMinuta(firstSelected);
            }}
            className="h-[30px] px-2 bg-white border border-[#999] hover:bg-[#F3F4F6] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Barcode className="w-3.5 h-3.5" />
            Etiquetas
          </button>
          <button
            type="button"
            onClick={onOpenManifestos}
            className="h-[30px] px-2 bg-white border border-[#16A34A] text-[#15803D] hover:bg-[#F0FDF4] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5" />
            Manifestar
          </button>
          <button
            type="button"
            onClick={onOpenDespacho}
            className="h-[30px] px-2 bg-white border border-[#999] hover:bg-[#F3F4F6] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-[#1D4ED8]" />
            Despachar
          </button>
          <button
            type="button"
            onClick={() => onNavigate('510')}
            className="h-[30px] px-2 bg-white border border-[#D97706] text-[#B45309] hover:bg-[#FFFBEB] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer col-span-2"
          >
            <MapPin className="w-3.5 h-3.5" />
            Ocorrências / SAC
          </button>
        </div>
      </div>

      {/* Cream Grid */}
      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px] min-w-[820px]">
          <thead>
            <tr className="bg-[#F6F2E4] text-[#333] border-b border-[#B0B0B0] font-bold text-[10px]">
              <th className="w-7 py-1.5 px-1 border-r border-[#D6D2C4]">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && selectedIds.length === filtered.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((m) => m.id) : [])}
                />
              </th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">MINUTA / CT-e</th>
              <th className="px-1.5 py-1.5 text-center border-r border-[#D6D2C4] w-7">IMP</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">COLETA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">NF-e / DOC</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">VOL</th>
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">PESO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">REMETENTE</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">DESTINATÁRIO</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">TRECHO</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">PREVISÃO</th>
              <th className="px-2 py-1.5 text-center">STATUS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-8 text-center text-[#666]">
                  Nenhuma remessa encontrada para os filtros aplicados.
                </td>
              </tr>
            ) : (
              filtered.map((m) => (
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
                  <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA] whitespace-nowrap">
                    {m.numero}
                  </td>
                  <td className="text-center py-1.5 border-r border-[#EAEAEA]">
                    <button
                      type="button"
                      onClick={() => setDacteMinuta(m)}
                      className="cursor-pointer hover:text-[#1D4ED8]"
                      title="Imprimir DACTE"
                    >
                      <Printer className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                  <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA]">{m.coletaNumero || '—'}</td>
                  <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA]">{m.numeroNfe}</td>
                  <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA]">{m.volumes}</td>
                  <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA] whitespace-nowrap">{formatKg(m.pesoKg)}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.remetente}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.destinatario}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA] whitespace-nowrap">{m.origem} → {m.destino}</td>
                  <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">{formatDateBR(m.previsaoEntrega)}</td>
                  <td className="px-2 py-1.5 text-center">
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#F3F4F6] border border-[#CCC] uppercase">
                      {m.status.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="bg-[#F7F7F7] border-t border-[#B0B0B0] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold">
          <span className="font-mono text-[11px]">TOTAL MINUTAS: {filtered.length}</span>
          <div className="flex flex-wrap gap-1.5">
            <span className="px-2 py-0.5 bg-[#DFF2E1] border border-[#16A34A] text-[#14532D]">Finalizada : {counters.finalizada}</span>
            <span className="px-2 py-0.5 bg-white border border-[#999]">No prazo : {counters.noPrazo}</span>
            <span className="px-2 py-0.5 bg-[#FEF08A] border border-[#CA8A04]">24 Horas : {counters.h24}</span>
            <span className="px-2 py-0.5 bg-[#BFDBFE] border border-[#2563EB]">Mesmo dia : {counters.mesmoDia}</span>
            <span className="px-2 py-0.5 bg-[#FED7AA] border border-[#EA580C]">Mesmo dia atrasada : {counters.mesmoDiaAtrasada}</span>
          </div>
        </div>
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

// -----------------------------------------------------------------------------
// 186 - Manifestos > Agentes representantes (image_c4406432.png)
// -----------------------------------------------------------------------------
export function ManifestosAgentesView({
  data,
  title = '186 - Lista de Manifestos',
  auditMode = false,
  onRefresh,
  onNotify,
  onOpenFullManifestos,
}: {
  data: TmsDataState;
  title?: string;
  auditMode?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onOpenFullManifestos: () => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [dataEmissao, setDataEmissao] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [printMan, setPrintMan] = useState<Manifesto | null>(null);
  const [cancelTargets, setCancelTargets] = useState<Manifesto[] | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.manifestos.filter((m) => {
      if (statusFilter !== 'TODOS' && m.status !== statusFilter) return false;
      if (dataEmissao && m.dataSaida !== dataEmissao) return false;
      if (!q) return true;
      return (
        m.numero.toLowerCase().includes(q) ||
        m.motoristaNome.toLowerCase().includes(q) ||
        m.veiculoPlaca.toLowerCase().includes(q) ||
        m.destino.toLowerCase().includes(q)
      );
    });
  }, [data.manifestos, search, statusFilter, dataEmissao]);

  const handleSaidaEfetiva = async () => {
    if (selectedIds.length === 0) {
      onNotify('Selecione ao menos um manifesto para registrar saída efetiva.', 'error');
      return;
    }
    const targets = data.manifestos.filter((m) => selectedIds.includes(m.id));
    const eligible = targets.filter((m) => !getManifestoStartLock(m, data.minutas).locked);
    const skipped = targets.length - eligible.length;
    if (eligible.length === 0) {
      const firstReason = getManifestoStartLock(targets[0], data.minutas).reason;
      onNotify(
        firstReason || 'Nenhum manifesto selecionado pode iniciar viagem (já finalizado ou com documentos concluídos).',
        'error',
      );
      return;
    }
    try {
      await Promise.all(eligible.map((m) => updateRecord('manifestos', m.id, { status: 'em_viagem' })));
      await onRefresh();
      setSelectedIds([]);
      onNotify(
        skipped > 0
          ? `${eligible.length} manifesto(s) colocado(s) em viagem. ${skipped} bloqueado(s) por já estarem finalizados, em trânsito ou com documentos concluídos.`
          : `${eligible.length} manifesto(s) colocado(s) em viagem (Saída Efetiva).`,
      );
    } catch {
      onNotify('Erro ao atualizar saída efetiva.', 'error');
    }
  };

  const handleExcel = () => {
    exportToCsv(
      'manifestos.csv',
      ['Cod', 'Rota', 'Data Saida', 'Agente/Motorista', 'Placa', 'Status', 'Custo', 'Entregas'],
      filtered.map((m) => [
        m.numero,
        `${m.origem} -> ${m.destino}`,
        formatDateBR(m.dataSaida),
        m.motoristaNome,
        m.veiculoPlaca,
        m.status.toUpperCase(),
        String(m.freteTerceiro ?? 0),
        String(m.minutaIds.length),
      ]),
    );
  };

  const requestCancelSelected = () => {
    if (selectedIds.length === 0) {
      onNotify('Selecione ao menos um manifesto/despacho para cancelar.', 'error');
      return;
    }
    const targets = data.manifestos.filter((m) => selectedIds.includes(m.id));
    const eligible = targets.filter(
      (m) => !getManifestoCancelLock(m, data.minutas, data.ocorrencias).locked,
    );
    if (eligible.length === 0) {
      const reason = getManifestoCancelLock(targets[0], data.minutas, data.ocorrencias).reason;
      onNotify(
        reason || 'Não é possível cancelar: já possui vínculo, ocorrência ou saída em viagem.',
        'error',
      );
      return;
    }
    setCancelTargets(eligible);
  };

  const confirmCancel = async () => {
    if (!cancelTargets || cancelTargets.length === 0) return;
    setCancelBusy(true);
    try {
      await Promise.all(
        cancelTargets.map((m) => updateRecord('manifestos', m.id, { status: 'cancelado' })),
      );
      await onRefresh();
      setSelectedIds([]);
      onNotify(`${cancelTargets.length} manifesto(s)/despacho(s) cancelado(s) com sucesso.`);
      setCancelTargets(null);
    } catch {
      onNotify('Erro ao cancelar manifesto/despacho.', 'error');
    } finally {
      setCancelBusy(false);
    }
  };

  return (
    <div className="space-y-2 text-[#222]">
      <div className="flex flex-col xl:flex-row gap-2 items-stretch">
        <div className="flex-1 bg-white border border-[#C8C8C8] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#888] pb-1 mb-2">
            <h2 className="text-[13px] font-bold text-[#111]">{title}</h2>
            {auditMode && (
              <span className="text-[10px] font-bold text-[#92400E] bg-[#FFFBEB] border border-[#F59E0B] px-1.5 py-0.5">
                Modo Auditoria: verifica CIOT, vínculos, ocorrências e elegibilidade de cancelamento
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-[210px]">
              <label className="block text-[10px] font-bold mb-0.5">Manifesto / Motorista / Placa</label>
              <input value={search} onChange={(e) => setSearch(e.target.value)} className={whiteInputCls} placeholder="Buscar..." />
            </div>
            <div className="w-[120px]">
              <label className="block text-[10px] font-bold mb-0.5">Status</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selCls}>
                <option value="TODOS">TODOS</option>
                <option value="aberto">ABERTO</option>
                <option value="em_viagem">EM VIAGEM</option>
                <option value="encerrado">ENCERRADO</option>
                <option value="cancelado">CANCELADO</option>
              </select>
            </div>
            <div className="w-[125px]">
              <label className="block text-[10px] font-bold mb-0.5">Data Emissão</label>
              <input type="date" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} className={whiteInputCls} />
            </div>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="h-[24px] px-2.5 bg-[#F3F4F6] border border-[#999] text-[10px] font-bold hover:bg-[#E5E7EB] cursor-pointer inline-flex items-center gap-1"
            >
              <Search className="w-3 h-3" />
              PESQUISAR
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenFullManifestos}
            className="h-[32px] px-2.5 bg-white border border-[#999] hover:bg-[#F3F4F6] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Incluir
          </button>
          <button
            type="button"
            onClick={() => {
              const first = filtered.find((m) => selectedIds.includes(m.id)) ?? filtered[0];
              if (!first) return onNotify('Nenhum manifesto para imprimir.', 'error');
              setPrintMan(first);
            }}
            className="h-[32px] px-2.5 bg-white border border-[#2563EB] text-[#1D4ED8] hover:bg-[#EFF6FF] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={handleExcel}
            className="h-[32px] px-2.5 bg-white border border-[#16A34A] text-[#15803D] hover:bg-[#F0FDF4] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => void handleSaidaEfetiva()}
            className="h-[32px] px-2.5 bg-white border border-[#16A34A] text-[#15803D] hover:bg-[#F0FDF4] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5" />
            Saída Efetiva
          </button>
          <button
            type="button"
            onClick={requestCancelSelected}
            className="h-[32px] px-2.5 bg-white border border-[#DC2626] text-[#B91C1C] hover:bg-[#FEF2F2] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            title="Cancelar apenas manifestos/despachos sem vínculo, ocorrência ou saída em viagem"
          >
            <Ban className="w-3.5 h-3.5" />
            Cancelar
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px] min-w-[780px]">
          <thead>
            <tr className="bg-[#F6F2E4] text-[#333] border-b border-[#B0B0B0] font-bold text-[10px]">
              <th className="w-7 py-1.5 px-1 border-r border-[#D6D2C4]">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && selectedIds.length === filtered.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((m) => m.id) : [])}
                />
              </th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">COD</th>
              <th className="px-1.5 py-1.5 text-center border-r border-[#D6D2C4] w-7">IMP</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">ROTA</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">SAÍDA</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">AGENTE / MOTORISTA</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">PLACA</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">STATUS</th>
              <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">DOCS</th>
              {auditMode && (
                <th className="px-2 py-1.5 text-center border-r border-[#D6D2C4]">AUDITORIA / CIOT</th>
              )}
              <th className="px-2 py-1.5 text-right border-r border-[#D6D2C4]">CUSTO</th>
              <th className="px-2 py-1.5 text-center">CANCELAR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={auditMode ? 12 : 11} className="py-8 text-center text-[#666]">
                  Nenhum manifesto encontrado. Clique em <strong>Incluir</strong> para abrir um novo registro.
                </td>
              </tr>
            ) : (
              filtered.map((m) => {
                const lock = getManifestoCancelLock(m, data.minutas, data.ocorrencias);
                const missingCiot = !m.ciot || !m.ciot.trim();
                return (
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
                    <td className="px-2 py-1.5 font-mono font-bold text-[#0F2C4C] border-r border-[#EAEAEA] whitespace-nowrap">{m.numero}</td>
                    <td className="text-center py-1.5 border-r border-[#EAEAEA]">
                      <button type="button" onClick={() => setPrintMan(m)} className="cursor-pointer hover:text-[#1D4ED8]" title="Imprimir">
                        <Printer className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                    <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{m.origem} → {m.destino}</td>
                    <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA] whitespace-nowrap">{formatDateBR(m.dataSaida)}</td>
                    <td className="px-2 py-1.5 font-semibold border-r border-[#EAEAEA]">{m.motoristaNome}</td>
                    <td className="px-2 py-1.5 text-center font-mono border-r border-[#EAEAEA]">{m.veiculoPlaca}</td>
                    <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA]">
                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#F3F4F6] border border-[#CCC] uppercase whitespace-nowrap">
                        {m.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center font-mono font-bold border-r border-[#EAEAEA]">
                      {m.minutaIds.length}
                    </td>
                    {auditMode && (
                      <td className="px-2 py-1.5 text-center border-r border-[#EAEAEA] text-[10px]">
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          <span className={`px-1 py-0.5 border font-bold ${missingCiot ? 'bg-amber-50 border-amber-400 text-amber-800' : 'bg-emerald-50 border-emerald-400 text-emerald-800'}`}>
                            {missingCiot ? 'Sem CIOT' : 'CIOT OK'}
                          </span>
                          {lock.ocorrenciasCount > 0 && (
                            <span className="px-1 py-0.5 border bg-red-50 border-red-400 text-red-800 font-bold">
                              {lock.ocorrenciasCount} Ocorr.
                            </span>
                          )}
                        </div>
                      </td>
                    )}
                    <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA] whitespace-nowrap">{formatBRL(m.freteTerceiro ?? 0)}</td>
                    <td className="px-2 py-1.5 text-center">
                      {lock.locked ? (
                        <span
                          title={lock.reason}
                          className="inline-flex items-center gap-1 text-[10px] text-[#777] cursor-not-allowed"
                        >
                          <Lock className="w-3 h-3" />
                          {m.status === 'cancelado' ? 'Cancelado' : 'Bloq.'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setCancelTargets([m])}
                          className="px-1.5 py-0.5 bg-[#FEF2F2] border border-[#DC2626] text-[#B91C1C] text-[10px] font-bold cursor-pointer hover:bg-[#FEE2E2]"
                        >
                          Cancelar
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {printMan && (
        <ManifestoPrintModal
          open
          manifesto={printMan}
          minutas={data.minutas.filter((m) => printMan.minutaIds.includes(m.id))}
          workspace={data.workspace}
          onClose={() => setPrintMan(null)}
        />
      )}

      {cancelTargets && (
        <div className="fixed inset-0 z-[95] bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#999] shadow-2xl w-full max-w-md">
            <div className="px-3 py-2 bg-[#FEF2F2] border-b border-[#FCA5A5] flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#991B1B]">
                Confirmar cancelamento
              </span>
              <button type="button" onClick={() => setCancelTargets(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-[#991B1B]" />
              </button>
            </div>
            <div className="p-3 text-[11px] space-y-2 text-[#222]">
              <p>
                Deseja cancelar{' '}
                <strong>
                  {cancelTargets.map((t) => t.numero).join(', ')}
                </strong>
                ?
              </p>
              <p className="text-[#555]">
                Verificado: sem documentos ativos vinculados, sem ocorrências em viagem e ainda não despachado.
              </p>
            </div>
            <div className="px-3 py-2 bg-[#F5F5F5] border-t border-[#DDD] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTargets(null)}
                className="h-[26px] px-3 bg-white border border-[#999] text-[11px] font-bold cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={cancelBusy}
                onClick={() => void confirmCancel()}
                className="h-[26px] px-3 bg-[#DC2626] text-white border border-[#991B1B] text-[11px] font-bold cursor-pointer disabled:opacity-60"
              >
                {cancelBusy ? 'Cancelando...' : 'Confirmar Cancelamento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// 130 - Incluir novo (Despacho / AWB) — image_aa6a0bce.png
// -----------------------------------------------------------------------------
export function IncluirDespachoView({
  uid,
  data,
  onRefresh,
  onNotify,
  onOpenList,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onOpenList: () => void;
}) {
  const [empresaTransf, setEmpresaTransf] = useState('');
  const [servico, setServico] = useState('AÉREO EXPRESSO');
  const [dataEmissao, setDataEmissao] = useState(todayISO());
  const [unidade, setUnidade] = useState(data.workspace?.city || 'MATRIZ');
  const [awb, setAwb] = useState('');
  const [numCte, setNumCte] = useState('');
  const [remetente, setRemetente] = useState('');
  const [destinatario, setDestinatario] = useState('');
  const [tomador, setTomador] = useState('');
  const [spot, setSpot] = useState('');
  const [volumes, setVolumes] = useState('0');
  const [pesoReal, setPesoReal] = useState('0');
  const [pesoCubado, setPesoCubado] = useState('0.00');
  const [valorTransp, setValorTransp] = useState('0.00');
  const [pesoTaxado, setPesoTaxado] = useState('0');
  const [origemBase, setOrigemBase] = useState(data.workspace?.city || 'SP');
  const [trechoDestino, setTrechoDestino] = useState('');
  const [natureza, setNatureza] = useState('CARGA GERAL');
  const [temperatura, setTemperatura] = useState('Não aplicável');
  const [embalagem, setEmbalagem] = useState('CAIXA');
  const [respSeguro, setRespSeguro] = useState('Emitente');

  const [selectedMinutaId, setSelectedMinutaId] = useState('');
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const addedMinutas = useMemo(
    () => data.minutas.filter((m) => addedIds.includes(m.id)),
    [data.minutas, addedIds],
  );

  const recalcFrom = (list: Minuta[]) => {
    const vol = list.reduce((s, m) => s + (m.volumes || 0), 0);
    const pr = list.reduce((s, m) => s + (m.pesoKg || 0), 0);
    const pt = list.reduce((s, m) => s + (m.pesoTaxado || m.pesoKg || 0), 0);
    const vt = list.reduce((s, m) => s + (m.valorFrete || 0), 0);
    setVolumes(String(vol));
    setPesoReal(pr.toFixed(2));
    setPesoTaxado(pt.toFixed(2));
    setValorTransp(vt.toFixed(2));
    if (list[0]) {
      if (!remetente) setRemetente(list[0].remetente);
      if (!destinatario) setDestinatario(list[0].destinatario);
      if (!trechoDestino) setTrechoDestino(list[0].destino);
    }
  };

  const handleInsertMinuta = () => {
    if (!selectedMinutaId) return;
    if (addedIds.includes(selectedMinutaId)) {
      onNotify('Minuta já adicionada ao despacho.', 'error');
      return;
    }
    const next = [...addedIds, selectedMinutaId];
    setAddedIds(next);
    recalcFrom(data.minutas.filter((m) => next.includes(m.id)));
    setSelectedMinutaId('');
  };

  const handleRemoveMinuta = (id: string) => {
    const next = addedIds.filter((x) => x !== id);
    setAddedIds(next);
    recalcFrom(data.minutas.filter((m) => next.includes(m.id)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empresaTransf.trim() || !trechoDestino.trim()) {
      onNotify('Informe a Empresa de Transferência e o Trecho Destino.', 'error');
      return;
    }
    setSaving(true);
    try {
      const nextNum = data.workspace?.proximoManifesto ?? 1001;
      const numero = generateSeqCode('MDF', nextNum);
      const id = generateDocId('MDF');
      const totalCarga = addedMinutas.reduce((s, m) => s + (m.valorNota || 0), 0);
      await createRecord('manifestos', id, uid, {
        numero,
        origem: clampStr(origemBase || 'MATRIZ', 90),
        destino: clampStr(trechoDestino, 90),
        veiculoPlaca: clampStr(data.vehicles[0]?.placa || 'AWB0000', 12),
        motoristaNome: clampStr(empresaTransf, 120),
        ciot: clampStr(awb || numCte, 30),
        dataSaida: clampStr(dataEmissao, 20),
        freteTerceiro: Math.max(0, clampNum(valorTransp, 10000000)),
        minutaIds: addedIds.slice(0, 50),
        pesoTotalKg: Math.max(0, clampNum(pesoReal, 1000000)),
        volumesTotal: Math.max(0, Math.round(clampNum(volumes, 500000))),
        valorCargaTotal: Math.max(0, totalCarga),
        status: 'aberto',
      });
      await bumpWorkspaceCounter(uid, 'proximoManifesto', nextNum + 1);
      await Promise.all(
        addedIds.map((mId) => updateRecord('minutas', mId, { status: 'em_transito' })),
      );
      await onRefresh();
      onNotify(`Despacho ${numero} registrado com sucesso!`);
      setAddedIds([]);
      setAwb('');
      setNumCte('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar despacho.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex justify-center">
      <form
        onSubmit={handleSave}
        className="w-full max-w-[780px] bg-white border border-[#C8C8C8] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] text-[#222]"
      >
        <div className="flex items-center justify-between border-b border-[#666] pb-1.5 mb-3">
          <h2 className="text-[14px] font-bold text-[#111]">130 - Incluir novo</h2>
          <button
            type="button"
            onClick={onOpenList}
            className="h-[24px] px-2.5 bg-[#F5F5F5] border border-[#BDBDBD] rounded-[2px] text-[11px] font-bold hover:bg-[#EAEAEA] cursor-pointer"
          >
            129 - Despachos
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mb-2.5">
          <div className="md:col-span-5">
            <label className="block text-[11px] font-bold mb-0.5">Empresa de Transferência</label>
            <input
              value={empresaTransf}
              onChange={(e) => setEmpresaTransf(e.target.value)}
              placeholder="Cia Aérea ou Transportadora Parceira"
              className="h-[24px] w-full bg-white border-2 border-[#222] px-1.5 text-[11px] outline-none"
              required
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold mb-0.5">Serviço</label>
            <select value={servico} onChange={(e) => setServico(e.target.value)} className={reqCls}>
              <option value="AÉREO EXPRESSO">AÉREO EXPRESSO</option>
              <option value="AÉREO CONVENCIONAL">AÉREO CONVENCIONAL</option>
              <option value="RODOVIÁRIO TRANSFERÊNCIA">RODOVIÁRIO TRANSFERÊNCIA</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Data Emissão</label>
            <input type="date" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} className={reqCls} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Unidade</label>
            <input value={unidade} onChange={(e) => setUnidade(e.target.value)} className={reqCls} />
          </div>

          <div className="md:col-span-5">
            <label className="block text-[11px] font-bold mb-0.5">AWB / MD</label>
            <input value={awb} onChange={(e) => setAwb(e.target.value)} className={whiteInputCls} />
          </div>
          <div className="md:col-span-4">
            <label className="block text-[11px] font-bold mb-0.5">Número CT-e</label>
            <input value={numCte} onChange={(e) => setNumCte(e.target.value)} className={reqCls} />
          </div>
          <div className="md:col-span-3 flex items-end justify-between gap-2">
            <span className="text-[12px] font-bold font-mono text-[#111]">{formatBRL(Number(valorTransp) || 0)}</span>
            <button
              type="button"
              onClick={() => recalcFrom(addedMinutas)}
              className="h-[24px] px-3 bg-[#FDE68A] border border-[#D97706] text-[11px] font-bold hover:bg-[#FCD34D] cursor-pointer"
            >
              Calcular
            </button>
          </div>

          <div className="md:col-span-5">
            <label className="block text-[11px] font-bold mb-0.5">Remetente</label>
            <input value={remetente} onChange={(e) => setRemetente(e.target.value)} className={whiteInputCls} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Volumes</label>
            <input value={volumes} onChange={(e) => setVolumes(e.target.value)} className={reqCls} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Peso real</label>
            <input value={pesoReal} onChange={(e) => setPesoReal(e.target.value)} className={reqCls} />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold mb-0.5">Peso cubado</label>
            <input value={pesoCubado} onChange={(e) => setPesoCubado(e.target.value)} className={whiteInputCls} />
          </div>

          <div className="md:col-span-5">
            <label className="block text-[11px] font-bold mb-0.5">Destinatário</label>
            <input value={destinatario} onChange={(e) => setDestinatario(e.target.value)} className={reqCls} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Valor transp</label>
            <input value={valorTransp} onChange={(e) => setValorTransp(e.target.value)} className={reqCls} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold mb-0.5">Peso taxado</label>
            <input value={pesoTaxado} onChange={(e) => setPesoTaxado(e.target.value)} className={reqCls} />
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              type="button"
              onClick={() => onNotify('Cubagem calculada usando fator padrão 300 kg/m³.')}
              className="h-[24px] px-3 bg-[#FDE68A] border border-[#D97706] text-[11px] font-bold hover:bg-[#FCD34D] cursor-pointer"
            >
              Cubagem
            </button>
          </div>

          <div className="md:col-span-5">
            <label className="block text-[11px] font-bold mb-0.5">Tomador</label>
            <input value={tomador} onChange={(e) => setTomador(e.target.value)} className={reqCls} />
          </div>
          <div className="md:col-span-7">
            <label className="block text-[11px] font-bold mb-0.5">Negociação Spot</label>
            <input value={spot} onChange={(e) => setSpot(e.target.value)} className={whiteInputCls} />
          </div>
        </div>

        {/* Rota | Mercadoria */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4 pt-2">
          <div>
            <div className="text-[12px] font-bold border-b border-dotted border-[#888] pb-0.5 mb-2">Rota</div>
            <div className="space-y-2">
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Aeroporto ou base de origem</label>
                <input value={origemBase} onChange={(e) => setOrigemBase(e.target.value)} className={reqCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Trecho Destino</label>
                <input value={trechoDestino} onChange={(e) => setTrechoDestino(e.target.value)} className={reqCls} required />
              </div>
            </div>
          </div>

          <div>
            <div className="text-[12px] font-bold border-b border-dotted border-[#888] pb-0.5 mb-2">Mercadoria</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Natureza predominante</label>
                <input value={natureza} onChange={(e) => setNatureza(e.target.value)} className={reqCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Controle temperatura</label>
                <select value={temperatura} onChange={(e) => setTemperatura(e.target.value)} className={selCls}>
                  <option>Não aplicável</option>
                  <option>Refrigerada (2°C a 8°C)</option>
                  <option>Climatizada (15°C a 25°C)</option>
                  <option>Congelada (-18°C)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Embalagem predominante</label>
                <input value={embalagem} onChange={(e) => setEmbalagem(e.target.value)} className={reqCls} />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Responsável pelo seguro</label>
                <select value={respSeguro} onChange={(e) => setRespSeguro(e.target.value)} className={reqCls}>
                  <option>Emitente</option>
                  <option>Remetente</option>
                  <option>Destinatário</option>
                  <option>Tomador</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Remessas */}
        <div>
          <div className="text-[12px] font-bold border-b border-[#666] pb-1 mb-2">Remessas</div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <select
              value={selectedMinutaId}
              onChange={(e) => setSelectedMinutaId(e.target.value)}
              className={`${selCls} w-[260px]`}
            >
              <option value="">Selecionar MINUTA...</option>
              {data.minutas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.numero} — {m.destinatario} ({m.destino})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleInsertMinuta}
              className="h-[24px] px-4 bg-[#E5E7EB] border border-[#999] text-[11px] font-bold hover:bg-[#D1D5DB] cursor-pointer"
            >
              INSERIR
            </button>
          </div>

          <div className="border border-[#B0B0B0] overflow-x-auto mb-3">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
                  <th className="px-2 py-1 text-left">Minuta</th>
                  <th className="px-2 py-1 text-left">NF-e</th>
                  <th className="px-2 py-1 text-left">Origem</th>
                  <th className="px-2 py-1 text-left">Destino</th>
                  <th className="px-2 py-1 text-right">Vol</th>
                  <th className="px-2 py-1 text-right">Peso</th>
                  <th className="px-2 py-1 text-right">Valor Transp.</th>
                  <th className="px-2 py-1 text-center w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {addedMinutas.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-5 text-center text-[#666]">
                      Nenhuma minuta inserida neste despacho.
                    </td>
                  </tr>
                ) : (
                  addedMinutas.map((m) => (
                    <tr key={m.id}>
                      <td className="px-2 py-1 font-mono font-bold">{m.numero}</td>
                      <td className="px-2 py-1 font-mono">{m.numeroNfe}</td>
                      <td className="px-2 py-1">{m.origem}</td>
                      <td className="px-2 py-1">{m.destino}</td>
                      <td className="px-2 py-1 text-right font-mono">{m.volumes}</td>
                      <td className="px-2 py-1 text-right font-mono">{formatKg(m.pesoKg)}</td>
                      <td className="px-2 py-1 text-right font-mono">{formatBRL(m.valorFrete)}</td>
                      <td className="px-2 py-1 text-center">
                        <button type="button" onClick={() => handleRemoveMinuta(m.id)} className="text-red-600 cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="h-[28px] px-4 bg-[#0F2C4C] hover:bg-[#163A63] text-white border border-[#0B2038] text-[12px] font-bold rounded-[2px] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Gravar Despacho'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
