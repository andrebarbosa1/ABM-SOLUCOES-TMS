import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Eraser,
  FileSpreadsheet,
  FileText,
  Filter,
  GitFork,
  Layers,
  Lock,
  Paperclip,
  Plus,
  Printer,
  Puzzle,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  Coleta,
  Manifesto,
  ManifestoStatus,
  Minuta,
  ScreenCode,
  TmsDataState,
} from '../../lib/types';
import {
  clampNum,
  clampStr,
  exportToCsv,
  formatBRL,
  formatDateBR,
  formatIsoDateTimeBR,
  formatKg,
  formatTimestampBR,
  generateDocId,
  generateSeqCode,
  MANIFESTO_STATUS_META,
  MINUTA_STATUS_META,
  todayISO,
} from '../../lib/tmsUtils';
import {
  addMinutaEventAndStatus,
  bumpWorkspaceCounter,
  createRecord,
  deleteRecord,
  updateRecord,
} from '../../lib/tmsService';
import { ManifestoPrintModal, VolumeLabelsModal } from '../BarcodeLabelsModal';
import { TripDocumentsModal } from '../TripDocumentsModal';
import { TripKmModal } from '../TripKmModal';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  Field,
  inputCls,
  ModalShell,
} from '../UiPrimitives';

type ViagemTab =
  | 'pesquisar'
  | 'viagem'
  | 'auditoria'
  | 'servicos'
  | 'anexos'
  | 'ciot'
  | 'documentos';

type TipoViagem = 'Todas' | 'Mista' | 'Lotação' | 'Fracionada' | 'Pré-Viagem';
type SmpStatus = 'aprovada' | 'aguardando' | 'pendente' | 'recusada';

function deriveTipoViagem(m: Manifesto): Exclude<TipoViagem, 'Todas'> {
  if (m.status === 'aberto' && m.minutaIds.length === 0) return 'Pré-Viagem';
  if (m.minutaIds.length === 1) return 'Lotação';
  if (m.minutaIds.length > 1) return 'Mista';
  return 'Fracionada';
}

function deriveSmpStatus(m: Manifesto): SmpStatus {
  if (m.status === 'cancelado') return 'recusada';
  if (m.ciot && m.ciot.trim().length > 0) return 'aprovada';
  if (m.status === 'em_viagem') return 'aguardando';
  return 'pendente';
}

function renderStatusIcon(status: ManifestoStatus) {
  switch (status) {
    case 'aberto':
      return <Puzzle className="w-4 h-4 text-[#1565C0]" />;
    case 'em_viagem':
      return <Truck className="w-4 h-4 text-[#DC2626]" />;
    case 'encerrado':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
    case 'cancelado':
      return <Ban className="w-4 h-4 text-red-600" />;
  }
}

function renderSmpIcon(smp: SmpStatus) {
  switch (smp) {
    case 'aprovada':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
    case 'aguardando':
      return <Clock className="w-4 h-4 text-amber-500" />;
    case 'recusada':
      return <Ban className="w-4 h-4 text-red-600" />;
    default:
      return <span className="text-slate-300 font-mono text-[10px]">—</span>;
  }
}

const CLASSIC_TABS: Array<{ id: ViagemTab; label: string }> = [
  { id: 'pesquisar', label: 'Pesquisar' },
  { id: 'viagem', label: 'Viagem' },
  { id: 'auditoria', label: 'Auditoria' },
  { id: 'servicos', label: 'Serviços' },
  { id: 'anexos', label: 'Anexos' },
  { id: 'ciot', label: 'CIOT Frota Própria' },
  { id: 'documentos', label: 'Documentos Agrupados' },
];

export function ControleViagensScreen({
  uid,
  operatorName,
  data,
  onRefresh,
  onNotify,
  onNavigate,
  isFavorite,
  onToggleFavorite,
}: {
  uid: string;
  operatorName: string;
  data: TmsDataState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onNavigate: (code: ScreenCode) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<ViagemTab>('pesquisar');
  const [selectedId, setSelectedId] = useState<string | null>(data.manifestos[0]?.id ?? null);
  const [detailsOpen, setDetailsOpen] = useState(true);

  // Filtros (alinhados com a imagem de Controle de Viagens)
  const [ano, setAno] = useState(String(new Date().getFullYear()));
  const [numero, setNumero] = useState('');
  const [tipoDocto, setTipoDocto] = useState<'CT' | 'MDF-e' | 'NF-e' | 'CIOT'>('CT');
  const [nrDocumento, setNrDocumento] = useState('');
  const [periodoDe, setPeriodoDe] = useState('');
  const [periodoAte, setPeriodoAte] = useState('');
  const [filialOrigem, setFilialOrigem] = useState('');
  const [filialDestino, setFilialDestino] = useState('');
  const [municipioOrigem, setMunicipioOrigem] = useState('');
  const [municipioDestino, setMunicipioDestino] = useState('');
  const [motoristaFilter, setMotoristaFilter] = useState('');
  const [veiculoFilter, setVeiculoFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ativas' | 'todas' | ManifestoStatus>('ativas');
  const [smpFilter, setSmpFilter] = useState<'todas' | SmpStatus>('todas');
  const [tipoViagemFilter, setTipoViagemFilter] = useState<TipoViagem>('Todas');

  // Opções (painel direito)
  const [optSomentePreViagem, setOptSomentePreViagem] = useState(false);
  const [optComCiot, setOptComCiot] = useState(false);
  const [optComTerceiro, setOptComTerceiro] = useState(false);
  const [optFiltrarPeriodo, setOptFiltrarPeriodo] = useState<'saida' | 'inclusao' | 'todos'>('todos');
  const [optMotoristaStatus, setOptMotoristaStatus] = useState<'todos' | 'ativo' | 'em_viagem'>('todos');

  // Modais
  const [newOpen, setNewOpen] = useState(false);
  const [printManifesto, setPrintManifesto] = useState<Manifesto | null>(null);
  const [docsModalId, setDocsModalId] = useState<string | null>(null);
  const [labelsMinuta, setLabelsMinuta] = useState<Minuta | null>(null);
  const docsModalManifesto = docsModalId
    ? data.manifestos.find((m) => m.id === docsModalId) ?? null
    : null;
  const [kmModal, setKmModal] = useState<{
    manifesto: Manifesto;
    mode: 'iniciar' | 'finalizar';
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // Nova Viagem form state
  const [nOrigem, setNOrigem] = useState('Guarulhos / SP');
  const [nDestino, setNDestino] = useState('Curitiba / PR');
  const [nPlaca, setNPlaca] = useState('');
  const [nMotorista, setNMotorista] = useState('');
  const [nCiot, setNCiot] = useState('');
  const [nSaida, setNSaida] = useState(todayISO());
  const [nFreteTerceiro, setNFreteTerceiro] = useState('0');
  const [nMinutaIds, setNMinutaIds] = useState<string[]>([]);
  const [nStatusInicial, setNStatusInicial] = useState<'aberto' | 'em_viagem'>('aberto');

  const shortOperator = operatorName ? operatorName.toLowerCase().replace(/\s+/g, '.') : 'operador';

  // Opções únicas para selects
  const origensUnicas = useMemo(
    () => Array.from(new Set(data.manifestos.map((m) => m.origem).filter(Boolean))).sort(),
    [data.manifestos],
  );
  const destinosUnicos = useMemo(
    () => Array.from(new Set(data.manifestos.map((m) => m.destino).filter(Boolean))).sort(),
    [data.manifestos],
  );

  // Filtragem principal
  const filteredViagens = useMemo(() => {
    const numQ = numero.trim().toLowerCase();
    const docQ = nrDocumento.trim().toLowerCase();
    const munOriQ = municipioOrigem.trim().toLowerCase();
    const munDesQ = municipioDestino.trim().toLowerCase();

    return data.manifestos.filter((m) => {
      // Status principal — por padrão "ativas" mostra TODAS montadas ('aberto') e em trânsito ('em_viagem')!
      if (statusFilter === 'ativas' && m.status !== 'aberto' && m.status !== 'em_viagem') {
        return false;
      }
      if (
        statusFilter !== 'ativas' &&
        statusFilter !== 'todas' &&
        m.status !== statusFilter
      ) {
        return false;
      }

      if (optSomentePreViagem && m.status !== 'aberto') return false;
      if (optComCiot && !(m.ciot && m.ciot.trim())) return false;
      if (optComTerceiro && !(m.freteTerceiro && m.freteTerceiro > 0)) return false;

      if (ano.trim() && m.dataSaida && !m.dataSaida.startsWith(ano.trim())) return false;
      if (numQ && !m.numero.toLowerCase().includes(numQ)) return false;
      if (filialOrigem && m.origem !== filialOrigem) return false;
      if (filialDestino && m.destino !== filialDestino) return false;
      if (munOriQ && !m.origem.toLowerCase().includes(munOriQ)) return false;
      if (munDesQ && !m.destino.toLowerCase().includes(munDesQ)) return false;
      if (motoristaFilter && m.motoristaNome !== motoristaFilter) return false;
      if (veiculoFilter && m.veiculoPlaca !== veiculoFilter) return false;

      const tv = deriveTipoViagem(m);
      if (tipoViagemFilter !== 'Todas' && tv !== tipoViagemFilter) return false;

      const smp = deriveSmpStatus(m);
      if (smpFilter !== 'todas' && smp !== smpFilter) return false;

      if (optMotoristaStatus !== 'todos') {
        const drv = data.drivers.find((d) => d.nome === m.motoristaNome);
        if (drv && drv.status !== optMotoristaStatus) return false;
      }

      if (optFiltrarPeriodo !== 'todos' && (periodoDe || periodoAte)) {
        const dateStr =
          optFiltrarPeriodo === 'saida'
            ? m.dataSaida
            : m.createdAt?.toDate
              ? m.createdAt.toDate().toISOString().slice(0, 10)
              : m.dataSaida;
        if (periodoDe && dateStr < periodoDe) return false;
        if (periodoAte && dateStr > periodoAte) return false;
      }

      if (docQ) {
        if (tipoDocto === 'MDF-e' && !m.numero.toLowerCase().includes(docQ)) return false;
        if (tipoDocto === 'CIOT' && !(m.ciot ?? '').toLowerCase().includes(docQ)) return false;
        if (tipoDocto === 'CT' || tipoDocto === 'NF-e') {
          const docs = data.minutas.filter((min) => m.minutaIds.includes(min.id));
          const hit = docs.some(
            (min) =>
              min.numero.toLowerCase().includes(docQ) ||
              (min.numeroNfe ?? '').toLowerCase().includes(docQ),
          );
          if (!hit) return false;
        }
      }

      return true;
    });
  }, [
    data.manifestos,
    data.drivers,
    data.minutas,
    ano,
    numero,
    tipoDocto,
    nrDocumento,
    periodoDe,
    periodoAte,
    filialOrigem,
    filialDestino,
    municipioOrigem,
    municipioDestino,
    motoristaFilter,
    veiculoFilter,
    statusFilter,
    smpFilter,
    tipoViagemFilter,
    optSomentePreViagem,
    optComCiot,
    optComTerceiro,
    optFiltrarPeriodo,
    optMotoristaStatus,
  ]);

  const selectedViagem =
    filteredViagens.find((m) => m.id === selectedId) ??
    data.manifestos.find((m) => m.id === selectedId) ??
    filteredViagens[0] ??
    null;

  const selectedDocs = useMemo(
    () =>
      selectedViagem
        ? data.minutas.filter((min) => selectedViagem.minutaIds.includes(min.id))
        : [],
    [selectedViagem, data.minutas],
  );

  const selectedServices = useMemo(() => {
    if (!selectedViagem) return [];
    const placa = selectedViagem.veiculoPlaca;
    const abas = data.abastecimentos
      .filter((a) => a.veiculoPlaca === placa)
      .map((a) => ({
        id: a.id,
        data: a.data,
        tipo: 'Abastecimento',
        detalhe: `${a.combustivel} · ${a.litros.toFixed(1)} L · ${a.posto || 'Posto'}`,
        valor: a.valorTotal,
      }));
    const mans = data.manutencoes
      .filter((m) => m.veiculoPlaca === placa)
      .map((m) => ({
        id: m.id,
        data: m.data,
        tipo: m.tipo,
        detalhe: `${m.descricao}${m.fornecedor ? ` · ${m.fornecedor}` : ''}`,
        valor: m.valorTotal,
      }));
    return [...abas, ...mans].sort((a, b) => b.data.localeCompare(a.data));
  }, [selectedViagem, data.abastecimentos, data.manutencoes]);

  const clearFilters = () => {
    setAno(String(new Date().getFullYear()));
    setNumero('');
    setNrDocumento('');
    setPeriodoDe('');
    setPeriodoAte('');
    setFilialOrigem('');
    setFilialDestino('');
    setMunicipioOrigem('');
    setMunicipioDestino('');
    setMotoristaFilter('');
    setVeiculoFilter('');
    setStatusFilter('ativas');
    setSmpFilter('todas');
    setTipoViagemFilter('Todas');
    setOptSomentePreViagem(false);
    setOptComCiot(false);
    setOptComTerceiro(false);
    setOptFiltrarPeriodo('todos');
    setOptMotoristaStatus('todos');
  };

  const handleConfirmKm = async (km: number) => {
    if (!kmModal) return;
    const { manifesto: m, mode } = kmModal;
    const next: ManifestoStatus = mode === 'iniciar' ? 'em_viagem' : 'encerrado';
    setBusy(true);
    try {
      await updateRecord(
        'manifestos',
        m.id,
        mode === 'iniciar'
          ? { status: next, kmSaida: km, motoristaCiente: false, motoristaCienteEm: '' }
          : { status: next, kmChegada: km },
      );
      const vehicle = data.vehicles.find(
        (v) =>
          v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
          m.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
      );
      if (vehicle) {
        await updateRecord('vehicles', vehicle.id, {
          kmAtual: km,
          status: mode === 'iniciar' ? 'em_viagem' : 'disponivel',
        }).catch(() => {});
      }
      setKmModal(null);
      await onRefresh();
      onNotify(
        mode === 'iniciar'
          ? `Viagem ${m.numero} em trânsito (${km.toLocaleString('pt-BR')} km). Alerta enviado no App para ${m.motoristaNome} (Placa ${m.veiculoPlaca}).`
          : `Viagem ${m.numero} finalizada com ${km.toLocaleString('pt-BR')} km.`,
      );
    } catch {
      onNotify('Erro ao atualizar status/KM da viagem.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDocToTrip = async (m: Manifesto, doc: Minuta) => {
    const nextIds = Array.from(new Set([...m.minutaIds, doc.id])).slice(0, 50);
    const picked = data.minutas.filter((item) => nextIds.includes(item.id));
    await updateRecord('manifestos', m.id, {
      minutaIds: nextIds,
      pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
      volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
      valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
    });
    const nextMinStatus =
      m.status === 'em_viagem' && (doc.status === 'emitida' || doc.status === 'ocorrencia')
        ? 'em_transito'
        : doc.status;
    await addMinutaEventAndStatus(uid, doc.id, nextMinStatus, {
      codigo: 'TR',
      titulo: `CT-e lido na viagem ${m.numero}`,
      local: m.origem,
      detalhe: `Veículo ${m.veiculoPlaca} · Motorista ${m.motoristaNome}`,
    }).catch(() => {});
    await onRefresh();
    onNotify(`CT-e ${doc.numero} incluído na viagem ${m.numero}.`);
  };

  const handleRemoveDocFromTrip = async (m: Manifesto, doc: Minuta) => {
    const nextIds = m.minutaIds.filter((id) => id !== doc.id);
    const picked = data.minutas.filter((item) => nextIds.includes(item.id));
    await updateRecord('manifestos', m.id, {
      minutaIds: nextIds,
      pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
      volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
      valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
    });
    await onRefresh();
    onNotify(`CT-e ${doc.numero} removido da viagem ${m.numero}.`);
  };

  const handleAddColetaToTrip = async (m: Manifesto, coleta: Coleta) => {
    await updateRecord('coletas', coleta.id, {
      motoristaNome: clampStr(m.motoristaNome, 120),
      veiculoPlaca: clampStr(m.veiculoPlaca.toUpperCase(), 12),
      status: m.status === 'em_viagem' ? 'em_rota' : 'agendada',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} incluída na viagem ${m.numero}.`);
  };

  const handleRemoveColetaFromTrip = async (m: Manifesto, coleta: Coleta) => {
    await updateRecord('coletas', coleta.id, {
      motoristaNome: '',
      veiculoPlaca: '',
      status: 'pendente',
    });
    await onRefresh();
    onNotify(`Coleta ${coleta.numero} removida da viagem ${m.numero}.`);
  };

  const handleTransbordo = async (m: Manifesto) => {
    setBusy(true);
    try {
      const seqMdf = data.workspace?.proximoManifesto ?? 1001;
      const num = generateSeqCode('MDF', seqMdf);
      const newId = generateDocId('MDF');
      await createRecord('manifestos', newId, uid, {
        numero: num,
        origem: m.destino,
        destino: m.destino,
        veiculoPlaca: m.veiculoPlaca,
        motoristaNome: m.motoristaNome,
        ciot: '',
        dataSaida: todayISO(),
        freteTerceiro: 0,
        minutaIds: m.minutaIds.slice(0, 50),
        pesoTotalKg: m.pesoTotalKg,
        volumesTotal: m.volumesTotal,
        valorCargaTotal: m.valorCargaTotal,
        status: 'aberto',
      });
      await bumpWorkspaceCounter(uid, 'proximoManifesto', seqMdf + 1).catch(() => {});
      await onRefresh();
      setSelectedId(newId);
      onNotify(`Transbordo ${num} gerado a partir da viagem ${m.numero}.`);
    } catch {
      onNotify('Erro ao gerar transbordo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (m: Manifesto) => {
    if (m.status !== 'aberto') {
      onNotify('Apenas viagens em Pré-Viagem (Aberto) podem ser excluídas.', 'error');
      return;
    }
    setBusy(true);
    try {
      await deleteRecord('manifestos', m.id);
      if (selectedId === m.id) setSelectedId(null);
      await onRefresh();
      onNotify(`Viagem ${m.numero} excluída.`);
    } catch {
      onNotify('Falha ao excluir viagem.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateViagem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nPlaca.trim() || !nMotorista.trim()) {
      onNotify('Informe placa e motorista para montar a viagem.', 'error');
      return;
    }
    setBusy(true);
    try {
      const picked = data.minutas.filter((m) => nMinutaIds.includes(m.id));
      const seqMdf = data.workspace?.proximoManifesto ?? 1001;
      const num = generateSeqCode('MDF', seqMdf);
      const id = generateDocId('MDF');
      await createRecord('manifestos', id, uid, {
        numero: num,
        origem: clampStr(nOrigem, 90),
        destino: clampStr(nDestino, 90),
        veiculoPlaca: clampStr(nPlaca.toUpperCase(), 12),
        motoristaNome: clampStr(nMotorista, 120),
        ciot: clampStr(nCiot, 30),
        dataSaida: clampStr(nSaida, 20),
        freteTerceiro: clampNum(nFreteTerceiro, 10000000),
        minutaIds: picked.map((p) => p.id).slice(0, 50),
        pesoTotalKg: Number(picked.reduce((s, p) => s + (p.pesoKg || 0), 0).toFixed(2)),
        volumesTotal: picked.reduce((s, p) => s + (p.volumes || 0), 0),
        valorCargaTotal: Number(picked.reduce((s, p) => s + (p.valorNota || 0), 0).toFixed(2)),
        status: nStatusInicial,
        ...(nStatusInicial === 'em_viagem'
          ? { motoristaCiente: false, motoristaCienteEm: '' }
          : {}),
      });
      await bumpWorkspaceCounter(uid, 'proximoManifesto', seqMdf + 1).catch(() => {});
      setNewOpen(false);
      setNMinutaIds([]);
      setNCiot('');
      setSelectedId(id);
      await onRefresh();
      onNotify(
        nStatusInicial === 'em_viagem'
          ? `Viagem ${num} criada em trânsito. Alerta enviado para ${nMotorista} (${nPlaca.toUpperCase()}).`
          : `Viagem ${num} criada (Pré-Viagem).`,
      );
    } catch {
      onNotify('Erro ao montar viagem.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      `controle-viagens-${todayISO()}.csv`,
      [
        'Número',
        'Status',
        'SMP',
        'Placas',
        'Motorista',
        'Tipo Viagem',
        'Filial Origem',
        'Filial Destino',
        'CIOT',
        'Data Inclusão',
        'Data Saída',
        'Minutas',
        'Peso (kg)',
        'Valor Carga (R$)',
      ],
      filteredViagens.map((m) => [
        m.numero,
        MANIFESTO_STATUS_META[m.status].label,
        deriveSmpStatus(m),
        m.veiculoPlaca,
        m.motoristaNome,
        deriveTipoViagem(m),
        m.origem,
        m.destino,
        m.ciot ?? '',
        formatTimestampBR(m.createdAt),
        formatDateBR(m.dataSaida),
        m.minutaIds.length,
        m.pesoTotalKg.toFixed(2).replace('.', ','),
        m.valorCargaTotal.toFixed(2).replace('.', ','),
      ]),
    );
  };

  const totalMontadas = data.manifestos.filter((m) => m.status === 'aberto').length;
  const totalTransito = data.manifestos.filter((m) => m.status === 'em_viagem').length;
  const availableMinutas = data.minutas.filter(
    (m) => m.status !== 'cancelada' && m.status !== 'entregue',
  );

  const labelCls = 'block text-[10px] font-semibold text-[#334155] mb-0.5';
  const compactInputCls =
    'w-full px-2 py-1 text-[11px] bg-white border border-[#B8C5D3] rounded-sm text-[#1E293B] focus:outline-none focus:border-[#F26522] focus:ring-1 focus:ring-[#F26522]/30';

  return (
    <div className="bg-white border border-[#C6D1DC] rounded shadow-sm overflow-hidden">
      {/* Barra superior estilo Brudam / Controle de Viagens */}
      <div className="bg-[#232E36] text-white px-3 py-2 flex items-center justify-between gap-2 border-b-2 border-[#F26522]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] font-bold text-[#F26522]">#130</span>
          <h1 className="text-sm font-bold tracking-tight truncate">Controle de Viagens</h1>
          <span className="hidden sm:inline text-[11px] text-slate-300 ml-2 font-mono">
            {totalMontadas} montada(s) · {totalTransito} em trânsito
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              title={isFavorite ? 'Remover dos favoritos' : 'Fixar nos favoritos'}
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'text-[#F26522] fill-[#F26522]' : 'text-slate-300'}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="p-1 rounded hover:bg-white/10 text-slate-200 cursor-pointer"
            title="Atualizar viagens"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Barra de ícones clássica (espelhando a barra do print, totalmente funcional) */}
      <div className="bg-[#E8EEF5] border-b border-[#C6D1DC] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('pesquisar')}
            title="Pesquisar viagens"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#1565C0]" />
            <span className="hidden md:inline">Pesquisar</span>
          </button>
          <button
            type="button"
            onClick={clearFilters}
            title="Limpar todos os filtros"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden md:inline">Limpar</span>
          </button>
          <button
            type="button"
            disabled={!selectedViagem}
            onClick={() => selectedViagem && setPrintManifesto(selectedViagem)}
            title="Imprimir Manifesto / MDF-e"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] disabled:opacity-45 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#232E36]" />
            <span className="hidden md:inline">Imprimir</span>
          </button>
          <button
            type="button"
            disabled={filteredViagens.length === 0}
            onClick={handleExportCsv}
            title="Exportar planilha CSV"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] disabled:opacity-45 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span className="hidden md:inline">CSV</span>
          </button>
          <span className="h-5 w-px bg-[#C6D1DC] mx-0.5 hidden sm:inline-block" />
          <button
            type="button"
            disabled={!selectedViagem || busy}
            onClick={() => selectedViagem && void handleTransbordo(selectedViagem)}
            title="Gerar Transbordo a partir da viagem selecionada"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#232E36] bg-white border border-[#C6D1DC] rounded-sm hover:border-[#F26522] disabled:opacity-45 cursor-pointer"
          >
            <GitFork className="w-3.5 h-3.5 text-[#F26522]" />
            <span className="hidden lg:inline">Gerar Transbordo</span>
          </button>
          <button
            type="button"
            disabled={!selectedViagem || selectedViagem.status !== 'aberto' || busy}
            onClick={() => selectedViagem && setKmModal({ manifesto: selectedViagem, mode: 'iniciar' })}
            title="Despachar viagem (exige KM atual)"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1565C0] bg-white border border-[#C6D1DC] rounded-sm hover:bg-blue-50 disabled:opacity-45 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Despachar</span>
          </button>
          <button
            type="button"
            disabled={!selectedViagem || selectedViagem.status !== 'em_viagem' || busy}
            onClick={() => selectedViagem && setKmModal({ manifesto: selectedViagem, mode: 'finalizar' })}
            title="Finalizar viagem (exige KM de chegada)"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-700 bg-white border border-[#C6D1DC] rounded-sm hover:bg-emerald-50 disabled:opacity-45 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Finalizar</span>
          </button>
        </div>

        {/* Direita: ícones + (Criar Viagem #131) / - (Excluir Pré-Viagem) */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onNavigate('131')}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-[#F26522] hover:bg-[#D95314] rounded-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Criar Viagem (#131)
          </button>
          <button
            type="button"
            disabled={!selectedViagem || selectedViagem.status !== 'aberto' || busy}
            onClick={() => selectedViagem && void handleDelete(selectedViagem)}
            title="Excluir Pré-Viagem selecionada"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-red-700 bg-white border border-[#C6D1DC] rounded-sm hover:bg-red-50 disabled:opacity-40 cursor-pointer"
          >
            <Ban className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Abas superiores fiéis à imagem */}
      <div className="bg-[#DCE4EE] border-b border-[#B8C5D3] px-2 pt-1 flex items-end gap-0.5 overflow-x-auto brudam-scroll">
        {CLASSIC_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 text-[11px] rounded-t-sm border border-b-0 whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'bg-[#FFF5CC] border-[#D4B85A] text-[#232E36] font-bold'
                  : 'bg-[#EEF3F8] border-[#C6D1DC] text-[#334155] hover:bg-white font-medium'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* CONTEÚDO DA ABA 1: PESQUISAR (idêntica à imagem do Controle de Viagens) */}
      {activeTab === 'pesquisar' && (
        <div className="bg-[#EEF3F8]">
          {/* Bloco de Filtros (esquerda) + Opções (direita) */}
          <div className="p-2.5 grid grid-cols-1 xl:grid-cols-12 gap-2.5 border-b border-[#C6D1DC]">
            {/* Filtros */}
            <fieldset className="xl:col-span-8 border border-[#B8C5D3] rounded-sm p-2.5 bg-[#E6EDF5]">
              <legend className="px-1.5 text-[10px] font-bold text-[#232E36] inline-flex items-center gap-1">
                <Filter className="w-3 h-3 text-[#F26522]" /> Filtros
              </legend>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                <div>
                  <label className={labelCls}>Ano:</label>
                  <input value={ano} onChange={(e) => setAno(e.target.value)} className={`${compactInputCls} font-mono`} placeholder="2026" />
                </div>
                <div>
                  <label className={labelCls}>Número:</label>
                  <input value={numero} onChange={(e) => setNumero(e.target.value)} className={`${compactInputCls} font-mono`} placeholder="MDF-..." />
                </div>
                <div>
                  <label className={labelCls}>Tipo docto:</label>
                  <select value={tipoDocto} onChange={(e) => setTipoDocto(e.target.value as typeof tipoDocto)} className={compactInputCls}>
                    <option value="CT">CT / Minuta</option>
                    <option value="MDF-e">MDF-e</option>
                    <option value="NF-e">NF-e</option>
                    <option value="CIOT">CIOT</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Nr. Documento:</label>
                  <input value={nrDocumento} onChange={(e) => setNrDocumento(e.target.value)} className={`${compactInputCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Período de:</label>
                  <input type="date" value={periodoDe} onChange={(e) => setPeriodoDe(e.target.value)} className={`${compactInputCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>até:</label>
                  <input type="date" value={periodoAte} onChange={(e) => setPeriodoAte(e.target.value)} className={`${compactInputCls} font-mono`} />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>Filial origem:</label>
                  <select value={filialOrigem} onChange={(e) => setFilialOrigem(e.target.value)} className={compactInputCls}>
                    <option value="">Todos...</option>
                    {origensUnicas.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Filial destino:</label>
                  <select value={filialDestino} onChange={(e) => setFilialDestino(e.target.value)} className={compactInputCls}>
                    <option value="">Todos...</option>
                    {destinosUnicos.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Status SMP:</label>
                  <select value={smpFilter} onChange={(e) => setSmpFilter(e.target.value as typeof smpFilter)} className={compactInputCls}>
                    <option value="todas">Todas...</option>
                    <option value="aprovada">Aprovada (CIOT OK)</option>
                    <option value="aguardando">Aguardando Monitoramento</option>
                    <option value="pendente">Pendente / N/A</option>
                    <option value="recusada">Recusada</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>Município Origem:</label>
                  <input value={municipioOrigem} onChange={(e) => setMunicipioOrigem(e.target.value)} placeholder="Todos..." className={compactInputCls} />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Município Destino:</label>
                  <input value={municipioDestino} onChange={(e) => setMunicipioDestino(e.target.value)} placeholder="Todos..." className={compactInputCls} />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Motorista:</label>
                  <select value={motoristaFilter} onChange={(e) => setMotoristaFilter(e.target.value)} className={compactInputCls}>
                    <option value="">Todos...</option>
                    {data.drivers.map((d) => <option key={d.id} value={d.nome}>{d.nome}</option>)}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>Veículo / Placa:</label>
                  <select value={veiculoFilter} onChange={(e) => setVeiculoFilter(e.target.value)} className={`${compactInputCls} font-mono`}>
                    <option value="">Todos...</option>
                    {data.vehicles.map((v) => <option key={v.id} value={v.placa}>{v.placa} · {v.tipoVeiculo}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Status:</label>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className={compactInputCls}>
                    <option value="ativas">Montadas e Em Trânsito</option>
                    <option value="todas">Todas...</option>
                    <option value="aberto">Pré-Viagem / Montada</option>
                    <option value="em_viagem">Em Trânsito</option>
                    <option value="encerrado">Finalizada</option>
                    <option value="cancelado">Cancelada</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Tipos de viagem:</label>
                  <select value={tipoViagemFilter} onChange={(e) => setTipoViagemFilter(e.target.value as TipoViagem)} className={compactInputCls}>
                    <option value="Todas">Todas</option>
                    <option value="Mista">Mista</option>
                    <option value="Lotação">Lotação</option>
                    <option value="Fracionada">Fracionada</option>
                    <option value="Pré-Viagem">Pré-Viagem</option>
                  </select>
                </div>
              </div>
            </fieldset>

            {/* Opções */}
            <fieldset className="xl:col-span-4 border border-[#B8C5D3] rounded-sm p-2.5 bg-[#E6EDF5] space-y-2 text-[11px] text-[#232E36]">
              <legend className="px-1.5 text-[10px] font-bold text-[#232E36]">Opções</legend>

              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={optSomentePreViagem} onChange={(e) => setOptSomentePreViagem(e.target.checked)} className="accent-[#F26522]" />
                  Pré-Viagem
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={optComCiot} onChange={(e) => setOptComCiot(e.target.checked)} className="accent-[#F26522]" />
                  Com CIOT
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={optComTerceiro} onChange={(e) => setOptComTerceiro(e.target.checked)} className="accent-[#F26522]" />
                  Frete Terceiro
                </label>
              </div>

              <div className="border-t border-[#C6D1DC] pt-1.5">
                <div className="text-[10px] font-semibold text-slate-600 mb-1">Filtrar Período:</div>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'todos'} onChange={() => setOptFiltrarPeriodo('todos')} className="accent-[#1565C0]" />
                    Todas datas
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'saida'} onChange={() => setOptFiltrarPeriodo('saida')} className="accent-[#1565C0]" />
                    Previsão Partida
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fp" checked={optFiltrarPeriodo === 'inclusao'} onChange={() => setOptFiltrarPeriodo('inclusao')} className="accent-[#1565C0]" />
                    Inclusão da Viagem
                  </label>
                </div>
              </div>

              <div className="border-t border-[#C6D1DC] pt-1.5">
                <div className="text-[10px] font-semibold text-slate-600 mb-1">Filtrar motorista:</div>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fm" checked={optMotoristaStatus === 'todos'} onChange={() => setOptMotoristaStatus('todos')} className="accent-[#1565C0]" />
                    Todos
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fm" checked={optMotoristaStatus === 'ativo'} onChange={() => setOptMotoristaStatus('ativo')} className="accent-[#1565C0]" />
                    Liberado
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="fm" checked={optMotoristaStatus === 'em_viagem'} onChange={() => setOptMotoristaStatus('em_viagem')} className="accent-[#1565C0]" />
                    Em viagem
                  </label>
                </div>
              </div>
            </fieldset>
          </div>

          {/* Grade densa de viagens (colunas idênticas à foto!) */}
          <div className="bg-white min-h-[290px] overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="bg-[#232E36] text-white sticky top-0">
                <tr>
                  <th className="py-1.5 px-2 text-center w-9 border-r border-white/10" title="Status da Viagem">S</th>
                  <th className="py-1.5 px-2 text-center w-10 border-r border-white/10" title="Status SMP / Monitoramento">SMP</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Número</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Placas</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Motorista</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Tipo Viagem</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Filial Origem</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Filial Destino</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Usuário incluiu</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Linha / CIOT</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Data inclusão</th>
                  <th className="py-1.5 px-2.5 border-r border-white/10">Saída / Chegada</th>
                  <th className="py-1.5 px-2.5">Usuário alterou</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredViagens.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-14 px-6 text-center text-slate-500 text-xs">
                      Nenhuma viagem montada ou em trânsito encontrada para os filtros selecionados.
                      <div className="mt-3 flex justify-center gap-2">
                        {statusFilter === 'ativas' && data.manifestos.length > 0 && (
                          <button type="button" onClick={() => setStatusFilter('todas')} className={btnSecondaryCls}>
                            Mostrar todas ({data.manifestos.length})
                          </button>
                        )}
                        <button type="button" onClick={() => setNewOpen(true)} className={btnPrimaryCls}>
                          <Plus className="w-3.5 h-3.5" />
                          Montar nova viagem
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredViagens.map((m, idx) => {
                    const isSelected = selectedViagem?.id === m.id;
                    const smp = deriveSmpStatus(m);
                    return (
                      <tr
                        key={m.id}
                        title="Clique para abrir todos os documentos desta viagem"
                        onClick={() => {
                          setSelectedId(m.id);
                          setDocsModalId(m.id);
                        }}
                        onDoubleClick={() => {
                          setSelectedId(m.id);
                          setDocsModalId(null);
                          setActiveTab('viagem');
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#0078D7] text-white'
                            : idx % 2 === 1
                              ? 'bg-[#F8FAFC] hover:bg-[#FFF7F3] text-[#1E293B]'
                              : 'bg-white hover:bg-[#FFF7F3] text-[#1E293B]'
                        }`}
                      >
                        <td className="py-1.5 px-2 text-center border-r border-black/5">
                          <span className="inline-flex items-center justify-center bg-white/95 rounded p-0.5">
                            {renderStatusIcon(m.status)}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-center border-r border-black/5">
                          <span className="inline-flex items-center justify-center">
                            {renderSmpIcon(smp)}
                          </span>
                        </td>
                        <td className={`py-1.5 px-2.5 font-mono font-bold whitespace-nowrap border-r border-black/5 ${isSelected ? 'text-white' : 'text-[#1565C0]'}`}>
                          <span>{m.numero}</span>
                          {m.status === 'em_viagem' && (
                            <span
                              title={
                                m.motoristaCiente
                                  ? `Motorista deu CIENTE em ${formatIsoDateTimeBR(m.motoristaCienteEm)}`
                                  : 'Aguardando motorista dar CIENTE no App (#700)'
                              }
                              className={`ml-1.5 inline-block px-1 py-0.2 rounded text-[9px] font-bold align-middle ${
                                m.motoristaCiente
                                  ? isSelected
                                    ? 'bg-emerald-300 text-emerald-950'
                                    : 'bg-emerald-100 text-emerald-800'
                                  : isSelected
                                    ? 'bg-amber-300 text-amber-950'
                                    : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {m.motoristaCiente ? 'CIENTE' : 'PEND. CIENTE'}
                            </span>
                          )}
                          {(() => {
                            const idSet = new Set(m.minutaIds);
                            const occCount = data.ocorrencias.filter((o) => idSet.has(o.minutaId)).length;
                            const entCount = data.minutas.filter((d) => idSet.has(d.id) && d.status === 'entregue').length;
                            if (occCount === 0 && entCount === 0) return null;
                            return (
                              <span className="ml-1.5 inline-flex items-center gap-1 align-middle">
                                {entCount > 0 && (
                                  <span
                                    title={`${entCount} baixa(s) de entrega`}
                                    className={`px-1 py-0.2 rounded text-[9px] font-bold ${isSelected ? 'bg-emerald-300 text-emerald-950' : 'bg-emerald-100 text-emerald-800'}`}
                                  >
                                    {entCount} bx
                                  </span>
                                )}
                                {occCount > 0 && (
                                  <span
                                    title={`${occCount} ocorrência(s) registrada(s)`}
                                    className={`px-1 py-0.2 rounded text-[9px] font-bold ${isSelected ? 'bg-red-200 text-red-950' : 'bg-red-100 text-red-800'}`}
                                  >
                                    {occCount} oc
                                  </span>
                                )}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono font-semibold whitespace-nowrap border-r border-black/5">
                          {m.veiculoPlaca}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap border-r border-black/5 max-w-[180px] truncate uppercase">
                          {m.motoristaNome}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap border-r border-black/5">
                          {deriveTipoViagem(m)}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap border-r border-black/5">
                          {m.origem}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap border-r border-black/5">
                          {m.destino}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap border-r border-black/5">
                          {shortOperator}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono whitespace-nowrap border-r border-black/5">
                          {m.ciot || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums whitespace-nowrap border-r border-black/5">
                          {formatTimestampBR(m.createdAt)}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums whitespace-nowrap border-r border-black/5">
                          {m.status === 'encerrado'
                            ? `${formatDateBR(m.dataSaida)} (Fin.)`
                            : formatDateBR(m.dataSaida)}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                          {shortOperator}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Barra expansível "Detalhes da viagem" */}
          <div className="border-t border-[#B8C5D3] bg-[#F4F7FA]">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              className="w-full px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[#1565C0] hover:bg-[#E8EEF5] cursor-pointer text-left"
            >
              {detailsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              Detalhes da viagem
              {selectedViagem && (
                <span className="font-mono text-[#232E36] ml-1">
                  — {selectedViagem.numero} ({selectedViagem.veiculoPlaca} · {selectedViagem.motoristaNome})
                </span>
              )}
            </button>

            {detailsOpen && selectedViagem && (
              <div className="px-3 pb-2.5 pt-1 flex flex-wrap items-center justify-between gap-3 text-[11px] border-t border-[#DCE4EE]">
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  <span><strong>Rota:</strong> {selectedViagem.origem} → {selectedViagem.destino}</span>
                  <span><strong>Documentos:</strong> <span className="font-mono">{selectedViagem.minutaIds.length}</span> CT-e/minuta(s)</span>
                  <span><strong>Volumes:</strong> <span className="font-mono">{selectedViagem.volumesTotal}</span></span>
                  <span><strong>Peso:</strong> <span className="font-mono">{formatKg(selectedViagem.pesoTotalKg)}</span></span>
                  <span><strong>Valor Carga:</strong> <span className="font-mono">{formatBRL(selectedViagem.valorCargaTotal)}</span></span>
                  <span><strong>CIOT:</strong> <span className="font-mono">{selectedViagem.ciot || 'Pendente'}</span></span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDocsModalId(selectedViagem.id)}
                    className="text-[#1565C0] font-semibold hover:underline cursor-pointer"
                  >
                    Ver documentos ({selectedDocs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('viagem')}
                    className="text-[#F26522] font-semibold hover:underline cursor-pointer"
                  >
                    Abrir ficha completa
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 2: VIAGEM (ficha completa da viagem selecionada) */}
      {activeTab === 'viagem' && (
        <div className="p-4 bg-[#EEF3F8]">
          {!selectedViagem ? (
            <div className="bg-white border border-[#C6D1DC] rounded p-8 text-center text-xs text-slate-500">
              Selecione uma viagem na aba <strong>Pesquisar</strong> para visualizar os detalhes.
            </div>
          ) : (
            <div className="bg-white border border-[#C6D1DC] rounded p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    {renderStatusIcon(selectedViagem.status)}
                    <span className="text-lg font-bold font-mono text-[#1565C0]">
                      {selectedViagem.numero}
                    </span>
                    <span className={`text-xs font-bold ${MANIFESTO_STATUS_META[selectedViagem.status].colorClass}`}>
                      {MANIFESTO_STATUS_META[selectedViagem.status].label}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    {selectedViagem.origem} → {selectedViagem.destino} · {deriveTipoViagem(selectedViagem)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setPrintManifesto(selectedViagem)} className={btnSecondaryCls}>
                    <Printer className="w-3.5 h-3.5" /> Imprimir MDF-e
                  </button>
                  {selectedViagem.status === 'aberto' && (
                    <button type="button" onClick={() => setKmModal({ manifesto: selectedViagem, mode: 'iniciar' })} className={btnPrimaryCls}>
                      <Truck className="w-3.5 h-3.5" /> Despachar Viagem
                    </button>
                  )}
                  {selectedViagem.status === 'em_viagem' && (
                    <button
                      type="button"
                      onClick={() => setKmModal({ manifesto: selectedViagem, mode: 'finalizar' })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Finalizar Viagem
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Placa do Veículo</div>
                  <div className="font-mono text-sm font-bold text-[#232E36] mt-0.5">{selectedViagem.veiculoPlaca}</div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Motorista</div>
                  <div className="font-semibold text-[#232E36] mt-0.5">{selectedViagem.motoristaNome}</div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Data de Saída</div>
                  <div className="font-mono font-semibold text-[#232E36] mt-0.5">{formatDateBR(selectedViagem.dataSaida)}</div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">CIOT / SMP</div>
                  <div className="font-mono font-semibold text-[#232E36] mt-0.5 flex items-center gap-1.5">
                    {renderSmpIcon(deriveSmpStatus(selectedViagem))}
                    {selectedViagem.ciot || 'Pendente'}
                  </div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">KM Saída / Chegada</div>
                  <div className="font-mono font-bold text-[#1565C0] mt-0.5">
                    {selectedViagem.kmSaida ? `${selectedViagem.kmSaida.toLocaleString('pt-BR')} km` : '—'}
                    {selectedViagem.kmChegada ? ` → ${selectedViagem.kmChegada.toLocaleString('pt-BR')} km` : ''}
                  </div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Volumes Totais</div>
                  <div className="font-mono font-bold text-[#232E36] mt-0.5">{selectedViagem.volumesTotal}</div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Peso Total</div>
                  <div className="font-mono font-bold text-[#232E36] mt-0.5">{formatKg(selectedViagem.pesoTotalKg)}</div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Valor da Carga</div>
                  <div className="font-mono font-bold text-[#1565C0] mt-0.5">{formatBRL(selectedViagem.valorCargaTotal)}</div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Frete Terceiro</div>
                  <div className="font-mono font-bold text-[#F26522] mt-0.5">{formatBRL(selectedViagem.freteTerceiro ?? 0)}</div>
                </div>
                <div className="border border-[#E2E8F0] rounded p-3 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Ciente do Motorista</div>
                  <div className={`text-xs font-bold mt-0.5 ${selectedViagem.motoristaCiente ? 'text-emerald-700' : selectedViagem.status === 'em_viagem' ? 'text-amber-700' : 'text-slate-600'}`}>
                    {selectedViagem.motoristaCiente
                      ? `Confirmado (${formatIsoDateTimeBR(selectedViagem.motoristaCienteEm)})`
                      : selectedViagem.status === 'em_viagem'
                        ? 'Aguardando CIENTE no App'
                        : '—'}
                  </div>
                </div>
              </div>

              <div className="border border-[#C6D1DC] rounded overflow-hidden">
                <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-xs">
                  <span className="font-bold text-[#232E36] inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#1565C0]" />
                    Documentos na Viagem ({selectedDocs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setDocsModalId(selectedViagem.id)}
                    className="text-[#1565C0] font-semibold hover:underline cursor-pointer"
                  >
                    Expandir em janela
                  </button>
                </div>
                {selectedDocs.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-600">
                    Nenhum documento/CT-e vinculado a esta viagem do veículo{' '}
                    <span className="font-mono font-semibold">{selectedViagem.veiculoPlaca}</span>.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#232E36] text-white text-[11px]">
                        <tr>
                          <th className="py-2 px-3">Minuta / CT-e</th>
                          <th className="py-2 px-3">NF-e / AWB</th>
                          <th className="py-2 px-3">Destinatário</th>
                          <th className="py-2 px-3">Destino</th>
                          <th className="py-2 px-3 text-right">Vol.</th>
                          <th className="py-2 px-3 text-right">Peso</th>
                          <th className="py-2 px-3 text-right">Valor NF</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Baixa / Ocorrência</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {selectedDocs.map((min) => {
                          const occ = data.ocorrencias.find((o) => o.minutaId === min.id);
                          return (
                            <tr key={min.id} className="hover:bg-[#FFF7F3] align-top">
                              <td className="py-2 px-3 font-mono font-bold text-[#1565C0] whitespace-nowrap">
                                {min.numero}
                              </td>
                              <td
                                className="py-2 px-3 font-mono text-slate-800 max-w-[140px] truncate"
                                title={min.numeroNfe || min.awb || ''}
                              >
                                {min.numeroNfe || min.awb || '—'}
                              </td>
                              <td className="py-2 px-3 text-[#111827] max-w-[180px] truncate" title={min.destinatario}>
                                {min.destinatario}
                              </td>
                              <td className="py-2 px-3 text-slate-800 max-w-[140px] truncate" title={min.destino}>
                                {min.destino}
                              </td>
                              <td className="py-2 px-3 text-right font-mono">{min.volumes}</td>
                              <td className="py-2 px-3 text-right font-mono whitespace-nowrap">{formatKg(min.pesoKg)}</td>
                              <td className="py-2 px-3 text-right font-mono whitespace-nowrap">{formatBRL(min.valorNota)}</td>
                              <td className={`py-2 px-3 font-semibold whitespace-nowrap ${MINUTA_STATUS_META[min.status].colorClass}`}>
                                {MINUTA_STATUS_META[min.status].label}
                              </td>
                              <td className="py-2 px-3 max-w-[230px]">
                                {min.status === 'entregue' && (
                                  <div className="text-[11px] font-semibold text-emerald-800 truncate" title={`${min.recebedorNome || 'Confirmada'} (${formatDateBR(min.dataEntrega)})`}>
                                    Baixa: {min.recebedorNome || 'Confirmada'} · {formatDateBR(min.dataEntrega)}
                                  </div>
                                )}
                                {occ && (
                                  <div className="text-[11px] font-semibold text-red-700 truncate" title={`${occ.codigo} — ${occ.motivo}: ${occ.descricao}`}>
                                    Ocor. {occ.codigo}: {occ.motivo}
                                  </div>
                                )}
                                {min.status !== 'entregue' && !occ && (
                                  <span className="text-[11px] text-slate-500">
                                    {min.status === 'saiu_entrega' ? 'A caminho' : '—'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA 3: AUDITORIA */}
      {activeTab === 'auditoria' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded p-4 text-xs space-y-3">
            <h2 className="font-bold text-[#232E36] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#1565C0]" />
              Registro de Auditoria — {selectedViagem?.numero ?? 'Nenhuma selecionada'}
            </h2>
            {!selectedViagem ? (
              <p className="text-slate-500">Selecione uma viagem na aba Pesquisar.</p>
            ) : (
              <div className="divide-y divide-[#EEF1F4] border border-[#E2E8F0] rounded">
                <div className="p-3 flex justify-between">
                  <span><strong>Inclusão da viagem</strong> por <span className="font-mono">{shortOperator}</span></span>
                  <span className="font-mono text-slate-500">{formatTimestampBR(selectedViagem.createdAt)}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span><strong>Última alteração</strong> por <span className="font-mono">{shortOperator}</span> (Status: {MANIFESTO_STATUS_META[selectedViagem.status].label})</span>
                  <span className="font-mono text-slate-500">{formatTimestampBR(selectedViagem.updatedAt)}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span><strong>Data programada de saída</strong> ({selectedViagem.origem} → {selectedViagem.destino})</span>
                  <span className="font-mono text-slate-500">{formatDateBR(selectedViagem.dataSaida)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 4: SERVIÇOS (abastecimentos e manutenções da placa da viagem) */}
      {activeTab === 'servicos' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="font-bold text-[#232E36] inline-flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-[#F26522]" />
                Serviços & Despesas da Placa {selectedViagem?.veiculoPlaca ?? '—'}
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => onNavigate('438')} className="text-[#1565C0] font-semibold hover:underline cursor-pointer">
                  Abastecimentos (#438)
                </button>
                <button type="button" onClick={() => onNavigate('439')} className="text-[#1565C0] font-semibold hover:underline cursor-pointer">
                  Manutenção (#439)
                </button>
              </div>
            </div>
            {selectedServices.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Nenhuma despesa ou serviço registrado para esta placa.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-[#232E36] text-white text-[11px]">
                  <tr>
                    <th className="py-2 px-3">Data</th>
                    <th className="py-2 px-3">Tipo</th>
                    <th className="py-2 px-3">Descrição</th>
                    <th className="py-2 px-3 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {selectedServices.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 px-3 font-mono">{formatDateBR(s.data)}</td>
                      <td className="py-2 px-3 font-semibold">{s.tipo}</td>
                      <td className="py-2 px-3 text-slate-600">{s.detalhe}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-[#F26522]">{formatBRL(s.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ABA 5: ANEXOS */}
      {activeTab === 'anexos' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded p-4 space-y-3 text-xs">
            <h2 className="font-bold text-[#232E36] flex items-center gap-1.5">
              <Paperclip className="w-4 h-4 text-[#1565C0]" />
              Impressões e Anexos — {selectedViagem?.numero ?? '—'}
            </h2>
            {!selectedViagem ? (
              <p className="text-slate-500">Selecione uma viagem na aba Pesquisar.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setPrintManifesto(selectedViagem)} className={btnPrimaryCls}>
                  <Printer className="w-3.5 h-3.5" />
                  DAMDFE / Manifesto {selectedViagem.numero}
                </button>
                {selectedDocs.map((min) => (
                  <button
                    key={min.id}
                    type="button"
                    onClick={() => setLabelsMinuta(min)}
                    className={btnSecondaryCls}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Etiquetas {min.numero}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 6: CIOT FROTA PRÓPRIA */}
      {activeTab === 'ciot' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] font-bold text-xs text-[#232E36]">
              Controle de CIOT — Frota Própria / Terceiro
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-[#232E36] text-white text-[11px]">
                <tr>
                  <th className="py-2 px-3">Viagem</th>
                  <th className="py-2 px-3">Placa</th>
                  <th className="py-2 px-3">Motorista</th>
                  <th className="py-2 px-3">CIOT</th>
                  <th className="py-2 px-3 text-right">Frete Terceiro</th>
                  <th className="py-2 px-3">Situação SMP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredViagens.map((m) => (
                  <tr
                    key={m.id}
                    title="Clique para abrir os documentos desta viagem"
                    onClick={() => {
                      setSelectedId(m.id);
                      setDocsModalId(m.id);
                    }}
                    className="cursor-pointer hover:bg-[#FFF7F3]"
                  >
                    <td className="py-2 px-3 font-mono font-bold text-[#1565C0]">{m.numero}</td>
                    <td className="py-2 px-3 font-mono">{m.veiculoPlaca}</td>
                    <td className="py-2 px-3">{m.motoristaNome}</td>
                    <td className="py-2 px-3 font-mono">{m.ciot || 'Não informado'}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatBRL(m.freteTerceiro ?? 0)}</td>
                    <td className="py-2 px-3 inline-flex items-center gap-1.5">
                      {renderSmpIcon(deriveSmpStatus(m))}
                      {m.ciot ? 'Aprovada' : 'Pendente'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA 7: DOCUMENTOS AGRUPADOS */}
      {activeTab === 'documentos' && (
        <div className="p-4 bg-[#EEF3F8]">
          <div className="bg-white border border-[#C6D1DC] rounded overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="font-bold text-[#232E36] inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#1565C0]" />
                Documentos Agrupados na Viagem {selectedViagem?.numero ?? '—'} ({selectedDocs.length})
              </span>
              <button
                type="button"
                onClick={() => onNavigate('126')}
                className="text-[#F26522] font-semibold hover:underline cursor-pointer"
              >
                Abrir Rastreamento (#126)
              </button>
            </div>
            {selectedDocs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Nenhuma minuta/CT-e vinculado a esta viagem.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-[#232E36] text-white text-[11px]">
                  <tr>
                    <th className="py-2 px-3">Minuta</th>
                    <th className="py-2 px-3">NF-e</th>
                    <th className="py-2 px-3">Destinatário</th>
                    <th className="py-2 px-3">Destino</th>
                    <th className="py-2 px-3 text-right">Vol.</th>
                    <th className="py-2 px-3 text-right">Peso</th>
                    <th className="py-2 px-3 text-right">Valor NF</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Baixa / Ocorrência</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {selectedDocs.map((min) => {
                    const occ = data.ocorrencias.find((o) => o.minutaId === min.id);
                    return (
                      <tr key={min.id}>
                        <td className="py-2 px-3 font-mono font-bold text-[#1565C0]">{min.numero}</td>
                        <td className="py-2 px-3 font-mono">{min.numeroNfe ? min.numeroNfe.slice(-9) : '—'}</td>
                        <td className="py-2 px-3">{min.destinatario}</td>
                        <td className="py-2 px-3">{min.destino}</td>
                        <td className="py-2 px-3 text-right font-mono">{min.volumes}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatKg(min.pesoKg)}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatBRL(min.valorNota)}</td>
                        <td className={`py-2 px-3 font-semibold ${MINUTA_STATUS_META[min.status].colorClass}`}>
                          {MINUTA_STATUS_META[min.status].label}
                        </td>
                        <td className="py-2 px-3 max-w-[230px]">
                          {min.status === 'entregue' && (
                            <div className="text-[11px] font-semibold text-emerald-800 truncate" title={`${min.recebedorNome || 'Confirmada'} (${formatDateBR(min.dataEntrega)})`}>
                              Baixa: {min.recebedorNome || 'Confirmada'} · {formatDateBR(min.dataEntrega)}
                            </div>
                          )}
                          {occ && (
                            <div className="text-[11px] font-semibold text-red-700 truncate" title={`${occ.codigo} — ${occ.motivo}: ${occ.descricao}`}>
                              Ocor. {occ.codigo}: {occ.motivo}
                            </div>
                          )}
                          {min.status !== 'entregue' && !occ && (
                            <span className="text-[11px] text-slate-500">
                              {min.status === 'saiu_entrega' ? 'A caminho' : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Rodapé de Legenda em 2 linhas (fiel à imagem do Controle de Viagens) */}
      <div className="bg-[#E6EDF5] border-t border-[#B8C5D3] px-3 py-2 space-y-1 text-[10px] text-[#334155]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <Puzzle className="w-3.5 h-3.5 text-[#1565C0]" /> Pré-Viagem / Montada
          </span>
          <span className="inline-flex items-center gap-1">
            <Truck className="w-3.5 h-3.5 text-[#DC2626]" /> Em Trânsito
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Finalizada
          </span>
          <span className="inline-flex items-center gap-1">
            <Ban className="w-3.5 h-3.5 text-red-600" /> Cancelada
          </span>
          <span className="inline-flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" /> Pendente
          </span>
          <span className="inline-flex items-center gap-1">
            <Lock className="w-3.5 h-3.5 text-slate-500" /> Bloqueada
          </span>
          <span className="ml-auto font-mono text-slate-500">
            Exibindo {filteredViagens.length} de {data.manifestos.length} viagem(ns)
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#CFD9E5] pt-1">
          <span className="font-bold text-[#232E36]">SMP:</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-amber-500" /> Aguardando Monitoramento
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Aprovada (CIOT OK)
          </span>
          <span className="inline-flex items-center gap-1">
            <Ban className="w-3.5 h-3.5 text-red-600" /> Recusada
          </span>
          <span className="inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5 text-[#1565C0]" /> Manifestando
          </span>
        </div>
      </div>

      {/* Modal: Montar Nova Viagem */}
      <ModalShell
        open={newOpen}
        title="Montar Nova Viagem"
        subtitle="Tela #130 · Viagem montada aparece imediatamente em Pré-Viagem ou Em Trânsito"
        onClose={() => setNewOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateViagem} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Filial / Cidade Origem" required>
              <input required value={nOrigem} onChange={(e) => setNOrigem(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Filial / Cidade Destino" required>
              <input required value={nDestino} onChange={(e) => setNDestino(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Placa do Veículo" required>
              <input
                required
                list="viagens-placas"
                value={nPlaca}
                onChange={(e) => setNPlaca(e.target.value.toUpperCase())}
                placeholder="BRA2E19"
                className={`${inputCls} font-mono uppercase`}
              />
              <datalist id="viagens-placas">
                {data.vehicles.map((v) => <option key={v.id} value={v.placa}>{v.modelo}</option>)}
              </datalist>
            </Field>
            <Field label="Motorista" required>
              <input
                required
                list="viagens-motoristas"
                value={nMotorista}
                onChange={(e) => setNMotorista(e.target.value)}
                placeholder="Nome do condutor"
                className={inputCls}
              />
              <datalist id="viagens-motoristas">
                {data.drivers.map((d) => <option key={d.id} value={d.nome} />)}
              </datalist>
            </Field>
            <Field label="Data de Saída">
              <input type="date" value={nSaida} onChange={(e) => setNSaida(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Status inicial">
              <select value={nStatusInicial} onChange={(e) => setNStatusInicial(e.target.value as 'aberto' | 'em_viagem')} className={inputCls}>
                <option value="aberto">Pré-Viagem / Montada</option>
                <option value="em_viagem">Em Trânsito</option>
              </select>
            </Field>
            <Field label="CIOT (aprova SMP automaticamente)">
              <input value={nCiot} onChange={(e) => setNCiot(e.target.value)} placeholder="Opcional" className={`${inputCls} font-mono`} />
            </Field>
            <Field label="Frete Terceiro (R$)">
              <input type="number" step="0.01" min="0" value={nFreteTerceiro} onChange={(e) => setNFreteTerceiro(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
          </div>

          <div className="border-t border-[#E2E8F0] pt-2">
            <div className="text-[11px] font-bold text-[#232E36] mb-1.5">
              Vincular Minutas / CT-es ({nMinutaIds.length} selecionada(s))
            </div>
            {availableMinutas.length === 0 ? (
              <div className="text-xs text-slate-500 p-3 border border-dashed border-[#CBD5E1] rounded">
                Nenhuma minuta ativa disponível — você pode montar a viagem vazia em Pré-Viagem.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto border border-[#CBD5E1] rounded divide-y divide-[#EEF1F4]">
                {availableMinutas.map((min) => (
                  <label key={min.id} className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-orange-50/50 cursor-pointer">
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={nMinutaIds.includes(min.id)}
                        onChange={() =>
                          setNMinutaIds((prev) =>
                            prev.includes(min.id) ? prev.filter((x) => x !== min.id) : [...prev, min.id],
                          )
                        }
                        className="accent-[#F26522]"
                      />
                      <span className="font-mono font-bold text-[#1565C0]">{min.numero}</span>
                      <span className="truncate">{min.origem} → {min.destino}</span>
                    </span>
                    <span className="font-mono text-slate-500 shrink-0">{formatKg(min.pesoKg)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button type="button" onClick={() => setNewOpen(false)} className={btnSecondaryCls}>Cancelar</button>
            <button type="submit" disabled={busy} className={btnPrimaryCls}>
              {busy ? 'Montando...' : 'Salvar Viagem'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ManifestoPrintModal
        open={Boolean(printManifesto)}
        manifesto={printManifesto}
        minutas={data.minutas}
        workspace={data.workspace}
        onClose={() => setPrintManifesto(null)}
      />

      <VolumeLabelsModal
        open={Boolean(labelsMinuta)}
        minuta={labelsMinuta}
        workspace={data.workspace}
        onClose={() => setLabelsMinuta(null)}
      />

      <TripDocumentsModal
        open={Boolean(docsModalManifesto)}
        manifesto={docsModalManifesto}
        minutas={data.minutas}
        coletas={data.coletas}
        ocorrencias={data.ocorrencias}
        vehicle={
          docsModalManifesto
            ? data.vehicles.find(
                (v) =>
                  v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
                  docsModalManifesto.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
              ) ?? null
            : null
        }
        onClose={() => setDocsModalId(null)}
        onPrintManifesto={(m) => setPrintManifesto(m)}
        onPrintLabels={(min) => setLabelsMinuta(min)}
        onAddDocument={handleAddDocToTrip}
        onRemoveDocument={handleRemoveDocFromTrip}
        onAddColeta={handleAddColetaToTrip}
        onRemoveColeta={handleRemoveColetaFromTrip}
        onStartTrip={(m) => {
          setDocsModalId(null);
          setKmModal({ manifesto: m, mode: 'iniciar' });
        }}
        onFinishTrip={(m) => {
          setDocsModalId(null);
          setKmModal({ manifesto: m, mode: 'finalizar' });
        }}
        onOpenDetails={(m) => {
          setSelectedId(m.id);
          setDocsModalId(null);
          setActiveTab('viagem');
        }}
      />

      <TripKmModal
        open={Boolean(kmModal)}
        mode={kmModal?.mode ?? 'iniciar'}
        manifesto={kmModal?.manifesto ?? null}
        vehicle={
          kmModal
            ? data.vehicles.find(
                (v) =>
                  v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
                  kmModal.manifesto.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
              ) ?? null
            : null
        }
        busy={busy}
        onClose={() => setKmModal(null)}
        onConfirm={handleConfirmKm}
      />
    </div>
  );
}
