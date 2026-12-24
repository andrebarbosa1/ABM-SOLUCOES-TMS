import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Edit3, RotateCcw, X } from 'lucide-react';
import {
  OCORRENCIA_CODIGOS,
  OCORRENCIA_STATUS_META,
  formatTimestampBR,
} from '../lib/tmsUtils';
import { Minuta, Ocorrencia } from '../lib/types';

export type EstornoModalMode = 'estornar' | 'corrigir';

export function isDriverOccurrence(oc: Ocorrencia): boolean {
  if (oc.origem === 'motorista') return true;
  const hay = `${oc.descricao || ''} ${oc.responsavel || ''}`.toLowerCase();
  return hay.includes('gps:') || hay.includes('app motorista') || hay.includes('motorista');
}

export function EstornoOcorrenciaModal({
  open,
  mode,
  ocorrencia,
  minuta,
  hasOtherActiveOcorrencias = false,
  busy = false,
  onConfirmEstorno,
  onConfirmCorrecao,
  onClose,
}: {
  open: boolean;
  mode: EstornoModalMode;
  ocorrencia: Ocorrencia | null;
  minuta?: Minuta | null;
  hasOtherActiveOcorrencias?: boolean;
  busy?: boolean;
  onConfirmEstorno: (params: {
    motivoEstorno: string;
    novoStatusMinuta: Minuta['status'] | null;
    reabrirComCorrecao: { codigo: string; motivo: string; descricao: string } | null;
  }) => Promise<void>;
  onConfirmCorrecao: (params: {
    codigo: string;
    motivo: string;
    descricao: string;
    responsavel: string;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const [activeMode, setActiveMode] = useState<EstornoModalMode>(mode);
  const [motivoEstorno, setMotivoEstorno] = useState('');
  const [novoStatusMinuta, setNovoStatusMinuta] = useState<Minuta['status']>('saiu_entrega');
  const [relancar, setRelancar] = useState(false);
  const [newCodigo, setNewCodigo] = useState<string>('02');
  const [newDescricao, setNewDescricao] = useState('');

  // Campos de correção direta
  const [editCodigo, setEditCodigo] = useState<string>('02');
  const [editDescricao, setEditDescricao] = useState('');
  const [editResponsavel, setEditResponsavel] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!open || !ocorrencia) return;
    setActiveMode(mode);
    setLocalError('');
    setMotivoEstorno('');
    setRelancar(false);
    setNewCodigo(ocorrencia.codigo === '02' ? '03' : '02');
    setNewDescricao('');
    setEditCodigo(ocorrencia.codigo || '02');
    setEditDescricao(ocorrencia.descricao || '');
    setEditResponsavel(ocorrencia.responsavel || '');

    if (minuta?.status === 'entregue') {
      setNovoStatusMinuta('entregue');
    } else if (isDriverOccurrence(ocorrencia)) {
      setNovoStatusMinuta('saiu_entrega');
    } else {
      setNovoStatusMinuta('em_transito');
    }
  }, [open, mode, ocorrencia, minuta?.status]);

  if (!open || !ocorrencia) return null;

  const isDriver = isDriverOccurrence(ocorrencia);
  const stMeta = OCORRENCIA_STATUS_META[ocorrencia.status];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    if (activeMode === 'estornar') {
      if (motivoEstorno.trim().length < 3) {
        setLocalError('Informe o motivo do estorno (mínimo 3 caracteres).');
        return;
      }
      const chosenOpt = OCORRENCIA_CODIGOS.find((c) => c.codigo === newCodigo);
      await onConfirmEstorno({
        motivoEstorno: motivoEstorno.trim(),
        novoStatusMinuta: hasOtherActiveOcorrencias ? null : novoStatusMinuta,
        reabrirComCorrecao: relancar
          ? {
              codigo: newCodigo,
              motivo: chosenOpt?.motivo || 'Ocorrência corrigida',
              descricao: newDescricao.trim() || chosenOpt?.motivo || 'Ocorrência corrigida após estorno.',
            }
          : null,
      });
      return;
    }

    const editOpt = OCORRENCIA_CODIGOS.find((c) => c.codigo === editCodigo);
    if (editDescricao.trim().length < 2) {
      setLocalError('Informe a descrição corrigida da ocorrência.');
      return;
    }
    await onConfirmCorrecao({
      codigo: editCodigo,
      motivo: editOpt?.motivo || ocorrencia.motivo,
      descricao: editDescricao.trim(),
      responsavel: editResponsavel.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#182127]/65 backdrop-blur-[1px]">
      <div className="w-full max-w-lg bg-[#DCE8F5] border-2 border-[#2B68A6] shadow-2xl overflow-hidden rounded-[2px]">
        {/* Header */}
        <div className="bg-gradient-to-b from-[#3A7EC2] to-[#1D538C] text-white px-3 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold">
            {activeMode === 'estornar' ? (
              <RotateCcw className="w-3.5 h-3.5" />
            ) : (
              <Edit3 className="w-3.5 h-3.5" />
            )}
            <span>
              {activeMode === 'estornar' ? 'Estornar Ocorrência' : 'Corrigir Ocorrência'} —{' '}
              <span className="font-mono text-amber-200">{ocorrencia.minutaNumero}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="bg-[#C7DAEE] border-b border-[#8FA9C7] px-3 pt-1.5 flex gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveMode('estornar');
              setLocalError('');
            }}
            className={`px-3 py-1 text-[11px] font-bold border border-b-0 rounded-t-[2px] inline-flex items-center gap-1 cursor-pointer ${
              activeMode === 'estornar'
                ? 'bg-[#EEF5FC] border-[#8FA9C7] border-t-2 border-t-[#C2410C] text-[#9A3412] -mb-px pb-[5px]'
                : 'bg-[#DCE8F5] border-[#9BB6D3] text-[#28425E]'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            Estornar (Reverter)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveMode('corrigir');
              setLocalError('');
            }}
            className={`px-3 py-1 text-[11px] font-bold border border-b-0 rounded-t-[2px] inline-flex items-center gap-1 cursor-pointer ${
              activeMode === 'corrigir'
                ? 'bg-[#EEF5FC] border-[#8FA9C7] border-t-2 border-t-[#1565C0] text-[#142840] -mb-px pb-[5px]'
                : 'bg-[#DCE8F5] border-[#9BB6D3] text-[#28425E]'
            }`}
          >
            <Edit3 className="w-3 h-3" />
            Corrigir Dados
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-3.5 space-y-3 text-[11px]">
          {/* Original occurrence snapshot */}
          <div className="p-2.5 bg-white border border-[#9BB6D3] space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-[#142840]">
                <span className="font-mono text-[#C2410C] mr-1.5">{ocorrencia.codigo}</span>
                {ocorrencia.motivo}
              </div>
              <div className="flex items-center gap-1.5">
                {isDriver && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-orange-50 text-[#C2410C] border border-orange-300">
                    App Motorista
                  </span>
                )}
                <span className={`text-[10px] font-bold ${stMeta.colorClass}`}>
                  {stMeta.label}
                </span>
              </div>
            </div>
            <div className="text-slate-700">{ocorrencia.descricao}</div>
            <div className="text-[10px] text-slate-500 flex justify-between gap-2">
              <span>Responsável: {ocorrencia.responsavel || '—'}</span>
              <span className="font-mono">{formatTimestampBR(ocorrencia.createdAt)}</span>
            </div>
          </div>

          {localError && (
            <div className="p-2 bg-red-50 border border-red-300 text-red-800 text-[11px] font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {localError}
            </div>
          )}

          {activeMode === 'estornar' ? (
            <div className="space-y-2.5">
              <div>
                <label className="block font-bold text-[#142840] mb-0.5">
                  Motivo do estorno (obrigatório para auditoria):
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  required
                  value={motivoEstorno}
                  onChange={(e) => setMotivoEstorno(e.target.value)}
                  placeholder="Ex: Motorista selecionou código errado no app / ocorrência lançada na minuta equivocada."
                  className="w-full px-2 py-1 border border-[#7F9DB9] bg-white text-[11px] outline-none focus:border-[#1565C0]"
                />
              </div>

              {hasOtherActiveOcorrencias ? (
                <div className="p-2 bg-amber-50 border border-amber-300 text-amber-950 text-[10px]">
                  Este documento possui outra(s) ocorrência(s) ativa(s). Após estornar esta, o status do documento permanecerá em <strong>Ocorrência</strong> até as demais serem tratadas.
                </div>
              ) : (
                !relancar && (
                  <div>
                    <label className="block font-bold text-[#142840] mb-0.5">
                      Retornar status do documento ({ocorrencia.minutaNumero}) para:
                    </label>
                    <select
                      value={novoStatusMinuta}
                      onChange={(e) => setNovoStatusMinuta(e.target.value as Minuta['status'])}
                      className="w-full h-[24px] px-1.5 border border-[#7F9DB9] bg-white text-[11px] outline-none"
                    >
                      <option value="saiu_entrega">Saiu p/ entrega</option>
                      <option value="em_transito">Em trânsito</option>
                      <option value="emitida">Emitida (Pendente)</option>
                      <option value="entregue">Entregue</option>
                    </select>
                  </div>
                )
              )}

              <label className="flex items-center gap-2 p-2 bg-[#EEF5FC] border border-[#9BB6D3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={relancar}
                  onChange={(e) => setRelancar(e.target.checked)}
                  className="accent-[#1565C0]"
                />
                <span className="font-semibold text-[#142840]">
                  Lançar nova ocorrência correta imediatamente após estornar
                </span>
              </label>

              {relancar && (
                <div className="p-2.5 bg-white border border-[#9BB6D3] space-y-2">
                  <div>
                    <label className="block font-bold text-[#142840] mb-0.5">
                      Novo código correto:
                    </label>
                    <select
                      value={newCodigo}
                      onChange={(e) => setNewCodigo(e.target.value)}
                      className="w-full h-[24px] px-1.5 border border-[#7F9DB9] bg-white text-[11px]"
                    >
                      {OCORRENCIA_CODIGOS.map((opt) => (
                        <option key={opt.codigo} value={opt.codigo}>
                          {opt.codigo} — {opt.motivo}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-[#142840] mb-0.5">
                      Nova descrição correta:
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={newDescricao}
                      onChange={(e) => setNewDescricao(e.target.value)}
                      placeholder="Descreva corretamente o ocorrido..."
                      className="w-full px-2 py-1 border border-[#7F9DB9] bg-white text-[11px] outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div>
                <label className="block font-bold text-[#142840] mb-0.5">
                  Código / Motivo corrigido:
                </label>
                <select
                  value={editCodigo}
                  onChange={(e) => setEditCodigo(e.target.value)}
                  className="w-full h-[24px] px-1.5 border border-[#7F9DB9] bg-white text-[11px]"
                >
                  {OCORRENCIA_CODIGOS.map((opt) => (
                    <option key={opt.codigo} value={opt.codigo}>
                      {opt.codigo} — {opt.motivo}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#142840] mb-0.5">
                  Descrição corrigida:
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  required
                  value={editDescricao}
                  onChange={(e) => setEditDescricao(e.target.value)}
                  className="w-full px-2 py-1 border border-[#7F9DB9] bg-white text-[11px] outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-[#142840] mb-0.5">
                  Responsável:
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={editResponsavel}
                  onChange={(e) => setEditResponsavel(e.target.value)}
                  className="w-full h-[24px] px-2 border border-[#7F9DB9] bg-white text-[11px] outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#8FA9C7]">
            <button
              type="button"
              onClick={onClose}
              className="h-[26px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`h-[26px] px-3 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                activeMode === 'estornar'
                  ? 'border border-[#7C2D12] bg-gradient-to-b from-[#EA580C] to-[#C2410C]'
                  : 'border border-[#1E40AF] bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8]'
              }`}
            >
              {activeMode === 'estornar' ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  {busy ? 'Estornando...' : relancar ? 'Estornar e Relançar' : 'Confirmar Estorno'}
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {busy ? 'Salvando...' : 'Salvar Correção'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
