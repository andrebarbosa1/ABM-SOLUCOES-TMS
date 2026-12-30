import React, { useEffect, useMemo, useState } from 'react';
import { loadPodProofCloud, savePodProofCloud } from '../../lib/cloudStore';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  Copy,
  Edit3,
  FileCheck2,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Coleta,
  Manifesto,
  Minuta,
  MinutaEvento,
  Ocorrencia,
  Workspace,
} from '../../lib/types';
import {
  MINUTA_STATUS_META,
  OCORRENCIA_STATUS_META,
  formatBRL,
  formatDateBR,
  formatKg,
  formatTimestampBR,
  getCanhotoPreviewLocal,
  getSignaturePreviewLocal,
  isOcorrenciaAtiva,
  parseNfeBarcode,
  saveCanhotoPreviewLocal,
} from '../../lib/tmsUtils';
import { isDriverOccurrence } from '../EstornoOcorrenciaModal';
import {
  copyTextToClipboard,
  xpGroupBoxCls,
  xpInputCls,
  xpLabelCls,
  xpLegendCls,
  xpMiniBtnCls,
  xpReadonlyCls,
  xpTextareaCls,
} from '../coletas/coletaDesktopHelpers';
import {
  getMinutaCreatedAt,
  getMinutaErpStatusLabel,
} from './DocumentoStatusIcon';

type SubTabId =
  | 'geral'
  | 'expedidor'
  | 'recebedor'
  | 'anexos'
  | 'historico'
  | 'ocorrencias'
  | 'impostos'
  | 'prazo'
  | 'anterior'
  | 'observacoes'
  | 'cubagem'
  | 'nfe'
  | 'servicos'
  | 'carregamento'
  | 'adicionais';

const SUB_TABS: Array<{ id: SubTabId; label: string }> = [
  { id: 'geral', label: 'Geral' },
  { id: 'expedidor', label: 'Expedidor' },
  { id: 'recebedor', label: 'Recebedor' },
  { id: 'anexos', label: 'Anexos' },
  { id: 'historico', label: 'Histórico' },
  { id: 'ocorrencias', label: 'Ocorrências' },
  { id: 'impostos', label: 'Impostos' },
  { id: 'prazo', label: 'Prazo de Entrega' },
  { id: 'anterior', label: 'Documento Anterior' },
  { id: 'observacoes', label: 'Observações' },
  { id: 'cubagem', label: 'Cubagem' },
  { id: 'nfe', label: 'Notas Fiscais' },
  { id: 'servicos', label: 'Serviços' },
  { id: 'carregamento', label: 'Carregamento | Descarregamento' },
  { id: 'adicionais', label: 'Dados Adicionais' },
];

function moneyFmt(v: number): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(v) ? v : 0);
}

export function DocumentoDetailTab({
  minuta,
  workspace,
  coletas,
  manifestos,
  ocorrencias,
  eventos,
  loadingEvents,
  savingPatch,
  onRefreshEvents,
  onSavePrazoObs,
  onOpenDacte,
  onOpenLabels,
  onOpenRecebido,
  onOpenOcorrencia,
  onResolverOcorrencia,
  onCorrigirOcorrencia,
  onEstornarOcorrencia,
  onDeleteMinuta,
  onNotify,
  canEditDelivered = false,
  defaultSubTab = 'geral',
}: {
  minuta: Minuta;
  workspace: Workspace | null;
  coletas: Coleta[];
  manifestos: Manifesto[];
  ocorrencias: Ocorrencia[];
  eventos: MinutaEvento[];
  loadingEvents: boolean;
  savingPatch: boolean;
  onRefreshEvents: () => Promise<void>;
  onSavePrazoObs: (patch: { previsaoEntrega: string; observacoes: string }) => Promise<void>;
  onOpenDacte: () => void;
  onOpenLabels: () => void;
  onOpenRecebido: () => void;
  onOpenOcorrencia: () => void;
  onResolverOcorrencia?: (oc: Ocorrencia) => void;
  onCorrigirOcorrencia?: (oc: Ocorrencia) => void;
  onEstornarOcorrencia?: (oc: Ocorrencia) => void;
  onDeleteMinuta: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  canEditDelivered?: boolean;
  defaultSubTab?: SubTabId;
}) {
  const [subTab, setSubTab] = useState<SubTabId>(defaultSubTab);
  const [prazoDraft, setPrazoDraft] = useState(minuta.previsaoEntrega || '');
  const [obsDraft, setObsDraft] = useState(minuta.observacoes || '');
  const [canhotoUrl, setCanhotoUrl] = useState<string | null>(() => getCanhotoPreviewLocal(minuta.id));
  const [sigUrl, setSigUrl] = useState<string | null>(() => getSignaturePreviewLocal(minuta.id));
  const [deliveredUnlocked, setDeliveredUnlocked] = useState(false);

  useEffect(() => {
    setSubTab(defaultSubTab);
    setDeliveredUnlocked(false);
  }, [minuta.id, defaultSubTab]);

  useEffect(() => {
    let active = true;
    setPrazoDraft(minuta.previsaoEntrega || '');
    setObsDraft(minuta.observacoes || '');
    setCanhotoUrl(getCanhotoPreviewLocal(minuta.id));
    setSigUrl(getSignaturePreviewLocal(minuta.id));
    const ownerId = minuta.ownerId || workspace?.ownerId || '';
    if (ownerId) {
      void loadPodProofCloud(ownerId, minuta.id, 'photo').then((url) => {
        if (active && url) setCanhotoUrl(url);
      });
      void loadPodProofCloud(ownerId, minuta.id, 'signature').then((url) => {
        if (active && url) setSigUrl(url);
      });
    }
    return () => {
      active = false;
    };
  }, [minuta.id, minuta.ownerId, minuta.previsaoEntrega, minuta.observacoes, workspace?.ownerId]);

  const isDelivered = minuta.status === 'entregue';
  const isCanceled = minuta.status === 'cancelada';
  const terminal = isCanceled || (isDelivered && !(canEditDelivered && deliveredUnlocked));
  const createdInfo = getMinutaCreatedAt(minuta);
  const filial = workspace?.city && workspace?.state ? `${workspace.city} - ${workspace.state}` : workspace?.city || 'Matriz';

  const linkedColeta = useMemo(
    () =>
      coletas.find(
        (c) =>
          c.id === minuta.coletaId ||
          (minuta.coletaNumero && c.numero.toUpperCase() === minuta.coletaNumero.toUpperCase()),
      ) ?? null,
    [coletas, minuta.coletaId, minuta.coletaNumero],
  );

  const linkedManifestos = useMemo(
    () => manifestos.filter((m) => (m.minutaIds || []).includes(minuta.id)),
    [manifestos, minuta.id],
  );

  const linkedOccs = useMemo(
    () => ocorrencias.filter((o) => o.minutaId === minuta.id),
    [ocorrencias, minuta.id],
  );

  // Freight components breakdown matching Image 2 right table
  const fretePeso = minuta.fretePeso ?? Number((minuta.valorFrete * 0.65).toFixed(2));
  const adValorem = minuta.adValorem ?? 0;
  const gris = minuta.gris ?? 0;
  const pedagio = minuta.pedagio ?? 0;
  const baseSoma = fretePeso + adValorem + pedagio + gris;
  const adicionalEntrega = Math.max(0, Number((minuta.valorFrete - baseSoma).toFixed(2)));
  const icmsDestacado = Number((minuta.valorFrete * 0.12).toFixed(2));
  const valorCalculado = Number((minuta.valorFrete - icmsDestacado).toFixed(2));

  const tomadorNome = minuta.tipoFrete === 'FOB' ? minuta.destinatario : minuta.remetente;
  const tomadorEnd =
    minuta.tipoFrete === 'FOB'
      ? [minuta.destinatarioEndereco, minuta.destino].filter(Boolean).join('\n')
      : [minuta.remetenteEndereco, minuta.origem].filter(Boolean).join('\n');

  const parsedNfe = minuta.numeroNfe ? parseNfeBarcode(minuta.numeroNfe) : null;
  const densRatio = minuta.cubagemM3 > 0 ? minuta.pesoKg / minuta.cubagemM3 : 0;

  const copyField = async (label: string, val: string) => {
    const ok = await copyTextToClipboard(val);
    onNotify(ok ? `${label} copiado!` : 'Não foi possível copiar.', ok ? 'success' : 'error');
  };

  const handleUploadCanhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      onNotify('Escolha uma imagem menor que 1,2 MB.', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : null;
      if (url) {
        saveCanhotoPreviewLocal(minuta.id, url);
        setCanhotoUrl(url);
        const ownerId = minuta.ownerId || workspace?.ownerId || '';
        if (ownerId) {
          void savePodProofCloud(ownerId, minuta.id, 'photo', url, file.name).then((ok) => {
            onNotify(
              ok
                ? 'Canhoto digital salvo na nuvem e disponível em qualquer dispositivo.'
                : 'Prévia do canhoto salva localmente neste navegador.',
            );
          });
        } else {
          onNotify('Prévia do canhoto salva localmente neste navegador.');
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="p-2.5 bg-[#DCE8F5] space-y-2 text-[11px] select-text">
      {isDelivered && (
        <div
          className={`px-2.5 py-1.5 border flex flex-wrap items-center justify-between gap-2 ${
            deliveredUnlocked && canEditDelivered
              ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
              : 'bg-amber-50 border-amber-500 text-amber-950'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            {deliveredUnlocked && canEditDelivered ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            )}
            {deliveredUnlocked && canEditDelivered
              ? 'Edição liberada pela equipe autorizada (Admin / Gerência) para este documento entregue.'
              : 'Documento entregue — protegido. Somente equipe autorizada (Admin / Gerência) pode alterar.'}
          </span>
          {canEditDelivered && (
            <button
              type="button"
              onClick={() => setDeliveredUnlocked((v) => !v)}
              className={`h-[22px] px-2.5 text-[10px] font-bold border cursor-pointer ${
                deliveredUnlocked
                  ? 'bg-white border-emerald-700 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-amber-700 border-amber-900 text-white hover:bg-amber-800'
              }`}
            >
              {deliveredUnlocked ? 'Bloquear novamente' : 'Liberar edição (Equipe Autorizada)'}
            </button>
          )}
        </div>
      )}
      {/* Top Document Header (exact match to Image 2) */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-1.5 items-end">
          <div className="col-span-2">
            <label className={xpLabelCls}>Filial:</label>
            <input type="text" readOnly value={filial} className={xpReadonlyCls} />
          </div>
          <div className="col-span-2">
            <label className={xpLabelCls}>Filial Atual:</label>
            <input type="text" readOnly value={linkedManifestos[0]?.origem || filial} className={xpReadonlyCls} />
          </div>
          <div className="col-span-2">
            <label className={xpLabelCls}>Status:</label>
            <input
              type="text"
              readOnly
              value={getMinutaErpStatusLabel(minuta.status)}
              className={`${xpReadonlyCls} font-bold ${
                minuta.status === 'entregue'
                  ? 'text-emerald-800'
                  : minuta.status === 'cancelada'
                    ? 'text-red-700'
                    : minuta.status === 'ocorrencia'
                      ? 'text-amber-800'
                      : 'text-[#1565C0]'
              }`}
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <label className={xpLabelCls}>Tipo de Documento:</label>
            <input
              type="text"
              readOnly
              value={minuta.modal === 'aereo' ? 'AWB / CT-e Aéreo' : 'CT-e'}
              className={xpReadonlyCls}
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <label className={xpLabelCls}>Tipo de Serviço Frete:</label>
            <input type="text" readOnly value="Normal" className={xpReadonlyCls} />
          </div>
          <div className="col-span-1">
            <label className={xpLabelCls}>Tipo Frete:</label>
            <input type="text" readOnly value={minuta.tipoFrete} className={xpReadonlyCls} />
          </div>
          <div className="col-span-1 pb-0.5">
            <label className="inline-flex items-center gap-1 text-[#142840] whitespace-nowrap">
              <input type="checkbox" readOnly checked={false} className="accent-[#2B68A6]" />
              CT-e Multa
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-1.5 items-end">
          <div className="col-span-1 sm:col-span-1">
            <label className={xpLabelCls}>Tipo RPS:</label>
            <input type="text" readOnly value="" className={xpReadonlyCls} />
          </div>
          <div className="col-span-1">
            <label className={xpLabelCls}>Data de Emissão:</label>
            <input type="text" readOnly value={createdInfo.dateBR} className={`${xpReadonlyCls} font-mono`} />
          </div>
          <div className="col-span-1">
            <label className={xpLabelCls}>Hora de Emissão:</label>
            <input type="text" readOnly value={createdInfo.timeBR} className={`${xpReadonlyCls} font-mono`} />
          </div>
          <div className="col-span-2">
            <label className={xpLabelCls}>Número:</label>
            <input type="text" readOnly value={minuta.numero} className={`${xpReadonlyCls} font-mono font-bold text-[#1565C0]`} />
          </div>
          <div className="col-span-1">
            <label className={xpLabelCls}>Série:</label>
            <input type="text" readOnly value="1" className={`${xpReadonlyCls} font-mono text-center`} />
          </div>
          <div className="col-span-1">
            <label className={xpLabelCls}>Subsérie:</label>
            <input type="text" readOnly value="" className={`${xpReadonlyCls} font-mono`} />
          </div>
          <div className="col-span-2">
            <label className={xpLabelCls}>Data de Entrega:</label>
            <input
              type="text"
              readOnly
              value={minuta.dataEntrega ? formatDateBR(minuta.dataEntrega) : '__/__/____ __:__'}
              className={`${xpReadonlyCls} font-mono`}
            />
          </div>
          <div className="col-span-2">
            <label className={xpLabelCls}>Recebido por:</label>
            <input type="text" readOnly value={minuta.recebedorNome || ''} className={xpReadonlyCls} />
          </div>
          <div className="col-span-1 pb-0.5">
            <label className="inline-flex items-center gap-1 text-[#142840] whitespace-nowrap">
              <input type="checkbox" readOnly checked={false} className="accent-[#2B68A6]" />
              Simplificado
            </label>
          </div>
        </div>
      </div>

      {/* 14 Sub-Tabs Strip (matches Image 2) */}
      <div className="flex items-end gap-0.5 overflow-x-auto border-b border-[#8FA9C7] pt-1 pb-0">
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-2 py-1 text-[11px] rounded-t-[2px] border border-b-0 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#EEF5FC] border-[#8FA9C7] border-t-2 border-t-[#F2B233] font-bold text-[#0F2440] -mb-px pb-[5px] z-10'
                  : 'bg-[#C7DAEE] border-[#9BB6D3] text-[#28425E] hover:bg-[#D8E7F6]'
              }`}
            >
              {t.label}
              {t.id === 'historico' && eventos.length > 0 ? ` (${eventos.length})` : ''}
              {t.id === 'ocorrencias' && linkedOccs.length > 0 ? (
                <span
                  className={`ml-1 font-bold ${
                    linkedOccs.some((o) => isOcorrenciaAtiva(o.status))
                      ? 'text-[#C2410C]'
                      : 'text-slate-600'
                  }`}
                >
                  ({linkedOccs.filter((o) => isOcorrenciaAtiva(o.status)).length}/{linkedOccs.length})
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB BODY */}
      <div className="border border-t-0 border-[#8FA9C7] bg-[#DCE8F5] p-2.5">
        {subTab === 'geral' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              {/* Esquerda: Remetente / Destinatário / Tomador Serviço */}
              <fieldset className={`${xpGroupBoxCls} lg:col-span-5`}>
                <legend className={xpLegendCls}>Remetente / Destinatário / Tomador Serviço</legend>
                <div className="space-y-1.5">
                  <div>
                    <label className={xpLabelCls}>Remetente SPED:</label>
                    <div className="flex gap-0.5">
                      <input type="text" readOnly value={minuta.remetente} className={xpReadonlyCls} />
                      <button
                        type="button"
                        onClick={() => void copyField('Remetente', `${minuta.remetente}${minuta.remetenteDoc ? ` (${minuta.remetenteDoc})` : ''}`)}
                        className={xpMiniBtnCls}
                        title="Copiar dados do remetente"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      readOnly
                      value={[minuta.remetenteDoc ? `CPF/CNPJ: ${minuta.remetenteDoc}` : '', minuta.remetenteEndereco, minuta.origem].filter(Boolean).join('\n')}
                      className={`${xpTextareaCls} bg-[#EAF1F8] mt-0.5`}
                    />
                  </div>

                  <div>
                    <label className={xpLabelCls}>Endereço de Origem:</label>
                    <input type="text" readOnly value={minuta.origem} className={xpReadonlyCls} />
                  </div>

                  <div>
                    <label className={xpLabelCls}>Destinatário SPED:</label>
                    <div className="flex gap-0.5">
                      <input type="text" readOnly value={minuta.destinatario} className={xpReadonlyCls} />
                      <button
                        type="button"
                        onClick={() => void copyField('Destinatário', `${minuta.destinatario}${minuta.destinatarioDoc ? ` (${minuta.destinatarioDoc})` : ''}`)}
                        className={xpMiniBtnCls}
                        title="Copiar dados do destinatário"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      readOnly
                      value={[minuta.destinatarioDoc ? `CPF/CNPJ: ${minuta.destinatarioDoc}` : '', minuta.destinatarioEndereco, minuta.destino].filter(Boolean).join('\n')}
                      className={`${xpTextareaCls} bg-[#EAF1F8] mt-0.5`}
                    />
                  </div>

                  <div>
                    <label className={xpLabelCls}>Endereço de Destino:</label>
                    <input type="text" readOnly value={minuta.destino} className={xpReadonlyCls} />
                  </div>

                  <div>
                    <label className={xpLabelCls}>Tomador Serviço SPED:</label>
                    <div className="flex gap-0.5">
                      <input type="text" readOnly value={tomadorNome} className={xpReadonlyCls} />
                      <button
                        type="button"
                        onClick={() => void copyField('Tomador', tomadorNome)}
                        className={xpMiniBtnCls}
                        title="Copiar tomador"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      readOnly
                      value={tomadorEnd}
                      className={`${xpTextareaCls} bg-[#EAF1F8] mt-0.5`}
                    />
                  </div>
                </div>
              </fieldset>

              {/* Direita: Componentes de Frete */}
              <fieldset className={`${xpGroupBoxCls} lg:col-span-7 flex flex-col`}>
                <legend className={xpLegendCls}>Componentes de Frete</legend>
                <div className="border border-[#7F9DB9] bg-white flex-1 overflow-auto min-h-[260px]">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-gradient-to-b from-[#F0F5FA] to-[#D6E4F2] border-b border-[#9BB6D3] text-[#142840]">
                      <tr>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Nome</th>
                        <th className="py-1 px-2 text-right font-semibold w-32">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="bg-[#0A74DA] text-white font-bold">
                        <td className="py-1 px-2 border-r border-[#338FE6]">Padrão</td>
                        <td className="py-1 px-2 text-right font-mono">{moneyFmt(fretePeso + adValorem)}</td>
                      </tr>
                      <tr className="border-b border-[#E3ECF5]">
                        <td className="py-0.5 px-4 border-r border-[#E3ECF5]">Frete Peso (Kg)</td>
                        <td className="py-0.5 px-2 text-right font-mono">{moneyFmt(fretePeso)}</td>
                      </tr>
                      <tr className="border-b border-[#E3ECF5]">
                        <td className="py-0.5 px-4 border-r border-[#E3ECF5]">Frete Valor (Ad Valorem)</td>
                        <td className="py-0.5 px-2 text-right font-mono">{moneyFmt(adValorem)}</td>
                      </tr>
                      <tr className="bg-[#EDF3FA] font-bold border-b border-[#D0DFEE]">
                        <td className="py-1 px-2 border-r border-[#D0DFEE]">Generalidades</td>
                        <td className="py-1 px-2 text-right font-mono">{moneyFmt(pedagio)}</td>
                      </tr>
                      <tr className="border-b border-[#E3ECF5]">
                        <td className="py-0.5 px-4 border-r border-[#E3ECF5]">Pedágio</td>
                        <td className="py-0.5 px-2 text-right font-mono">{moneyFmt(pedagio)}</td>
                      </tr>
                      <tr className="border-b border-[#E3ECF5]">
                        <td className="py-0.5 px-4 border-r border-[#E3ECF5]">SEC/CAT</td>
                        <td className="py-0.5 px-2 text-right font-mono">0,00</td>
                      </tr>
                      <tr className="border-b border-[#E3ECF5]">
                        <td className="py-0.5 px-4 border-r border-[#E3ECF5]">Despacho</td>
                        <td className="py-0.5 px-2 text-right font-mono">0,00</td>
                      </tr>
                      <tr className="bg-[#EDF3FA] font-bold border-b border-[#D0DFEE]">
                        <td className="py-1 px-2 border-r border-[#D0DFEE]">GRIS</td>
                        <td className="py-1 px-2 text-right font-mono">{moneyFmt(gris)}</td>
                      </tr>
                      <tr className="border-b border-[#E3ECF5]">
                        <td className="py-0.5 px-4 border-r border-[#E3ECF5]">GRIS</td>
                        <td className="py-0.5 px-2 text-right font-mono">{moneyFmt(gris)}</td>
                      </tr>
                      <tr className="bg-[#EDF3FA] font-bold border-b border-[#D0DFEE]">
                        <td className="py-1 px-2 border-r border-[#D0DFEE]">TDE / Adicionais</td>
                        <td className="py-1 px-2 text-right font-mono">{moneyFmt(adicionalEntrega)}</td>
                      </tr>
                      <tr className="border-b border-[#E3ECF5]">
                        <td className="py-0.5 px-4 border-r border-[#E3ECF5]">Adicional de Entrega / Outros</td>
                        <td className="py-0.5 px-2 text-right font-mono">{moneyFmt(adicionalEntrega)}</td>
                      </tr>
                      <tr className="bg-[#D6E4F3] font-bold border-t border-[#9BB6D3] border-b border-[#B8CBE0]">
                        <td className="py-1 px-2 border-r border-[#B8CBE0]">Valor Calculado</td>
                        <td className="py-1 px-2 text-right font-mono">{moneyFmt(valorCalculado)}</td>
                      </tr>
                      <tr className="border-b border-[#D0DFEE]">
                        <td className="py-1 px-2 border-r border-[#E3ECF5]">Valor ICMS Destacado (12% est.)</td>
                        <td className="py-1 px-2 text-right font-mono">{moneyFmt(icmsDestacado)}</td>
                      </tr>
                      <tr className="bg-[#BBD2EA] font-bold text-[#0F2440] border-t border-[#7F9DB9]">
                        <td className="py-1.5 px-2 border-r border-[#9BB6D3]">Valor a Receber</td>
                        <td className="py-1.5 px-2 text-right font-mono text-[12px]">{moneyFmt(minuta.valorFrete)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </fieldset>
            </div>

            {/* Bottom: Dados do Frete */}
            <fieldset className={xpGroupBoxCls}>
              <legend className={xpLegendCls}>Dados do Frete</legend>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                <div>
                  <label className={xpLabelCls}>Tomador do Serviço:</label>
                  <input type="text" readOnly value={minuta.tipoFrete === 'FOB' ? 'Destinatário' : 'Remetente'} className={xpReadonlyCls} />
                </div>
                <div>
                  <label className={xpLabelCls}>Contrato:</label>
                  <input type="text" readOnly value={minuta.coletaNumero || '—'} className={`${xpReadonlyCls} font-mono`} />
                </div>
                <div>
                  <label className={xpLabelCls}>Negociação:</label>
                  <input type="text" readOnly value={minuta.tipoFrete} className={xpReadonlyCls} />
                </div>
                <div>
                  <label className={xpLabelCls}>Tabela de Preço:</label>
                  <input type="text" readOnly value={minuta.modal === 'aereo' ? 'Tabela Aéreo' : 'Tabela Rodoviário'} className={xpReadonlyCls} />
                </div>
                <div>
                  <label className={xpLabelCls}>Tipo de Operação:</label>
                  <input type="text" readOnly value={minuta.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'} className={xpReadonlyCls} />
                </div>
                <div>
                  <label className={xpLabelCls}>Tipo Lotação:</label>
                  <input type="text" readOnly value="Fracionado" className={xpReadonlyCls} />
                </div>
                <div>
                  <label className={xpLabelCls}>Tipo de Veículo:</label>
                  <input type="text" readOnly value={linkedManifestos[0]?.veiculoPlaca || '—'} className={`${xpReadonlyCls} font-mono`} />
                </div>
                <div>
                  <label className={xpLabelCls}>Motorista:</label>
                  <input type="text" readOnly value={linkedManifestos[0]?.motoristaNome || '—'} className={xpReadonlyCls} />
                </div>
                <div>
                  <label className={xpLabelCls}>Percurso:</label>
                  <input type="text" readOnly value={`${minuta.origem} → ${minuta.destino}`} className={xpReadonlyCls} />
                </div>
                <div>
                  <label className={xpLabelCls}>Previsão Entrega:</label>
                  <input type="text" readOnly value={formatDateBR(minuta.previsaoEntrega)} className={`${xpReadonlyCls} font-mono`} />
                </div>
              </div>
            </fieldset>
          </div>
        )}

        {subTab === 'expedidor' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Dados do Expedidor / Remetente</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className={xpLabelCls}>Razão Social / Nome:</label>
                <input readOnly value={minuta.remetente} className={xpReadonlyCls} />
              </div>
              <div>
                <label className={xpLabelCls}>CPF / CNPJ:</label>
                <input readOnly value={minuta.remetenteDoc || '—'} className={`${xpReadonlyCls} font-mono`} />
              </div>
              <div>
                <label className={xpLabelCls}>Endereço Completo:</label>
                <input readOnly value={minuta.remetenteEndereco || '—'} className={xpReadonlyCls} />
              </div>
              <div>
                <label className={xpLabelCls}>Município / UF Origem:</label>
                <input readOnly value={minuta.origem} className={xpReadonlyCls} />
              </div>
            </div>
          </fieldset>
        )}

        {subTab === 'recebedor' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Recebedor &amp; Comprovante de Entrega (POD)</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className={xpLabelCls}>Destinatário:</label>
                <input readOnly value={minuta.destinatario} className={xpReadonlyCls} />
              </div>
              <div>
                <label className={xpLabelCls}>CPF / CNPJ:</label>
                <input readOnly value={minuta.destinatarioDoc || '—'} className={`${xpReadonlyCls} font-mono`} />
              </div>
              <div>
                <label className={xpLabelCls}>Cidade / UF Destino:</label>
                <input readOnly value={minuta.destino} className={xpReadonlyCls} />
              </div>
              <div>
                <label className={xpLabelCls}>Recebido por (POD):</label>
                <input readOnly value={minuta.recebedorNome || 'Aguardando baixa'} className={xpReadonlyCls} />
              </div>
              <div>
                <label className={xpLabelCls}>RG / CPF Recebedor:</label>
                <input readOnly value={minuta.recebedorDoc || '—'} className={`${xpReadonlyCls} font-mono`} />
              </div>
              <div>
                <label className={xpLabelCls}>Data da Entrega:</label>
                <input readOnly value={minuta.dataEntrega ? formatDateBR(minuta.dataEntrega) : '—'} className={`${xpReadonlyCls} font-mono`} />
              </div>
            </div>
            {(sigUrl || canhotoUrl) && (
              <div className="flex flex-wrap gap-4 pt-3">
                {sigUrl && (
                  <div>
                    <div className="text-[10px] font-bold text-[#142840] mb-1">Assinatura Digital:</div>
                    <img src={sigUrl} alt="Assinatura" className="max-h-24 border border-[#7F9DB9] bg-white" />
                  </div>
                )}
                {canhotoUrl && (
                  <div>
                    <div className="text-[10px] font-bold text-[#142840] mb-1">Foto do Canhoto:</div>
                    <img src={canhotoUrl} alt="Canhoto" className="max-h-36 border border-[#7F9DB9] bg-white" />
                  </div>
                )}
              </div>
            )}
            {!terminal && (
              <div className="pt-3">
                <button
                  type="button"
                  onClick={onOpenRecebido}
                  className="h-[24px] px-3 border border-[#2D4D1E] bg-gradient-to-b from-[#6FA94D] to-[#427627] text-white font-semibold cursor-pointer"
                >
                  Registrar Recebimento (POD)
                </button>
              </div>
            )}
          </fieldset>
        )}

        {subTab === 'anexos' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Anexos, DACTE &amp; Etiquetas</legend>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenDacte}
                className="h-[26px] px-3 border border-[#2D5580] bg-gradient-to-b from-[#4C8CC9] to-[#2B68A6] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                Visualizar DACTE / CT-e
              </button>
              <button
                type="button"
                onClick={onOpenLabels}
                className="h-[26px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-white to-[#CFE0F2] text-[#142840] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Barcode className="w-3.5 h-3.5" />
                Imprimir Etiquetas
              </button>
              {!terminal && (
                <label className="h-[26px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-white to-[#CFE0F2] text-[#142840] font-semibold inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Anexar Canhoto (Local)
                  <input type="file" accept="image/*" onChange={handleUploadCanhoto} className="hidden" />
                </label>
              )}
            </div>
            {canhotoUrl && (
              <div className="mt-3">
                <div className="text-[10px] font-bold text-[#142840] mb-1">Canhoto anexado ({minuta.comprovanteNome || 'imagem'}):</div>
                <img src={canhotoUrl} alt="Canhoto" className="max-h-48 border border-[#7F9DB9] bg-white" />
              </div>
            )}
          </fieldset>
        )}

        {subTab === 'historico' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Histórico / Linha do Tempo</legend>
            <div className="flex justify-end mb-1.5">
              <button
                type="button"
                onClick={() => void onRefreshEvents()}
                className="h-[22px] px-2.5 border border-[#7F9DB9] bg-gradient-to-b from-white to-[#CFE0F2] text-[#142840] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loadingEvents ? 'animate-spin' : ''}`} />
                Atualizar
              </button>
            </div>
            <div className="border border-[#7F9DB9] bg-white max-h-64 overflow-y-auto divide-y divide-[#E3ECF5]">
              {loadingEvents ? (
                <div className="p-4 text-center text-slate-600">Carregando eventos...</div>
              ) : eventos.length === 0 ? (
                <div className="p-4 text-center text-slate-600">Nenhum evento registrado ainda.</div>
              ) : (
                eventos.map((ev) => (
                  <div key={ev.id} className="px-2.5 py-1.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#142840]">
                        <span className="font-mono text-[#F26522] mr-1.5">{ev.codigo}</span>
                        {ev.titulo}
                      </div>
                      <div className="text-slate-700">
                        {[ev.local, ev.detalhe].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-slate-600 shrink-0">
                      {formatTimestampBR(ev.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </fieldset>
        )}

        {subTab === 'impostos' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Impostos &amp; Composição Tributária</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">Base de Cálculo</div>
                <div className="font-bold text-sm">{formatBRL(minuta.valorFrete)}</div>
              </div>
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">ICMS Estimado (12%)</div>
                <div className="font-bold text-sm">{formatBRL(icmsDestacado)}</div>
              </div>
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">Ad Valorem + GRIS</div>
                <div className="font-bold text-sm">{formatBRL(adValorem + gris)}</div>
              </div>
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">Pedágio</div>
                <div className="font-bold text-sm">{formatBRL(pedagio)}</div>
              </div>
            </div>
          </fieldset>
        )}

        {subTab === 'prazo' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Prazo / Previsão de Entrega</legend>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className={xpLabelCls}>Data prevista de entrega:</label>
                <input
                  type="date"
                  disabled={terminal}
                  value={prazoDraft}
                  onChange={(e) => setPrazoDraft(e.target.value)}
                  className={`${xpInputCls} w-44 font-mono`}
                />
              </div>
              {!terminal && (
                <button
                  type="button"
                  disabled={savingPatch}
                  onClick={() => void onSavePrazoObs({ previsaoEntrega: prazoDraft, observacoes: obsDraft })}
                  className="h-[22px] px-3 border border-[#2D4D1E] bg-gradient-to-b from-[#6FA94D] to-[#427627] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingPatch ? 'Salvando...' : 'Salvar Prazo'}
                </button>
              )}
            </div>
          </fieldset>
        )}

        {subTab === 'anterior' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Documento Anterior (Coleta de Origem)</legend>
            {linkedColeta ? (
              <div className="bg-white border border-[#9BB6D3] p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <span className="text-[10px] text-slate-600 block">Coleta:</span>
                  <span className="font-mono font-bold text-[#1565C0]">{linkedColeta.numero}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-600 block">Data:</span>
                  <span className="font-mono">{formatDateBR(linkedColeta.dataColeta)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-600 block">Solicitante:</span>
                  <span className="font-semibold">{linkedColeta.solicitante}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-600 block">Volumes / Peso:</span>
                  <span className="font-mono">{linkedColeta.volumes} vol · {formatKg(linkedColeta.pesoKg)}</span>
                </div>
              </div>
            ) : (
              <div className="text-slate-600 p-2">
                Nenhum pedido de coleta (#382) vinculado diretamente a este documento.
              </div>
            )}
          </fieldset>
        )}

        {subTab === 'observacoes' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Observações do Documento</legend>
            <textarea
              rows={5}
              maxLength={500}
              disabled={terminal}
              value={obsDraft}
              onChange={(e) => setObsDraft(e.target.value)}
              className={xpTextareaCls}
              placeholder="Instruções de entrega, referências ou observações gerais..."
            />
            {!terminal && (
              <div className="flex justify-between items-center pt-2">
                <span className="font-mono text-[10px] text-slate-600">{obsDraft.length} / 500</span>
                <button
                  type="button"
                  disabled={savingPatch}
                  onClick={() => void onSavePrazoObs({ previsaoEntrega: prazoDraft, observacoes: obsDraft })}
                  className="h-[22px] px-3 border border-[#2D4D1E] bg-gradient-to-b from-[#6FA94D] to-[#427627] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingPatch ? 'Salvando...' : 'Salvar Observações'}
                </button>
              </div>
            )}
          </fieldset>
        )}

        {subTab === 'cubagem' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Peso, Volumes &amp; Cubagem</legend>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">Volumes</div>
                <div className="font-bold text-sm">{minuta.volumes}</div>
              </div>
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">Peso Real</div>
                <div className="font-bold text-sm">{formatKg(minuta.pesoKg)}</div>
              </div>
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">Cubagem</div>
                <div className="font-bold text-sm">{minuta.cubagemM3} m³</div>
              </div>
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">Peso Taxado</div>
                <div className="font-bold text-sm text-[#1565C0]">{formatKg(minuta.pesoTaxado)}</div>
              </div>
              <div className="bg-white border border-[#9BB6D3] p-2">
                <div className="font-sans text-[10px] text-slate-600">Densidade</div>
                <div className="font-bold text-sm">{densRatio.toFixed(1)} kg/m³</div>
              </div>
            </div>
          </fieldset>
        )}

        {subTab === 'nfe' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Notas Fiscais Vinculadas</legend>
            <div className="border border-[#7F9DB9] bg-white">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-[#E8F1FA] border-b border-[#9BB6D3]">
                  <tr>
                    <th className="py-1 px-2 border-r border-[#C4D4E5]">Chave / Número NF-e</th>
                    <th className="py-1 px-2 border-r border-[#C4D4E5]">Nº Extraído</th>
                    <th className="py-1 px-2 border-r border-[#C4D4E5] text-right">Valor Nota</th>
                    <th className="py-1 px-2 text-center">Copiar</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-1.5 px-2 font-mono border-r border-[#E3ECF5]">{minuta.numeroNfe || '—'}</td>
                    <td className="py-1.5 px-2 font-mono border-r border-[#E3ECF5]">
                      {parsedNfe?.isChave44 ? parsedNfe.numeroNfe : minuta.numeroNfe}
                    </td>
                    <td className="py-1.5 px-2 font-mono text-right border-r border-[#E3ECF5]">
                      {formatBRL(minuta.valorNota)}
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => void copyField('Chave NF-e', minuta.numeroNfe)}
                        className="inline-flex items-center gap-1 text-[#1565C0] font-semibold hover:underline cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Copiar
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </fieldset>
        )}

        {subTab === 'servicos' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Serviços &amp; Modalidade</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className={xpLabelCls}>Modal:</label>
                <input readOnly value={minuta.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'} className={xpReadonlyCls} />
              </div>
              <div>
                <label className={xpLabelCls}>Tipo Frete:</label>
                <input readOnly value={minuta.tipoFrete} className={xpReadonlyCls} />
              </div>
              <div>
                <label className={xpLabelCls}>Cia Aérea:</label>
                <input readOnly value={minuta.companhiaAerea || '—'} className={xpReadonlyCls} />
              </div>
              <div>
                <label className={xpLabelCls}>AWB:</label>
                <input readOnly value={minuta.awb || '—'} className={`${xpReadonlyCls} font-mono`} />
              </div>
            </div>
          </fieldset>
        )}

        {subTab === 'carregamento' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Carregamento | Descarregamento (Viagens / Manifestos)</legend>
            {linkedManifestos.length === 0 ? (
              <div className="text-slate-600 p-2">
                Este documento ainda não está embarcado em nenhum manifesto/viagem (#129/#131).
              </div>
            ) : (
              <div className="border border-[#7F9DB9] bg-white divide-y divide-[#E3ECF5]">
                {linkedManifestos.map((m) => (
                  <div key={m.id} className="p-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#1565C0] mr-2">{m.numero}</span>
                      <span className="font-semibold">{m.origem} → {m.destino}</span>
                      <div className="text-[10px] text-slate-600">
                        Motorista: {m.motoristaNome} · Placa: {m.veiculoPlaca} · Saída: {formatDateBR(m.dataSaida)}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] bg-[#E8F1FA] border border-[#9BB6D3] px-2 py-0.5">
                      {m.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </fieldset>
        )}

        {subTab === 'ocorrencias' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>
              Ocorrências do Documento ({linkedOccs.length})
            </legend>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-[#142840]">
                  Ativas:{' '}
                  <strong className="text-[#C2410C]">
                    {linkedOccs.filter((o) => isOcorrenciaAtiva(o.status)).length}
                  </strong>
                  {' · '}Resolvidas:{' '}
                  <strong className="text-emerald-700">
                    {linkedOccs.filter((o) => o.status === 'resolvida').length}
                  </strong>
                  {' · '}Estornadas:{' '}
                  <strong className="text-slate-600">
                    {linkedOccs.filter((o) => o.status === 'estornada').length}
                  </strong>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!canEditDelivered && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-900 bg-amber-50 border border-amber-300 px-2 py-0.5">
                      <Lock className="w-3 h-3" />
                      Correção/estorno restrito a Admin / Gerência
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isCanceled || (isDelivered && !canEditDelivered)}
                    onClick={onOpenOcorrencia}
                    className="h-[24px] px-2.5 border border-[#8C5B00] bg-gradient-to-b from-[#F5C343] to-[#D9940E] text-[#1E1400] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    <Plus className="w-3 h-3" />
                    Nova Ocorrência
                  </button>
                </div>
              </div>

              {linkedOccs.length === 0 ? (
                <div className="p-4 bg-white border border-[#9BB6D3] text-center text-slate-600">
                  <AlertTriangle className="w-4 h-4 mx-auto mb-1 text-slate-400" />
                  Nenhuma ocorrência registrada para este documento.
                </div>
              ) : (
                <div className="border border-[#7F9DB9] bg-white overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-gradient-to-b from-[#F2F6FB] to-[#D5E3F2] border-b border-[#9BB6D3] text-[#142840]">
                      <tr>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Código / Motivo</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Descrição / Auditoria</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Responsável</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold whitespace-nowrap">Data</th>
                        <th className="py-1 px-2 border-r border-[#C4D4E5] font-semibold">Status</th>
                        <th className="py-1 px-2 font-semibold text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3ECF5]">
                      {linkedOccs.map((o) => {
                        const isEstornada = o.status === 'estornada';
                        const isDriver = isDriverOccurrence(o);
                        const stMeta = OCORRENCIA_STATUS_META[o.status];
                        return (
                          <tr key={o.id} className={isEstornada ? 'bg-slate-50 text-slate-500' : 'hover:bg-[#F3F8FD]'}>
                            <td className="py-1.5 px-2 border-r border-[#DCE6F1] whitespace-nowrap align-top">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="font-mono font-bold text-[#C2410C]">{o.codigo}</span>
                                <span className={isEstornada ? 'line-through text-slate-500 font-medium' : 'font-semibold text-[#142840]'}>
                                  {o.motivo}
                                </span>
                                {isDriver && (
                                  <span className="px-1 py-0.5 text-[9px] font-bold bg-orange-50 text-[#C2410C] border border-orange-300">
                                    App Motorista
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-1.5 px-2 border-r border-[#DCE6F1] max-w-[320px] align-top">
                              <div className={isEstornada ? 'line-through text-slate-400' : 'text-slate-700'}>
                                {o.descricao}
                              </div>
                              {isEstornada ? (
                                <div className="text-[10px] text-[#9A3412] mt-0.5">
                                  Estornada{o.estornadaPor ? ` por ${o.estornadaPor}` : ''}
                                  {o.estornadaEm ? ` em ${new Date(o.estornadaEm).toLocaleString('pt-BR')}` : ''}
                                  {o.estornadaMotivo ? ` — ${o.estornadaMotivo}` : ''}
                                </div>
                              ) : (
                                o.resolucao && (
                                  <div className="text-[10px] text-emerald-700 mt-0.5">
                                    Solução: {o.resolucao}
                                  </div>
                                )
                              )}
                            </td>
                            <td className="py-1.5 px-2 border-r border-[#DCE6F1] whitespace-nowrap align-top">
                              {o.responsavel || '—'}
                            </td>
                            <td className="py-1.5 px-2 border-r border-[#DCE6F1] font-mono text-[10px] whitespace-nowrap align-top">
                              {formatTimestampBR(o.createdAt)}
                            </td>
                            <td className="py-1.5 px-2 border-r border-[#DCE6F1] whitespace-nowrap align-top">
                              <span className={`font-bold ${stMeta.colorClass}`}>{stMeta.label}</span>
                            </td>
                            <td className="py-1.5 px-2 text-right whitespace-nowrap align-top">
                              {!isEstornada ? (
                                <div className="inline-flex items-center gap-1">
                                  {isOcorrenciaAtiva(o.status) && onResolverOcorrencia && (
                                    <button
                                      type="button"
                                      onClick={() => onResolverOcorrencia(o)}
                                      className="h-[20px] px-1.5 text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      Resolver
                                    </button>
                                  )}
                                  {canEditDelivered ? (
                                    <>
                                      {onCorrigirOcorrencia && (
                                        <button
                                          type="button"
                                          onClick={() => onCorrigirOcorrencia(o)}
                                          className="h-[20px] px-1.5 text-[10px] font-semibold bg-blue-50 hover:bg-blue-100 text-[#1565C0] border border-blue-300 inline-flex items-center gap-0.5 cursor-pointer"
                                        >
                                          <Edit3 className="w-3 h-3" />
                                          Corrigir
                                        </button>
                                      )}
                                      {onEstornarOcorrencia && (
                                        <button
                                          type="button"
                                          onClick={() => onEstornarOcorrencia(o)}
                                          className="h-[20px] px-1.5 text-[10px] font-semibold bg-orange-50 hover:bg-orange-100 text-[#C2410C] border border-orange-300 inline-flex items-center gap-0.5 cursor-pointer"
                                        >
                                          <RotateCcw className="w-3 h-3" />
                                          Estornar
                                        </button>
                                      )}
                                    </>
                                  ) : (
                                    <span
                                      title="Somente Admin / Gerência / Proprietário pode corrigir ou estornar"
                                      className="inline-flex items-center text-slate-400 px-1"
                                    >
                                      <Lock className="w-3 h-3" />
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">Auditada</span>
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
          </fieldset>
        )}

        {subTab === 'adicionais' && (
          <fieldset className={xpGroupBoxCls}>
            <legend className={xpLegendCls}>Dados Adicionais &amp; Ações do Registro</legend>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-[#142840]">
                <div>Status: <strong>{MINUTA_STATUS_META[minuta.status].label}</strong></div>
                <div>Ocorrências abertas: <strong>{linkedOccs.filter((o) => isOcorrenciaAtiva(o.status)).length}</strong></div>
                <div>ID interno: <span className="font-mono">{minuta.id}</span></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab('ocorrencias')}
                  className="h-[24px] px-3 border border-[#8C5B00] bg-gradient-to-b from-[#F5C343] to-[#D9940E] text-[#1E1400] font-semibold cursor-pointer"
                >
                  Ocorrências ({linkedOccs.length})
                </button>
                {minuta.status === 'emitida' && (
                  <button
                    type="button"
                    onClick={onDeleteMinuta}
                    className="h-[24px] px-3 border border-[#8C1D18] bg-gradient-to-b from-[#E56258] to-[#B91C1C] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Excluir Minuta
                  </button>
                )}
              </div>
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}
