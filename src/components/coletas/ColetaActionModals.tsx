import React, { useEffect, useState } from 'react';
import { Barcode, Copy, Mail, Paperclip, Truck, X } from 'lucide-react';
import { Coleta, Driver, Manifesto, Minuta, Vehicle } from '../../lib/types';
import { parseNfeBarcode } from '../../lib/tmsUtils';
import {
  copyTextToClipboard,
  formatColetaClipboardText,
  getColetaStatusLabelERP,
  xpInputCls,
  xpLabelCls,
  xpSelectCls,
  xpTextareaCls,
} from './coletaDesktopHelpers';

function DesktopDialogFrame({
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
    <div className="fixed inset-0 z-[125] bg-slate-900/45 flex items-center justify-center p-3">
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

export function DispatchColetaModal({
  open,
  coleta,
  drivers,
  vehicles,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  coleta: Coleta | null;
  drivers: Driver[];
  vehicles: Vehicle[];
  busy: boolean;
  onConfirm: (motoristaNome: string, veiculoPlaca: string, status: 'agendada' | 'em_rota') => Promise<void>;
  onClose: () => void;
}) {
  const [driver, setDriver] = useState('');
  const [plate, setPlate] = useState('');
  const [targetStatus, setTargetStatus] = useState<'agendada' | 'em_rota'>('em_rota');

  useEffect(() => {
    if (coleta) {
      setDriver(coleta.motoristaNome || '');
      setPlate(coleta.veiculoPlaca || '');
      setTargetStatus(coleta.status === 'pendente' ? 'em_rota' : 'em_rota');
    }
  }, [coleta]);

  if (!coleta) return null;

  return (
    <DesktopDialogFrame
      open={open}
      title={`Despachar Coleta — ${coleta.numero}`}
      onClose={onClose}
    >
      <div className="space-y-2.5 text-[11px]">
        <div className="bg-white border border-[#9BB6D3] p-2">
          <div className="font-bold text-[#142840]">{coleta.solicitante}</div>
          <div className="text-slate-700">{coleta.endereco} — {coleta.cidadeUf}</div>
        </div>
        <div>
          <label className={xpLabelCls}>Motorista:</label>
          <select
            value={driver}
            onChange={(e) => setDriver(e.target.value)}
            className={xpSelectCls}
          >
            <option value="">Selecione...</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.nome}>{d.nome}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={xpLabelCls}>Placa do Veículo:</label>
          <select
            value={plate}
            onChange={(e) => setPlate(e.target.value)}
            className={`${xpSelectCls} font-mono`}
          >
            <option value="">Selecione...</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.placa}>{v.placa} — {v.modelo}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={xpLabelCls}>Novo Status:</label>
          <select
            value={targetStatus}
            onChange={(e) => setTargetStatus(e.target.value as 'agendada' | 'em_rota')}
            className={xpSelectCls}
          >
            <option value="agendada">Ag. Distribuição (Agendada)</option>
            <option value="em_rota">Em Trânsito (Em rota)</option>
          </select>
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
            onClick={() => void onConfirm(driver, plate, targetStatus)}
            className="h-[24px] px-3 border border-[#2D5580] bg-gradient-to-b from-[#4C8CC9] to-[#2B68A6] text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Truck className="w-3.5 h-3.5" />
            {busy ? 'Salvando...' : 'Confirmar Despacho'}
          </button>
        </div>
      </div>
    </DesktopDialogFrame>
  );
}

export function EmailColetaModal({
  open,
  coleta,
  onNotify,
  onClose,
}: {
  open: boolean;
  coleta: Coleta | null;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onClose: () => void;
}) {
  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  useEffect(() => {
    if (coleta) {
      const label = getColetaStatusLabelERP(
        coleta.status,
        Boolean(coleta.motoristaNome || coleta.veiculoPlaca),
      );
      setToEmail(coleta.contatoEmail || '');
      setSubject(`Pedido de Coleta ${coleta.numero} — ${coleta.solicitante}`);
      setBody(formatColetaClipboardText(coleta, label));
    }
  }, [coleta]);

  if (!coleta) return null;

  const mailtoHref = `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <DesktopDialogFrame
      open={open}
      title={`Enviar E-mail — Coleta ${coleta.numero}`}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-2 text-[11px]">
        <div>
          <label className={xpLabelCls}>Para (e-mail):</label>
          <input
            type="email"
            value={toEmail}
            onChange={(e) => setToEmail(e.target.value)}
            placeholder="cliente@empresa.com.br"
            className={xpInputCls}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Assunto:</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className={xpInputCls}
          />
        </div>
        <div>
          <label className={xpLabelCls}>Mensagem:</label>
          <textarea
            rows={10}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className={`${xpTextareaCls} font-mono`}
          />
        </div>
        <div className="flex justify-between gap-2 pt-2 border-t border-[#B0C6DF]">
          <button
            type="button"
            onClick={async () => {
              const ok = await copyTextToClipboard(`${subject}\n\n${body}`);
              onNotify(
                ok ? 'Texto do pedido copiado para a área de transferência!' : 'Não foi possível copiar.',
                ok ? 'success' : 'error',
              );
            }}
            className="h-[24px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copiar Texto
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-[24px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
            >
              Fechar
            </button>
            <a
              href={mailtoHref}
              onClick={() => onNotify('Abrindo cliente de e-mail padrão...')}
              className="h-[24px] px-3 border border-[#2D5580] bg-gradient-to-b from-[#4C8CC9] to-[#2B68A6] text-white font-semibold inline-flex items-center gap-1"
            >
              <Mail className="w-3.5 h-3.5" />
              Abrir E-mail
            </a>
          </div>
        </div>
      </div>
    </DesktopDialogFrame>
  );
}

export function AttachmentsColetaModal({
  open,
  coleta,
  linkedMinuta,
  linkedManifesto,
  busy,
  onSaveNfe,
  onClose,
}: {
  open: boolean;
  coleta: Coleta | null;
  linkedMinuta: Minuta | null;
  linkedManifesto: Manifesto | null;
  busy: boolean;
  onSaveNfe: (chaveNfe: string) => Promise<void>;
  onClose: () => void;
}) {
  const [nfe, setNfe] = useState('');

  useEffect(() => {
    setNfe(coleta?.chaveNfe || '');
  }, [coleta]);

  if (!coleta) return null;
  const terminal = coleta.status === 'coletada' || coleta.status === 'cancelada';
  const parsed = nfe.trim() ? parseNfeBarcode(nfe) : null;

  return (
    <DesktopDialogFrame
      open={open}
      title={`Anexos & Vínculos — Coleta ${coleta.numero}`}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-3 text-[11px]">
        <div className="bg-white border border-[#9BB6D3] p-2.5 space-y-1.5">
          <div className="font-bold text-[#142840] flex items-center gap-1.5">
            <Paperclip className="w-3.5 h-3.5 text-[#2B68A6]" />
            Documentos Vinculados
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <span className="text-slate-600 block">CT-e / Minuta (#001):</span>
              <span className="font-mono font-bold text-[#1565C0]">
                {linkedMinuta ? linkedMinuta.numero : 'Nenhum vinculado'}
              </span>
            </div>
            <div>
              <span className="text-slate-600 block">Viagem / MDF-e (#129):</span>
              <span className="font-mono font-bold text-[#1565C0]">
                {linkedManifesto ? `${linkedManifesto.numero} (${linkedManifesto.veiculoPlaca})` : 'Nenhuma vinculada'}
              </span>
            </div>
            <div>
              <span className="text-slate-600 block">Cotação Origem (#210):</span>
              <span className="font-mono font-bold text-[#C2410C]">
                {coleta.origemCotacaoNumero || '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-600 block">ACT / Série:</span>
              <span className="font-mono font-bold text-[#142840]">
                {coleta.numeroAct ? `${coleta.numeroAct}${coleta.serieAct ? `-${coleta.serieAct}` : ''}` : '—'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label className={xpLabelCls}>Chave / Número da NF-e vinculada:</label>
          <div className="relative">
            <Barcode className="w-3.5 h-3.5 text-[#F26522] absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              maxLength={44}
              disabled={terminal}
              value={nfe}
              onChange={(e) => setNfe(e.target.value)}
              placeholder="Chave 44 dígitos ou número da NF-e"
              className={`${xpInputCls} pl-6 font-mono`}
            />
          </div>
          {parsed?.isChave44 && (
            <div className="text-[10px] text-emerald-800 font-semibold">
              NF-e nº {parsed.numeroNfe} · UF {parsed.uf} · CNPJ {parsed.cnpjFormatted}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#B0C6DF]">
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
              onClick={() => void onSaveNfe(nfe.replace(/\D/g, '') || nfe.trim())}
              className="h-[24px] px-3 border border-[#2D5580] bg-gradient-to-b from-[#4C8CC9] to-[#2B68A6] text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Salvando...' : 'Salvar NF-e'}
            </button>
          )}
        </div>
      </div>
    </DesktopDialogFrame>
  );
}

export function ConfirmColetaActionModal({
  open,
  title,
  message,
  confirmLabel,
  danger = true,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  busy: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <DesktopDialogFrame open={open} title={title} onClose={onClose} maxWidth="max-w-sm">
      <div className="space-y-3 text-[11px]">
        <p className="text-[#142840] leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#B0C6DF]">
          <button
            type="button"
            onClick={onClose}
            className="h-[24px] px-3 border border-[#7F9DB9] bg-gradient-to-b from-[#F4F8FC] to-[#CFE0F2] text-[#142840] font-semibold cursor-pointer"
          >
            Não
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`h-[24px] px-3 text-white font-semibold cursor-pointer disabled:opacity-50 ${
              danger
                ? 'border border-[#8C1D18] bg-gradient-to-b from-[#E56258] to-[#B91C1C]'
                : 'border border-[#2D4D1E] bg-gradient-to-b from-[#6CA64C] to-[#3F7326]'
            }`}
          >
            {busy ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </DesktopDialogFrame>
  );
}
