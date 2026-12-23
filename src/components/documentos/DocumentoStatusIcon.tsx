import React from 'react';
import { MinutaStatus } from '../../lib/types';

export function DocumentoStatusIcon({
  status,
  hasOpenOcc,
  title,
  className = 'w-4 h-4 shrink-0',
}: {
  status: MinutaStatus;
  hasOpenOcc?: boolean;
  title?: string;
  className?: string;
}) {
  if (status === 'cancelada') {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Cancelada'}>
        {title ? <title>{title}</title> : null}
        <circle cx="8" cy="8" r="6.8" fill="#D93025" stroke="#8C1D18" strokeWidth="1" />
        <path d="M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (status === 'entregue') {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Entregue'}>
        {title ? <title>{title}</title> : null}
        <circle cx="8" cy="8" r="6.8" fill="#4E7E36" stroke="#2D4D1E" strokeWidth="1" />
        <path d="M4.6 8.2l2.2 2.3 4.6-4.8" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (status === 'ocorrencia' || hasOpenOcc) {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Ocorrência'}>
        {title ? <title>{title}</title> : null}
        <path d="M8 1.5l6.8 12.2H1.2z" fill="#F7D72E" stroke="#9A7600" strokeWidth="1" strokeLinejoin="round" />
        <path d="M8 5.4v4" stroke="#222" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="8" cy="11.6" r="1" fill="#222" />
      </svg>
    );
  }

  if (status === 'em_transito' || status === 'saiu_entrega') {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Em trânsito'}>
        {title ? <title>{title}</title> : null}
        <rect x="1.3" y="4.5" width="8" height="6.2" rx="0.8" fill={status === 'saiu_entrega' ? '#F26522' : '#2B6CB0'} stroke="#1A365D" strokeWidth="0.9" />
        <path d="M9.3 6.2h3.1l2 2.3v2.2h-5.1z" fill="#E8F1FA" stroke="#1A365D" strokeWidth="0.9" strokeLinejoin="round" />
        <circle cx="4.3" cy="11.8" r="1.6" fill="#334155" />
        <circle cx="12.1" cy="11.8" r="1.6" fill="#334155" />
      </svg>
    );
  }

  // emitida / pendente (exact yellow warning triangle icon from Image 1)
  return (
    <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Pendente'}>
      {title ? <title>{title}</title> : null}
      <path d="M8 1.5l6.8 12.2H1.2z" fill="#F7D72E" stroke="#8C6D00" strokeWidth="1" strokeLinejoin="round" />
      <path d="M8 5.4v4" stroke="#222" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="11.6" r="1" fill="#222" />
    </svg>
  );
}

export function getMinutaErpStatusLabel(status: MinutaStatus): string {
  switch (status) {
    case 'emitida':
      return 'Pendente';
    case 'em_transito':
      return 'Em Trânsito';
    case 'saiu_entrega':
      return 'Saiu p/ Entrega';
    case 'entregue':
      return 'Entregue';
    case 'ocorrencia':
      return 'Pendente (Ocorrência)';
    case 'cancelada':
      return 'Cancelado';
  }
}

export function getMinutaCreatedAt(m: { createdAt?: unknown; previsaoEntrega?: string }): {
  isoDate: string;
  dateBR: string;
  timeBR: string;
} {
  const raw = m.createdAt as { toDate?: () => Date; seconds?: number } | undefined;
  let d: Date | null = null;
  if (raw && typeof raw.toDate === 'function') d = raw.toDate();
  else if (raw && typeof raw.seconds === 'number') d = new Date(raw.seconds * 1000);
  if (d) {
    const isoDate = d.toISOString().slice(0, 10);
    const dateBR = d.toLocaleDateString('pt-BR');
    const timeBR = d.toLocaleTimeString('pt-BR', { hour12: false });
    return { isoDate, dateBR, timeBR };
  }
  const iso = m.previsaoEntrega || '';
  const parts = iso.split('-');
  const dateBR = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso || '—';
  return { isoDate: iso, dateBR, timeBR: '00:00:00' };
}
