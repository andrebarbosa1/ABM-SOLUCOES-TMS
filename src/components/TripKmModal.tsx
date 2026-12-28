import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Fuel,
  Gauge,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { Manifesto, Vehicle } from '../lib/types';
import { formatBRL } from '../lib/tmsUtils';
import { btnPrimaryCls, btnSecondaryCls, Field, inputCls, ModalShell } from './UiPrimitives';

export interface TripPendingDocItem {
  id: string;
  numero: string;
  destinatario: string;
  stageLabel: string;
}

export interface TripFinancialPreview {
  receitaFrete: number;
  freteTerceiroInicial: number;
  combustivelPlaca: number;
  abastecimentosCount: number;
  alreadyPosted: boolean;
}

export interface TripKmConfirmOptions {
  justificativaPendencia?: string;
  lancarFinanceiro?: boolean;
  freteTerceiro?: number;
  pedagioAdiantamento?: number;
  obsAcerto?: string;
}

export interface TripKmModalProps {
  open: boolean;
  mode: 'iniciar' | 'finalizar';
  manifesto: Pick<
    Manifesto,
    'numero' | 'veiculoPlaca' | 'motoristaNome' | 'origem' | 'destino' | 'kmSaida'
  > | null;
  vehicle?: Vehicle | null;
  busy?: boolean;
  pendingDocs?: TripPendingDocItem[];
  financialSummary?: TripFinancialPreview | null;
  onClose: () => void;
  onConfirm: (km: number, options?: TripKmConfirmOptions) => void | Promise<void>;
}

function formatKmNumber(val?: number): string {
  if (!Number.isFinite(val) || !val) return '0';
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(val);
}

export function TripKmModal({
  open,
  mode,
  manifesto,
  vehicle,
  busy = false,
  pendingDocs = [],
  financialSummary = null,
  onClose,
  onConfirm,
}: TripKmModalProps) {
  const [kmInput, setKmInput] = useState('');
  const [error, setError] = useState('');
  const [confirmPending, setConfirmPending] = useState(false);
  const [justificativa, setJustificativa] = useState('');
  const [lancarFinanceiro, setLancarFinanceiro] = useState(true);
  const [freteTerceiroInput, setFreteTerceiroInput] = useState('0');
  const [pedagioInput, setPedagioInput] = useState('0');
  const [obsAcerto, setObsAcerto] = useState('');

  useEffect(() => {
    if (!open) return;
    setKmInput('');
    setError('');
    setConfirmPending(false);
    setJustificativa('');
    const ftInit = financialSummary?.freteTerceiroInicial ?? 0;
    setFreteTerceiroInput(ftInit > 0 ? String(ftInit) : '');
    setPedagioInput('');
    setObsAcerto('');
    setLancarFinanceiro(Boolean(financialSummary && !financialSummary.alreadyPosted));
  }, [open, mode, manifesto?.numero, financialSummary?.freteTerceiroInicial, financialSummary?.alreadyPosted]);

  if (!open || !manifesto) return null;

  const isStart = mode === 'iniciar';
  const hasPendingDocs = !isStart && pendingDocs.length > 0;
  const numericKm = kmInput.trim() ? Number(kmInput.trim().replace(',', '.')) : NaN;
  const kmSaidaRef = manifesto.kmSaida && manifesto.kmSaida > 0 ? manifesto.kmSaida : null;
  const distPreview =
    !isStart && kmSaidaRef && Number.isFinite(numericKm) && numericKm >= kmSaidaRef
      ? numericKm - kmSaidaRef
      : null;

  const freteTerceiroNum = Math.max(0, Number(freteTerceiroInput.replace(',', '.')) || 0);
  const pedagioNum = Math.max(0, Number(pedagioInput.replace(',', '.')) || 0);
  const receita = financialSummary?.receitaFrete ?? 0;
  const combustivel = financialSummary?.combustivelPlaca ?? 0;
  const lucroLiquido = receita - freteTerceiroNum - pedagioNum - combustivel;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = kmInput.trim();
    if (!raw) {
      setError(
        isStart
          ? 'Informe o KM atual do veículo para iniciar a viagem.'
          : 'Informe o KM de chegada do veículo para finalizar a viagem.',
      );
      return;
    }

    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 9_999_999) {
      setError('Digite um valor de odômetro (KM) válido e maior que zero.');
      return;
    }

    if (!isStart && kmSaidaRef && parsed < kmSaidaRef) {
      setError(
        `O KM de chegada (${formatKmNumber(parsed)} km) não pode ser menor que o KM de saída (${formatKmNumber(kmSaidaRef)} km).`,
      );
      return;
    }

    if (hasPendingDocs) {
      if (!confirmPending) {
        setError(
          `Há ${pendingDocs.length} documento(s) pendente(s) de recebimento. Marque a confirmação para finalizar mesmo assim.`,
        );
        return;
      }
      if (justificativa.trim().length < 5) {
        setError('Informe uma justificativa (mínimo 5 caracteres) para finalizar com pendência de recebimento.');
        return;
      }
    }

    setError('');
    await onConfirm(Number(parsed.toFixed(1)), {
      justificativaPendencia: hasPendingDocs ? justificativa.trim() : undefined,
      lancarFinanceiro:
        !isStart &&
        Boolean(financialSummary && !financialSummary.alreadyPosted && lancarFinanceiro) &&
        (freteTerceiroNum > 0 || pedagioNum > 0),
      freteTerceiro: freteTerceiroNum,
      pedagioAdiantamento: pedagioNum,
      obsAcerto: obsAcerto.trim() || undefined,
    });
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidth={!isStart ? 'max-w-xl' : 'max-w-md'}
      title={
        isStart
          ? `Iniciar Viagem — ${manifesto.numero}`
          : `Finalizar Viagem — ${manifesto.numero}`
      }
      subtitle={
        isStart
          ? 'Obrigatório informar o KM atual (saída) do veículo'
          : 'Informe o KM de chegada, confira recebimentos e o acerto financeiro'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-700 font-medium">Veículo / Placa:</span>
            <span className="font-mono font-bold text-[#111827]">{manifesto.veiculoPlaca}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-700 font-medium">Motorista:</span>
            <span className="font-semibold text-[#111827] truncate">{manifesto.motoristaNome}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-700 font-medium">Trecho:</span>
            <span className="font-medium text-[#111827] truncate">
              {manifesto.origem} → {manifesto.destino}
            </span>
          </div>
          {vehicle && vehicle.kmAtual > 0 && (
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E2E8F0]">
              <span className="text-slate-700 font-medium">Último KM cadastrado:</span>
              <span className="font-mono font-bold text-[#1565C0]">
                {formatKmNumber(vehicle.kmAtual)} km
              </span>
            </div>
          )}
          {!isStart && kmSaidaRef && (
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E2E8F0]">
              <span className="text-slate-700 font-medium">KM de saída registrado:</span>
              <span className="font-mono font-bold text-[#F26522]">
                {formatKmNumber(kmSaidaRef)} km
              </span>
            </div>
          )}
        </div>

        <Field
          label={isStart ? 'KM Atual / Saída do Veículo' : 'KM de Chegada do Veículo'}
          required
          hint={
            isStart
              ? 'Este registro atualiza o odômetro do veículo e libera o início da viagem.'
              : 'Este registro atualiza o odômetro do veículo e encerra a viagem.'
          }
        >
          <div className="relative">
            <Gauge className="w-4 h-4 text-[#F26522] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="number"
              autoFocus
              required
              min={isStart ? 1 : kmSaidaRef ?? 1}
              step="0.1"
              max={9999999}
              value={kmInput}
              onChange={(e) => {
                setKmInput(e.target.value);
                if (error) setError('');
              }}
              placeholder={
                isStart
                  ? vehicle?.kmAtual
                    ? `Ex.: ${vehicle.kmAtual}`
                    : 'Ex.: 125400'
                  : kmSaidaRef
                    ? `Mínimo: ${kmSaidaRef}`
                    : 'Ex.: 125820'
              }
              className={`${inputCls} pl-9 py-2 text-base font-mono font-bold`}
            />
          </div>
        </Field>

        {distPreview !== null && (
          <div className="px-3 py-1.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold flex items-center justify-between">
            <span>Distância percorrida nesta viagem:</span>
            <span className="font-mono font-bold">{formatKmNumber(distPreview)} km</span>
          </div>
        )}

        {/* Trava / Aviso de Recebimento Pendente */}
        {hasPendingDocs && (
          <div className="rounded border border-amber-400 bg-amber-50 p-3 space-y-2 text-xs">
            <div className="flex items-start gap-2 text-amber-950">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  Atenção: {pendingDocs.length} documento(s) ainda sem confirmação de recebimento
                </div>
                <div className="text-[11px] text-amber-900 mt-0.5">
                  O ideal é receber todos os documentos antes de encerrar a viagem.
                </div>
              </div>
            </div>
            <div className="max-h-24 overflow-y-auto bg-white/80 border border-amber-200 rounded divide-y divide-amber-100 text-[11px]">
              {pendingDocs.slice(0, 8).map((doc) => (
                <div key={doc.id} className="px-2 py-1 flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#1565C0] shrink-0">{doc.numero}</span>
                  <span className="truncate text-slate-700 flex-1">{doc.destinatario}</span>
                  <span className="text-[10px] font-bold text-amber-800 shrink-0">{doc.stageLabel}</span>
                </div>
              ))}
              {pendingDocs.length > 8 && (
                <div className="px-2 py-1 text-center text-[10px] font-semibold text-amber-900">
                  +{pendingDocs.length - 8} outro(s) documento(s) pendente(s)
                </div>
              )}
            </div>
            <label className="flex items-start gap-2 cursor-pointer text-[11px] font-semibold text-amber-950 pt-1">
              <input
                type="checkbox"
                checked={confirmPending}
                onChange={(e) => {
                  setConfirmPending(e.target.checked);
                  if (error) setError('');
                }}
                className="accent-amber-600 mt-0.5"
              />
              <span>Confirmo finalizar a viagem mesmo com documento(s) pendente(s) de recebimento</span>
            </label>
            {confirmPending && (
              <input
                value={justificativa}
                onChange={(e) => {
                  setJustificativa(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Informe a justificativa (obrigatória)..."
                className={`${inputCls} bg-white border-amber-400`}
              />
            )}
          </div>
        )}

        {/* Acerto Financeiro Automático */}
        {!isStart && financialSummary && (
          <div className="rounded border border-[#94ACC7] bg-[#F4F7FA] p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0F2C4C] inline-flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-[#F26522]" />
                Acerto Financeiro da Viagem
              </span>
              {financialSummary.alreadyPosted && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  Já lançado no Financeiro
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="bg-white border border-[#CBD5E1] rounded px-2 py-1.5">
                <div className="text-[10px] font-semibold text-slate-600">Receita Frete</div>
                <div className="font-mono font-bold text-emerald-700 text-[11px]">
                  {formatBRL(receita)}
                </div>
              </div>
              <div className="bg-white border border-[#CBD5E1] rounded px-2 py-1.5">
                <div className="text-[10px] font-semibold text-slate-600 flex items-center gap-1">
                  <Fuel className="w-3 h-3 text-slate-500" />
                  Combustível
                </div>
                <div className="font-mono font-bold text-red-700 text-[11px]">
                  {formatBRL(combustivel)}
                </div>
                {financialSummary.abastecimentosCount > 0 && (
                  <div className="text-[9px] text-slate-500">
                    {financialSummary.abastecimentosCount} abast. da placa
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                  Frete Terceiro (R$)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={freteTerceiroInput}
                  onChange={(e) => setFreteTerceiroInput(e.target.value)}
                  disabled={financialSummary.alreadyPosted}
                  placeholder="0,00"
                  className={`${inputCls} font-mono text-right py-1`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                  Pedágio / Adiant. (R$)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={pedagioInput}
                  onChange={(e) => setPedagioInput(e.target.value)}
                  disabled={financialSummary.alreadyPosted}
                  placeholder="0,00"
                  className={`${inputCls} font-mono text-right py-1`}
                />
              </div>
            </div>

            <div
              className={`px-2.5 py-1.5 rounded border flex items-center justify-between text-xs font-bold ${
                lucroLiquido >= 0
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-red-50 border-red-300 text-red-900'
              }`}
            >
              <span>Lucro Líquido Estimado:</span>
              <span className="font-mono">{formatBRL(lucroLiquido)}</span>
            </div>

            {!financialSummary.alreadyPosted && (
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-[#0F2C4C]">
                  <input
                    type="checkbox"
                    checked={lancarFinanceiro}
                    onChange={(e) => setLancarFinanceiro(e.target.checked)}
                    className="accent-[#F26522]"
                  />
                  <span>
                    Lançar automaticamente no Financeiro (Contas a Pagar) ao finalizar
                  </span>
                </label>
                {lancarFinanceiro && (freteTerceiroNum > 0 || pedagioNum > 0) && (
                  <input
                    value={obsAcerto}
                    onChange={(e) => setObsAcerto(e.target.value)}
                    placeholder="Observação opcional do acerto financeiro..."
                    className={`${inputCls} bg-white py-1 text-[11px]`}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="px-3 py-2 rounded border border-red-300 bg-red-50 text-red-800 text-xs font-medium flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
          <button type="button" onClick={onClose} disabled={busy} className={btnSecondaryCls}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className={
              isStart
                ? btnPrimaryCls
                : 'inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer disabled:opacity-50'
            }
          >
            {isStart ? (
              <>
                <Truck className="w-3.5 h-3.5" />
                {busy ? 'Iniciando...' : 'Confirmar KM e Iniciar'}
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                {busy ? 'Finalizando...' : 'Confirmar KM e Finalizar'}
              </>
            )}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
