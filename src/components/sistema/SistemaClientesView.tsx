import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Save, Trash2 } from 'lucide-react';
import {
  createClientPortalUser,
  deleteClientPortalUser,
  listClientPortalUsers,
  updateClientPortalUser,
} from '../../lib/userService';
import { Client, ClientPortalUser } from '../../lib/types';

type PermKey =
  | 'permAnaliseFaturamento'
  | 'permGraficoNegocio'
  | 'permPerformanceEntrega'
  | 'permVisualizaTabela'
  | 'permEstoque'
  | 'permEmitirCotacao'
  | 'permVisualizaCotacoes'
  | 'permEmiteColeta'
  | 'permVisualizaColetasEmitidas'
  | 'permVisualizaObsMinuta'
  | 'permVisualizaAnexos'
  | 'permDownloadXmlCte'
  | 'permImprimirDacte';

type FormState = Omit<ClientPortalUser, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

const EMPTY_FORM: FormState = {
  nomeCompleto: '',
  email: '',
  clienteId: '',
  clienteNome: '',
  login: '',
  validade: '',
  ativo: true,
  visRemetente: false,
  visDestinatario: false,
  visTomador: true,
  visControlador: false,
  permAnaliseFaturamento: false,
  permGraficoNegocio: false,
  permPerformanceEntrega: false,
  permVisualizaTabela: false,
  permEstoque: false,
  permEmitirCotacao: false,
  permVisualizaCotacoes: false,
  permEmiteColeta: false,
  permVisualizaColetasEmitidas: false,
  permVisualizaObsMinuta: false,
  permVisualizaAnexos: false,
  permDownloadXmlCte: false,
  permImprimirDacte: false,
};

const barCls =
  'px-3 py-1.5 bg-gradient-to-b from-[#F4F4F4] via-[#E2E2E2] to-[#CFCFCF] border border-[#B5B5B5] text-[12px] font-bold text-[#111] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]';

function SimNaoSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-bold text-[#222] mb-1">{label}</label>
      <select
        value={value ? 'SIM' : 'NAO'}
        onChange={(e) => onChange(e.target.value === 'SIM')}
        className="h-[26px] min-w-[72px] bg-white border border-[#9E9E9E] rounded-[1px] px-1.5 text-[11px] font-bold text-[#222]"
      >
        <option value="NAO">NÃO</option>
        <option value="SIM">SIM</option>
      </select>
    </div>
  );
}

export function SistemaClientesView({
  workspaceOwnerId,
  clients,
  onNotify,
}: {
  workspaceOwnerId: string;
  clients: Client[];
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [items, setItems] = useState<ClientPortalUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listClientPortalUsers(workspaceOwnerId);
      setItems(list);
    } catch {
      onNotify('Não foi possível carregar usuários de clientes.', 'err');
    } finally {
      setLoading(false);
    }
  }, [workspaceOwnerId, onNotify]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const setPerm = (key: PermKey, val: boolean) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.nomeCompleto.trim().length < 2) {
      onNotify('Informe o nome completo do usuário.', 'err');
      return;
    }
    if (!form.email.trim() || !form.email.includes('@')) {
      onNotify('Informe um e-mail válido.', 'err');
      return;
    }
    if (form.clienteNome.trim().length < 2) {
      onNotify('Selecione ou informe o cliente vinculado.', 'err');
      return;
    }
    if (form.login.trim().length < 3) {
      onNotify('Informe um login com pelo menos 3 caracteres.', 'err');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await updateClientPortalUser(editingId, form);
        onNotify(`Usuário de cliente "${form.login}" atualizado.`);
      } else {
        await createClientPortalUser(workspaceOwnerId, form);
        onNotify(`Usuário de cliente "${form.login}" cadastrado.`);
      }
      setEditingId(null);
      setForm({ ...EMPTY_FORM });
      await loadList();
    } catch {
      onNotify('Erro ao salvar usuário de cliente. Verifique se você é administrador.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (u: ClientPortalUser) => {
    setEditingId(u.id);
    setForm({
      nomeCompleto: u.nomeCompleto,
      email: u.email,
      clienteId: u.clienteId || '',
      clienteNome: u.clienteNome,
      login: u.login,
      validade: u.validade || '',
      ativo: u.ativo,
      visRemetente: u.visRemetente,
      visDestinatario: u.visDestinatario,
      visTomador: u.visTomador,
      visControlador: u.visControlador,
      permAnaliseFaturamento: u.permAnaliseFaturamento,
      permGraficoNegocio: u.permGraficoNegocio,
      permPerformanceEntrega: u.permPerformanceEntrega,
      permVisualizaTabela: u.permVisualizaTabela,
      permEstoque: u.permEstoque,
      permEmitirCotacao: u.permEmitirCotacao,
      permVisualizaCotacoes: u.permVisualizaCotacoes,
      permEmiteColeta: u.permEmiteColeta,
      permVisualizaColetasEmitidas: u.permVisualizaColetasEmitidas,
      permVisualizaObsMinuta: u.permVisualizaObsMinuta,
      permVisualizaAnexos: u.permVisualizaAnexos,
      permDownloadXmlCte: u.permDownloadXmlCte,
      permImprimirDacte: u.permImprimirDacte,
    });
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteClientPortalUser(id);
      if (editingId === id) {
        setEditingId(null);
        setForm({ ...EMPTY_FORM });
      }
      onNotify('Usuário de cliente removido.');
      await loadList();
    } catch {
      onNotify('Não foi possível excluir este usuário.', 'err');
    }
  };

  return (
    <div className="space-y-4">
      {/* Main Form matching image_e1afd817.png */}
      <form
        onSubmit={handleSave}
        className="bg-[#F6F6F6] border border-[#9E9E9E] p-3 space-y-4 max-w-4xl shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
      >
        {/* Dados do Usuário */}
        <div className="space-y-3">
          <div className={barCls}>Dados do Usuário:</div>
          <div className="space-y-2.5 px-1 max-w-lg">
            <div>
              <label className="block text-[11px] font-bold text-[#222] mb-1">Nome completo</label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.nomeCompleto}
                onChange={(e) => setForm((p) => ({ ...p, nomeCompleto: e.target.value }))}
                className="h-[28px] w-full bg-white border border-[#E53935] rounded-[1px] px-2 text-[12px] text-[#111] focus:outline-none focus:border-[#B71C1C]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#222] mb-1">E-mail</label>
              <input
                type="email"
                required
                maxLength={120}
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="h-[28px] w-full bg-white border border-[#E53935] rounded-[1px] px-2 text-[12px] text-[#111] focus:outline-none focus:border-[#B71C1C]"
              />
            </div>
          </div>
        </div>

        {/* Dados para acesso ao sistema */}
        <div className="space-y-3">
          <div className={barCls}>Dados para acesso ao sistema:</div>
          <div className="space-y-3 px-1">
            <div className="max-w-md">
              <label className="block text-[11px] font-bold text-[#222] mb-1">Cliente vinculado</label>
              <input
                list="sistema-clients-list"
                required
                maxLength={140}
                value={form.clienteNome}
                onChange={(e) => {
                  const val = e.target.value;
                  const match = clients.find((c) => c.razaoSocial === val);
                  setForm((p) => ({
                    ...p,
                    clienteNome: val,
                    clienteId: match?.id ?? '',
                  }));
                }}
                placeholder="Digite ou selecione o cliente cadastrado (#410)..."
                className="h-[28px] w-full bg-white border border-[#E53935] rounded-[1px] px-2 text-[12px] text-[#111] focus:outline-none focus:border-[#B71C1C]"
              />
              <datalist id="sistema-clients-list">
                {clients.map((c) => (
                  <option key={c.id} value={c.razaoSocial} />
                ))}
              </datalist>
            </div>

            <div>
              <div className="text-[11px] font-bold text-[#222] mb-1.5">Tipo de visualização</div>
              <div className="flex flex-wrap items-center gap-x-12 gap-y-1.5 text-[12px] text-[#222]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.visRemetente}
                    onChange={(e) => setForm((p) => ({ ...p, visRemetente: e.target.checked }))}
                  />
                  Remetente
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.visDestinatario}
                    onChange={(e) => setForm((p) => ({ ...p, visDestinatario: e.target.checked }))}
                  />
                  Destinatario
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.visTomador}
                    onChange={(e) => setForm((p) => ({ ...p, visTomador: e.target.checked }))}
                    className="accent-[#1565C0]"
                  />
                  Tomador
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.visControlador}
                    onChange={(e) => setForm((p) => ({ ...p, visControlador: e.target.checked }))}
                  />
                  Controlador
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-[#222] mb-1">Login</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={60}
                  value={form.login}
                  onChange={(e) => setForm((p) => ({ ...p, login: e.target.value }))}
                  className="h-[28px] w-full bg-white border border-[#E53935] rounded-[1px] px-2 text-[12px] text-[#111] font-mono"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-[#222] mb-1">Validade</label>
                <input
                  type="date"
                  value={form.validade}
                  onChange={(e) => setForm((p) => ({ ...p, validade: e.target.value }))}
                  className="h-[28px] w-full bg-white border border-[#A6B9D0] rounded-[1px] px-2 text-[12px] text-[#111] font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Permissões do usuário */}
        <div className="space-y-3 pt-1">
          <div className="text-[12px] font-bold text-[#111] border-b border-dotted border-[#777] pb-1">
            Permissões do usuário
          </div>

          <div className="space-y-4 px-1">
            {/* Relatórios */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-[#111]">Relatórios</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                <SimNaoSelect
                  label="Analise de Faturamento"
                  value={form.permAnaliseFaturamento}
                  onChange={(v) => setPerm('permAnaliseFaturamento', v)}
                />
                <SimNaoSelect
                  label="Grafico de Negocio"
                  value={form.permGraficoNegocio}
                  onChange={(v) => setPerm('permGraficoNegocio', v)}
                />
                <SimNaoSelect
                  label="Performance de Entrega"
                  value={form.permPerformanceEntrega}
                  onChange={(v) => setPerm('permPerformanceEntrega', v)}
                />
                <SimNaoSelect
                  label="Visualiza Tabela"
                  value={form.permVisualizaTabela}
                  onChange={(v) => setPerm('permVisualizaTabela', v)}
                />
                <SimNaoSelect
                  label="Estoque"
                  value={form.permEstoque}
                  onChange={(v) => setPerm('permEstoque', v)}
                />
              </div>
            </div>

            {/* Comercial */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-[#111]">Comercial</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                <SimNaoSelect
                  label="Emitir Cotação"
                  value={form.permEmitirCotacao}
                  onChange={(v) => setPerm('permEmitirCotacao', v)}
                />
                <SimNaoSelect
                  label="Visualiza Cotações"
                  value={form.permVisualizaCotacoes}
                  onChange={(v) => setPerm('permVisualizaCotacoes', v)}
                />
              </div>
            </div>

            {/* Operacional */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-[#111]">Operacional</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                <SimNaoSelect
                  label="Emite Coleta"
                  value={form.permEmiteColeta}
                  onChange={(v) => setPerm('permEmiteColeta', v)}
                />
                <SimNaoSelect
                  label="Visualiza Coletas Emitidas"
                  value={form.permVisualizaColetasEmitidas}
                  onChange={(v) => setPerm('permVisualizaColetasEmitidas', v)}
                />
                <SimNaoSelect
                  label="Visualiza Observações da minuta"
                  value={form.permVisualizaObsMinuta}
                  onChange={(v) => setPerm('permVisualizaObsMinuta', v)}
                />
                <SimNaoSelect
                  label="Visualiza anexos da remessa"
                  value={form.permVisualizaAnexos}
                  onChange={(v) => setPerm('permVisualizaAnexos', v)}
                />
                <SimNaoSelect
                  label="Download XML CT-e"
                  value={form.permDownloadXmlCte}
                  onChange={(v) => setPerm('permDownloadXmlCte', v)}
                />
                <SimNaoSelect
                  label="Imprimir Dacte"
                  value={form.permImprimirDacte}
                  onChange={(v) => setPerm('permImprimirDacte', v)}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#CCCCCC]">
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm({ ...EMPTY_FORM });
              }}
              className="h-[30px] px-4 bg-[#EFEFEF] border border-[#999] text-[#222] text-[11px] cursor-pointer"
            >
              Cancelar Edição
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="h-[30px] px-4 bg-white border border-[#2E7D32] text-[#1E6B24] font-bold text-[11px] inline-flex items-center gap-1.5 hover:bg-[#F1F8F1] cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : editingId ? 'Atualizar Usuário de Cliente' : 'Salvar Usuário de Cliente'}
          </button>
        </div>
      </form>

      {/* Saved client portal users table */}
      <div className="bg-white border border-[#B0B0B0] max-w-4xl overflow-x-auto">
        <div className="px-3 py-1.5 bg-[#F6F2E4] border-b border-[#C4C4C4] text-[11px] font-bold text-[#222]">
          Usuários de Clientes Cadastrados ({items.length})
        </div>
        {loading ? (
          <div className="p-4 text-[11px] text-[#666]">Carregando...</div>
        ) : items.length === 0 ? (
          <div className="p-4 text-[11px] text-[#666]">Nenhum usuário externo cadastrado ainda.</div>
        ) : (
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#EFEFEF] border-b border-[#D0D0D0]">
                <th className="py-1.5 px-3">Nome</th>
                <th className="py-1.5 px-3">Login / E-mail</th>
                <th className="py-1.5 px-3">Cliente Vinculado</th>
                <th className="py-1.5 px-3">Visualização</th>
                <th className="py-1.5 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {items.map((u) => {
                const vis = [
                  u.visRemetente ? 'Rem.' : '',
                  u.visDestinatario ? 'Dest.' : '',
                  u.visTomador ? 'Tom.' : '',
                  u.visControlador ? 'Ctrl.' : '',
                ]
                  .filter(Boolean)
                  .join(', ');
                return (
                  <tr key={u.id} className="hover:bg-[#F7F9FC]">
                    <td className="py-1.5 px-3 font-bold">{u.nomeCompleto}</td>
                    <td className="py-1.5 px-3 font-mono">
                      {u.login}
                      <div className="text-[10px] text-[#666]">{u.email}</div>
                    </td>
                    <td className="py-1.5 px-3">{u.clienteNome}</td>
                    <td className="py-1.5 px-3">{vis || '—'}</td>
                    <td className="py-1.5 px-3 text-right space-x-2">
                      <button type="button" onClick={() => handleEdit(u)} className="text-[#1C4978] cursor-pointer" title="Editar">
                        <Pencil className="w-3.5 h-3.5 inline" />
                      </button>
                      <button type="button" onClick={() => void handleDelete(u.id)} className="text-red-600 cursor-pointer" title="Excluir">
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
