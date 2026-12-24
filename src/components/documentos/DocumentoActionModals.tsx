import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Lock,
  RotateCcw,
  Shield,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { Minuta, Ocorrencia, Workspace } from '../../lib/types';
import {
  OCORRENCIA_CODIGOS,
  OCORRENCIA_STATUS_META,
  formatBRL,
  formatDateBR,
  formatTimestampBR,
  isOcorrenciaAtiva,
  todayISO,
} from '../../lib/tmsUtils';
import { isDriverOccurrence } from '../EstornoOcorrenciaModal';
import {
  xpInputCls,
  xpLabelCls,
  xpSelectCls,
  xpTextareaCls,
} from '../coletas/coletaDesktopHelpers';

function DocDialogFrame({
  open,
  title,
  onClose,
  maxWidth = 'max-w-md',
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[130] bg-slate-900/45 flex items-center justify-center p-3">
      <div className={`w-full ${maxWidth} bg-[#DCE8F5] border-2 border-[#4B75A3] shadow-2xl rounded-[3px] overflow-hidden`}>
        <div className="h-7 px-2.5 bg-gradient-to-b from-[#98C0E6] to-[#6B9CD0] border-b border-[#4B75A3] flex items-center justify-between text-[#0F2440] text-xs font-bold">
          <span>{title}</span>
          <button
            type="button"
            onClick={onClose}
            className="w-5 h-4 bg-gradient-to-b from-[#E89186] to-[#C84B3D] text-white rounded-[2px] flex items-center justify-center cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
        <div className="p-3">{children}</div>
      </div>
    </div>
  );
}

export function RecebidoPodModal({
  open,
  minuta,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  minuta: Minuta | null;
  busy: boolean;
  onConfirm: (payload: {
    recebedorNome: string;
    recebedorDoc: string;
    dataEntrega: string;
    local: string;
    detalhe: string;
    comprovanteNome: string;
    comprovanteDataUrl: string | null;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const [nome, setNome] = useState('');
  const [docNum, setDocNum] = useState('');
  const [dataEnt, setDataEnt] = useState(todayISO());
  const [local, setLocal] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [compNome, setCompNome] = useState('');
  const [compUrl, setCompUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (minuta) {
      setNome(minuta.recebedorNome || '');
      setDocNum(minuta.recebedorDoc || '');
      setDataEnt(minuta.dataEntrega || todayISO());
      setLocal(minuta.destino || '');
      setDetalhe('');
      setCompNome(minuta.comprovanteNome || '');
      setCompUrl(null);
      setErr(null);
    }
  }, [minuta]);

  if (!minuta) return null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      setErr('Escolha uma imagem menor que 1,2 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCompUrl(typeof reader.result === 'string' ? reader.result : null);
      setCompNome(file.name.slice(0, 120));
      setErr(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <DocDialogFrame
      open={open}
      title={`Baixa / Recebido (POD) — ${minuta.numero}`}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-2.5 text-[11px]">
        <div className="bg-white border border-[#9BB6D3] p-2">
          <div className="font-bold text-[#142840]">{minuta.destinatario}</div>
          <div className="text-slate-700">{minuta.origem} → {minuta.destino} · Valor: {formatBRL(minuta.valorFrete)}</div>
        </div>
        {err && (
          <div className="bg-red-50 border border-red-400 text-red-800 px-2 py-1 font-semibold">
            {err}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className={xpLabelCls}>Recebido por: <span className="text-red-700 font-bold">*</span></label>
            <input
              type="text"
              maxLength={120}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome completo do recebedor"
              className={xpInputCls}
            />
          </div>
          <div>
            <label className={xpLabelCls}>RG / CPF:</label>
            <input
              type="text"
              maxLength={30}
              value={docNum}
              onChange={(e) => setDocNum(e.target.value)}
              placeholder="Documento"
              className={`${xpInputCls} font-mono`}
            />
          </div>
          <div>
            <label className={xpLabelCls}>Data de Entrega:</label>
            <input
              type="date"
              value={dataEnt}
              onChange={(e) => setDataEnt(e.target.value)}
              className={`${xpInputCls} font-mono`}
            />
          </div>
          <div>
            <label className={xpLabelCls}>Local / Unidade:</label>
            <input
              type="text"
              maxLength={90}
              value={local}
              onChange={(e) => setLocal(e.target.value)}
              className={xpInputCls}
            />
          </div>
        </div>
        <div>
          <label className={xpLabelCls}>Observações da entrega:</label>
          <input
            type="text"
            maxLength={200}
            value={detalhe}
            onChange={(e) => setDetalhe(e.target.value)}
            placeholder="Ex.: Entregue sem avarias"
            className={xpInputCls}
          />
        </div>
        <div>
          <label className="inline-flex items-center gap-1.5 text-[#1565C0] font-semibold hover:underline cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            {compNome ? `Canhoto: ${compNome}` : 'Anexar foto do canhoto assinado (opcional)'}
            <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
          </label>
          {compUrl && (
            <img
              src={compUrl}
              alt="Prévia do canhoto"
              className="mt-1.5 max-h-28 border border-[#9BB6D3] bg-white"
            />
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#B0C6DF]">
          <button
            type="button"
            onClick={onClose}
            className="h-[24px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!nome.trim()) {
                setErr('Informe o nome de quem recebeu a mercadoria.');
                return;
              }
              void onConfirm({
                recebedorNome: nome.trim(),
                recebedorDoc: docNum.trim(),
                dataEntrega: dataEnt || todayISO(),
                local: local.trim() || minuta.destino,
                detalhe: detalhe.trim(),
                comprovanteNome: compNome.trim(),
                comprovanteDataUrl: compUrl,
              });
            }}
            className="h-[24px] px-3 border border-[#2D4D1E] bg-gradient-to-b from-[#6FA94D] to-[#427627] text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {busy ? 'Gravando...' : 'Confirmar Recebido'}
          </button>
        </div>
      </div>
    </DocDialogFrame>
  );
}

export function CancelarDocModal({
  open,
  minuta,
  busy,
  lockReason,
  onConfirm,
  onClose,
}: {
  open: boolean;
  minuta: Minuta | null;
  busy: boolean;
  lockReason?: string;
  onConfirm: (motivo: string) => Promise<void>;
  onClose: () => void;
}) {
  const [motivo, setMotivo] = useState('');

  useEffect(() => {
    setMotivo('');
  }, [minuta, open]);

  if (!minuta) return null;

  const isLocked = Boolean(lockReason);

  return (
    <DocDialogFrame
      open={open}
      title={`Cancelar Documento — ${minuta.numero}`}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <div className="space-y-2.5 text-[11px]">
        {isLocked ? (
          <div className="p-2.5 rounded-[2px] border border-amber-400 bg-amber-50 text-amber-950 font-semibold">
            {lockReason}
          </div>
        ) : (
          <>
            <p className="text-[#142840]">
              Atenção: o cancelamento de <strong>{minuta.numero}</strong> é definitivo. Deseja prosseguir?
            </p>
            <div>
              <label className={xpLabelCls}>Motivo do cancelamento:</label>
              <textarea
                rows={3}
                maxLength={250}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Descreva o motivo (ex.: erro de emissão, pedido cancelado pelo cliente)..."
                className={xpTextareaCls}
              />
            </div>
          </>
        )}
        <div className="flex justify-end gap-2 pt-2 border-t border-[#B0C6DF]">
          <button
            type="button"
            onClick={onClose}
            className="h-[24px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
          >
            Voltar
          </button>
          <button
            type="button"
            disabled={busy || isLocked}
            onClick={() => {
              if (isLocked) return;
              void onConfirm(motivo.trim() || 'Cancelado pelo operador');
            }}
            className="h-[24px] px-3 border border-[#8C1D18] bg-gradient-to-b from-[#E56258] to-[#B91C1C] text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <XCircle className="w-3.5 h-3.5" />
            {busy ? 'Cancelando...' : 'Confirmar Cancelamento'}
          </button>
        </div>
      </div>
    </DocDialogFrame>
  );
}

export function OcorrenciaDocModal({
  open,
  minuta,
  ocorrencias,
  busy,
  canEditDelivered = false,
  onCreateOcorrencia,
  onResolverOcorrencia,
  onCorrigirOcorrencia,
  onEstornarOcorrencia,
  onOpenFullScreen,
  onClose,
}: {
  open: boolean;
  minuta: Minuta | null;
  ocorrencias: Ocorrencia[];
  busy: boolean;
  canEditDelivered?: boolean;
  onCreateOcorrencia: (codigo: string, motivo: string, descricao: string) => Promise<void>;
  onResolverOcorrencia?: (oc: Ocorrencia) => void;
  onCorrigirOcorrencia?: (oc: Ocorrencia) => void;
  onEstornarOcorrencia?: (oc: Ocorrencia) => void;
  onOpenFullScreen: () => void;
  onClose: () => void;
}) {
  const [codigo, setCodigo] = useState<string>(OCORRENCIA_CODIGOS[0]?.codigo ?? '01');
  const [descricao, setDescricao] = useState('');
  const [unlockDelivered, setUnlockDelivered] = useState(false);

  useEffect(() => {
    setDescricao('');
    setUnlockDelivered(false);
  }, [minuta, open]);

  if (!minuta) return null;

  const related = ocorrencias.filter((o) => o.minutaId === minuta.id);
  const selectedOpt = OCORRENCIA_CODIGOS.find((o) => o.codigo === codigo);
  const isDelivered = minuta.status === 'entregue';
  const isCanceled = minuta.status === 'cancelada';
  const terminal = isCanceled || (isDelivered && !(canEditDelivered && unlockDelivered));

  return (
    <DocDialogFrame
      open={open}
      title={`Ocorrências — ${minuta.numero}`}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3 text-[11px]">
        <div className="border border-[#9BB6D3] bg-white max-h-56 overflow-y-auto divide-y divide-[#E3ECF5]">
          {related.length === 0 ? (
            <div className="p-3 text-center text-slate-600">
              Nenhuma ocorrência registrada para este documento.
            </div>
          ) : (
            related.map((o) => {
              const isEstornada = o.status === 'estornada';
              const isDriver = isDriverOccurrence(o);
              const stMeta = OCORRENCIA_STATUS_META[o.status];
              return (
                <div
                  key={o.id}
                  className={`p-2 flex flex-col gap-1.5 ${isEstornada ? 'bg-slate-50/90 text-slate-500' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#142840]">
                        <span className="font-mono text-[#C2410C]">{o.codigo}</span>
                        <span className={isEstornada ? 'line-through text-slate-500' : ''}>
                          {o.motivo}
                        </span>
                        {isDriver && (
                          <span className="px-1.5 py-0.5 text-[9px] font-bold bg-orange-50 text-[#C2410C] border border-orange-300">
                            App Motorista
                          </span>
                        )}
                        <span className={`text-[10px] font-bold ${stMeta.colorClass}`}>
                          ({stMeta.label})
                        </span>
                      </div>
                      <div className={`text-slate-700 ${isEstornada ? 'line-through text-slate-400' : ''}`}>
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
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {formatTimestampBR(o.createdAt)}
                    </span>
                  </div>

                  {!isEstornada && (onResolverOcorrencia || onCorrigirOcorrencia || onEstornarOcorrencia) && (
                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-[#EEF2F6]">
                      {isOcorrenciaAtiva(o.status) && onResolverOcorrencia && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onResolverOcorrencia(o)}
                          className="h-[20px] px-2 text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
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
                              disabled={busy}
                              onClick={() => onCorrigirOcorrencia(o)}
                              className="h-[20px] px-2 text-[10px] font-semibold bg-blue-50 hover:bg-blue-100 text-[#1565C0] border border-blue-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Edit3 className="w-3 h-3" />
                              Corrigir
                            </button>
                          )}
                          {onEstornarOcorrencia && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onEstornarOcorrencia(o)}
                              className="h-[20px] px-2 text-[10px] font-semibold bg-orange-50 hover:bg-orange-100 text-[#C2410C] border border-orange-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Estornar
                            </button>
                          )}
                        </>
                      ) : (
                        <span
                          title="Estorno e correção permitidos apenas para Admin / Gerência / Proprietário"
                          className="inline-flex items-center gap-1 text-[10px] text-slate-400"
                        >
                          <Lock className="w-3 h-3" />
                          Estorno restrito
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {isDelivered && (
          <div className="px-2.5 py-2 border border-amber-400 bg-amber-50 text-amber-950 rounded-sm flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Documento entregue — protegido.</strong>{' '}
              {canEditDelivered
                ? 'Somente a equipe autorizada (Admin / Gerência) pode registrar ocorrência administrativa.'
                : 'Somente equipe autorizada (Admin / Gerência) pode alterar este documento.'}
            </span>
            {canEditDelivered && !unlockDelivered && (
              <button
                type="button"
                onClick={() => setUnlockDelivered(true)}
                className="px-2 py-0.5 bg-amber-700 hover:bg-amber-800 text-white font-bold text-[10px] rounded-sm cursor-pointer"
              >
                Liberar edição (Equipe Autorizada)
              </button>
            )}
          </div>
        )}

        {!terminal && (
          <div className="space-y-2 border-t border-[#B0C6DF] pt-2">
            <div className="font-bold text-[#142840] flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              {isDelivered ? 'Registrar Ocorrência Administrativa (Entregue)' : 'Registrar Nova Ocorrência'}
            </div>
            <div>
              <label className={xpLabelCls}>Motivo (Código):</label>
              <select
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                className={xpSelectCls}
              >
                {OCORRENCIA_CODIGOS.map((opt) => (
                  <option key={opt.codigo} value={opt.codigo}>
                    {opt.codigo} — {opt.motivo}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={xpLabelCls}>Descrição / Detalhe:</label>
              <textarea
                rows={2}
                maxLength={400}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Descreva o ocorrido..."
                className={xpTextareaCls}
              />
            </div>
          </div>
        )}

        <div className="flex justify-between gap-2 pt-2 border-t border-[#B0C6DF]">
          <button
            type="button"
            onClick={onOpenFullScreen}
            className="h-[24px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#1565C0] font-semibold cursor-pointer"
          >
            Abrir Tela #510
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-[24px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
            >
              Fechar
            </button>
            {!terminal && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onCreateOcorrencia(
                    codigo,
                    selectedOpt?.motivo || 'Ocorrência operacional',
                    descricao.trim() || selectedOpt?.motivo || 'Ocorrência registrada em Consultar Documentos.',
                  )
                }
                className="h-[24px] px-3 border border-[#8C5B00] bg-gradient-to-b from-[#F5C343] to-[#D9940E] text-[#1E1400] font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Gravando...' : 'Gravar Ocorrência'}
              </button>
            )}
          </div>
        </div>
      </div>
    </DocDialogFrame>
  );
}

export function SegurosDocModal({
  open,
  workspace,
  docs,
  onClose,
}: {
  open: boolean;
  workspace: Workspace | null;
  docs: Minuta[];
  onClose: () => void;
}) {
  const totalCarga = docs.reduce((s, d) => s + (d.valorNota || 0), 0);
  const totalGris = docs.reduce((s, d) => s + (d.gris || 0), 0);
  const totalAdValorem = docs.reduce((s, d) => s + (d.adValorem || 0), 0);

  return (
    <DocDialogFrame
      open={open}
      title="Resumo de Seguros & Averbação"
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <div className="space-y-2.5 text-[11px]">
        <div className="bg-white border border-[#9BB6D3] p-2.5 space-y-1.5">
          <div className="font-bold text-[#142840] flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#1565C0]" />
            Apólice Padrão da Transportadora
          </div>
          <div>
            Seguradora: <strong>{workspace?.seguradoraPadrao || 'Não configurada (#900)'}</strong>
          </div>
          <div>
            Nº Apólice: <strong className="font-mono">{workspace?.apolicePadrao || '—'}</strong>
          </div>
        </div>
        <div className="bg-white border border-[#9BB6D3] p-2.5 space-y-1 font-mono">
          <div className="flex justify-between">
            <span className="font-sans">Documentos considerados:</span>
            <strong>{docs.length}</strong>
          </div>
          <div className="flex justify-between">
            <span className="font-sans">Valor total da mercadoria:</span>
            <strong>{formatBRL(totalCarga)}</strong>
          </div>
          <div className="flex justify-between">
            <span className="font-sans">Total Ad Valorem:</span>
            <strong>{formatBRL(totalAdValorem)}</strong>
          </div>
          <div className="flex justify-between">
            <span className="font-sans">Total GRIS:</span>
            <strong>{formatBRL(totalGris)}</strong>
          </div>
          {docs.length === 1 && (
            <div className="flex justify-between border-t border-[#E3ECF5] pt-1">
              <span className="font-sans">Previsão entrega:</span>
              <strong>{formatDateBR(docs[0].previsaoEntrega)}</strong>
            </div>
          )}
        </div>
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-[24px] px-4 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </DocDialogFrame>
  );
}
