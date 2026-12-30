import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
  Search,
  X,
} from 'lucide-react';
import { Coleta, Minuta, TmsDataState } from '../../lib/types';
import {
  findActiveTripForDriver,
  findDriverByPlate,
  formatBRL,
  formatDateBR,
  formatKg,
  generateSeqCode,
  MINUTA_STATUS_META,
  todayISO,
} from '../../lib/tmsUtils';

export interface NovaViagemDraftPayload {
  origem: string;
  destino: string;
  previsaoSaida: string;
  previsaoChegada: string;
  veiculoPlaca: string;
  placa2: string;
  placa3: string;
  placa4: string;
  motoristaNome: string;
  redespachador: string;
  tipoViagem: string;
  viagemMista: string;
  linha: string;
  rotasFixas: string;
  transbordo: boolean;
  transbordada: boolean;
  bloqueada: boolean;
  preViagem: boolean;
  retornoVazio: boolean;
  minutaIds: string[];
  ciot: string;
  freteTerceiro: number;
}

const labelCls = 'block text-[10px] font-medium text-[#1E3A5F] mb-0.5 leading-tight';
const fieldCls =
  'w-full h-[22px] px-1.5 text-[11px] bg-white border border-[#94A8BF] rounded-[2px] text-[#0F172A] focus:outline-none focus:border-[#0078D7]';

export function NovaViagemClassicForm({
  data,
  draft,
  onChangeDraft,
  onNotify,
}: {
  data: TmsDataState;
  draft: NovaViagemDraftPayload;
  onChangeDraft: (patch: Partial<NovaViagemDraftPayload>) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const nextNumberPreview = useMemo(
    () => generateSeqCode('MDF', data.workspace?.proximoManifesto ?? 1001),
    [data.workspace?.proximoManifesto],
  );

  // Filtros de Documentos Disponíveis
  const [fTipoDoc, setFTipoDoc] = useState<'todos' | 'minuta' | 'coleta' | 'nenhum'>('todos');
  const [fDataDe, setFDataDe] = useState(todayISO());
  const [fDataAte, setFDataAte] = useState(todayISO());
  const [fDocCampo, setFDocCampo] = useState<'Chave CTe' | 'Minuta' | 'NF-e'>('Chave CTe');
  const [fNumero, setFNumero] = useState('');
  const [fCliente, setFCliente] = useState('');
  const [fRota, setFRota] = useState('');
  const [fFilialEntrega, setFFilialEntrega] = useState('');
  const [fOptFilialEntrega, setFOptFilialEntrega] = useState(true);
  const [fOptColetasPrazo, setFOptColetasPrazo] = useState(false);

  // Seleções nas 2 grades
  const [availSelectedIds, setAvailSelectedIds] = useState<string[]>([]);
  const [linkedSelectedIds, setLinkedSelectedIds] = useState<string[]>([]);
  const [scanInput, setScanInput] = useState('');
  const driverInputRef = useRef<HTMLInputElement | null>(null);
  const [plateHint, setPlateHint] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const activeTripForDriver = useMemo(
    () => findActiveTripForDriver(data.manifestos, draft.motoristaNome),
    [data.manifestos, draft.motoristaNome],
  );

  const handleResolvePlate = (rawPlate: string, focusNext: boolean) => {
    const clean = rawPlate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (clean.length < 4) {
      setPlateHint(null);
      return;
    }
    const res = findDriverByPlate({
      rawPlate,
      vehicles: data.vehicles,
      drivers: data.drivers,
      manifestos: data.manifestos,
      coletas: data.coletas,
    });
    if (res.motoristaNome) {
      onChangeDraft({ motoristaNome: res.motoristaNome });
      const conflict = findActiveTripForDriver(data.manifestos, res.motoristaNome);
      if (conflict) {
        setPlateHint({
          tone: 'warn',
          text: `Motorista "${res.motoristaNome}" preenchido (${res.sourceLabel}), porém já possui a viagem ${conflict.numero} (${conflict.veiculoPlaca}) em trânsito.`,
        });
        onNotify(
          `Atenção: ${res.motoristaNome} já está na viagem ${conflict.numero} em trânsito.`,
          'error',
        );
      } else {
        setPlateHint({
          tone: 'ok',
          text: `Motorista preenchido automaticamente: ${res.motoristaNome} (${res.sourceLabel}).`,
        });
      }
      if (focusNext) {
        window.setTimeout(() => driverInputRef.current?.focus(), 20);
      }
    } else if (res.vehicle) {
      setPlateHint({
        tone: 'warn',
        text: `Veículo ${res.vehicle.placa} localizado (${res.vehicle.modelo}). Nenhum motorista anterior vinculado — selecione o condutor.`,
      });
      if (focusNext) window.setTimeout(() => driverInputRef.current?.focus(), 20);
    } else {
      setPlateHint({
        tone: 'warn',
        text: 'Placa sem histórico/motorista cadastrado. Informe o condutor manualmente.',
      });
      if (focusNext) window.setTimeout(() => driverInputRef.current?.focus(), 20);
    }
  };

  // Opções de filiais / cidades / carretas
  const filiaisOpts = useMemo(() => {
    const fromCad = data.cadastrosGerais
      .filter((c) => (c.categoria === 'filial' || c.categoria === 'unidade') && c.ativo)
      .map((c) => (c.codigo ? `${c.nome} - ${c.codigo}` : c.nome));
    const fromWs = data.workspace?.city
      ? [`${data.workspace.city}${data.workspace.state ? ` - ${data.workspace.state}` : ''}`]
      : [];
    const fromTrips = data.manifestos.flatMap((m) => [m.origem, m.destino]).filter(Boolean);
    return Array.from(new Set([...fromCad, ...fromWs, ...fromTrips]));
  }, [data.cadastrosGerais, data.workspace, data.manifestos]);

  const carretasOpts = useMemo(
    () =>
      data.cadastrosGerais
        .filter((c) => c.categoria === 'carreta' && c.ativo && c.documento)
        .map((c) => ({ placa: (c.documento || '').toUpperCase(), nome: c.nome })),
    [data.cadastrosGerais],
  );

  const selectedVehicleObj = useMemo(() => {
    const norm = draft.veiculoPlaca.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    return norm
      ? data.vehicles.find((v) => v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase() === norm) ?? null
      : null;
  }, [data.vehicles, draft.veiculoPlaca]);

  // Documentos disponíveis (apenas do período, não finalizados/entregues/cancelados)
  const finalizedMinutaIds = useMemo(() => {
    const ids = new Set<string>();
    data.manifestos.forEach((man) => {
      if (man.status === 'encerrado') {
        (man.minutaIds ?? []).forEach((id) => ids.add(id));
      }
    });
    return ids;
  }, [data.manifestos]);

  const availableMinutas = useMemo(() => {
    if (fTipoDoc === 'nenhum' || fTipoDoc === 'coleta') return [] as Minuta[];
    const linkedSet = new Set(draft.minutaIds);
    const numQ = fNumero.trim().toLowerCase();
    const cliQ = fCliente.trim().toLowerCase();
    const rotaQ = fRota.trim().toLowerCase();
    const filQ = fFilialEntrega.trim().toLowerCase();

    return data.minutas.filter((m) => {
      if (m.status === 'cancelada' || m.status === 'entregue') return false;
      if (finalizedMinutaIds.has(m.id)) return false;
      if (linkedSet.has(m.id)) return false;

      if (fDataDe || fDataAte) {
        const docDate = m.createdAt?.toDate
          ? m.createdAt.toDate().toISOString().slice(0, 10)
          : '';
        if (fDataDe && (!docDate || docDate < fDataDe)) return false;
        if (fDataAte && (!docDate || docDate > fDataAte)) return false;
      }

      if (numQ) {
        if (fDocCampo === 'Minuta' && !m.numero.toLowerCase().includes(numQ)) return false;
        if (fDocCampo === 'NF-e' && !(m.numeroNfe || '').toLowerCase().includes(numQ)) return false;
        if (
          fDocCampo === 'Chave CTe' &&
          !`${m.numero} ${m.numeroNfe || ''} ${m.awb || ''}`.toLowerCase().includes(numQ)
        ) {
          return false;
        }
      }
      if (cliQ && !`${m.remetente} ${m.destinatario}`.toLowerCase().includes(cliQ)) return false;
      if (rotaQ && !`${m.origem} ${m.destino}`.toLowerCase().includes(rotaQ)) return false;
      if (filQ && !m.destino.toLowerCase().includes(filQ)) return false;
      return true;
    });
  }, [
    data.minutas,
    finalizedMinutaIds,
    draft.minutaIds,
    fTipoDoc,
    fDataDe,
    fDataAte,
    fDocCampo,
    fNumero,
    fCliente,
    fRota,
    fFilialEntrega,
  ]);

  // Coletas disponíveis (somente visualização informativa caso usuário selecione Coleta/Todos)
  const availableColetas = useMemo(() => {
    if (fTipoDoc !== 'coleta') return [] as Coleta[];
    return data.coletas.filter((c) => c.status !== 'cancelada' && c.status !== 'coletada');
  }, [data.coletas, fTipoDoc]);

  const linkedMinutas = useMemo(() => {
    const map = new Map(data.minutas.map((m) => [m.id, m]));
    return draft.minutaIds.map((id) => map.get(id)).filter((m): m is Minuta => Boolean(m));
  }, [data.minutas, draft.minutaIds]);

  const availTotals = useMemo(() => {
    const docs = availableMinutas.length;
    const peso = availableMinutas.reduce((s, m) => s + (m.pesoKg || 0), 0);
    const cub = availableMinutas.reduce((s, m) => s + (m.pesoTaxado || m.cubagemM3 * 300 || 0), 0);
    const merc = availableMinutas.reduce((s, m) => s + (m.valorNota || 0), 0);
    const frete = availableMinutas.reduce((s, m) => s + (m.valorFrete || 0), 0);
    return { docs, peso, cub, merc, frete };
  }, [availableMinutas]);

  const linkedTotals = useMemo(() => {
    const docs = linkedMinutas.length;
    const nfs = linkedMinutas.reduce((s, m) => s + (m.numeroNfe ? m.numeroNfe.split(/[,;/\s]+/).filter(Boolean).length : 0), 0);
    const volumes = linkedMinutas.reduce((s, m) => s + (m.volumes || 0), 0);
    const peso = linkedMinutas.reduce((s, m) => s + (m.pesoKg || 0), 0);
    const cub = linkedMinutas.reduce((s, m) => s + (m.pesoTaxado || m.cubagemM3 * 300 || 0), 0);
    const merc = linkedMinutas.reduce((s, m) => s + (m.valorNota || 0), 0);
    const frete = linkedMinutas.reduce((s, m) => s + (m.valorFrete || 0), 0);
    return { docs, nfs, volumes, peso, cub, merc, frete };
  }, [linkedMinutas]);

  const toggleAvail = (id: string) => {
    setAvailSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleLinked = (id: string) => {
    setLinkedSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const moveSelectedToLinked = () => {
    if (availSelectedIds.length === 0) return;
    const next = Array.from(new Set([...draft.minutaIds, ...availSelectedIds]));
    onChangeDraft({ minutaIds: next });
    setAvailSelectedIds([]);
  };

  const moveAllToLinked = () => {
    if (availableMinutas.length === 0) return;
    const next = Array.from(new Set([...draft.minutaIds, ...availableMinutas.map((m) => m.id)]));
    onChangeDraft({ minutaIds: next });
    setAvailSelectedIds([]);
  };

  const moveSelectedToAvailable = () => {
    if (linkedSelectedIds.length === 0) return;
    const rem = new Set(linkedSelectedIds);
    onChangeDraft({ minutaIds: draft.minutaIds.filter((id) => !rem.has(id)) });
    setLinkedSelectedIds([]);
  };

  const moveAllToAvailable = () => {
    onChangeDraft({ minutaIds: [] });
    setLinkedSelectedIds([]);
  };

  const handleQuickScan = (e: React.FormEvent) => {
    e.preventDefault();
    const q = scanInput.trim().toLowerCase();
    if (!q) return;
    const match = data.minutas.find(
      (m) =>
        m.status !== 'cancelada' &&
        m.status !== 'entregue' &&
        (m.numero.toLowerCase() === q ||
          (m.numeroNfe || '').toLowerCase().includes(q) ||
          m.numero.toLowerCase().includes(q)),
    );
    if (!match) {
      onNotify(`Documento "${scanInput.trim()}" não encontrado ou indisponível.`, 'error');
      return;
    }
    if (draft.minutaIds.includes(match.id)) {
      onNotify(`Documento ${match.numero} já está na Relação de Carregamento.`, 'error');
      return;
    }
    onChangeDraft({ minutaIds: [...draft.minutaIds, match.id] });
    setScanInput('');
    onNotify(`Documento ${match.numero} adicionado ao carregamento!`);
  };

  const capKg = selectedVehicleObj?.capacidadeKg ?? 0;
  const disponivelKg = capKg > 0 ? capKg - linkedTotals.peso : null;

  return (
    <div className="bg-[#DCE6F2] text-[#0F172A] text-[11px] divide-y divide-[#9FB4CB]">
      {/* SEÇÃO 1: Dados da Viagem (fiel à imagem 2) */}
      <div className="p-2.5 space-y-1.5">
        <div className="text-[11px] font-bold text-[#1565C0] inline-flex items-center gap-1">
          <ChevronDown className="w-3.5 h-3.5" /> Dados da Viagem
        </div>

        {/* Linha 1 */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-[115px]">
            <label className={labelCls}>Número viagem:</label>
            <input
              readOnly
              value={nextNumberPreview}
              className={`${fieldCls} font-mono font-bold bg-[#EEF3F8] text-[#1565C0]`}
            />
          </div>
          <div className="w-[155px]">
            <label className={labelCls}>Status:</label>
            <input
              readOnly
              value="Em Elaboração"
              className={`${fieldCls} font-bold bg-white text-[#0F172A]`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 pb-1 text-[11px]">
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.transbordo}
                onChange={(e) => onChangeDraft({ transbordo: e.target.checked })}
                className="accent-[#0078D7]"
              />
              Transbordo
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.transbordada}
                onChange={(e) => onChangeDraft({ transbordada: e.target.checked })}
                className="accent-[#0078D7]"
              />
              Transbordada
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.bloqueada}
                onChange={(e) => onChangeDraft({ bloqueada: e.target.checked })}
                className="accent-[#0078D7]"
              />
              Viagem Bloqueada
            </label>
          </div>
        </div>

        {/* Linha 2 */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-[130px]">
            <label className={labelCls}>Tipo de viagem:</label>
            <select
              value={draft.tipoViagem}
              onChange={(e) => onChangeDraft({ tipoViagem: e.target.value })}
              className={fieldCls}
            >
              <option value="Entrega">Entrega</option>
              <option value="Coleta">Coleta</option>
              <option value="Mista">Mista</option>
              <option value="Transferência">Transferência</option>
              <option value="Vazia">Vazia</option>
            </select>
          </div>
          <div className="w-[180px]">
            <label className={labelCls}>Viagem Mista:</label>
            <select
              value={draft.viagemMista}
              onChange={(e) => onChangeDraft({ viagemMista: e.target.value })}
              className={fieldCls}
            >
              <option value="">Não</option>
              <option value="Coleta + Entrega">Coleta + Entrega</option>
              <option value="Transferência + Entrega">Transferência + Entrega</option>
            </select>
          </div>
          <div className="w-[160px]">
            <label className={labelCls}>Linha de viagem:</label>
            <input
              value={draft.linha}
              onChange={(e) => onChangeDraft({ linha: e.target.value })}
              placeholder="Ex.: SP x PR"
              className={fieldCls}
            />
          </div>
          <div className="flex items-center gap-3 pb-1 text-[11px]">
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.preViagem}
                onChange={(e) => onChangeDraft({ preViagem: e.target.checked })}
                className="accent-[#0078D7]"
              />
              Pré-viagem
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.retornoVazio}
                onChange={(e) => onChangeDraft({ retornoVazio: e.target.checked })}
                className="accent-[#0078D7]"
              />
              Retorno vazio
            </label>
          </div>
        </div>

        {/* Linha 3 */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-[210px]">
            <label className={labelCls}>Filial origem:</label>
            <input
              list="nova-viagem-filiais"
              value={draft.origem}
              onChange={(e) => onChangeDraft({ origem: e.target.value })}
              placeholder="Selecione ou digite..."
              className={fieldCls}
            />
          </div>
          <div className="w-[155px]">
            <label className={labelCls}>Previsão de saída:</label>
            <input
              type="datetime-local"
              value={draft.previsaoSaida}
              onChange={(e) => onChangeDraft({ previsaoSaida: e.target.value })}
              className={`${fieldCls} font-mono`}
            />
          </div>
          <div className="w-[210px]">
            <label className={labelCls}>Filial destino:</label>
            <input
              list="nova-viagem-filiais"
              value={draft.destino}
              onChange={(e) => onChangeDraft({ destino: e.target.value })}
              placeholder="Selecione ou digite..."
              className={fieldCls}
            />
          </div>
          <div className="w-[155px]">
            <label className={labelCls}>Previsão chegada:</label>
            <input
              type="datetime-local"
              value={draft.previsaoChegada}
              onChange={(e) => onChangeDraft({ previsaoChegada: e.target.value })}
              className={`${fieldCls} font-mono`}
            />
          </div>
        </div>

        {/* Linha 4 */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-[190px]">
            <label className={labelCls}>Veículo Puxador: *</label>
            <div className="flex">
              <input
                list="nova-viagem-placas"
                value={draft.veiculoPlaca}
                onChange={(e) => {
                  onChangeDraft({ veiculoPlaca: e.target.value.toUpperCase() });
                  if (plateHint) setPlateHint(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleResolvePlate(draft.veiculoPlaca, true);
                  } else if (e.key === 'Tab') {
                    handleResolvePlate(draft.veiculoPlaca, false);
                  }
                }}
                onBlur={() => handleResolvePlate(draft.veiculoPlaca, false)}
                placeholder="BRA2E19 (Enter)"
                className={`${fieldCls} rounded-r-none font-mono uppercase`}
              />
              <button
                type="button"
                onClick={() => {
                  onChangeDraft({ veiculoPlaca: '' });
                  setPlateHint(null);
                }}
                title="Limpar placa"
                className="px-1.5 h-[22px] bg-[#EEF3F8] border border-l-0 border-[#94A8BF] hover:bg-red-50 text-[#1565C0] rounded-r-[2px] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
          <div className="w-[140px]">
            <label className={labelCls}>Placa 2:</label>
            <input
              list="nova-viagem-carretas"
              value={draft.placa2}
              onChange={(e) => onChangeDraft({ placa2: e.target.value.toUpperCase() })}
              className={`${fieldCls} font-mono uppercase`}
            />
          </div>
          <div className="w-[140px]">
            <label className={labelCls}>Placa 3:</label>
            <input
              list="nova-viagem-carretas"
              value={draft.placa3}
              onChange={(e) => onChangeDraft({ placa3: e.target.value.toUpperCase() })}
              className={`${fieldCls} font-mono uppercase`}
            />
          </div>
          <div className="w-[140px]">
            <label className={labelCls}>Placa 4:</label>
            <input
              list="nova-viagem-carretas"
              value={draft.placa4}
              onChange={(e) => onChangeDraft({ placa4: e.target.value.toUpperCase() })}
              className={`${fieldCls} font-mono uppercase`}
            />
          </div>
        </div>

        {/* Linha 5 */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-[240px]">
            <label className={labelCls}>Motorista: *</label>
            <div className="flex">
              <input
                ref={driverInputRef}
                list="nova-viagem-motoristas"
                value={draft.motoristaNome}
                onChange={(e) => onChangeDraft({ motoristaNome: e.target.value })}
                placeholder="Selecione o condutor..."
                className={`${fieldCls} rounded-r-none ${activeTripForDriver ? 'border-red-500 bg-red-50' : ''}`}
              />
              <button
                type="button"
                onClick={() => onChangeDraft({ motoristaNome: '' })}
                title="Limpar motorista"
                className="px-1.5 h-[22px] bg-[#EEF3F8] border border-l-0 border-[#94A8BF] hover:bg-red-50 text-[#1565C0] rounded-r-[2px] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
          <div className="w-[230px]">
            <label className={labelCls}>Redespachador:</label>
            <div className="flex">
              <input
                list="nova-viagem-redespachadores"
                value={draft.redespachador}
                onChange={(e) => onChangeDraft({ redespachador: e.target.value })}
                placeholder="Opcional..."
                className={`${fieldCls} rounded-r-none`}
              />
              <button
                type="button"
                onClick={() => onChangeDraft({ redespachador: '' })}
                title="Limpar redespachador"
                className="px-1.5 h-[22px] bg-[#EEF3F8] border border-l-0 border-[#94A8BF] hover:bg-red-50 text-[#1565C0] rounded-r-[2px] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
          <div className="w-[180px]">
            <label className={labelCls}>Rotas Fixas:</label>
            <input
              value={draft.rotasFixas}
              onChange={(e) => onChangeDraft({ rotasFixas: e.target.value })}
              placeholder="Todas..."
              className={fieldCls}
            />
          </div>
        </div>
        {activeTripForDriver && (
          <div className="px-2.5 py-1.5 rounded-[2px] border border-red-300 bg-red-50 text-red-900 text-[11px] font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-red-700 shrink-0" />
            <span>
              Motorista bloqueado: <strong>{draft.motoristaNome.trim()}</strong> já possui a viagem{' '}
              <strong className="font-mono">{activeTripForDriver.numero}</strong> ({activeTripForDriver.veiculoPlaca}) em trânsito. Finalize-a antes de criar outra viagem.
            </span>
          </div>
        )}
        {plateHint && !activeTripForDriver && (
          <div
            className={`px-2.5 py-1 rounded-[2px] border text-[11px] flex items-center gap-1.5 ${
              plateHint.tone === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            {plateHint.tone === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            )}
            <span>{plateHint.text}</span>
          </div>
        )}

        <datalist id="nova-viagem-filiais">
          {filiaisOpts.map((f) => <option key={f} value={f} />)}
        </datalist>
        <datalist id="nova-viagem-placas">
          {data.vehicles.map((v) => <option key={v.id} value={v.placa}>{v.modelo}</option>)}
        </datalist>
        <datalist id="nova-viagem-carretas">
          {carretasOpts.map((c) => <option key={c.placa} value={c.placa}>{c.nome}</option>)}
        </datalist>
        <datalist id="nova-viagem-motoristas">
          {data.drivers.map((d) => <option key={d.id} value={d.nome} />)}
        </datalist>
        <datalist id="nova-viagem-redespachadores">
          {data.clients.map((c) => <option key={c.id} value={c.razaoSocial} />)}
        </datalist>
      </div>

      {/* SEÇÃO 2: Documentos Disponíveis */}
      <div className="bg-[#DCE6F2]">
        <div className="p-2 space-y-1.5">
          <div className="text-[11px] font-bold text-[#1565C0] inline-flex items-center gap-1">
            <ChevronDown className="w-3.5 h-3.5" /> Documentos Disponíveis:
          </div>

          <div className="flex flex-wrap items-end gap-1.5">
            <div className="w-[105px]">
              <label className={labelCls}>Tipos de documentos:</label>
              <select
                value={fTipoDoc}
                onChange={(e) => setFTipoDoc(e.target.value as typeof fTipoDoc)}
                className={fieldCls}
              >
                <option value="todos">Todos...</option>
                <option value="minuta">CT / Minuta</option>
                <option value="coleta">Coletas</option>
                <option value="nenhum">Nenhum...</option>
              </select>
            </div>
            <div className="w-[115px]">
              <label className={labelCls}>Período de:</label>
              <input type="date" value={fDataDe} onChange={(e) => setFDataDe(e.target.value)} className={`${fieldCls} font-mono`} />
            </div>
            <div className="w-[115px]">
              <label className={labelCls}>Até:</label>
              <input type="date" value={fDataAte} onChange={(e) => setFDataAte(e.target.value)} className={`${fieldCls} font-mono`} />
            </div>
            <div className="w-[100px]">
              <label className={labelCls}>Documento:</label>
              <select value={fDocCampo} onChange={(e) => setFDocCampo(e.target.value as typeof fDocCampo)} className={fieldCls}>
                <option>Chave CTe</option>
                <option>Minuta</option>
                <option>NF-e</option>
              </select>
            </div>
            <div className="w-[105px]">
              <label className={labelCls}>Número:</label>
              <input value={fNumero} onChange={(e) => setFNumero(e.target.value)} className={`${fieldCls} font-mono`} />
            </div>
            <div className="w-[130px]">
              <label className={labelCls}>Cliente:</label>
              <input value={fCliente} onChange={(e) => setFCliente(e.target.value)} placeholder="Todos..." className={fieldCls} />
            </div>
            <div className="w-[120px]">
              <label className={labelCls}>Filtro de Rotas:</label>
              <input value={fRota} onChange={(e) => setFRota(e.target.value)} placeholder="Todas..." className={fieldCls} />
            </div>
            <div className="w-[120px]">
              <label className={labelCls}>Filial Entrega:</label>
              <input value={fFilialEntrega} onChange={(e) => setFFilialEntrega(e.target.value)} placeholder="Todas..." className={fieldCls} />
            </div>
            <div className="flex flex-col gap-0.5 text-[10px] pl-1 pb-0.5">
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={fOptFilialEntrega} onChange={(e) => setFOptFilialEntrega(e.target.checked)} className="accent-[#0078D7]" />
                Filial de Entrega
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={fOptColetasPrazo} onChange={(e) => setFOptColetasPrazo(e.target.checked)} className="accent-[#0078D7]" />
                Coletas no Prazo
              </label>
            </div>
          </div>
        </div>

        {/* Grade de documentos disponíveis (cabeçalho azul clássico) */}
        <div className="bg-white border-y border-[#94A8BF] overflow-x-auto max-h-[190px] min-h-[120px]">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="bg-[#0078D7] text-white sticky top-0">
              <tr>
                <th className="py-1 px-2 border-r border-white/25 w-8 text-center">S</th>
                <th className="py-1 px-2 border-r border-white/25">Documento</th>
                <th className="py-1 px-2 border-r border-white/25">Status documento</th>
                <th className="py-1 px-2 border-r border-white/25">Data</th>
                <th className="py-1 px-2 border-r border-white/25">Tipo documento</th>
                <th className="py-1 px-2 border-r border-white/25">Remetente</th>
                <th className="py-1 px-2 border-r border-white/25">Origem</th>
                <th className="py-1 px-2 border-r border-white/25">Destinatário</th>
                <th className="py-1 px-2 border-r border-white/25">Endereço Coleta/Entrega</th>
                <th className="py-1 px-2">Destino</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {availableMinutas.map((m) => {
                const checked = availSelectedIds.includes(m.id);
                return (
                  <tr
                    key={m.id}
                    onClick={() => toggleAvail(m.id)}
                    onDoubleClick={() => onChangeDraft({ minutaIds: [...draft.minutaIds, m.id] })}
                    className={`cursor-pointer ${checked ? 'bg-[#D7EBFF]' : 'hover:bg-[#F3F8FD]'}`}
                  >
                    <td className="py-1 px-2 text-center border-r border-[#E2E8F0]">
                      <input type="checkbox" checked={checked} readOnly className="accent-[#0078D7]" />
                    </td>
                    <td className="py-1 px-2 font-mono font-bold text-[#1565C0] border-r border-[#E2E8F0] whitespace-nowrap">{m.numero}</td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">{MINUTA_STATUS_META[m.status].label}</td>
                    <td className="py-1 px-2 font-mono border-r border-[#E2E8F0] whitespace-nowrap">{formatDateBR(m.previsaoEntrega)}</td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">CT-e / Minuta</td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[160px] truncate">{m.remetente}</td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">{m.origem}</td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[160px] truncate">{m.destinatario}</td>
                    <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[170px] truncate">{m.destinatarioEndereco || '—'}</td>
                    <td className="py-1 px-2 whitespace-nowrap">{m.destino}</td>
                  </tr>
                );
              })}
              {availableColetas.map((c) => (
                <tr key={c.id} className="hover:bg-[#F3F8FD]">
                  <td className="py-1 px-2 text-center border-r border-[#E2E8F0]">—</td>
                  <td className="py-1 px-2 font-mono font-bold text-[#0F766E] border-r border-[#E2E8F0]">{c.numero}</td>
                  <td className="py-1 px-2 border-r border-[#E2E8F0] capitalize">{c.status}</td>
                  <td className="py-1 px-2 font-mono border-r border-[#E2E8F0]">{formatDateBR(c.dataColeta)}</td>
                  <td className="py-1 px-2 border-r border-[#E2E8F0]">Coleta</td>
                  <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[160px]">{c.solicitante}</td>
                  <td className="py-1 px-2 border-r border-[#E2E8F0]">{c.cidadeUf}</td>
                  <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[160px]">{c.destinatario || '—'}</td>
                  <td className="py-1 px-2 border-r border-[#E2E8F0] truncate max-w-[170px]">{c.endereco}</td>
                  <td className="py-1 px-2">{c.destino || c.cidadeUf}</td>
                </tr>
              ))}
              {availableMinutas.length === 0 && availableColetas.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-slate-500">
                    {fTipoDoc === 'nenhum'
                      ? 'Selecione "Todos..." ou "CT / Minuta" em Tipos de documentos para listar documentos disponíveis.'
                      : 'Nenhum documento disponível para os filtros selecionados.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Barra de totais Disponíveis */}
        <div className="px-3 py-1 bg-[#E6EDF5] border-b border-[#B8C5D3] flex flex-wrap items-center gap-x-6 gap-y-0.5 text-[11px] font-bold text-[#1E293B]">
          <span>Documentos: <span className="font-mono ml-1">{availTotals.docs}</span></span>
          <span>Peso: <span className="font-mono ml-1">{formatKg(availTotals.peso)}</span></span>
          <span>Peso Cubado: <span className="font-mono ml-1">{availTotals.cub.toFixed(2).replace('.', ',')}</span></span>
          <span>Total Mercadorias: <span className="font-mono ml-1">{formatBRL(availTotals.merc)}</span></span>
          <span>Total Frete: <span className="font-mono ml-1">{formatBRL(availTotals.frete)}</span></span>
        </div>

        {/* Barra de setas de transferência + leitor rápido */}
        <div className="px-2.5 py-1.5 bg-[#DCE6F2] flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={availSelectedIds.length === 0}
              onClick={moveSelectedToLinked}
              title="Incluir documento(s) selecionado(s) na Relação de Carregamento"
              className="w-6 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-blue-100 border border-[#94A8BF] rounded-[2px] text-[#0F2C4C] disabled:opacity-40 cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={linkedSelectedIds.length === 0}
              onClick={moveSelectedToAvailable}
              title="Devolver documento(s) selecionado(s) para Disponíveis"
              className="w-6 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-orange-100 border border-[#94A8BF] rounded-[2px] text-[#0F2C4C] disabled:opacity-40 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={availableMinutas.length === 0}
              onClick={moveAllToLinked}
              title="Incluir todos os documentos disponíveis"
              className="w-6 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-blue-100 border border-[#94A8BF] rounded-[2px] text-[#0F2C4C] disabled:opacity-40 cursor-pointer"
            >
              <ChevronsDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={draft.minutaIds.length === 0}
              onClick={moveAllToAvailable}
              title="Remover todos os documentos da Relação de Carregamento"
              className="w-6 h-6 inline-flex items-center justify-center bg-[#F4F7FA] hover:bg-orange-100 border border-[#94A8BF] rounded-[2px] text-[#0F2C4C] disabled:opacity-40 cursor-pointer"
            >
              <ChevronsUp className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleQuickScan} className="flex items-center gap-1.5 ml-2">
            <label htmlFor="nova-viagem-scan" className="text-[11px] font-medium text-[#1E3A5F]">
              Nr. Documento / NFe / Chave:
            </label>
            <input
              id="nova-viagem-scan"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Bipar ou digitar + Enter"
              className="w-56 h-[22px] px-2 text-[11px] bg-white border border-[#94A8BF] rounded-[2px] font-mono focus:outline-none focus:border-[#0078D7]"
            />
            <button
              type="submit"
              className="h-[22px] px-2 bg-white border border-[#94A8BF] rounded-[2px] hover:bg-blue-50 text-[#1565C0] inline-flex items-center gap-1 cursor-pointer"
            >
              <Search className="w-3 h-3" /> Incluir
            </button>
          </form>
        </div>
      </div>

      {/* SEÇÃO 3: Relação de Carregamento */}
      <div className="bg-[#DCE6F2]">
        <div className="px-2.5 py-1 text-[11px] font-bold text-[#1565C0] inline-flex items-center gap-1">
          <ChevronDown className="w-3.5 h-3.5" /> Relação de Carregamento:
        </div>

        <div className="bg-white border-y border-[#94A8BF] overflow-x-auto max-h-[190px] min-h-[120px]">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="bg-[#0078D7] text-white sticky top-0">
              <tr>
                <th className="py-1 px-2 border-r border-white/25">Nr.Documento</th>
                <th className="py-1 px-2 border-r border-white/25 text-center w-8">S</th>
                <th className="py-1 px-2 border-r border-white/25">Data</th>
                <th className="py-1 px-2 border-r border-white/25">Notas</th>
                <th className="py-1 px-2 border-r border-white/25">Previsão Entrega</th>
                <th className="py-1 px-2 border-r border-white/25">Status Documento</th>
                <th className="py-1 px-2 border-r border-white/25">Tipo Documento</th>
                <th className="py-1 px-2 border-r border-white/25">Destino</th>
                <th className="py-1 px-2 border-r border-white/25">Remetente</th>
                <th className="py-1 px-2 border-r border-white/25">Origem</th>
                <th className="py-1 px-2 border-r border-white/25">Endereço Coleta/Entrega</th>
                <th className="py-1 px-2">Destinatário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {linkedMinutas.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-6 text-center text-slate-500">
                    Nenhum documento adicionado ainda. Selecione acima e clique em <strong>↓</strong> (ou dê duplo clique).
                  </td>
                </tr>
              ) : (
                linkedMinutas.map((m) => {
                  const checked = linkedSelectedIds.includes(m.id);
                  return (
                    <tr
                      key={m.id}
                      onClick={() => toggleLinked(m.id)}
                      onDoubleClick={() =>
                        onChangeDraft({ minutaIds: draft.minutaIds.filter((id) => id !== m.id) })
                      }
                      className={`cursor-pointer ${checked ? 'bg-[#D7EBFF]' : 'hover:bg-[#F3F8FD]'}`}
                    >
                      <td className="py-1 px-2 font-mono font-bold text-[#1565C0] border-r border-[#E2E8F0] whitespace-nowrap">{m.numero}</td>
                      <td className="py-1 px-2 text-center border-r border-[#E2E8F0]">
                        <input type="checkbox" checked={checked} readOnly className="accent-[#0078D7]" />
                      </td>
                      <td className="py-1 px-2 font-mono border-r border-[#E2E8F0] whitespace-nowrap">{formatDateBR(m.previsaoEntrega)}</td>
                      <td className="py-1 px-2 font-mono border-r border-[#E2E8F0] max-w-[120px] truncate">{m.numeroNfe || '—'}</td>
                      <td className="py-1 px-2 font-mono border-r border-[#E2E8F0] whitespace-nowrap">{formatDateBR(m.previsaoEntrega)}</td>
                      <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">{MINUTA_STATUS_META[m.status].label}</td>
                      <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">CT-e / Minuta</td>
                      <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">{m.destino}</td>
                      <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[160px] truncate">{m.remetente}</td>
                      <td className="py-1 px-2 border-r border-[#E2E8F0] whitespace-nowrap">{m.origem}</td>
                      <td className="py-1 px-2 border-r border-[#E2E8F0] max-w-[160px] truncate">{m.destinatarioEndereco || '—'}</td>
                      <td className="py-1 px-2 max-w-[160px] truncate">{m.destinatario}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Rodapé de totais fiel à segunda imagem */}
        <div className="px-3 py-1.5 bg-[#E6EDF5] border-b border-[#B8C5D3] text-[11px] text-[#0F172A] space-y-0.5 font-mono">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-0.5">
            <span><strong className="font-sans">Docs Ativos:</strong> {linkedTotals.docs}</span>
            <span><strong className="font-sans">Docs:</strong> {linkedTotals.docs}</span>
            <span><strong className="font-sans">NFs:</strong> {linkedTotals.nfs}</span>
            <span><strong className="font-sans">Volumes:</strong> {linkedTotals.volumes}</span>
            <span><strong className="font-sans">Peso:</strong> {formatKg(linkedTotals.peso)}</span>
            <span><strong className="font-sans">Peso Cubado:</strong> {linkedTotals.cub.toFixed(4).replace('.', ',')}</span>
            <span><strong className="font-sans">Total Mercadorias:</strong> {formatBRL(linkedTotals.merc)}</span>
            <span><strong className="font-sans">Total Frete:</strong> {formatBRL(linkedTotals.frete)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-0.5">
            <span>
              <strong className="font-sans">Capacidade Carga Veículo:</strong>{' '}
              {capKg > 0 ? formatKg(capKg) : 'Sem inform.'}
            </span>
            <span className={disponivelKg !== null && disponivelKg < 0 ? 'text-red-700 font-bold' : ''}>
              <strong className="font-sans">Disponível:</strong>{' '}
              {disponivelKg !== null ? formatKg(disponivelKg) : 'Sem inform.'}
            </span>
            <span><strong className="font-sans">Viagem Vazia Vinculada:</strong> Sem inform.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
