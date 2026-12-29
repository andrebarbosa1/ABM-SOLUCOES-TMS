import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  FileText,
  Package,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import {
  Coleta,
  ConferenciaVolume,
  Manifesto,
  Minuta,
  ScreenCode,
  TmsDataState,
  Vehicle,
} from '../../lib/types';
import {
  DOC_RECEBIMENTO_META,
  formatBRL,
  formatDateBR,
  formatKg,
  getDocRecebimentoStage,
  getViagemRecebimentoState,
  todayISO,
} from '../../lib/tmsUtils';
import { btnPrimaryCls, btnSecondaryCls, inputCls } from '../UiPrimitives';

export interface ViagemExtraData {
  // Plano de Riscos
  seguradora?: string;
  apolice?: string;
  nrSmp?: string;
  statusRisco?: 'Não apurado' | 'Aprovado' | 'Restrição' | 'Bloqueado';
  gerenciadora?: string;
  isca?: boolean;
  escolta?: boolean;
  travaBau?: boolean;
  valorLimite?: string;
  obsRisco?: string;
  // Check-list
  checklist?: Array<{
    id: string;
    item: string;
    status: 'OK' | 'Atenção' | 'Pendente' | 'Não OK';
    obs: string;
  }>;
  checklistResp?: string;
  checklistData?: string;
  // Recursos
  ajudante1?: string;
  ajudante2?: string;
  equipamentos?: string;
  // Contratos de Frete
  contratoNum?: string;
  valePedagio?: string;
  adiantamento?: string;
  saldoFrete?: string;
  formaPagto?: string;
  // Detalhes
  obsOperacional?: string;
  paradas?: Array<{ id: string; local: string; previsao: string; tipo: string }>;
  // Campo Cliente
  campoClienteCentroCusto?: string;
  campoClientePedido?: string;
  campoClienteRef?: string;
  campoClienteSla?: string;
  campoClienteContato?: string;
  campoClienteInstrucoes?: string;
}

const DEFAULT_CHECKLIST: NonNullable<ViagemExtraData['checklist']> = [
  { id: 'c1', item: 'Documentação do veículo e CRLV em dia', status: 'Pendente', obs: '' },
  { id: 'c2', item: 'CNH do motorista válida e compatível', status: 'Pendente', obs: '' },
  { id: 'c3', item: 'Pneus, estepe e calibragem', status: 'Pendente', obs: '' },
  { id: 'c4', item: 'Sistema de freios e vazamentos', status: 'Pendente', obs: '' },
  { id: 'c5', item: 'Iluminação, setas e sinalização', status: 'Pendente', obs: '' },
  { id: 'c6', item: 'Tacógrafo / rastreador operacional', status: 'Pendente', obs: '' },
  { id: 'c7', item: 'Limpeza, assoalho e travas do baú/carreta', status: 'Pendente', obs: '' },
  { id: 'c8', item: 'Lacre de segurança e amarração de carga', status: 'Pendente', obs: '' },
];

export function loadViagemExtras(uid: string): Record<string, ViagemExtraData> {
  try {
    const raw = window.localStorage.getItem(`tms_viagem_extras_${uid}`);
    return raw ? (JSON.parse(raw) as Record<string, ViagemExtraData>) : {};
  } catch {
    return {};
  }
}

export function saveViagemExtras(uid: string, map: Record<string, ViagemExtraData>) {
  try {
    window.localStorage.setItem(`tms_viagem_extras_${uid}`, JSON.stringify(map));
  } catch {
    // ignore quota error
  }
}

const labelCls = 'block text-[10px] font-semibold text-[#334155] mb-0.5';
const fieldCls =
  'w-full px-2 py-1 text-[11px] bg-white border border-[#94A8BF] rounded-[2px] text-[#0F172A] focus:outline-none focus:border-[#0078D7]';

function NoTripSelected() {
  return (
    <div className="m-3 bg-white border border-[#94A8BF] p-8 text-center text-xs text-slate-600">
      Selecione uma viagem na aba <strong>Pesquisar</strong> (ou clique em <strong>+ Nova Viagem</strong>) para editar esta seção.
    </div>
  );
}

export function CarregamentoTab({
  viagem,
  vehicle,
  docs,
  coletas,
  conferencias,
  onOpenDocsModal,
  onNavigate,
}: {
  viagem: Manifesto | null;
  vehicle: Vehicle | null;
  docs: Minuta[];
  coletas: Coleta[];
  conferencias: ConferenciaVolume[];
  onOpenDocsModal: () => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  if (!viagem) return <NoTripSelected />;
  const pesoTotal = docs.reduce((s, d) => s + (d.pesoKg || 0), 0) + coletas.reduce((s, c) => s + (c.pesoKg || 0), 0);
  const cubagemTotal = docs.reduce((s, d) => s + (d.cubagemM3 || 0), 0) + coletas.reduce((s, c) => s + (c.cubagemM3 || 0), 0);
  const capKg = vehicle?.capacidadeKg || 0;
  const capM3 = vehicle?.capacidadeM3 || 0;
  const pctKg = capKg > 0 ? Math.min(100, Math.round((pesoTotal / capKg) * 100)) : 0;
  const pctM3 = capM3 > 0 ? Math.min(100, Math.round((cubagemTotal / capM3) * 100)) : 0;
  const receb = getViagemRecebimentoState(viagem, conferencias);

  return (
    <div className="p-3 bg-[#DCE6F2] space-y-2.5 text-xs">
      <div className="bg-white border border-[#94A8BF] p-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-[#0F2C4C]">
            Carregamento & Ocupação — {viagem.numero} ({viagem.veiculoPlaca})
          </div>
          <div className="text-[11px] text-slate-600">
            {docs.length} CT-e/Minuta(s) · {coletas.length} coleta(s) · Recebimento: <strong>{receb.stageLabel}</strong>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={onOpenDocsModal} className={btnPrimaryCls}>
            <Plus className="w-3.5 h-3.5" /> Incluir / Gerenciar Documentos
          </button>
          <button type="button" onClick={() => onNavigate('710')} className={btnSecondaryCls}>
            <Package className="w-3.5 h-3.5" /> Abrir App Conferente
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="bg-white border border-[#94A8BF] p-3 space-y-1.5">
          <div className="flex justify-between text-[11px] font-bold">
            <span>Capacidade de Peso</span>
            <span className="font-mono">
              {formatKg(pesoTotal)} / {capKg > 0 ? formatKg(capKg) : 'Sem inform.'}
            </span>
          </div>
          <div className="h-3 bg-slate-200 rounded-[2px] overflow-hidden border border-slate-300">
            <div
              className={`h-full ${pctKg > 95 ? 'bg-red-600' : pctKg > 80 ? 'bg-amber-500' : 'bg-[#0078D7]'}`}
              style={{ width: `${capKg > 0 ? pctKg : 0}%` }}
            />
          </div>
          <div className="text-[10px] text-slate-600 font-mono">
            {capKg > 0 ? `${pctKg}% ocupado · Disponível: ${formatKg(Math.max(0, capKg - pesoTotal))}` : 'Cadastre a capacidade do veículo em Frota → Veículos (#437).'}
          </div>
        </div>

        <div className="bg-white border border-[#94A8BF] p-3 space-y-1.5">
          <div className="flex justify-between text-[11px] font-bold">
            <span>Capacidade de Cubagem</span>
            <span className="font-mono">
              {cubagemTotal.toFixed(2)} m³ / {capM3 > 0 ? `${capM3.toFixed(2)} m³` : 'Sem inform.'}
            </span>
          </div>
          <div className="h-3 bg-slate-200 rounded-[2px] overflow-hidden border border-slate-300">
            <div
              className={`h-full ${pctM3 > 95 ? 'bg-red-600' : pctM3 > 80 ? 'bg-amber-500' : 'bg-emerald-600'}`}
              style={{ width: `${capM3 > 0 ? pctM3 : 0}%` }}
            />
          </div>
          <div className="text-[10px] text-slate-600 font-mono">
            {capM3 > 0 ? `${pctM3}% ocupado · Disponível: ${Math.max(0, capM3 - cubagemTotal).toFixed(2)} m³` : 'Informe m³ no cadastro do veículo.'}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#94A8BF] overflow-x-auto">
        <table className="w-full text-[11px] text-left border-collapse">
          <thead className="bg-[#0078D7] text-white">
            <tr>
              <th className="py-1.5 px-2 border-r border-white/20">Documento</th>
              <th className="py-1.5 px-2 border-r border-white/20">Tipo</th>
              <th className="py-1.5 px-2 border-r border-white/20">Destinatário / Destino</th>
              <th className="py-1.5 px-2 border-r border-white/20 text-right">Vol.</th>
              <th className="py-1.5 px-2 border-r border-white/20 text-right">Peso</th>
              <th className="py-1.5 px-2">Situação Recebimento</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {docs.map((d) => {
              const st = getDocRecebimentoStage(d, viagem, receb);
              const meta = st ? DOC_RECEBIMENTO_META[st] : null;
              return (
                <tr key={d.id} className="hover:bg-[#F5F9FF]">
                  <td className="py-1.5 px-2 font-mono font-bold text-[#1565C0]">{d.numero}</td>
                  <td className="py-1.5 px-2">CT-e / Minuta</td>
                  <td className="py-1.5 px-2">{d.destinatario} — {d.destino}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{d.volumes}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{formatKg(d.pesoKg)}</td>
                  <td className={`py-1.5 px-2 font-semibold ${meta ? meta.colorClass : 'text-slate-400'}`}>
                    {meta ? meta.label : '—'}
                  </td>
                </tr>
              );
            })}
            {coletas.map((c) => (
              <tr key={c.id} className="hover:bg-[#F5F9FF]">
                <td className="py-1.5 px-2 font-mono font-bold text-[#0F766E]">{c.numero}</td>
                <td className="py-1.5 px-2">Coleta</td>
                <td className="py-1.5 px-2">{c.solicitante} — {c.cidadeUf}</td>
                <td className="py-1.5 px-2 text-right font-mono">{c.volumes}</td>
                <td className="py-1.5 px-2 text-right font-mono">{formatKg(c.pesoKg)}</td>
                <td className="py-1.5 px-2 capitalize">{c.status}</td>
              </tr>
            ))}
            {docs.length === 0 && coletas.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-500">
                  Nenhum documento carregado nesta viagem.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PlanoRiscosTab({
  viagem,
  extra,
  defaultSeguradora,
  defaultApolice,
  onSave,
}: {
  viagem: Manifesto | null;
  extra: ViagemExtraData;
  defaultSeguradora?: string;
  defaultApolice?: string;
  onSave: (patch: Partial<ViagemExtraData>) => void;
}) {
  const [form, setForm] = useState<ViagemExtraData>(extra);
  useEffect(() => {
    setForm({
      ...extra,
      seguradora: extra.seguradora ?? defaultSeguradora ?? '',
      apolice: extra.apolice ?? defaultApolice ?? '',
      statusRisco: extra.statusRisco ?? (viagem?.ciot ? 'Aprovado' : 'Não apurado'),
    });
  }, [viagem?.id, extra, defaultSeguradora, defaultApolice]);

  if (!viagem) return <NoTripSelected />;

  return (
    <div className="p-3 bg-[#DCE6F2] text-xs space-y-2.5">
      <div className="bg-white border border-[#94A8BF] p-3 space-y-3">
        <div className="flex items-center justify-between border-b border-[#DCE6F2] pb-2">
          <span className="font-bold text-[#0F2C4C] inline-flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-[#F26522]" /> Plano de Gerenciamento de Risco (PGR / SMP) — {viagem.numero}
          </span>
          <button
            type="button"
            onClick={() => onSave(form)}
            className={btnPrimaryCls}
          >
            <Save className="w-3.5 h-3.5" /> Salvar PGR
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className={labelCls}>Status de Risco / SMP:</label>
            <select
              value={form.statusRisco || 'Não apurado'}
              onChange={(e) => setForm((p) => ({ ...p, statusRisco: e.target.value as ViagemExtraData['statusRisco'] }))}
              className={fieldCls}
            >
              <option value="Não apurado">Não apurado</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Restrição">Com Restrição</option>
              <option value="Bloqueado">Bloqueado</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Nr. SMP / Protocolo:</label>
            <input
              value={form.nrSmp || ''}
              onChange={(e) => setForm((p) => ({ ...p, nrSmp: e.target.value }))}
              placeholder="SMP-00000"
              className={`${fieldCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls}>Gerenciadora de Risco:</label>
            <input
              value={form.gerenciadora || ''}
              onChange={(e) => setForm((p) => ({ ...p, gerenciadora: e.target.value }))}
              placeholder="Ex.: Buonny, Opentech, Raster..."
              className={fieldCls}
            />
          </div>
          <div>
            <label className={labelCls}>Limite Segurado (R$):</label>
            <input
              value={form.valorLimite || String(viagem.valorCargaTotal || 0)}
              onChange={(e) => setForm((p) => ({ ...p, valorLimite: e.target.value }))}
              className={`${fieldCls} font-mono`}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Seguradora:</label>
            <input
              value={form.seguradora || ''}
              onChange={(e) => setForm((p) => ({ ...p, seguradora: e.target.value }))}
              className={fieldCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Nº Apólice:</label>
            <input
              value={form.apolice || ''}
              onChange={(e) => setForm((p) => ({ ...p, apolice: e.target.value }))}
              className={`${fieldCls} font-mono`}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-[11px] font-semibold text-[#1E293B]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.isca)}
              onChange={(e) => setForm((p) => ({ ...p, isca: e.target.checked }))}
              className="accent-[#0078D7]"
            />
            Exige isca de rastreamento
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.travaBau)}
              onChange={(e) => setForm((p) => ({ ...p, travaBau: e.target.checked }))}
              className="accent-[#0078D7]"
            />
            Trava de baú ativada
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.escolta)}
              onChange={(e) => setForm((p) => ({ ...p, escolta: e.target.checked }))}
              className="accent-[#0078D7]"
            />
            Escolta armada
          </label>
        </div>

        <div>
          <label className={labelCls}>Observações / Restrições de PGR:</label>
          <textarea
            rows={3}
            value={form.obsRisco || ''}
            onChange={(e) => setForm((p) => ({ ...p, obsRisco: e.target.value }))}
            className={fieldCls}
            placeholder="Locais de parada autorizados, restrição noturna, regras de pernoite..."
          />
        </div>
      </div>
    </div>
  );
}

export function ChecklistTab({
  viagem,
  extra,
  operatorName,
  onSave,
}: {
  viagem: Manifesto | null;
  extra: ViagemExtraData;
  operatorName: string;
  onSave: (patch: Partial<ViagemExtraData>) => void;
}) {
  const [items, setItems] = useState(extra.checklist ?? DEFAULT_CHECKLIST);
  const [resp, setResp] = useState(extra.checklistResp ?? operatorName);
  const [dataChk, setDataChk] = useState(extra.checklistData ?? todayISO());

  useEffect(() => {
    setItems(extra.checklist ?? DEFAULT_CHECKLIST);
    setResp(extra.checklistResp ?? operatorName);
    setDataChk(extra.checklistData ?? todayISO());
  }, [viagem?.id, extra, operatorName]);

  if (!viagem) return <NoTripSelected />;

  const okCount = items.filter((i) => i.status === 'OK').length;

  return (
    <div className="p-3 bg-[#DCE6F2] text-xs space-y-2.5">
      <div className="bg-white border border-[#94A8BF] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE6F2] pb-2">
          <div>
            <div className="font-bold text-[#0F2C4C] inline-flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-[#1565C0]" /> Check-list de Inspeção — {viagem.numero} ({viagem.veiculoPlaca})
            </div>
            <div className="text-[10px] text-slate-600">{okCount}/{items.length} itens aprovados</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={resp}
              onChange={(e) => setResp(e.target.value)}
              placeholder="Responsável"
              className="px-2 py-1 text-[11px] border border-[#94A8BF] rounded-[2px] w-40"
            />
            <input
              type="date"
              value={dataChk}
              onChange={(e) => setDataChk(e.target.value)}
              className="px-2 py-1 text-[11px] border border-[#94A8BF] rounded-[2px] font-mono"
            />
            <button
              type="button"
              onClick={() => onSave({ checklist: items, checklistResp: resp, checklistData: dataChk })}
              className={btnPrimaryCls}
            >
              <Save className="w-3.5 h-3.5" /> Salvar Check-list
            </button>
          </div>
        </div>

        <table className="w-full text-[11px] border-collapse">
          <thead className="bg-[#0078D7] text-white">
            <tr>
              <th className="py-1.5 px-2 text-left">Item verificado</th>
              <th className="py-1.5 px-2 w-36 text-center">Situação</th>
              <th className="py-1.5 px-2 text-left">Observação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {items.map((row) => (
              <tr key={row.id}>
                <td className="py-1.5 px-2 font-medium">{row.item}</td>
                <td className="py-1.5 px-2">
                  <select
                    value={row.status}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) =>
                          x.id === row.id ? { ...x, status: e.target.value as typeof row.status } : x,
                        ),
                      )
                    }
                    className={fieldCls}
                  >
                    <option value="Pendente">Pendente</option>
                    <option value="OK">OK</option>
                    <option value="Atenção">Atenção</option>
                    <option value="Não OK">Não OK</option>
                  </select>
                </td>
                <td className="py-1.5 px-2">
                  <input
                    value={row.obs}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, obs: e.target.value } : x)),
                      )
                    }
                    className={fieldCls}
                    placeholder="Detalhes..."
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RecursosTab({
  viagem,
  vehicle,
  placa2,
  placa3,
  placa4,
  extra,
  data,
  onSave,
  onNavigate,
}: {
  viagem: Manifesto | null;
  vehicle: Vehicle | null;
  placa2?: string;
  placa3?: string;
  placa4?: string;
  extra: ViagemExtraData;
  data: TmsDataState;
  onSave: (patch: Partial<ViagemExtraData>) => void;
  onNavigate: (code: ScreenCode) => void;
}) {
  const [ajud1, setAjud1] = useState(extra.ajudante1 || '');
  const [ajud2, setAjud2] = useState(extra.ajudante2 || '');
  const [equip, setEquip] = useState(extra.equipamentos || '');

  useEffect(() => {
    setAjud1(extra.ajudante1 || '');
    setAjud2(extra.ajudante2 || '');
    setEquip(extra.equipamentos || '');
  }, [viagem?.id, extra]);

  if (!viagem) return <NoTripSelected />;

  const driverObj = data.drivers.find((d) => d.nome === viagem.motoristaNome);

  return (
    <div className="p-3 bg-[#DCE6F2] text-xs space-y-2.5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="bg-white border border-[#94A8BF] p-3 space-y-2">
          <div className="font-bold text-[#0F2C4C] flex items-center justify-between border-b border-[#DCE6F2] pb-1.5">
            <span className="inline-flex items-center gap-1.5"><Truck className="w-4 h-4 text-[#1565C0]" /> Conjunto Veicular</span>
            <button type="button" onClick={() => onNavigate('437')} className="text-[10px] text-[#1565C0] hover:underline cursor-pointer">
              Abrir Frota (#437)
            </button>
          </div>
          <div className="text-[11px] space-y-1">
            <div><strong>Cavalo / Puxador:</strong> <span className="font-mono font-bold">{viagem.veiculoPlaca}</span> {vehicle ? `· ${vehicle.modelo} (${vehicle.tipoVeiculo})` : ''}</div>
            <div><strong>Carreta 1 (Placa 2):</strong> <span className="font-mono">{placa2 || '—'}</span></div>
            <div><strong>Carreta 2 (Placa 3):</strong> <span className="font-mono">{placa3 || '—'}</span></div>
            <div><strong>Carreta 3 (Placa 4):</strong> <span className="font-mono">{placa4 || '—'}</span></div>
          </div>
        </div>

        <div className="bg-white border border-[#94A8BF] p-3 space-y-2">
          <div className="font-bold text-[#0F2C4C] flex items-center justify-between border-b border-[#DCE6F2] pb-1.5">
            <span className="inline-flex items-center gap-1.5"><Users className="w-4 h-4 text-[#F26522]" /> Equipe / Condutor</span>
            <button type="button" onClick={() => onNavigate('450')} className="text-[10px] text-[#1565C0] hover:underline cursor-pointer">
              Motoristas (#450)
            </button>
          </div>
          <div className="text-[11px] space-y-1">
            <div><strong>Motorista:</strong> {viagem.motoristaNome}</div>
            <div><strong>CNH / Vínculo:</strong> {driverObj ? `Cat. ${driverObj.cnhCategoria} · ${driverObj.vinculo}` : '—'}</div>
            <div><strong>Telefone:</strong> <span className="font-mono">{driverObj?.telefone || '—'}</span></div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#94A8BF] p-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className={labelCls}>Ajudante / Conferente 1:</label>
            <input value={ajud1} onChange={(e) => setAjud1(e.target.value)} className={fieldCls} placeholder="Nome do ajudante..." />
          </div>
          <div>
            <label className={labelCls}>Ajudante / Conferente 2:</label>
            <input value={ajud2} onChange={(e) => setAjud2(e.target.value)} className={fieldCls} placeholder="Nome do ajudante..." />
          </div>
          <div>
            <label className={labelCls}>Equipamentos (paleteira, cinta, isca):</label>
            <input value={equip} onChange={(e) => setEquip(e.target.value)} className={fieldCls} placeholder="Ex.: 1 paleteira, 4 cintas..." />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="button" onClick={() => onSave({ ajudante1: ajud1, ajudante2: ajud2, equipamentos: equip })} className={btnPrimaryCls}>
            <Save className="w-3.5 h-3.5" /> Salvar Recursos
          </button>
        </div>
      </div>
    </div>
  );
}

export function ContratosFreteTab({
  viagem,
  extra,
  onSave,
  onUpdateCiotFrete,
  onNavigate,
}: {
  viagem: Manifesto | null;
  extra: ViagemExtraData;
  onSave: (patch: Partial<ViagemExtraData>) => void;
  onUpdateCiotFrete: (ciot: string, freteTerceiro: number) => Promise<void>;
  onNavigate: (code: ScreenCode) => void;
}) {
  const [contratoNum, setContratoNum] = useState(extra.contratoNum || '');
  const [ciot, setCiot] = useState(viagem?.ciot || '');
  const [frete, setFrete] = useState(String(viagem?.freteTerceiro || 0));
  const [adiant, setAdiant] = useState(extra.adiantamento || '0');
  const [pedagio, setPedagio] = useState(extra.valePedagio || '0');
  const [forma, setForma] = useState(extra.formaPagto || 'PIX / Conta Bancária');

  useEffect(() => {
    setContratoNum(extra.contratoNum || '');
    setCiot(viagem?.ciot || '');
    setFrete(String(viagem?.freteTerceiro || 0));
    setAdiant(extra.adiantamento || '0');
    setPedagio(extra.valePedagio || '0');
    setForma(extra.formaPagto || 'PIX / Conta Bancária');
  }, [viagem?.id, viagem?.ciot, viagem?.freteTerceiro, extra]);

  if (!viagem) return <NoTripSelected />;

  const saldo = Math.max(0, Number(frete || 0) - Number(adiant || 0));

  return (
    <div className="p-3 bg-[#DCE6F2] text-xs space-y-2.5">
      <div className="bg-white border border-[#94A8BF] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE6F2] pb-2">
          <span className="font-bold text-[#0F2C4C] inline-flex items-center gap-1.5">
            <DollarSign className="w-4 h-4 text-emerald-700" /> Contrato de Frete & CIOT — {viagem.numero}
          </span>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => onNavigate('620')} className={btnSecondaryCls}>
              Contas a Pagar (#620)
            </button>
            <button
              type="button"
              onClick={async () => {
                onSave({ contratoNum, adiantamento: adiant, valePedagio: pedagio, saldoFrete: String(saldo), formaPagto: forma });
                await onUpdateCiotFrete(ciot, Number(frete) || 0);
              }}
              className={btnPrimaryCls}
            >
              <Save className="w-3.5 h-3.5" /> Salvar Contrato / CIOT
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div>
            <label className={labelCls}>Nº Contrato:</label>
            <input value={contratoNum} onChange={(e) => setContratoNum(e.target.value)} className={`${fieldCls} font-mono`} placeholder="CF-001" />
          </div>
          <div>
            <label className={labelCls}>CIOT:</label>
            <input value={ciot} onChange={(e) => setCiot(e.target.value)} className={`${fieldCls} font-mono`} placeholder="000000000000" />
          </div>
          <div>
            <label className={labelCls}>Frete Terceiro (R$):</label>
            <input type="number" step="0.01" value={frete} onChange={(e) => setFrete(e.target.value)} className={`${fieldCls} font-mono`} />
          </div>
          <div>
            <label className={labelCls}>Adiantamento (R$):</label>
            <input type="number" step="0.01" value={adiant} onChange={(e) => setAdiant(e.target.value)} className={`${fieldCls} font-mono`} />
          </div>
          <div>
            <label className={labelCls}>Vale-Pedágio (R$):</label>
            <input type="number" step="0.01" value={pedagio} onChange={(e) => setPedagio(e.target.value)} className={`${fieldCls} font-mono`} />
          </div>
          <div>
            <label className={labelCls}>Saldo Estimado:</label>
            <div className="px-2 py-1 text-[11px] font-mono font-bold bg-[#EEF3F8] border border-[#94A8BF] rounded-[2px] text-emerald-800">
              {formatBRL(saldo)}
            </div>
          </div>
        </div>
        <div className="max-w-xs">
          <label className={labelCls}>Forma de Pagamento:</label>
          <select value={forma} onChange={(e) => setForma(e.target.value)} className={fieldCls}>
            <option>PIX / Conta Bancária</option>
            <option>Cartão Frete / PAMCARD</option>
            <option>Repom / Target</option>
            <option>Boleto / Faturado</option>
          </select>
        </div>
      </div>
    </div>
  );
}

export function DetalhesTab({
  viagem,
  extra,
  onSave,
}: {
  viagem: Manifesto | null;
  extra: ViagemExtraData;
  onSave: (patch: Partial<ViagemExtraData>) => void;
}) {
  const [obs, setObs] = useState(extra.obsOperacional || '');
  const [paradas, setParadas] = useState(extra.paradas ?? []);
  const [pLocal, setPLocal] = useState('');
  const [pPrev, setPPrev] = useState('');
  const [pTipo, setPTipo] = useState('Entrega');

  useEffect(() => {
    setObs(extra.obsOperacional || '');
    setParadas(extra.paradas ?? []);
  }, [viagem?.id, extra]);

  if (!viagem) return <NoTripSelected />;

  return (
    <div className="p-3 bg-[#DCE6F2] text-xs space-y-2.5">
      <div className="bg-white border border-[#94A8BF] p-3 space-y-2.5">
        <div className="flex items-center justify-between border-b border-[#DCE6F2] pb-2">
          <span className="font-bold text-[#0F2C4C]">Detalhes Operacionais & Paradas — {viagem.numero}</span>
          <button type="button" onClick={() => onSave({ obsOperacional: obs, paradas })} className={btnPrimaryCls}>
            <Save className="w-3.5 h-3.5" /> Salvar Detalhes
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] bg-[#F8FAFC] border border-[#DCE6F2] p-2">
          <div><strong>Origem:</strong> {viagem.origem}</div>
          <div><strong>Destino:</strong> {viagem.destino}</div>
          <div><strong>Saída prev.:</strong> {formatDateBR(viagem.dataSaida)}</div>
          <div><strong>KM Saída / Cheg.:</strong> <span className="font-mono">{viagem.kmSaida ?? '—'} / {viagem.kmChegada ?? '—'}</span></div>
        </div>

        <div>
          <label className={labelCls}>Instruções / Observações Operacionais:</label>
          <textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} className={fieldCls} placeholder="Orientações de rota, agendamento de descarga, contatos..." />
        </div>

        <div className="space-y-1.5">
          <div className="font-bold text-[#0F2C4C] text-[11px]">Roteiro de Paradas</div>
          <div className="flex flex-wrap gap-1.5 items-end">
            <input value={pLocal} onChange={(e) => setPLocal(e.target.value)} placeholder="Cidade / Filial / Cliente" className="px-2 py-1 text-[11px] border border-[#94A8BF] rounded-[2px] flex-1 min-w-[160px]" />
            <input type="date" value={pPrev} onChange={(e) => setPPrev(e.target.value)} className="px-2 py-1 text-[11px] border border-[#94A8BF] rounded-[2px] font-mono" />
            <select value={pTipo} onChange={(e) => setPTipo(e.target.value)} className="px-2 py-1 text-[11px] border border-[#94A8BF] rounded-[2px]">
              <option>Coleta</option>
              <option>Entrega</option>
              <option>Cross-Docking</option>
              <option>Descanso / Pernoite</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!pLocal.trim()) return;
                const next = [...paradas, { id: `P-${Date.now()}`, local: pLocal.trim(), previsao: pPrev, tipo: pTipo }];
                setParadas(next);
                setPLocal('');
                onSave({ obsOperacional: obs, paradas: next });
              }}
              className={btnSecondaryCls}
            >
              <Plus className="w-3 h-3" /> Adicionar
            </button>
          </div>

          <div className="border border-[#CBD5E1] divide-y divide-[#EEF2F6]">
            {paradas.length === 0 ? (
              <div className="p-3 text-center text-slate-500 text-[11px]">Nenhuma parada intermediária registrada.</div>
            ) : (
              paradas.map((p) => (
                <div key={p.id} className="p-2 flex items-center justify-between text-[11px]">
                  <span><strong>{p.tipo}:</strong> {p.local} {p.previsao ? `(${formatDateBR(p.previsao)})` : ''}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = paradas.filter((x) => x.id !== p.id);
                      setParadas(next);
                      onSave({ obsOperacional: obs, paradas: next });
                    }}
                    className="text-red-600 hover:bg-red-50 p-1 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CampoClienteTab({
  viagem,
  extra,
  onSave,
}: {
  viagem: Manifesto | null;
  extra: ViagemExtraData;
  onSave: (patch: Partial<ViagemExtraData>) => void;
}) {
  const [form, setForm] = useState(extra);
  useEffect(() => {
    setForm(extra);
  }, [viagem?.id, extra]);

  if (!viagem) return <NoTripSelected />;

  return (
    <div className="p-3 bg-[#DCE6F2] text-xs space-y-2.5">
      <div className="bg-white border border-[#94A8BF] p-3 space-y-3">
        <div className="flex items-center justify-between border-b border-[#DCE6F2] pb-2">
          <span className="font-bold text-[#0F2C4C] inline-flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-[#1565C0]" /> Campo Cliente / Dados Personalizados — {viagem.numero}
          </span>
          <button
            type="button"
            onClick={() =>
              onSave({
                campoClienteCentroCusto: form.campoClienteCentroCusto,
                campoClientePedido: form.campoClientePedido,
                campoClienteRef: form.campoClienteRef,
                campoClienteSla: form.campoClienteSla,
                campoClienteContato: form.campoClienteContato,
                campoClienteInstrucoes: form.campoClienteInstrucoes,
              })
            }
            className={btnPrimaryCls}
          >
            <Save className="w-3.5 h-3.5" /> Salvar Campos
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <div>
            <label className={labelCls}>Centro de Custo:</label>
            <input
              value={form.campoClienteCentroCusto || ''}
              onChange={(e) => setForm((p) => ({ ...p, campoClienteCentroCusto: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Pedido / PO Cliente:</label>
            <input
              value={form.campoClientePedido || ''}
              onChange={(e) => setForm((p) => ({ ...p, campoClientePedido: e.target.value }))}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls}>Referência Embarcador:</label>
            <input
              value={form.campoClienteRef || ''}
              onChange={(e) => setForm((p) => ({ ...p, campoClienteRef: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>SLA / Janela Acordada:</label>
            <input
              value={form.campoClienteSla || ''}
              onChange={(e) => setForm((p) => ({ ...p, campoClienteSla: e.target.value }))}
              placeholder="Ex.: Até 18:00"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Contato no Destino:</label>
            <input
              value={form.campoClienteContato || ''}
              onChange={(e) => setForm((p) => ({ ...p, campoClienteContato: e.target.value }))}
              placeholder="Nome / Telefone"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-3">
            <label className={labelCls}>Instruções Especiais de Entrega / Descarga:</label>
            <textarea
              rows={2}
              value={form.campoClienteInstrucoes || ''}
              onChange={(e) => setForm((p) => ({ ...p, campoClienteInstrucoes: e.target.value }))}
              className={inputCls}
            />
          </div>
        </div>
        <div className="bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[10px] text-amber-900 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Estes campos ficam salvos para consulta rápida da operação e do cliente.
        </div>
      </div>
    </div>
  );
}

export function StatusCheckPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-[2px] border ${ok ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-600 border-slate-300'}`}>
      <CheckCircle2 className="w-3 h-3" /> {label}
    </span>
  );
}
