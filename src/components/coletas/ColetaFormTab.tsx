import React, { useState } from 'react';
import { Barcode, Copy, Loader2, MoreHorizontal, Search, X } from 'lucide-react';
import { Client, Driver, Manifesto, Minuta, Vehicle } from '../../lib/types';
import {
  formatCpfOrCnpj,
  lookupCep,
  lookupPartyByDocument,
  parseNfeBarcode,
} from '../../lib/tmsUtils';
import {
  ColetaFormState,
  NEGOCIACAO_OPTIONS,
  OPERACAO_OPTIONS,
  PARTICIPANTE_TIPOS,
  SERVICOS_OPTIONS,
  SUBTIPO_VEICULO_OPTIONS,
  TIPO_VEICULO_OPTIONS,
  TOMADOR_OPTIONS,
  xpClearBtnCls,
  xpGroupBoxCls,
  xpInputCls,
  xpLabelCls,
  xpLegendCls,
  xpMiniBtnCls,
  xpReadonlyCls,
  xpSelectCls,
  xpTextareaCls,
} from './coletaDesktopHelpers';
import { ColetaClientLookupModal, PickedParty } from './ColetaClientLookupModal';

type LookupTarget =
  | 'contato'
  | 'remetente'
  | 'coleta'
  | 'entrega'
  | 'participante'
  | null;

export function ColetaFormTab({
  form,
  onChange,
  isEditing,
  isTerminalLocked,
  branchOptions,
  clients,
  drivers,
  vehicles,
  linkedManifesto,
  linkedMinuta,
  saving,
  onSave,
  onCopyAsNew,
  onConvertToCte,
  onCancel,
  onNotify,
  cancelLockReason,
}: {
  form: ColetaFormState;
  onChange: (patch: Partial<ColetaFormState>) => void;
  isEditing: boolean;
  isTerminalLocked: boolean;
  branchOptions: string[];
  clients: Client[];
  drivers: Driver[];
  vehicles: Vehicle[];
  linkedManifesto: Manifesto | null;
  linkedMinuta: Minuta | null;
  saving: boolean;
  onSave: () => void;
  onCopyAsNew?: () => void;
  onConvertToCte?: () => void;
  onCancel: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  cancelLockReason?: string;
}) {
  const [lookupTarget, setLookupTarget] = useState<LookupTarget>(null);
  const [participanteTab, setParticipanteTab] = useState<0 | 1 | 2>(0);
  const [loadingCep, setLoadingCep] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState<'rem' | 'dest' | null>(null);

  const dis = isTerminalLocked;

  const handleApplyParty = (target: LookupTarget, party: PickedParty) => {
    if (target === 'contato') {
      const digits = party.telefone.replace(/\D/g, '');
      onChange({
        contatoNome: party.nome,
        contatoEmail: party.email || form.contatoEmail,
        ddd: digits.length >= 10 ? digits.slice(0, 2) : form.ddd,
        telefone: digits.length >= 10 ? digits.slice(2) : party.telefone || form.telefone,
        solicitante: form.solicitante || party.nome,
        solicitanteDoc: form.solicitanteDoc || party.documento,
      });
    } else if (target === 'remetente' || target === 'coleta') {
      onChange({
        solicitante: party.nome,
        solicitanteDoc: party.documento,
        endereco: party.endereco || form.endereco,
        cidadeUf: party.cidadeUf || form.cidadeUf,
        cep: party.cep || form.cep,
        contatoEmail: form.contatoEmail || party.email,
        rota:
          (party.cidadeUf || form.cidadeUf) && form.destino
            ? `${party.cidadeUf || form.cidadeUf} → ${form.destino}`
            : form.rota,
      });
    } else if (target === 'entrega') {
      onChange({
        destinatario: party.nome,
        destinatarioDoc: party.documento,
        destinatarioEndereco: party.endereco || form.destinatarioEndereco,
        destino: party.cidadeUf || form.destino,
        rota:
          form.cidadeUf && (party.cidadeUf || form.destino)
            ? `${form.cidadeUf} → ${party.cidadeUf || form.destino}`
            : form.rota,
      });
    } else if (target === 'participante') {
      onChange({
        participanteNome: party.nome,
        participanteEndereco: [party.endereco, party.cidadeUf].filter(Boolean).join(' - '),
      });
    }
  };

  const handleLookupCepClick = async () => {
    if (!form.cep.replace(/\D/g, '')) {
      setLookupTarget('coleta');
      return;
    }
    setLoadingCep(true);
    try {
      const res = await lookupCep(form.cep);
      onChange({
        cep: res.cep,
        endereco: res.endereco || form.endereco,
        cidadeUf: res.cidade && res.uf ? `${res.cidade} / ${res.uf}` : form.cidadeUf,
      });
      onNotify('Endereço preenchido automaticamente pelo CEP.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CEP não localizado.', 'error');
    } finally {
      setLoadingCep(false);
    }
  };

  const handleLookupDoc = async (who: 'rem' | 'dest') => {
    const raw = who === 'rem' ? form.solicitanteDoc : form.destinatarioDoc;
    const digits = raw.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 14) {
      onNotify('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).', 'error');
      return;
    }
    setLoadingDoc(who);
    try {
      const res = await lookupPartyByDocument(digits, clients);
      if (who === 'rem') {
        onChange({
          solicitanteDoc: res.documento,
          solicitante: res.nome || form.solicitante,
          endereco: res.endereco || form.endereco,
          cidadeUf: res.cidadeUf || form.cidadeUf,
          cep: res.cep || form.cep,
        });
      } else {
        onChange({
          destinatarioDoc: res.documento,
          destinatario: res.nome || form.destinatario,
          destinatarioEndereco: res.endereco || form.destinatarioEndereco,
          destino: res.cidadeUf || form.destino,
        });
      }
      onNotify(
        `${who === 'rem' ? 'Remetente' : 'Destinatário'} preenchido: ${res.nome}`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Documento não localizado.', 'error');
    } finally {
      setLoadingDoc(null);
    }
  };

  const handleNfeChange = (val: string) => {
    onChange({ chaveNfe: val });
    const parsed = parseNfeBarcode(val);
    const cnpjDigits = parsed.cnpjDigits;
    if (parsed.isChave44 && cnpjDigits) {
      onChange({
        chaveNfe: val,
        solicitanteDoc: formatCpfOrCnpj(cnpjDigits),
      });
      void (async () => {
        try {
          const res = await lookupPartyByDocument(cnpjDigits, clients);
          const patch: Partial<ColetaFormState> = {
            solicitanteDoc: res.documento,
            solicitante: res.nome,
          };
          if (res.endereco) patch.endereco = res.endereco;
          if (res.cidadeUf) patch.cidadeUf = res.cidadeUf;
          if (res.cep) patch.cep = res.cep;
          onChange(patch);
          onNotify(`NF-e ${parsed.numeroNfe} lida! Remetente: ${res.nome}`);
        } catch {
          // silently keep CNPJ filled
        }
      })();
    }
  };

  const localColetaSummary = [
    form.endereco,
    form.cidadeUf ? `— ${form.cidadeUf}` : '',
    form.cep ? `(CEP: ${form.cep})` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const localEntregaSummary = [
    form.destinatarioDoc ? `CPF/CNPJ: ${form.destinatarioDoc}` : '',
    form.destinatarioEndereco,
    form.destino ? `— ${form.destino}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const statusTextValue =
    form.status === 'pendente'
      ? form.motoristaNome || form.veiculoPlaca
        ? 'Pendente'
        : 'Em Elaboração'
      : form.status === 'agendada'
        ? 'Ag. Distribuição'
        : form.status === 'em_rota'
          ? 'Em Trânsito'
          : form.status === 'coletada'
            ? 'Concluído'
            : 'Cancelado';

  return (
    <div className="p-2.5 space-y-2 text-[11px] bg-[#DCE8F5]">
      {isTerminalLocked && (
        <div className="bg-[#FFF8DC] border border-[#D4B44A] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[#5C4400]">
          <span className="font-semibold">
            Esta coleta está com status <strong>{statusTextValue}</strong> e está bloqueada para alteração.
          </span>
          {onCopyAsNew && (
            <button
              type="button"
              onClick={onCopyAsNew}
              className="h-[22px] px-2.5 rounded-[2px] border border-[#2D5580] bg-gradient-to-b from-[#4C8CC9] to-[#2B68A6] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copiar p/ Novo Pedido
            </button>
          )}
        </div>
      )}

      {/* Faixa Superior */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 items-end">
        <div className="col-span-2 sm:col-span-1">
          <label className={xpLabelCls}>Filial de Inclusão:</label>
          <select
            disabled={dis}
            value={form.filialInclusao}
            onChange={(e) => onChange({ filialInclusao: e.target.value })}
            className={xpSelectCls}
          >
            {branchOptions.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={xpLabelCls}>Número de Pedido de Coleta:</label>
          <input
            type="text"
            readOnly
            value={form.numero || '(Automático)'}
            className={`${xpReadonlyCls} font-mono font-bold text-[#1565C0]`}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Número do ACT:</label>
          <input
            type="text"
            maxLength={30}
            disabled={dis}
            value={form.numeroAct}
            onChange={(e) => onChange({ numeroAct: e.target.value })}
            className={`${xpInputCls} font-mono`}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Série ACT:</label>
          <input
            type="text"
            maxLength={16}
            disabled={dis}
            value={form.serieAct}
            onChange={(e) => onChange({ serieAct: e.target.value })}
            className={`${xpInputCls} font-mono`}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Status:</label>
          <select
            disabled={dis}
            value={form.status}
            onChange={(e) => onChange({ status: e.target.value as ColetaFormState['status'] })}
            className={`${xpSelectCls} font-semibold`}
          >
            <option value="pendente">Em Elaboração / Pendente</option>
            <option value="agendada">Ag. Distribuição</option>
            <option value="em_rota">Em Trânsito</option>
            <option value="coletada">Concluído (Coletada)</option>
            <option
              value="cancelada"
              disabled={Boolean(cancelLockReason) && form.status !== 'cancelada'}
            >
              {cancelLockReason && form.status !== 'cancelada'
                ? 'Cancelado (bloqueado)'
                : 'Cancelado'}
            </option>
          </select>
        </div>
        <div>
          <label className={xpLabelCls}>Data de Conclusão:</label>
          <input
            type="datetime-local"
            disabled={dis}
            value={form.dataConclusao}
            onChange={(e) => onChange({ dataConclusao: e.target.value })}
            className={`${xpInputCls} font-mono text-[10px]`}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Viagem atual:</label>
          <input
            type="text"
            readOnly
            value={linkedManifesto ? `${linkedManifesto.numero} (${linkedManifesto.veiculoPlaca})` : ''}
            placeholder="—"
            className={`${xpReadonlyCls} font-mono font-semibold text-[#1565C0]`}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Rota:</label>
          <input
            type="text"
            maxLength={120}
            disabled={dis}
            value={form.rota}
            onChange={(e) => onChange({ rota: e.target.value })}
            placeholder="Origem → Destino"
            className={xpInputCls}
          />
        </div>
      </div>

      {/* Group Box: Responsável pela Coleta */}
      <fieldset className={xpGroupBoxCls}>
        <legend className={xpLegendCls}>Responsável pela Coleta</legend>
        <div className="grid grid-cols-12 gap-1.5 items-end">
          <div className="col-span-2 sm:col-span-1">
            <label className={xpLabelCls}>DDD:</label>
            <input
              type="text"
              maxLength={4}
              disabled={dis}
              value={form.ddd}
              onChange={(e) => onChange({ ddd: e.target.value.replace(/\D/g, '') })}
              placeholder="22"
              className={`${xpInputCls} font-mono text-center`}
            />
          </div>
          <div className="col-span-4 sm:col-span-1">
            <label className={xpLabelCls}>Telefone:</label>
            <input
              type="text"
              maxLength={15}
              disabled={dis}
              value={form.telefone}
              onChange={(e) => onChange({ telefone: e.target.value })}
              placeholder="99999-9999"
              className={`${xpInputCls} font-mono`}
            />
          </div>
          <div className="col-span-6 sm:col-span-4">
            <label className={xpLabelCls}>Contato:</label>
            <div className="flex gap-0.5">
              <input
                type="text"
                maxLength={80}
                disabled={dis}
                value={form.contatoNome}
                onChange={(e) => onChange({ contatoNome: e.target.value })}
                className={xpInputCls}
              />
              <button
                type="button"
                disabled={dis}
                onClick={() => setLookupTarget('contato')}
                className={xpMiniBtnCls}
                title="Pesquisar contato no cadastro de clientes"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={dis}
                onClick={() => onChange({ contatoNome: '' })}
                className={xpClearBtnCls}
                title="Limpar contato"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
          <div className="col-span-6 sm:col-span-2">
            <label className={xpLabelCls}>Complemento do Contato:</label>
            <input
              type="text"
              maxLength={100}
              disabled={dis}
              value={form.contatoComplemento}
              onChange={(e) => onChange({ contatoComplemento: e.target.value })}
              className={xpInputCls}
            />
          </div>
          <div className="col-span-6 sm:col-span-2">
            <label className={xpLabelCls}>Email do Contato:</label>
            <input
              type="email"
              maxLength={120}
              disabled={dis}
              value={form.contatoEmail}
              onChange={(e) => onChange({ contatoEmail: e.target.value })}
              className={xpInputCls}
            />
          </div>
          <div className="col-span-12 sm:col-span-2">
            <label className={xpLabelCls}>Serviço:</label>
            <select
              disabled={dis}
              value={form.servico}
              onChange={(e) => onChange({ servico: e.target.value })}
              className={xpSelectCls}
            >
              {SERVICOS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-1.5 items-end mt-1.5">
          <div className="col-span-12 sm:col-span-4">
            <label className={xpLabelCls}>Cliente:</label>
            <input
              type="text"
              readOnly
              value={form.solicitante}
              placeholder="Preenchido pelo Remetente"
              className={xpReadonlyCls}
            />
          </div>
          <div className="col-span-6 sm:col-span-2">
            <label className={xpLabelCls}>Participante:</label>
            <div className="flex gap-0.5">
              <select
                disabled={dis}
                value={form.participanteTipo}
                onChange={(e) => onChange({ participanteTipo: e.target.value })}
                className={xpSelectCls}
              >
                <option value="">Selecione...</option>
                {PARTICIPANTE_TIPOS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={dis}
                onClick={() => onChange({ participanteTipo: '' })}
                className={xpClearBtnCls}
                title="Limpar tipo"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
          <div className="col-span-12 sm:col-span-4 flex flex-wrap items-center gap-x-3 gap-y-1 pb-0.5">
            <label className="inline-flex items-center gap-1 cursor-pointer text-[#142840] whitespace-nowrap">
              <input
                type="checkbox"
                disabled
                checked={Boolean(form.origemCotacaoNumero)}
                className="accent-[#2B68A6]"
              />
              Gerado por Cotação
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer text-[#142840] whitespace-nowrap">
              <input
                type="checkbox"
                disabled={dis}
                checked={form.cartaCorrecao}
                onChange={(e) => onChange({ cartaCorrecao: e.target.checked })}
                className="accent-[#2B68A6]"
              />
              Carta de Correção
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer text-[#142840] whitespace-nowrap">
              <input
                type="checkbox"
                disabled={dis}
                checked={form.concluidoRadio}
                onChange={(e) => onChange({ concluidoRadio: e.target.checked })}
                className="accent-[#2B68A6]"
              />
              Concluído pelo Rádio
            </label>
          </div>
          <div className="col-span-6 sm:col-span-2">
            <label className={xpLabelCls}>Pedido:</label>
            <input
              type="text"
              maxLength={40}
              disabled={dis}
              value={form.pedidoRef}
              onChange={(e) => onChange({ pedidoRef: e.target.value })}
              className={`${xpInputCls} font-mono`}
            />
          </div>
        </div>
      </fieldset>

      {/* Remetente (full width) */}
      <div className="px-0.5">
        <label className={xpLabelCls}>Remetente: <span className="text-red-700 font-bold">*</span></label>
        <div className="flex gap-0.5 max-w-2xl">
          <input
            type="text"
            maxLength={140}
            list="coleta-clients-dl"
            disabled={dis}
            value={form.solicitante}
            onChange={(e) => onChange({ solicitante: e.target.value })}
            placeholder="Informe a razão social ou clique em ... para pesquisar"
            className={xpInputCls}
          />
          <button
            type="button"
            disabled={dis}
            onClick={() => setLookupTarget('remetente')}
            className={xpMiniBtnCls}
            title="Buscar remetente no cadastro de clientes (#410)"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={dis}
            onClick={() => onChange({ solicitante: '', solicitanteDoc: '' })}
            className={xpClearBtnCls}
            title="Limpar remetente"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Dois painéis: Local de Coleta / Expedidor | Local de Entrega / Recebedor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        <fieldset className={xpGroupBoxCls}>
          <legend className={xpLegendCls}>Local de Coleta / Expedidor</legend>
          <div className="space-y-1.5">
            <div>
              <label className={xpLabelCls}>Cliente / Endereço: <span className="text-red-700 font-bold">*</span></label>
              <div className="flex gap-0.5">
                <input
                  type="text"
                  maxLength={200}
                  disabled={dis}
                  value={form.endereco}
                  onChange={(e) => onChange({ endereco: e.target.value })}
                  placeholder="Rua, número, bairro, doca/portaria"
                  className={xpInputCls}
                />
                <button
                  type="button"
                  disabled={dis}
                  onClick={() => setLookupTarget('coleta')}
                  className={xpMiniBtnCls}
                  title="Selecionar cliente/endereço de coleta"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={dis}
                  onClick={() => onChange({ endereco: '' })}
                  className={xpClearBtnCls}
                  title="Limpar endereço"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="relative">
              <textarea
                rows={3}
                readOnly
                value={localColetaSummary}
                placeholder="Endereço completo da coleta..."
                className={`${xpTextareaCls} bg-[#F5F9FE] pr-7`}
              />
              <button
                type="button"
                disabled={dis || loadingCep}
                onClick={() => void handleLookupCepClick()}
                className={`${xpMiniBtnCls} absolute top-1 right-1 h-[18px] w-[20px]`}
                title="Pesquisar endereço pelo CEP ou cliente"
              >
                {loadingCep ? <Loader2 className="w-3 h-3 animate-spin" /> : <MoreHorizontal className="w-3 h-3" />}
              </button>
            </div>

            <div className="max-w-xs">
              <label className={xpLabelCls}>Contato no Local de Coleta:</label>
              <input
                type="text"
                maxLength={100}
                disabled={dis}
                value={form.contatoLocalColeta}
                onChange={(e) => onChange({ contatoLocalColeta: e.target.value })}
                className={xpInputCls}
              />
            </div>

            <div className="grid grid-cols-12 gap-1.5 items-end">
              <div className="col-span-5 sm:col-span-4">
                <label className={xpLabelCls}>Filial de Coleta:</label>
                <div className="flex gap-0.5">
                  <select
                    disabled={dis}
                    value={form.filialColeta}
                    onChange={(e) => onChange({ filialColeta: e.target.value })}
                    className={xpSelectCls}
                  >
                    <option value="">—</option>
                    {branchOptions.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={dis}
                    onClick={() => onChange({ filialColeta: '' })}
                    className={xpClearBtnCls}
                    title="Limpar filial"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="col-span-7 sm:col-span-3 pb-0.5">
                <label className="inline-flex items-center gap-1 cursor-pointer text-[#142840]">
                  <input
                    type="checkbox"
                    disabled={dis}
                    checked={form.redespachador}
                    onChange={(e) => onChange({ redespachador: e.target.checked })}
                    className="accent-[#2B68A6]"
                  />
                  Redespachador
                </label>
              </div>
              <div className="col-span-12 sm:col-span-5">
                <label className={xpLabelCls}>Redespachador:</label>
                <input
                  type="text"
                  maxLength={120}
                  disabled={dis || !form.redespachador}
                  value={form.redespachadorNome}
                  onChange={(e) => onChange({ redespachadorNome: e.target.value })}
                  className={xpInputCls}
                />
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset className={xpGroupBoxCls}>
          <legend className={xpLegendCls}>Local de Entrega / Recebedor</legend>
          <div className="space-y-1.5">
            <div>
              <label className={xpLabelCls}>Cliente:</label>
              <div className="flex gap-0.5">
                <input
                  type="text"
                  maxLength={140}
                  list="coleta-clients-dl"
                  disabled={dis}
                  value={form.destinatario}
                  onChange={(e) => onChange({ destinatario: e.target.value })}
                  placeholder="Destinatário / Recebedor da entrega"
                  className={xpInputCls}
                />
                <button
                  type="button"
                  disabled={dis}
                  onClick={() => setLookupTarget('entrega')}
                  className={xpMiniBtnCls}
                  title="Pesquisar destinatário no cadastro (#410)"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={dis}
                  onClick={() =>
                    onChange({
                      destinatario: '',
                      destinatarioDoc: '',
                      destinatarioEndereco: '',
                      destino: '',
                    })
                  }
                  className={xpClearBtnCls}
                  title="Limpar destinatário"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="relative">
              <textarea
                rows={4}
                readOnly
                value={localEntregaSummary}
                placeholder="Endereço de entrega e documento do destinatário..."
                className={`${xpTextareaCls} bg-[#F5F9FE] pr-7`}
              />
              <button
                type="button"
                disabled={dis}
                onClick={() => setLookupTarget('entrega')}
                className={`${xpMiniBtnCls} absolute top-1 right-1 h-[18px] w-[20px]`}
                title="Selecionar endereço de entrega"
              >
                <MoreHorizontal className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div>
                <label className={xpLabelCls}>Endereço de entrega:</label>
                <input
                  type="text"
                  maxLength={200}
                  disabled={dis}
                  value={form.destinatarioEndereco}
                  onChange={(e) => onChange({ destinatarioEndereco: e.target.value })}
                  placeholder="Rua, número, bairro"
                  className={xpInputCls}
                />
              </div>
              <div>
                <label className={xpLabelCls}>Cidade / UF Destino:</label>
                <input
                  type="text"
                  maxLength={90}
                  disabled={dis}
                  value={form.destino}
                  onChange={(e) => onChange({ destino: e.target.value })}
                  placeholder="Ex: Curitiba / PR"
                  className={xpInputCls}
                />
              </div>
            </div>
          </div>
        </fieldset>
      </div>

      {/* Group Box: Participantes com 3 sub-abas */}
      <fieldset className={xpGroupBoxCls}>
        <legend className={xpLegendCls}>Participantes</legend>
        <div className="flex items-end gap-0.5 mb-[-1px] relative z-10">
          {([0, 1, 2] as const).map((idx) => {
            const active = participanteTab === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setParticipanteTab(idx)}
                className={`px-2.5 py-0.5 text-[11px] rounded-t-[2px] border border-b-0 cursor-pointer ${
                  active
                    ? 'bg-[#EEF5FC] border-[#8FA9C7] border-t-2 border-t-[#F2B233] font-bold text-[#0F2440]'
                    : 'bg-[#CBDDEE] border-[#9CB6D1] text-[#334E68] hover:bg-[#DAE8F6]'
                }`}
              >
                Participante{idx > 0 ? ` ${idx + 1}` : ''}
              </button>
            );
          })}
        </div>
        <div className="border border-[#8FA9C7] bg-[#EEF5FC] p-2 space-y-1.5">
          {participanteTab === 0 ? (
            <>
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-12 sm:col-span-7">
                  <label className={xpLabelCls}>Cliente Participante:</label>
                  <div className="flex gap-0.5">
                    <input
                      type="text"
                      maxLength={140}
                      list="coleta-clients-dl"
                      disabled={dis}
                      value={form.participanteNome}
                      onChange={(e) => onChange({ participanteNome: e.target.value })}
                      className={xpInputCls}
                    />
                    <button
                      type="button"
                      disabled={dis}
                      onClick={() => setLookupTarget('participante')}
                      className={xpMiniBtnCls}
                      title="Buscar participante"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={dis}
                      onClick={() => onChange({ participanteNome: '', participanteEndereco: '' })}
                      className={xpClearBtnCls}
                      title="Limpar participante"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="col-span-12 sm:col-span-5">
                  <label className={xpLabelCls}>Participante:</label>
                  <div className="flex gap-0.5">
                    <select
                      disabled={dis}
                      value={form.participanteTipo}
                      onChange={(e) => onChange({ participanteTipo: e.target.value })}
                      className={xpSelectCls}
                    >
                      <option value="">Selecione...</option>
                      {PARTICIPANTE_TIPOS.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={dis}
                      onClick={() => onChange({ participanteTipo: '' })}
                      className={xpClearBtnCls}
                      title="Limpar tipo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="max-w-xl">
                <label className={xpLabelCls}>Endereço:</label>
                <input
                  type="text"
                  maxLength={200}
                  disabled={dis}
                  value={form.participanteEndereco}
                  onChange={(e) => onChange({ participanteEndereco: e.target.value })}
                  className={xpInputCls}
                />
              </div>
            </>
          ) : (
            <div className="text-[11px] text-[#334E68] py-2">
              {participanteTab === 1 ? (
                <span>
                  Remetente principal: <strong>{form.solicitante || 'Não informado'}</strong>{' '}
                  {form.solicitanteDoc ? `(${form.solicitanteDoc})` : ''} · {form.cidadeUf || '—'}
                </span>
              ) : (
                <span>
                  Destinatário / Recebedor: <strong>{form.destinatario || 'Não informado'}</strong>{' '}
                  {form.destinatarioDoc ? `(${form.destinatarioDoc})` : ''} · {form.destino || '—'}
                </span>
              )}
            </div>
          )}
        </div>
      </fieldset>

      {/* Faixa Inferior: Tomador, Negociação, Operação, Datas, Veículo */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5 items-end px-0.5">
        <div>
          <label className={xpLabelCls}>Tomador do Serviço:</label>
          <select
            disabled={dis}
            value={form.tomadorServico}
            onChange={(e) => onChange({ tomadorServico: e.target.value })}
            className={xpSelectCls}
          >
            {TOMADOR_OPTIONS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={xpLabelCls}>Negociação:</label>
          <select
            disabled={dis}
            value={form.negociacao}
            onChange={(e) => onChange({ negociacao: e.target.value })}
            className={xpSelectCls}
          >
            {NEGOCIACAO_OPTIONS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={xpLabelCls}>Operação:</label>
          <div className="flex gap-0.5">
            <select
              disabled={dis}
              value={form.operacao}
              onChange={(e) => onChange({ operacao: e.target.value })}
              className={xpSelectCls}
            >
              <option value="">Selecione...</option>
              {OPERACAO_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={dis}
              onClick={() => onChange({ operacao: '' })}
              className={xpClearBtnCls}
              title="Limpar operação"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div>
          <label className={xpLabelCls}>Data de Solicitação:</label>
          <input
            type="datetime-local"
            disabled={dis}
            value={form.dataSolicitacao}
            onChange={(e) => onChange({ dataSolicitacao: e.target.value })}
            className={`${xpInputCls} font-mono text-[10px]`}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Coletar a partir de: <span className="text-red-700 font-bold">*</span></label>
          <input
            type="date"
            disabled={dis}
            value={form.dataColeta}
            onChange={(e) => onChange({ dataColeta: e.target.value })}
            className={`${xpInputCls} font-mono text-[10px]`}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Até:</label>
          <input
            type="datetime-local"
            disabled={dis}
            value={form.coletarAte}
            onChange={(e) => onChange({ coletarAte: e.target.value })}
            className={`${xpInputCls} font-mono text-[10px]`}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Previsão de Entrega:</label>
          <div className="flex gap-0.5">
            <input
              type="datetime-local"
              disabled={dis}
              value={form.previsaoEntrega}
              onChange={(e) => onChange({ previsaoEntrega: e.target.value })}
              className={`${xpInputCls} font-mono text-[10px]`}
            />
            <button
              type="button"
              disabled={dis}
              onClick={() => onChange({ previsaoEntrega: '' })}
              className={xpClearBtnCls}
              title="Limpar previsão"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-end px-0.5">
        <div className="sm:col-span-3">
          <label className={xpLabelCls}>Tipo de Veículo:</label>
          <div className="flex gap-0.5">
            <select
              disabled={dis}
              value={form.tipoVeiculo}
              onChange={(e) => onChange({ tipoVeiculo: e.target.value })}
              className={xpSelectCls}
            >
              <option value="">Selecione...</option>
              {TIPO_VEICULO_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={dis}
              onClick={() => onChange({ tipoVeiculo: '' })}
              className={xpClearBtnCls}
              title="Limpar tipo"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="sm:col-span-3">
          <label className={xpLabelCls}>Subtipo de Veículo:</label>
          <div className="flex gap-0.5">
            <select
              disabled={dis}
              value={form.subtipoVeiculo}
              onChange={(e) => onChange({ subtipoVeiculo: e.target.value })}
              className={xpSelectCls}
            >
              <option value="">Selecione...</option>
              {SUBTIPO_VEICULO_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={dis}
              onClick={() => onChange({ subtipoVeiculo: '' })}
              className={xpClearBtnCls}
              title="Limpar subtipo"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="sm:col-span-6 flex flex-wrap items-center gap-x-4 gap-y-1 pb-0.5">
          <label className="inline-flex items-center gap-1 cursor-pointer text-[#142840]">
            <input
              type="checkbox"
              disabled={dis}
              checked={form.cargaPaletizada}
              onChange={(e) => onChange({ cargaPaletizada: e.target.checked })}
              className="accent-[#2B68A6]"
            />
            Carga Paletizada
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer text-[#142840]">
            <input
              type="checkbox"
              disabled={dis}
              checked={form.fobDirigido}
              onChange={(e) => onChange({ fobDirigido: e.target.checked })}
              className="accent-[#2B68A6]"
            />
            FOB dirigido
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer text-[#142840]">
            <input
              type="checkbox"
              disabled={dis}
              checked={form.utilizadoCalendario}
              onChange={(e) => onChange({ utilizadoCalendario: e.target.checked })}
              className="accent-[#2B68A6]"
            />
            Utilizado Calendário de Coleta
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer text-[#142840]">
            <input
              type="checkbox"
              disabled={dis}
              checked={form.clienteEpp}
              onChange={(e) => onChange({ clienteEpp: e.target.checked })}
              className="accent-[#2B68A6]"
            />
            Cliente EPP
          </label>
        </div>
      </div>

      {/* Dados da Carga, Documentos Fiscais & Despacho (integração com #001, #129, #131 e #700) */}
      <fieldset className={xpGroupBoxCls}>
        <legend className={xpLegendCls}>Dados da Carga, NF-e, Documentos &amp; Despacho</legend>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 items-end">
          <div className="col-span-2">
            <label className={xpLabelCls}>CPF/CNPJ Remetente:</label>
            <div className="flex gap-0.5">
              <input
                type="text"
                maxLength={18}
                disabled={dis}
                value={form.solicitanteDoc}
                onChange={(e) => onChange({ solicitanteDoc: formatCpfOrCnpj(e.target.value) })}
                placeholder="CPF ou CNPJ"
                className={`${xpInputCls} font-mono`}
              />
              <button
                type="button"
                disabled={dis || loadingDoc === 'rem'}
                onClick={() => void handleLookupDoc('rem')}
                className={xpMiniBtnCls}
                title="Buscar remetente por CPF/CNPJ"
              >
                {loadingDoc === 'rem' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
              </button>
            </div>
          </div>
          <div>
            <label className={xpLabelCls}>CEP Coleta:</label>
            <div className="flex gap-0.5">
              <input
                type="text"
                maxLength={9}
                disabled={dis}
                value={form.cep}
                onChange={(e) => onChange({ cep: e.target.value })}
                placeholder="00000-000"
                className={`${xpInputCls} font-mono`}
              />
              <button
                type="button"
                disabled={dis || loadingCep}
                onClick={() => void handleLookupCepClick()}
                className={xpMiniBtnCls}
                title="Buscar endereço pelo CEP"
              >
                {loadingCep ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
              </button>
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={xpLabelCls}>Cidade/UF Origem: <span className="text-red-700 font-bold">*</span></label>
            <input
              type="text"
              maxLength={90}
              disabled={dis}
              value={form.cidadeUf}
              onChange={(e) => onChange({ cidadeUf: e.target.value })}
              className={xpInputCls}
            />
          </div>
          <div className="col-span-2">
            <label className={xpLabelCls}>CPF/CNPJ Destinatário:</label>
            <div className="flex gap-0.5">
              <input
                type="text"
                maxLength={18}
                disabled={dis}
                value={form.destinatarioDoc}
                onChange={(e) => onChange({ destinatarioDoc: formatCpfOrCnpj(e.target.value) })}
                placeholder="CPF ou CNPJ"
                className={`${xpInputCls} font-mono`}
              />
              <button
                type="button"
                disabled={dis || loadingDoc === 'dest'}
                onClick={() => void handleLookupDoc('dest')}
                className={xpMiniBtnCls}
                title="Buscar destinatário por CPF/CNPJ"
              >
                {loadingDoc === 'dest' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
              </button>
            </div>
          </div>
          <div className="col-span-2">
            <label className={xpLabelCls}>Chave / Nº NF-e (lê código de barras):</label>
            <div className="relative">
              <Barcode className="w-3.5 h-3.5 text-[#F26522] absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                maxLength={44}
                disabled={dis}
                value={form.chaveNfe}
                onChange={(e) => handleNfeChange(e.target.value)}
                placeholder="Bipe chave 44 dígitos ou nº NF-e"
                className={`${xpInputCls} pl-6 font-mono`}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 items-end mt-1.5">
          <div>
            <label className={xpLabelCls}>Volumes:</label>
            <input
              type="number"
              min={1}
              disabled={dis}
              value={form.volumes}
              onChange={(e) => onChange({ volumes: e.target.value })}
              className={`${xpInputCls} font-mono text-right`}
            />
          </div>
          <div>
            <label className={xpLabelCls}>Peso (kg):</label>
            <input
              type="number"
              min={0}
              step={0.1}
              disabled={dis}
              value={form.pesoKg}
              onChange={(e) => onChange({ pesoKg: e.target.value })}
              className={`${xpInputCls} font-mono text-right`}
            />
          </div>
          <div>
            <label className={xpLabelCls}>Cubagem (m³):</label>
            <input
              type="number"
              min={0}
              step={0.01}
              disabled={dis}
              value={form.cubagemM3}
              onChange={(e) => onChange({ cubagemM3: e.target.value })}
              className={`${xpInputCls} font-mono text-right`}
            />
          </div>
          <div>
            <label className={xpLabelCls}>Valor Frete (R$):</label>
            <input
              type="number"
              min={0}
              step={0.01}
              disabled={dis}
              value={form.valorFrete}
              onChange={(e) => onChange({ valorFrete: e.target.value })}
              className={`${xpInputCls} font-mono text-right`}
            />
          </div>
          <div>
            <label className={xpLabelCls}>Janela / Horário:</label>
            <input
              type="text"
              maxLength={40}
              disabled={dis}
              value={form.janela}
              onChange={(e) => onChange({ janela: e.target.value })}
              className={xpInputCls}
            />
          </div>
          <div className="col-span-2 sm:col-span-2">
            <label className={xpLabelCls}>Motorista (vínculo App Motorista):</label>
            <input
              type="text"
              maxLength={120}
              list="coleta-drivers-dl"
              disabled={dis}
              value={form.motoristaNome}
              onChange={(e) => onChange({ motoristaNome: e.target.value })}
              placeholder="Selecione ou digite..."
              className={xpInputCls}
            />
          </div>
          <div>
            <label className={xpLabelCls}>Placa Veículo:</label>
            <input
              type="text"
              maxLength={12}
              list="coleta-vehicles-dl"
              disabled={dis}
              value={form.veiculoPlaca}
              onChange={(e) => onChange({ veiculoPlaca: e.target.value.toUpperCase() })}
              placeholder="ABC1D23"
              className={`${xpInputCls} font-mono uppercase`}
            />
          </div>
        </div>
      </fieldset>

      {/* Rodapé de ações do formulário */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#9BB6D3]">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#334E68]">
          {linkedMinuta && (
            <span className="px-2 py-0.5 bg-emerald-100 border border-emerald-400 text-emerald-900 font-semibold">
              CT-e vinculado: <strong className="font-mono">{linkedMinuta.numero}</strong>
            </span>
          )}
          {form.origemCotacaoNumero && (
            <span className="px-2 py-0.5 bg-orange-100 border border-orange-300 text-[#9A3412] font-semibold">
              Cotação origem: <strong className="font-mono">{form.origemCotacaoNumero}</strong>
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isEditing && onCopyAsNew && (
            <button
              type="button"
              onClick={onCopyAsNew}
              className="h-[26px] px-3 rounded-[2px] border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] hover:to-[#B8D2EC] text-[#142840] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#1565C0]" />
              Copiar Pedido
            </button>
          )}
          {isEditing && !dis && onConvertToCte && (
            <button
              type="button"
              onClick={onConvertToCte}
              className="h-[26px] px-3 rounded-[2px] border border-[#B85A18] bg-gradient-to-b from-[#F89C56] to-[#E56A1E] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              Gerar CT-e (#001)
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="h-[26px] px-3.5 rounded-[2px] border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
          >
            Voltar p/ Pesquisa
          </button>
          {!dis && (
            <button
              type="button"
              disabled={saving}
              onClick={onSave}
              className="h-[26px] px-4 rounded-[2px] border border-[#2D4D1E] bg-gradient-to-b from-[#6FA94D] to-[#427627] hover:from-[#7EB85B] hover:to-[#4B852D] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Salvando...' : isEditing ? 'Salvar Alterações' : 'Gravar Pedido de Coleta'}
            </button>
          )}
        </div>
      </div>

      <datalist id="coleta-clients-dl">
        {clients.map((c) => (
          <option key={c.id} value={c.razaoSocial} />
        ))}
      </datalist>
      <datalist id="coleta-drivers-dl">
        {drivers.map((d) => (
          <option key={d.id} value={d.nome} />
        ))}
      </datalist>
      <datalist id="coleta-vehicles-dl">
        {vehicles.map((v) => (
          <option key={v.id} value={v.placa} />
        ))}
      </datalist>

      <ColetaClientLookupModal
        open={lookupTarget !== null}
        title={
          lookupTarget === 'contato'
            ? 'Pesquisar Contato / Cliente'
            : lookupTarget === 'entrega'
              ? 'Pesquisar Local de Entrega / Destinatário'
              : lookupTarget === 'participante'
                ? 'Pesquisar Cliente Participante'
                : 'Pesquisar Remetente / Local de Coleta'
        }
        clients={clients}
        onSelect={(party) => handleApplyParty(lookupTarget, party)}
        onClose={() => setLookupTarget(null)}
      />
    </div>
  );
}
