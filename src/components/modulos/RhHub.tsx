import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeDollarSign,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../lib/tmsService';
import {
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  generateDocId,
  generateSeqCode,
  todayISO,
} from '../../lib/tmsUtils';
import { CadastroGeral, Driver, ScreenCode, TmsDataState } from '../../lib/types';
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

type RhTab = 'painel' | 'colaboradores' | 'motoristas' | 'ponto' | 'folha' | 'ferias';

interface PontoRegistro {
  id: string;
  colaboradorId: string;
  colaboradorNome: string;
  data: string;
  entrada: string;
  saidaAlmoco: string;
  retornoAlmoco: string;
  saida: string;
  status: 'Presente' | 'Atraso' | 'Falta' | 'Folga' | 'Atestado';
  obs: string;
}

const RH_STATUS_OPTIONS = ['Ativo', 'Férias', 'Afastado', 'Desligado'] as const;
const RH_SETORES = [
  'Operacional',
  'Motoristas / Frota',
  'Comercial / SAC',
  'Financeiro',
  'RH / Administrativo',
  'Expedição / Docas',
  'TI / Sistemas',
];

function loadPonto(uid: string): PontoRegistro[] {
  try {
    const raw = localStorage.getItem(`tms_rh_ponto_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePonto(uid: string, list: PontoRegistro[]) {
  try {
    localStorage.setItem(`tms_rh_ponto_${uid}`, JSON.stringify(list.slice(0, 500)));
  } catch {
    // ignore storage quota errors
  }
}

function statusBadgeCls(st?: string): string {
  const s = (st || 'Ativo').toLowerCase();
  if (s.includes('fér') || s.includes('fer')) return 'bg-blue-50 text-[#1565C0] border-blue-300';
  if (s.includes('afast')) return 'bg-amber-50 text-amber-900 border-amber-300';
  if (s.includes('deslig') || s.includes('inativ')) return 'bg-red-50 text-red-700 border-red-300';
  return 'bg-emerald-50 text-emerald-800 border-emerald-300';
}

export function RhHub({
  uid,
  data,
  onRefresh,
  onNotify,
  onNavigate,
}: {
  uid: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'ok' | 'err') => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const [tab, setTab] = useState<RhTab>('painel');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [saving, setSaving] = useState(false);

  // Modal Colaborador
  const [colabOpen, setColabOpen] = useState(false);
  const [editingColabId, setEditingColabId] = useState<string | null>(null);
  const [cNome, setCNome] = useState('');
  const [cCpf, setCCpf] = useState('');
  const [cCargo, setCCargo] = useState('Analista Operacional');
  const [cSetor, setCSetor] = useState('Operacional');
  const [cAdmissao, setCAdmissao] = useState(todayISO());
  const [cSalario, setCSalario] = useState('2500');
  const [cTelefone, setCTelefone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cStatus, setCStatus] = useState<string>('Ativo');
  const [cObs, setCObs] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CadastroGeral | null>(null);

  // Modal Motorista rápido
  const [drvOpen, setDrvOpen] = useState(false);
  const [dNome, setDNome] = useState('');
  const [dCpf, setDCpf] = useState('');
  const [dCnh, setDCnh] = useState<Driver['cnhCategoria']>('E');
  const [dTel, setDTel] = useState('');
  const [dVinculo, setDVinculo] = useState<Driver['vinculo']>('Próprio');

  // Ponto & Frequência
  const [pontos, setPontos] = useState<PontoRegistro[]>(() => loadPonto(uid));
  const [pData, setPData] = useState(todayISO());
  const [pColabId, setPColabId] = useState('');
  const [pEntrada, setPEntrada] = useState('08:00');
  const [pSaidaAlmoco, setPSaidaAlmoco] = useState('12:00');
  const [pRetornoAlmoco, setPRetornoAlmoco] = useState('13:00');
  const [pSaida, setPSaida] = useState('17:48');
  const [pStatus, setPStatus] = useState<PontoRegistro['status']>('Presente');
  const [pObs, setPObs] = useState('');

  // Folha / Pagamento (integra com Financeiro -> Contas a Pagar)
  const [folhaCategoria, setFolhaCategoria] = useState('Folha de Pagamento');
  const [folhaParceiro, setFolhaParceiro] = useState('');
  const [folhaVenc, setFolhaVenc] = useState(todayISO());
  const [folhaValor, setFolhaValor] = useState('');
  const [folhaDesc, setFolhaDesc] = useState('');

  const colaboradores = useMemo(
    () =>
      data.cadastrosGerais
        .filter((x) => x.categoria === 'funcionario')
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [data.cadastrosGerais],
  );

  const filteredColabs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return colaboradores.filter((c) => {
      const st = c.statusLabel || (c.ativo ? 'Ativo' : 'Desligado');
      if (statusFilter !== 'TODOS' && st.toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (!q) return true;
      return `${c.nome} ${c.documento ?? ''} ${c.subtipo ?? ''} ${c.setor ?? ''} ${c.email ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [colaboradores, search, statusFilter]);

  const folhaEntries = useMemo(() => {
    const hrKeywords = ['folha', 'salário', 'salario', 'férias', 'ferias', 'adiantamento', 'benef', 'rescis', 'rh', 'vale'];
    return data.financeiro.filter(
      (f) =>
        f.kind === 'pagar' &&
        hrKeywords.some((kw) => `${f.categoria} ${f.descricao ?? ''}`.toLowerCase().includes(kw)),
    );
  }, [data.financeiro]);

  const kpis = useMemo(() => {
    const totalColabs = colaboradores.length;
    const ativos = colaboradores.filter((c) => (c.statusLabel || (c.ativo ? 'Ativo' : 'Desligado')) === 'Ativo').length;
    const ferias = colaboradores.filter((c) => (c.statusLabel || '').toLowerCase().includes('fér') || (c.statusLabel || '').toLowerCase().includes('fer')).length;
    const afastados = colaboradores.filter((c) => (c.statusLabel || '').toLowerCase().includes('afast')).length;
    const folhaEstimada = colaboradores
      .filter((c) => (c.statusLabel || (c.ativo ? 'Ativo' : 'Desligado')) !== 'Desligado')
      .reduce((s, c) => s + (c.valorNum || 0), 0);
    const motoristasAtivos = data.drivers.filter((d) => d.status !== 'inativo').length;
    return { totalColabs, ativos, ferias, afastados, folhaEstimada, motoristasAtivos };
  }, [colaboradores, data.drivers]);

  const openNewColab = () => {
    setEditingColabId(null);
    setCNome('');
    setCCpf('');
    setCCargo('Analista Operacional');
    setCSetor('Operacional');
    setCAdmissao(todayISO());
    setCSalario('2500');
    setCTelefone('');
    setCEmail('');
    setCStatus('Ativo');
    setCObs('');
    setColabOpen(true);
  };

  const openEditColab = (c: CadastroGeral) => {
    setEditingColabId(c.id);
    setCNome(c.nome);
    setCCpf(c.documento || '');
    setCCargo(c.subtipo || '');
    setCSetor(c.setor || 'Operacional');
    setCAdmissao(c.dataRef || todayISO());
    setCSalario(String(c.valorNum || 0));
    setCTelefone(c.telefone || '');
    setCEmail(c.email || '');
    setCStatus(c.statusLabel || (c.ativo ? 'Ativo' : 'Desligado'));
    setCObs(c.observacoes || '');
    setColabOpen(true);
  };

  const handleSaveColab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cNome.trim().length < 2) {
      onNotify('Informe o nome completo do colaborador.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        categoria: 'funcionario' as const,
        nome: clampStr(cNome, 140),
        documento: clampStr(cCpf, 30),
        subtipo: clampStr(cCargo, 60),
        setor: clampStr(cSetor, 80),
        dataRef: clampStr(cAdmissao, 20),
        valorNum: clampNum(cSalario, 10000000),
        telefone: clampStr(cTelefone, 30),
        email: clampStr(cEmail, 120),
        statusLabel: clampStr(cStatus, 30),
        ativo: cStatus !== 'Desligado',
        observacoes: clampStr(cObs, 400),
      };
      if (editingColabId) {
        await updateRecord('cadastros_gerais', editingColabId, payload);
        onNotify(`Colaborador ${payload.nome} atualizado!`);
      } else {
        await createRecord('cadastros_gerais', generateDocId('FUNC'), uid, payload);
        onNotify(`Colaborador ${payload.nome} cadastrado no RH!`);
      }
      setColabOpen(false);
      await onRefresh();
    } catch {
      onNotify('Erro ao salvar colaborador.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteColab = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteRecord('cadastros_gerais', deleteTarget.id);
      setDeleteTarget(null);
      await onRefresh();
      onNotify('Colaborador excluído.');
    } catch {
      onNotify('Erro ao excluir colaborador.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (dNome.trim().length < 2 || dCpf.replace(/\D/g, '').length < 11) {
      onNotify('Informe nome e CPF válido do motorista.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createRecord('drivers', generateDocId('MOT'), uid, {
        nome: clampStr(dNome, 120),
        cpf: clampStr(dCpf, 20),
        cnhCategoria: dCnh,
        telefone: clampStr(dTel, 30),
        vinculo: dVinculo,
        status: 'ativo',
      });
      setDrvOpen(false);
      setDNome('');
      setDCpf('');
      setDTel('');
      await onRefresh();
      onNotify('Motorista cadastrado com sucesso!');
    } catch {
      onNotify('Erro ao cadastrar motorista.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPonto = (e: React.FormEvent) => {
    e.preventDefault();
    const target = colaboradores.find((c) => c.id === pColabId);
    if (!target) {
      onNotify('Selecione o colaborador para registrar o ponto.', 'error');
      return;
    }
    const novo: PontoRegistro = {
      id: `PT-${Date.now()}`,
      colaboradorId: target.id,
      colaboradorNome: target.nome,
      data: pData,
      entrada: pEntrada,
      saidaAlmoco: pSaidaAlmoco,
      retornoAlmoco: pRetornoAlmoco,
      saida: pSaida,
      status: pStatus,
      obs: pObs.trim(),
    };
    const next = [novo, ...pontos];
    setPontos(next);
    savePonto(uid, next);
    setPObs('');
    onNotify(`Ponto de ${target.nome} registrado (${formatDateBR(pData)}).`);
  };

  const handleGerarFolha = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = Number(folhaValor.replace(',', '.'));
    if (!folhaParceiro.trim() || !Number.isFinite(valor) || valor <= 0) {
      onNotify('Informe o colaborador/descrição e um valor válido.', 'error');
      return;
    }
    setSaving(true);
    try {
      const numero = generateSeqCode('RH', data.workspace?.proximoFatura ?? Date.now() % 90000);
      await createRecord('financeiro', generateDocId('FIN'), uid, {
        numero,
        kind: 'pagar',
        categoria: clampStr(folhaCategoria, 60),
        parceiro: clampStr(folhaParceiro, 140),
        descricao: clampStr(folhaDesc || `Lançamento RH (${folhaCategoria})`, 200),
        referencia: `RH-${todayISO()}`,
        vencimento: folhaVenc || todayISO(),
        valor: clampNum(valor, 10000000),
        status: 'aberto',
      });
      setFolhaParceiro('');
      setFolhaValor('');
      setFolhaDesc('');
      await onRefresh();
      onNotify('Lançamento de RH enviado ao Financeiro (Contas a Pagar)!');
    } catch {
      onNotify('Erro ao gerar lançamento no Financeiro.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleGerarFolhaEmLote = async () => {
    const ativos = colaboradores.filter(
      (c) => (c.statusLabel || (c.ativo ? 'Ativo' : 'Desligado')) === 'Ativo' && (c.valorNum || 0) > 0,
    );
    if (ativos.length === 0) {
      onNotify('Nenhum colaborador ativo com salário informado para gerar folha.', 'error');
      return;
    }
    setSaving(true);
    try {
      const mesRef = new Date().toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' });
      const totalFolha = ativos.reduce((s, c) => s + (c.valorNum || 0), 0);
      await createRecord('financeiro', generateDocId('FIN'), uid, {
        numero: generateSeqCode('FLH', Date.now() % 90000),
        kind: 'pagar',
        categoria: 'Folha de Pagamento',
        parceiro: `Folha Mensal (${ativos.length} colaborador(es))`,
        descricao: `Folha consolidada ref. ${mesRef} gerada pelo setor RH`,
        referencia: `FLH-${mesRef.replace('/', '')}`,
        vencimento: folhaVenc || todayISO(),
        valor: clampNum(totalFolha, 10000000),
        status: 'aberto',
      });
      await onRefresh();
      onNotify(`Folha consolidada (${formatBRL(totalFolha)}) lançada em Contas a Pagar!`);
    } catch {
      onNotify('Erro ao lançar folha em lote.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (c: CadastroGeral, nextStatus: string) => {
    setSaving(true);
    try {
      await updateRecord('cadastros_gerais', c.id, {
        statusLabel: nextStatus,
        ativo: nextStatus !== 'Desligado',
      });
      await onRefresh();
      onNotify(`${c.nome} atualizado para "${nextStatus}".`);
    } catch {
      onNotify('Erro ao atualizar status.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 p-2.5 bg-[#E2E2E2] min-h-full">
      <PageHeader
        code="350"
        moduleName="RH"
        title="Setor RH — Recursos Humanos"
        description="Gestão de colaboradores, motoristas, ponto diário, férias/afastamentos e lançamentos de folha integrados ao Financeiro."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                exportToCsv(
                  `rh_colaboradores_${todayISO()}.csv`,
                  ['Nome', 'CPF', 'Cargo', 'Setor', 'Admissão', 'Salário', 'Telefone', 'E-mail', 'Status'],
                  colaboradores.map((c) => [
                    c.nome,
                    c.documento || '',
                    c.subtipo || '',
                    c.setor || '',
                    c.dataRef ? formatDateBR(c.dataRef) : '',
                    String(c.valorNum || 0),
                    c.telefone || '',
                    c.email || '',
                    c.statusLabel || (c.ativo ? 'Ativo' : 'Desligado'),
                  ]),
                );
                onNotify('Quadro de colaboradores exportado em CSV.');
              }}
              className={btnSecondaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button type="button" onClick={openNewColab} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Novo Colaborador
            </button>
          </>
        }
      />

      {/* Navegação de abas RH */}
      <div className="flex flex-wrap items-center gap-1 bg-white border border-[#94ACC7] p-1.5 rounded-[2px]">
        {([
          { id: 'painel', label: 'Painel RH', icon: Users },
          { id: 'colaboradores', label: `Colaboradores (${colaboradores.length})`, icon: UserCheck },
          { id: 'motoristas', label: `Motoristas & CNH (${data.drivers.length})`, icon: Truck },
          { id: 'ponto', label: 'Ponto & Frequência', icon: Clock },
          { id: 'folha', label: 'Folha & Pagamentos', icon: BadgeDollarSign },
          { id: 'ferias', label: 'Férias & Afastamentos', icon: CalendarClock },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-2.5 py-1.5 text-[11px] font-bold rounded-[2px] border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#0F2C4C] text-white border-[#0F2C4C]'
                  : 'bg-[#F8FAFC] text-[#1E3B59] border-[#CBD5E1] hover:bg-[#EAF2FA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ABA 1: PAINEL RH */}
      {tab === 'painel' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
            <Panel className="p-3 border-l-4 border-l-[#0F2C4C]">
              <div className="text-[10px] font-bold uppercase text-[#45607B]">Total Equipe</div>
              <div className="text-2xl font-bold font-mono text-[#0F2C4C] mt-0.5">{kpis.totalColabs}</div>
              <div className="text-[10px] text-slate-500">{kpis.ativos} ativo(s)</div>
            </Panel>
            <Panel className="p-3 border-l-4 border-l-[#15803D]">
              <div className="text-[10px] font-bold uppercase text-[#45607B]">Motoristas Ativos</div>
              <div className="text-2xl font-bold font-mono text-[#15803D] mt-0.5">{kpis.motoristasAtivos}</div>
              <div className="text-[10px] text-slate-500">{data.drivers.length} cadastrado(s)</div>
            </Panel>
            <Panel className="p-3 border-l-4 border-l-[#1D4ED8]">
              <div className="text-[10px] font-bold uppercase text-[#45607B]">Em Férias</div>
              <div className="text-2xl font-bold font-mono text-[#1D4ED8] mt-0.5">{kpis.ferias}</div>
            </Panel>
            <Panel className="p-3 border-l-4 border-l-[#D97706]">
              <div className="text-[10px] font-bold uppercase text-[#45607B]">Afastados</div>
              <div className="text-2xl font-bold font-mono text-[#B45309] mt-0.5">{kpis.afastados}</div>
            </Panel>
            <Panel className="p-3 border-l-4 border-l-[#F26522]">
              <div className="text-[10px] font-bold uppercase text-[#45607B]">Folha Base Mensal</div>
              <div className="text-xl font-bold font-mono text-[#C2410C] mt-0.5">
                {formatBRL(kpis.folhaEstimada)}
              </div>
              <div className="text-[10px] text-slate-500">Colaboradores ativos</div>
            </Panel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <Panel className="p-3 space-y-2">
              <div className="text-xs font-bold text-[#0F2C4C] border-b border-[#D5E1EF] pb-1.5">
                Distribuição por Setor
              </div>
              {colaboradores.length === 0 ? (
                <div className="text-xs text-slate-600 py-4 text-center">
                  Cadastre colaboradores para visualizar o quadro por setor.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {Object.entries(
                    colaboradores.reduce<Record<string, number>>((acc, c) => {
                      const s = c.setor || 'Não definido';
                      acc[s] = (acc[s] || 0) + 1;
                      return acc;
                    }, {}),
                  ).map(([setor, count]) => (
                    <div key={setor} className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1E3246]">{setor}</span>
                      <span className="font-mono font-bold bg-[#EEF4FB] border border-[#9BB0C6] px-2 py-0.5 rounded-[2px]">
                        {count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel className="p-3 space-y-2">
              <div className="text-xs font-bold text-[#0F2C4C] border-b border-[#D5E1EF] pb-1.5">
                Ações Rápidas de RH
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={openNewColab}
                  className="p-2.5 bg-[#F8FAFC] hover:bg-[#EAF2FA] border border-[#94ACC7] text-left font-bold text-[#0F2C4C] cursor-pointer"
                >
                  + Admitir Colaborador
                </button>
                <button
                  type="button"
                  onClick={() => setDrvOpen(true)}
                  className="p-2.5 bg-[#F8FAFC] hover:bg-[#EAF2FA] border border-[#94ACC7] text-left font-bold text-[#0F2C4C] cursor-pointer"
                >
                  + Cadastrar Motorista
                </button>
                <button
                  type="button"
                  onClick={() => setTab('folha')}
                  className="p-2.5 bg-[#F8FAFC] hover:bg-[#FFF7ED] border border-[#94ACC7] text-left font-bold text-[#C2410C] cursor-pointer"
                >
                  Lançar Folha / Vale
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('620')}
                  className="p-2.5 bg-[#F8FAFC] hover:bg-[#ECFDF5] border border-[#94ACC7] text-left font-bold text-[#15803D] cursor-pointer"
                >
                  Ver Contas a Pagar
                </button>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* ABA 2: COLABORADORES */}
      {tab === 'colaboradores' && (
        <div className="space-y-2.5">
          <Panel className="p-2.5 flex flex-wrap items-center gap-2 bg-[#F8FAFC]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar colaborador por nome, CPF, cargo ou setor..."
                className={`${inputCls} pl-8`}
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2 py-1 text-[12px] bg-white border border-[#8EA4BE] rounded-[2px] shrink-0"
            >
              <option value="TODOS">Todos status</option>
              {RH_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </Panel>

          <Panel>
            {filteredColabs.length === 0 ? (
              <EmptyState
                title="Nenhum colaborador encontrado"
                description="Admita colaboradores aqui — eles ficam sincronizados com Cadastro → Funcionários."
                actionLabel="Novo Colaborador"
                onAction={openNewColab}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                      <th className="py-2 px-3">Nome / CPF</th>
                      <th className="py-2 px-3">Cargo / Setor</th>
                      <th className="py-2 px-3">Admissão</th>
                      <th className="py-2 px-3 text-right">Salário Base</th>
                      <th className="py-2 px-3">Contato</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6]">
                    {filteredColabs.map((c) => {
                      const st = c.statusLabel || (c.ativo ? 'Ativo' : 'Desligado');
                      return (
                        <tr key={c.id} className="hover:bg-[#FFF7F3]">
                          <td className="py-2 px-3">
                            <div className="font-bold text-[#0F172A]">{c.nome}</div>
                            <div className="font-mono text-[10px] text-slate-500">{c.documento || '—'}</div>
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold">{c.subtipo || '—'}</div>
                            <div className="text-[10px] text-slate-500">{c.setor || '—'}</div>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {c.dataRef ? formatDateBR(c.dataRef) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold">
                            {formatBRL(c.valorNum || 0)}
                          </td>
                          <td className="py-2 px-3 text-[11px]">
                            <div>{c.telefone || '—'}</div>
                            <div className="text-slate-500">{c.email || ''}</div>
                          </td>
                          <td className="py-2 px-3">
                            <span className={`px-2 py-0.5 border text-[10px] font-bold rounded-[2px] ${statusBadgeCls(st)}`}>
                              {st}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditColab(c)}
                              className="p-1 text-[#1565C0] hover:bg-blue-50 rounded cursor-pointer mr-1"
                              title="Editar"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Excluir"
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
        </div>
      )}

      {/* ABA 3: MOTORISTAS & CNH */}
      {tab === 'motoristas' && (
        <Panel className="p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5E1EF] pb-2">
            <div className="text-xs font-bold text-[#0F2C4C]">
              Quadro de Motoristas & Categoria CNH
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => onNavigate('450')} className={btnSecondaryCls}>
                Abrir Cadastro Completo
              </button>
              <button type="button" onClick={() => setDrvOpen(true)} className={btnPrimaryCls}>
                <Plus className="w-3.5 h-3.5" />
                Novo Motorista
              </button>
            </div>
          </div>

          {data.drivers.length === 0 ? (
            <EmptyState
              title="Nenhum motorista cadastrado"
              description="Cadastre motoristas para vincular a viagens e ao App do Motorista."
              actionLabel="Cadastrar Motorista"
              onAction={() => setDrvOpen(true)}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                    <th className="py-2 px-3">Nome</th>
                    <th className="py-2 px-3">CPF</th>
                    <th className="py-2 px-3 text-center">CNH</th>
                    <th className="py-2 px-3">Vínculo</th>
                    <th className="py-2 px-3">Telefone</th>
                    <th className="py-2 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {data.drivers.map((d) => (
                    <tr key={d.id} className="hover:bg-[#FFF7F3]">
                      <td className="py-2 px-3 font-bold text-[#0F172A]">{d.nome}</td>
                      <td className="py-2 px-3 font-mono">{d.cpf}</td>
                      <td className="py-2 px-3 text-center font-mono font-bold">{d.cnhCategoria}</td>
                      <td className="py-2 px-3">{d.vinculo}</td>
                      <td className="py-2 px-3 font-mono">{d.telefone || '—'}</td>
                      <td className="py-2 px-3 text-center">
                        <span className={`px-2 py-0.5 border text-[10px] font-bold rounded-[2px] ${statusBadgeCls(d.status)}`}>
                          {d.status === 'ativo' ? 'Ativo' : d.status === 'em_viagem' ? 'Em viagem' : 'Inativo'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {/* ABA 4: PONTO & FREQUÊNCIA */}
      {tab === 'ponto' && (
        <div className="space-y-2.5">
          <Panel className="p-3">
            <form onSubmit={handleAddPonto} className="grid grid-cols-2 md:grid-cols-8 gap-2 items-end">
              <div className="col-span-2">
                <Field label="Colaborador" required>
                  <select value={pColabId} onChange={(e) => setPColabId(e.target.value)} className={inputCls}>
                    <option value="">Selecione...</option>
                    {colaboradores.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Data">
                <input type="date" value={pData} onChange={(e) => setPData(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Entrada">
                <input type="time" value={pEntrada} onChange={(e) => setPEntrada(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Saída Almoço">
                <input type="time" value={pSaidaAlmoco} onChange={(e) => setPSaidaAlmoco(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Retorno">
                <input type="time" value={pRetornoAlmoco} onChange={(e) => setPRetornoAlmoco(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Saída">
                <input type="time" value={pSaida} onChange={(e) => setPSaida(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Status">
                <select value={pStatus} onChange={(e) => setPStatus(e.target.value as PontoRegistro['status'])} className={inputCls}>
                  {(['Presente', 'Atraso', 'Falta', 'Folga', 'Atestado'] as const).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <div className="col-span-2 md:col-span-6">
                <input
                  value={pObs}
                  onChange={(e) => setPObs(e.target.value)}
                  placeholder="Observação / justificativa (opcional)..."
                  className={inputCls}
                />
              </div>
              <div className="col-span-2 flex justify-end">
                <button type="submit" className={`${btnPrimaryCls} w-full`}>
                  <Clock className="w-3.5 h-3.5" />
                  Registrar Ponto
                </button>
              </div>
            </form>
          </Panel>

          <Panel>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                    <th className="py-2 px-3">Data</th>
                    <th className="py-2 px-3">Colaborador</th>
                    <th className="py-2 px-3 text-center">Entrada</th>
                    <th className="py-2 px-3 text-center">Almoço</th>
                    <th className="py-2 px-3 text-center">Saída</th>
                    <th className="py-2 px-3 text-center">Status</th>
                    <th className="py-2 px-3">Obs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {pontos.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        Nenhum registro de ponto lançado ainda.
                      </td>
                    </tr>
                  ) : (
                    pontos.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FFF7F3]">
                        <td className="py-2 px-3 font-mono">{formatDateBR(p.data)}</td>
                        <td className="py-2 px-3 font-bold">{p.colaboradorNome}</td>
                        <td className="py-2 px-3 text-center font-mono">{p.entrada}</td>
                        <td className="py-2 px-3 text-center font-mono">{p.saidaAlmoco} / {p.retornoAlmoco}</td>
                        <td className="py-2 px-3 text-center font-mono">{p.saida}</td>
                        <td className="py-2 px-3 text-center font-bold">{p.status}</td>
                        <td className="py-2 px-3 text-slate-600">{p.obs || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {/* ABA 5: FOLHA & PAGAMENTOS */}
      {tab === 'folha' && (
        <div className="space-y-2.5">
          <Panel className="p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5E1EF] pb-2">
              <div className="text-xs font-bold text-[#0F2C4C]">
                Lançar Folha, Vale ou Benefício (envia direto para Financeiro → Contas a Pagar)
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleGerarFolhaEmLote()}
                className={btnPrimaryCls}
              >
                <BadgeDollarSign className="w-3.5 h-3.5" />
                Gerar Folha Consolidada ({formatBRL(kpis.folhaEstimada)})
              </button>
            </div>
            <form onSubmit={(e) => void handleGerarFolha(e)} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
              <div className="md:col-span-3">
                <Field label="Tipo / Categoria">
                  <select value={folhaCategoria} onChange={(e) => setFolhaCategoria(e.target.value)} className={inputCls}>
                    <option value="Folha de Pagamento">Folha de Pagamento</option>
                    <option value="Vale / Adiantamento">Vale / Adiantamento</option>
                    <option value="Benefícios (VR/VT)">Benefícios (VR/VT)</option>
                    <option value="Férias / 13º Salário">Férias / 13º Salário</option>
                    <option value="Rescisão">Rescisão</option>
                    <option value="Comissão Motorista">Comissão Motorista</option>
                  </select>
                </Field>
              </div>
              <div className="md:col-span-3">
                <Field label="Colaborador / Favorecido" required>
                  <input
                    value={folhaParceiro}
                    onChange={(e) => setFolhaParceiro(e.target.value)}
                    placeholder="Nome do colaborador..."
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="Vencimento">
                  <input type="date" value={folhaVenc} onChange={(e) => setFolhaVenc(e.target.value)} className={inputCls} />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="Valor (R$)" required>
                  <input
                    value={folhaValor}
                    onChange={(e) => setFolhaValor(e.target.value)}
                    placeholder="0,00"
                    className={`${inputCls} font-mono`}
                  />
                </Field>
              </div>
              <div className="md:col-span-2">
                <button type="submit" disabled={saving} className={`${btnPrimaryCls} w-full`}>
                  Lançar no Financeiro
                </button>
              </div>
              <div className="md:col-span-12">
                <input
                  value={folhaDesc}
                  onChange={(e) => setFolhaDesc(e.target.value)}
                  placeholder="Descrição complementar (ex.: Adiantamento quinzenal, horas extras, bônus)..."
                  className={inputCls}
                />
              </div>
            </form>
          </Panel>

          <Panel>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#232E36] text-white text-[11px] font-semibold">
                    <th className="py-2 px-3">Número</th>
                    <th className="py-2 px-3">Categoria</th>
                    <th className="py-2 px-3">Favorecido / Descrição</th>
                    <th className="py-2 px-3">Vencimento</th>
                    <th className="py-2 px-3 text-right">Valor</th>
                    <th className="py-2 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {folhaEntries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        Nenhum lançamento de folha ou benefício registrado ainda.
                      </td>
                    </tr>
                  ) : (
                    folhaEntries.map((f) => (
                      <tr key={f.id} className="hover:bg-[#FFF7F3]">
                        <td className="py-2 px-3 font-mono font-bold text-[#1565C0]">{f.numero}</td>
                        <td className="py-2 px-3 font-semibold">{f.categoria}</td>
                        <td className="py-2 px-3">
                          <div className="font-bold">{f.parceiro}</div>
                          {f.descricao && <div className="text-[10px] text-slate-500">{f.descricao}</div>}
                        </td>
                        <td className="py-2 px-3 font-mono">{formatDateBR(f.vencimento)}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold">{formatBRL(f.valor)}</td>
                        <td className="py-2 px-3 text-center uppercase text-[10px] font-bold">{f.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {/* ABA 6: FÉRIAS & AFASTAMENTOS */}
      {tab === 'ferias' && (
        <Panel className="p-3 space-y-2.5">
          <div className="text-xs font-bold text-[#0F2C4C] border-b border-[#D5E1EF] pb-2">
            Controle Rápido de Situação (Ativo, Férias, Afastado, Desligado)
          </div>
          {colaboradores.length === 0 ? (
            <EmptyState
              title="Nenhum colaborador cadastrado"
              description="Admita colaboradores para acompanhar férias e afastamentos."
              actionLabel="Novo Colaborador"
              onAction={openNewColab}
            />
          ) : (
            <div className="divide-y divide-[#EEF2F6]">
              {colaboradores.map((c) => {
                const st = c.statusLabel || (c.ativo ? 'Ativo' : 'Desligado');
                return (
                  <div key={c.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-[#0F172A]">{c.nome}</div>
                      <div className="text-[11px] text-slate-600">
                        {c.subtipo || 'Cargo não informado'} · {c.setor || 'Setor não definido'}
                        {c.dataRef ? ` · Ref.: ${formatDateBR(c.dataRef)}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {RH_STATUS_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={saving || st === opt}
                          onClick={() => void handleQuickStatus(c, opt)}
                          className={`px-2 py-1 text-[10px] font-bold border rounded-[2px] cursor-pointer ${
                            st === opt
                              ? statusBadgeCls(opt)
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {st === opt && <CheckCircle2 className="w-3 h-3 inline mr-0.5" />}
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      )}

      {/* Modal: Novo / Editar Colaborador */}
      <ModalShell
        open={colabOpen}
        title={editingColabId ? 'Editar Colaborador' : 'Admitir Novo Colaborador'}
        onClose={() => setColabOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={(e) => void handleSaveColab(e)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="sm:col-span-2">
              <Field label="Nome completo" required>
                <input required value={cNome} onChange={(e) => setCNome(e.target.value)} className={inputCls} />
              </Field>
            </div>
            <Field label="CPF">
              <input value={cCpf} onChange={(e) => setCCpf(e.target.value)} placeholder="000.000.000-00" className={`${inputCls} font-mono`} />
            </Field>
            <Field label="Data de admissão">
              <input type="date" value={cAdmissao} onChange={(e) => setCAdmissao(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Cargo / Função">
              <input value={cCargo} onChange={(e) => setCCargo(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Setor">
              <select value={cSetor} onChange={(e) => setCSetor(e.target.value)} className={inputCls}>
                {RH_SETORES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Salário base (R$)">
              <input value={cSalario} onChange={(e) => setCSalario(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="Status">
              <select value={cStatus} onChange={(e) => setCStatus(e.target.value)} className={inputCls}>
                {RH_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Telefone / WhatsApp">
              <input value={cTelefone} onChange={(e) => setCTelefone(e.target.value)} className={inputCls} />
            </Field>
            <Field label="E-mail">
              <input type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} className={inputCls} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Observações (ASO, exames, NR, horário, banco)">
                <textarea rows={2} value={cObs} onChange={(e) => setCObs(e.target.value)} className={inputCls} />
              </Field>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#D5E1EF]">
            <button type="button" onClick={() => setColabOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar Colaborador'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal: Novo Motorista rápido */}
      <ModalShell
        open={drvOpen}
        title="Cadastrar Motorista (RH / Frota)"
        onClose={() => setDrvOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleSaveDriver(e)} className="space-y-3">
          <Field label="Nome completo" required>
            <input required value={dNome} onChange={(e) => setDNome(e.target.value)} className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="CPF" required>
              <input required value={dCpf} onChange={(e) => setDCpf(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="Categoria CNH">
              <select value={dCnh} onChange={(e) => setDCnh(e.target.value as Driver['cnhCategoria'])} className={inputCls}>
                {(['B', 'C', 'D', 'E'] as const).map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </Field>
            <Field label="Vínculo">
              <select value={dVinculo} onChange={(e) => setDVinculo(e.target.value as Driver['vinculo'])} className={inputCls}>
                <option value="Próprio">Próprio</option>
                <option value="Agregado">Agregado</option>
                <option value="Terceiro">Terceiro</option>
              </select>
            </Field>
            <Field label="Telefone">
              <input value={dTel} onChange={(e) => setDTel(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#D5E1EF]">
            <button type="button" onClick={() => setDrvOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar Motorista'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal: Confirmação de exclusão */}
      <ModalShell
        open={Boolean(deleteTarget)}
        title="Confirmar exclusão"
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-sm"
      >
        <div className="space-y-3 text-xs">
          <div className="flex items-start gap-2 text-red-900 bg-red-50 border border-red-300 p-2.5 rounded">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Deseja excluir o colaborador <strong>{deleteTarget?.nome}</strong>?
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteTarget(null)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDeleteColab()}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-[2px] cursor-pointer"
            >
              Excluir
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
}
