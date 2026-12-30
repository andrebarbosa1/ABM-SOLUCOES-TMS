import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FilePlus2,
  FileText,
  Filter,
  Link2,
  Loader2,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  ScanBarcode,
  Search,
  Settings,
  Unlink,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  COMPANHIAS_AEREAS,
  MINUTA_STATUS_META,
  addDaysISO,
  calculateFreight,
  clampNum,
  clampStr,
  formatBRL,
  formatCpfOrCnpj,
  formatDateBR,
  formatKg,
  generateDocId,
  generateSeqCode,
  lookupPartyByDocument,
  parseNfeBarcode,
  todayISO,
  type ParsedNfeBarcode,
} from '../../lib/tmsUtils';
import {
  bumpWorkspaceCounter,
  createMinutaWithEvent,
  createRecord,
  updateRecord,
} from '../../lib/tmsService';
import {
  Coleta,
  FreteType,
  Minuta,
  MinutaPrefill,
  ModalType,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import { VolumeLabelsModal } from '../BarcodeLabelsModal';
import { DactePreviewModal } from '../DactePreviewModal';
import {
  NfeLinkConfirmModal,
  type NfeLinkConfirmResult,
} from '../NfeLinkConfirmModal';
import { resolveFilialFields, useFilial } from '../FilialContext';
import { ImportarXmlLoteModal } from '../documentos/ImportarXmlLoteModal';

type OuterTab = 'pesquisar' | 'documento';
type InnerTab =
  | 'geral'
  | 'expedidor'
  | 'recebedor'
  | 'doc_anterior'
  | 'observacoes'
  | 'itens'
  | 'cubagem'
  | 'conteineres'
  | 'seguros'
  | 'info_adicionais'
  | 'docs_associados'
  | 'prazo';

const INNER_TABS: Array<{ id: InnerTab; label: string }> = [
  { id: 'geral', label: 'Geral' },
  { id: 'expedidor', label: 'Expedidor' },
  { id: 'recebedor', label: 'Recebedor' },
  { id: 'doc_anterior', label: 'Documento Anterior' },
  { id: 'observacoes', label: 'Observações' },
  { id: 'itens', label: 'Itens do Documento' },
  { id: 'cubagem', label: 'Cubagem' },
  { id: 'conteineres', label: 'Contêineres' },
  { id: 'seguros', label: 'Info. Seguros' },
  { id: 'info_adicionais', label: 'Informações Adicionais' },
  { id: 'docs_associados', label: 'Documentos Associados' },
  { id: 'prazo', label: 'Prazo de Entrega' },
];

const fieldCls =
  'w-full h-[21px] px-1.5 text-[11px] bg-white border border-[#94A8BF] rounded-[1px] text-[#0F172A] focus:outline-none focus:border-[#2196D9]';
const labelCls = 'block text-[10px] text-[#1E3A5F] leading-tight mb-[1px] truncate';

function formatMoneyInput(n: number): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function EmitirMinutaScreen({
  uid,
  data,
  prefill,
  onClearPrefill,
  onRefresh,
  onNotify,
  onNavigate,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  prefill: MinutaPrefill | null;
  onClearPrefill: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onNavigate: (code: ScreenCode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  // Core Emission State (preserved 100%)
  const [modal, setModal] = useState<ModalType>('rodoviario');
  const [tipoFrete, setTipoFrete] = useState<FreteType>('CIF');
  const [companhiaAerea, setCompanhiaAerea] = useState<string>(COMPANHIAS_AEREAS[0]);
  const [awb, setAwb] = useState('');
  const [numeroNfe, setNumeroNfe] = useState('');
  const [remetente, setRemetente] = useState('');
  const [remetenteDoc, setRemetenteDoc] = useState('');
  const [remetenteEndereco, setRemetenteEndereco] = useState('');
  const [destinatario, setDestinatario] = useState('');
  const [destinatarioDoc, setDestinatarioDoc] = useState('');
  const [destinatarioEndereco, setDestinatarioEndereco] = useState('');
  const [origem, setOrigem] = useState('Guarulhos / SP');
  const [destino, setDestino] = useState('Curitiba / PR');
  const [volumes, setVolumes] = useState('1');
  const [pesoKg, setPesoKg] = useState('120');
  const [cubagemM3, setCubagemM3] = useState('0.5');
  const [dimAlt, setDimAlt] = useState('0.5');
  const [dimLarg, setDimLarg] = useState('0.8');
  const [dimComp, setDimComp] = useState('1.2');
  const [valorNota, setValorNota] = useState('12500');
  const [tabelaId, setTabelaId] = useState('');
  const [previsaoEntrega, setPrevisaoEntrega] = useState(addDaysISO(3));
  const [observacoes, setObservacoes] = useState('');
  const [gerarFatura, setGerarFatura] = useState(true);
  const [saving, setSaving] = useState(false);
  const xmlInputRef = useRef<HTMLInputElement>(null);
  const [xmlLoteOpen, setXmlLoteOpen] = useState(false);

  const [emittedDoc, setEmittedDoc] = useState<Minuta | null>(null);
  const [previewDoc, setPreviewDoc] = useState<Minuta | null>(null);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeStatus, setBarcodeStatus] = useState<{
    tone: 'ok' | 'info' | 'err';
    text: string;
  } | null>(null);
  const [linkedColetaId, setLinkedColetaId] = useState<string | null>(null);
  const [linkedColetaNumero, setLinkedColetaNumero] = useState('');
  const [suggestedColetas, setSuggestedColetas] = useState<Coleta[]>([]);
  const [manualColetaSelectId, setManualColetaSelectId] = useState('');
  const [loadingRemDoc, setLoadingRemDoc] = useState(false);
  const [loadingDestDoc, setLoadingDestDoc] = useState(false);
  const [nfeModalData, setNfeModalData] = useState<{
    parsed: ParsedNfeBarcode;
    raw: string;
  } | null>(null);
  const lastRemDigitsRef = useRef('');
  const lastDestDigitsRef = useRef('');

  // Classic UI State (matching image_efc3bd72.png)
  const [outerTab, setOuterTab] = useState<OuterTab>('documento');
  const [innerTab, setInnerTab] = useState<InnerTab>('geral');
  const [nfePopupOpen, setNfePopupOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const innerTabsRef = useRef<HTMLDivElement>(null);

  // Classic Header / Document / Tax / Freight extra fields
  const { filiais: ctxFiliais, activeFilial } = useFilial();
  const branchOptions = useMemo(
    () => ctxFiliais.filter((f) => !f.isTodas),
    [ctxFiliais],
  );
  const [filial, setFilial] = useState(
    activeFilial && !activeFilial.isTodas
      ? activeFilial.nome
      : data.workspace?.companyName || 'Matriz - CAW',
  );
  useEffect(() => {
    if (activeFilial && !activeFilial.isTodas) {
      setFilial(activeFilial.nome);
    }
  }, [activeFilial]);
  const [docTipo, setDocTipo] = useState<'NF-e' | 'CT-e' | 'AWB' | 'Declaração'>('NF-e');
  const [outrosHeader, setOutrosHeader] = useState('');
  const [filtrarColetaDe, setFiltrarColetaDe] = useState(todayISO());
  const [filtrarVeiculo, setFiltrarVeiculo] = useState('');
  const [cotacaoRef, setCotacaoRef] = useState('');
  const [agendamento, setAgendamento] = useState('');
  const [agrupador, setAgrupador] = useState('');

  const [tipoOperacao, setTipoOperacao] = useState<'1 - Saída' | '0 - Entrada'>('1 - Saída');
  const [dataEmissao, setDataEmissao] = useState(todayISO());
  const [serie, setSerie] = useState('1');
  const [especie, setEspecie] = useState('VOLUMES');
  const [unidadePeso, setUnidadePeso] = useState('KG');
  const [pesoBalanca, setPesoBalanca] = useState('');
  const [pedido, setPedido] = useState('');
  const [doca, setDoca] = useState('');
  const [usarCubagem, setUsarCubagem] = useState(true);
  const [variasNaturezas, setVariasNaturezas] = useState(false);
  const [freteCombinado, setFreteCombinado] = useState('0,00');

  const [aliquotaIcms, setAliquotaIcms] = useState('12');
  const [naturezaFiscal, setNaturezaFiscal] = useState('5353 - Prest. Serv. Transporte');
  const [pinSuframa, setPinSuframa] = useState('');
  const [consumidorFinal, setConsumidorFinal] = useState(false);

  const [contrato, setContrato] = useState('');
  const [negociacao, setNegociacao] = useState('');
  const [operacaoTransporte, setOperacaoTransporte] = useState('Normal');
  const [fobDirigido, setFobDirigido] = useState(false);
  const [tipoLotacao, setTipoLotacao] = useState('Fracionado');
  const [tipoVeiculo, setTipoVeiculo] = useState('');
  const [subtipoVeiculo, setSubtipoVeiculo] = useState('');
  const [percurso, setPercurso] = useState('');
  const [trajeto, setTrajeto] = useState('');
  const [tipoDocGerar, setTipoDocGerar] = useState('CT-e');

  // Extra inner tabs fields
  const [expedidorNome, setExpedidorNome] = useState('');
  const [recebedorNome, setRecebedorNome] = useState('');
  const [docAnteriorChave, setDocAnteriorChave] = useState('');
  const [seguroApolice, setSeguroApolice] = useState('');
  const [seguroAverbacao, setSeguroAverbacao] = useState('');
  const [conteinerNumero, setConteinerNumero] = useState('');
  const [infoAdicionais, setInfoAdicionais] = useState('');

  // Pesquisar tab filters
  const [searchQ, setSearchQ] = useState('');
  const [searchStatus, setSearchStatus] = useState('');
  const [selectedMinutaId, setSelectedMinutaId] = useState<string | null>(null);

  const availableColetas = useMemo(
    () => data.coletas.filter((c) => c.status !== 'cancelada'),
    [data.coletas],
  );

  const filteredMinutas = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return data.minutas.filter((m) => {
      if (searchStatus && m.status !== searchStatus) return false;
      if (!q) return true;
      return `${m.numero} ${m.numeroNfe ?? ''} ${m.remetente} ${m.destinatario} ${m.origem} ${m.destino}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.minutas, searchQ, searchStatus]);

  const handleLookupRemetente = async (rawDoc?: string, silentToast = false) => {
    const val = rawDoc ?? remetenteDoc;
    const digits = val.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 14) {
      if (!silentToast) onNotify('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) para o remetente.', 'error');
      return;
    }
    lastRemDigitsRef.current = digits;
    setLoadingRemDoc(true);
    try {
      const res = await lookupPartyByDocument(digits, data.clients);
      setRemetenteDoc(res.documento);
      if (res.nome) setRemetente(res.nome);
      if (res.endereco) setRemetenteEndereco(res.endereco);
      if (res.cidadeUf) setOrigem(res.cidadeUf);
      if (!silentToast) {
        onNotify(`Remetente preenchido (${res.source === 'cadastro' ? 'cadastro #410' : 'Receita Federal'}): ${res.nome}.`);
      }
    } catch (err) {
      if (!silentToast) {
        onNotify(err instanceof Error ? err.message : 'Remetente não localizado.', 'error');
      }
    } finally {
      setLoadingRemDoc(false);
    }
  };

  const handleLookupDestinatario = async (rawDoc?: string) => {
    const val = rawDoc ?? destinatarioDoc;
    const digits = val.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 14) {
      onNotify('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) para o destinatário.', 'error');
      return;
    }
    lastDestDigitsRef.current = digits;
    setLoadingDestDoc(true);
    try {
      const res = await lookupPartyByDocument(digits, data.clients);
      setDestinatarioDoc(res.documento);
      if (res.nome) setDestinatario(res.nome);
      if (res.endereco) setDestinatarioEndereco(res.endereco);
      if (res.cidadeUf) setDestino(res.cidadeUf);
      onNotify(`Destinatário preenchido (${res.source === 'cadastro' ? 'cadastro #410' : 'Receita Federal'}): ${res.nome}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Destinatário não localizado.', 'error');
    } finally {
      setLoadingDestDoc(false);
    }
  };

  const handleRemDocChange = (val: string) => {
    const formatted = formatCpfOrCnpj(val);
    setRemetenteDoc(formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits.length === 14 && digits !== lastRemDigitsRef.current) {
      void handleLookupRemetente(digits);
    } else if (digits.length === 11 && digits !== lastRemDigitsRef.current) {
      if (data.clients.some((c) => c.documento.replace(/\D/g, '') === digits)) {
        void handleLookupRemetente(digits);
      }
    } else if (digits.length < 11) {
      lastRemDigitsRef.current = '';
    }
  };

  const handleDestDocChange = (val: string) => {
    const formatted = formatCpfOrCnpj(val);
    setDestinatarioDoc(formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits.length === 14 && digits !== lastDestDigitsRef.current) {
      void handleLookupDestinatario(digits);
    } else if (digits.length === 11 && digits !== lastDestDigitsRef.current) {
      if (data.clients.some((c) => c.documento.replace(/\D/g, '') === digits)) {
        void handleLookupDestinatario(digits);
      }
    } else if (digits.length < 11) {
      lastDestDigitsRef.current = '';
    }
  };

  const linkColetaManually = (c: Coleta) => {
    setLinkedColetaId(c.id);
    setLinkedColetaNumero(c.numero);
    setManualColetaSelectId(c.id);
    setSuggestedColetas([]);
    if (c.solicitante) setRemetente(c.solicitante);
    if (c.solicitanteDoc) setRemetenteDoc(c.solicitanteDoc);
    if (c.endereco) setRemetenteEndereco(c.endereco);
    if (c.cidadeUf) setOrigem(c.cidadeUf);
    if (c.destinatario) setDestinatario(c.destinatario);
    if (c.destinatarioDoc) setDestinatarioDoc(c.destinatarioDoc);
    if (c.destinatarioEndereco) setDestinatarioEndereco(c.destinatarioEndereco);
    if (c.destino) setDestino(c.destino);
    if (c.modal === 'aereo' || c.modal === 'rodoviario') setModal(c.modal);
    if (c.volumes) setVolumes(String(c.volumes));
    if (c.pesoKg) setPesoKg(String(c.pesoKg));
    if (c.cubagemM3) setCubagemM3(String(c.cubagemM3));
    if (c.observacoes && !observacoes) setObservacoes(c.observacoes);
    if (c.chaveNfe && !numeroNfe) setNumeroNfe(c.chaveNfe.slice(0, 44));
    setBarcodeStatus({
      tone: 'ok',
      text: `Coleta ${c.numero} vinculada manualmente ao CT-e! Confira os dados e confirme a emissão.`,
    });
    onNotify(`Coleta ${c.numero} vinculada ao CT-e.`);
  };

  const applyNfeBarcode = (raw: string, silent = false) => {
    const val = raw.trim();
    if (!val) {
      if (!silent) {
        setBarcodeStatus({
          tone: 'err',
          text: 'Bipe ou digite a chave de 44 dígitos ou o número da NF-e.',
        });
      }
      return;
    }
    const parsed = parseNfeBarcode(val);

    if (!silent) {
      setNfePopupOpen(false);
      setNfeModalData({ parsed, raw: val });
      return;
    }

    const keyToSave = (parsed.chave44 || val).slice(0, 44);
    setNumeroNfe(keyToSave);
    if (parsed.cnpjDigits && !remetenteDoc) {
      setRemetenteDoc(formatCpfOrCnpj(parsed.cnpjDigits));
      const client = data.clients.find(
        (c) => c.documento.replace(/\D/g, '') === parsed.cnpjDigits,
      );
      if (client) {
        if (!remetente) setRemetente(client.razaoSocial);
        if (client.endereco && !remetenteEndereco) setRemetenteEndereco(client.endereco);
        setOrigem(`${client.cidade} / ${client.uf}`);
      }
    }
    setBarcodeStatus({
      tone: 'ok',
      text: `NF-e ${parsed.numeroNfe || keyToSave} carregada a partir da coleta vinculada.`,
    });
  };

  const handleConfirmNfeLink = async (result: NfeLinkConfirmResult) => {
    const { chaveNfe, client, coleta, createdClient, createdColeta } = result;
    const parsed = nfeModalData?.parsed;
    setNumeroNfe(chaveNfe);

    if (client) {
      setRemetente(client.razaoSocial);
      setRemetenteDoc(client.documento);
      lastRemDigitsRef.current = client.documento.replace(/\D/g, '');
      if (client.endereco) setRemetenteEndereco(client.endereco);
      setOrigem(`${client.cidade} / ${client.uf}`);
    } else if (parsed?.cnpjDigits) {
      setRemetenteDoc(formatCpfOrCnpj(parsed.cnpjDigits));
    }

    if (coleta) {
      setLinkedColetaId(coleta.id);
      setLinkedColetaNumero(coleta.numero);
      setManualColetaSelectId(coleta.id);
      setSuggestedColetas([]);
      if (coleta.destinatario && !destinatario) setDestinatario(coleta.destinatario);
      if (coleta.destinatarioDoc && !destinatarioDoc) setDestinatarioDoc(coleta.destinatarioDoc);
      if (coleta.destinatarioEndereco && !destinatarioEndereco) {
        setDestinatarioEndereco(coleta.destinatarioEndereco);
      }
      if (coleta.destino && !destino) setDestino(coleta.destino);
      if (coleta.modal === 'aereo' || coleta.modal === 'rodoviario') setModal(coleta.modal);
      if (coleta.volumes) setVolumes(String(coleta.volumes));
      if (coleta.pesoKg) setPesoKg(String(coleta.pesoKg));
      if (coleta.cubagemM3) setCubagemM3(String(coleta.cubagemM3));
      if (coleta.observacoes && !observacoes) setObservacoes(coleta.observacoes);
    }

    setBarcodeInput('');
    setNfeModalData(null);

    const summaryParts: string[] = [];
    summaryParts.push(`NF-e ${parsed?.numeroNfe || chaveNfe}`);
    if (client) {
      summaryParts.push(
        createdClient
          ? `Cliente ${client.razaoSocial} cadastrado e vinculado`
          : `Cliente ${client.razaoSocial} vinculado`,
      );
    }
    if (coleta) {
      summaryParts.push(
        createdColeta
          ? `Pedido de coleta ${coleta.numero} gerado e vinculado`
          : `Coleta ${coleta.numero} vinculada`,
      );
    }
    const statusText = `${summaryParts.join(' · ')}. Confira os dados e emita o CT-e / Minuta.`;
    setBarcodeStatus({ tone: 'ok', text: statusText });
    onNotify(statusText);

    if (createdClient || createdColeta) {
      await onRefresh();
    }
  };

  useEffect(() => {
    if (!prefill) return;
    setOuterTab('documento');
    setInnerTab('geral');
    if (prefill.modal) setModal(prefill.modal);
    if (prefill.remetente) setRemetente(prefill.remetente);
    if (prefill.remetenteDoc) setRemetenteDoc(prefill.remetenteDoc);
    if (prefill.remetenteEndereco) setRemetenteEndereco(prefill.remetenteEndereco);
    if (prefill.destinatario) setDestinatario(prefill.destinatario);
    if (prefill.destinatarioDoc) setDestinatarioDoc(prefill.destinatarioDoc);
    if (prefill.destinatarioEndereco) setDestinatarioEndereco(prefill.destinatarioEndereco);
    if (prefill.origem) setOrigem(prefill.origem);
    if (prefill.destino) setDestino(prefill.destino);
    if (prefill.volumes != null) setVolumes(String(prefill.volumes));
    if (prefill.pesoKg != null) setPesoKg(String(prefill.pesoKg));
    if (prefill.cubagemM3 != null) setCubagemM3(String(prefill.cubagemM3));
    if (prefill.valorNota != null) setValorNota(String(prefill.valorNota));
    if (prefill.observacoes) setObservacoes(prefill.observacoes);
    if (prefill.sourceType === 'cotacao') {
      setCotacaoRef(prefill.sourceNumero || prefill.sourceId || '');
    }
    if (prefill.sourceType === 'coleta' && prefill.sourceId) {
      const col = data.coletas.find((c) => c.id === prefill.sourceId);
      setLinkedColetaId(prefill.sourceId);
      setLinkedColetaNumero(prefill.sourceNumero || col?.numero || '');
      setManualColetaSelectId(prefill.sourceId);
      setSuggestedColetas([]);
    } else {
      setLinkedColetaId(null);
      setLinkedColetaNumero('');
    }
    if (prefill.numeroNfe) {
      applyNfeBarcode(prefill.numeroNfe, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const selectedTabela = useMemo(
    () => data.tabelas.find((t) => t.id === tabelaId) ?? null,
    [data.tabelas, tabelaId],
  );

  const calc = useMemo(
    () =>
      calculateFreight({
        modal,
        pesoKg: Number(String(pesoKg).replace(',', '.')) || 0,
        cubagemM3: usarCubagem ? Number(String(cubagemM3).replace(',', '.')) || 0 : 0,
        valorNota: Number(String(valorNota).replace(',', '.')) || 0,
        tabela: selectedTabela,
      }),
    [modal, pesoKg, cubagemM3, usarCubagem, valorNota, selectedTabela],
  );

  const icmsAliqNum = Math.max(0, Number(String(aliquotaIcms).replace(',', '.')) || 0);
  const icmsBase = calc.total;
  const icmsValor = Number(((icmsBase * icmsAliqNum) / 100).toFixed(2));

  useEffect(() => {
    setPrevisaoEntrega(addDaysISO(calc.prazoDias));
  }, [calc.prazoDias]);

  const handleImportXml = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const xml = new DOMParser().parseFromString(text, 'text/xml');
      const getText = (parent: Element | Document, tag: string): string =>
        parent.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';

      const chNFe = getText(xml, 'chNFe');
      const nNF = getText(xml, 'nNF');
      const emit = xml.getElementsByTagName('emit')[0];
      const dest = xml.getElementsByTagName('dest')[0];
      const icmsTot = xml.getElementsByTagName('ICMSTot')[0];
      const vol = xml.getElementsByTagName('vol')[0];

      if (chNFe || nNF) setNumeroNfe((chNFe || nNF).slice(0, 44));
      if (emit) {
        const nomeEmit = getText(emit, 'xNome');
        const cnpjEmit = getText(emit, 'CNPJ') || getText(emit, 'CPF');
        const xLgr = getText(emit, 'xLgr');
        const nro = getText(emit, 'nro');
        const xBairro = getText(emit, 'xBairro');
        const munEmit = getText(emit, 'xMun');
        const ufEmit = getText(emit, 'UF');
        if (nomeEmit) setRemetente(nomeEmit.slice(0, 140));
        if (cnpjEmit) setRemetenteDoc(formatCpfOrCnpj(cnpjEmit));
        const endEmit = [[xLgr, nro].filter(Boolean).join(', '), xBairro].filter(Boolean).join(' - ');
        if (endEmit) setRemetenteEndereco(endEmit.slice(0, 200));
        if (munEmit && ufEmit) setOrigem(`${munEmit} / ${ufEmit}`.slice(0, 90));
      }
      if (dest) {
        const nomeDest = getText(dest, 'xNome');
        const cnpjDest = getText(dest, 'CNPJ') || getText(dest, 'CPF');
        const xLgr = getText(dest, 'xLgr');
        const nro = getText(dest, 'nro');
        const xBairro = getText(dest, 'xBairro');
        const munDest = getText(dest, 'xMun');
        const ufDest = getText(dest, 'UF');
        if (nomeDest) setDestinatario(nomeDest.slice(0, 140));
        if (cnpjDest) setDestinatarioDoc(formatCpfOrCnpj(cnpjDest));
        const endDest = [[xLgr, nro].filter(Boolean).join(', '), xBairro].filter(Boolean).join(' - ');
        if (endDest) setDestinatarioEndereco(endDest.slice(0, 200));
        if (munDest && ufDest) setDestino(`${munDest} / ${ufDest}`.slice(0, 90));
      }
      if (icmsTot) {
        const vNF = getText(icmsTot, 'vNF');
        if (vNF) setValorNota(vNF);
      }
      if (vol) {
        const qVol = getText(vol, 'qVol');
        const pesoB = getText(vol, 'pesoB');
        if (qVol) setVolumes(qVol);
        if (pesoB) setPesoKg(pesoB);
      }
      setOuterTab('documento');
      setInnerTab('geral');
      onNotify(`XML ${file.name} importado para o documento.`);
    } catch {
      onNotify('Não foi possível ler o arquivo XML de NF-e.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const applyDimCubagem = () => {
    const a = Number(String(dimAlt).replace(',', '.')) || 0;
    const l = Number(String(dimLarg).replace(',', '.')) || 0;
    const c = Number(String(dimComp).replace(',', '.')) || 0;
    const v = Math.max(1, Number(volumes) || 1);
    const totalM3 = Number((a * l * c * v).toFixed(3));
    setCubagemM3(String(totalM3));
    onNotify(`Cubagem calculada: ${totalM3} m³.`);
  };

  const resetDraft = () => {
    setNumeroNfe('');
    setAwb('');
    setObservacoes('');
    setLinkedColetaId(null);
    setLinkedColetaNumero('');
    setManualColetaSelectId('');
    setSuggestedColetas([]);
    setRemetente('');
    setRemetenteDoc('');
    setRemetenteEndereco('');
    setDestinatario('');
    setDestinatarioDoc('');
    setDestinatarioEndereco('');
    setPedido('');
    setDoca('');
    setPesoBalanca('');
    setCotacaoRef('');
    lastRemDigitsRef.current = '';
    lastDestDigitsRef.current = '';
    setBarcodeStatus(null);
    setOuterTab('documento');
    setInnerTab('geral');
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!numeroNfe.trim() || !remetente.trim() || !destinatario.trim()) {
      onNotify('Preencha Chave/Número NF-e, Remetente e Destinatário antes de emitir.', 'error');
      setOuterTab('documento');
      setInnerTab('geral');
      return;
    }

    setSaving(true);
    try {
      const seqMin = data.workspace?.proximoMinuta ?? 1001;
      const numero = generateSeqCode('MIN', seqMin);
      const resolvedColetaId = linkedColetaId || (prefill?.sourceType === 'coleta' ? prefill.sourceId : '');
      const resolvedColetaObj = resolvedColetaId ? data.coletas.find((c) => c.id === resolvedColetaId) : undefined;
      const resolvedColetaNumero =
        linkedColetaNumero ||
        resolvedColetaObj?.numero ||
        (prefill?.sourceType === 'coleta' ? prefill.sourceNumero : '') ||
        '';

      const obsFull = [
        observacoes.trim(),
        pedido ? `Pedido: ${pedido}` : '',
        doca ? `Doca: ${doca}` : '',
        expedidorNome ? `Expedidor: ${expedidorNome}` : '',
        recebedorNome ? `Recebedor: ${recebedorNome}` : '',
        infoAdicionais ? `Info: ${infoAdicionais}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const minutaPayload = {
        numero,
        modal,
        tipoFrete,
        companhiaAerea: modal === 'aereo' ? clampStr(companhiaAerea, 40) : '',
        awb: modal === 'aereo' ? clampStr(awb, 30) : '',
        numeroNfe: clampStr(numeroNfe, 44),
        coletaId: clampStr(resolvedColetaId, 128),
        coletaNumero: clampStr(resolvedColetaNumero, 24),
        remetente: clampStr(remetente, 140),
        remetenteDoc: clampStr(remetenteDoc, 20),
        remetenteEndereco: clampStr(remetenteEndereco, 200),
        destinatario: clampStr(destinatario, 140),
        destinatarioDoc: clampStr(destinatarioDoc, 20),
        destinatarioEndereco: clampStr(destinatarioEndereco, 200),
        origem: clampStr(origem, 90),
        destino: clampStr(destino, 90),
        volumes: Math.max(1, Math.round(clampNum(volumes, 100000))),
        pesoKg: clampNum(pesoKg, 500000),
        cubagemM3: clampNum(cubagemM3, 1000),
        pesoTaxado: calc.pesoTaxado,
        valorNota: clampNum(valorNota, 100000000),
        fretePeso: calc.fretePeso,
        adValorem: calc.adValorem,
        gris: calc.gris,
        pedagio: calc.pedagio,
        valorFrete: calc.total,
        previsaoEntrega: clampStr(previsaoEntrega, 20),
        status: 'emitida' as const,
        observacoes: clampStr(obsFull, 500),
        ...resolveFilialFields(activeFilial, ctxFiliais, filial),
      };

      const createdId = await createMinutaWithEvent(uid, minutaPayload, {
        codigo: '00',
        titulo: 'Minuta emitida',
        local: minutaPayload.origem,
        detalhe:
          modal === 'aereo' && minutaPayload.awb
            ? `AWB ${minutaPayload.awb} · ${minutaPayload.companhiaAerea}${resolvedColetaNumero ? ` · Coleta ${resolvedColetaNumero}` : ''}`
            : `NF-e ${minutaPayload.numeroNfe} vinculada com frete ${tipoFrete}${resolvedColetaNumero ? ` · Coleta ${resolvedColetaNumero}` : ''}`,
      });

      await bumpWorkspaceCounter(uid, 'proximoMinuta', seqMin + 1).catch(() => {});

      if (gerarFatura && calc.total > 0) {
        const seqFat = data.workspace?.proximoFatura ?? 1001;
        await createRecord('financeiro', generateDocId('FIN'), uid, {
          numero: generateSeqCode('FAT', seqFat),
          kind: 'receber',
          categoria: modal === 'aereo' ? 'Frete Aéreo' : 'Frete Rodoviário',
          parceiro: tipoFrete === 'CIF' ? minutaPayload.remetente : minutaPayload.destinatario,
          descricao: `Fatura automática referente à minuta ${numero}`,
          referencia: numero,
          vencimento: addDaysISO(15),
          valor: calc.total,
          status: 'aberto',
          filialId: minutaPayload.filialId,
          filialNome: minutaPayload.filialNome,
        });
        await bumpWorkspaceCounter(uid, 'proximoFatura', seqFat + 1).catch(() => {});
      }

      if (resolvedColetaId) {
        await updateRecord('coletas', resolvedColetaId, { status: 'coletada' }).catch(() => {});
        if (prefill?.sourceType === 'coleta') onClearPrefill();
      } else if (prefill?.sourceType === 'cotacao' && prefill.sourceId) {
        await updateRecord('cotacoes', prefill.sourceId, { status: 'convertida' }).catch(() => {});
        onClearPrefill();
      }

      setEmittedDoc({
        id: createdId,
        ownerId: uid,
        ...minutaPayload,
      });

      resetDraft();
      await onRefresh();
      onNotify(`CT-e / Minuta ${numero} emitida com sucesso.`);
    } catch {
      onNotify('Erro ao emitir o documento. Verifique os campos e tente novamente.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const scrollInnerTabs = (dir: 'left' | 'right') => {
    innerTabsRef.current?.scrollBy({ left: dir === 'left' ? -180 : 180, behavior: 'smooth' });
  };

  const nfeDigitsNumber = useMemo(() => {
    const d = numeroNfe.replace(/\D/g, '');
    if (d.length === 44) return String(Number(d.slice(25, 34)));
    return numeroNfe;
  }, [numeroNfe]);

  return (
    <div className="bg-[#DCE6F2] border border-[#7F9DB9] rounded-[2px] shadow-sm overflow-hidden text-[#0F172A] relative">
      <input
        ref={xmlInputRef}
        type="file"
        accept=".xml,text/xml"
        onChange={(e) => void handleImportXml(e)}
        className="hidden"
      />
      <datalist id="clients-datalist">
        {data.clients.map((c) => (
          <option key={c.id} value={c.razaoSocial} />
        ))}
      </datalist>

      {/* Barra de Título Clássica */}
      <div className="bg-gradient-to-b from-[#E6EEF8] to-[#CBD9EC] border-b border-[#8FA5BF] px-2.5 py-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-full bg-[#D93848] text-white text-[10px] font-black inline-flex items-center justify-center leading-none">
            b
          </span>
          <span className="text-[11px] font-semibold text-[#1E3A5F]">
            Gestão Operacional - Documentos
          </span>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              className="text-[10px] text-amber-600 hover:text-amber-700 ml-1 cursor-pointer"
              title="Favoritar tela 001"
            >
              {isFavorite ? '★' : '☆'}
            </button>
          )}
        </div>
        {linkedColetaId && linkedColetaNumero && (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-emerald-50 border border-emerald-400 text-emerald-900 font-mono font-bold text-[10px]">
            <Link2 className="w-3 h-3 text-emerald-700" />
            Coleta vinculada: {linkedColetaNumero}
            <button
              type="button"
              onClick={() => {
                setLinkedColetaId(null);
                setLinkedColetaNumero('');
                setManualColetaSelectId('');
              }}
              className="text-red-700 hover:text-red-900 cursor-pointer"
              title="Desvincular coleta"
            >
              <Unlink className="w-3 h-3" />
            </button>
          </span>
        )}
      </div>

      {/* Barra de Ferramentas Superior (+, -, ^, ✓, ✗) */}
      <div className="bg-[#C9D8EC] border-b border-[#8FA5BF] px-2 py-1 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 relative">
          <button
            type="button"
            onClick={() => setOuterTab('pesquisar')}
            title="Pesquisar documentos emitidos"
            className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#1565C0] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQ('');
              setSearchStatus('');
            }}
            title="Limpar filtros"
            className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#B45309] cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => xmlInputRef.current?.click()}
            title="Importar XML NF-e"
            className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#1D4ED8] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setXmlLoteOpen(true)}
            title="Importar vários XMLs de NF-e em lote"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#E8F1FD] hover:bg-[#D5E6FC] border border-[#1D4ED8] rounded-[2px] text-[10px] font-bold text-[#1D4ED8] cursor-pointer"
          >
            <UploadCloud className="w-3 h-3" />
            XML Lote
          </button>
          <button
            type="button"
            onClick={() => setNfePopupOpen((v) => !v)}
            title="Leitura rápida de Chave NF-e (bipagem)"
            className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#F26522] cursor-pointer"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            title="Imprimir"
            className="p-1 bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#232E36] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOptionsOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#1E293B] cursor-pointer"
            >
              <Settings className="w-3 h-3 text-slate-600" />
              Opções <ChevronDown className="w-3 h-3" />
            </button>
            {optionsOpen && (
              <div className="absolute left-0 top-full mt-0.5 z-40 w-52 bg-white border border-[#7F9DB9] shadow-md rounded-[2px] py-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setOptionsOpen(false);
                    xmlInputRef.current?.click();
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#1D4ED8]" /> Importar XML NF-e
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOptionsOpen(false);
                    setXmlLoteOpen(true);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-[#1D4ED8]" /> Importar XML em Lote
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOptionsOpen(false);
                    setNfePopupOpen(true);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer"
                >
                  <Barcode className="w-3.5 h-3.5 text-[#F26522]" /> Leitura Rápida Chave NF-e
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOptionsOpen(false);
                    onNavigate('126');
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer border-t border-slate-200 mt-0.5 pt-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-600" /> Ir para Rastreamento (#126)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOptionsOpen(false);
                    void onRefresh();
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#EBF3FB] flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-600" /> Atualizar dados
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Botões direitos clássicos: +, -, ^, ✓, ✗ */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={resetDraft}
            title="Novo documento"
            className="w-7 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
          <button
            type="button"
            onClick={resetDraft}
            title="Limpar rascunho"
            className="w-7 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#64748B] cursor-pointer"
          >
            <Minus className="w-4 h-4 stroke-[2.5]" />
          </button>
          <button
            type="button"
            onClick={() => setHeaderCollapsed((v) => !v)}
            title={headerCollapsed ? 'Expandir cabeçalho' : 'Recolher cabeçalho'}
            className="w-7 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-white border border-[#94A8BF] rounded-[2px] text-[#334155] cursor-pointer"
          >
            {headerCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit()}
            title="Confirmar e Emitir CT-e / Minuta"
            className="w-7 h-6 inline-flex items-center justify-center bg-[#E8F5E9] hover:bg-[#C8E6C9] border border-[#66BB6A] rounded-[2px] text-[#2E7D32] disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-4 h-4 stroke-[3]" />}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              resetDraft();
              setOuterTab('pesquisar');
            }}
            title="Cancelar e voltar para pesquisa"
            className="w-7 h-6 inline-flex items-center justify-center bg-[#FFEBEE] hover:bg-[#FFCDD2] border border-[#EF5350] rounded-[2px] text-[#C62828] disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>
      </div>

      {/* Abas superiores: Pesquisar | Documento */}
      <div className="bg-[#CFDCEB] border-b border-[#94A8BF] px-2 pt-1 flex items-end gap-0.5">
        <button
          type="button"
          onClick={() => setOuterTab('pesquisar')}
          className={`px-3 py-1 text-[11px] rounded-t-[2px] border border-b-0 cursor-pointer ${
            outerTab === 'pesquisar'
              ? 'bg-[#FFF5CC] border-[#D4B85A] font-bold text-[#1E293B]'
              : 'bg-[#E8EFF7] border-[#94A8BF] text-[#334155] hover:bg-white'
          }`}
        >
          Pesquisar ({data.minutas.length})
        </button>
        <button
          type="button"
          onClick={() => setOuterTab('documento')}
          className={`px-3 py-1 text-[11px] rounded-t-[2px] border border-b-0 cursor-pointer ${
            outerTab === 'documento'
              ? 'bg-[#FFF5CC] border-[#D4B85A] font-bold text-[#1E293B]'
              : 'bg-[#E8EFF7] border-[#94A8BF] text-[#334155] hover:bg-white'
          }`}
        >
          Documento
        </button>
      </div>

      {/* ABA EXTERNA: PESQUISAR */}
      {outerTab === 'pesquisar' && (
        <div className="bg-[#DCE6F2] p-2 space-y-2">
          <div className="flex flex-wrap items-end gap-2 bg-[#DCE6F2] border border-[#94A8BF] p-2">
            <div className="flex-1 min-w-[200px]">
              <label className={labelCls}>Buscar por número, NF-e, remetente, destinatário ou rota:</label>
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Digite para filtrar documentos..."
                className={fieldCls}
              />
            </div>
            <div className="w-44">
              <label className={labelCls}>Status:</label>
              <select
                value={searchStatus}
                onChange={(e) => setSearchStatus(e.target.value)}
                className={fieldCls}
              >
                <option value="">Todos...</option>
                <option value="emitida">Emitida</option>
                <option value="em_coleta">Em Coleta</option>
                <option value="em_transito">Em Trânsito</option>
                <option value="ocorrencia">Em Ocorrência</option>
                <option value="entregue">Entregue</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                resetDraft();
                setOuterTab('documento');
              }}
              className="h-[22px] px-2.5 bg-[#E8F5E9] hover:bg-[#C8E6C9] border border-[#66BB6A] text-[#1B5E20] text-[10px] font-bold inline-flex items-center gap-1 rounded-[2px] cursor-pointer"
            >
              <FilePlus2 className="w-3 h-3" /> Novo Documento
            </button>
          </div>

          <div className="bg-white border border-[#94A8BF] overflow-x-auto min-h-[340px]">
            <table className="w-full border-collapse text-[11px] min-w-[920px]">
              <thead>
                <tr className="bg-[#EEF3F9] border-b border-[#B9C8DA] text-[10px] font-semibold text-[#1E293B]">
                  <th className="py-1 px-2 text-left border-r border-[#CBD5E1]">Número</th>
                  <th className="py-1 px-2 text-left border-r border-[#CBD5E1]">Status</th>
                  <th className="py-1 px-2 text-left border-r border-[#CBD5E1]">Modal</th>
                  <th className="py-1 px-2 text-left border-r border-[#CBD5E1]">NF-e</th>
                  <th className="py-1 px-2 text-left border-r border-[#CBD5E1]">Remetente</th>
                  <th className="py-1 px-2 text-left border-r border-[#CBD5E1]">Destinatário</th>
                  <th className="py-1 px-2 text-left border-r border-[#CBD5E1]">Origem → Destino</th>
                  <th className="py-1 px-2 text-right border-r border-[#CBD5E1]">Peso (kg)</th>
                  <th className="py-1 px-2 text-right">Frete (R$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filteredMinutas.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-20 text-center text-[#94A3B8]">
                      &lt;Nada para exibir &gt;
                    </td>
                  </tr>
                ) : (
                  filteredMinutas.map((m) => {
                    const isSel = selectedMinutaId === m.id;
                    const st = MINUTA_STATUS_META[m.status];
                    return (
                      <tr
                        key={m.id}
                        onClick={() => setSelectedMinutaId(m.id)}
                        onDoubleClick={() => setPreviewDoc(m)}
                        className={`cursor-pointer select-none ${
                          isSel ? 'bg-[#0078D7] text-white' : 'hover:bg-[#EBF4FD]'
                        }`}
                      >
                        <td className={`py-1 px-2 border-r border-[#E2E8F0] font-mono font-bold ${isSel ? 'text-white' : 'text-[#D95312]'}`}>
                          {m.numero}
                        </td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">
                          <span className={`text-[10px] font-semibold ${isSel ? 'text-white' : st.colorClass}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] uppercase text-[10px]">
                          {m.modal === 'aereo' ? 'Aéreo' : 'Rodo'}
                        </td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] font-mono max-w-[140px] truncate">
                          {m.numeroNfe || '—'}
                        </td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[170px] truncate">
                          {m.remetente}
                        </td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[170px] truncate">
                          {m.destinatario}
                        </td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[180px] truncate">
                          {m.origem} → {m.destino}
                        </td>
                        <td className="py-1 px-2 border-r border-[#E2E8F0] text-right font-mono tabular-nums">
                          {formatKg(m.pesoKg)}
                        </td>
                        <td className="py-1 px-2 text-right font-mono font-bold tabular-nums">
                          {formatBRL(m.valorFrete)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#1E3A5F]">
            <span>Total exibido: <strong>{filteredMinutas.length}</strong> documento(s)</span>
            <span>Dê duplo clique em uma linha para visualizar o DACTE / CT-e.</span>
          </div>
        </div>
      )}

      {/* ABA EXTERNA: DOCUMENTO (igual à image_efc3bd72.png) */}
      {outerTab === 'documento' && (
        <form id="emitir-minuta-form" onSubmit={handleSubmit} className="p-2 space-y-2 relative">
          {/* Alerta de pré-preenchimento / status NF-e */}
          {(prefill || barcodeStatus) && (
            <div
              className={`px-2.5 py-1 text-[10px] rounded-[2px] border flex items-center justify-between gap-2 ${
                barcodeStatus?.tone === 'err'
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : 'bg-[#FFF7ED] border-[#FDBA74] text-[#9A3412]'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {barcodeStatus?.text ||
                  `Dados importados de ${prefill?.sourceType === 'coleta' ? 'Coleta (#382)' : 'Cotação (#210)'}. Confira os campos e clique no ✓ verde para emitir.`}
              </span>
              {prefill && (
                <button
                  type="button"
                  onClick={() => {
                    setLinkedColetaId(null);
                    setLinkedColetaNumero('');
                    onClearPrefill();
                  }}
                  className="font-bold underline cursor-pointer shrink-0"
                >
                  Desvincular
                </button>
              )}
            </div>
          )}

          {/* Cabeçalho do Documento (Filial, Status, Tipo de Documento, Coleta, etc.) */}
          {!headerCollapsed && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-1.5">
                <div className="lg:col-span-3">
                  <label className={labelCls}>Filial:</label>
                  <select value={filial} onChange={(e) => setFilial(e.target.value)} className={fieldCls}>
                    {branchOptions.length > 0 ? (
                      branchOptions.map((b) => (
                        <option key={b.id} value={b.nome}>
                          {b.sigla ? `${b.nome} - ${b.sigla}` : b.nome}
                        </option>
                      ))
                    ) : (
                      <option value={data.workspace?.companyName || 'Matriz - CAW'}>
                        {data.workspace?.companyName || 'Matriz - CAW'}
                      </option>
                    )}
                    {branchOptions.length > 0 &&
                      !branchOptions.some((b) => b.nome === filial) && (
                        <option value={filial}>{filial}</option>
                      )}
                  </select>
                </div>
                <div className="lg:col-span-3">
                  <label className={labelCls}>Status:</label>
                  <input
                    readOnly
                    value="Em Elaboração"
                    className={`${fieldCls} bg-[#EBF2FA] font-semibold text-[#1E3A5F]`}
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>Tipo de Documento:</label>
                  <select
                    value={docTipo}
                    onChange={(e) => {
                      const v = e.target.value as typeof docTipo;
                      setDocTipo(v);
                      if (v === 'AWB') setModal('aereo');
                    }}
                    className={fieldCls}
                  >
                    <option value="NF-e">NF-e</option>
                    <option value="CT-e">CT-e</option>
                    <option value="AWB">AWB (Aéreo)</option>
                    <option value="Declaração">Declaração</option>
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>Outros:</label>
                  <div className="flex items-center gap-0.5">
                    <input
                      value={outrosHeader}
                      onChange={(e) => setOutrosHeader(e.target.value)}
                      className={fieldCls}
                    />
                    {outrosHeader && (
                      <button
                        type="button"
                        onClick={() => setOutrosHeader('')}
                        className="h-[21px] px-1 bg-[#E8EFF7] border border-[#94A8BF] text-[10px] cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>Tipo de Serviço Frete:</label>
                  <select
                    value={modal}
                    onChange={(e) => setModal(e.target.value as ModalType)}
                    className={fieldCls}
                  >
                    <option value="rodoviario">Rodoviário</option>
                    <option value="aereo">Aéreo (AWB)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-1.5">
                <div className="lg:col-span-3">
                  <label className={labelCls}>Pedido Coleta:</label>
                  <div className="flex items-center gap-0.5">
                    <select
                      value={manualColetaSelectId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setManualColetaSelectId(id);
                        const target = availableColetas.find((c) => c.id === id);
                        if (target) linkColetaManually(target);
                      }}
                      className={fieldCls}
                    >
                      <option value="">Selecionar coleta...</option>
                      {availableColetas.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.numero} · {c.solicitante}
                        </option>
                      ))}
                    </select>
                    {manualColetaSelectId && (
                      <button
                        type="button"
                        onClick={() => {
                          setLinkedColetaId(null);
                          setLinkedColetaNumero('');
                          setManualColetaSelectId('');
                        }}
                        className="h-[21px] px-1 bg-[#E8EFF7] border border-[#94A8BF] text-[10px] text-red-700 cursor-pointer"
                        title="Desvincular coleta"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>Filtrar Coletas a partir de:</label>
                  <input
                    type="date"
                    value={filtrarColetaDe}
                    onChange={(e) => setFiltrarColetaDe(e.target.value)}
                    className={`${fieldCls} font-mono text-[10px]`}
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>Filtrar Coletas com o Veículo:</label>
                  <input
                    value={filtrarVeiculo}
                    onChange={(e) => setFiltrarVeiculo(e.target.value)}
                    placeholder="Placa..."
                    className={`${fieldCls} uppercase font-mono`}
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>Cotação:</label>
                  <input
                    value={cotacaoRef}
                    onChange={(e) => setCotacaoRef(e.target.value)}
                    className={`${fieldCls} font-mono`}
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>Agendamento:</label>
                  <input
                    value={agendamento}
                    onChange={(e) => setAgendamento(e.target.value)}
                    className={fieldCls}
                  />
                </div>
                <div className="lg:col-span-1">
                  <label className={labelCls}>Agrupador:</label>
                  <input
                    value={agrupador}
                    onChange={(e) => setAgrupador(e.target.value)}
                    className={fieldCls}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Sugestões de coleta se houver */}
          {suggestedColetas.length > 0 && !linkedColetaId && (
            <div className="p-2 bg-[#FFF7ED] border border-[#FDBA74] rounded-[2px] text-[10px] space-y-1">
              <div className="font-bold text-[#9A3412]">
                Coleta(s) encontrada(s) para esta NF-e — clique para vincular:
              </div>
              {suggestedColetas.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 bg-white border border-[#FED7AA] px-2 py-1">
                  <span>
                    <strong className="font-mono text-[#D95312] mr-1">{c.numero}</strong>
                    {c.solicitante} · {c.volumes} vol / {formatKg(c.pesoKg)}
                  </span>
                  <button
                    type="button"
                    onClick={() => linkColetaManually(c)}
                    className="px-2 py-0.5 bg-[#F26522] text-white font-bold rounded-[2px] cursor-pointer"
                  >
                    Vincular
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 12 Abas Internas (Geral .. Prazo de Entrega) */}
          <div className="flex items-end border-b border-[#94A8BF]">
            <div
              ref={innerTabsRef}
              className="flex items-end gap-0.5 overflow-x-auto no-scrollbar flex-1"
            >
              {INNER_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInnerTab(t.id)}
                  className={`px-2 py-[3px] text-[10px] rounded-t-[2px] border border-b-0 whitespace-nowrap cursor-pointer ${
                    innerTab === t.id
                      ? 'bg-[#FFF5CC] border-[#D4B85A] font-bold text-[#1E293B]'
                      : 'bg-[#E8EFF7] border-[#94A8BF] text-[#334155] hover:bg-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-0.5 pl-1 pb-[1px] shrink-0">
              <button
                type="button"
                onClick={() => scrollInnerTabs('left')}
                className="w-4 h-4 inline-flex items-center justify-center bg-[#E8EFF7] hover:bg-white border border-[#94A8BF] rounded-[1px] cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => scrollInnerTabs('right')}
                className="w-4 h-4 inline-flex items-center justify-center bg-[#E8EFF7] hover:bg-white border border-[#94A8BF] rounded-[1px] cursor-pointer"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Conteúdo das Abas Internas */}
          {innerTab === 'geral' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-2 relative">
              {/* Esquerda: Remetente / Destinatário / Tomador Serviço */}
              <fieldset className="xl:col-span-5 border border-[#94A8BF] bg-[#DCE6F2] px-2 pb-2 pt-1 space-y-1.5">
                <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">
                  Remetente / Destinatário / Tomador Serviço
                </legend>

                {/* Remetente */}
                <div className="space-y-1">
                  <label className={labelCls}>Remetente:</label>
                  <div className="flex items-center gap-0.5">
                    <input
                      value={remetenteDoc}
                      onChange={(e) => handleRemDocChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleLookupRemetente();
                        }
                      }}
                      placeholder="CPF / CNPJ (auto-preenche)"
                      className={`${fieldCls} font-mono`}
                    />
                    <button
                      type="button"
                      onClick={() => void handleLookupRemetente()}
                      disabled={loadingRemDoc}
                      title="Buscar remetente por CPF/CNPJ"
                      className="h-[21px] px-1.5 bg-[#E8EFF7] hover:bg-white border border-[#94A8BF] rounded-[1px] cursor-pointer shrink-0"
                    >
                      {loadingRemDoc ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3 text-[#1565C0]" />}
                    </button>
                  </div>
                  <input
                    required
                    list="clients-datalist"
                    value={remetente}
                    onChange={(e) => setRemetente(e.target.value)}
                    placeholder="Razão Social do Remetente"
                    className={`${fieldCls} font-medium`}
                  />
                  <label className={labelCls}>Endereço Origem:</label>
                  <div className="grid grid-cols-3 gap-1">
                    <input
                      value={remetenteEndereco}
                      onChange={(e) => setRemetenteEndereco(e.target.value)}
                      placeholder="Rua, nº, bairro"
                      className={`${fieldCls} col-span-2`}
                    />
                    <input
                      required
                      value={origem}
                      onChange={(e) => setOrigem(e.target.value)}
                      placeholder="Cidade / UF"
                      className={fieldCls}
                    />
                  </div>
                </div>

                {/* Destinatário */}
                <div className="space-y-1 pt-1 border-t border-[#B9C8DA]">
                  <label className={labelCls}>Destinatário:</label>
                  <div className="flex items-center gap-0.5">
                    <input
                      value={destinatarioDoc}
                      onChange={(e) => handleDestDocChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleLookupDestinatario();
                        }
                      }}
                      placeholder="CPF / CNPJ (auto-preenche)"
                      className={`${fieldCls} font-mono`}
                    />
                    <button
                      type="button"
                      onClick={() => void handleLookupDestinatario()}
                      disabled={loadingDestDoc}
                      title="Buscar destinatário por CPF/CNPJ"
                      className="h-[21px] px-1.5 bg-[#E8EFF7] hover:bg-white border border-[#94A8BF] rounded-[1px] cursor-pointer shrink-0"
                    >
                      {loadingDestDoc ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3 text-[#1565C0]" />}
                    </button>
                  </div>
                  <input
                    required
                    list="clients-datalist"
                    value={destinatario}
                    onChange={(e) => setDestinatario(e.target.value)}
                    placeholder="Razão Social do Destinatário"
                    className={`${fieldCls} font-medium`}
                  />
                  <label className={labelCls}>Endereço Destino:</label>
                  <div className="grid grid-cols-3 gap-1">
                    <input
                      value={destinatarioEndereco}
                      onChange={(e) => setDestinatarioEndereco(e.target.value)}
                      placeholder="Rua, nº, bairro"
                      className={`${fieldCls} col-span-2`}
                    />
                    <input
                      required
                      value={destino}
                      onChange={(e) => setDestino(e.target.value)}
                      placeholder="Cidade / UF"
                      className={fieldCls}
                    />
                  </div>
                </div>

                {/* Tomador Serviço / Outros */}
                <div className="space-y-1 pt-1 border-t border-[#B9C8DA]">
                  <label className={labelCls}>Tomador Serviço / Outros:</label>
                  <select
                    value={tipoFrete}
                    onChange={(e) => setTipoFrete(e.target.value as FreteType)}
                    className={fieldCls}
                  >
                    <option value="CIF">CIF — Pago pelo Remetente</option>
                    <option value="FOB">FOB — Pago pelo Destinatário</option>
                  </select>
                  <textarea
                    readOnly
                    rows={2}
                    value={
                      tipoFrete === 'CIF'
                        ? `${remetente || '(Remetente)'} ${remetenteDoc ? `· ${remetenteDoc}` : ''}\n${origem}`
                        : `${destinatario || '(Destinatário)'} ${destinatarioDoc ? `· ${destinatarioDoc}` : ''}\n${destino}`
                    }
                    className="w-full px-1.5 py-1 text-[10px] bg-[#F4F7FA] border border-[#94A8BF] rounded-[1px] text-[#334155] resize-none"
                  />
                </div>
              </fieldset>

              {/* Direita: Dados do Documento + Dados Imposto */}
              <div className="xl:col-span-7 space-y-2">
                <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2 pb-2 pt-1 space-y-1.5">
                  <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">
                    Dados do Documento
                  </legend>

                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Tipo Operação:</label>
                      <select
                        value={tipoOperacao}
                        onChange={(e) => setTipoOperacao(e.target.value as typeof tipoOperacao)}
                        className={fieldCls}
                      >
                        <option value="1 - Saída">1 - Saída</option>
                        <option value="0 - Entrada">0 - Entrada</option>
                      </select>
                    </div>
                    <div className="sm:col-span-7">
                      <label className={labelCls}>Chave da NF-e:</label>
                      <div className="flex items-center gap-0.5">
                        <input
                          required
                          maxLength={44}
                          value={numeroNfe}
                          onChange={(e) => setNumeroNfe(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && numeroNfe.replace(/\D/g, '').length === 44) {
                              e.preventDefault();
                              applyNfeBarcode(numeroNfe);
                            }
                          }}
                          placeholder="Bipe a chave de 44 dígitos ou digite o nº NF-e"
                          className={`${fieldCls} font-mono`}
                        />
                        <button
                          type="button"
                          onClick={() => setNfePopupOpen(true)}
                          title="Abrir janela rápida Chave NF-e"
                          className="h-[21px] px-1.5 bg-[#E8EFF7] hover:bg-white border border-[#94A8BF] rounded-[1px] cursor-pointer shrink-0"
                        >
                          <Barcode className="w-3 h-3 text-[#F26522]" />
                        </button>
                      </div>
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>Data de Emissão:</label>
                      <input
                        type="date"
                        value={dataEmissao}
                        onChange={(e) => setDataEmissao(e.target.value)}
                        className={`${fieldCls} font-mono text-[10px]`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Número:</label>
                      <input
                        value={nfeDigitsNumber}
                        onChange={(e) => setNumeroNfe(e.target.value)}
                        className={`${fieldCls} font-mono`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Série:</label>
                      <input
                        value={serie}
                        onChange={(e) => setSerie(e.target.value)}
                        className={`${fieldCls} font-mono`}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>Valor Total (R$):</label>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        required
                        value={valorNota}
                        onChange={(e) => setValorNota(e.target.value)}
                        className={`${fieldCls} font-mono text-right`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Qtd. Volumes:</label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={volumes}
                        onChange={(e) => setVolumes(e.target.value)}
                        className={`${fieldCls} font-mono text-right`}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>Espécie:</label>
                      <input
                        value={especie}
                        onChange={(e) => setEspecie(e.target.value)}
                        className={fieldCls}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Peso Bruto:</label>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        required
                        value={pesoKg}
                        onChange={(e) => setPesoKg(e.target.value)}
                        className={`${fieldCls} font-mono text-right`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Unidade Medida:</label>
                      <select
                        value={unidadePeso}
                        onChange={(e) => setUnidadePeso(e.target.value)}
                        className={fieldCls}
                      >
                        <option value="KG">KG</option>
                        <option value="TON">TON</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>Peso Balança:</label>
                      <input
                        value={pesoBalanca}
                        onChange={(e) => setPesoBalanca(e.target.value)}
                        className={`${fieldCls} font-mono text-right`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Cubagem (m³):</label>
                      <input
                        type="number"
                        min={0}
                        step={0.001}
                        value={cubagemM3}
                        onChange={(e) => setCubagemM3(e.target.value)}
                        className={`${fieldCls} font-mono text-right`}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>Pedido:</label>
                      <input
                        value={pedido}
                        onChange={(e) => setPedido(e.target.value)}
                        className={`${fieldCls} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-end">
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Doca:</label>
                      <input
                        value={doca}
                        onChange={(e) => setDoca(e.target.value)}
                        className={fieldCls}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>Peso Taxado (kg):</label>
                      <input
                        readOnly
                        value={formatKg(calc.pesoTaxado)}
                        className={`${fieldCls} bg-[#EBF2FA] font-mono font-bold text-right`}
                      />
                    </div>
                    <div className="sm:col-span-2 pb-0.5">
                      <label className="inline-flex items-center gap-1 text-[10px] text-[#1E3A5F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={usarCubagem}
                          onChange={(e) => setUsarCubagem(e.target.checked)}
                          className="accent-[#1565C0]"
                        />
                        Cubagem
                      </label>
                    </div>
                    <div className="sm:col-span-3 pb-0.5">
                      <label className="inline-flex items-center gap-1 text-[10px] text-[#1E3A5F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={variasNaturezas}
                          onChange={(e) => setVariasNaturezas(e.target.checked)}
                          className="accent-[#1565C0]"
                        />
                        Várias Naturezas Produtos
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Valor Frete Combinado:</label>
                      <input
                        value={freteCombinado}
                        onChange={(e) => setFreteCombinado(e.target.value)}
                        className={`${fieldCls} font-mono text-right`}
                      />
                    </div>
                  </div>

                  {modal === 'aereo' && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#B9C8DA]">
                      <div>
                        <label className={labelCls}>Companhia Aérea:</label>
                        <select
                          value={companhiaAerea}
                          onChange={(e) => setCompanhiaAerea(e.target.value)}
                          className={fieldCls}
                        >
                          {COMPANHIAS_AEREAS.map((cia) => (
                            <option key={cia} value={cia}>
                              {cia}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>AWB:</label>
                        <input
                          value={awb}
                          onChange={(e) => setAwb(e.target.value)}
                          placeholder="000-00000000"
                          className={`${fieldCls} font-mono`}
                        />
                      </div>
                    </div>
                  )}
                </fieldset>

                {/* Dados Imposto */}
                <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2 pb-2 pt-1 space-y-1.5">
                  <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">
                    Dados Imposto
                  </legend>
                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                    <div className="sm:col-span-3">
                      <label className={labelCls}>Base de cálculo do ICMS:</label>
                      <input
                        readOnly
                        value={formatMoneyInput(icmsBase)}
                        className={`${fieldCls} bg-[#F4F7FA] font-mono text-right`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Alíq. (%):</label>
                      <input
                        value={aliquotaIcms}
                        onChange={(e) => setAliquotaIcms(e.target.value)}
                        className={`${fieldCls} font-mono text-right`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Valor do ICMS:</label>
                      <input
                        readOnly
                        value={formatMoneyInput(icmsValor)}
                        className={`${fieldCls} bg-[#F4F7FA] font-mono text-right`}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>Base cálculo ICMS ST:</label>
                      <input readOnly value="0,00" className={`${fieldCls} bg-[#F4F7FA] font-mono text-right`} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Valor ICMS ST:</label>
                      <input readOnly value="0,00" className={`${fieldCls} bg-[#F4F7FA] font-mono text-right`} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-end">
                    <div className="sm:col-span-7">
                      <label className={labelCls}>Natureza Fiscal:</label>
                      <input
                        value={naturezaFiscal}
                        onChange={(e) => setNaturezaFiscal(e.target.value)}
                        className={fieldCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelCls}>PIN/Suframa:</label>
                      <input
                        value={pinSuframa}
                        onChange={(e) => setPinSuframa(e.target.value)}
                        className={`${fieldCls} font-mono`}
                      />
                    </div>
                    <div className="sm:col-span-3 pb-0.5">
                      <label className="inline-flex items-center gap-1 text-[10px] text-[#1E3A5F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={consumidorFinal}
                          onChange={(e) => setConsumidorFinal(e.target.checked)}
                          className="accent-[#1565C0]"
                        />
                        Consumidor Final
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <div>
                      <label className={labelCls}>Base de cálculo IBS/CBS:</label>
                      <input readOnly value="0,00" className={`${fieldCls} bg-[#F4F7FA] font-mono text-right`} />
                    </div>
                    <div>
                      <label className={labelCls}>Valor IBS Mun:</label>
                      <input readOnly value="0,00" className={`${fieldCls} bg-[#F4F7FA] font-mono text-right`} />
                    </div>
                    <div>
                      <label className={labelCls}>Valor IBS UF:</label>
                      <input readOnly value="0,00" className={`${fieldCls} bg-[#F4F7FA] font-mono text-right`} />
                    </div>
                    <div>
                      <label className={labelCls}>Valor CBS:</label>
                      <input readOnly value="0,00" className={`${fieldCls} bg-[#F4F7FA] font-mono text-right`} />
                    </div>
                  </div>
                </fieldset>
              </div>
            </div>
          )}

          {innerTab === 'expedidor' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-2">
              <div className="font-bold text-[#1E3A5F]">Dados do Expedidor (opcional)</div>
              <input
                value={expedidorNome}
                onChange={(e) => setExpedidorNome(e.target.value)}
                placeholder="Nome / Razão Social do expedidor diferente do remetente"
                className={fieldCls}
              />
            </div>
          )}

          {innerTab === 'recebedor' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-2">
              <div className="font-bold text-[#1E3A5F]">Dados do Recebedor (opcional)</div>
              <input
                value={recebedorNome}
                onChange={(e) => setRecebedorNome(e.target.value)}
                placeholder="Nome / Razão Social do recebedor diferente do destinatário"
                className={fieldCls}
              />
            </div>
          )}

          {innerTab === 'doc_anterior' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-2">
              <div className="font-bold text-[#1E3A5F]">Documento de Transporte Anterior</div>
              <input
                value={docAnteriorChave}
                onChange={(e) => setDocAnteriorChave(e.target.value)}
                placeholder="Chave CT-e / AWB anterior para redespacho ou subcontratação"
                className={`${fieldCls} font-mono`}
              />
            </div>
          )}

          {innerTab === 'observacoes' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-2">
              <div className="font-bold text-[#1E3A5F]">Observações do Documento</div>
              <textarea
                rows={4}
                maxLength={500}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Instruções de entrega, agendamento, restrição de veículo..."
                className="w-full p-2 text-[11px] bg-white border border-[#94A8BF] rounded-[1px]"
              />
            </div>
          )}

          {innerTab === 'itens' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-2">
              <div className="font-bold text-[#1E3A5F]">Resumo da Mercadoria / Volumes</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className={labelCls}>Volumes:</label>
                  <input value={volumes} onChange={(e) => setVolumes(e.target.value)} className={`${fieldCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Espécie:</label>
                  <input value={especie} onChange={(e) => setEspecie(e.target.value)} className={fieldCls} />
                </div>
                <div>
                  <label className={labelCls}>Valor Mercadoria (R$):</label>
                  <input value={valorNota} onChange={(e) => setValorNota(e.target.value)} className={`${fieldCls} font-mono`} />
                </div>
              </div>
            </div>
          )}

          {innerTab === 'cubagem' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-2">
              <div className="font-bold text-[#1E3A5F]">Cálculo de Cubagem por Dimensões</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                <div>
                  <label className={labelCls}>Altura (m):</label>
                  <input value={dimAlt} onChange={(e) => setDimAlt(e.target.value)} className={`${fieldCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Largura (m):</label>
                  <input value={dimLarg} onChange={(e) => setDimLarg(e.target.value)} className={`${fieldCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Comprimento (m):</label>
                  <input value={dimComp} onChange={(e) => setDimComp(e.target.value)} className={`${fieldCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Cubagem Total (m³):</label>
                  <input value={cubagemM3} onChange={(e) => setCubagemM3(e.target.value)} className={`${fieldCls} font-mono font-bold`} />
                </div>
                <button
                  type="button"
                  onClick={applyDimCubagem}
                  className="h-[22px] px-2 bg-[#1565C0] hover:bg-[#0D47A1] text-white text-[10px] font-bold rounded-[2px] cursor-pointer"
                >
                  Calcular Cubagem
                </button>
              </div>
            </div>
          )}

          {innerTab === 'conteineres' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-2">
              <div className="font-bold text-[#1E3A5F]">Identificação de Contêiner</div>
              <input
                value={conteinerNumero}
                onChange={(e) => setConteinerNumero(e.target.value)}
                placeholder="Número do contêiner / lacre (opcional)"
                className={`${fieldCls} font-mono`}
              />
            </div>
          )}

          {innerTab === 'seguros' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Número da Apólice:</label>
                <input value={seguroApolice} onChange={(e) => setSeguroApolice(e.target.value)} className={`${fieldCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls}>Averbação:</label>
                <input value={seguroAverbacao} onChange={(e) => setSeguroAverbacao(e.target.value)} className={`${fieldCls} font-mono`} />
              </div>
            </div>
          )}

          {innerTab === 'info_adicionais' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-2">
              <div className="font-bold text-[#1E3A5F]">Informações Adicionais ao Fisco / Contribuinte</div>
              <textarea
                rows={3}
                value={infoAdicionais}
                onChange={(e) => setInfoAdicionais(e.target.value)}
                placeholder="Observações fiscais adicionais..."
                className="w-full p-2 text-[11px] bg-white border border-[#94A8BF] rounded-[1px]"
              />
            </div>
          )}

          {innerTab === 'docs_associados' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] space-y-1.5">
              <div className="font-bold text-[#1E3A5F]">Documentos Associados</div>
              <div>NF-e vinculada: <strong className="font-mono">{numeroNfe || '—'}</strong></div>
              <div>Coleta (#382): <strong className="font-mono">{linkedColetaNumero || 'Nenhuma'}</strong></div>
              <div>Cotação (#210): <strong className="font-mono">{cotacaoRef || 'Nenhuma'}</strong></div>
              <label className="inline-flex items-center gap-1.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gerarFatura}
                  onChange={(e) => setGerarFatura(e.target.checked)}
                  className="accent-[#1565C0]"
                />
                Gerar fatura automática no Financeiro (Contas a Receber #610) ao emitir
              </label>
            </div>
          )}

          {innerTab === 'prazo' && (
            <div className="border border-[#94A8BF] bg-[#E8EFF7] p-3 text-[11px] grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Prazo estimado (dias úteis):</label>
                <input readOnly value={`${calc.prazoDias} dia(s) úteis`} className={`${fieldCls} bg-[#F4F7FA]`} />
              </div>
              <div>
                <label className={labelCls}>Previsão de Entrega:</label>
                <input
                  type="date"
                  value={previsaoEntrega}
                  onChange={(e) => setPrevisaoEntrega(e.target.value)}
                  className={`${fieldCls} font-mono`}
                />
              </div>
            </div>
          )}

          {/* Popup flutuante Chave NF-e (idêntico ao overlay da image_efc3bd72.png) */}
          {nfePopupOpen && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/20 p-4">
              <div className="bg-[#DCE6F2] border-2 border-[#7F9DB9] shadow-xl rounded-[2px] p-3 w-full max-w-[440px]">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-28">
                    <label className={labelCls}>Tipo Operação:</label>
                    <select
                      value={tipoOperacao}
                      onChange={(e) => setTipoOperacao(e.target.value as typeof tipoOperacao)}
                      className={fieldCls}
                    >
                      <option value="1 - Saída">1 - Saída</option>
                      <option value="0 - Entrada">0 - Entrada</option>
                    </select>
                  </div>
                  <div className="flex-1 min-w-[180px]">
                    <label className="block text-[11px] font-bold text-[#0F172A] mb-[1px]">
                      Chave NF-e:
                    </label>
                    <input
                      autoFocus
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyNfeBarcode(barcodeInput);
                        } else if (e.key === 'Escape') {
                          setNfePopupOpen(false);
                        }
                      }}
                      placeholder="Bipe ou digite os 44 dígitos..."
                      className={`${fieldCls} font-mono`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => applyNfeBarcode(barcodeInput)}
                    title="Confirmar leitura da NF-e"
                    className="h-[22px] w-7 inline-flex items-center justify-center bg-[#E8F5E9] hover:bg-[#C8E6C9] border border-[#66BB6A] rounded-[2px] text-[#2E7D32] cursor-pointer"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setNfePopupOpen(false)}
                    title="Fechar"
                    className="h-[22px] w-7 inline-flex items-center justify-center bg-[#FFEBEE] hover:bg-[#FFCDD2] border border-[#EF5350] rounded-[2px] text-[#C62828] cursor-pointer"
                  >
                    <X className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Rodapé: Dados do Frete (igual à image_efc3bd72.png) */}
          <fieldset className="border border-[#94A8BF] bg-[#DCE6F2] px-2 pb-2 pt-1 space-y-1.5">
            <legend className="px-1 text-[10px] font-semibold text-[#1E3A5F]">
              Dados do Frete
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-1.5 items-end">
              <div className="lg:col-span-2">
                <label className={labelCls}>Tomador do Serviço:</label>
                <select
                  value={tipoFrete}
                  onChange={(e) => setTipoFrete(e.target.value as FreteType)}
                  className={fieldCls}
                >
                  <option value="CIF">CIF (Remetente)</option>
                  <option value="FOB">FOB (Destinatário)</option>
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Contrato:</label>
                <input value={contrato} onChange={(e) => setContrato(e.target.value)} className={fieldCls} />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Negociação:</label>
                <input value={negociacao} onChange={(e) => setNegociacao(e.target.value)} className={fieldCls} />
              </div>
              <div className="lg:col-span-3">
                <label className={labelCls}>Tabela de Preço (#220):</label>
                <select
                  value={tabelaId}
                  onChange={(e) => setTabelaId(e.target.value)}
                  className={fieldCls}
                >
                  <option value="">Padrão ({modal === 'aereo' ? 'Aéreo' : 'Rodoviário'})</option>
                  {data.tabelas
                    .filter((t) => t.modal === modal)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome} ({t.ufOrigem}→{t.ufDestino})
                      </option>
                    ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Operação de Transporte:</label>
                <select
                  value={operacaoTransporte}
                  onChange={(e) => setOperacaoTransporte(e.target.value)}
                  className={fieldCls}
                >
                  <option value="Normal">Normal</option>
                  <option value="Subcontratação">Subcontratação</option>
                  <option value="Redespacho">Redespacho</option>
                </select>
              </div>
              <div className="lg:col-span-1 pb-0.5">
                <label className="inline-flex items-center gap-1 text-[10px] text-[#1E3A5F] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={fobDirigido}
                    onChange={(e) => setFobDirigido(e.target.checked)}
                    className="accent-[#1565C0]"
                  />
                  FOB dirig.
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-1.5 items-end">
              <div className="lg:col-span-2">
                <label className={labelCls}>Tipo Lotação:</label>
                <select
                  value={tipoLotacao}
                  onChange={(e) => setTipoLotacao(e.target.value)}
                  className={fieldCls}
                >
                  <option value="Fracionado">Fracionado</option>
                  <option value="Lotação">Lotação</option>
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Tipo de Veículo:</label>
                <input value={tipoVeiculo} onChange={(e) => setTipoVeiculo(e.target.value)} className={fieldCls} />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Subtipo de Veículo:</label>
                <input value={subtipoVeiculo} onChange={(e) => setSubtipoVeiculo(e.target.value)} className={fieldCls} />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Percurso:</label>
                <input value={percurso} onChange={(e) => setPercurso(e.target.value)} className={fieldCls} />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Trajeto:</label>
                <input value={trajeto} onChange={(e) => setTrajeto(e.target.value)} className={fieldCls} />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Tipo de Documento a Gerar:</label>
                <select
                  value={tipoDocGerar}
                  onChange={(e) => setTipoDocGerar(e.target.value)}
                  className={fieldCls}
                >
                  <option value="CT-e">CT-e</option>
                  <option value="Minuta">Minuta</option>
                  <option value="NFSe">NFSe</option>
                </select>
              </div>
            </div>

            {/* Faixa resumo de cálculo + botão Emitir */}
            <div className="mt-1.5 pt-1.5 border-t border-[#94A8BF] flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#1E3A5F]">
                <span>Peso Taxado: <strong className="font-mono">{formatKg(calc.pesoTaxado)}</strong></span>
                <span>Frete Peso: <strong className="font-mono">{formatBRL(calc.fretePeso)}</strong></span>
                <span>Ad Valorem: <strong className="font-mono">{formatBRL(calc.adValorem)}</strong></span>
                <span>GRIS: <strong className="font-mono">{formatBRL(calc.gris)}</strong></span>
                <span>Pedágio: <strong className="font-mono">{formatBRL(calc.pedagio)}</strong></span>
                <span>Prazo: <strong>{calc.prazoDias}d</strong> ({formatDateBR(previsaoEntrega)})</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-bold text-[#1E293B]">
                  Total:{' '}
                  <span className="text-[14px] font-mono text-[#F26522]">
                    {formatBRL(calc.total)}
                  </span>
                </span>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#F26522] hover:bg-[#D95312] text-white text-[11px] font-bold rounded-[2px] disabled:opacity-50 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {saving ? 'Emitindo...' : 'Emitir CT-e / Minuta'}
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      )}

      {/* DACTE / CT-e Completo Pós-Emissão ou Visualização da aba Pesquisar */}
      <DactePreviewModal
        open={Boolean(emittedDoc || previewDoc)}
        minuta={emittedDoc || previewDoc}
        workspace={data.workspace}
        onClose={() => {
          setEmittedDoc(null);
          setPreviewDoc(null);
        }}
        onNotify={onNotify}
        showSuccessBanner={Boolean(emittedDoc)}
        onOpenLabels={() => setLabelsOpen(true)}
        onGoToTracking={() => {
          setEmittedDoc(null);
          setPreviewDoc(null);
          onNavigate('126');
        }}
        onGoToTripRead={() => {
          setEmittedDoc(null);
          setPreviewDoc(null);
          onNavigate('131');
        }}
      />

      <VolumeLabelsModal
        open={labelsOpen}
        minuta={emittedDoc || previewDoc}
        workspace={data.workspace}
        onClose={() => setLabelsOpen(false)}
      />

      <NfeLinkConfirmModal
        open={Boolean(nfeModalData)}
        uid={uid}
        parsed={nfeModalData?.parsed ?? null}
        rawBarcode={nfeModalData?.raw ?? ''}
        clients={data.clients}
        coletas={data.coletas}
        defaultModal={modal}
        defaultDestinatario={destinatario}
        defaultDestino={destino}
        defaultVolumes={volumes}
        defaultPesoKg={pesoKg}
        nextColetaSeq={data.workspace?.proximoColeta ?? 1001}
        onClose={() => setNfeModalData(null)}
        onConfirm={handleConfirmNfeLink}
        onNotify={onNotify}
      />

      <ImportarXmlLoteModal
        open={xmlLoteOpen}
        uid={uid}
        data={data}
        onClose={() => setXmlLoteOpen(false)}
        onCreated={onRefresh}
        onNotify={onNotify}
      />
    </div>
  );
}
