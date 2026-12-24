import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Client, TmsDataState } from '../../lib/types';
import {
  UFS,
  clampNum,
  clampStr,
  exportToCsv,
  generateDocId,
} from '../../lib/tmsUtils';
import { createRecord, deleteRecord, updateRecord } from '../../lib/tmsService';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import {
  EmptyState,
  Field,
  ModalShell,
  PageHeader,
  Panel,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../UiPrimitives';

const EMPTY_AGENT = {
  razaoSocial: '',
  nomeFantasia: '',
  documento: '',
  ie: '',
  cidade: '',
  uf: 'SP',
  cep: '',
  endereco: '',
  bairro: '',
  contatoNome: '',
  telefone: '',
  whatsapp: '',
  email: '',
  condicaoPagamento: '',
  limiteCredito: '',
  status: 'ativo' as 'ativo' | 'inativo',
  observacoes: '',
};

export function ParceirasAgentesView({
  uid,
  data,
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativo' | 'inativo'>('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState({ ...EMPTY_AGENT });
  const [saving, setSaving] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);

  const agentes = useMemo(
    () => data.clients.filter((c) => c.tipo === 'agente'),
    [data.clients],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agentes.filter((a) => {
      const st = a.status ?? 'ativo';
      if (statusFilter !== 'todos' && st !== statusFilter) return false;
      if (!q) return true;
      return [
        a.razaoSocial,
        a.nomeFantasia ?? '',
        a.documento,
        a.cidade,
        a.uf,
        a.contatoNome ?? '',
        a.email ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [agentes, search, statusFilter]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_AGENT });
    setModalOpen(true);
  };

  const openEdit = (a: Client) => {
    setEditing(a);
    setForm({
      razaoSocial: a.razaoSocial ?? '',
      nomeFantasia: a.nomeFantasia ?? '',
      documento: a.documento ?? '',
      ie: a.ie ?? '',
      cidade: a.cidade ?? '',
      uf: a.uf ?? 'SP',
      cep: a.cep ?? '',
      endereco: a.endereco ?? '',
      bairro: a.bairro ?? '',
      contatoNome: a.contatoNome ?? '',
      telefone: a.telefone ?? '',
      whatsapp: a.whatsapp ?? '',
      email: a.email ?? '',
      condicaoPagamento: a.condicaoPagamento ?? '',
      limiteCredito: a.limiteCredito ? String(a.limiteCredito) : '',
      status: a.status ?? 'ativo',
      observacoes: a.observacoes ?? '',
    });
    setModalOpen(true);
  };

  const handleLookupCnpj = async () => {
    const digits = form.documento.replace(/\D/g, '');
    if (digits.length !== 14) {
      onNotify('Informe um CNPJ válido com 14 dígitos.', 'error');
      return;
    }
    setLookupLoading(true);
    try {
      const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`);
      if (!res.ok) throw new Error('not found');
      const json = (await res.json()) as {
        razao_social?: string;
        nome_fantasia?: string;
        municipio?: string;
        uf?: string;
        cep?: string;
        logradouro?: string;
        numero?: string;
        bairro?: string;
        ddd_telefone_1?: string;
        email?: string;
      };
      setForm((p) => ({
        ...p,
        razaoSocial: json.razao_social || p.razaoSocial,
        nomeFantasia: json.nome_fantasia || p.nomeFantasia,
        cidade: json.municipio || p.cidade,
        uf: (json.uf || p.uf).toUpperCase().slice(0, 2),
        cep: json.cep || p.cep,
        endereco: [json.logradouro, json.numero].filter(Boolean).join(', ') || p.endereco,
        bairro: json.bairro || p.bairro,
        telefone: json.ddd_telefone_1 || p.telefone,
        email: json.email || p.email,
      }));
      onNotify('Dados da parceira preenchidos pelo CNPJ.');
    } catch {
      onNotify('CNPJ não encontrado. Preencha manualmente.', 'error');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleLookupCep = async () => {
    const digits = form.cep.replace(/\D/g, '');
    if (digits.length !== 8) {
      onNotify('Informe um CEP válido com 8 dígitos.', 'error');
      return;
    }
    setLookupLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const json = (await res.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (json.erro) {
        onNotify('CEP não encontrado.', 'error');
        return;
      }
      setForm((p) => ({
        ...p,
        endereco: json.logradouro || p.endereco,
        bairro: json.bairro || p.bairro,
        cidade: json.localidade || p.cidade,
        uf: (json.uf || p.uf).toUpperCase().slice(0, 2),
      }));
      onNotify('Endereço preenchido pelo CEP.');
    } catch {
      onNotify('Falha ao consultar CEP.', 'error');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const docClean = form.documento.trim();
    if (docClean.length < 11) {
      onNotify('Informe um CNPJ ou CPF válido (mínimo 11 caracteres).', 'error');
      return;
    }
    if (form.razaoSocial.trim().length < 2 || form.cidade.trim().length < 2) {
      onNotify('Informe Razão Social e Cidade.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        razaoSocial: clampStr(form.razaoSocial, 140),
        nomeFantasia: clampStr(form.nomeFantasia, 100),
        documento: clampStr(docClean, 20),
        tipo: 'agente' as const,
        cidade: clampStr(form.cidade, 80),
        uf: form.uf.toUpperCase().slice(0, 2),
        cep: clampStr(form.cep, 12),
        endereco: clampStr(form.endereco, 180),
        bairro: clampStr(form.bairro, 80),
        ie: clampStr(form.ie, 30),
        contatoNome: clampStr(form.contatoNome, 100),
        telefone: clampStr(form.telefone, 30),
        whatsapp: clampStr(form.whatsapp, 30),
        email: clampStr(form.email, 120),
        condicaoPagamento: clampStr(form.condicaoPagamento, 60),
        limiteCredito: clampNum(form.limiteCredito || 0, 50000000),
        status: form.status,
        observacoes: clampStr(form.observacoes, 400),
      };

      if (editing) {
        await updateRecord('clients', editing.id, payload);
        onNotify(`Parceira/Agente "${payload.razaoSocial}" atualizada.`);
      } else {
        await createRecord('clients', generateDocId('AGT'), uid, payload);
        onNotify(`Parceira/Agente "${payload.razaoSocial}" cadastrada com sucesso!`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao salvar parceira / agente.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (a: Client) => {
    try {
      await deleteRecord('clients', a.id);
      await onRefresh();
      onNotify(`Parceira/Agente "${a.razaoSocial}" excluída.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao excluir parceira / agente.'), 'error');
    }
  };

  const handleExport = () => {
    exportToCsv(
      'parceiras_agentes_carga.csv',
      ['Razao Social', 'Nome Fantasia', 'CNPJ/CPF', 'Cidade', 'UF', 'Contato', 'Telefone', 'Email', 'Status'],
      filtered.map((a) => [
        a.razaoSocial,
        a.nomeFantasia ?? '',
        a.documento,
        a.cidade,
        a.uf,
        a.contatoNome ?? '',
        a.telefone ?? '',
        a.email ?? '',
        a.status ?? 'ativo',
      ]),
    );
  };

  return (
    <div className="space-y-3">
      <PageHeader
        code="415"
        moduleName="Cadastro"
        title="Parceiras & Agentes de Carga"
        description="Cadastro de transportadoras parceiras, redespachantes e agentes de carga integrados ao sistema."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={filtered.length === 0}
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button type="button" onClick={openNew} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Nova Parceira / Agente
            </button>
          </div>
        }
      />

      <div className="bg-white border border-[#CBD5E1] rounded-lg p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar parceira ou agente por razão social, CNPJ, cidade ou contato..."
            className={`${inputCls} pl-8`}
          />
        </div>
        <div className="inline-flex rounded border border-[#CBD5E1] overflow-hidden text-xs">
          {(['todos', 'ativo', 'inativo'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 font-semibold capitalize cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0B4F9C] text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st === 'todos' ? 'Todos' : st === 'ativo' ? 'Ativos' : 'Inativos'}
            </button>
          ))}
        </div>
        {(search || statusFilter !== 'todos') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('todos');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Limpar
          </button>
        )}
        <span className="ml-auto text-[11px] font-mono text-slate-500">
          {agentes.length} parceira(s) cadastrada(s)
        </span>
      </div>

      <Panel>
        {filtered.length === 0 ? (
          <EmptyState
            title="Nenhuma parceira ou agente encontrado"
            description={
              agentes.length === 0
                ? 'Clique em "Nova Parceira / Agente" para cadastrar transportadoras parceiras e agentes de carga.'
                : 'Nenhum registro corresponde aos filtros atuais.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-3">Razão Social / Fantasia</th>
                  <th className="py-2.5 px-3">CNPJ / CPF</th>
                  <th className="py-2.5 px-3">Cidade / UF</th>
                  <th className="py-2.5 px-3">Contato / E-mail</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {filtered.map((a) => {
                  const ativo = (a.status ?? 'ativo') === 'ativo';
                  return (
                    <tr key={a.id} className={`hover:bg-[#F5F9FF] ${!ativo ? 'opacity-65 bg-slate-50' : ''}`}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#232E36]">{a.razaoSocial}</div>
                        {a.nomeFantasia && (
                          <div className="text-[11px] text-slate-500">{a.nomeFantasia}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {a.documento}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {a.cidade} / {a.uf}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                        <div>{a.contatoNome || a.telefone || '—'}</div>
                        <div className="text-slate-500 truncate max-w-[200px]">{a.email || a.whatsapp || '—'}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                            ativo
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {ativo ? 'Ativa' : 'Inativa'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#0B4F9C] hover:bg-blue-50 rounded cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(a)}
                          className="inline-flex items-center p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      <ModalShell
        open={modalOpen}
        title={editing ? 'Editar Parceira / Agente de Carga' : 'Nova Parceira / Agente de Carga'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <Field label="CNPJ / CPF" required>
                <div className="flex gap-1">
                  <input
                    required
                    value={form.documento}
                    onChange={(e) => setForm((p) => ({ ...p, documento: e.target.value }))}
                    placeholder="00.000.000/0001-00"
                    maxLength={20}
                    className={`${inputCls} font-mono`}
                  />
                  <button
                    type="button"
                    disabled={lookupLoading}
                    onClick={() => void handleLookupCnpj()}
                    className="px-2.5 text-[11px] font-bold bg-[#0B4F9C] hover:bg-[#083B75] text-white rounded cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {lookupLoading ? '...' : 'CNPJ'}
                  </button>
                </div>
              </Field>
            </div>
            <div className="sm:col-span-7">
              <Field label="Razão Social" required>
                <input
                  required
                  value={form.razaoSocial}
                  onChange={(e) => setForm((p) => ({ ...p, razaoSocial: e.target.value }))}
                  maxLength={140}
                  className={inputCls}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Nome Fantasia">
              <input
                value={form.nomeFantasia}
                onChange={(e) => setForm((p) => ({ ...p, nomeFantasia: e.target.value }))}
                maxLength={100}
                className={inputCls}
              />
            </Field>
            <Field label="Inscrição Estadual">
              <input
                value={form.ie}
                onChange={(e) => setForm((p) => ({ ...p, ie: e.target.value }))}
                maxLength={30}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="Status">
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as 'ativo' | 'inativo' }))}
                className={inputCls}
              >
                <option value="ativo">Ativa</option>
                <option value="inativo">Inativa</option>
              </select>
            </Field>
          </div>

          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-3">
                <Field label="CEP">
                  <div className="flex gap-1">
                    <input
                      value={form.cep}
                      onChange={(e) => setForm((p) => ({ ...p, cep: e.target.value }))}
                      maxLength={12}
                      className={`${inputCls} font-mono`}
                    />
                    <button
                      type="button"
                      disabled={lookupLoading}
                      onClick={() => void handleLookupCep()}
                      className="px-2 text-[10px] font-bold bg-[#0B4F9C] text-white rounded cursor-pointer shrink-0"
                    >
                      OK
                    </button>
                  </div>
                </Field>
              </div>
              <div className="sm:col-span-6">
                <Field label="Endereço">
                  <input
                    value={form.endereco}
                    onChange={(e) => setForm((p) => ({ ...p, endereco: e.target.value }))}
                    maxLength={180}
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field label="Bairro">
                  <input
                    value={form.bairro}
                    onChange={(e) => setForm((p) => ({ ...p, bairro: e.target.value }))}
                    maxLength={80}
                    className={inputCls}
                  />
                </Field>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-9">
                <Field label="Cidade" required>
                  <input
                    required
                    value={form.cidade}
                    onChange={(e) => setForm((p) => ({ ...p, cidade: e.target.value }))}
                    maxLength={80}
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field label="UF" required>
                  <select
                    value={form.uf}
                    onChange={(e) => setForm((p) => ({ ...p, uf: e.target.value }))}
                    className={inputCls}
                  >
                    {UFS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Contato principal">
              <input
                value={form.contatoNome}
                onChange={(e) => setForm((p) => ({ ...p, contatoNome: e.target.value }))}
                maxLength={100}
                className={inputCls}
              />
            </Field>
            <Field label="Telefone">
              <input
                value={form.telefone}
                onChange={(e) => setForm((p) => ({ ...p, telefone: e.target.value }))}
                maxLength={30}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="WhatsApp">
              <input
                value={form.whatsapp}
                onChange={(e) => setForm((p) => ({ ...p, whatsapp: e.target.value }))}
                maxLength={30}
                className={`${inputCls} font-mono`}
              />
            </Field>
            <Field label="E-mail">
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                maxLength={120}
                className={inputCls}
              />
            </Field>
            <Field label="Condição de repasse / pagto">
              <input
                value={form.condicaoPagamento}
                onChange={(e) => setForm((p) => ({ ...p, condicaoPagamento: e.target.value }))}
                placeholder="Ex.: Quinzenal / PIX"
                maxLength={60}
                className={inputCls}
              />
            </Field>
            <Field label="Limite / Crédito (R$)">
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.limiteCredito}
                onChange={(e) => setForm((p) => ({ ...p, limiteCredito: e.target.value }))}
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>

          <Field label="Observações">
            <textarea
              rows={2}
              maxLength={400}
              value={form.observacoes}
              onChange={(e) => setForm((p) => ({ ...p, observacoes: e.target.value }))}
              className={inputCls}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar parceira'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
