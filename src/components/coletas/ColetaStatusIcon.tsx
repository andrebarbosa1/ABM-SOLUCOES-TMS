import React from 'react';
import { ColetaStatus } from '../../lib/types';

export type ColetaVisualStatus =
  | 'elaboracao'
  | 'pendente'
  | 'agendada'
  | 'em_rota'
  | 'coletada'
  | 'coletada_vinculada'
  | 'cancelada';

export function resolveColetaVisualStatus(
  status: ColetaStatus,
  hasDriverOrPlate: boolean,
  hasLinkedMinuta: boolean,
): ColetaVisualStatus {
  if (status === 'cancelada') return 'cancelada';
  if (status === 'coletada') return hasLinkedMinuta ? 'coletada_vinculada' : 'coletada';
  if (status === 'em_rota') return 'em_rota';
  if (status === 'agendada') return 'agendada';
  return hasDriverOrPlate ? 'pendente' : 'elaboracao';
}

export function ColetaStatusIcon({
  visual,
  title,
  className = 'w-4 h-4 shrink-0',
}: {
  visual: ColetaVisualStatus;
  title?: string;
  className?: string;
}) {
  if (visual === 'cancelada') {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Cancelado'}>
        {title ? <title>{title}</title> : null}
        <circle cx="8" cy="8" r="6.8" fill="#D93025" stroke="#8C1D18" strokeWidth="1" />
        <path d="M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (visual === 'coletada' || visual === 'coletada_vinculada') {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Concluído'}>
        {title ? <title>{title}</title> : null}
        <circle cx="8" cy="8" r="6.8" fill="#4E7E36" stroke="#2D4D1E" strokeWidth="1" />
        <path d="M4.6 8.2l2.2 2.3 4.6-4.8" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        {visual === 'coletada_vinculada' && (
          <circle cx="12.5" cy="12.5" r="2.8" fill="#F5B82E" stroke="#7A5200" strokeWidth="0.8" />
        )}
      </svg>
    );
  }

  if (visual === 'pendente') {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Pendente'}>
        {title ? <title>{title}</title> : null}
        <circle cx="8" cy="8" r="6.8" fill="#F7D72E" stroke="#9E7E00" strokeWidth="1" />
        <path d="M8 4.2v4.6" stroke="#333" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="8" cy="11.5" r="1.1" fill="#333" />
      </svg>
    );
  }

  if (visual === 'em_rota') {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Em Trânsito'}>
        {title ? <title>{title}</title> : null}
        <rect x="1.5" y="4.5" width="8" height="6.2" rx="0.8" fill="#D9534F" stroke="#7D201D" strokeWidth="0.9" />
        <path d="M9.5 6.2h3l2 2.3v2.2h-5z" fill="#E8F1FA" stroke="#3D5E82" strokeWidth="0.9" strokeLinejoin="round" />
        <circle cx="4.5" cy="11.8" r="1.7" fill="#334155" stroke="#0F172A" strokeWidth="0.6" />
        <circle cx="12.2" cy="11.8" r="1.7" fill="#334155" stroke="#0F172A" strokeWidth="0.6" />
      </svg>
    );
  }

  if (visual === 'agendada') {
    return (
      <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Ag. Distribuição'}>
        {title ? <title>{title}</title> : null}
        <rect x="1.2" y="4.5" width="7.8" height="6" rx="0.8" fill="#7DA8D4" stroke="#2D5580" strokeWidth="0.9" />
        <path d="M9 6.2h2.8l2 2.3v2h-4.8z" fill="#DCEAF7" stroke="#2D5580" strokeWidth="0.9" strokeLinejoin="round" />
        <circle cx="4.2" cy="11.6" r="1.6" fill="#475569" stroke="#1E293B" strokeWidth="0.6" />
        <circle cx="11.7" cy="11.6" r="1.6" fill="#475569" stroke="#1E293B" strokeWidth="0.6" />
        <circle cx="12.8" cy="4.2" r="2.6" fill="#FFFFFF" stroke="#1E4E79" strokeWidth="0.8" />
        <path d="M12.8 2.9v1.4l1 .7" fill="none" stroke="#1E4E79" strokeWidth="0.8" strokeLinecap="round" />
      </svg>
    );
  }

  // elaboracao
  return (
    <svg viewBox="0 0 16 16" className={className} role="img" aria-label={title || 'Em Elaboração'}>
      {title ? <title>{title}</title> : null}
      <circle cx="7.4" cy="7.8" r="6" fill="#5A9BD4" stroke="#285884" strokeWidth="1" />
      <path d="M2.2 7.8h10.4M7.4 1.8c-2 2-2 10 0 12M7.4 1.8c2 2 2 10 0 12" fill="none" stroke="#DCEEFF" strokeWidth="0.8" />
      <path d="M9.5 11.8l3.8-3.8 1.4 1.4-3.8 3.8-1.9.5z" fill="#F4C542" stroke="#7A5200" strokeWidth="0.7" />
    </svg>
  );
}
