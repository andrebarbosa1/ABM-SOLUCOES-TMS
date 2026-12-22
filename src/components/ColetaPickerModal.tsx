import React, { useMemo, useState } from 'react';
import { CheckCircle2, MapPin, Package, Plus, Search, Truck } from 'lucide-react';
import { Coleta } from '../lib/types';
import { COLETA_STATUS_META, formatDateBR, formatKg } from '../lib/tmsUtils';
import { btnPrimaryCls, btnSecondaryCls, inputCls, ModalShell } from './UiPrimitives';

function normalizePlateLocal(raw?: string): string {
  return (raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const COLETA_BADGE_CLASSES: Record<Coleta['status'], string> = {
  pendente: 'bg-amber-50 text-amber-900 border-amber-300',
  agendada: 'bg-blue-50 text-[#1565C0] border-blue-300',
  em_rota: 'bg-orange-50 text-[#C2410C] border-orange-300',
  coletada: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  cancelada: 'bg-red-50 text-red-700 border-red-300',
};

export function ColetaPickerModal({
  open,
  title = 'Buscar Pedidos de Coleta',
  subtitle = 'Exibindo apenas pedidos de coleta disponíveis para incluir na viagem',
  coletas,
  selectedColetaIds,
  busyColetaId,
  onSelect,
  onClose,
}: {
  open: boolean;
  title?: string;
  subtitle?: string;
  coletas: Coleta[];
  selectedColetaIds: string[];
  busyColetaId?: string | null;
  onSelect: (coleta: Coleta) => void | Promise<void>;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');

  const availableColetas = useMemo(() => {
    return coletas
      .filter((c) => c.status !== 'cancelada' && c.status !== 'coletada')
      .sort((a, b) => (b.dataColeta || '').localeCompare(a.dataColeta || ''));
  }, [coletas]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    if (!q) return availableColetas;
    return availableColetas.filter((c) => {
      const hay = [
        c.numero,
        c.solicitante,
        c.solicitanteDoc ?? '',
        c.destinatario ?? '',
        c.endereco,
        c.cidadeUf,
        c.destino ?? '',
        c.chaveNfe ?? '',
        c.veiculoPlaca ?? '',
        c.motoristaNome ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (hay.includes(q)) return true;
      if (qDigits.length >= 3) {
        const docDigits = `${c.solicitanteDoc ?? ''} ${c.chaveNfe ?? ''} ${c.numero}`.replace(/\D/g, '');
        if (docDigits.includes(qDigits)) return true;
      }
      return false;
    });
  }, [availableColetas, query]);

  if (!open) return null;

  const selectedSet = new Set(selectedColetaIds);

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      title={title}
      subtitle={subtitle}
    >
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#F26522] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pesquisar pedido de coleta por nº (COL-...), remetente, destinatário, cidade ou NF-e..."
            className={`${inputCls} pl-9 py-2 text-xs`}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-semibold text-[#334155]">
          <span>
            Apenas <strong>Pedidos de Coleta</strong> abertos (pendentes, agendados ou em rota)
          </span>
          <span className="font-mono">
            {filtered.length} de {availableColetas.length} coleta(s)
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="border border-dashed border-[#CBD5E1] rounded bg-[#F8FAFC] p-8 text-center">
            <Package className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <div className="text-sm font-bold text-[#1E293B]">
              {availableColetas.length === 0
                ? 'Nenhum pedido de coleta aberto encontrado'
                : `Nenhuma coleta encontrada para "${query}"`}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Pedidos já coletados ou cancelados não aparecem nesta pesquisa.
            </p>
          </div>
        ) : (
          <div className="border border-[#CBD5E1] rounded divide-y divide-[#E2E8F0] max-h-[52vh] overflow-y-auto bg-white">
            {filtered.map((c) => {
              const isSelected = selectedSet.has(c.id);
              const isBusy = busyColetaId === c.id;
              const stMeta = COLETA_STATUS_META[c.status];
              const plate = normalizePlateLocal(c.veiculoPlaca);

              return (
                <div
                  key={c.id}
                  className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                    isSelected ? 'bg-emerald-50/70' : 'hover:bg-[#FFF7F3]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#1565C0]">{c.numero}</span>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${COLETA_BADGE_CLASSES[c.status]}`}
                      >
                        {stMeta.label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-600">
                        Data: {formatDateBR(c.dataColeta)}
                        {c.janela ? ` · ${c.janela}` : ''}
                      </span>
                    </div>
                    <div className="font-semibold text-[#0F172A] truncate" title={c.solicitante}>
                      {c.solicitante}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#F26522] shrink-0" />
                        {c.endereco} — {c.cidadeUf}
                      </span>
                      {c.destino && (
                        <span>
                          → <strong className="text-slate-700">{c.destino}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-700">
                      <span className="font-mono">
                        {c.volumes} vol · {formatKg(c.pesoKg)}
                      </span>
                      {(plate || c.motoristaNome) && (
                        <span className="inline-flex items-center gap-1 text-[#1565C0]">
                          <Truck className="w-3 h-3 shrink-0" />
                          {plate || 'Sem placa'}
                          {c.motoristaNome ? ` · ${c.motoristaNome}` : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Na viagem
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onSelect(c)}
                        className={`${btnPrimaryCls} text-[11px] px-3 py-1.5`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {isBusy ? 'Incluindo...' : 'Colocar na viagem'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-[#E2E8F0]">
          <button type="button" onClick={onClose} className={btnSecondaryCls}>
            Fechar pesquisa
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
