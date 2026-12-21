import { Printer } from 'lucide-react';
import { Coleta, Manifesto, Minuta, Workspace } from '../lib/types';
import { formatBRL, formatDateBR, formatKg } from '../lib/tmsUtils';
import { btnPrimaryCls, btnSecondaryCls, ModalShell } from './UiPrimitives';

// Padrão real Code 39 (ISO/IEC 16388): 9 elementos por caractere (5 barras, 4 espaços)
const CODE39_PATTERNS: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
};

/**
 * Gerador real de código de barras vetorial SVG no padrão Code 39 (compatível com leitores ópticos)
 */
export function BarcodeSvg({
  value,
  height = 46,
  className = '',
}: {
  value: string;
  height?: number;
  className?: string;
}) {
  const cleaned = (value || 'BRUDAM')
    .toUpperCase()
    .replace(/[^0-9A-Z\-. ]/g, '');
  const safe = `*${cleaned || 'BRUDAM'}*`;
  const narrow = 1.6;
  const wide = 4.0;
  const quietZone = 8;

  const bars: Array<{ x: number; w: number }> = [];
  let x = quietZone;

  for (let i = 0; i < safe.length; i += 1) {
    const pattern = CODE39_PATTERNS[safe[i]] ?? CODE39_PATTERNS['-'];
    for (let j = 0; j < pattern.length; j += 1) {
      const w = pattern[j] === 'w' ? wide : narrow;
      if (j % 2 === 0) {
        bars.push({ x, w });
      }
      x += w;
    }
    x += narrow; // espaço intercaractere
  }

  const totalWidth = Math.ceil(x + quietZone);

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${height}`}
      className={className}
      role="img"
      aria-label={`Código de barras ${cleaned || 'BRUDAM'}`}
      shapeRendering="crispEdges"
    >
      <rect x="0" y="0" width={totalWidth} height={height} fill="#FFFFFF" />
      {bars.map((bar, idx) => (
        <rect key={idx} x={bar.x} y={0} width={bar.w} height={height} fill="#000000" />
      ))}
    </svg>
  );
}

export function VolumeLabelsModal({
  open,
  minuta,
  workspace,
  onClose,
}: {
  open: boolean;
  minuta: Minuta | null;
  workspace: Workspace | null;
  onClose: () => void;
}) {
  if (!open || !minuta) return null;

  const totalVolumes = Math.max(1, Math.round(minuta.volumes || 1));
  const maxRendered = Math.min(totalVolumes, 20);
  const labels = Array.from({ length: maxRendered }, (_, i) => i + 1);
  const company = workspace?.companyName || 'Transportadora';

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <ModalShell
        open={open}
        title={`Etiquetas de Volume — ${minuta.numero}`}
        subtitle={`${totalVolumes} volume(s)${totalVolumes > maxRendered ? ` (exibindo primeiras ${maxRendered} etiquetas)` : ''} · Formato térmico 100×150mm`}
        onClose={onClose}
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] no-print">
            <p className="text-xs text-slate-600">
              Pronto para impressão em impressora térmica ou folha A4. Utilize a opção &ldquo;Imprimir&rdquo; abaixo.
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className={btnSecondaryCls}>
                Fechar
              </button>
              <button type="button" onClick={handlePrint} className={btnPrimaryCls}>
                <Printer className="w-3.5 h-3.5" />
                Imprimir etiquetas
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {labels.map((vol) => (
              <div
                key={vol}
                className="border-2 border-[#1E293B] bg-white p-3 rounded-sm text-[#0F172A] flex flex-col gap-2"
              >
                <div className="flex items-center justify-between border-b-2 border-[#1E293B] pb-1.5">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wide">{company}</div>
                    <div className="text-[10px] text-slate-600">
                      {minuta.modal === 'aereo' ? `AÉREO ${minuta.companhiaAerea || ''}` : 'RODOVIÁRIO'} · {minuta.tipoFrete}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Volume</div>
                    <div className="text-base font-bold font-mono tabular-nums leading-none">
                      {vol}/{totalVolumes}
                    </div>
                  </div>
                </div>

                <div className="text-center py-1">
                  <div className="text-lg font-bold font-mono tabular-nums tracking-wider">
                    {minuta.numero}
                  </div>
                  <BarcodeSvg
                    value={`${minuta.numero}-V${String(vol).padStart(2, '0')}`}
                    height={52}
                    className="w-full h-12 mt-1"
                  />
                  <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                    {minuta.numero}-V{String(vol).padStart(2, '0')}
                    {minuta.awb ? ` · AWB ${minuta.awb}` : ''}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-[#CBD5E1] pt-2 text-[11px]">
                  <div>
                    <div className="text-[9px] font-bold uppercase text-slate-500">Remetente</div>
                    <div className="font-semibold truncate">{minuta.remetente}</div>
                    <div className="text-[10px] text-slate-600">{minuta.origem}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-bold uppercase text-slate-500">Destinatário</div>
                    <div className="font-semibold truncate">{minuta.destinatario}</div>
                    <div className="text-[10px] font-bold text-[#0F172A]">{minuta.destino}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#CBD5E1] pt-1.5 text-[10px] font-mono tabular-nums">
                  <span>NF-e: {minuta.numeroNfe ? minuta.numeroNfe.slice(-9) : 'S/N'}</span>
                  <span>Peso: {formatKg(minuta.pesoKg)}</span>
                  <span>Prev: {formatDateBR(minuta.previsaoEntrega)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </ModalShell>

      <div className="print-only p-4">
        <div className="grid grid-cols-2 gap-4">
          {labels.map((vol) => (
            <div
              key={`p-${vol}`}
              className="border-2 border-black bg-white p-3 text-black break-inside-avoid"
            >
              <div className="flex items-center justify-between border-b-2 border-black pb-1.5 mb-2">
                <div>
                  <div className="text-xs font-bold uppercase">{company}</div>
                  <div className="text-[10px]">
                    {minuta.modal === 'aereo' ? `AÉREO ${minuta.companhiaAerea || ''}` : 'RODOVIÁRIO'} · {minuta.tipoFrete}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] uppercase font-bold">Volume</div>
                  <div className="text-lg font-bold font-mono">{vol}/{totalVolumes}</div>
                </div>
              </div>
              <div className="text-center my-2">
                <div className="text-xl font-bold font-mono">{minuta.numero}</div>
                <BarcodeSvg
                  value={`${minuta.numero}-V${String(vol).padStart(2, '0')}`}
                  height={56}
                  className="w-full h-14 mt-1"
                />
                <div className="text-[10px] font-mono mt-1">
                  {minuta.numero}-V{String(vol).padStart(2, '0')}
                  {minuta.awb ? ` · AWB ${minuta.awb}` : ''}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-black pt-2 text-[11px]">
                <div>
                  <div className="text-[9px] font-bold uppercase">Remetente</div>
                  <div className="font-semibold">{minuta.remetente}</div>
                  <div className="text-[10px]">{minuta.origem}</div>
                </div>
                <div>
                  <div className="text-[9px] font-bold uppercase">Destinatário</div>
                  <div className="font-semibold">{minuta.destinatario}</div>
                  <div className="text-[10px] font-bold">{minuta.destino}</div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-black pt-1.5 mt-2 text-[10px] font-mono">
                <span>NF-e: {minuta.numeroNfe ? minuta.numeroNfe.slice(-9) : 'S/N'}</span>
                <span>Peso: {formatKg(minuta.pesoKg)}</span>
                <span>Prev: {formatDateBR(minuta.previsaoEntrega)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function RomaneioColetaModal({
  open,
  coleta,
  workspace,
  onClose,
}: {
  open: boolean;
  coleta: Coleta | null;
  workspace: Workspace | null;
  onClose: () => void;
}) {
  if (!open || !coleta) return null;

  const content = (
    <div className="space-y-4 text-[#0F172A]">
      <div className="flex items-start justify-between border-b-2 border-[#1E293B] pb-3">
        <div>
          <div className="text-base font-bold">{workspace?.companyName || 'Transportadora'}</div>
          <div className="text-[11px] text-slate-600">
            {workspace?.cnpj ? `CNPJ: ${workspace.cnpj}` : 'Transportadora'}
            {workspace?.rntrc ? ` · RNTRC: ${workspace.rntrc}` : ''}
            {workspace?.telefone ? ` · Tel: ${workspace.telefone}` : ''}
          </div>
          <div className="text-sm font-bold mt-2 uppercase tracking-wide">
            Romaneio de Ordem de Coleta
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold font-mono">{coleta.numero}</div>
          <BarcodeSvg value={coleta.numero} height={36} className="w-40 h-9 ml-auto mt-1" />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border border-[#CBD5E1] p-3 rounded-sm">
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Solicitante</div>
          <div className="font-semibold">{coleta.solicitante}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Data / Janela</div>
          <div className="font-mono">{formatDateBR(coleta.dataColeta)} {coleta.janela ? `· ${coleta.janela}` : ''}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Cidade / UF</div>
          <div>{coleta.cidadeUf}</div>
        </div>
        <div className="col-span-2">
          <div className="text-[10px] font-bold uppercase text-slate-500">Endereço de Coleta</div>
          <div>{coleta.endereco}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Volumes / Peso</div>
          <div className="font-mono font-semibold">{coleta.volumes} vol · {formatKg(coleta.pesoKg)}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Motorista</div>
          <div>{coleta.motoristaNome || 'A definir'}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Veículo / Placa</div>
          <div className="font-mono">{coleta.veiculoPlaca || 'A definir'}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Status</div>
          <div className="uppercase font-semibold">{coleta.status}</div>
        </div>
      </div>

      {coleta.observacoes && (
        <div className="border border-[#CBD5E1] p-3 rounded-sm text-xs">
          <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Observações Operacionais</div>
          <div>{coleta.observacoes}</div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-8 pt-8 text-[11px] text-center">
        <div className="border-t border-[#1E293B] pt-1.5">
          Assinatura do Expedidor / Portaria
          <div className="text-[10px] text-slate-500">Data / Hora: ____/____/______ ___:___</div>
        </div>
        <div className="border-t border-[#1E293B] pt-1.5">
          Assinatura do Motorista ({coleta.motoristaNome || 'Condutor'})
          <div className="text-[10px] text-slate-500">Placa: {coleta.veiculoPlaca || '________'}</div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <ModalShell
        open={open}
        title={`Romaneio de Coleta — ${coleta.numero}`}
        subtitle="Comprovante operacional de coleta para impressão e assinatura"
        onClose={onClose}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="flex justify-end gap-2 pb-3 border-b border-[#E2E8F0] no-print">
            <button type="button" onClick={onClose} className={btnSecondaryCls}>
              Fechar
            </button>
            <button type="button" onClick={() => window.print()} className={btnPrimaryCls}>
              <Printer className="w-3.5 h-3.5" />
              Imprimir romaneio
            </button>
          </div>
          {content}
        </div>
      </ModalShell>
      <div className="print-only p-8">{content}</div>
    </>
  );
}

export function ManifestoPrintModal({
  open,
  manifesto,
  minutas,
  workspace,
  onClose,
}: {
  open: boolean;
  manifesto: Manifesto | null;
  minutas: Minuta[];
  workspace: Workspace | null;
  onClose: () => void;
}) {
  if (!open || !manifesto) return null;

  const docs = minutas.filter((m) => manifesto.minutaIds.includes(m.id));

  const content = (
    <div className="space-y-4 text-[#0F172A]">
      <div className="flex items-start justify-between border-b-2 border-[#1E293B] pb-3">
        <div>
          <div className="text-base font-bold">{workspace?.companyName || 'Transportadora'}</div>
          <div className="text-[11px] text-slate-600">
            {workspace?.cnpj ? `CNPJ: ${workspace.cnpj}` : 'Transportadora'}
            {workspace?.ie ? ` · IE: ${workspace.ie}` : ''}
            {workspace?.rntrc ? ` · RNTRC: ${workspace.rntrc}` : ''}
          </div>
          <div className="text-sm font-bold mt-2 uppercase tracking-wide">
            DAMDFE / Manifesto de Carga Consolidado
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold font-mono">{manifesto.numero}</div>
          <BarcodeSvg value={manifesto.numero} height={36} className="w-40 h-9 ml-auto mt-1" />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-[#CBD5E1] p-3 rounded-sm">
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Rota</div>
          <div className="font-semibold">{manifesto.origem} → {manifesto.destino}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Data Saída</div>
          <div className="font-mono">{formatDateBR(manifesto.dataSaida)}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Veículo / Placa</div>
          <div className="font-mono font-semibold">{manifesto.veiculoPlaca}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Motorista</div>
          <div>{manifesto.motoristaNome}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">CIOT</div>
          <div className="font-mono">{manifesto.ciot || '—'}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Total Volumes</div>
          <div className="font-mono font-semibold">{manifesto.volumesTotal}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Peso Total</div>
          <div className="font-mono font-semibold">{formatKg(manifesto.pesoTotalKg)}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Valor da Carga</div>
          <div className="font-mono font-semibold">{formatBRL(manifesto.valorCargaTotal)}</div>
        </div>
      </div>

      {(workspace?.seguradoraPadrao || workspace?.apolicePadrao) && (
        <div className="border border-[#CBD5E1] px-3 py-2 rounded-sm text-[11px] flex flex-wrap gap-4">
          <span><strong>Seguradora:</strong> {workspace?.seguradoraPadrao || '—'}</span>
          <span><strong>Apólice RCTR-C:</strong> <span className="font-mono">{workspace?.apolicePadrao || '—'}</span></span>
        </div>
      )}

      <div className="border border-[#CBD5E1] rounded-sm overflow-hidden">
        <table className="w-full text-[11px] text-left">
          <thead className="bg-[#232E36] text-white">
            <tr>
              <th className="py-1.5 px-2.5">Minuta</th>
              <th className="py-1.5 px-2.5">NF-e</th>
              <th className="py-1.5 px-2.5">Remetente → Destinatário</th>
              <th className="py-1.5 px-2.5">Destino</th>
              <th className="py-1.5 px-2.5 text-right">Vol.</th>
              <th className="py-1.5 px-2.5 text-right">Peso</th>
              <th className="py-1.5 px-2.5 text-right">V. Mercadoria</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {docs.map((m) => (
              <tr key={m.id}>
                <td className="py-1.5 px-2.5 font-mono font-semibold">{m.numero}</td>
                <td className="py-1.5 px-2.5 font-mono">{m.numeroNfe ? m.numeroNfe.slice(-9) : '—'}</td>
                <td className="py-1.5 px-2.5">{m.remetente} → {m.destinatario}</td>
                <td className="py-1.5 px-2.5">{m.destino}</td>
                <td className="py-1.5 px-2.5 text-right font-mono">{m.volumes}</td>
                <td className="py-1.5 px-2.5 text-right font-mono">{formatKg(m.pesoKg)}</td>
                <td className="py-1.5 px-2.5 text-right font-mono">{formatBRL(m.valorNota)}</td>
              </tr>
            ))}
            {docs.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 text-center text-slate-500">
                  Nenhuma minuta vinculada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-2 gap-8 pt-8 text-[11px] text-center">
        <div className="border-t border-[#1E293B] pt-1.5">
          Expedição / Conferência
          <div className="text-[10px] text-slate-500">{workspace?.companyName || 'Transportadora'}</div>
        </div>
        <div className="border-t border-[#1E293B] pt-1.5">
          Motorista ({manifesto.motoristaNome})
          <div className="text-[10px] text-slate-500">Recebi os documentos e a carga conferida</div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <ModalShell
        open={open}
        title={`Manifesto / MDF-e — ${manifesto.numero}`}
        subtitle="Espelho consolidado de carga para impressão e conferência de viagem"
        onClose={onClose}
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="flex justify-end gap-2 pb-3 border-b border-[#E2E8F0] no-print">
            <button type="button" onClick={onClose} className={btnSecondaryCls}>
              Fechar
            </button>
            <button type="button" onClick={() => window.print()} className={btnPrimaryCls}>
              <Printer className="w-3.5 h-3.5" />
              Imprimir manifesto
            </button>
          </div>
          {content}
        </div>
      </ModalShell>
      <div className="print-only p-6">{content}</div>
    </>
  );
}
