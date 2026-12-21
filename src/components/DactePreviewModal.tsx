import React from 'react';
import { Barcode, CheckCircle2, Copy, Printer, Truck } from 'lucide-react';
import { Minuta, Workspace } from '../lib/types';
import {
  formatBRL,
  formatDateBR,
  formatKg,
  formatTimestampBR,
  generateCteAccessKey,
  parseNfeBarcode,
  todayISO,
} from '../lib/tmsUtils';
import { BarcodeSvg } from './BarcodeLabelsModal';
import { ModalShell, btnPrimaryCls, btnSecondaryCls } from './UiPrimitives';

export function DactePreviewModal({
  open,
  minuta,
  workspace,
  onClose,
  onNotify,
  onOpenLabels,
  onGoToTracking,
  onGoToTripRead,
  showSuccessBanner = false,
}: {
  open: boolean;
  minuta: Minuta | null;
  workspace: Workspace | null;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onOpenLabels?: (minuta: Minuta) => void;
  onGoToTracking?: () => void;
  onGoToTripRead?: () => void;
  showSuccessBanner?: boolean;
}) {
  if (!open || !minuta) return null;

  const cteKey = generateCteAccessKey(
    minuta.numero,
    minuta.origem,
    workspace?.cnpj,
    todayISO(),
  );
  const cteKeyGrouped = cteKey.replace(/(.{4})/g, '$1 ').trim();
  const parsedNfe = minuta.numeroNfe ? parseNfeBarcode(minuta.numeroNfe) : null;

  const copyText = (value: string, label: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).then(
        () => onNotify(`${label} copiado para leitura.`),
        () => onNotify('Não foi possível copiar automaticamente. Selecione o código.', 'error'),
      );
    } else {
      onNotify(`Selecione e copie: ${value}`);
    }
  };

  const carrierName = workspace?.companyName || 'Transportadora';
  const carrierCityUf = [workspace?.city, workspace?.state].filter(Boolean).join(' / ');
  const emissaoLabel = minuta.createdAt
    ? formatTimestampBR(minuta.createdAt)
    : formatDateBR(todayISO());

  const fretePesoVal = minuta.fretePeso ?? 0;
  const adValoremVal = minuta.adValorem ?? 0;
  const grisVal = minuta.gris ?? 0;
  const pedagioVal = minuta.pedagio ?? 0;

  const documentSheet = (
    <div className="border-2 border-[#23384E] rounded-[2px] text-[11px] bg-white text-[#0F172A] overflow-hidden">
      {/* 1. Dados da Transportadora + Identificação do CT-e */}
      <div className="grid grid-cols-1 sm:grid-cols-12 border-b-2 border-[#23384E]">
        <div className="sm:col-span-7 p-3 border-b sm:border-b-0 sm:border-r border-[#94A3B8] bg-[#F4F8FD]">
          <div className="text-[9px] font-bold uppercase tracking-wider text-[#45607B] mb-0.5">
            Transportadora / Emitente do CT-e
          </div>
          <div className="text-sm font-bold text-[#142B44] leading-tight">
            {carrierName}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[#1E293B]">
            <span>
              <strong>CNPJ:</strong> <span className="font-mono">{workspace?.cnpj || 'Não informado (#900)'}</span>
            </span>
            {workspace?.ie && (
              <span>
                <strong>IE:</strong> <span className="font-mono">{workspace.ie}</span>
              </span>
            )}
            <span>
              <strong>RNTRC:</strong> <span className="font-mono">{workspace?.rntrc || '—'}</span>
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[#334155]">
            {carrierCityUf && <span><strong>Base:</strong> {carrierCityUf}</span>}
            {workspace?.telefone && <span><strong>Tel:</strong> <span className="font-mono">{workspace.telefone}</span></span>}
            {workspace?.seguradoraPadrao && (
              <span>
                <strong>Seguradora:</strong> {workspace.seguradoraPadrao}
                {workspace.apolicePadrao ? ` (Apólice ${workspace.apolicePadrao})` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="sm:col-span-5 p-3 bg-white flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#45607B]">
                DACTE / Minuta (Mod. 57)
              </div>
              <div className="font-mono font-bold text-base text-[#D95312] leading-tight">
                {minuta.numero}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] font-bold uppercase text-[#45607B]">Modal / Frete</div>
              <div className="font-bold text-[#142B44]">
                {minuta.modal === 'aereo' ? 'Aéreo' : 'Rodoviário'} · {minuta.tipoFrete}
              </div>
            </div>
          </div>

          <div className="mt-2 pt-1.5 border-t border-[#CBD5E1] grid grid-cols-2 gap-2 text-[10px]">
            <div>
              <span className="text-[#45607B] font-semibold">Emissão: </span>
              <span className="font-mono text-[#0F172A]">{emissaoLabel}</span>
            </div>
            <div className="text-right">
              <span className="text-[#45607B] font-semibold">Previsão: </span>
              <span className="font-mono text-[#0F172A]">{formatDateBR(minuta.previsaoEntrega)}</span>
            </div>
            {minuta.coletaNumero && (
              <div className="col-span-2 bg-[#FFF7ED] border border-[#FDBA74] px-2 py-0.5 rounded-[2px] text-[#9A3412] font-bold">
                Coleta Vinculada: <span className="font-mono">{minuta.coletaNumero}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Remetente e Destinatário / Destino */}
      <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-[#94A3B8]">
        <div className="p-3 border-b sm:border-b-0 sm:border-r border-[#94A3B8]">
          <div className="text-[9px] font-bold uppercase tracking-wider text-[#45607B] mb-1">
            Remetente / Embarcador
          </div>
          <div className="font-bold text-xs text-[#0F172A]">{minuta.remetente}</div>
          <div className="mt-0.5 text-[10px] text-[#334155] space-y-0.5">
            <div>
              <strong>CPF/CNPJ:</strong>{' '}
              <span className="font-mono">{minuta.remetenteDoc || 'Não informado'}</span>
            </div>
            {minuta.remetenteEndereco && (
              <div>
                <strong>Endereço:</strong> {minuta.remetenteEndereco}
              </div>
            )}
            <div>
              <strong>Origem:</strong> <span className="font-semibold text-[#0F172A]">{minuta.origem}</span>
            </div>
          </div>
        </div>

        <div className="p-3">
          <div className="text-[9px] font-bold uppercase tracking-wider text-[#45607B] mb-1">
            Destinatário / Destino da Entrega
          </div>
          <div className="font-bold text-xs text-[#0F172A]">{minuta.destinatario}</div>
          <div className="mt-0.5 text-[10px] text-[#334155] space-y-0.5">
            <div>
              <strong>CPF/CNPJ:</strong>{' '}
              <span className="font-mono">{minuta.destinatarioDoc || 'Não informado'}</span>
            </div>
            {minuta.destinatarioEndereco && (
              <div>
                <strong>Endereço:</strong> {minuta.destinatarioEndereco}
              </div>
            )}
            <div>
              <strong>Destino:</strong> <span className="font-semibold text-[#0F172A]">{minuta.destino}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Documento Fiscal / NF-e / AWB */}
      <div className="px-3 py-2 border-b border-[#94A3B8] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-[9px] font-bold uppercase text-[#45607B] mr-1.5">NF-e Vinculada:</span>
          <span className="font-mono font-bold text-[#0F172A] break-all">
            {minuta.numeroNfe || '—'}
          </span>
          {parsedNfe?.isChave44 && (
            <span className="ml-2 text-[10px] text-[#334155]">
              (NF nº <strong className="font-mono">{parsedNfe.numeroNfe}</strong>
              {parsedNfe.serie ? ` · Série ${parsedNfe.serie}` : ''}
              {parsedNfe.uf ? ` · UF ${parsedNfe.uf}` : ''})
            </span>
          )}
          {minuta.modal === 'aereo' && (minuta.companhiaAerea || minuta.awb) && (
            <span className="ml-2 text-[10px] text-[#1D4ED8] font-semibold">
              · {minuta.companhiaAerea || 'Aéreo'} {minuta.awb ? `AWB ${minuta.awb}` : ''}
            </span>
          )}
        </div>
        {minuta.numeroNfe && (
          <button
            type="button"
            onClick={() => copyText(minuta.numeroNfe, 'Número/Chave NF-e')}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#1565C0] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-[2px] cursor-pointer shrink-0 no-print"
          >
            <Copy className="w-3 h-3" />
            Copiar NF-e
          </button>
        )}
      </div>

      {/* 4. Dados e Valores da Carga */}
      <div className="p-3 border-b border-[#94A3B8]">
        <div className="text-[9px] font-bold uppercase tracking-wider text-[#45607B] mb-1.5">
          Dados e Valores da Carga
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#45607B]">Volumes</div>
            <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
              {minuta.volumes} vol
            </div>
          </div>
          <div className="border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#45607B]">Peso Real</div>
            <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
              {formatKg(minuta.pesoKg)}
            </div>
          </div>
          <div className="border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#45607B]">Cubagem</div>
            <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
              {minuta.cubagemM3} m³
            </div>
          </div>
          <div className="border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#45607B]">Peso Taxado</div>
            <div className="font-mono font-bold text-xs text-[#0F172A] tabular-nums">
              {formatKg(minuta.pesoTaxado)}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 border border-[#94A3B8] bg-[#EFF6FF] px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#1E3A8A]">Valor da Carga</div>
            <div className="font-mono font-bold text-xs text-[#1E3A8A] tabular-nums">
              {formatBRL(minuta.valorNota)}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Composição dos Valores do Frete */}
      <div className="p-3 border-b border-[#94A3B8] bg-[#F8FAFC]">
        <div className="text-[9px] font-bold uppercase tracking-wider text-[#45607B] mb-1.5">
          Composição dos Valores do Frete ({minuta.tipoFrete === 'CIF' ? 'Pago pelo Remetente' : 'Pago pelo Destinatário'})
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="border border-[#CBD5E1] bg-white px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#45607B]">Frete Peso</div>
            <div className="font-mono font-semibold text-xs text-[#0F172A] tabular-nums">
              {formatBRL(fretePesoVal)}
            </div>
          </div>
          <div className="border border-[#CBD5E1] bg-white px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#45607B]">Ad Valorem</div>
            <div className="font-mono font-semibold text-xs text-[#0F172A] tabular-nums">
              {formatBRL(adValoremVal)}
            </div>
          </div>
          <div className="border border-[#CBD5E1] bg-white px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#45607B]">GRIS</div>
            <div className="font-mono font-semibold text-xs text-[#0F172A] tabular-nums">
              {formatBRL(grisVal)}
            </div>
          </div>
          <div className="border border-[#CBD5E1] bg-white px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#45607B]">Pedágio</div>
            <div className="font-mono font-semibold text-xs text-[#0F172A] tabular-nums">
              {formatBRL(pedagioVal)}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 border border-[#F26522] bg-[#FFF7ED] px-2.5 py-1.5 rounded-[2px]">
            <div className="text-[9px] uppercase font-bold text-[#C2410C]">Total do Frete</div>
            <div className="font-mono font-bold text-sm text-[#D95312] tabular-nums">
              {formatBRL(minuta.valorFrete)}
            </div>
          </div>
        </div>
      </div>

      {/* 6. Observações */}
      {minuta.observacoes && (
        <div className="px-3 py-2 border-b border-[#94A3B8] text-[10px]">
          <span className="font-bold uppercase text-[#45607B] mr-1.5">Observações:</span>
          <span className="text-[#1E293B]">{minuta.observacoes}</span>
        </div>
      )}

      {/* 7. Códigos de barras (Code 39) para leitura na viagem */}
      <div className="p-3 space-y-2 bg-white">
        <div className="border border-[#CBD5E1] rounded-[2px] p-2.5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#1E293B]">
              Código de Barras CT-e (Modelo 57 — 44 dígitos)
            </span>
            <button
              type="button"
              onClick={() => copyText(cteKey, 'Chave do CT-e')}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-[#1565C0] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-[2px] cursor-pointer no-print"
            >
              <Copy className="w-3 h-3" />
              Copiar chave CT-e
            </button>
          </div>
          <div className="overflow-x-auto py-1">
            <BarcodeSvg value={cteKey} height={50} className="w-full h-12 min-w-[400px]" />
          </div>
          <div className="text-center font-mono text-[11px] font-bold tracking-wider text-[#0F172A] mt-0.5 select-all break-all">
            {cteKeyGrouped}
          </div>
        </div>

        <div className="border border-[#CBD5E1] rounded-[2px] p-2">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#1E293B]">
              Código de Barras da Minuta ({minuta.numero})
            </span>
            <button
              type="button"
              onClick={() => copyText(minuta.numero, 'Código da Minuta')}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-[#1565C0] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-[2px] cursor-pointer no-print"
            >
              <Copy className="w-3 h-3" />
              Copiar Minuta
            </button>
          </div>
          <BarcodeSvg
            value={minuta.numero}
            height={40}
            className="w-full max-w-[260px] h-10 mx-auto"
          />
          <div className="text-center font-mono text-xs font-bold tracking-widest text-[#0F172A] mt-0.5 select-all">
            {minuta.numero}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <ModalShell
        open={open}
        title={`CT-e / Minuta ${minuta.numero}${showSuccessBanner ? ' emitida' : ''}`}
        subtitle="DACTE completo com transportadora, remetente, destinatário, valores de carga/frete e código de barras"
        onClose={onClose}
        maxWidth="max-w-3xl"
      >
        <div>
          {showSuccessBanner && (
            <div className="flex items-center gap-2 text-emerald-800 bg-emerald-50 border border-emerald-300 px-3 py-1.5 rounded-[2px] text-xs font-semibold mb-3 no-print">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                CT-e / Minuta gravada com sucesso{minuta.coletaNumero ? ` e vinculada à coleta ${minuta.coletaNumero}` : ''}. Enviada ao Rastreamento (#126).
              </span>
            </div>
          )}

          {documentSheet}

          <div className="flex flex-wrap justify-end gap-2 mt-4 no-print">
            {onOpenLabels && (
              <button
                type="button"
                onClick={() => onOpenLabels(minuta)}
                className={btnSecondaryCls}
              >
                <Barcode className="w-3.5 h-3.5" />
                Imprimir etiquetas
              </button>
            )}
            <button type="button" onClick={() => window.print()} className={btnSecondaryCls}>
              <Printer className="w-3.5 h-3.5" />
              Imprimir DACTE
            </button>
            {onGoToTracking && (
              <button type="button" onClick={onGoToTracking} className={btnSecondaryCls}>
                Rastreamento (#126)
              </button>
            )}
            {onGoToTripRead && (
              <button type="button" onClick={onGoToTripRead} className={btnPrimaryCls}>
                <Truck className="w-3.5 h-3.5" />
                Ler na Viagem (#131)
              </button>
            )}
          </div>
        </div>
      </ModalShell>

      <div className="print-only p-6">{documentSheet}</div>
    </>
  );
}
