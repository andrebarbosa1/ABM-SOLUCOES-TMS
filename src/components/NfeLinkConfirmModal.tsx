import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Link2,
  Loader2,
  PackagePlus,
  ScanBarcode,
  Search,
  UserPlus,
} from 'lucide-react';
import {
  ParsedNfeBarcode,
  UFS,
  clampNum,
  clampStr,
  formatCpfOrCnpj,
  formatKg,
  generateDocId,
  generateSeqCode,
  lookupCep,
  lookupCnpj,
  todayISO,
} from '../lib/tmsUtils';
import { bumpWorkspaceCounter, createRecord } from '../lib/tmsService';
import { Client, Coleta, ModalType } from '../lib/types';
import {
  Field,
  ModalShell,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from './UiPrimitives';

export interface NfeLinkConfirmResult {
  chaveNfe: string;
  client: Client | null;
  coleta: Coleta | null;
  createdClient: boolean;
  createdColeta: boolean;
}

type ColetaMode = 'link' | 'create' | 'skip';

export function NfeLinkConfirmModal({
  open,
  uid,
  parsed,
  rawBarcode,
  clients,
  coletas,
  defaultModal,
  defaultDestinatario,
  defaultDestino,
  defaultVolumes,
  defaultPesoKg,
  nextColetaSeq,
  onClose,
  onConfirm,
  onNotify,
}: {
  open: boolean;
  uid: string;
  parsed: ParsedNfeBarcode | null;
  rawBarcode: string;
  clients: Client[];
  coletas: Coleta[];
  defaultModal: ModalType;
  defaultDestinatario: string;
  defaultDestino: string;
  defaultVolumes: string;
  defaultPesoKg: string;
  nextColetaSeq: number;
  onClose: () => void;
  onConfirm: (result: NfeLinkConfirmResult) => Promise<void> | void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [confirmClientLink, setConfirmClientLink] = useState(true);

  // Novo cliente (quando não localizado)
  const [cliDoc, setCliDoc] = useState('');
  const [cliRazao, setCliRazao] = useState('');
  const [cliFantasia, setCliFantasia] = useState('');
  const [cliIe, setCliIe] = useState('');
  const [cliTipo, setCliTipo] = useState<Client['tipo']>('remetente');
  const [cliCep, setCliCep] = useState('');
  const [cliEndereco, setCliEndereco] = useState('');
  const [cliBairro, setCliBairro] = useState('');
  const [cliCidade, setCliCidade] = useState('');
  const [cliUf, setCliUf] = useState('SP');
  const [cliContato, setCliContato] = useState('');
  const [cliTelefone, setCliTelefone] = useState('');
  const [cliEmail, setCliEmail] = useState('');
  const [loadingLookup, setLoadingLookup] = useState(false);

  // Vínculo / Criação de Coleta
  const [coletaMode, setColetaMode] = useState<ColetaMode>('skip');
  const [selectedColetaId, setSelectedColetaId] = useState('');
  const [colData, setColData] = useState(todayISO());
  const [colJanela, setColJanela] = useState('08:00 às 18:00');
  const [colVolumes, setColVolumes] = useState('1');
  const [colPesoKg, setColPesoKg] = useState('0');
  const [colModal, setColModal] = useState<ModalType>('rodoviario');
  const [colObs, setColObs] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const keyToSave = useMemo(() => {
    if (!parsed) return '';
    return (parsed.chave44 || rawBarcode.trim()).slice(0, 44);
  }, [parsed, rawBarcode]);

  const matchedClient = useMemo(() => {
    if (!parsed?.cnpjDigits) return null;
    return (
      clients.find((c) => c.documento.replace(/\D/g, '') === parsed.cnpjDigits) ??
      null
    );
  }, [clients, parsed]);

  const matchedColetas = useMemo(() => {
    if (!parsed) return [];
    const exactMatches = coletas.filter((c) => {
      if (c.status === 'cancelada') return false;
      if (c.chaveNfe) {
        const cDigits = c.chaveNfe.replace(/\D/g, '');
        if (parsed.chave44 && cDigits === parsed.chave44) return true;
        if (parsed.cleanDigits.length >= 4 && cDigits.includes(parsed.cleanDigits))
          return true;
        if (
          rawBarcode.trim() &&
          c.chaveNfe.trim().toUpperCase() === rawBarcode.trim().toUpperCase()
        ) {
          return true;
        }
      }
      return false;
    });

    const cnpjToMatch =
      parsed.cnpjDigits ||
      (matchedClient ? matchedClient.documento.replace(/\D/g, '') : '');

    const cnpjMatches = cnpjToMatch
      ? coletas.filter((c) => {
          if (c.status === 'cancelada' || c.status === 'coletada') return false;
          if (exactMatches.some((e) => e.id === c.id)) return false;
          return (c.solicitanteDoc ?? '').replace(/\D/g, '') === cnpjToMatch;
        })
      : [];

    return [...exactMatches, ...cnpjMatches];
  }, [coletas, matchedClient, parsed, rawBarcode]);

  // Reinicia estados sempre que abrir o modal para uma nova leitura
  useEffect(() => {
    if (!open || !parsed) return;
    setFormError('');
    setConfirmClientLink(true);

    setCliDoc(parsed.cnpjDigits ? formatCpfOrCnpj(parsed.cnpjDigits) : '');
    setCliRazao('');
    setCliFantasia('');
    setCliIe('');
    setCliTipo('remetente');
    setCliCep('');
    setCliEndereco('');
    setCliBairro('');
    setCliCidade('');
    setCliUf(parsed.uf || 'SP');
    setCliContato('');
    setCliTelefone('');
    setCliEmail('');

    setColData(todayISO());
    setColJanela('08:00 às 18:00');
    setColVolumes(defaultVolumes && Number(defaultVolumes) > 0 ? defaultVolumes : '1');
    setColPesoKg(defaultPesoKg && Number(defaultPesoKg) >= 0 ? defaultPesoKg : '0');
    setColModal(defaultModal);
    setColObs(
      `Pedido gerado no vínculo da NF-e ${parsed.numeroNfe || keyToSave}.`,
    );

    if (matchedColetas.length > 0) {
      setColetaMode('link');
      setSelectedColetaId(matchedColetas[0].id);
    } else {
      setColetaMode('create');
      setSelectedColetaId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, parsed?.raw, keyToSave]);

  if (!open || !parsed) return null;

  const predictedColetaNumero = generateSeqCode('COL', nextColetaSeq);

  const handleLookupCnpj = async () => {
    const digits = cliDoc.replace(/\D/g, '');
    if (digits.length !== 14) {
      setFormError('Informe um CNPJ válido com 14 dígitos para consultar na Receita.');
      return;
    }
    setFormError('');
    setLoadingLookup(true);
    try {
      const res = await lookupCnpj(digits);
      setCliDoc(res.cnpj);
      if (res.razaoSocial) setCliRazao(res.razaoSocial);
      if (res.nomeFantasia) setCliFantasia(res.nomeFantasia);
      if (res.cep) setCliCep(res.cep);
      if (res.endereco) setCliEndereco(res.endereco.slice(0, 180));
      if (res.cidade) setCliCidade(res.cidade);
      if (res.uf) setCliUf(res.uf);
      if (res.telefone) setCliTelefone(res.telefone);
      if (res.email) setCliEmail(res.email);
      onNotify('Dados do cliente preenchidos pela Receita Federal.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível consultar o CNPJ.',
      );
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleLookupCep = async () => {
    if (!cliCep.trim()) return;
    setFormError('');
    setLoadingLookup(true);
    try {
      const res = await lookupCep(cliCep);
      setCliCep(res.cep);
      if (res.endereco) {
        const parts = res.endereco.split(' - ');
        if (parts.length > 1 && !cliBairro) {
          setCliBairro(parts[parts.length - 1].slice(0, 80));
        }
        setCliEndereco(res.endereco.slice(0, 180));
      }
      if (res.cidade) setCliCidade(res.cidade);
      if (res.uf) setCliUf(res.uf);
      onNotify('Endereço preenchido pelo CEP.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'CEP não localizado.');
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    let finalClient: Client | null = matchedClient;
    let createdClient = false;

    // 1. Validação do novo cliente (caso não cadastrado)
    if (!matchedClient) {
      const digits = cliDoc.replace(/\D/g, '');
      if (digits.length !== 11 && digits.length !== 14) {
        setFormError('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido para cadastrar o cliente.');
        return;
      }
      if (cliRazao.trim().length < 2) {
        setFormError('Informe a Razão Social / Nome do cliente para concluir o cadastro.');
        return;
      }
      if (cliCidade.trim().length < 2) {
        setFormError('Informe a Cidade do cliente.');
        return;
      }
    } else if (!confirmClientLink) {
      finalClient = null;
    }

    // 2. Validação da coleta
    if (coletaMode === 'link' && !selectedColetaId) {
      setFormError('Selecione um pedido de coleta na lista ou escolha gerar um novo pedido.');
      return;
    }

    setSubmitting(true);
    try {
      // Cadastra novo cliente no Firestore quando não existe
      if (!matchedClient) {
        const newClientId = generateDocId('CLI');
        const digits = cliDoc.replace(/\D/g, '');
        const clientPayload = {
          razaoSocial: clampStr(cliRazao, 140),
          nomeFantasia: clampStr(cliFantasia, 100),
          documento: clampStr(formatCpfOrCnpj(digits), 20),
          ie: clampStr(cliIe, 25),
          tipo: cliTipo,
          status: 'ativo' as const,
          cep: clampStr(cliCep, 12),
          endereco: clampStr(cliEndereco, 180),
          bairro: clampStr(cliBairro, 80),
          cidade: clampStr(cliCidade, 80),
          uf: cliUf.toUpperCase().slice(0, 2),
          contatoNome: clampStr(cliContato, 80),
          telefone: clampStr(cliTelefone, 25),
          email: clampStr(cliEmail, 120),
        };
        await createRecord('clients', newClientId, uid, clientPayload);
        finalClient = {
          id: newClientId,
          ownerId: uid,
          ...clientPayload,
        };
        createdClient = true;
      }

      let finalColeta: Coleta | null = null;
      let createdColeta = false;

      if (coletaMode === 'link') {
        finalColeta =
          matchedColetas.find((c) => c.id === selectedColetaId) ?? null;
      } else if (coletaMode === 'create') {
        const newColetaId = generateDocId('COL');
        const solicitanteBase =
          finalClient?.razaoSocial ||
          cliRazao.trim() ||
          `Cliente NF-e ${parsed.numeroNfe}`;
        const rawEnd = (finalClient?.endereco || cliEndereco || '').trim();
        const safeEndereco = clampStr(
          rawEnd.length >= 4 ? rawEnd : 'Endereço a confirmar',
          200,
        );
        const safeCidadeUf = clampStr(
          finalClient
            ? `${finalClient.cidade} / ${finalClient.uf}`
            : cliCidade.trim()
              ? `${cliCidade.trim()} / ${cliUf}`
              : 'São Paulo / SP',
          90,
        );
        const coletaPayload = {
          numero: predictedColetaNumero,
          solicitante: clampStr(solicitanteBase, 140),
          solicitanteDoc: clampStr(finalClient?.documento || cliDoc, 20),
          contatoCliente: clampStr(
            finalClient?.telefone || finalClient?.whatsapp || cliTelefone,
            30,
          ),
          endereco: safeEndereco,
          cidadeUf: safeCidadeUf,
          destinatario: clampStr(defaultDestinatario, 140),
          destino: clampStr(defaultDestino, 90),
          dataColeta: clampStr(colData || todayISO(), 20),
          janela: clampStr(colJanela || '08:00 às 18:00', 40),
          volumes: clampNum(colVolumes || 1, 100000),
          pesoKg: clampNum(colPesoKg || 0, 500000),
          modal: colModal,
          chaveNfe: clampStr(keyToSave, 44),
          status: 'pendente' as const,
          observacoes: clampStr(colObs, 400),
        };
        await createRecord('coletas', newColetaId, uid, coletaPayload);
        await bumpWorkspaceCounter(uid, 'proximoColeta', nextColetaSeq + 1);
        finalColeta = {
          id: newColetaId,
          ownerId: uid,
          ...coletaPayload,
        };
        createdColeta = true;
      }

      await onConfirm({
        chaveNfe: keyToSave,
        client: finalClient,
        coleta: finalColeta,
        createdClient,
        createdColeta,
      });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Erro ao salvar cadastro/vínculo no banco de dados.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      title="Confirmar Vínculo da NF-e no CT-e / Minuta"
      subtitle="Confira os dados da nota fiscal lida, confirme o cliente e vincule ou gere o pedido de coleta."
      onClose={onClose}
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        {/* 1. Resumo da NF-e Lida */}
        <div className="p-3 bg-[#F4F8FD] border border-[#9BB0C6] rounded-[2px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <ScanBarcode className="w-5 h-5 text-[#F26522] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#1D3550]">
                {parsed.isChave44
                  ? `NF-e nº ${parsed.numeroNfe}${parsed.serie ? ` · Série ${parsed.serie}` : ''}${parsed.anoMes ? ` · Emissão ${parsed.anoMes}` : ''}${parsed.uf ? ` · UF ${parsed.uf}` : ''}`
                  : `Documento / NF-e: ${keyToSave}`}
              </div>
              {parsed.cnpjFormatted && (
                <div className="text-[11px] text-[#45607B] font-mono mt-0.5">
                  CNPJ Emitente: <strong className="text-[#0F172A]">{parsed.cnpjFormatted}</strong>
                </div>
              )}
              <div className="text-[10px] font-mono text-slate-600 break-all mt-0.5">
                Chave: {keyToSave}
              </div>
            </div>
          </div>
          <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-[2px] bg-[#1D3550] text-white shrink-0 self-start sm:self-center">
            {parsed.isChave44 ? 'Chave 44 dígitos' : 'Código Lido'}
          </span>
        </div>

        {/* 2. Cliente (Confirmar cadastrado OU Cadastrar inline) */}
        {matchedClient ? (
          <div className="p-3.5 bg-emerald-50 border border-emerald-400 rounded-[2px] space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Cliente cadastrado localizado! Confirme o vínculo com este CT-e:</span>
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={confirmClientLink}
                  onChange={(e) => setConfirmClientLink(e.target.checked)}
                />
                Vincular cliente
              </label>
            </div>
            <div className="bg-white border border-emerald-200 rounded-[2px] p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <div className="sm:col-span-2 flex items-center gap-1.5 font-bold text-[#111827]">
                <Building2 className="w-3.5 h-3.5 text-[#1D3550]" />
                {matchedClient.razaoSocial}
                {matchedClient.nomeFantasia && (
                  <span className="font-normal text-slate-600">
                    ({matchedClient.nomeFantasia})
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-600">CPF/CNPJ:</span>{' '}
                <span className="font-mono font-semibold text-[#0F172A]">
                  {matchedClient.documento}
                </span>
                {matchedClient.ie && (
                  <span className="ml-2 text-slate-600">
                    IE: <span className="font-mono">{matchedClient.ie}</span>
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-600">Localidade:</span>{' '}
                <span className="font-semibold text-[#0F172A]">
                  {matchedClient.cidade} / {matchedClient.uf}
                </span>
              </div>
              {matchedClient.endereco && (
                <div className="sm:col-span-2 text-[11px] text-slate-700">
                  <span className="text-slate-600">Endereço:</span> {matchedClient.endereco}
                  {matchedClient.bairro ? ` — ${matchedClient.bairro}` : ''}
                </div>
              )}
              {(matchedClient.contatoNome ||
                matchedClient.telefone ||
                matchedClient.whatsapp) && (
                <div className="sm:col-span-2 text-[11px] text-slate-700">
                  <span className="text-slate-600">Contato:</span>{' '}
                  {[
                    matchedClient.contatoNome,
                    matchedClient.telefone,
                    matchedClient.whatsapp,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>
          </div>
        ) : (
          <fieldset className="p-3.5 bg-[#FFFBEB] border border-[#F59E0B] rounded-[2px] space-y-3">
            <legend className="px-2 py-0.5 bg-[#FEF3C7] border border-[#F59E0B] rounded-[2px] text-[11px] font-bold text-[#92400E] flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              Cliente não cadastrado — Faça o cadastro para vincular
            </legend>
            <div className="flex items-start gap-2 text-[11px] text-[#92400E]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
              <span>
                {parsed.cnpjFormatted
                  ? `O CNPJ ${parsed.cnpjFormatted} ainda não consta no cadastro de clientes (#410). Use a consulta da Receita Federal ou preencha os campos abaixo.`
                  : 'Não identificamos um CNPJ cadastrado nesta leitura. Informe os dados do cliente para cadastrá-lo agora.'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <Field label="CNPJ / CPF" required>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      value={cliDoc}
                      onChange={(e) => setCliDoc(formatCpfOrCnpj(e.target.value))}
                      placeholder="00.000.000/0001-00"
                      className={`${inputCls} font-mono bg-white`}
                    />
                    <button
                      type="button"
                      disabled={loadingLookup}
                      onClick={() => void handleLookupCnpj()}
                      className={`${btnSecondaryCls} shrink-0`}
                      title="Consultar CNPJ na Receita Federal"
                    >
                      {loadingLookup ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      Receita
                    </button>
                  </div>
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="Inscrição Estadual (IE)">
                  <input
                    type="text"
                    maxLength={25}
                    value={cliIe}
                    onChange={(e) => setCliIe(e.target.value)}
                    placeholder="ISENTO ou número"
                    className={`${inputCls} font-mono bg-white`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field label="Tipo">
                  <select
                    value={cliTipo}
                    onChange={(e) => setCliTipo(e.target.value as Client['tipo'])}
                    className={`${inputCls} bg-white`}
                  >
                    <option value="remetente">Remetente</option>
                    <option value="destinatario">Destinatário</option>
                    <option value="pagador">Pagador</option>
                    <option value="agente">Agente</option>
                  </select>
                </Field>
              </div>
              <div className="sm:col-span-7">
                <Field label="Razão Social / Nome" required>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={cliRazao}
                    onChange={(e) => setCliRazao(e.target.value)}
                    placeholder="Nome empresarial completo"
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-5">
                <Field label="Nome Fantasia">
                  <input
                    type="text"
                    maxLength={100}
                    value={cliFantasia}
                    onChange={(e) => setCliFantasia(e.target.value)}
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="CEP">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={12}
                      value={cliCep}
                      onChange={(e) => setCliCep(e.target.value)}
                      placeholder="00000-000"
                      className={`${inputCls} font-mono bg-white`}
                    />
                    <button
                      type="button"
                      disabled={loadingLookup}
                      onClick={() => void handleLookupCep()}
                      className={`${btnSecondaryCls} shrink-0`}
                    >
                      CEP
                    </button>
                  </div>
                </Field>
              </div>
              <div className="sm:col-span-8">
                <Field label="Endereço">
                  <input
                    type="text"
                    maxLength={180}
                    value={cliEndereco}
                    onChange={(e) => setCliEndereco(e.target.value)}
                    placeholder="Rua, número e complemento"
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="Bairro">
                  <input
                    type="text"
                    maxLength={80}
                    value={cliBairro}
                    onChange={(e) => setCliBairro(e.target.value)}
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-6">
                <Field label="Cidade" required>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={cliCidade}
                    onChange={(e) => setCliCidade(e.target.value)}
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="UF">
                  <select
                    value={cliUf}
                    onChange={(e) => setCliUf(e.target.value)}
                    className={`${inputCls} bg-white`}
                  >
                    {UFS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="Contato">
                  <input
                    type="text"
                    maxLength={80}
                    value={cliContato}
                    onChange={(e) => setCliContato(e.target.value)}
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="Telefone">
                  <input
                    type="text"
                    maxLength={25}
                    value={cliTelefone}
                    onChange={(e) => setCliTelefone(e.target.value)}
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="E-mail">
                  <input
                    type="email"
                    maxLength={120}
                    value={cliEmail}
                    onChange={(e) => setCliEmail(e.target.value)}
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
            </div>
          </fieldset>
        )}

        {/* 3. Pedido de Coleta para Vínculo */}
        <fieldset
          className={`p-3.5 rounded-[2px] border space-y-3 ${
            matchedColetas.length > 0 && coletaMode === 'link'
              ? 'bg-[#F0F9FF] border-[#7DD3FC]'
              : coletaMode === 'create'
                ? 'bg-[#FFF7ED] border-[#FDBA74]'
                : 'bg-[#F8FAFC] border-[#CBD5E1]'
          }`}
        >
          <legend className="px-2 py-0.5 bg-white border border-[#CBD5E1] rounded-[2px] text-[11px] font-bold text-[#1D3550] flex items-center gap-1.5">
            {coletaMode === 'create' ? (
              <PackagePlus className="w-3.5 h-3.5 text-[#D95312]" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-[#1565C0]" />
            )}
            Pedido de Coleta (#382) para Vínculo
          </legend>

          {matchedColetas.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setColetaMode('link')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-[2px] border cursor-pointer ${
                  coletaMode === 'link'
                    ? 'bg-[#1D3550] text-white border-[#0F243B]'
                    : 'bg-white text-[#1E3B59] border-[#9BB0C6]'
                }`}
              >
                Vincular existente ({matchedColetas.length})
              </button>
              <button
                type="button"
                onClick={() => setColetaMode('create')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-[2px] border cursor-pointer ${
                  coletaMode === 'create'
                    ? 'bg-[#F26522] text-white border-[#D95312]'
                    : 'bg-white text-[#1E3B59] border-[#9BB0C6]'
                }`}
              >
                Gerar novo pedido
              </button>
              <button
                type="button"
                onClick={() => setColetaMode('skip')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-[2px] border cursor-pointer ${
                  coletaMode === 'skip'
                    ? 'bg-slate-700 text-white border-slate-900'
                    : 'bg-white text-[#1E3B59] border-[#9BB0C6]'
                }`}
              >
                Não vincular agora
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#9A3412]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#EA580C]" />
                <span>
                  Nenhum pedido de coleta encontrado para esta NF-e / cliente. Um pedido será{' '}
                  <strong>gerado automaticamente ({predictedColetaNumero})</strong> para vínculo.
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={coletaMode === 'skip'}
                  onChange={(e) => setColetaMode(e.target.checked ? 'skip' : 'create')}
                />
                Pular pedido
              </label>
            </div>
          )}

          {coletaMode === 'link' && matchedColetas.length > 0 && (
            <div className="space-y-1.5">
              {matchedColetas.map((c) => {
                const selected = selectedColetaId === c.id;
                return (
                  <label
                    key={c.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[2px] border cursor-pointer text-xs ${
                      selected
                        ? 'bg-white border-[#1565C0] ring-1 ring-[#1565C0]'
                        : 'bg-white/70 border-[#CBD5E1] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="radio"
                        name="coletaMatch"
                        checked={selected}
                        onChange={() => setSelectedColetaId(c.id)}
                      />
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-[#D95312] mr-2">
                          {c.numero}
                        </span>
                        <span className="font-semibold text-[#0F172A]">
                          {c.solicitante}
                        </span>
                        <div className="text-[11px] text-slate-600 truncate">
                          {c.cidadeUf}
                          {c.destino ? ` → ${c.destino}` : ''} · {c.volumes} vol ·{' '}
                          {formatKg(c.pesoKg)} · Status:{' '}
                          <span className="uppercase font-semibold">{c.status}</span>
                        </div>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          {coletaMode === 'create' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Field label="Nº previsto">
                <input
                  type="text"
                  readOnly
                  value={predictedColetaNumero}
                  className={`${inputCls} font-mono font-bold bg-slate-100 text-[#D95312]`}
                />
              </Field>
              <Field label="Data da coleta" required>
                <input
                  type="date"
                  required
                  value={colData}
                  onChange={(e) => setColData(e.target.value)}
                  className={`${inputCls} bg-white`}
                />
              </Field>
              <Field label="Janela / Horário">
                <input
                  type="text"
                  maxLength={40}
                  value={colJanela}
                  onChange={(e) => setColJanela(e.target.value)}
                  className={`${inputCls} bg-white`}
                />
              </Field>
              <Field label="Modal">
                <select
                  value={colModal}
                  onChange={(e) => setColModal(e.target.value as ModalType)}
                  className={`${inputCls} bg-white`}
                >
                  <option value="rodoviario">Rodoviário</option>
                  <option value="aereo">Aéreo</option>
                </select>
              </Field>
              <Field label="Volumes">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={colVolumes}
                  onChange={(e) => setColVolumes(e.target.value)}
                  className={`${inputCls} font-mono bg-white`}
                />
              </Field>
              <Field label="Peso (kg)">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={colPesoKg}
                  onChange={(e) => setColPesoKg(e.target.value)}
                  className={`${inputCls} font-mono bg-white`}
                />
              </Field>
              <div className="col-span-2">
                <Field label="Observação do pedido">
                  <input
                    type="text"
                    maxLength={400}
                    value={colObs}
                    onChange={(e) => setColObs(e.target.value)}
                    className={`${inputCls} bg-white`}
                  />
                </Field>
              </div>
            </div>
          )}
        </fieldset>

        {formError && (
          <div className="px-3 py-2 bg-red-50 border border-red-300 rounded-[2px] text-xs font-semibold text-red-800">
            {formError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className={btnSecondaryCls}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`${btnPrimaryCls} px-4`}
          >
            {submitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Salvando e vinculando...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                {!matchedClient && coletaMode === 'create'
                  ? 'Cadastrar Cliente, Gerar Coleta e Vincular'
                  : !matchedClient
                    ? 'Cadastrar Cliente e Vincular'
                    : coletaMode === 'create'
                      ? 'Gerar Coleta e Vincular'
                      : 'Confirmar e Vincular no CT-e'}
              </>
            )}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
