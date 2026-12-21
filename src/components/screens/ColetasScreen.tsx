import React, { useMemo, useRef, useState } from 'react';
import { Plus, ArrowRight, Trash2, Download, Printer, Search, Barcode, ScanBarcode, CheckCircle2, Loader2 } from 'lucide-react';
import {
  APPROVAL_CHANNEL_LABEL,
  COLETA_STATUS_META,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatCpfOrCnpj,
  formatDateBR,
  formatKg,
  generateDocId,
  generateSeqCode,
  lookupCep,
  lookupPartyByDocument,
  parseNfeBarcode,
  todayISO,
} from '../../lib/tmsUtils';
import { bumpWorkspaceCounter, createRecord, deleteRecord, updateRecord } from '../../lib/tmsService';
import { Coleta, ColetaStatus, MinutaPrefill, TmsDataState } from '../../lib/types';
import { RomaneioColetaModal } from '../BarcodeLabelsModal';
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  SortHeader,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

export function ColetasScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  onConvertToMinuta,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onConvertToMinuta: (prefill: MinutaPrefill) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [printColeta, setPrintColeta] = useState<Coleta | null>(null);
  const [sortBy, setSortBy] = useState<'numero' | 'dataColeta' | 'pesoKg' | 'volumes'>('dataColeta');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [solicitante, setSolicitante] = useState('');
  const [solicitanteDoc, setSolicitanteDoc] = useState('');
  const [contatoCliente, setContatoCliente] = useState('');
  const [cep, setCep] = useState('');
  const [loadingCep, setLoadingCep] = useState(false);
  const [endereco, setEndereco] = useState('');
  const [cidadeUf, setCidadeUf] = useState('Guarulhos / SP');
  const [destinatario, setDestinatario] = useState('');
  const [destinatarioDoc, setDestinatarioDoc] = useState('');
  const [destinatarioEndereco, setDestinatarioEndereco] = useState('');
  const [destino, setDestino] = useState('');
  const [loadingShipperDoc, setLoadingShipperDoc] = useState(false);
  const [loadingDestDoc, setLoadingDestDoc] = useState(false);
  const [shipperLookupMsg, setShipperLookupMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [destLookupMsg, setDestLookupMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const lastShipperDigitsRef = useRef('');
  const lastDestDigitsRef = useRef('');
  const [dataColeta, setDataColeta] = useState(todayISO());
  const [janela, setJanela] = useState('08:00 às 12:00');
  const [volumes, setVolumes] = useState('5');
  const [pesoKg, setPesoKg] = useState('150');
  const [motoristaNome, setMotoristaNome] = useState('');
  const [veiculoPlaca, setVeiculoPlaca] = useState('');
  const [chaveNfe, setChaveNfe] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [quickScanNfe, setQuickScanNfe] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const sortedColetas = useMemo(() => {
    return [...data.coletas].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'pesoKg' || sortBy === 'volumes') return ((a[sortBy] ?? 0) - (b[sortBy] ?? 0)) * mul;
      return String(a[sortBy] ?? '').localeCompare(String(b[sortBy] ?? '')) * mul;
    });
  }, [data.coletas, sortBy, sortDir]);

  const totalVolumes = sortedColetas.reduce((s, c) => s + (c.volumes || 0), 0);
  const totalPeso = sortedColetas.reduce((s, c) => s + (c.pesoKg || 0), 0);

  const handleLookupCep = async () => {
    setLoadingCep(true);
    try {
      const res = await lookupCep(cep);
      setCep(res.cep);
      if (res.endereco) setEndereco(res.endereco);
      if (res.cidade && res.uf) setCidadeUf(`${res.cidade} / ${res.uf}`);
      onNotify('Endereço preenchido pelo CEP.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CEP não localizado.', 'error');
    } finally {
      setLoadingCep(false);
    }
  };

  const handleLookupShipper = async (rawDoc?: string, sourceHint?: string) => {
    const val = rawDoc ?? solicitanteDoc;
    const digits = val.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 14) {
      setShipperLookupMsg({ tone: 'err', text: 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).' });
      return;
    }
    lastShipperDigitsRef.current = digits;
    setLoadingShipperDoc(true);
    setShipperLookupMsg(null);
    try {
      const res = await lookupPartyByDocument(digits, data.clients);
      setSolicitanteDoc(res.documento);
      if (res.nome) setSolicitante(res.nome);
      if (res.cidadeUf) setCidadeUf(res.cidadeUf);
      if (res.cep) setCep(res.cep);
      if (res.endereco) setEndereco(res.endereco);
      if (res.telefone) setContatoCliente(res.telefone);
      const originLabel = res.source === 'cadastro' ? 'cadastro #410' : 'Receita Federal';
      const prefix = sourceHint ? `${sourceHint} · ` : '';
      setShipperLookupMsg({
        tone: 'ok',
        text: `${prefix}Embarcador preenchido pelo ${originLabel}: ${res.nome}`,
      });
      onNotify(`${prefix}Embarcador localizado (${originLabel}): ${res.nome}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Documento não localizado.';
      setShipperLookupMsg({ tone: 'err', text: msg });
      onNotify(msg, 'error');
    } finally {
      setLoadingShipperDoc(false);
    }
  };

  const handleLookupDest = async (rawDoc?: string) => {
    const val = rawDoc ?? destinatarioDoc;
    const digits = val.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 14) {
      setDestLookupMsg({ tone: 'err', text: 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).' });
      return;
    }
    lastDestDigitsRef.current = digits;
    setLoadingDestDoc(true);
    setDestLookupMsg(null);
    try {
      const res = await lookupPartyByDocument(digits, data.clients);
      setDestinatarioDoc(res.documento);
      if (res.nome) setDestinatario(res.nome);
      if (res.cidadeUf) setDestino(res.cidadeUf);
      if (res.endereco) setDestinatarioEndereco(res.endereco);
      const originLabel = res.source === 'cadastro' ? 'cadastro #410' : 'Receita Federal';
      setDestLookupMsg({
        tone: 'ok',
        text: `Destinatário preenchido pelo ${originLabel}: ${res.nome}`,
      });
      onNotify(`Destinatário localizado (${originLabel}): ${res.nome}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Documento não localizado.';
      setDestLookupMsg({ tone: 'err', text: msg });
      onNotify(msg, 'error');
    } finally {
      setLoadingDestDoc(false);
    }
  };

  const handleShipperDocChange = (val: string) => {
    const formatted = formatCpfOrCnpj(val);
    setSolicitanteDoc(formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits.length === 14 && digits !== lastShipperDigitsRef.current) {
      void handleLookupShipper(digits);
    } else if (digits.length === 11 && digits !== lastShipperDigitsRef.current) {
      const found = data.clients.some((c) => c.documento.replace(/\D/g, '') === digits);
      if (found) void handleLookupShipper(digits);
    } else if (digits.length < 11) {
      lastShipperDigitsRef.current = '';
    }
  };

  const handleDestDocChange = (val: string) => {
    const formatted = formatCpfOrCnpj(val);
    setDestinatarioDoc(formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits.length === 14 && digits !== lastDestDigitsRef.current) {
      void handleLookupDest(digits);
    } else if (digits.length === 11 && digits !== lastDestDigitsRef.current) {
      const found = data.clients.some((c) => c.documento.replace(/\D/g, '') === digits);
      if (found) void handleLookupDest(digits);
    } else if (digits.length < 11) {
      lastDestDigitsRef.current = '';
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!solicitante.trim() || !endereco.trim()) {
      onNotify('Preencha solicitante e endereço de coleta.', 'error');
      return;
    }
    setSaving(true);
    try {
      const id = generateDocId('COL');
      const seqCol = data.workspace?.proximoColeta ?? 1001;
      const numero = generateSeqCode('COL', seqCol);
      await createRecord('coletas', id, uid, {
        numero,
        solicitante: clampStr(solicitante, 140),
        solicitanteDoc: clampStr(solicitanteDoc, 20),
        contatoCliente: clampStr(contatoCliente, 30),
        endereco: clampStr(endereco, 200),
        cidadeUf: clampStr(cidadeUf, 90),
        destinatario: clampStr(destinatario, 140),
        destinatarioDoc: clampStr(destinatarioDoc, 20),
        destinatarioEndereco: clampStr(destinatarioEndereco, 200),
        destino: clampStr(destino, 90),
        dataColeta: clampStr(dataColeta, 20),
        janela: clampStr(janela, 40),
        volumes: Math.max(1, Math.round(clampNum(volumes, 100000))),
        pesoKg: clampNum(pesoKg, 500000),
        motoristaNome: clampStr(motoristaNome, 120),
        veiculoPlaca: clampStr(veiculoPlaca.toUpperCase(), 12),
        chaveNfe: clampStr(chaveNfe.replace(/\D/g, '') || chaveNfe.trim(), 44),
        status: motoristaNome ? 'agendada' : 'pendente',
        observacoes: clampStr(observacoes, 400),
      });
      await bumpWorkspaceCounter(uid, 'proximoColeta', seqCol + 1).catch(() => {});
      setModalOpen(false);
      setSolicitante('');
      setSolicitanteDoc('');
      setContatoCliente('');
      setCep('');
      setEndereco('');
      setDestinatario('');
      setDestinatarioDoc('');
      setDestinatarioEndereco('');
      setDestino('');
      setShipperLookupMsg(null);
      setDestLookupMsg(null);
      lastShipperDigitsRef.current = '';
      lastDestDigitsRef.current = '';
      setChaveNfe('');
      setObservacoes('');
      await onRefresh();
      onNotify(`Coleta ${numero} cadastrada.`);
    } catch {
      onNotify('Erro ao salvar ordem de coleta.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (c: Coleta, status: ColetaStatus) => {
    try {
      await updateRecord('coletas', c.id, { status });
      await onRefresh();
      onNotify(`Coleta ${c.numero} atualizada para "${COLETA_STATUS_META[status].label}".`);
    } catch {
      onNotify('Não foi possível alterar o status da coleta.', 'error');
    }
  };

  const handleDelete = async (c: Coleta) => {
    try {
      await deleteRecord('coletas', c.id);
      await onRefresh();
      onNotify(`Coleta ${c.numero} excluída.`);
    } catch {
      onNotify('Falha ao excluir coleta.', 'error');
    }
  };

  const handleChaveChange = (val: string) => {
    setChaveNfe(val);
    const parsed = parseNfeBarcode(val);
    if (parsed.isChave44 && parsed.cnpjDigits) {
      const formatted = formatCpfOrCnpj(parsed.cnpjDigits);
      setSolicitanteDoc(formatted);
      if (parsed.cnpjDigits !== lastShipperDigitsRef.current) {
        void handleLookupShipper(parsed.cnpjDigits, `NF-e ${parsed.numeroNfe}`);
      }
    }
  };

  const handleQuickScanToCte = (raw?: string) => {
    const val = (raw ?? quickScanNfe).trim();
    if (!val) {
      onNotify('Bipe ou digite o código de barras / número da NF-e.', 'error');
      return;
    }
    const parsed = parseNfeBarcode(val);
    const clean = parsed.chave44 || val;
    const matchColeta = data.coletas.find((c) => {
      if (!c.chaveNfe) return false;
      const cDigits = c.chaveNfe.replace(/\D/g, '');
      if (parsed.chave44 && cDigits === parsed.chave44) return true;
      if (cDigits && parsed.cleanDigits && cDigits.includes(parsed.cleanDigits)) return true;
      return c.chaveNfe.trim().toUpperCase() === val.toUpperCase();
    });

    // Abre a emissão do CT-e (#001) com a NF-e lida para mostrar o número da coleta e permitir vínculo manual
    onConvertToMinuta({
      sourceType: 'coleta',
      sourceId: '',
      numeroNfe: clean,
    });
    if (matchColeta) {
      onNotify(`NF-e lida! Coleta ${matchColeta.numero} localizada — vincule manualmente no CT-e (#001).`);
    } else {
      onNotify(`NF-e ${parsed.numeroNfe} carregada — confira e vincule a coleta no CT-e (#001).`);
    }
    setQuickScanNfe('');
  };

  const parsedModalNfe = chaveNfe.trim() ? parseNfeBarcode(chaveNfe) : null;

  return (
    <div>
      <PageHeader
        code="382"
        moduleName="Operacional"
        title="Coletas & Ordens"
        description="Busca automática de CEP, romaneio para impressão, exportação CSV e conversão em minuta (001)."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button
              type="button"
              disabled={sortedColetas.length === 0}
              onClick={() =>
                exportToCsv(
                  `coletas-${todayISO()}.csv`,
                  ['Coleta', 'Solicitante', 'Contato', 'Endereço', 'Origem', 'Destino', 'Data', 'Janela', 'Volumes', 'Peso (kg)', 'Valor Frete', 'Origem Cotação', 'Motorista', 'Placa', 'Status'],
                  sortedColetas.map((c) => [
                    c.numero,
                    c.solicitante,
                    c.contatoCliente ?? '',
                    c.endereco,
                    c.cidadeUf,
                    c.destino ?? '',
                    formatDateBR(c.dataColeta),
                    c.janela ?? '',
                    c.volumes,
                    c.pesoKg.toFixed(2).replace('.', ','),
                    c.valorFrete ? c.valorFrete.toFixed(2).replace('.', ',') : '',
                    c.origemCotacaoNumero ?? '',
                    c.motoristaNome ?? '',
                    c.veiculoPlaca ?? '',
                    COLETA_STATUS_META[c.status].label,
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
              onClick={() => setModalOpen(true)}
              className={btnPrimaryCls}
            >
              <Plus className="w-4 h-4" />
              Nova ordem de coleta
            </button>
          </>
        }
      />

      {/* Leitor rápido de NF-e para gerar CT-e automático */}
      <Panel className="p-3.5 mb-4 bg-[#FFF7F3] border-[#F6C4A9]">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="flex items-center gap-2 shrink-0 text-xs font-bold text-[#232E36]">
            <ScanBarcode className="w-4 h-4 text-[#F26522]" />
            <span>NF-e da coleta → Emitir CT-e:</span>
          </div>
          <div className="relative flex-1">
            <Barcode className="w-4 h-4 text-[#F26522] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={quickScanNfe}
              onChange={(e) => setQuickScanNfe(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleQuickScanToCte();
                }
              }}
              placeholder="Bipe o código de barras da NF-e (44 dígitos) ou digite o número + Enter"
              className={`${inputCls} pl-8 font-mono font-semibold`}
            />
          </div>
          <button
            type="button"
            onClick={() => handleQuickScanToCte()}
            className={`${btnPrimaryCls} shrink-0`}
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            Ler NF-e e gerar CT-e
          </button>
        </div>
      </Panel>

      <Panel>
        {sortedColetas.length === 0 ? (
          <EmptyState
            title="Nenhuma ordem de coleta registrada"
            description="Cadastre solicitações de retirada de mercadorias e acompanhe até a emissão da minuta."
            actionLabel="Cadastrar primeira coleta"
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-4">
                    <SortHeader label="Coleta" active={sortBy === 'numero'} dir={sortDir} onClick={() => toggleSort('numero')} />
                  </th>
                  <th className="py-2.5 px-4">Solicitante / Endereço</th>
                  <th className="py-2.5 px-4">
                    <SortHeader label="Data / Janela" active={sortBy === 'dataColeta'} dir={sortDir} onClick={() => toggleSort('dataColeta')} />
                  </th>
                  <th className="py-2.5 px-4 text-right">
                    <SortHeader label="Volumes / Peso" active={sortBy === 'pesoKg'} dir={sortDir} onClick={() => toggleSort('pesoKg')} align="right" />
                  </th>
                  <th className="py-2.5 px-4">Motorista / Placa</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {sortedColetas.map((c) => {
                  const st = COLETA_STATUS_META[c.status];
                  const terminal = c.status === 'coletada' || c.status === 'cancelada';
                  return (
                    <tr key={c.id} className="hover:bg-[#FFF7F3]">
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#F26522] whitespace-nowrap">
                        {c.numero}
                      </td>
                      <td className="py-2.5 px-4 max-w-[300px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#111827] truncate" title={c.solicitante}>
                            {c.solicitante}
                          </span>
                          {c.origemCotacaoNumero && (
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FFF7ED] text-[#C2410C] border border-[#FDBA74] whitespace-nowrap"
                              title={`Coleta gerada pela cotação ${c.origemCotacaoNumero}`}
                            >
                              Gerada pela Cotação {c.origemCotacaoNumero}
                              {c.aprovadoPorCanal ? ` · ${APPROVAL_CHANNEL_LABEL[c.aprovadoPorCanal] || c.aprovadoPorCanal}` : ''}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-800 truncate" title={`${c.endereco} · ${c.cidadeUf}`}>
                          {c.solicitanteDoc ? <span className="font-mono font-semibold text-[#1E3B59] mr-1.5">{c.solicitanteDoc}</span> : null}
                          {c.endereco} · {c.cidadeUf}
                          {c.destino ? ` → ${c.destino}` : ''}
                        </div>
                        {c.destinatario && (
                          <div className="text-[10px] text-[#0F172A] font-medium truncate mt-0.5" title={`${c.destinatario}${c.destinatarioDoc ? ` (${c.destinatarioDoc})` : ''}`}>
                            <span className="font-bold text-[#45607B]">Dest.:</span> {c.destinatario}
                            {c.destinatarioDoc ? <span className="font-mono text-slate-600 ml-1">({c.destinatarioDoc})</span> : null}
                          </div>
                        )}
                        {(c.valorFrete || c.modal || c.contatoCliente) && (
                          <div className="text-[10px] text-slate-700 font-medium truncate mt-0.5">
                            {c.modal ? (c.modal === 'aereo' ? 'Aéreo' : 'Rodoviário') : ''}
                            {c.modal && c.valorFrete ? ' · ' : ''}
                            {c.valorFrete ? <span className="font-mono font-bold text-[#0F172A]">{formatBRL(c.valorFrete)}</span> : null}
                            {(c.modal || c.valorFrete) && c.contatoCliente ? ' · ' : ''}
                            {c.contatoCliente ? `Tel/Contato: ${c.contatoCliente}` : ''}
                          </div>
                        )}
                        {c.chaveNfe && (
                          <div
                            className="text-[10px] font-mono font-semibold text-[#1565C0] truncate mt-0.5"
                            title={c.chaveNfe}
                          >
                            NF-e: {parseNfeBarcode(c.chaveNfe).isChave44 ? `${parseNfeBarcode(c.chaveNfe).numeroNfe} (${c.chaveNfe.slice(0, 12)}...)` : c.chaveNfe}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-[#111827] font-medium">
                          {formatDateBR(c.dataColeta)}
                        </div>
                        <div className="text-[11px] text-slate-700">{c.janela || 'Comercial'}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#111827] whitespace-nowrap">
                        {c.volumes} vol · {formatKg(c.pesoKg)}
                        {c.cubagemM3 ? (
                          <div className="text-[10px] text-slate-600">{c.cubagemM3} m³</div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="text-[#111827]">{c.motoristaNome || '—'}</div>
                        <div className="font-mono text-[11px] text-slate-700">
                          {c.veiculoPlaca || ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText
                          label={c.status === 'pendente' && c.origemCotacaoNumero ? 'Aguardando Agendamento' : st.label}
                          colorClass={st.colorClass}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2.5">
                        <button
                          type="button"
                          onClick={() => setPrintColeta(c)}
                          title="Imprimir Romaneio de Coleta"
                          className="text-[#1565C0] hover:text-[#0D47A1] inline-flex align-middle cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {!terminal && (
                          <>
                            {c.status === 'pendente' && (
                              <button
                                type="button"
                                onClick={() => void handleStatus(c, 'em_rota')}
                                className="text-slate-700 hover:underline font-medium cursor-pointer"
                              >
                                Em rota
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onConvertToMinuta({
                                  sourceType: 'coleta',
                                  sourceId: c.id,
                                  sourceNumero: c.numero,
                                  numeroNfe: c.chaveNfe,
                                  remetente: c.solicitante,
                                  remetenteDoc: c.solicitanteDoc,
                                  remetenteEndereco: c.endereco,
                                  destinatario: c.destinatario,
                                  destinatarioDoc: c.destinatarioDoc,
                                  destinatarioEndereco: c.destinatarioEndereco,
                                  origem: c.cidadeUf,
                                  destino: c.destino,
                                  modal: c.modal === 'aereo' || c.modal === 'rodoviario' ? c.modal : undefined,
                                  volumes: c.volumes,
                                  pesoKg: c.pesoKg,
                                  cubagemM3: c.cubagemM3,
                                  observacoes: c.observacoes,
                                })
                              }
                              className="inline-flex items-center gap-1 text-[#F26522] hover:underline font-medium cursor-pointer"
                            >
                              Gerar CT-e
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(c)}
                          aria-label={`Excluir coleta ${c.numero}`}
                          className="text-red-600 hover:text-red-800 inline-flex align-middle cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#EEF1F4] border-t border-[#CBD5E1] text-[11px] font-semibold text-[#232E36]">
                <tr>
                  <td colSpan={3} className="py-2 px-4">
                    Total: <span className="font-mono">{sortedColetas.length}</span> coleta(s)
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums">
                    {totalVolumes} vol · {formatKg(totalPeso)}
                  </td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell
        open={modalOpen}
        title="Nova Ordem de Coleta"
        subtitle="Informe o local de retirada e os dados estimados da carga"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="p-3 bg-[#FFF7F3] border border-[#F6C4A9] rounded-[2px] space-y-2">
            <Field label="NF-e / Código de Barras (enviada pelo embarcador — preenche automático)">
              <div className="relative">
                <Barcode className="w-4 h-4 text-[#F26522] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  maxLength={44}
                  value={chaveNfe}
                  onChange={(e) => handleChaveChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && chaveNfe.replace(/\D/g, '').length === 44) {
                      e.preventDefault();
                      const p = parseNfeBarcode(chaveNfe);
                      if (p.cnpjDigits) void handleLookupShipper(p.cnpjDigits, `NF-e ${p.numeroNfe}`);
                    }
                  }}
                  placeholder="Bipe a chave de 44 dígitos da NF-e ou informe o número"
                  className={`${inputCls} pl-8 font-mono font-semibold`}
                />
              </div>
            </Field>
            {parsedModalNfe?.isChave44 && (
              <div className="text-[11px] text-emerald-800 font-semibold flex flex-wrap items-center gap-x-3 gap-y-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>NF-e nº <span className="font-mono">{parsedModalNfe.numeroNfe}</span></span>
                {parsedModalNfe.uf && <span>UF: <span className="font-mono">{parsedModalNfe.uf}</span></span>}
                {parsedModalNfe.cnpjFormatted && <span>CNPJ: <span className="font-mono">{parsedModalNfe.cnpjFormatted}</span></span>}
              </div>
            )}
          </div>

          {/* Bloco Embarcador / Remetente */}
          <div className="p-3 bg-white border border-[#B0C4D9] rounded-[2px] space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#1E3B59] border-b border-[#D5E1EF] pb-1">
              Embarcador / Solicitante da Coleta
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Field label="CPF / CNPJ do Embarcador">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={18}
                    value={solicitanteDoc}
                    onChange={(e) => handleShipperDocChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLookupShipper();
                      }
                    }}
                    placeholder="CPF ou CNPJ"
                    className={`${inputCls} font-mono flex-1 min-w-0`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleLookupShipper()}
                    disabled={loadingShipperDoc}
                    className={`${btnSecondaryCls} shrink-0 px-2.5`}
                    title="Buscar embarcador por CPF/CNPJ"
                    aria-label="Buscar embarcador por CPF/CNPJ"
                  >
                    {loadingShipperDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Solicitante / Razão Social" required>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    list="coleta-clients"
                    value={solicitante}
                    onChange={(e) => setSolicitante(e.target.value)}
                    placeholder="Preenchido pela NF-e, CPF/CNPJ ou selecione"
                    className={inputCls}
                  />
                </Field>
              </div>
            </div>

            {shipperLookupMsg && (
              <div
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-[2px] border ${
                  shipperLookupMsg.tone === 'ok'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                {shipperLookupMsg.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Field label="CEP (auto-preenche)">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={cep}
                    onChange={(e) => setCep(e.target.value)}
                    placeholder="07220-000"
                    className={`${inputCls} font-mono flex-1 min-w-0`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleLookupCep()}
                    disabled={loadingCep}
                    className={`${btnSecondaryCls} shrink-0 px-2.5`}
                    title="Buscar CEP"
                    aria-label="Buscar CEP"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Field>
              <Field label="Cidade / UF Origem" required>
                <input
                  type="text"
                  required
                  maxLength={90}
                  value={cidadeUf}
                  onChange={(e) => setCidadeUf(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field label="Telefone / Contato">
                <input
                  type="text"
                  maxLength={30}
                  value={contatoCliente}
                  onChange={(e) => setContatoCliente(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className={`${inputCls} font-mono`}
                />
              </Field>
            </div>

            <Field label="Endereço completo da coleta" required>
              <input
                type="text"
                required
                maxLength={200}
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                placeholder="Rua, número, bairro, doca/portaria"
                className={`${inputCls} placeholder:text-slate-600`}
              />
            </Field>
          </div>

          {/* Bloco Destinatário (por CPF ou CNPJ) */}
          <div className="p-3 bg-white border border-[#B0C4D9] rounded-[2px] space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#1E3B59] border-b border-[#D5E1EF] pb-1">
              Destinatário da Entrega (por CPF / CNPJ)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Field label="CPF / CNPJ do Destinatário">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={18}
                    value={destinatarioDoc}
                    onChange={(e) => handleDestDocChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLookupDest();
                      }
                    }}
                    placeholder="CPF ou CNPJ"
                    className={`${inputCls} font-mono flex-1 min-w-0`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleLookupDest()}
                    disabled={loadingDestDoc}
                    className={`${btnSecondaryCls} shrink-0 px-2.5`}
                    title="Buscar destinatário por CPF/CNPJ"
                    aria-label="Buscar destinatário por CPF/CNPJ"
                  >
                    {loadingDestDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Destinatário / Razão Social">
                  <input
                    type="text"
                    maxLength={140}
                    list="coleta-clients"
                    value={destinatario}
                    onChange={(e) => setDestinatario(e.target.value)}
                    placeholder="Preenchido pelo CPF/CNPJ ou selecione do #410"
                    className={inputCls}
                  />
                </Field>
              </div>
            </div>

            {destLookupMsg && (
              <div
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-[2px] border ${
                  destLookupMsg.tone === 'ok'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                {destLookupMsg.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Field label="Endereço de entrega">
                  <input
                    type="text"
                    maxLength={200}
                    value={destinatarioEndereco}
                    onChange={(e) => setDestinatarioEndereco(e.target.value)}
                    placeholder="Rua, número, bairro"
                    className={`${inputCls} placeholder:text-slate-600`}
                  />
                </Field>
              </div>
              <Field label="Cidade / UF Destino">
                <input
                  type="text"
                  maxLength={90}
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  placeholder="Curitiba / PR"
                  className={inputCls}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Field label="Data da coleta" required>
              <input
                type="date"
                required
                value={dataColeta}
                onChange={(e) => setDataColeta(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Janela / Horário">
              <input
                type="text"
                maxLength={40}
                value={janela}
                onChange={(e) => setJanela(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Volumes" required>
              <input
                type="number"
                min={1}
                required
                value={volumes}
                onChange={(e) => setVolumes(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Peso estimado (kg)" required>
              <input
                type="number"
                min={0.1}
                step={0.1}
                required
                value={pesoKg}
                onChange={(e) => setPesoKg(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Motorista (opcional)">
              <input
                type="text"
                maxLength={120}
                list="coleta-drivers"
                value={motoristaNome}
                onChange={(e) => setMotoristaNome(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Placa do veículo (opcional)">
              <input
                type="text"
                maxLength={12}
                list="coleta-vehicles"
                value={veiculoPlaca}
                onChange={(e) => setVeiculoPlaca(e.target.value.toUpperCase())}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>

          <Field label="Observações">
            <input
              type="text"
              maxLength={400}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              className={inputCls}
            />
          </Field>

          <datalist id="coleta-clients">
            {data.clients.map((c) => (
              <option key={c.id} value={c.razaoSocial} />
            ))}
          </datalist>
          <datalist id="coleta-drivers">
            {data.drivers.map((d) => (
              <option key={d.id} value={d.nome} />
            ))}
          </datalist>
          <datalist id="coleta-vehicles">
            {data.vehicles.map((v) => (
              <option key={v.id} value={v.placa} />
            ))}
          </datalist>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar coleta'}
            </button>
          </div>
        </form>
      </ModalShell>

      <RomaneioColetaModal
        open={Boolean(printColeta)}
        coleta={printColeta}
        workspace={data.workspace}
        onClose={() => setPrintColeta(null)}
      />
    </div>
  );
}
