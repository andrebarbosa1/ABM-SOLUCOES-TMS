import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Upload,
  ChevronRight,
  ChevronLeft,
  Barcode,
  Camera,
  ScanBarcode,
  Search,
  Loader2,
  Link2,
  Unlink,
} from 'lucide-react';
import {
  COMPANHIAS_AEREAS,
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
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { VolumeLabelsModal } from '../BarcodeLabelsModal';
import { DactePreviewModal } from '../DactePreviewModal';
import {
  NfeLinkConfirmModal,
  type NfeLinkConfirmResult,
} from '../NfeLinkConfirmModal';
import {
  Field,
  PageHeader,
  Panel,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

type MinutaTab = 'envolvidos' | 'nfe' | 'cubagem' | 'emissao';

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
  const [activeTab, setActiveTab] = useState<MinutaTab>('envolvidos');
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

  const [emittedDoc, setEmittedDoc] = useState<Minuta | null>(null);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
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

  const availableColetas = useMemo(
    () => data.coletas.filter((c) => c.status !== 'cancelada'),
    [data.coletas],
  );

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
      text: `Coleta ${c.numero} vinculada manualmente ao CT-e! Confira os dados e clique em Emitir.`,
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

    // Ao bipar ou clicar em "Ler e preencher", abre o modal de confirmação de vínculo
    // (permite confirmar cliente cadastrado, cadastrar cliente novo e vincular/gerar coleta)
    if (!silent) {
      setNfeModalData({ parsed, raw: val });
      return;
    }

    // Modo silencioso (prefill vindo de coleta já vinculada)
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
        cubagemM3: Number(String(cubagemM3).replace(',', '.')) || 0,
        valorNota: Number(String(valorNota).replace(',', '.')) || 0,
        tabela: selectedTabela,
      }),
    [modal, pesoKg, cubagemM3, valorNota, selectedTabela],
  );

  useEffect(() => {
    setPrevisaoEntrega(addDaysISO(calc.prazoDias));
  }, [calc.prazoDias]);

  // Importação real de arquivo XML de NF-e no navegador (assinatura da Tela 001 do Brudam)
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
      onNotify(`XML ${file.name} importado para a minuta.`);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!numeroNfe.trim() || !remetente.trim() || !destinatario.trim()) {
      onNotify('Preencha NF-e, remetente e destinatário antes de emitir.', 'error');
      setActiveTab(!remetente.trim() || !destinatario.trim() ? 'envolvidos' : 'nfe');
      return;
    }

    setSaving(true);
    try {
      const seqMin = data.workspace?.proximoMinuta ?? 1001;
      const numero = generateSeqCode('MIN', seqMin);
      const resolvedColetaId = linkedColetaId || (prefill?.sourceType === 'coleta' ? prefill.sourceId : '');
      const resolvedColetaObj = resolvedColetaId ? data.coletas.find((c) => c.id === resolvedColetaId) : undefined;
      const resolvedColetaNumero = linkedColetaNumero || resolvedColetaObj?.numero || (prefill?.sourceType === 'coleta' ? prefill.sourceNumero : '') || '';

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
        observacoes: clampStr(observacoes, 500),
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

      setNumeroNfe('');
      setAwb('');
      setObservacoes('');
      setLinkedColetaId(null);
      setLinkedColetaNumero('');
      setManualColetaSelectId('');
      setSuggestedColetas([]);
      setRemetenteDoc('');
      setRemetenteEndereco('');
      setDestinatarioDoc('');
      setDestinatarioEndereco('');
      lastRemDigitsRef.current = '';
      lastDestDigitsRef.current = '';
      setBarcodeStatus(null);
      setActiveTab('envolvidos');
      await onRefresh();
      onNotify(`CT-e / Minuta ${numero} emitida com sucesso.`);
    } catch {
      onNotify('Erro ao emitir a minuta. Verifique os campos e tente novamente.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: MinutaTab; label: string }> = [
    { id: 'envolvidos', label: '1. Remetente / Destinatário' },
    { id: 'nfe', label: '2. Notas Fiscais (XML / NF-e)' },
    { id: 'cubagem', label: '3. Serviço & Cubagem' },
    { id: 'emissao', label: '4. Seguro & Emissão' },
  ];

  const tabIndex = tabs.findIndex((t) => t.id === activeTab);

  return (
    <div className="space-y-4">
      <PageHeader
        code="001"
        moduleName="Operacional"
        title="Emitir Minuta / CT-e"
        description="Emissão padronizada por abas com importação de XML de NF-e, cubagem e cálculo automático."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <input
              ref={xmlInputRef}
              type="file"
              accept=".xml,text/xml"
              onChange={(e) => void handleImportXml(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => xmlInputRef.current?.click()}
              className={btnSecondaryCls}
            >
              <Upload className="w-3.5 h-3.5" />
              Importar XML NF-e
            </button>
            <button type="button" onClick={() => onNavigate('126')} className={btnSecondaryCls}>
              Rastreamento (#126)
            </button>
            <button
              type="submit"
              form="emitir-minuta-form"
              disabled={saving}
              className={btnPrimaryCls}
            >
              <FileText className="w-3.5 h-3.5" />
              {saving ? 'Emitindo...' : 'Emitir Minuta / CT-e'}
            </button>
          </>
        }
      />

      {prefill && (
        <Panel className="px-4 py-2.5 bg-[#FFF7F3] border-[#F6C4A9] flex items-center justify-between gap-4">
          <div className="text-xs text-[#232E36]">
            Dados importados de{' '}
            <strong>{prefill.sourceType === 'coleta' ? 'Coleta (#382)' : 'Cotação (#210)'}</strong>.
            Confira os dados preenchidos e clique em Emitir Minuta / CT-e.
          </div>
          <button
            type="button"
            onClick={() => {
              setLinkedColetaId(null);
              onClearPrefill();
            }}
            className="text-xs font-semibold text-[#F26522] hover:underline cursor-pointer shrink-0"
          >
            Desvincular
          </button>
        </Panel>
      )}

      {/* Leitor de Código de Barras da NF-e + Vínculo Manual de Coleta (#382) */}
      <Panel className="p-3.5 bg-[#F8FAFC] border-[#94A3B8] space-y-2.5">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="flex items-center gap-2 shrink-0 text-xs font-bold text-[#232E36]">
            <ScanBarcode className="w-4 h-4 text-[#F26522]" />
            <span>Ler código de barras da NF-e:</span>
          </div>
          <div className="relative flex-1">
            <Barcode className="w-4 h-4 text-[#F26522] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyNfeBarcode(barcodeInput);
                }
              }}
              placeholder="Bipe a chave de 44 dígitos da NF-e da coleta ou cole aqui + Enter (mostra a coleta para vincular)"
              className={`${inputCls} pl-8 font-mono font-semibold`}
            />
          </div>
          <button
            type="button"
            onClick={() => applyNfeBarcode(barcodeInput)}
            className={`${btnPrimaryCls} shrink-0`}
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            Ler e preencher
          </button>
          <button
            type="button"
            onClick={() => setCameraScannerOpen(true)}
            title="Abrir câmera para bipar código de barras da NF-e"
            className={`${btnSecondaryCls} shrink-0 border-[#1565C0]/60 text-[#1565C0] hover:bg-blue-50`}
          >
            <Camera className="w-3.5 h-3.5" />
            Câmera
          </button>
        </div>

        {/* Vínculo Manual de Coleta (#382) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pt-2 border-t border-[#CBD5E1]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link2 className="w-3.5 h-3.5 text-[#1E3B59] shrink-0" />
            <span className="font-bold text-[#1E3B59]">Coleta vinculada (#382):</span>
            {linkedColetaId && linkedColetaNumero ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-emerald-50 border border-emerald-400 text-emerald-900 font-mono font-bold text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                {linkedColetaNumero}
                <button
                  type="button"
                  onClick={() => {
                    setLinkedColetaId(null);
                    setLinkedColetaNumero('');
                    setManualColetaSelectId('');
                  }}
                  className="ml-1 text-red-700 hover:text-red-900 cursor-pointer"
                  title="Desvincular coleta"
                  aria-label="Desvincular coleta"
                >
                  <Unlink className="w-3 h-3" />
                </button>
              </span>
            ) : (
              <span className="text-[11px] text-slate-700">Nenhuma coleta vinculada</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={manualColetaSelectId}
              onChange={(e) => setManualColetaSelectId(e.target.value)}
              className="px-2 py-1 text-[11px] text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] min-w-[220px] max-w-[340px] shrink-0"
              aria-label="Selecionar coleta para vincular manualmente"
            >
              <option value="">Selecionar coleta manualmente...</option>
              {availableColetas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} · {c.solicitante} ({c.volumes} vol / {formatKg(c.pesoKg)})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!manualColetaSelectId}
              onClick={() => {
                const target = data.coletas.find((c) => c.id === manualColetaSelectId);
                if (target) linkColetaManually(target);
              }}
              className={`${btnSecondaryCls} shrink-0`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Vincular
            </button>
          </div>
        </div>

        {/* Sugestões de Coleta encontradas pela NF-e para Vínculo Manual */}
        {suggestedColetas.length > 0 && !linkedColetaId && (
          <div className="p-2.5 bg-[#FFF7ED] border border-[#FDBA74] rounded-[2px] space-y-1.5">
            <div className="text-[11px] font-bold text-[#9A3412]">
              Coleta(s) localizada(s) para esta NF-e — clique para vincular manualmente ao CT-e:
            </div>
            <div className="space-y-1.5">
              {suggestedColetas.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#FED7AA] px-2.5 py-1.5 rounded-[2px] text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-[#D95312] mr-2">{c.numero}</span>
                    <span className="font-semibold text-[#0F172A]">{c.solicitante}</span>
                    <span className="text-slate-700 ml-2">
                      {c.cidadeUf}{c.destino ? ` → ${c.destino}` : ''} · {c.volumes} vol · {formatKg(c.pesoKg)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => linkColetaManually(c)}
                    className={`${btnPrimaryCls} py-1 px-2.5 text-[11px] shrink-0`}
                  >
                    <Link2 className="w-3 h-3" />
                    Vincular {c.numero}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {barcodeStatus && (
          <div
            className={`px-3 py-1.5 rounded-[2px] border text-xs font-medium flex items-center gap-2 ${
              barcodeStatus.tone === 'ok'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : barcodeStatus.tone === 'err'
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : 'bg-blue-50 border-blue-300 text-[#1565C0]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{barcodeStatus.text}</span>
          </div>
        )}
      </Panel>

      <form
        id="emitir-minuta-form"
        onSubmit={handleSubmit}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pb-14 lg:pb-0"
      >
        <div className="lg:col-span-8">
          <Panel className="overflow-hidden">
            {/* Authentic Brudam Tab Strip */}
            <div className="flex items-center overflow-x-auto brudam-scroll bg-[#F8FAFC] border-b border-[#D4DCE4]">
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-2.5 text-xs whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#F26522] bg-white text-[#232E36] font-bold'
                        : 'border-transparent text-slate-600 hover:text-[#232E36] font-medium'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-5">
              {activeTab === 'envolvidos' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EEF1F4]">
                    <span className="text-xs font-bold text-[#232E36]">
                      Trecho e envolvidos da carga
                    </span>
                    <div className="inline-flex bg-[#EEF1F4] p-0.5 rounded">
                      <button
                        type="button"
                        onClick={() => setModal('rodoviario')}
                        className={`px-3 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                          modal === 'rodoviario'
                            ? 'bg-[#232E36] text-white'
                            : 'text-slate-600 hover:text-[#232E36]'
                        }`}
                      >
                        Rodoviário
                      </button>
                      <button
                        type="button"
                        onClick={() => setModal('aereo')}
                        className={`px-3 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                          modal === 'aereo'
                            ? 'bg-[#F26522] text-white'
                            : 'text-slate-600 hover:text-[#232E36]'
                        }`}
                      >
                        Aéreo (AWB)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    {/* Remetente */}
                    <div className="p-3 bg-[#F8FAFC] border border-[#B0C4D9] rounded-[2px] space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#1E3B59]">
                        Remetente / Embarcador
                      </div>
                      <Field label="CPF / CNPJ do Remetente">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={18}
                            value={remetenteDoc}
                            onChange={(e) => handleRemDocChange(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleLookupRemetente();
                              }
                            }}
                            placeholder="CPF ou CNPJ"
                            className={`${inputCls} font-mono flex-1 min-w-0`}
                          />
                          <button
                            type="button"
                            onClick={() => void handleLookupRemetente()}
                            disabled={loadingRemDoc}
                            className={`${btnSecondaryCls} shrink-0 px-2.5`}
                            title="Buscar remetente por CPF/CNPJ"
                            aria-label="Buscar remetente por CPF/CNPJ"
                          >
                            {loadingRemDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </Field>
                      <Field label="Remetente (Razão Social)" required>
                        <input
                          type="text"
                          required
                          maxLength={140}
                          list="clients-datalist"
                          value={remetente}
                          onChange={(e) => setRemetente(e.target.value)}
                          placeholder="Digite ou selecione do cadastro #410"
                          className={`${inputCls} text-[#111827] placeholder:text-slate-600 font-medium`}
                        />
                      </Field>
                      <Field label="Endereço do Remetente">
                        <input
                          type="text"
                          maxLength={200}
                          value={remetenteEndereco}
                          onChange={(e) => setRemetenteEndereco(e.target.value)}
                          placeholder="Rua, número, bairro"
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Cidade / UF Origem" required>
                        <input
                          type="text"
                          required
                          maxLength={90}
                          value={origem}
                          onChange={(e) => setOrigem(e.target.value)}
                          className={inputCls}
                        />
                      </Field>
                    </div>

                    {/* Destinatário */}
                    <div className="p-3 bg-[#F8FAFC] border border-[#B0C4D9] rounded-[2px] space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#1E3B59]">
                        Destinatário / Entrega
                      </div>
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
                                void handleLookupDestinatario();
                              }
                            }}
                            placeholder="CPF ou CNPJ"
                            className={`${inputCls} font-mono flex-1 min-w-0`}
                          />
                          <button
                            type="button"
                            onClick={() => void handleLookupDestinatario()}
                            disabled={loadingDestDoc}
                            className={`${btnSecondaryCls} shrink-0 px-2.5`}
                            title="Buscar destinatário por CPF/CNPJ"
                            aria-label="Buscar destinatário por CPF/CNPJ"
                          >
                            {loadingDestDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </Field>
                      <Field label="Destinatário (Razão Social)" required>
                        <input
                          type="text"
                          required
                          maxLength={140}
                          list="clients-datalist"
                          value={destinatario}
                          onChange={(e) => setDestinatario(e.target.value)}
                          placeholder="Digite ou selecione do cadastro #410"
                          className={`${inputCls} text-[#111827] placeholder:text-slate-600 font-medium`}
                        />
                      </Field>
                      <Field label="Endereço do Destinatário">
                        <input
                          type="text"
                          maxLength={200}
                          value={destinatarioEndereco}
                          onChange={(e) => setDestinatarioEndereco(e.target.value)}
                          placeholder="Rua, número, bairro"
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Cidade / UF Destino" required>
                        <input
                          type="text"
                          required
                          maxLength={90}
                          value={destino}
                          onChange={(e) => setDestino(e.target.value)}
                          className={inputCls}
                        />
                      </Field>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Responsável pelo frete">
                      <select
                        value={tipoFrete}
                        onChange={(e) => setTipoFrete(e.target.value as FreteType)}
                        className={inputCls}
                      >
                        <option value="CIF">CIF (Pago pelo remetente)</option>
                        <option value="FOB">FOB (Pago pelo destinatário)</option>
                      </select>
                    </Field>
                    <Field label="Tabela de frete (#220)">
                      <select
                        value={tabelaId}
                        onChange={(e) => setTabelaId(e.target.value)}
                        className={inputCls}
                      >
                        <option value="">
                          Padrão ({modal === 'aereo' ? 'Aéreo' : 'Rodoviário'})
                        </option>
                        {data.tabelas
                          .filter((t) => t.modal === modal)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nome} ({t.ufOrigem}→{t.ufDestino})
                            </option>
                          ))}
                      </select>
                    </Field>
                  </div>
                </div>
              )}

              {activeTab === 'nfe' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#EEF1F4]">
                    <span className="text-xs font-bold text-[#232E36]">
                      Documento fiscal / Mercadoria
                    </span>
                    <button
                      type="button"
                      onClick={() => xmlInputRef.current?.click()}
                      className="text-xs font-semibold text-[#F26522] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Carregar arquivo XML
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <Field label="Chave de Acesso ou Número NF-e" required>
                        <input
                          type="text"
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
                          placeholder="Bipe a chave de 44 dígitos ou digite o número da NF-e"
                          className={`${inputCls} font-mono`}
                        />
                      </Field>
                    </div>
                    <Field label="Valor total da mercadoria (R$)" required>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        required
                        value={valorNota}
                        onChange={(e) => setValorNota(e.target.value)}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </Field>
                    <Field label="Quantidade de volumes" required>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={volumes}
                        onChange={(e) => setVolumes(e.target.value)}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </Field>
                    {modal === 'aereo' && (
                      <>
                        <Field label="Companhia aérea">
                          <select
                            value={companhiaAerea}
                            onChange={(e) => setCompanhiaAerea(e.target.value)}
                            className={inputCls}
                          >
                            {COMPANHIAS_AEREAS.map((cia) => (
                              <option key={cia} value={cia}>
                                {cia}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Número AWB">
                          <input
                            type="text"
                            maxLength={30}
                            value={awb}
                            onChange={(e) => setAwb(e.target.value)}
                            placeholder="Ex: 957-48102934"
                            className={`${inputCls} font-mono`}
                          />
                        </Field>
                      </>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'cubagem' && (
                <div className="space-y-4">
                  <div className="pb-3 border-b border-[#EEF1F4] text-xs font-bold text-[#232E36]">
                    Pesos e calculadora de cubagem ({modal === 'aereo' ? 'fator 166,7' : 'fator 300'} kg/m³)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Field label="Peso real (kg)" required>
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
                    <Field label="Cubagem total (m³)">
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={cubagemM3}
                        onChange={(e) => setCubagemM3(e.target.value)}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </Field>
                    <Field label="Previsão de entrega" required>
                      <input
                        type="date"
                        required
                        value={previsaoEntrega}
                        onChange={(e) => setPrevisaoEntrega(e.target.value)}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </Field>
                  </div>

                  <div className="p-3.5 bg-[#F8FAFC] border border-[#D4DCE4] rounded space-y-3">
                    <div className="text-[11px] font-semibold text-[#232E36]">
                      Calcular cubagem por dimensões unitárias (A × L × C × {volumes} vol)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                      <Field label="Altura (m)">
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={dimAlt}
                          onChange={(e) => setDimAlt(e.target.value)}
                          className={`${inputCls} font-mono tabular-nums`}
                        />
                      </Field>
                      <Field label="Largura (m)">
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={dimLarg}
                          onChange={(e) => setDimLarg(e.target.value)}
                          className={`${inputCls} font-mono tabular-nums`}
                        />
                      </Field>
                      <Field label="Comprimento (m)">
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={dimComp}
                          onChange={(e) => setDimComp(e.target.value)}
                          className={`${inputCls} font-mono tabular-nums`}
                        />
                      </Field>
                      <button
                        type="button"
                        onClick={applyDimCubagem}
                        className={`${btnSecondaryCls} w-full`}
                      >
                        Aplicar m³
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'emissao' && (
                <div className="space-y-4">
                  <div className="pb-3 border-b border-[#EEF1F4] text-xs font-bold text-[#232E36]">
                    Observações, faturamento e conferência final
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-[#F8FAFC] border border-[#D4DCE4] rounded text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">Modal</div>
                      <div className="font-semibold text-[#232E36]">
                        {modal === 'aereo' ? 'Aéreo' : 'Rodoviário'} · {tipoFrete}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">NF-e</div>
                      <div className="font-mono truncate">{numeroNfe || 'Não informada'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Trecho</div>
                      <div className="truncate">
                        {origem} → {destino}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Volumes / Peso</div>
                      <div className="font-mono tabular-nums">
                        {volumes} vol · {formatKg(calc.pesoTaxado)}
                      </div>
                    </div>
                  </div>

                  {(data.workspace?.seguradoraPadrao || data.workspace?.apolicePadrao) && (
                    <div className="px-3 py-2 bg-slate-50 border border-[#CBD5E1] rounded text-[11px] text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        <strong>Seguradora (#900):</strong> {data.workspace?.seguradoraPadrao || '—'}
                      </span>
                      <span>
                        <strong>Apólice RCTR-C:</strong>{' '}
                        <span className="font-mono">{data.workspace?.apolicePadrao || '—'}</span>
                      </span>
                    </div>
                  )}

                  <Field label="Observações operacionais / Averbação">
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={observacoes}
                      onChange={(e) => setObservacoes(e.target.value)}
                      placeholder="Instruções de descarga, horário de recebimento, apólice de seguro..."
                      className={inputCls}
                    />
                  </Field>

                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={gerarFatura}
                      onChange={(e) => setGerarFatura(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#F26522] focus:ring-[#F26522]"
                    />
                    <span>
                      Gerar título automático em <strong>Contas a Receber (#610)</strong> com
                      vencimento em 15 dias.
                    </span>
                  </label>
                </div>
              )}

              {/* Tab Navigation Footer */}
              <div className="flex items-center justify-between pt-4 mt-5 border-t border-[#EEF1F4]">
                <button
                  type="button"
                  disabled={tabIndex === 0}
                  onClick={() => setActiveTab(tabs[Math.max(0, tabIndex - 1)].id)}
                  className={btnSecondaryCls}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Anterior
                </button>
                {tabIndex < tabs.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab(tabs[Math.min(tabs.length - 1, tabIndex + 1)].id)}
                    className={btnSecondaryCls}
                  >
                    Próxima aba
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button type="submit" disabled={saving} className={btnPrimaryCls}>
                    <FileText className="w-3.5 h-3.5" />
                    {saving ? 'Emitindo...' : 'Salvar e Emitir Minuta'}
                  </button>
                )}
              </div>
            </div>

            <datalist id="clients-datalist">
              {data.clients.map((c) => (
                <option key={c.id} value={c.razaoSocial} />
              ))}
            </datalist>
          </Panel>
        </div>

        {/* Fixed Right Composição de Frete */}
        <div className="lg:col-span-4 lg:sticky lg:top-[136px]">
          <Panel className="overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-[#232E36] text-white text-xs font-bold flex items-center justify-between">
              <span>Composição do Frete</span>
              <span className="font-mono text-[#F26522]">
                {modal === 'aereo' ? 'AÉREO' : 'RODO'}
              </span>
            </div>

            <div className="p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-700 font-medium">Peso real</span>
                <span className="font-mono tabular-nums font-semibold text-[#111827]">
                  {formatKg(Number(pesoKg) || 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-700 font-medium">Peso cubado</span>
                <span className="font-mono tabular-nums font-semibold text-[#111827]">
                  {formatKg(calc.pesoCubado)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-[#111827] pt-1">
                <span>Peso taxado</span>
                <span className="font-mono tabular-nums">{formatKg(calc.pesoTaxado)}</span>
              </div>

              <div className="pt-2.5 mt-2 border-t border-[#CBD5E1] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">Frete Peso</span>
                  <span className="font-mono tabular-nums font-semibold text-[#111827]">
                    {formatBRL(calc.fretePeso)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">Frete Valor (Ad Valorem)</span>
                  <span className="font-mono tabular-nums font-semibold text-[#111827]">
                    {formatBRL(calc.adValorem)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">GRIS (Gerenc. Risco)</span>
                  <span className="font-mono tabular-nums font-semibold text-[#111827]">
                    {formatBRL(calc.gris)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700 font-medium">Pedágio</span>
                  <span className="font-mono tabular-nums font-semibold text-[#111827]">
                    {formatBRL(calc.pedagio)}
                  </span>
                </div>
              </div>

              <div className="pt-3 mt-2 border-t border-[#94A3B8] flex items-baseline justify-between">
                <span className="text-xs font-bold text-[#111827]">Total do Frete</span>
                <span className="text-xl font-bold font-mono tabular-nums text-[#F26522]">
                  {formatBRL(calc.total)}
                </span>
              </div>
              <div className="text-[11px] text-slate-700">
                Prazo: {calc.prazoDias} {calc.prazoDias === 1 ? 'dia útil' : 'dias úteis'} · Previsão{' '}
                {formatDateBR(previsaoEntrega)}
              </div>

              <button type="submit" disabled={saving} className={`${btnPrimaryCls} w-full mt-3 py-2.5 text-xs font-bold`}>
                <FileText className="w-4 h-4" />
                {saving ? 'Emitindo minuta...' : 'Emitir Minuta / CT-e'}
              </button>
            </div>
          </Panel>
        </div>

        {/* Barra fixa inferior para garantir o botão laranja sempre visível em telas menores */}
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#CBD5E1] px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg no-print">
          <div>
            <div className="text-[10px] font-semibold text-slate-700">Total do Frete</div>
            <div className="text-base font-bold font-mono text-[#F26522] leading-tight">
              {formatBRL(calc.total)}
            </div>
          </div>
          <button type="submit" disabled={saving} className={`${btnPrimaryCls} px-5 py-2`}>
            <FileText className="w-4 h-4" />
            {saving ? 'Emitindo...' : 'Emitir Minuta / CT-e'}
          </button>
        </div>
      </form>

      {/* DACTE / CT-e Completo Pós-Emissão */}
      <DactePreviewModal
        open={Boolean(emittedDoc)}
        minuta={emittedDoc}
        workspace={data.workspace}
        onClose={() => setEmittedDoc(null)}
        onNotify={onNotify}
        showSuccessBanner
        onOpenLabels={() => setLabelsOpen(true)}
        onGoToTracking={() => {
          setEmittedDoc(null);
          onNavigate('126');
        }}
        onGoToTripRead={() => {
          setEmittedDoc(null);
          onNavigate('131');
        }}
      />

      <VolumeLabelsModal
        open={labelsOpen}
        minuta={emittedDoc}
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

      <BarcodeScannerModal
        open={cameraScannerOpen}
        title="Bipar NF-e pela Câmera"
        subtitle="Aponte a câmera para o código de barras da DANFE (44 dígitos)"
        onScan={(decodedText) => {
          setBarcodeInput(decodedText);
          applyNfeBarcode(decodedText);
        }}
        onClose={() => setCameraScannerOpen(false)}
      />
    </div>
  );
}
