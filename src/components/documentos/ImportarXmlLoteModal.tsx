import React, { useMemo, useRef, useState } from 'react';
import { CheckSquare, FileCode2, Loader2, Trash2, UploadCloud } from 'lucide-react';
import { ParsedNfeXml, parseNfeXmlText } from '../../lib/nfeXml';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { bumpWorkspaceCounter, createMinutaWithEvent } from '../../lib/tmsService';
import {
  addDaysISO,
  calculateFreight,
  clampNum,
  clampStr,
  formatBRL,
  formatKg,
  generateSeqCode,
} from '../../lib/tmsUtils';
import { FreteType, ModalType, TmsDataState } from '../../lib/types';
import { resolveFilialFields, useFilial } from '../FilialContext';
import { ModalShell, btnPrimaryCls, btnSecondaryCls } from '../UiPrimitives';

interface BatchRow extends ParsedNfeXml {
  rowId: string;
  selected: boolean;
  duplicada: boolean;
}

export function ImportarXmlLoteModal({
  open,
  uid,
  data,
  onClose,
  onCreated,
  onNotify,
}: {
  open: boolean;
  uid: string;
  data: TmsDataState;
  onClose: () => void;
  onCreated: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const { activeFilial, filiais } = useFilial();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [modal, setModal] = useState<ModalType>('rodoviario');
  const [tipoFrete, setTipoFrete] = useState<FreteType>('CIF');
  const [isDragging, setIsDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');

  const existingKeys = useMemo(() => {
    const s = new Set<string>();
    data.minutas.forEach((m) => {
      if (m.numeroNfe) s.add(m.numeroNfe.replace(/\D/g, ''));
    });
    return s;
  }, [data.minutas]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.name.toLowerCase().endsWith('.xml') || f.type.includes('xml'));
    if (files.length === 0) {
      onNotify('Selecione arquivos .xml de NF-e.', 'error');
      return;
    }

    const parsed: BatchRow[] = [];
    for (const file of files) {
      const text = await file.text();
      const item = parseNfeXmlText(text, file.name);
      const digits = item.chaveOuNumero.replace(/\D/g, '');
      const duplicada = Boolean(digits && existingKeys.has(digits));
      parsed.push({
        ...item,
        rowId: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        selected: !item.error && !duplicada,
        duplicada,
      });
    }
    setRows((prev) => [...prev, ...parsed]);
  };

  const selectedRows = rows.filter((r) => r.selected && !r.error);

  const calcPreview = (r: BatchRow) =>
    calculateFreight({
      modal,
      pesoKg: Math.max(0.1, r.pesoKg || 1),
      cubagemM3: 0,
      valorNota: r.valorNota,
      tabela: data.tabelas.find(
        (t) =>
          t.modal === modal &&
          (!r.origemUf || t.ufOrigem === r.origemUf) &&
          (!r.destinoUf || t.ufDestino === r.destinoUf),
      ),
    });

  const handleGenerate = async () => {
    if (selectedRows.length === 0) {
      onNotify('Selecione ao menos um XML válido.', 'error');
      return;
    }
    setProcessing(true);
    let created = 0;
    const filialFields = resolveFilialFields(activeFilial, filiais);
    let seqMin = data.workspace?.proximoMinuta ?? 4822;
    try {
      for (let i = 0; i < selectedRows.length; i += 1) {
        const r = selectedRows[i];
        setProgressText(`Gerando ${i + 1} de ${selectedRows.length}...`);
        const numero = generateSeqCode('MIN', seqMin);
        seqMin += 1;
        const calc = calcPreview(r);
        await createMinutaWithEvent(
          uid,
          {
            numero,
            modal,
            tipoFrete,
            companhiaAerea: '',
            awb: '',
            numeroNfe: clampStr(r.chaveOuNumero || r.numeroCurto || 'SEM-NFE', 44),
            coletaId: '',
            coletaNumero: '',
            remetente: clampStr(r.remetente || 'Remetente não informado', 140),
            remetenteDoc: clampStr(r.remetenteDoc, 20),
            remetenteEndereco: clampStr(r.remetenteEndereco, 200),
            destinatario: clampStr(r.destinatario || 'Destinatário não informado', 140),
            destinatarioDoc: clampStr(r.destinatarioDoc, 20),
            destinatarioEndereco: clampStr(r.destinatarioEndereco, 200),
            origem: clampStr(r.origem || 'Não informado', 90),
            destino: clampStr(r.destino || 'Não informado', 90),
            volumes: Math.max(1, Math.round(clampNum(r.volumes || 1, 100000))),
            pesoKg: clampNum(r.pesoKg || 0, 500000),
            cubagemM3: 0,
            pesoTaxado: clampNum(calc.pesoTaxado, 500000),
            valorNota: clampNum(r.valorNota, 100000000),
            fretePeso: clampNum(calc.fretePeso, 10000000),
            adValorem: clampNum(calc.adValorem, 10000000),
            gris: clampNum(calc.gris, 10000000),
            pedagio: clampNum(calc.pedagio, 1000000),
            valorFrete: clampNum(calc.total, 10000000),
            previsaoEntrega: addDaysISO(calc.prazoDias),
            status: 'emitida',
            observacoes: clampStr(`Gerada via importação XML em lote (${r.fileName})`, 500),
            ...filialFields,
          },
          {
            codigo: '00',
            titulo: 'Minuta emitida (XML lote)',
            local: clampStr(r.origem || 'Expedição', 90),
            detalhe: `Arquivo ${r.fileName} importado em lote (${tipoFrete})`,
          },
        );
        created += 1;
      }
      await bumpWorkspaceCounter(uid, 'proximoMinuta', seqMin).catch(() => {});
      await onCreated();
      onNotify(`${created} minuta(s) gerada(s) em lote com sucesso!`);
      setRows([]);
      onClose();
    } catch (err) {
      onNotify(
        formatFirestoreErrorMessage(err, `Falha após gerar ${created} minuta(s).`),
        'error',
      );
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  if (!open) return null;

  return (
    <ModalShell
      open={open}
      title="Importação de XML de NF-e em Lote"
      subtitle="Arraste vários arquivos XML de NF-e para revisar e gerar múltiplas minutas de uma só vez."
      onClose={onClose}
      maxWidth="max-w-5xl"
    >
      <div className="space-y-3 text-xs">
        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`border-2 border-dashed rounded-[3px] p-5 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-[#1565C0] bg-[#E8F1FD]'
              : 'border-[#9FB3C8] bg-[#F8FAFC] hover:bg-[#EFF6FF]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xml,text/xml"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <UploadCloud className="w-7 h-7 text-[#1565C0] mx-auto mb-1.5" />
          <div className="font-bold text-[#0F2438]">
            Clique para selecionar ou arraste vários arquivos XML aqui
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">
            Notas já lançadas no sistema são detectadas automaticamente como duplicadas.
          </div>
        </div>

        {/* Parâmetros padrão */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F2F6FB] border border-[#C5D5E8] px-3 py-2 rounded-[2px]">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 font-semibold text-[#1E3A5F]">
              Modal:
              <select
                value={modal}
                onChange={(e) => setModal(e.target.value as ModalType)}
                className="h-[26px] px-2 bg-white border border-[#9FB3C8] rounded-[2px] text-[11px]"
              >
                <option value="rodoviario">Rodoviário</option>
                <option value="aereo">Aéreo</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold text-[#1E3A5F]">
              Frete:
              <select
                value={tipoFrete}
                onChange={(e) => setTipoFrete(e.target.value as FreteType)}
                className="h-[26px] px-2 bg-white border border-[#9FB3C8] rounded-[2px] text-[11px]"
              >
                <option value="CIF">CIF (Pago)</option>
                <option value="FOB">FOB (A pagar)</option>
              </select>
            </label>
            <span className="text-[11px] text-[#475569]">
              Unidade: <strong>{activeFilial?.nome || 'Matriz'}</strong>
            </span>
          </div>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const allValidSelected = rows.filter((r) => !r.error).every((r) => r.selected);
                setRows((prev) =>
                  prev.map((r) => (r.error ? r : { ...r, selected: !allValidSelected })),
                );
              }}
              className="text-[11px] font-semibold text-[#1565C0] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              Alternar seleção
            </button>
          )}
        </div>

        {/* Tabela de revisão */}
        {rows.length > 0 && (
          <div className="border border-[#CBD5E1] rounded-[2px] overflow-x-auto max-h-[300px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="bg-[#1E3246] text-white sticky top-0">
                <tr>
                  <th className="py-1.5 px-2 w-8" />
                  <th className="py-1.5 px-2">NF-e / Arquivo</th>
                  <th className="py-1.5 px-2">Remetente → Destinatário</th>
                  <th className="py-1.5 px-2">Rota</th>
                  <th className="py-1.5 px-2 text-right">Vol / Peso</th>
                  <th className="py-1.5 px-2 text-right">Valor NF</th>
                  <th className="py-1.5 px-2 text-right">Frete est.</th>
                  <th className="py-1.5 px-2 w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {rows.map((r) => {
                  const preview = r.error ? null : calcPreview(r);
                  return (
                    <tr
                      key={r.rowId}
                      className={
                        r.error
                          ? 'bg-red-50/70'
                          : r.duplicada
                            ? 'bg-amber-50/70'
                            : r.selected
                              ? 'bg-blue-50/40'
                              : 'bg-white'
                      }
                    >
                      <td className="py-1.5 px-2 text-center">
                        <input
                          type="checkbox"
                          disabled={Boolean(r.error)}
                          checked={r.selected}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((it) =>
                                it.rowId === r.rowId ? { ...it, selected: e.target.checked } : it,
                              ),
                            )
                          }
                          className="accent-[#1565C0]"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <div className="font-mono font-bold text-[#0F2438] flex items-center gap-1">
                          <FileCode2 className="w-3 h-3 text-[#1565C0]" />
                          {r.numeroCurto || '—'}
                          {r.duplicada && (
                            <span className="text-[9px] font-sans font-bold text-amber-800 border border-amber-400 bg-amber-100 px-1 rounded-[2px]">
                              JÁ LANÇADA
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#64748B] truncate max-w-[160px]">{r.fileName}</div>
                        {r.error && <div className="text-[10px] text-red-700 font-semibold">{r.error}</div>}
                      </td>
                      <td className="py-1.5 px-2 max-w-[240px]">
                        <div className="truncate font-semibold">{r.remetente || '—'}</div>
                        <div className="truncate text-[#475569]">→ {r.destinatario || '—'}</div>
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap text-[#334155]">
                        {r.origem || '—'} → {r.destino || '—'}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono whitespace-nowrap">
                        {r.volumes} / {formatKg(r.pesoKg)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono whitespace-nowrap">
                        {formatBRL(r.valorNota)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-[#0D7A5F] whitespace-nowrap">
                        {preview ? formatBRL(preview.total) : '—'}
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => setRows((prev) => prev.filter((it) => it.rowId !== r.rowId))}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Remover da lista"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCE3EC]">
          <div className="text-[11px] text-[#475569]">
            {selectedRows.length} arquivo(s) selecionado(s) para emissão
            {progressText && <span className="ml-2 font-semibold text-[#1565C0]">{progressText}</span>}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} disabled={processing} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={processing || selectedRows.length === 0}
              className={btnPrimaryCls}
            >
              {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {processing ? 'Gerando...' : `Gerar ${selectedRows.length} minuta(s)`}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
