import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  UFS,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatCpfOrCnpj,
  generateDocId,
  lookupCep,
  lookupCnpj,
  todayISO,
} from '../../lib/tmsUtils';
import { createRecord, deleteRecord, updateRecord } from '../../lib/tmsService';
import { Client, Driver, TmsDataState } from '../../lib/types';
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';
import { VeiculosCadastroView } from './VeiculosCadastroView';

const CLIENT_TIPO_LABEL: Record<Client['tipo'], string> = {
  remetente: 'Remetente',
  destinatario: 'Destinatário',
  pagador: 'Pagador',
  agente: 'Agente parceiro',
};

const DRIVER_STATUS_META: Record<Driver['status'], { label: string; colorClass: string }> = {
  ativo: { label: 'Ativo', colorClass: 'text-emerald-700' },
  em_viagem: { label: 'Em viagem', colorClass: 'text-blue-700' },
  inativo: { label: 'Inativo', colorClass: 'text-slate-500' },
};

const CONDICOES_PAGAMENTO = [
  '',
  'À vista',
  '7 dias',
  '14 dias',
  '15 dias',
  '21 dias',
  '28 dias',
  '30 dias',
  '45 dias',
  '60 dias',
];

export function ClientesScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTipo, setFilterTipo] = useState<'todos' | Client['tipo']>('todos');
  const [filterStatus, setFilterStatus] = useState<'todos' | 'ativo' | 'inativo'>('todos');
  const [docType, setDocType] = useState<'cnpj' | 'cpf'>('cnpj');
  const [razaoSocial, setRazaoSocial] = useState('');
  const [nomeFantasia, setNomeFantasia] = useState('');
  const [documento, setDocumento] = useState('');
  const [ie, setIe] = useState('');
  const [tipo, setTipo] = useState<Client['tipo']>('remetente');
  const [status, setStatus] = useState<'ativo' | 'inativo'>('ativo');
  const [cep, setCep] = useState('');
  const [endereco, setEndereco] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidade, setCidade] = useState('São Paulo');
  const [uf, setUf] = useState('SP');
  const [contatoNome, setContatoNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [condicaoPagamento, setCondicaoPagamento] = useState('');
  const [limiteCredito, setLimiteCredito] = useState('');
  const [vendedor, setVendedor] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingClientId(null);
    setDocType('cnpj');
    setRazaoSocial('');
    setNomeFantasia('');
    setDocumento('');
    setIe('');
    setTipo('remetente');
    setStatus('ativo');
    setCep('');
    setEndereco('');
    setBairro('');
    setCidade('São Paulo');
    setUf('SP');
    setContatoNome('');
    setTelefone('');
    setWhatsapp('');
    setEmail('');
    setCondicaoPagamento('');
    setLimiteCredito('');
    setVendedor('');
    setObservacoes('');
  };

  const openNewModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (c: Client) => {
    const docDigits = c.documento.replace(/\D/g, '');
    setEditingClientId(c.id);
    setDocType(docDigits.length === 11 ? 'cpf' : 'cnpj');
    setRazaoSocial(c.razaoSocial);
    setNomeFantasia(c.nomeFantasia ?? '');
    setDocumento(formatCpfOrCnpj(c.documento));
    setIe(c.ie ?? '');
    setTipo(c.tipo);
    setStatus(c.status ?? 'ativo');
    setCep(c.cep ?? '');
    setEndereco(c.endereco ?? '');
    setBairro(c.bairro ?? '');
    setCidade(c.cidade);
    setUf(c.uf);
    setContatoNome(c.contatoNome ?? '');
    setTelefone(c.telefone ?? '');
    setWhatsapp(c.whatsapp ?? '');
    setEmail(c.email ?? '');
    setCondicaoPagamento(c.condicaoPagamento ?? '');
    setLimiteCredito(c.limiteCredito != null && c.limiteCredito > 0 ? String(c.limiteCredito) : '');
    setVendedor(c.vendedor ?? '');
    setObservacoes(c.observacoes ?? '');
    setModalOpen(true);
  };

  const handleDocTypeChange = (next: 'cnpj' | 'cpf') => {
    setDocType(next);
    const digits = documento.replace(/\D/g, '');
    if (next === 'cpf') {
      setDocumento(formatCpfOrCnpj(digits.slice(0, 11)));
    } else {
      setDocumento(formatCpfOrCnpj(digits.slice(0, 14)));
    }
  };

  const summary = useMemo(() => {
    const total = data.clients.length;
    const ativos = data.clients.filter((c) => (c.status ?? 'ativo') === 'ativo').length;
    const remetentes = data.clients.filter((c) => c.tipo === 'remetente').length;
    const outros = data.clients.filter((c) => c.tipo !== 'remetente').length;
    return { total, ativos, remetentes, outros };
  }, [data.clients]);

  const filteredClients = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const termDigits = term.replace(/\D/g, '');
    return data.clients.filter((c) => {
      if (filterTipo !== 'todos' && c.tipo !== filterTipo) return false;
      const effStatus = c.status ?? 'ativo';
      if (filterStatus !== 'todos' && effStatus !== filterStatus) return false;
      if (!term) return true;
      return (
        c.razaoSocial.toLowerCase().includes(term) ||
        (c.nomeFantasia ?? '').toLowerCase().includes(term) ||
        (termDigits.length >= 2 && c.documento.replace(/\D/g, '').includes(termDigits)) ||
        c.documento.toLowerCase().includes(term) ||
        (c.ie ?? '').toLowerCase().includes(term) ||
        (c.bairro ?? '').toLowerCase().includes(term) ||
        (c.contatoNome ?? '').toLowerCase().includes(term) ||
        (c.vendedor ?? '').toLowerCase().includes(term) ||
        `${c.cidade} / ${c.uf}`.toLowerCase().includes(term)
      );
    });
  }, [data.clients, filterTipo, filterStatus, searchTerm]);

  const handleLookupCnpj = async () => {
    setLoadingLookup(true);
    try {
      const res = await lookupCnpj(documento);
      setDocumento(res.cnpj);
      if (res.razaoSocial) setRazaoSocial(res.razaoSocial);
      if (res.nomeFantasia) setNomeFantasia(res.nomeFantasia);
      if (res.cidade) setCidade(res.cidade);
      if (res.uf) setUf(res.uf);
      if (res.cep) setCep(res.cep);
      if (res.endereco) setEndereco(res.endereco.slice(0, 180));
      if (res.telefone) setTelefone(res.telefone);
      if (res.email) setEmail(res.email);
      onNotify('Dados do cliente preenchidos pela Receita Federal (BrasilAPI).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CNPJ não localizado.', 'error');
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleLookupCep = async () => {
    setLoadingLookup(true);
    try {
      const res = await lookupCep(cep);
      setCep(res.cep);
      if (res.endereco) {
        const parts = res.endereco.split(' - ');
        if (parts.length > 1 && !bairro) {
          setBairro(parts[parts.length - 1].slice(0, 80));
        }
        setEndereco(res.endereco.slice(0, 180));
      }
      if (res.cidade) setCidade(res.cidade);
      if (res.uf) setUf(res.uf);
      onNotify('Endereço preenchido pelo CEP.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CEP não localizado.', 'error');
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const docDigits = documento.replace(/\D/g, '');
    if (docType === 'cpf' && docDigits.length !== 11) {
      onNotify('Informe um CPF válido com 11 dígitos.', 'error');
      return;
    }
    if (docType === 'cnpj' && docDigits.length !== 14) {
      onNotify('Informe um CNPJ válido com 14 dígitos (ou selecione Pessoa Física / CPF).', 'error');
      return;
    }
    setSaving(true);
    const formattedDoc = formatCpfOrCnpj(docDigits);
    const parsedLimit = Number(limiteCredito.replace(',', '.'));
    const payload = {
      razaoSocial: clampStr(razaoSocial, 140),
      nomeFantasia: clampStr(nomeFantasia, 100),
      documento: clampStr(formattedDoc || documento, 20),
      ie: clampStr(ie, 25),
      tipo,
      status,
      cep: clampStr(cep, 12),
      endereco: clampStr(endereco, 180),
      bairro: clampStr(bairro, 80),
      cidade: clampStr(cidade, 80),
      uf: uf.toUpperCase().slice(0, 2),
      contatoNome: clampStr(contatoNome, 80),
      telefone: clampStr(telefone, 25),
      whatsapp: clampStr(whatsapp, 25),
      email: clampStr(email, 120),
      condicaoPagamento: clampStr(condicaoPagamento, 40),
      limiteCredito: clampNum(Number.isFinite(parsedLimit) ? parsedLimit : 0, 100000000),
      vendedor: clampStr(vendedor, 80),
      observacoes: clampStr(observacoes, 400),
    };
    try {
      if (editingClientId) {
        await updateRecord('clients', editingClientId, payload);
        onNotify('Cliente atualizado com sucesso.');
      } else {
        await createRecord('clients', generateDocId('CLI'), uid, payload);
        onNotify('Cliente cadastrado com sucesso.');
      }
      setModalOpen(false);
      resetForm();
      await onRefresh();
    } catch {
      onNotify('Erro ao salvar cliente.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        code="410"
        moduleName="Cadastros & Frota"
        title="Clientes & Parceiros"
        description="Cadastro completo com dados fiscais (IE), comerciais, condição de pagamento, limite de crédito, busca por Receita Federal e CEP."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <>
            <button
              type="button"
              disabled={filteredClients.length === 0}
              onClick={() =>
                exportToCsv(
                  `clientes-${todayISO()}.csv`,
                  [
                    'Razão Social',
                    'Nome Fantasia',
                    'CPF/CNPJ',
                    'IE',
                    'Tipo',
                    'Status',
                    'CEP',
                    'Endereço',
                    'Bairro',
                    'Cidade',
                    'UF',
                    'Contato',
                    'Telefone',
                    'WhatsApp',
                    'E-mail',
                    'Condição de Pagamento',
                    'Limite de Crédito',
                    'Vendedor',
                    'Observações',
                  ],
                  filteredClients.map((c) => [
                    c.razaoSocial,
                    c.nomeFantasia ?? '',
                    c.documento,
                    c.ie ?? '',
                    CLIENT_TIPO_LABEL[c.tipo],
                    (c.status ?? 'ativo') === 'ativo' ? 'Ativo' : 'Inativo',
                    c.cep ?? '',
                    c.endereco ?? '',
                    c.bairro ?? '',
                    c.cidade,
                    c.uf,
                    c.contatoNome ?? '',
                    c.telefone ?? '',
                    c.whatsapp ?? '',
                    c.email ?? '',
                    c.condicaoPagamento ?? '',
                    c.limiteCredito != null ? String(c.limiteCredito) : '',
                    c.vendedor ?? '',
                    c.observacoes ?? '',
                  ]),
                )
              }
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button type="button" onClick={openNewModal} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Novo cliente
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3">
        {[
          { label: 'Total de Clientes', value: summary.total, tone: 'text-[#1D3550]' },
          { label: 'Clientes Ativos', value: summary.ativos, tone: 'text-emerald-700' },
          { label: 'Remetentes', value: summary.remetentes, tone: 'text-[#1565C0]' },
          { label: 'Destinatários / Pagadores / Agentes', value: summary.outros, tone: 'text-[#D95312]' },
        ].map((card) => (
          <Panel key={card.label} className="px-3 py-2.5 bg-white">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-600 truncate">
              {card.label}
            </div>
            <div className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${card.tone}`}>
              {card.value}
            </div>
          </Panel>
        ))}
      </div>

      <Panel className="p-2.5 mb-3 flex flex-col lg:flex-row lg:items-center gap-2.5 bg-[#F4F8FD]">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#45607B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por razão social, fantasia, CPF/CNPJ, IE, bairro, contato, vendedor ou cidade..."
            className={`${inputCls} pl-8`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {([
            ['todos', 'Todos'],
            ['remetente', 'Remetente'],
            ['destinatario', 'Destinatário'],
            ['pagador', 'Pagador'],
            ['agente', 'Agente'],
          ] as Array<['todos' | Client['tipo'], string]>).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilterTipo(val)}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-[2px] border cursor-pointer ${
                filterTipo === val
                  ? 'bg-[#1D3550] text-white border-[#0F243B]'
                  : 'bg-white text-[#1E3B59] border-[#9BB0C6] hover:bg-[#EAF1FA]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10px] font-bold text-[#45607B] mr-0.5">Status:</span>
          {([
            ['todos', 'Todos'],
            ['ativo', 'Ativos'],
            ['inativo', 'Inativos'],
          ] as Array<['todos' | 'ativo' | 'inativo', string]>).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilterStatus(val)}
              className={`px-2 py-1 text-[11px] font-bold rounded-[2px] border cursor-pointer ${
                filterStatus === val
                  ? 'bg-[#F26522] text-white border-[#D95312]'
                  : 'bg-white text-[#1E3B59] border-[#9BB0C6] hover:bg-[#EAF1FA]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </Panel>

      <Panel>
        {filteredClients.length === 0 ? (
          <EmptyState
            title={data.clients.length === 0 ? 'Nenhum cliente cadastrado' : 'Nenhum cliente localizado no filtro'}
            description="Cadastre empresas remetentes, destinatárias, pagadoras ou agentes parceiros."
            actionLabel="Cadastrar cliente"
            onAction={openNewModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-3">Razão social / Fantasia</th>
                  <th className="py-2.5 px-3">CNPJ / CPF · IE</th>
                  <th className="py-2.5 px-3">Tipo</th>
                  <th className="py-2.5 px-3">Localidade</th>
                  <th className="py-2.5 px-3">Contato / Vendedor</th>
                  <th className="py-2.5 px-3">Comercial</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {filteredClients.map((c) => {
                  const isAtivo = (c.status ?? 'ativo') === 'ativo';
                  return (
                    <tr key={c.id} className="hover:bg-[#FFF7F3]">
                      <td className="py-2.5 px-3 max-w-[240px]">
                        <div className="font-semibold text-[#111827] truncate" title={c.razaoSocial}>
                          {c.razaoSocial}
                        </div>
                        {c.nomeFantasia && (
                          <div className="text-[11px] text-slate-600 truncate">{c.nomeFantasia}</div>
                        )}
                        {c.endereco && (
                          <div className="text-[10px] text-slate-600 truncate" title={c.endereco}>
                            {c.endereco}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                        <div>
                          {c.documento}
                          <span className="ml-1.5 text-[10px] font-sans font-bold text-[#45607B]">
                            {c.documento.replace(/\D/g, '').length === 11 ? 'PF' : 'PJ'}
                          </span>
                        </div>
                        {c.ie && (
                          <div className="text-[10px] text-slate-600 font-sans">
                            IE: <span className="font-mono">{c.ie}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[#1E3B59] font-medium whitespace-nowrap">
                        {CLIENT_TIPO_LABEL[c.tipo]}
                      </td>
                      <td className="py-2.5 px-3 text-[#0F172A] whitespace-nowrap">
                        <div>{c.cidade} / {c.uf}</div>
                        {(c.bairro || c.cep) && (
                          <div className="text-[10px] text-slate-600">
                            {[c.bairro, c.cep].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-[200px]">
                        {c.contatoNome && (
                          <div className="text-[11px] font-semibold text-[#1D3550] truncate">
                            {c.contatoNome}
                          </div>
                        )}
                        <div className="truncate">{c.telefone || c.whatsapp || '—'}</div>
                        {c.email && <div className="text-[10px] text-slate-600 truncate">{c.email}</div>}
                        {c.vendedor && (
                          <div className="text-[10px] text-[#1565C0] truncate">Vend.: {c.vendedor}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="text-[11px] text-[#0F172A] font-medium">
                          {c.condicaoPagamento || '—'}
                        </div>
                        {c.limiteCredito != null && c.limiteCredito > 0 && (
                          <div className="text-[10px] font-mono tabular-nums text-emerald-700 font-semibold">
                            Lim.: {formatBRL(c.limiteCredito)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusText
                          label={isAtivo ? 'Ativo' : 'Inativo'}
                          colorClass={isAtivo ? 'text-emerald-700' : 'text-slate-500'}
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2.5">
                        <button
                          type="button"
                          aria-label={`Editar ${c.razaoSocial}`}
                          title="Editar cliente"
                          onClick={() => openEditModal(c)}
                          className="text-[#1565C0] hover:text-[#0D47A1] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 inline" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Excluir ${c.razaoSocial}`}
                          title="Excluir cliente"
                          onClick={() =>
                            void deleteRecord('clients', c.id).then(() => {
                              void onRefresh();
                              onNotify('Cliente excluído.');
                            })
                          }
                          className="text-red-600 hover:text-red-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#EEF1F4] border-t border-[#CBD5E1] text-[11px] font-semibold text-[#232E36]">
                <tr>
                  <td colSpan={8} className="py-2 px-3">
                    Total exibido: <span className="font-mono">{filteredClients.length}</span> de{' '}
                    <span className="font-mono">{data.clients.length}</span> cliente(s)
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell
        open={modalOpen}
        title={editingClientId ? 'Editar Cliente / Parceiro' : 'Novo Cliente / Parceiro'}
        subtitle="Cadastro completo — Identificação fiscal, endereço, contato, condições comerciais e observações"
        onClose={() => {
          setModalOpen(false);
          resetForm();
        }}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-[#F4F8FD] border border-[#CBD5E1] rounded-[2px]">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#1E3B59] mr-1">Tipo de pessoa:</span>
              <button
                type="button"
                onClick={() => handleDocTypeChange('cnpj')}
                className={`px-3 py-1 text-[11px] font-bold rounded-[2px] border cursor-pointer transition-colors ${
                  docType === 'cnpj'
                    ? 'bg-[#1D3550] text-white border-[#0F243B]'
                    : 'bg-white text-[#1E3B59] border-[#9BB0C6] hover:bg-[#EAF1FA]'
                }`}
              >
                Pessoa Jurídica (CNPJ)
              </button>
              <button
                type="button"
                onClick={() => handleDocTypeChange('cpf')}
                className={`px-3 py-1 text-[11px] font-bold rounded-[2px] border cursor-pointer transition-colors ${
                  docType === 'cpf'
                    ? 'bg-[#1D3550] text-white border-[#0F243B]'
                    : 'bg-white text-[#1E3B59] border-[#9BB0C6] hover:bg-[#EAF1FA]'
                }`}
              >
                Pessoa Física (CPF)
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#1E3B59]">Status:</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'ativo' | 'inativo')}
                className="px-2 py-1 text-[11px] font-bold text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] shrink-0"
              >
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </select>
            </div>
          </div>

          <fieldset className="border border-[#CBD5E1] rounded-[2px] p-3.5 space-y-3">
            <legend className="px-1.5 text-[11px] font-bold text-[#1D3550] uppercase tracking-wide">
              1. Identificação & Dados Fiscais
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label={docType === 'cpf' ? 'Nome completo' : 'Razão social'} required>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={razaoSocial}
                  onChange={(e) => setRazaoSocial(e.target.value)}
                  placeholder={docType === 'cpf' ? 'Ex.: João da Silva' : 'Ex.: Empresa Ltda'}
                  className={inputCls}
                />
              </Field>
              <Field label={docType === 'cpf' ? 'Apelido / Referência' : 'Nome fantasia'}>
                <input
                  type="text"
                  maxLength={100}
                  value={nomeFantasia}
                  onChange={(e) => setNomeFantasia(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field
                label={docType === 'cpf' ? 'CPF' : 'CNPJ'}
                hint={docType === 'cpf' ? '11 dígitos — use a busca de CEP ao lado para o endereço' : undefined}
                required
              >
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    minLength={11}
                    maxLength={docType === 'cpf' ? 14 : 18}
                    value={documento}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '');
                      setDocumento(
                        formatCpfOrCnpj(docType === 'cpf' ? digits.slice(0, 11) : digits.slice(0, 14)),
                      );
                    }}
                    placeholder={docType === 'cpf' ? '000.000.000-00' : '00.000.000/0001-00'}
                    className={`${inputCls} font-mono`}
                  />
                  {docType === 'cnpj' && (
                    <button
                      type="button"
                      onClick={() => void handleLookupCnpj()}
                      disabled={loadingLookup}
                      className={btnSecondaryCls}
                      title="Buscar dados do CNPJ"
                    >
                      <Search className="w-3.5 h-3.5" />
                      CNPJ
                    </button>
                  )}
                </div>
              </Field>
              <Field label={docType === 'cpf' ? 'RG / Documento' : 'Inscrição Estadual (IE)'}>
                <input
                  type="text"
                  maxLength={25}
                  value={ie}
                  onChange={(e) => setIe(e.target.value)}
                  placeholder={docType === 'cpf' ? 'Opcional' : 'ISENTO ou número'}
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <Field label="Tipo de cadastro">
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as Client['tipo'])}
                  className={inputCls}
                >
                  <option value="remetente">Remetente</option>
                  <option value="destinatario">Destinatário</option>
                  <option value="pagador">Pagador</option>
                  <option value="agente">Agente parceiro</option>
                </select>
              </Field>
            </div>
          </fieldset>

          <fieldset className="border border-[#CBD5E1] rounded-[2px] p-3.5 space-y-3">
            <legend className="px-1.5 text-[11px] font-bold text-[#1D3550] uppercase tracking-wide">
              2. Endereço
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-4">
                <Field label="CEP">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={12}
                      value={cep}
                      onChange={(e) => setCep(e.target.value)}
                      placeholder="00000-000"
                      className={`${inputCls} font-mono`}
                    />
                    <button
                      type="button"
                      onClick={() => void handleLookupCep()}
                      disabled={loadingLookup}
                      className={btnSecondaryCls}
                      title="Buscar endereço pelo CEP"
                    >
                      <Search className="w-3.5 h-3.5" />
                      CEP
                    </button>
                  </div>
                </Field>
              </div>
              <div className="sm:col-span-8">
                <Field label="Logradouro, número e complemento">
                  <input
                    type="text"
                    maxLength={180}
                    value={endereco}
                    onChange={(e) => setEndereco(e.target.value)}
                    placeholder="Av. Paulista, 1000 - Sala 12"
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="sm:col-span-5">
                <Field label="Bairro">
                  <input
                    type="text"
                    maxLength={80}
                    value={bairro}
                    onChange={(e) => setBairro(e.target.value)}
                    placeholder="Centro"
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="sm:col-span-5">
                <Field label="Cidade" required>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="UF">
                  <select value={uf} onChange={(e) => setUf(e.target.value)} className={inputCls}>
                    {UFS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>
          </fieldset>

          <fieldset className="border border-[#CBD5E1] rounded-[2px] p-3.5 space-y-3">
            <legend className="px-1.5 text-[11px] font-bold text-[#1D3550] uppercase tracking-wide">
              3. Contato & Comercial
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Pessoa de contato">
                <input
                  type="text"
                  maxLength={80}
                  value={contatoNome}
                  onChange={(e) => setContatoNome(e.target.value)}
                  placeholder="Nome do responsável"
                  className={inputCls}
                />
              </Field>
              <Field label="E-mail">
                <input
                  type="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contato@empresa.com.br"
                  className={inputCls}
                />
              </Field>
              <Field label="Telefone">
                <input
                  type="text"
                  maxLength={25}
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  placeholder="(11) 3000-0000"
                  className={inputCls}
                />
              </Field>
              <Field label="WhatsApp">
                <input
                  type="text"
                  maxLength={25}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="(11) 99000-0000"
                  className={inputCls}
                />
              </Field>
              <Field label="Condição de pagamento">
                <select
                  value={condicaoPagamento}
                  onChange={(e) => setCondicaoPagamento(e.target.value)}
                  className={inputCls}
                >
                  {CONDICOES_PAGAMENTO.map((cp) => (
                    <option key={cp || 'none'} value={cp}>
                      {cp || 'Não definida'}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Limite de crédito (R$)">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  max="100000000"
                  value={limiteCredito}
                  onChange={(e) => setLimiteCredito(e.target.value)}
                  placeholder="0,00"
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Executivo / Vendedor responsável">
                  <input
                    type="text"
                    maxLength={80}
                    value={vendedor}
                    onChange={(e) => setVendedor(e.target.value)}
                    placeholder="Ex.: Carlos Almeida"
                    className={inputCls}
                  />
                </Field>
              </div>
            </div>
          </fieldset>

          <fieldset className="border border-[#CBD5E1] rounded-[2px] p-3.5">
            <legend className="px-1.5 text-[11px] font-bold text-[#1D3550] uppercase tracking-wide">
              4. Observações Operacionais / Fiscais
            </legend>
            <textarea
              rows={2}
              maxLength={400}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Horários de coleta/entrega, exigência de agendamento, regras de faturamento..."
              className={inputCls}
            />
          </fieldset>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar cliente'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}

export function VeiculosScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  return (
    <VeiculosCadastroView
      uid={uid}
      data={data}
      onRefresh={onRefresh}
      onNotify={onNotify}
      isFavorite={isFavorite}
      onToggleFavorite={onToggleFavorite}
    />
  );
}

export function MotoristasScreen({
  uid,
  data,
  onRefresh,
  onNotify,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [cnhCategoria, setCnhCategoria] = useState<Driver['cnhCategoria']>('E');
  const [telefone, setTelefone] = useState('');
  const [vinculo, setVinculo] = useState<Driver['vinculo']>('Próprio');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cpf.trim().length < 11) {
      onNotify('Informe um CPF válido.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createRecord('drivers', generateDocId('MOT'), uid, {
        nome: clampStr(nome, 120),
        cpf: clampStr(cpf, 14),
        cnhCategoria,
        telefone: clampStr(telefone, 25),
        vinculo,
        status: 'ativo',
      });
      setModalOpen(false);
      setNome('');
      setCpf('');
      setTelefone('');
      await onRefresh();
      onNotify('Motorista cadastrado.');
    } catch {
      onNotify('Erro ao cadastrar motorista.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        code="450"
        moduleName="Cadastros & Frota"
        title="Motoristas"
        description="Gestão de condutores próprios, agregados e terceiros vinculados às coletas e manifestos."
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        actions={
          <button type="button" onClick={() => setModalOpen(true)} className={btnPrimaryCls}>
            <Plus className="w-4 h-4" />
            Novo motorista
          </button>
        }
      />

      <Panel>
        {data.drivers.length === 0 ? (
          <EmptyState
            title="Nenhum motorista cadastrado"
            description="Adicione condutores para vincular a ordens de coleta e manifestos MDF-e."
            actionLabel="Cadastrar motorista"
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-4">Nome</th>
                  <th className="py-2.5 px-4">CPF</th>
                  <th className="py-2.5 px-4">CNH</th>
                  <th className="py-2.5 px-4">Vínculo</th>
                  <th className="py-2.5 px-4">Telefone</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Excluir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {data.drivers.map((d) => {
                  const st = DRIVER_STATUS_META[d.status];
                  return (
                    <tr key={d.id} className="hover:bg-[#FFF7F3]">
                      <td className="py-2.5 px-4 font-medium text-[#232E36]">{d.nome}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                        {d.cpf}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">
                        Cat. {d.cnhCategoria}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{d.vinculo}</td>
                      <td className="py-2.5 px-4 text-slate-600">{d.telefone || '—'}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText label={st.label} colorClass={st.colorClass} />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          aria-label={`Excluir ${d.nome}`}
                          onClick={() =>
                            void deleteRecord('drivers', d.id).then(() => {
                              void onRefresh();
                              onNotify('Motorista excluído.');
                            })
                          }
                          className="text-red-600 hover:text-red-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell open={modalOpen} title="Cadastrar Motorista" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nome completo" required>
              <input
                type="text"
                required
                maxLength={120}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="CPF" required>
              <input
                type="text"
                required
                minLength={11}
                maxLength={14}
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Categoria CNH">
              <select
                value={cnhCategoria}
                onChange={(e) => setCnhCategoria(e.target.value as Driver['cnhCategoria'])}
                className={inputCls}
              >
                <option value="B">Categoria B</option>
                <option value="C">Categoria C</option>
                <option value="D">Categoria D</option>
                <option value="E">Categoria E</option>
              </select>
            </Field>
            <Field label="Vínculo">
              <select
                value={vinculo}
                onChange={(e) => setVinculo(e.target.value as Driver['vinculo'])}
                className={inputCls}
              >
                <option value="Próprio">Próprio</option>
                <option value="Agregado">Agregado</option>
                <option value="Terceiro">Terceiro</option>
              </select>
            </Field>
            <Field label="Telefone / WhatsApp">
              <input
                type="text"
                maxLength={25}
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar motorista'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
