import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CadastroGeral, CadastroGeralCategoria, TmsDataState } from '../../lib/types';
import {
  UFS,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatKg,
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

interface CategoryConfig {
  code: string;
  title: string;
  singular: string;
  description: string;
  idPrefix: string;
  nameLabel: string;
  namePlaceholder: string;
  fantasiaLabel?: string;
  docLabel?: string;
  docPlaceholder?: string;
  ieLabel?: string;
  codeLabel?: string;
  codePlaceholder?: string;
  subtipoLabel: string;
  subtipoOptions: string[];
  setorLabel?: string;
  setorPlaceholder?: string;
  contatoLabel?: string;
  contatoPlaceholder?: string;
  refLabel?: string;
  refPlaceholder?: string;
  dataLabel?: string;
  dataType?: 'date' | 'text';
  dataPlaceholder?: string;
  valorLabel?: string;
  valorPlaceholder?: string;
  showAddress?: boolean;
  showFleetSpecs?: boolean;
  showStatusSelect?: string[];
  flag1Label?: string;
  flag2Label?: string;
  showFilialSelect?: boolean;
  docColLabel: string;
  extraColLabel: string;
}

const CATEGORY_CONFIG: Record<CadastroGeralCategoria, CategoryConfig> = {
  fornecedor: {
    code: '412',
    title: 'Fornecedores',
    singular: 'Fornecedor',
    description: 'Cadastro de postos, oficinas, borracharias, seguradoras, pedágios e prestadores de serviço.',
    idPrefix: 'FOR',
    nameLabel: 'Razão Social / Nome',
    namePlaceholder: 'Ex.: Auto Posto Rodovia Sul Ltda',
    fantasiaLabel: 'Nome Fantasia',
    docLabel: 'CNPJ / CPF',
    docPlaceholder: '00.000.000/0001-00',
    ieLabel: 'Inscrição Estadual',
    codeLabel: 'Código interno',
    codePlaceholder: 'FOR-001',
    subtipoLabel: 'Categoria',
    subtipoOptions: ['Combustível', 'Oficina / Manutenção', 'Pneus / Borracharia', 'Pedágio', 'Seguradora', 'Peças', 'TI / Sistemas', 'Serviços Gerais'],
    setorLabel: 'Condição de Pagamento',
    setorPlaceholder: 'Ex.: 28 dias / Boleto',
    contatoLabel: 'Pessoa de contato',
    contatoPlaceholder: 'Nome do responsável comercial',
    refLabel: 'Banco / Chave PIX',
    refPlaceholder: 'Chave PIX ou dados bancários',
    showAddress: true,
    docColLabel: 'CNPJ / CPF',
    extraColLabel: 'Contato / Cidade',
  },
  funcionario: {
    code: '414',
    title: 'Funcionários',
    singular: 'Funcionário',
    description: 'Cadastro de colaboradores administrativos, operacionais, comerciais e de pátio.',
    idPrefix: 'FUN',
    nameLabel: 'Nome completo',
    namePlaceholder: 'Ex.: Mariana Oliveira Souza',
    docLabel: 'CPF',
    docPlaceholder: '000.000.000-00',
    ieLabel: 'RG',
    codeLabel: 'Matrícula',
    codePlaceholder: 'MAT-001',
    subtipoLabel: 'Cargo / Função',
    subtipoOptions: ['Aux. Administrativo', 'Aux. Operacional', 'Aux. Financeiro', 'Assistente SAC', 'Conferente', 'Ajudante de Entrega', 'Ajudante de Estoque', 'Vendedor / Comercial', 'Supervisor', 'Gerente', 'Diretor', 'Mecânico', 'TI / Suporte'],
    setorLabel: 'Setor / Departamento',
    setorPlaceholder: 'Ex.: Operacional, Financeiro, Expedição',
    contatoLabel: 'Unidade / Filial',
    contatoPlaceholder: 'Ex.: Matriz SP',
    refLabel: 'Banco / Chave PIX',
    refPlaceholder: 'Chave PIX p/ folha',
    dataLabel: 'Data de admissão',
    dataType: 'date',
    valorLabel: 'Salário base (R$)',
    valorPlaceholder: '0.00',
    showAddress: true,
    docColLabel: 'CPF',
    extraColLabel: 'Setor / Admissão',
  },
  carreta: {
    code: '436',
    title: 'Carretas / Reboques',
    singular: 'Carreta / Reboque',
    description: 'Cadastro de semirreboques, baús, siders, pranchas, graneleiros e dollys vinculados à frota.',
    idPrefix: 'CAR',
    nameLabel: 'Identificação / Descrição',
    namePlaceholder: 'Ex.: Carreta Baú 15m — Randon 2023',
    docLabel: 'Placa',
    docPlaceholder: 'ABC1D23',
    codeLabel: 'Frota / Prefixo',
    codePlaceholder: 'CR-01',
    subtipoLabel: 'Tipo de Carreta',
    subtipoOptions: ['Baú Seco', 'Baú Frigorífico', 'Sider', 'Graneleira', 'Prancha', 'Bitrem', 'Rodotrem', 'Porta-Container', 'Tanque', 'Dolly'],
    setorLabel: 'Vínculo',
    setorPlaceholder: 'Própria, Agregada ou Terceiro',
    contatoLabel: 'Proprietário / Agregado',
    contatoPlaceholder: 'Nome do proprietário ou empresa',
    refLabel: 'RENAVAM / Chassi',
    refPlaceholder: 'Nº RENAVAM',
    dataLabel: 'Ano fab./modelo',
    dataType: 'text',
    dataPlaceholder: '2022/2023',
    showFleetSpecs: true,
    showStatusSelect: ['Disponível', 'Em viagem', 'Manutenção', 'Inativo'],
    flag1Label: 'Possui rastreador / isca',
    flag2Label: 'Refrigeração / Termoking',
    docColLabel: 'Placa',
    extraColLabel: 'Capacidade / Eixos',
  },
  filial: {
    code: '416',
    title: 'Filiais',
    singular: 'Filial',
    description: 'Cadastro das filiais fiscais (CNPJ, IE e endereço) que emitem CT-e, minutas e MDF-e.',
    idPrefix: 'FIL',
    nameLabel: 'Razão Social / Nome da Filial',
    namePlaceholder: 'Ex.: Filial Curitiba — PR',
    fantasiaLabel: 'Nome Fantasia / Apelido',
    docLabel: 'CNPJ',
    docPlaceholder: '00.000.000/0002-00',
    ieLabel: 'Inscrição Estadual',
    codeLabel: 'Sigla / Código',
    codePlaceholder: 'CTB',
    subtipoLabel: 'Tipo',
    subtipoOptions: ['Matriz', 'Filial Fiscal', 'Filial Operacional', 'Escritório Comercial'],
    setorLabel: 'Regime / Série CT-e',
    setorPlaceholder: 'Ex.: Série 1',
    contatoLabel: 'Gerente / Responsável',
    contatoPlaceholder: 'Nome do responsável pela filial',
    refLabel: 'RNTRC / Código ANTT',
    refPlaceholder: 'RNTRC da filial',
    showAddress: true,
    docColLabel: 'CNPJ',
    extraColLabel: 'Cidade / Responsável',
  },
  unidade: {
    code: '418',
    title: 'Unidades Operacionais',
    singular: 'Unidade Operacional',
    description: 'CDs, hubs, cross-dockings, bases de coleta/entrega e pontos de apoio operacionais.',
    idPrefix: 'UNI',
    nameLabel: 'Nome da Unidade',
    namePlaceholder: 'Ex.: CD Guarulhos — Cross-Docking',
    codeLabel: 'Sigla',
    codePlaceholder: 'GRU-01',
    subtipoLabel: 'Tipo de Unidade',
    subtipoOptions: ['Centro de Distribuição (CD)', 'Hub Regional', 'Cross-Docking', 'Base Coleta / Entrega', 'Ponto de Apoio', 'Base Aeroportuária'],
    contatoLabel: 'Responsável operacional',
    contatoPlaceholder: 'Coordenador ou encarregado',
    refLabel: 'Horário de funcionamento',
    refPlaceholder: 'Ex.: Seg-Sex 07:00 às 19:00',
    showFilialSelect: true,
    showAddress: true,
    docColLabel: 'Sigla / Filial',
    extraColLabel: 'Cidade / Horário',
  },
  tipo_mercadoria: {
    code: '420',
    title: 'Tipos de Mercadorias',
    singular: 'Tipo de Mercadoria',
    description: 'Classificação de naturezas de carga, embalagens padrão, fator de cubagem e requisitos especiais.',
    idPrefix: 'MER',
    nameLabel: 'Descrição do Tipo de Mercadoria',
    namePlaceholder: 'Ex.: Eletrônicos e Equipamentos de TI',
    codeLabel: 'Código',
    codePlaceholder: 'MER-01',
    subtipoLabel: 'Natureza da Carga',
    subtipoOptions: ['Carga Geral', 'Frágil', 'Refrigerada / Fria', 'Perecível', 'Químico / Perigoso', 'Eletrônicos', 'Farmacêutica', 'Líquido', 'Alimentos Secos', 'Máquinas / Peças', 'Têxtil', 'Documentos'],
    setorLabel: 'Embalagem padrão',
    setorPlaceholder: 'Ex.: Caixa papelão, Pallet, Tambor, Saco',
    refLabel: 'NCM / Código ONU',
    refPlaceholder: 'Ex.: 8471.30 / ONU 1203',
    valorLabel: 'Fator de cubagem (kg/m³)',
    valorPlaceholder: '300',
    flag1Label: 'Carga perigosa (MOPP / ONU)',
    flag2Label: 'Exige refrigeração / temperatura controlada',
    docColLabel: 'Código',
    extraColLabel: 'Embalagem / Cubagem',
  },
};

const EMPTY_FORM = {
  codigo: '',
  nome: '',
  nomeFantasia: '',
  documento: '',
  ie: '',
  subtipo: '',
  setor: '',
  contato: '',
  telefone: '',
  email: '',
  cep: '',
  endereco: '',
  bairro: '',
  cidade: '',
  uf: 'SP',
  referencia: '',
  dataRef: '',
  statusLabel: 'Disponível',
  valorNum: '',
  capacidadeKg: '',
  capacidadeM3: '',
  eixos: '',
  flag1: false,
  flag2: false,
  ativo: true,
  observacoes: '',
};

export function CadastroGeralView({
  uid,
  data,
  categoria,
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  categoria: CadastroGeralCategoria;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const cfg = CATEGORY_CONFIG[categoria];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativos' | 'inativos'>('todos');
  const [subtipoFilter, setSubtipoFilter] = useState('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CadastroGeral | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, subtipo: cfg.subtipoOptions[0] ?? '' });
  const [saving, setSaving] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);

  const items = useMemo(
    () => (data.cadastrosGerais ?? []).filter((item) => item.categoria === categoria),
    [data.cadastrosGerais, categoria],
  );

  const filiais = useMemo(
    () => (data.cadastrosGerais ?? []).filter((item) => item.categoria === 'filial' && item.ativo),
    [data.cadastrosGerais],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'ativos' && !item.ativo) return false;
      if (statusFilter === 'inativos' && item.ativo) return false;
      if (subtipoFilter !== 'todos' && item.subtipo !== subtipoFilter) return false;
      if (!q) return true;
      return [
        item.codigo ?? '',
        item.nome,
        item.nomeFantasia ?? '',
        item.documento ?? '',
        item.subtipo ?? '',
        item.setor ?? '',
        item.contato ?? '',
        item.cidade ?? '',
        item.uf ?? '',
        item.referencia ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [items, search, statusFilter, subtipoFilter]);

  const ativosCount = items.filter((i) => i.ativo).length;

  const openNew = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      subtipo: cfg.subtipoOptions[0] ?? '',
      statusLabel: cfg.showStatusSelect?.[0] ?? '',
      valorNum: categoria === 'tipo_mercadoria' ? '300' : '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: CadastroGeral) => {
    setEditing(item);
    setForm({
      codigo: item.codigo ?? '',
      nome: item.nome ?? '',
      nomeFantasia: item.nomeFantasia ?? '',
      documento: item.documento ?? '',
      ie: item.ie ?? '',
      subtipo: item.subtipo ?? cfg.subtipoOptions[0] ?? '',
      setor: item.setor ?? '',
      contato: item.contato ?? '',
      telefone: item.telefone ?? '',
      email: item.email ?? '',
      cep: item.cep ?? '',
      endereco: item.endereco ?? '',
      bairro: item.bairro ?? '',
      cidade: item.cidade ?? '',
      uf: item.uf ?? 'SP',
      referencia: item.referencia ?? '',
      dataRef: item.dataRef ?? '',
      statusLabel: item.statusLabel ?? cfg.showStatusSelect?.[0] ?? '',
      valorNum: item.valorNum !== undefined && item.valorNum > 0 ? String(item.valorNum) : '',
      capacidadeKg: item.capacidadeKg !== undefined && item.capacidadeKg > 0 ? String(item.capacidadeKg) : '',
      capacidadeM3: item.capacidadeM3 !== undefined && item.capacidadeM3 > 0 ? String(item.capacidadeM3) : '',
      eixos: item.eixos !== undefined && item.eixos > 0 ? String(item.eixos) : '',
      flag1: Boolean(item.flag1),
      flag2: Boolean(item.flag2),
      ativo: item.ativo,
      observacoes: item.observacoes ?? '',
    });
    setModalOpen(true);
  };

  const handleLookupCep = async () => {
    const digits = form.cep.replace(/\D/g, '');
    if (digits.length !== 8) {
      onNotify('Informe um CEP válido com 8 dígitos.', 'error');
      return;
    }
    setCepLoading(true);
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
      setForm((prev) => ({
        ...prev,
        endereco: json.logradouro || prev.endereco,
        bairro: json.bairro || prev.bairro,
        cidade: json.localidade || prev.cidade,
        uf: (json.uf || prev.uf).toUpperCase().slice(0, 2),
      }));
      onNotify('Endereço preenchido pelo CEP.');
    } catch {
      onNotify('Falha ao consultar CEP.', 'error');
    } finally {
      setCepLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeClean = clampStr(form.nome, 140);
    if (nomeClean.length < 2) {
      onNotify(`Informe ${cfg.nameLabel.toLowerCase()} (mínimo 2 caracteres).`, 'error');
      return;
    }
    setSaving(true);
    try {
      const ufClean = form.uf.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
      const docVal =
        categoria === 'carreta'
          ? clampStr(form.documento.toUpperCase().replace(/[^A-Z0-9-]/g, ''), 30)
          : clampStr(form.documento, 30);

      const payload = {
        codigo: clampStr(form.codigo, 30),
        nome: nomeClean,
        nomeFantasia: clampStr(form.nomeFantasia, 140),
        documento: docVal,
        ie: clampStr(form.ie, 30),
        subtipo: clampStr(form.subtipo, 60),
        setor: clampStr(form.setor, 80),
        contato: clampStr(form.contato, 120),
        telefone: clampStr(form.telefone, 30),
        email: clampStr(form.email, 120),
        cep: clampStr(form.cep, 15),
        endereco: clampStr(form.endereco, 180),
        bairro: clampStr(form.bairro, 80),
        cidade: clampStr(form.cidade, 80),
        uf: ufClean.length === 2 ? ufClean : '',
        referencia: clampStr(form.referencia, 120),
        dataRef: clampStr(form.dataRef, 20),
        statusLabel: clampStr(form.statusLabel, 30),
        valorNum: clampNum(form.valorNum || 0, 10000000),
        capacidadeKg: clampNum(form.capacidadeKg || 0, 1000000),
        capacidadeM3: clampNum(form.capacidadeM3 || 0, 10000),
        eixos: Math.round(clampNum(form.eixos || 0, 30)),
        flag1: Boolean(form.flag1),
        flag2: Boolean(form.flag2),
        ativo: Boolean(form.ativo),
        observacoes: clampStr(form.observacoes, 400),
      };

      if (editing) {
        await updateRecord('cadastros_gerais', editing.id, payload);
        onNotify(`${cfg.singular} "${nomeClean}" atualizado.`);
      } else {
        await createRecord('cadastros_gerais', generateDocId(cfg.idPrefix), uid, {
          categoria,
          ...payload,
        });
        onNotify(`${cfg.singular} "${nomeClean}" cadastrado com sucesso!`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, `Erro ao salvar ${cfg.singular.toLowerCase()}.`), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAtivo = async (item: CadastroGeral) => {
    try {
      await updateRecord('cadastros_gerais', item.id, { ativo: !item.ativo });
      await onRefresh();
      onNotify(`${cfg.singular} "${item.nome}" ${item.ativo ? 'inativado' : 'ativado'}.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao alterar status.'), 'error');
    }
  };

  const handleDelete = async (item: CadastroGeral) => {
    try {
      await deleteRecord('cadastros_gerais', item.id);
      await onRefresh();
      onNotify(`${cfg.singular} "${item.nome}" excluído.`);
    } catch (err) {
      onNotify(formatFirestoreErrorMessage(err, 'Erro ao excluir registro.'), 'error');
    }
  };

  const handleExport = () => {
    exportToCsv(
      `cadastro_${categoria}.csv`,
      ['Codigo', 'Nome', cfg.docColLabel, cfg.subtipoLabel, 'Setor', 'Contato', 'Telefone', 'Email', 'Cidade', 'UF', 'Status'],
      filtered.map((i) => [
        i.codigo ?? '',
        i.nome,
        i.documento ?? '',
        i.subtipo ?? '',
        i.setor ?? '',
        i.contato ?? '',
        i.telefone ?? '',
        i.email ?? '',
        i.cidade ?? '',
        i.uf ?? '',
        i.ativo ? 'Ativo' : 'Inativo',
      ]),
    );
  };

  return (
    <div className="space-y-3">
      <PageHeader
        code={cfg.code}
        moduleName="Cadastro"
        title={cfg.title}
        description={cfg.description}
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
              Novo {cfg.singular}
            </button>
          </div>
        }
      />

      {/* Filtros e busca */}
      <div className="bg-white border border-[#CBD5E1] rounded-lg p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar ${cfg.title.toLowerCase()} por nome, código, documento ou cidade...`}
            className={`${inputCls} pl-8`}
          />
        </div>
        <select
          value={subtipoFilter}
          onChange={(e) => setSubtipoFilter(e.target.value)}
          className="px-2 py-1 text-[12px] text-[#0F172A] bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] min-w-[160px] shrink-0"
        >
          <option value="todos">Todos ({cfg.subtipoLabel})</option>
          {cfg.subtipoOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <div className="inline-flex rounded border border-[#CBD5E1] overflow-hidden text-xs">
          {(['todos', 'ativos', 'inativos'] as const).map((st) => (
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
              {st}
            </button>
          ))}
        </div>
        {(search || statusFilter !== 'todos' || subtipoFilter !== 'todos') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('todos');
              setSubtipoFilter('todos');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Limpar
          </button>
        )}
        <span className="ml-auto text-[11px] font-mono text-slate-500">
          {ativosCount} ativo(s) · {items.length} total
        </span>
      </div>

      <Panel>
        {filtered.length === 0 ? (
          <EmptyState
            title={`Nenhum(a) ${cfg.singular.toLowerCase()} encontrado(a)`}
            description={
              items.length === 0
                ? `Clique em "Novo ${cfg.singular}" para iniciar o cadastro.`
                : 'Nenhum registro corresponde aos filtros aplicados.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                  <th className="py-2.5 px-3">Nome / Identificação</th>
                  <th className="py-2.5 px-3">{cfg.docColLabel}</th>
                  <th className="py-2.5 px-3">{cfg.subtipoLabel}</th>
                  <th className="py-2.5 px-3">{cfg.extraColLabel}</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-xs">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-[#F5F9FF] ${!item.ativo ? 'opacity-65 bg-slate-50' : ''}`}
                  >
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        {item.codigo && (
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EAF2FA] text-[#0B4F9C] border border-[#BFD7F0]">
                            {item.codigo}
                          </span>
                        )}
                        <span className="font-semibold text-[#232E36]">{item.nome}</span>
                      </div>
                      {item.nomeFantasia && (
                        <div className="text-[11px] text-slate-500">{item.nomeFantasia}</div>
                      )}
                      {categoria === 'tipo_mercadoria' && (item.flag1 || item.flag2) && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.flag1 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-red-50 text-red-700 border border-red-200">
                              Perigosa / ONU
                            </span>
                          )}
                          {item.flag2 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-cyan-50 text-cyan-800 border border-cyan-200">
                              Refrigerada
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {categoria === 'unidade'
                        ? `${item.codigo || '—'}${item.setor ? ` · ${item.setor}` : ''}`
                        : categoria === 'tipo_mercadoria'
                          ? item.codigo || '—'
                          : item.documento || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      {item.subtipo || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {categoria === 'carreta' ? (
                        <div className="font-mono text-[11px]">
                          {item.capacidadeKg ? formatKg(item.capacidadeKg) : '—'}
                          {item.capacidadeM3 ? ` · ${item.capacidadeM3} m³` : ''}
                          {item.eixos ? ` · ${item.eixos} eixos` : ''}
                        </div>
                      ) : categoria === 'tipo_mercadoria' ? (
                        <div className="text-[11px]">
                          {item.setor || '—'}
                          {item.valorNum ? ` · ${item.valorNum} kg/m³` : ''}
                        </div>
                      ) : categoria === 'funcionario' ? (
                        <div className="text-[11px]">
                          <div>{item.setor || '—'}</div>
                          <div className="text-slate-500 font-mono">
                            {item.dataRef || item.telefone || '—'}
                            {item.valorNum ? ` · ${formatBRL(item.valorNum)}` : ''}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px]">
                          <div>
                            {item.cidade ? `${item.cidade}${item.uf ? ` / ${item.uf}` : ''}` : '—'}
                          </div>
                          <div className="text-slate-500 truncate max-w-[210px]">
                            {item.contato || item.telefone || item.referencia || '—'}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                          item.ativo
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {cfg.showStatusSelect && item.statusLabel
                          ? item.statusLabel
                          : item.ativo
                            ? 'Ativo'
                            : 'Inativo'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        title="Editar"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#0B4F9C] hover:bg-blue-50 rounded cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleAtivo(item)}
                        title={item.ativo ? 'Inativar' : 'Ativar'}
                        className="inline-flex items-center p-1 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        title="Excluir"
                        className="inline-flex items-center p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <ModalShell
        open={modalOpen}
        title={`${editing ? 'Editar' : 'Novo'} ${cfg.singular}`}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            {cfg.codeLabel && (
              <div className="sm:col-span-3">
                <Field label={cfg.codeLabel}>
                  <input
                    value={form.codigo}
                    onChange={(e) => setForm((p) => ({ ...p, codigo: e.target.value }))}
                    placeholder={cfg.codePlaceholder}
                    maxLength={30}
                    className={`${inputCls} font-mono uppercase`}
                  />
                </Field>
              </div>
            )}
            <div className={cfg.codeLabel ? 'sm:col-span-9' : 'sm:col-span-12'}>
              <Field label={cfg.nameLabel} required>
                <input
                  required
                  value={form.nome}
                  onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))}
                  placeholder={cfg.namePlaceholder}
                  maxLength={140}
                  className={inputCls}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {cfg.fantasiaLabel && (
              <Field label={cfg.fantasiaLabel}>
                <input
                  value={form.nomeFantasia}
                  onChange={(e) => setForm((p) => ({ ...p, nomeFantasia: e.target.value }))}
                  maxLength={140}
                  className={inputCls}
                />
              </Field>
            )}
            {cfg.docLabel && (
              <Field label={cfg.docLabel}>
                <input
                  value={form.documento}
                  onChange={(e) => setForm((p) => ({ ...p, documento: e.target.value }))}
                  placeholder={cfg.docPlaceholder}
                  maxLength={30}
                  className={`${inputCls} font-mono ${categoria === 'carreta' ? 'uppercase' : ''}`}
                />
              </Field>
            )}
            {cfg.ieLabel && (
              <Field label={cfg.ieLabel}>
                <input
                  value={form.ie}
                  onChange={(e) => setForm((p) => ({ ...p, ie: e.target.value }))}
                  maxLength={30}
                  className={`${inputCls} font-mono`}
                />
              </Field>
            )}
            <Field label={cfg.subtipoLabel}>
              <select
                value={form.subtipo}
                onChange={(e) => setForm((p) => ({ ...p, subtipo: e.target.value }))}
                className={inputCls}
              >
                {cfg.subtipoOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </Field>
            {cfg.showFilialSelect && (
              <Field label="Filial vinculada">
                <select
                  value={form.setor}
                  onChange={(e) => setForm((p) => ({ ...p, setor: e.target.value }))}
                  className={inputCls}
                >
                  <option value="">Matriz / Sem vínculo</option>
                  {filiais.map((f) => (
                    <option key={f.id} value={f.codigo || f.nome}>
                      {f.codigo ? `${f.codigo} — ` : ''}{f.nome}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {cfg.setorLabel && !cfg.showFilialSelect && (
              <Field label={cfg.setorLabel}>
                <input
                  value={form.setor}
                  onChange={(e) => setForm((p) => ({ ...p, setor: e.target.value }))}
                  placeholder={cfg.setorPlaceholder}
                  maxLength={80}
                  className={inputCls}
                />
              </Field>
            )}
            {cfg.showStatusSelect && (
              <Field label="Situação operacional">
                <select
                  value={form.statusLabel}
                  onChange={(e) => setForm((p) => ({ ...p, statusLabel: e.target.value }))}
                  className={inputCls}
                >
                  {cfg.showStatusSelect.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          {cfg.showFleetSpecs && (
            <div className="grid grid-cols-3 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
              <Field label="Eixos">
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={form.eixos}
                  onChange={(e) => setForm((p) => ({ ...p, eixos: e.target.value }))}
                  placeholder="3"
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <Field label="Capacidade (kg)">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.capacidadeKg}
                  onChange={(e) => setForm((p) => ({ ...p, capacidadeKg: e.target.value }))}
                  placeholder="25000"
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <Field label="Capacidade (m³)">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.capacidadeM3}
                  onChange={(e) => setForm((p) => ({ ...p, capacidadeM3: e.target.value }))}
                  placeholder="90"
                  className={`${inputCls} font-mono`}
                />
              </Field>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {cfg.contatoLabel && (
              <Field label={cfg.contatoLabel}>
                <input
                  value={form.contato}
                  onChange={(e) => setForm((p) => ({ ...p, contato: e.target.value }))}
                  placeholder={cfg.contatoPlaceholder}
                  maxLength={120}
                  className={inputCls}
                />
              </Field>
            )}
            {categoria !== 'tipo_mercadoria' && categoria !== 'carreta' && (
              <>
                <Field label="Telefone / WhatsApp">
                  <input
                    value={form.telefone}
                    onChange={(e) => setForm((p) => ({ ...p, telefone: e.target.value }))}
                    placeholder="(11) 99999-9999"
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
              </>
            )}
            {cfg.refLabel && (
              <Field label={cfg.refLabel}>
                <input
                  value={form.referencia}
                  onChange={(e) => setForm((p) => ({ ...p, referencia: e.target.value }))}
                  placeholder={cfg.refPlaceholder}
                  maxLength={120}
                  className={inputCls}
                />
              </Field>
            )}
            {cfg.dataLabel && (
              <Field label={cfg.dataLabel}>
                <input
                  type={cfg.dataType || 'text'}
                  value={form.dataRef}
                  onChange={(e) => setForm((p) => ({ ...p, dataRef: e.target.value }))}
                  placeholder={cfg.dataPlaceholder}
                  maxLength={20}
                  className={`${inputCls} font-mono`}
                />
              </Field>
            )}
            {cfg.valorLabel && (
              <Field label={cfg.valorLabel}>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.valorNum}
                  onChange={(e) => setForm((p) => ({ ...p, valorNum: e.target.value }))}
                  placeholder={cfg.valorPlaceholder}
                  className={`${inputCls} font-mono`}
                />
              </Field>
            )}
          </div>

          {cfg.showAddress && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-3">
                  <Field label="CEP">
                    <div className="flex gap-1">
                      <input
                        value={form.cep}
                        onChange={(e) => setForm((p) => ({ ...p, cep: e.target.value }))}
                        placeholder="00000-000"
                        maxLength={15}
                        className={`${inputCls} font-mono`}
                      />
                      <button
                        type="button"
                        disabled={cepLoading}
                        onClick={() => void handleLookupCep()}
                        className="px-2 text-[10px] font-bold bg-[#0B4F9C] hover:bg-[#083B75] text-white rounded cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {cepLoading ? '...' : 'OK'}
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
                  <Field label="Cidade">
                    <input
                      value={form.cidade}
                      onChange={(e) => setForm((p) => ({ ...p, cidade: e.target.value }))}
                      maxLength={80}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="UF">
                    <select
                      value={form.uf}
                      onChange={(e) => setForm((p) => ({ ...p, uf: e.target.value }))}
                      className={inputCls}
                    >
                      <option value="">—</option>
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
          )}

          {(cfg.flag1Label || cfg.flag2Label) && (
            <div className="flex flex-wrap gap-4 pt-1">
              {cfg.flag1Label && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#232E36] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.flag1}
                    onChange={(e) => setForm((p) => ({ ...p, flag1: e.target.checked }))}
                    className="accent-[#0B4F9C]"
                  />
                  {cfg.flag1Label}
                </label>
              )}
              {cfg.flag2Label && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#232E36] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.flag2}
                    onChange={(e) => setForm((p) => ({ ...p, flag2: e.target.checked }))}
                    className="accent-[#0B4F9C]"
                  />
                  {cfg.flag2Label}
                </label>
              )}
            </div>
          )}

          <Field label="Observações">
            <textarea
              rows={2}
              maxLength={400}
              value={form.observacoes}
              onChange={(e) => setForm((p) => ({ ...p, observacoes: e.target.value }))}
              className={inputCls}
            />
          </Field>

          <div className="flex items-center justify-between pt-3 border-t border-[#EEF2F6]">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#232E36] cursor-pointer">
              <input
                type="checkbox"
                checked={form.ativo}
                onChange={(e) => setForm((p) => ({ ...p, ativo: e.target.checked }))}
                className="accent-emerald-600"
              />
              Cadastro ativo
            </label>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={btnPrimaryCls}>
                {saving ? 'Salvando...' : editing ? 'Salvar alterações' : `Cadastrar ${cfg.singular}`}
              </button>
            </div>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
