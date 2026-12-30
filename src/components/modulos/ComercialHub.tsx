import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Calculator,
  FileSpreadsheet,
  Globe,
  Headset,
  Megaphone,
  Plus,
  PlusSquare,
  Search,
  Table2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { createColetaFromCotacao, createRecord, updateRecord } from '../../lib/tmsService';
import {
  APPROVAL_CHANNEL_LABEL,
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  generateApprovalToken,
  nextCotacaoNumero,
  todayISO,
} from '../../lib/tmsUtils';
import {
  Client,
  Cotacao,
  CotacaoApprovalChannel,
  CrmUsuario,
  MinutaPrefill,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import { CotacaoApprovalModal } from '../CotacaoApprovalModal';
import { ClientesScreen } from '../screens/CadastrosScreens';
import { CotacoesScreen, TabelasScreen } from '../screens/ComercialScreens';
import { CrmComercialScreen } from '../screens/CrmComercialScreen';
import { CotacaoFreteClassic } from '../comercial/CotacaoFreteClassic';
import { usePermissions } from '../PermissionsContext';
import { ModuleMenuTab, ModuleTopNav } from './ModuleTopNav';

const COMERCIAL_TABS: ModuleMenuTab[] = [
  {
    key: 'cotacoes',
    label: 'Cotações',
    icon: <Calculator className="w-3.5 h-3.5 text-[#666]" />,
    items: [
      { code: '026', label: '026 - Criar Cotação' },
      { code: '027', label: '027 - Ver Cotações' },
      { code: '366', label: '366 - Copiar Cotação' },
      { code: '405', label: '405 - Cotação em Lote' },
      { code: '404', label: '404 - Cotações por Minuta' },
      { code: '410', label: '410 - Motivo Reprovação' },
      { code: '684', label: '684 - Gestão de Descontos' },
      { code: '701', label: '701 - Auditar Cotação' },
      { code: '177', label: '177 - Importar Cotação em Lote' },
    ],
  },
  { key: 'clientes', label: 'Clientes', icon: <Users className="w-3.5 h-3.5 text-[#1565C0]" /> },
  { key: 'campanha', label: 'Campanha', icon: <Megaphone className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'tabelas', label: 'Tabelas', icon: <Table2 className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'servicos', label: 'Serviços', icon: <Globe className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'vendedor', label: 'Vendedor', icon: <Briefcase className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'crm', label: 'CRM', icon: <Headset className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'adicional', label: 'Adicional Minuta', icon: <PlusSquare className="w-3.5 h-3.5 text-[#666]" /> },
  { key: 'relatorios', label: 'Relatórios', icon: <FileSpreadsheet className="w-3.5 h-3.5 text-[#666]" /> },
];

interface SimpleAuxItem {
  id: string;
  codigo: string;
  nome: string;
  detalhe: string;
  valor: string;
  status: 'ATIVO' | 'INATIVO';
}

function loadAux(key: string): SimpleAuxItem[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as SimpleAuxItem[]) : [];
  } catch {
    return [];
  }
}

function saveAux(key: string, items: SimpleAuxItem[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function ComercialAuxView({
  storageKey,
  title,
  detailLabel,
  valueLabel,
  onNotify,
}: {
  storageKey: string;
  title: string;
  detailLabel: string;
  valueLabel: string;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [items, setItems] = useState<SimpleAuxItem[]>(() => loadAux(storageKey));
  const [nome, setNome] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [valor, setValor] = useState('');
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items.filter(
      (i) => !t || i.nome.toLowerCase().includes(t) || i.detalhe.toLowerCase().includes(t),
    );
  }, [items, q]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    const next: SimpleAuxItem[] = [
      {
        id: `${Date.now()}`,
        codigo: String(items.length + 1).padStart(3, '0'),
        nome: nome.trim().toUpperCase(),
        detalhe: detalhe.trim().toUpperCase(),
        valor: valor.trim(),
        status: 'ATIVO',
      },
      ...items,
    ];
    setItems(next);
    saveAux(storageKey, next);
    setNome('');
    setDetalhe('');
    setValor('');
    onNotify(`Registro salvo em ${title}.`);
  };

  const handleDelete = (id: string) => {
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    saveAux(storageKey, next);
  };

  return (
    <div className="space-y-2 text-[#222]">
      <div className="bg-white border border-[#C8C8C8] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#888] pb-1 mb-2">
          <h2 className="text-[13px] font-bold text-[#111]">{title}</h2>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtrar..."
            className="h-[24px] w-[180px] border border-[#B8B8B8] px-2 text-[11px] outline-none"
          />
        </div>
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-bold mb-0.5">Nome / Descrição</label>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
              className="h-[24px] w-full border border-[#E05252] px-1.5 text-[11px] outline-none"
            />
          </div>
          <div className="w-[200px]">
            <label className="block text-[10px] font-bold mb-0.5">{detailLabel}</label>
            <input
              value={detalhe}
              onChange={(e) => setDetalhe(e.target.value)}
              className="h-[24px] w-full border border-[#B8B8B8] px-1.5 text-[11px] outline-none"
            />
          </div>
          <div className="w-[120px]">
            <label className="block text-[10px] font-bold mb-0.5">{valueLabel}</label>
            <input
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              className="h-[24px] w-full border border-[#B8B8B8] px-1.5 text-[11px] outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-[24px] px-3 bg-white border border-[#9E8B45] text-[#6B5B1E] hover:bg-[#FAF6E8] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Incluir
          </button>
        </form>
      </div>

      <div className="bg-white border border-[#B0B0B0] overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="px-2 py-1.5 text-left w-14 border-r border-[#D6D2C4]">COD</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">NOME</th>
              <th className="px-2 py-1.5 text-left border-r border-[#D6D2C4]">{detailLabel.toUpperCase()}</th>
              <th className="px-2 py-1.5 text-right w-28 border-r border-[#D6D2C4]">{valueLabel.toUpperCase()}</th>
              <th className="px-2 py-1.5 text-center w-20 border-r border-[#D6D2C4]">STATUS</th>
              <th className="px-2 py-1.5 text-center w-12">AÇÃO</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[#666]">Nenhum registro cadastrado.</td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#EBF3FB]">
                  <td className="px-2 py-1.5 font-mono border-r border-[#EAEAEA]">{item.codigo}</td>
                  <td className="px-2 py-1.5 font-semibold border-r border-[#EAEAEA]">{item.nome}</td>
                  <td className="px-2 py-1.5 border-r border-[#EAEAEA]">{item.detalhe || '—'}</td>
                  <td className="px-2 py-1.5 text-right font-mono border-r border-[#EAEAEA]">{item.valor || '—'}</td>
                  <td className="px-2 py-1.5 text-center font-bold text-[#15803D] border-r border-[#EAEAEA]">{item.status}</td>
                  <td className="px-2 py-1.5 text-center">
                    <button type="button" onClick={() => handleDelete(item.id)} className="text-red-600 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface PartyFields {
  doc: string;
  nome: string;
  km: string;
  endereco: string;
  complemento: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  contato: string;
  fone: string;
}

const EMPTY_PARTY: PartyFields = {
  doc: '',
  nome: '',
  km: '',
  endereco: '',
  complemento: '',
  numero: '',
  bairro: '',
  cidade: '',
  uf: '',
  cep: '',
  contato: '',
  fone: '',
};

function ClientPickerModal({
  clients,
  title,
  onPick,
  onClose,
}: {
  clients: Client[];
  title: string;
  onPick: (c: Client) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return clients.filter(
      (c) =>
        !t ||
        c.razaoSocial.toLowerCase().includes(t) ||
        (c.nomeFantasia || '').toLowerCase().includes(t) ||
        c.documento.toLowerCase().includes(t) ||
        c.cidade.toLowerCase().includes(t),
    );
  }, [clients, q]);

  return (
    <div className="fixed inset-0 z-[120] bg-black/40 flex items-center justify-center p-3">
      <div className="w-full max-w-2xl bg-white border border-[#555] shadow-xl flex flex-col max-h-[80vh]">
        <div className="bg-[#EFEFEF] border-b border-[#B8B8B8] px-3 py-2 flex items-center justify-between">
          <span className="text-[12px] font-bold text-[#111]">{title}</span>
          <button type="button" onClick={onClose} className="p-0.5 hover:bg-[#DDD] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-2.5 border-b border-[#DCDCDC] flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-[#666]" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Pesquisar por Razão Social, CNPJ/CPF ou Cidade..."
            className="flex-1 h-[24px] border border-[#B8B8B8] px-2 text-[11px] outline-none"
          />
        </div>
        <div className="overflow-y-auto flex-1">
          <table className="w-full border-collapse text-[11px]">
            <thead className="sticky top-0 bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <tr>
                <th className="px-2 py-1.5 text-left">CNPJ / CPF</th>
                <th className="px-2 py-1.5 text-left">RAZÃO SOCIAL</th>
                <th className="px-2 py-1.5 text-left">CIDADE / UF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-6 text-center text-[#666]">Nenhum cliente encontrado.</td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => onPick(c)}
                    className="hover:bg-[#DCEBFA] cursor-pointer"
                  >
                    <td className="px-2 py-1.5 font-mono">{c.documento}</td>
                    <td className="px-2 py-1.5 font-semibold">{c.razaoSocial}</td>
                    <td className="px-2 py-1.5">{c.cidade}/{c.uf}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function IncluirCotacao026View({
  uid,
  data,
  onRefresh,
  onNotify,
  onOpenList,
  onNavigate,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onOpenList: () => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const defaultBase = data.workspace?.city
    ? `${data.workspace.city.slice(0, 3).toUpperCase()} ${data.workspace.state || ''}`.trim()
    : 'MATRIZ';

  const [pagadorId, setPagadorId] = useState('');
  const [pagadorDoc, setPagadorDoc] = useState('');
  const [pagadorNome, setPagadorNome] = useState('');
  const [vendedor, setVendedor] = useState('');
  const [solicitante, setSolicitante] = useState('');
  const [telefone, setTelefone] = useState('');
  const [tipoEmissao, setTipoEmissao] = useState<'ENTREGA' | 'COLETA' | 'TRANSFERENCIA'>('ENTREGA');
  const [formaPagamento, setFormaPagamento] = useState('');
  const [dataColeta, setDataColeta] = useState(todayISO());
  const [horaDe, setHoraDe] = useState('08:00');
  const [horaAte, setHoraAte] = useState('18:00');
  const [baseEmissora, setBaseEmissora] = useState(defaultBase);
  const [curvaAbc, setCurvaAbc] = useState('');

  const [remetente, setRemetente] = useState<PartyFields>(EMPTY_PARTY);
  const [destinatario, setDestinatario] = useState<PartyFields>(EMPTY_PARTY);
  const [expedidor, setExpedidor] = useState<PartyFields>(EMPTY_PARTY);
  const [localEntrega, setLocalEntrega] = useState<PartyFields>(EMPTY_PARTY);

  const [modal, setModal] = useState<'rodoviario' | 'aereo'>('rodoviario');
  const [servico, setServico] = useState('RODOVIÁRIO EXPRESSO');
  const [mercadoria, setMercadoria] = useState('');
  const [valorMercadoria, setValorMercadoria] = useState('0');
  const [notaFiscal, setNotaFiscal] = useState('');
  const [volumes, setVolumes] = useState('1');
  const [pesoKg, setPesoKg] = useState('0');
  const [cubagemM3, setCubagemM3] = useState('0');
  const [valorFrete, setValorFrete] = useState('0');
  const [prazoDias, setPrazoDias] = useState('3');
  const [observacoes, setObservacoes] = useState('');

  const [saving, setSaving] = useState(false);
  const [approvalCotacao, setApprovalCotacao] = useState<Cotacao | null>(null);
  const [approvalDoc, setApprovalDoc] = useState('');
  const [approvalVolumes, setApprovalVolumes] = useState(1);
  const [approvalNf, setApprovalNf] = useState('');
  const [creatingColeta, setCreatingColeta] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<
    null | 'pagador' | 'remetente' | 'destinatario' | 'expedidor' | 'localEntrega'
  >(null);

  const applyClient = (target: typeof pickerTarget, c: Client) => {
    const filled: PartyFields = {
      doc: c.documento || '',
      nome: c.razaoSocial || '',
      km: '',
      endereco: c.endereco || '',
      complemento: '',
      numero: '',
      bairro: '',
      cidade: c.cidade || '',
      uf: c.uf || '',
      cep: c.cep || '',
      contato: c.nomeFantasia || '',
      fone: c.telefone || '',
    };
    if (target === 'pagador') {
      setPagadorId(c.id);
      setPagadorDoc(c.documento || '');
      setPagadorNome(c.razaoSocial || '');
      setTelefone(c.telefone || '');
      setSolicitante((prev) => prev || c.nomeFantasia || c.razaoSocial);
    } else if (target === 'remetente') {
      setRemetente(filled);
    } else if (target === 'destinatario') {
      setDestinatario(filled);
    } else if (target === 'expedidor') {
      setExpedidor(filled);
    } else if (target === 'localEntrega') {
      setLocalEntrega(filled);
    }
    setPickerTarget(null);
  };

  const handleCalculateFrete = () => {
    const peso = Number(pesoKg) || 0;
    const cub = Number(cubagemM3) || 0;
    const pesoCubado = cub * (modal === 'aereo' ? 166.7 : 300);
    const taxado = Math.max(peso, pesoCubado, 1);
    const tab = data.tabelas.find(
      (t) =>
        t.modal === modal &&
        (!remetente.uf || t.ufOrigem === remetente.uf.toUpperCase()) &&
        (!destinatario.uf || t.ufDestino === destinatario.uf.toUpperCase()),
    );
    const vNota = Number(valorMercadoria) || 0;
    if (tab) {
      const calc =
        Math.max(tab.freteMinimo, taxado * tab.valorPorKg) +
        (vNota * tab.adValoremPct) / 100 +
        (vNota * tab.grisPct) / 100 +
        tab.pedagio;
      setValorFrete(calc.toFixed(2));
      setPrazoDias(String(tab.prazoDias));
      onNotify(`Frete calculado pela tabela "${tab.nome}": ${formatBRL(calc)}.`);
    } else {
      const base = Math.max(65, taxado * (modal === 'aereo' ? 4.8 : 1.85) + vNota * 0.004);
      setValorFrete(base.toFixed(2));
      onNotify(`Frete estimado (${modal}): ${formatBRL(base)}.`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pagadorNome.trim() || !remetente.cidade.trim() || !destinatario.cidade.trim()) {
      onNotify('Preencha Cliente pagador, Cidade/UF do Remetente e do Destinatário.', 'error');
      return;
    }
    setSaving(true);
    try {
      const peso = Number(pesoKg) || 0;
      const cub = Number(cubagemM3) || 0;
      const pesoTaxado = Math.max(peso, cub * (modal === 'aereo' ? 166.7 : 300));
      const numero = nextCotacaoNumero(data.cotacoes);
      const origem = `${remetente.cidade.trim()}${remetente.uf ? `/${remetente.uf.trim().toUpperCase()}` : ''}`.slice(0, 90);
      const destino = `${destinatario.cidade.trim()}${destinatario.uf ? `/${destinatario.uf.trim().toUpperCase()}` : ''}`.slice(0, 90);
      const docId = `cot-${Date.now()}`;
      const obsParts = [
        tipoEmissao && `Tipo: ${tipoEmissao}`,
        formaPagamento && `Pgto: ${formaPagamento}`,
        vendedor && `Vendedor: ${vendedor}`,
        mercadoria && `Mercadoria: ${mercadoria}`,
        notaFiscal && `NF: ${notaFiscal}`,
        volumes && `Vols: ${volumes}`,
        observacoes.trim(),
      ].filter(Boolean);

      const tokenAprovacao = generateApprovalToken();
      const cotacaoPayload = {
        numero,
        clienteId: clampStr(pagadorId, 128),
        clienteNome: clampStr(pagadorNome, 140),
        clienteTelefone: clampStr(telefone, 30),
        clienteEmail: '',
        enderecoColeta: clampStr(
          [remetente.endereco, remetente.numero, remetente.bairro].filter(Boolean).join(', '),
          200,
        ),
        dataColetaPreferida: dataColeta,
        janelaColeta: clampStr(`${horaDe} - ${horaAte}`, 40),
        modal,
        origem,
        destino,
        pesoKg: clampNum(peso, 500000),
        cubagemM3: clampNum(cub, 1000),
        pesoTaxado: clampNum(pesoTaxado, 500000),
        valorNota: clampNum(valorMercadoria, 100000000),
        valorFrete: clampNum(valorFrete, 10000000),
        prazoDias: clampNum(prazoDias || 3, 120),
        status: 'enviada' as const,
        tokenAprovacao,
        coletaId: '',
        coletaNumero: '',
        aprovadoPorCanal: '' as const,
        observacoes: clampStr(obsParts.join(' | '), 400),
      };

      await createRecord('cotacoes', docId, uid, cotacaoPayload);
      const createdCotacao: Cotacao = { id: docId, ownerId: uid, ...cotacaoPayload };
      setApprovalDoc(pagadorDoc || remetente.doc || '');
      setApprovalVolumes(Math.max(1, Math.round(Number(volumes) || 1)));
      setApprovalNf(notaFiscal.trim());
      setApprovalCotacao(createdCotacao);

      await onRefresh();
      onNotify(`Cotação ${numero} gravada! Aprove agora para gerar o pedido de coleta.`);
      setSolicitante('');
      setMercadoria('');
      setNotaFiscal('');
      setValorMercadoria('0');
      setPesoKg('0');
      setCubagemM3('0');
      setValorFrete('0');
      setObservacoes('');
    } catch {
      onNotify('Erro ao gravar cotação no servidor.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col items-center text-[#222]">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-[920px] bg-white border border-[#9A9A9A] shadow-xs"
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-[#888] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13px] font-bold text-[#111]">026 - INCLUIR COTAÇÃO DE FRETE</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenList}
              className="h-[24px] px-2.5 bg-[#F2F2F2] hover:bg-[#E5E5E5] border border-[#9E9E9E] text-[11px] font-semibold cursor-pointer"
            >
              Ver Lista de Cotações ({data.cotacoes.length})
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2.5 text-[11px]">
          {/* Row 1: Pagador / Vendedores / Solicitante / Telefone / Tipo Emissão */}
          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-12 sm:col-span-2">
              <label className="block text-[10px] font-bold mb-0.5">Cnpj pagador</label>
              <div className="flex gap-0.5">
                <input
                  value={pagadorDoc}
                  onChange={(e) => setPagadorDoc(e.target.value)}
                  onDoubleClick={() => setPickerTarget('pagador')}
                  className="h-[22px] w-full border border-[#333] px-1.5 text-[11px] font-mono outline-none bg-white"
                  placeholder="CNPJ / CPF"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('pagador')}
                  title="Buscar cliente"
                  className="h-[22px] px-1.5 bg-[#F0F0F0] border border-[#999] text-[#A81D1D] font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
            <div className="col-span-12 sm:col-span-3">
              <label className="block text-[10px] font-bold mb-0.5">Cliente pagador</label>
              <input
                value={pagadorNome}
                onChange={(e) => setPagadorNome(e.target.value)}
                required
                className="h-[22px] w-full border border-[#E05252] px-1.5 text-[11px] outline-none bg-white"
              />
            </div>
            <div className="col-span-6 sm:col-span-2">
              <label className="block text-[10px] font-bold mb-0.5">Vendedores</label>
              <input
                value={vendedor}
                onChange={(e) => setVendedor(e.target.value)}
                className="h-[22px] w-full border border-[#B8B8B8] bg-[#F4F4F4] px-1.5 text-[11px] outline-none"
              />
            </div>
            <div className="col-span-6 sm:col-span-2">
              <label className="block text-[10px] font-bold mb-0.5">Pessoa solicitante</label>
              <input
                value={solicitante}
                onChange={(e) => setSolicitante(e.target.value)}
                className="h-[22px] w-full border border-[#E05252] px-1.5 text-[11px] outline-none bg-white"
              />
            </div>
            <div className="col-span-6 sm:col-span-1">
              <label className="block text-[10px] font-bold mb-0.5">Telefone</label>
              <input
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                className="h-[22px] w-full border border-[#B8B8B8] bg-[#F4F4F4] px-1 text-[11px] outline-none"
              />
            </div>
            <div className="col-span-6 sm:col-span-2">
              <label className="block text-[10px] font-bold mb-0.5">Tipo Emissão</label>
              <select
                value={tipoEmissao}
                onChange={(e) => setTipoEmissao(e.target.value as typeof tipoEmissao)}
                className="h-[22px] w-full border border-[#333] bg-white px-1 text-[11px]"
              >
                <option value="ENTREGA">ENTREGA</option>
                <option value="COLETA">COLETA</option>
                <option value="TRANSFERENCIA">TRANSFERÊNCIA</option>
              </select>
            </div>
          </div>

          {/* Row 2: Forma de Pagamento / Data/Hora da Coleta / Base emissora / Curva ABC */}
          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-12 sm:col-span-3">
              <label className="block text-[10px] font-bold mb-0.5">Forma de Pagamento</label>
              <select
                value={formaPagamento}
                onChange={(e) => setFormaPagamento(e.target.value)}
                className="h-[22px] w-full border border-[#E05252] bg-white px-1 text-[11px]"
              >
                <option value="">(Selecione)</option>
                <option value="CIF (Pago)">CIF (Pago)</option>
                <option value="FOB (A Pagar)">FOB (A Pagar)</option>
                <option value="Faturado 14 dias">Faturado 14 dias</option>
                <option value="Faturado 28 dias">Faturado 28 dias</option>
                <option value="À Vista / PIX">À Vista / PIX</option>
              </select>
            </div>
            <div className="col-span-12 sm:col-span-4">
              <label className="block text-[10px] font-bold mb-0.5">Data/Hora da Coleta</label>
              <div className="flex gap-1">
                <input
                  type="date"
                  value={dataColeta}
                  onChange={(e) => setDataColeta(e.target.value)}
                  className="h-[22px] flex-1 border border-[#E05252] px-1 text-[11px]"
                />
                <input
                  value={horaDe}
                  onChange={(e) => setHoraDe(e.target.value)}
                  className="h-[22px] w-[54px] border border-[#E05252] px-1 text-center text-[11px] font-mono"
                />
                <input
                  value={horaAte}
                  onChange={(e) => setHoraAte(e.target.value)}
                  className="h-[22px] w-[54px] border border-[#E05252] px-1 text-center text-[11px] font-mono"
                />
              </div>
            </div>
            <div className="col-span-8 sm:col-span-3">
              <label className="block text-[10px] font-bold mb-0.5">Base emissora</label>
              <select
                value={baseEmissora}
                onChange={(e) => setBaseEmissora(e.target.value)}
                className="h-[22px] w-full border border-[#333] bg-white px-1 text-[11px]"
              >
                <option value={defaultBase}>{defaultBase}</option>
                <option value="MATRIZ">MATRIZ</option>
                <option value="FILIAL SP">FILIAL SP</option>
                <option value="FILIAL RJ">FILIAL RJ</option>
              </select>
            </div>
            <div className="col-span-4 sm:col-span-2">
              <label className="block text-[10px] font-bold mb-0.5">Curva ABC</label>
              <input
                value={curvaAbc}
                onChange={(e) => setCurvaAbc(e.target.value)}
                placeholder="A / B / C"
                className="h-[22px] w-full border border-[#B8B8B8] bg-[#F4F4F4] px-1.5 text-[11px] outline-none"
              />
            </div>
          </div>

          {/* Remetente | Destinatário */}
          <div className="grid grid-cols-1 md:grid-cols-2 border-t border-dotted border-[#888] pt-1">
            {[
              { title: 'Remetente', key: 'remetente' as const, state: remetente, setter: setRemetente },
              { title: 'Destinatário', key: 'destinatario' as const, state: destinatario, setter: setDestinatario },
            ].map((sec, idx) => (
              <div key={sec.key} className={idx === 0 ? 'md:pr-2.5 md:border-r md:border-dotted md:border-[#999]' : 'md:pl-2.5'}>
                <div className="bg-[#D5F0D5] px-2 py-0.5 text-[11px] font-bold text-[#1A1A1A] mb-2">
                  {sec.title}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-end gap-1.5">
                    <div className="w-[155px]">
                      <label className="block text-[10px] font-bold mb-0.5">CNPJ / CPF</label>
                      <input
                        value={sec.state.doc}
                        onChange={(e) => sec.setter({ ...sec.state, doc: e.target.value })}
                        className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] font-mono outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPickerTarget(sec.key)}
                      className="h-[22px] px-2 bg-[#F0F0F0] border border-[#999] text-[#A81D1D] font-bold cursor-pointer"
                      title={`Selecionar ${sec.title}`}
                    >
                      +
                    </button>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-9">
                      <label className="block text-[10px] font-bold mb-0.5">Nome</label>
                      <input
                        value={sec.state.nome}
                        onChange={(e) => sec.setter({ ...sec.state, nome: e.target.value })}
                        className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[10px] font-bold mb-0.5">KM</label>
                      <input
                        value={sec.state.km}
                        onChange={(e) => sec.setter({ ...sec.state, km: e.target.value })}
                        className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold mb-0.5">Endereço</label>
                    <input
                      value={sec.state.endereco}
                      onChange={(e) => sec.setter({ ...sec.state, endereco: e.target.value })}
                      className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold mb-0.5">Bairro</label>
                      <input
                        value={sec.state.bairro}
                        onChange={(e) => sec.setter({ ...sec.state, bairro: e.target.value })}
                        className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold mb-0.5">Número</label>
                      <input
                        value={sec.state.numero}
                        onChange={(e) => sec.setter({ ...sec.state, numero: e.target.value })}
                        className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-7">
                      <label className="block text-[10px] font-bold mb-0.5">Cidade</label>
                      <input
                        value={sec.state.cidade}
                        onChange={(e) => sec.setter({ ...sec.state, cidade: e.target.value })}
                        required
                        className="h-[22px] w-full border border-[#E05252] bg-white px-1.5 text-[11px] outline-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-bold mb-0.5">UF</label>
                      <input
                        value={sec.state.uf}
                        onChange={(e) => sec.setter({ ...sec.state, uf: e.target.value.toUpperCase().slice(0, 2) })}
                        maxLength={2}
                        className="h-[22px] w-full border border-[#E05252] bg-white px-1 text-center text-[11px] uppercase outline-none"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[10px] font-bold mb-0.5">CEP</label>
                      <div className="flex gap-0.5">
                        <input
                          value={sec.state.cep}
                          onChange={(e) => sec.setter({ ...sec.state, cep: e.target.value })}
                          className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1 text-[11px] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setPickerTarget(sec.key)}
                          className="h-[22px] px-1 bg-[#F0F0F0] border border-[#B8B8B8] cursor-pointer"
                          title="Buscar cliente"
                        >
                          <Search className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Expedidor + | Local de Entrega + */}
          <div className="grid grid-cols-1 md:grid-cols-2 border-t border-dotted border-[#888] pt-1">
            {[
              { title: 'Expedidor', key: 'expedidor' as const, state: expedidor, setter: setExpedidor },
              { title: 'Local de Entrega', key: 'localEntrega' as const, state: localEntrega, setter: setLocalEntrega },
            ].map((sec, idx) => (
              <div key={sec.key} className={idx === 0 ? 'md:pr-2.5 md:border-r md:border-dotted md:border-[#999]' : 'md:pl-2.5'}>
                <div className="bg-[#D5F0D5] px-2 py-0.5 text-[11px] font-bold text-[#1A1A1A] mb-2 flex items-center gap-1.5">
                  <span>{sec.title}</span>
                  <button
                    type="button"
                    onClick={() => setPickerTarget(sec.key)}
                    className="w-4 h-4 bg-black text-white text-[11px] leading-none flex items-center justify-center cursor-pointer"
                    title={`Buscar ${sec.title}`}
                  >
                    +
                  </button>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <div className="w-[155px]">
                      <label className="block text-[10px] font-bold mb-0.5">CNPJ / CPF</label>
                      <input
                        value={sec.state.doc}
                        onChange={(e) => sec.setter({ ...sec.state, doc: e.target.value })}
                        className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] font-mono outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPickerTarget(sec.key)}
                      className="mt-3.5 text-[#666] hover:text-black cursor-pointer"
                      title={`Selecionar ${sec.title}`}
                    >
                      <UserPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => sec.setter(EMPTY_PARTY)}
                      className="mt-3.5 w-4 h-4 rounded-full bg-black text-white flex items-center justify-center cursor-pointer"
                      title="Limpar"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-6">
                      <label className="block text-[10px] font-bold mb-0.5">Nome</label>
                      <input value={sec.state.nome} onChange={(e) => sec.setter({ ...sec.state, nome: e.target.value })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none" />
                    </div>
                    <div className="col-span-6">
                      <label className="block text-[10px] font-bold mb-0.5">Endereço</label>
                      <input value={sec.state.endereco} onChange={(e) => sec.setter({ ...sec.state, endereco: e.target.value })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none" />
                    </div>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-5">
                      <label className="block text-[10px] font-bold mb-0.5">Complemento</label>
                      <input value={sec.state.complemento} onChange={(e) => sec.setter({ ...sec.state, complemento: e.target.value })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-bold mb-0.5">Número</label>
                      <input value={sec.state.numero} onChange={(e) => sec.setter({ ...sec.state, numero: e.target.value })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none" />
                    </div>
                    <div className="col-span-5">
                      <label className="block text-[10px] font-bold mb-0.5">Bairro</label>
                      <input value={sec.state.bairro} onChange={(e) => sec.setter({ ...sec.state, bairro: e.target.value })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none" />
                    </div>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-5">
                      <label className="block text-[10px] font-bold mb-0.5">Cidade</label>
                      <input value={sec.state.cidade} onChange={(e) => sec.setter({ ...sec.state, cidade: e.target.value })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-bold mb-0.5">UF</label>
                      <input value={sec.state.uf} onChange={(e) => sec.setter({ ...sec.state, uf: e.target.value.toUpperCase().slice(0, 2) })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1 text-center text-[11px] uppercase outline-none" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-bold mb-0.5">Contato</label>
                      <input value={sec.state.contato} onChange={(e) => sec.setter({ ...sec.state, contato: e.target.value })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none" />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[10px] font-bold mb-0.5">Fone</label>
                      <input value={sec.state.fone} onChange={(e) => sec.setter({ ...sec.state, fone: e.target.value })} className="h-[22px] w-full border border-[#B8B8B8] bg-[#F2F2F2] px-1.5 text-[11px] outline-none" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Dados da mercadoria Transportada */}
          <div className="border-t border-dotted border-[#888] pt-1">
            <div className="bg-[#D5F0D5] px-2 py-0.5 text-[11px] font-bold text-[#1A1A1A] mb-2">
              Dados da mercadoria Transportada
            </div>
            <div className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-6 sm:col-span-2">
                <label className="block text-[10px] font-bold mb-0.5">Modal / Serviço</label>
                <select
                  value={modal}
                  onChange={(e) => {
                    const m = e.target.value as 'rodoviario' | 'aereo';
                    setModal(m);
                    setServico(m === 'aereo' ? 'AÉREO EXPRESSO' : 'RODOVIÁRIO EXPRESSO');
                  }}
                  className="h-[22px] w-full border border-[#B8B8B8] bg-white px-1 text-[11px]"
                >
                  <option value="rodoviario">Rodoviário</option>
                  <option value="aereo">Aéreo</option>
                </select>
              </div>
              <div className="col-span-6 sm:col-span-3">
                <label className="block text-[10px] font-bold mb-0.5">Mercadoria Transportada</label>
                <input value={mercadoria} onChange={(e) => setMercadoria(e.target.value)} className="h-[22px] w-full border border-[#B8B8B8] px-1.5 text-[11px] outline-none" placeholder={servico} />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <label className="block text-[10px] font-bold mb-0.5">Valor Mercadoria</label>
                <input type="number" step="0.01" value={valorMercadoria} onChange={(e) => setValorMercadoria(e.target.value)} className="h-[22px] w-full border border-[#B8B8B8] px-1.5 text-[11px] text-right font-mono" />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <label className="block text-[10px] font-bold mb-0.5">Nota fiscal</label>
                <input value={notaFiscal} onChange={(e) => setNotaFiscal(e.target.value)} className="h-[22px] w-full border border-[#B8B8B8] px-1.5 text-[11px] font-mono" />
              </div>
              <div className="col-span-4 sm:col-span-1">
                <label className="block text-[10px] font-bold mb-0.5">Volumes</label>
                <input type="number" value={volumes} onChange={(e) => setVolumes(e.target.value)} className="h-[22px] w-full border border-[#B8B8B8] px-1 text-center text-[11px] font-mono" />
              </div>
              <div className="col-span-4 sm:col-span-1">
                <label className="block text-[10px] font-bold mb-0.5">Peso (kg)</label>
                <input type="number" step="0.1" value={pesoKg} onChange={(e) => setPesoKg(e.target.value)} className="h-[22px] w-full border border-[#B8B8B8] px-1 text-right text-[11px] font-mono" />
              </div>
              <div className="col-span-4 sm:col-span-1">
                <label className="block text-[10px] font-bold mb-0.5">Cubagem m³</label>
                <input type="number" step="0.001" value={cubagemM3} onChange={(e) => setCubagemM3(e.target.value)} className="h-[22px] w-full border border-[#B8B8B8] px-1 text-right text-[11px] font-mono" />
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 items-end mt-2">
              <div className="col-span-6 sm:col-span-6">
                <label className="block text-[10px] font-bold mb-0.5">Observações</label>
                <input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className="h-[22px] w-full border border-[#B8B8B8] px-1.5 text-[11px] outline-none" />
              </div>
              <div className="col-span-3 sm:col-span-2">
                <label className="block text-[10px] font-bold mb-0.5">Prazo (dias)</label>
                <input type="number" value={prazoDias} onChange={(e) => setPrazoDias(e.target.value)} className="h-[22px] w-full border border-[#B8B8B8] px-1.5 text-[11px] text-center font-mono" />
              </div>
              <div className="col-span-3 sm:col-span-2">
                <label className="block text-[10px] font-bold mb-0.5">Valor Frete (R$)</label>
                <input type="number" step="0.01" value={valorFrete} onChange={(e) => setValorFrete(e.target.value)} className="h-[22px] w-full border border-[#15803D] px-1.5 text-[11px] text-right font-bold font-mono" />
              </div>
              <div className="col-span-12 sm:col-span-2 flex gap-1">
                <button
                  type="button"
                  onClick={handleCalculateFrete}
                  className="h-[24px] flex-1 bg-[#F2F2F2] hover:bg-[#E4E4E4] border border-[#9E9E9E] text-[10px] font-bold cursor-pointer"
                >
                  Calcular
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-[24px] flex-1 bg-[#236B38] hover:bg-[#1B532B] text-white text-[10px] font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : 'Gravar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>

      {pickerTarget && (
        <ClientPickerModal
          clients={data.clients}
          title="Selecionar Cliente / Parceiro"
          onPick={(c) => applyClient(pickerTarget, c)}
          onClose={() => setPickerTarget(null)}
        />
      )}

      <CotacaoApprovalModal
        open={Boolean(approvalCotacao)}
        cotacao={approvalCotacao}
        workspace={data.workspace}
        defaultChannel="whatsapp"
        submitting={creatingColeta}
        onApprove={async (cot, canal: CotacaoApprovalChannel) => {
          setCreatingColeta(true);
          try {
            const seqCol = data.workspace?.proximoColeta ?? 1001;
            const matchedCli = data.clients.find(
              (cl) =>
                (cot.clienteId && cl.id === cot.clienteId) ||
                cl.razaoSocial.trim().toLowerCase() === cot.clienteNome.trim().toLowerCase(),
            );
            const { coletaId, coletaNumero } = await createColetaFromCotacao({
              uid,
              cotacao: cot,
              nextColetaSeq: seqCol,
              canal,
              solicitanteDoc: approvalDoc || matchedCli?.documento || '',
              volumes: approvalVolumes,
              chaveNfe: approvalNf,
            });
            setApprovalCotacao({
              ...cot,
              status: 'coleta_gerada',
              coletaId,
              coletaNumero,
              aprovadoPorCanal: canal,
            });
            void onRefresh();
            onNotify(
              `Pedido de coleta ${coletaNumero} gerado a partir da cotação ${cot.numero} (${APPROVAL_CHANNEL_LABEL[canal]})!`,
            );
            return { coletaNumero };
          } catch (err) {
            onNotify(
              formatFirestoreErrorMessage(
                err,
                'Falha ao aprovar cotação e gerar pedido de coleta.',
              ),
              'error',
            );
            return null;
          } finally {
            setCreatingColeta(false);
          }
        }}
        onReject={async (cot, canal: CotacaoApprovalChannel) => {
          setCreatingColeta(true);
          try {
            await updateRecord('cotacoes', cot.id, {
              status: 'recusada',
              aprovadoPorCanal: canal,
            });
            setApprovalCotacao({ ...cot, status: 'recusada', aprovadoPorCanal: canal });
            await onRefresh();
            onNotify(`Cotação ${cot.numero} marcada como recusada.`);
          } catch {
            onNotify('Falha ao recusar cotação.', 'error');
          } finally {
            setCreatingColeta(false);
          }
        }}
        onGoToColetas={() => {
          setApprovalCotacao(null);
          onNavigate('382');
        }}
        onClose={() => setApprovalCotacao(null)}
      />
    </div>
  );
}

function CopiarCotacao366View({
  uid,
  data,
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return data.cotacoes.filter(
      (c) => !t || c.numero.toLowerCase().includes(t) || c.clienteNome.toLowerCase().includes(t),
    );
  }, [data.cotacoes, q]);

  const handleCopy = async (c: TmsDataState['cotacoes'][number]) => {
    setCopyingId(c.id);
    try {
      const numero = nextCotacaoNumero(data.cotacoes);
      await createRecord('cotacoes', `cot-${Date.now()}`, uid, {
        numero,
        clienteId: c.clienteId || '',
        clienteNome: c.clienteNome,
        clienteTelefone: c.clienteTelefone || '',
        clienteEmail: c.clienteEmail || '',
        enderecoColeta: c.enderecoColeta || '',
        dataColetaPreferida: todayISO(),
        janelaColeta: c.janelaColeta || '08:00 - 18:00',
        modal: c.modal,
        origem: c.origem,
        destino: c.destino,
        pesoKg: c.pesoKg,
        cubagemM3: c.cubagemM3,
        pesoTaxado: c.pesoTaxado,
        valorNota: c.valorNota,
        valorFrete: c.valorFrete,
        prazoDias: c.prazoDias,
        status: 'enviada',
        observacoes: `Cópia de ${c.numero}${c.observacoes ? ` | ${c.observacoes}` : ''}`.slice(0, 400),
      });
      await onRefresh();
      onNotify(`Cotação ${numero} copiada a partir de ${c.numero}!`);
    } catch {
      onNotify('Erro ao copiar cotação.', 'error');
    } finally {
      setCopyingId(null);
    }
  };

  return (
    <div className="bg-white border border-[#666] p-3 text-[#222] space-y-2.5 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#888] pb-1.5">
        <h2 className="text-[13px] font-bold">366 - Copiar Cotação</h2>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por número ou cliente..."
          className="h-[24px] w-[220px] border border-[#B8B8B8] px-2 text-[11px] outline-none"
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px] border border-[#B0B0B0]">
          <thead>
            <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
              <th className="p-1.5 text-left border-r border-[#D6D2C4]">NÚMERO</th>
              <th className="p-1.5 text-left border-r border-[#D6D2C4]">CLIENTE</th>
              <th className="p-1.5 text-left border-r border-[#D6D2C4]">ORIGEM → DESTINO</th>
              <th className="p-1.5 text-right border-r border-[#D6D2C4]">FRETE</th>
              <th className="p-1.5 text-center w-28">AÇÃO</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-[#666]">Nenhuma cotação encontrada.</td>
              </tr>
            ) : (
              rows.map((c) => (
                <tr key={c.id} className="hover:bg-[#EBF3FB]">
                  <td className="p-1.5 font-mono font-bold border-r border-[#EAEAEA]">{c.numero}</td>
                  <td className="p-1.5 border-r border-[#EAEAEA]">{c.clienteNome}</td>
                  <td className="p-1.5 border-r border-[#EAEAEA]">{c.origem} → {c.destino}</td>
                  <td className="p-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">{formatBRL(c.valorFrete)}</td>
                  <td className="p-1.5 text-center">
                    <button
                      type="button"
                      disabled={copyingId === c.id}
                      onClick={() => void handleCopy(c)}
                      className="h-[22px] px-2.5 bg-white hover:bg-[#EDF4FC] border border-[#2C5F9E] text-[#1D4B82] text-[10px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {copyingId === c.id ? 'Copiando...' : 'Copiar'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ImportarCotacao177View({
  uid,
  data,
  onRefresh,
  onNotify,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
}) {
  const [rawCsv, setRawCsv] = useState('');
  const [importing, setImporting] = useState(false);

  const handleImport = async () => {
    const lines = rawCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      onNotify('Cole ao menos uma linha no formato: Cliente;Origem/UF;Destino/UF;PesoKg;ValorNF;Modal', 'error');
      return;
    }
    setImporting(true);
    let created = 0;
    try {
      for (let i = 0; i < lines.length; i += 1) {
        const cols = lines[i].split(/[;,]/).map((c) => c.trim());
        const clienteNome = cols[0];
        if (!clienteNome || clienteNome.toLowerCase() === 'cliente') continue;
        const origem = cols[1] || 'São Paulo/SP';
        const destino = cols[2] || 'Rio de Janeiro/RJ';
        const pesoKg = Math.max(0, Number(cols[3]) || 10);
        const valorNota = Math.max(0, Number(cols[4]) || 1000);
        const modal = cols[5]?.toLowerCase() === 'aereo' ? 'aereo' : 'rodoviario';
        const valorFrete = Math.max(65, pesoKg * (modal === 'aereo' ? 4.8 : 1.85) + valorNota * 0.004);
        const numero = nextCotacaoNumero([
          ...data.cotacoes,
          ...Array.from({ length: created }, (_, k) => ({
            numero: `COT-${new Date().getFullYear()}/${String(
              Number((nextCotacaoNumero(data.cotacoes).match(/(\d+)$/) || [0, 101])[1]) + k,
            ).padStart(4, '0')}`,
          })),
        ]);
        await createRecord('cotacoes', `cot-imp-${Date.now()}-${i}`, uid, {
          numero,
          clienteNome: clienteNome.slice(0, 140),
          modal,
          origem: origem.slice(0, 90),
          destino: destino.slice(0, 90),
          pesoKg,
          cubagemM3: 0,
          pesoTaxado: pesoKg,
          valorNota,
          valorFrete: Number(valorFrete.toFixed(2)),
          prazoDias: modal === 'aereo' ? 2 : 4,
          status: 'enviada',
          observacoes: 'Importada via rotina 177 - Importar Cotação em Lote',
        });
        created += 1;
      }
      await onRefresh();
      setRawCsv('');
      onNotify(`${created} cotação(ões) importada(s) em lote com sucesso.`);
    } catch {
      onNotify('Erro ao importar cotações em lote.', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-white border border-[#666] p-4 max-w-3xl mx-auto text-[#222] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#888] pb-1.5">
        <h2 className="text-[13px] font-bold">177 - Importar Cotação em Lote</h2>
        <button
          type="button"
          onClick={() =>
            exportToCsv(
              'modelo_cotacao_lote_177.csv',
              ['Cliente', 'Origem', 'Destino', 'PesoKg', 'ValorNF', 'Modal'],
              [['Cliente Exemplo LTDA', 'São Paulo/SP', 'Campinas/SP', '120', '3500', 'rodoviario']],
            )
          }
          className="h-[24px] px-2.5 bg-white border border-[#16A34A] text-[#15803D] text-[10px] font-bold cursor-pointer"
        >
          Baixar Modelo CSV
        </button>
      </div>
      <p className="text-[11px] text-[#555]">
        Cole uma cotação por linha no formato: <span className="font-mono font-bold">Cliente;Origem/UF;Destino/UF;PesoKg;ValorNF;Modal</span>
      </p>
      <textarea
        value={rawCsv}
        onChange={(e) => setRawCsv(e.target.value)}
        rows={6}
        placeholder="EMPRESA EXEMPLO;São Paulo/SP;Curitiba/PR;150;5000;rodoviario"
        className="w-full border border-[#B8B8B8] p-2 text-[11px] font-mono outline-none"
      />
      <div className="flex justify-end">
        <button
          type="button"
          disabled={importing}
          onClick={() => void handleImport()}
          className="h-[28px] px-4 bg-[#236B38] hover:bg-[#1B532B] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
        >
          {importing ? 'Importando...' : 'Importar Cotações'}
        </button>
      </div>
    </div>
  );
}

export function ComercialHub({
  uid,
  operatorEmail,
  data,
  activeCrmUser,
  commercialOnlyMode,
  onSelectCrmUser,
  onToggleCommercialMode,
  initialGroup = 'cotacoes',
  initialCode = '026',
  onRefresh,
  onNotify,
  onConvertToMinuta,
  onNavigate,
}: {
  uid: string;
  operatorEmail: string;
  data: TmsDataState;
  activeCrmUser: CrmUsuario | null;
  commercialOnlyMode: boolean;
  onSelectCrmUser: (u: CrmUsuario | null) => void;
  onToggleCommercialMode: (enabled: boolean) => void;
  initialGroup?: string;
  initialCode?: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onConvertToMinuta: (prefill: MinutaPrefill) => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const { canAccessSubArea } = usePermissions();
  const [active, setActive] = useState({ group: initialGroup, code: initialCode });

  const allowedComercialTabs = useMemo(
    () =>
      (commercialOnlyMode
        ? COMERCIAL_TABS
        : COMERCIAL_TABS.filter((t) => t.key !== 'clientes' && t.key !== 'tabelas')
      ).filter((t) => canAccessSubArea('210', t.key)),
    [commercialOnlyMode, canAccessSubArea],
  );

  const effectiveActive = useMemo(() => {
    if (allowedComercialTabs.some((t) => t.key === active.group)) return active;
    const first = allowedComercialTabs[0];
    if (!first) return active;
    return {
      group: first.key,
      code: first.items?.[0]?.code || first.key,
    };
  }, [allowedComercialTabs, active]);

  const renderContent = () => {
    if (allowedComercialTabs.length === 0) {
      return (
        <div className="bg-white border border-[#C8C8C8] p-6 text-center text-xs text-slate-600">
          Nenhuma área do módulo <strong>Comercial</strong> está liberada para o seu usuário.
        </div>
      );
    }
    if (!canAccessSubArea('210', effectiveActive.group)) {
      return null;
    }
    const activeGroup = effectiveActive.group;
    const activeCode = effectiveActive.code;
    if (activeGroup === 'cotacoes' && (activeCode === '026' || activeCode === 'cotacoes')) {
      return (
        <CotacaoFreteClassic
          key="cotacao-nova"
          uid={uid}
          data={data}
          initialMode="nova"
          onRefresh={onRefresh}
          onNotify={(m, t) => onNotify(m, t)}
          onConvertToMinuta={onConvertToMinuta}
          onNavigate={onNavigate}
        />
      );
    }
    if (activeGroup === 'cotacoes' && (activeCode === '027' || activeCode === 'lista')) {
      return (
        <CotacaoFreteClassic
          key="cotacao-pesquisar"
          uid={uid}
          data={data}
          initialMode="pesquisar"
          onRefresh={onRefresh}
          onNotify={(m, t) => onNotify(m, t)}
          onConvertToMinuta={onConvertToMinuta}
          onNavigate={onNavigate}
        />
      );
    }
    if (activeGroup === 'cotacoes' && activeCode === '366') {
      return <CopiarCotacao366View uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (activeGroup === 'cotacoes' && (activeCode === '405' || activeCode === '177')) {
      return <ImportarCotacao177View uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (activeGroup === 'cotacoes' && activeCode === '404') {
      return (
        <div className="bg-white border border-[#666] p-3 max-w-5xl mx-auto text-[#222] space-y-2.5">
          <h2 className="text-[13px] font-bold border-b border-dotted border-[#888] pb-1.5">
            404 - Cotações por Minuta
          </h2>
          <table className="w-full border-collapse text-[11px] border border-[#B0B0B0]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
                <th className="p-1.5 text-left border-r border-[#D6D2C4]">COTAÇÃO</th>
                <th className="p-1.5 text-left border-r border-[#D6D2C4]">CLIENTE</th>
                <th className="p-1.5 text-left border-r border-[#D6D2C4]">MINUTA VINCULADA</th>
                <th className="p-1.5 text-right border-r border-[#D6D2C4]">FRETE COTADO</th>
                <th className="p-1.5 text-center">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {data.cotacoes.map((c) => {
                const minuta = data.minutas.find(
                  (m) => m.remetente.toLowerCase() === c.clienteNome.toLowerCase(),
                );
                return (
                  <tr key={c.id} className="hover:bg-[#EBF3FB]">
                    <td className="p-1.5 font-mono font-bold border-r border-[#EAEAEA]">{c.numero}</td>
                    <td className="p-1.5 border-r border-[#EAEAEA]">{c.clienteNome}</td>
                    <td className="p-1.5 font-mono border-r border-[#EAEAEA]">{minuta ? minuta.numero : c.coletaNumero || '—'}</td>
                    <td className="p-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">{formatBRL(c.valorFrete)}</td>
                    <td className="p-1.5 text-center uppercase text-[10px] font-bold">{c.status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }
    if (activeGroup === 'clientes') {
      return (
        <ClientesScreen
          uid={uid}
          data={data}
          onRefresh={onRefresh}
          onNotify={(m, t) => onNotify(m, t)}
        />
      );
    }
    if (activeGroup === 'cotacoes' && activeCode === '410') {
      return (
        <ComercialAuxView
          key="motivo-reprovacao"
          storageKey={`tms_comercial_${uid}_motivo_reprovacao`}
          title="410 - Motivo Reprovação"
          detailLabel="Categoria"
          valueLabel="Ativo"
          onNotify={onNotify}
        />
      );
    }
    if (activeGroup === 'cotacoes' && activeCode === '684') {
      return (
        <ComercialAuxView
          key="gestao-descontos"
          storageKey={`tms_comercial_${uid}_gestao_descontos`}
          title="684 - Gestão de Descontos"
          detailLabel="Alçada / Perfil"
          valueLabel="Limite %"
          onNotify={onNotify}
        />
      );
    }
    if (activeGroup === 'cotacoes' && activeCode === '701') {
      return (
        <div className="bg-white border border-[#666] p-3 max-w-5xl mx-auto text-[#222] space-y-2.5">
          <div className="flex items-center justify-between border-b border-dotted border-[#888] pb-1.5">
            <h2 className="text-[13px] font-bold">701 - Auditar Cotação</h2>
            <button
              type="button"
              onClick={() => {
                exportToCsv(
                  'auditoria_cotacoes_701.csv',
                  ['Numero', 'Cliente', 'Modal', 'Peso Taxado', 'Valor NF', 'Valor Frete', 'Frete/NF %', 'Status'],
                  data.cotacoes.map((c) => [
                    c.numero,
                    c.clienteNome,
                    c.modal,
                    String(c.pesoTaxado),
                    c.valorNota.toFixed(2),
                    c.valorFrete.toFixed(2),
                    c.valorNota > 0 ? ((c.valorFrete / c.valorNota) * 100).toFixed(2) : '0.00',
                    c.status,
                  ]),
                );
                onNotify('Auditoria de cotações exportada.');
              }}
              className="h-[24px] px-2.5 bg-white border border-[#16A34A] text-[#15803D] text-[10px] font-bold cursor-pointer"
            >
              Exportar Auditoria (CSV)
            </button>
          </div>
          <table className="w-full border-collapse text-[11px] border border-[#B0B0B0]">
            <thead>
              <tr className="bg-[#F6F2E4] border-b border-[#B0B0B0] text-[10px] font-bold">
                <th className="p-1.5 text-left border-r border-[#D6D2C4]">COTAÇÃO</th>
                <th className="p-1.5 text-left border-r border-[#D6D2C4]">CLIENTE</th>
                <th className="p-1.5 text-right border-r border-[#D6D2C4]">PESO TAX.</th>
                <th className="p-1.5 text-right border-r border-[#D6D2C4]">FRETE</th>
                <th className="p-1.5 text-right border-r border-[#D6D2C4]">% S/ NF</th>
                <th className="p-1.5 text-center">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {data.cotacoes.map((c) => {
                const pct = c.valorNota > 0 ? (c.valorFrete / c.valorNota) * 100 : 0;
                return (
                  <tr key={c.id} className="hover:bg-[#EBF3FB]">
                    <td className="p-1.5 font-mono font-bold border-r border-[#EAEAEA]">{c.numero}</td>
                    <td className="p-1.5 border-r border-[#EAEAEA]">{c.clienteNome}</td>
                    <td className="p-1.5 text-right font-mono border-r border-[#EAEAEA]">{c.pesoTaxado.toFixed(1)} kg</td>
                    <td className="p-1.5 text-right font-mono font-bold border-r border-[#EAEAEA]">{formatBRL(c.valorFrete)}</td>
                    <td className={`p-1.5 text-right font-mono font-bold border-r border-[#EAEAEA] ${pct < 1 ? 'text-amber-700' : 'text-[#15803D]'}`}>
                      {pct.toFixed(2)}%
                    </td>
                    <td className="p-1.5 text-center uppercase text-[10px] font-bold">{c.status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }
    if (activeGroup === 'tabelas') {
      return <TabelasScreen uid={uid} data={data} onRefresh={onRefresh} onNotify={onNotify} />;
    }
    if (activeGroup === 'crm') {
      return (
        <CrmComercialScreen
          uid={uid}
          operatorEmail={operatorEmail}
          data={data}
          activeCrmUser={activeCrmUser}
          commercialOnlyMode={commercialOnlyMode}
          onSelectCrmUser={onSelectCrmUser}
          onToggleCommercialMode={onToggleCommercialMode}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      );
    }
    if (activeGroup === 'campanha') {
      return (
        <ComercialAuxView
          key="campanha"
          storageKey={`tms_comercial_${uid}_campanha`}
          title="Campanhas Comerciais"
          detailLabel="Período / Público"
          valueLabel="Meta / Desc."
          onNotify={onNotify}
        />
      );
    }
    if (activeGroup === 'servicos') {
      return (
        <ComercialAuxView
          key="servicos"
          storageKey={`tms_comercial_${uid}_servicos`}
          title="Serviços Ofertados"
          detailLabel="Modal / SLA"
          valueLabel="Taxa Base"
          onNotify={onNotify}
        />
      );
    }
    if (activeGroup === 'vendedor') {
      return (
        <ComercialAuxView
          key="vendedor"
          storageKey={`tms_comercial_${uid}_vendedor`}
          title="Cadastro de Vendedores"
          detailLabel="Região / E-mail"
          valueLabel="Comissão %"
          onNotify={onNotify}
        />
      );
    }
    if (activeGroup === 'adicional') {
      return (
        <ComercialAuxView
          key="adicional"
          storageKey={`tms_comercial_${uid}_adicional`}
          title="Adicionais de Minuta"
          detailLabel="Regra de Cobrança"
          valueLabel="Valor / %"
          onNotify={onNotify}
        />
      );
    }
    return (
      <div className="bg-white border border-[#C8C8C8] p-4 text-[#222]">
        <h2 className="text-[14px] font-bold border-b border-[#666] pb-1.5 mb-3">Relatórios Comerciais</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              title: 'Cotações Emitidas',
              count: data.cotacoes.length,
              run: () =>
                exportToCsv(
                  'comercial_cotacoes.csv',
                  ['Número', 'Cliente', 'Origem', 'Destino', 'Modal', 'Peso', 'Frete', 'Status', 'Data'],
                  data.cotacoes.map((c) => [
                    c.numero,
                    c.clienteNome,
                    c.origem,
                    c.destino,
                    c.modal,
                    String(c.pesoKg),
                    String(c.valorFrete),
                    c.status,
                    c.dataColetaPreferida ? formatDateBR(c.dataColetaPreferida) : '',
                  ]),
                ),
            },
            {
              title: 'Tabelas de Frete',
              count: data.tabelas.length,
              run: () =>
                exportToCsv(
                  'comercial_tabelas.csv',
                  ['Nome', 'Modal', 'Origem', 'Destino', 'R$/Kg', 'Frete Min.', 'Prazo'],
                  data.tabelas.map((t) => [
                    t.nome,
                    t.modal,
                    t.ufOrigem,
                    t.ufDestino,
                    String(t.valorPorKg),
                    String(t.freteMinimo),
                    String(t.prazoDias),
                  ]),
                ),
            },
            {
              title: 'Carteira de Clientes',
              count: data.clients.length,
              run: () =>
                exportToCsv(
                  'comercial_clientes.csv',
                  ['Documento', 'Razão Social', 'Tipo', 'Cidade', 'UF', 'Telefone'],
                  data.clients.map((c) => [c.documento, c.razaoSocial, c.tipo, c.cidade, c.uf, c.telefone || '']),
                ),
            },
          ].map((r) => (
            <div key={r.title} className="border border-[#CFCFCF] bg-[#FAFAFA] p-3 flex flex-col gap-2">
              <div className="text-[12px] font-bold">{r.title}</div>
              <div className="text-[11px] font-mono text-[#555]">{r.count} registro(s)</div>
              <button
                type="button"
                onClick={() => {
                  r.run();
                  onNotify(`Relatório "${r.title}" exportado.`);
                }}
                className="h-[28px] bg-white border border-[#16A34A] text-[#15803D] text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel (CSV)
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col min-h-full bg-[#E2E2E2]">
      <ModuleTopNav
        tabs={allowedComercialTabs}
        activeGroup={effectiveActive.group}
        activeCode={effectiveActive.code}
        onSelect={(group, code) => setActive({ group, code: code || group })}
      />
      <div className="p-2 flex-1">{renderContent()}</div>
    </div>
  );
}
