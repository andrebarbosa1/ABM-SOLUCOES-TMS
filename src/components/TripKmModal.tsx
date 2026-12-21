import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Gauge, Truck } from 'lucide-react';
import { Manifesto, Vehicle } from '../lib/types';
import { btnPrimaryCls, btnSecondaryCls, Field, inputCls, ModalShell } from './UiPrimitives';

export interface TripKmModalProps {
  open: boolean;
  mode: 'iniciar' | 'finalizar';
  manifesto: Pick<
    Manifesto,
    'numero' | 'veiculoPlaca' | 'motoristaNome' | 'origem' | 'destino' | 'kmSaida'
  > | null;
  vehicle?: Vehicle | null;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (km: number) => void | Promise<void>;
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
  onClose,
  onConfirm,
}: TripKmModalProps) {
  const [kmInput, setKmInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setKmInput('');
    setError('');
  }, [open, mode, manifesto?.numero]);

  if (!open || !manifesto) return null;

  const isStart = mode === 'iniciar';
  const numericKm = kmInput.trim() ? Number(kmInput.trim().replace(',', '.')) : NaN;
  const kmSaidaRef = manifesto.kmSaida && manifesto.kmSaida > 0 ? manifesto.kmSaida : null;
  const distPreview =
    !isStart && kmSaidaRef && Number.isFinite(numericKm) && numericKm >= kmSaidaRef
      ? numericKm - kmSaidaRef
      : null;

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

    setError('');
    await onConfirm(Number(parsed.toFixed(1)));
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-md"
      title={
        isStart
          ? `Iniciar Viagem — ${manifesto.numero}`
          : `Finalizar Viagem — ${manifesto.numero}`
      }
      subtitle={
        isStart
          ? 'Obrigatório informar o KM atual (saída) do veículo'
          : 'Obrigatório informar o KM de chegada do veículo'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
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
              className={`${inputCls} pl-9 py-2.5 text-base font-mono font-bold`}
            />
          </div>
        </Field>

        {distPreview !== null && (
          <div className="px-3 py-2 rounded border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold flex items-center justify-between">
            <span>Distância percorrida nesta viagem:</span>
            <span className="font-mono font-bold">{formatKmNumber(distPreview)} km</span>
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
