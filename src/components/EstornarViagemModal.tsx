import React, { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, ShieldAlert } from 'lucide-react';
import { Manifesto } from '../lib/types';
import { formatDateBR } from '../lib/tmsUtils';
import { btnSecondaryCls, Field, inputCls, ModalShell } from './UiPrimitives';

export interface EstornarViagemModalProps {
  open: boolean;
  manifesto: Manifesto | null;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (params: {
    destinoStatus: 'aberto' | 'em_viagem';
    motivo: string;
  }) => Promise<void>;
}

export function EstornarViagemModal({
  open,
  manifesto,
  busy = false,
  onClose,
  onConfirm,
}: EstornarViagemModalProps) {
  const [destinoStatus, setDestinoStatus] = useState<'aberto' | 'em_viagem'>('aberto');
  const [motivo, setMotivo] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (open) {
      setDestinoStatus('aberto');
      setMotivo('');
      setLocalError('');
    }
  }, [open, manifesto?.id]);

  if (!open || !manifesto) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = motivo.trim();
    if (clean.length < 3) {
      setLocalError('Informe o motivo do estorno da viagem (mínimo 3 caracteres).');
      return;
    }
    setLocalError('');
    await onConfirm({ destinoStatus, motivo: clean });
  };

  return (
    <ModalShell
      open={open}
      title={`Estornar Viagem Finalizada — ${manifesto.numero}`}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="bg-[#FFF7ED] border border-[#FDBA74] rounded-lg p-3 flex items-start gap-2.5 text-xs text-[#9A3412]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#EA580C]" />
          <div className="space-y-0.5">
            <div className="font-bold">Reabertura restrita para ajustes</div>
            <p className="leading-relaxed">
              Esta viagem já está <strong>Finalizada</strong> e não pode ser iniciada diretamente.
              O estorno reabre a viagem exclusivamente para correções pela equipe autorizada.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 text-xs">
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-500">Rota</div>
            <div className="font-semibold text-[#232E36] truncate">
              {manifesto.origem} → {manifesto.destino}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-500">Veículo / Motorista</div>
            <div className="font-semibold text-[#232E36] truncate">
              <span className="font-mono">{manifesto.veiculoPlaca}</span> · {manifesto.motoristaNome}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-500">Saída</div>
            <div className="font-mono text-slate-700">{formatDateBR(manifesto.dataSaida)}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-500">KM Saída / Chegada</div>
            <div className="font-mono text-slate-700">
              {manifesto.kmSaida ? `${manifesto.kmSaida.toLocaleString('pt-BR')} km` : '—'} /{' '}
              {manifesto.kmChegada ? `${manifesto.kmChegada.toLocaleString('pt-BR')} km` : '—'}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#232E36]">
            Reabrir viagem para qual status?
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label
              className={`border rounded-lg p-2.5 cursor-pointer text-xs transition-colors ${
                destinoStatus === 'aberto'
                  ? 'border-[#F26522] bg-[#FFF7F3]'
                  : 'border-[#CBD5E1] bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-[#232E36]">
                <input
                  type="radio"
                  name="destinoStatus"
                  checked={destinoStatus === 'aberto'}
                  onChange={() => setDestinoStatus('aberto')}
                  className="accent-[#F26522]"
                />
                Em Aberto (Pré-viagem)
              </div>
              <p className="text-[11px] text-slate-600 mt-1 pl-5">
                Para incluir/remover documentos ou ajustar veículo, rota e motorista.
              </p>
            </label>
            <label
              className={`border rounded-lg p-2.5 cursor-pointer text-xs transition-colors ${
                destinoStatus === 'em_viagem'
                  ? 'border-[#1565C0] bg-blue-50/60'
                  : 'border-[#CBD5E1] bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-[#232E36]">
                <input
                  type="radio"
                  name="destinoStatus"
                  checked={destinoStatus === 'em_viagem'}
                  onChange={() => setDestinoStatus('em_viagem')}
                  className="accent-[#1565C0]"
                />
                Em Trânsito
              </div>
              <p className="text-[11px] text-slate-600 mt-1 pl-5">
                Para corrigir baixas, ocorrências ou lançar novo KM de chegada.
              </p>
            </label>
          </div>
        </div>

        <Field label="Motivo do estorno para ajustes" required>
          <textarea
            required
            rows={3}
            maxLength={400}
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
              if (localError) setLocalError('');
            }}
            placeholder="Ex.: Finalizada antes da conferência do KM de chegada / ajuste de documento vinculado."
            className={inputCls}
          />
        </Field>

        {localError && (
          <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-2 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {localError}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF2F6]">
          <button type="button" onClick={onClose} disabled={busy} className={btnSecondaryCls}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded transition-colors cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {busy ? 'Estornando...' : 'Confirmar Estorno'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
