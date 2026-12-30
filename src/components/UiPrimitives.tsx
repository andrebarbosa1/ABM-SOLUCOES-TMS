import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Star, X } from 'lucide-react';

export function Panel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-white border border-[#94ACC7] rounded-[2px] ${className}`}>
      {children}
    </div>
  );
}

export function PageHeader({
  code,
  moduleName,
  title,
  description,
  actions,
  isFavorite,
  onToggleFavorite,
}: {
  code: string;
  moduleName: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}) {
  return (
    <div className="bg-gradient-to-b from-[#F2F6FB] to-[#DDE7F3] border border-[#94ACC7] rounded-[2px] px-3 py-2 mb-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="min-w-0 flex items-center gap-2.5">
        <span className="font-mono tabular-nums text-[11px] font-bold px-1.5 py-0.5 bg-[#243C54] text-white rounded-[2px] shrink-0">
          #{code}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="text-[14px] font-bold text-[#0F2438] leading-tight truncate">
              {title}
            </h1>
            <span className="text-[11px] text-[#45607B] hidden md:inline shrink-0">
              · {moduleName}
            </span>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                title={isFavorite ? 'Remover da barra de ferramentas' : 'Fixar na barra de ferramentas'}
                aria-label={isFavorite ? 'Remover dos favoritos' : 'Fixar nos favoritos'}
                className={`inline-flex items-center p-0.5 rounded-[2px] transition-colors cursor-pointer shrink-0 ${
                  isFavorite
                    ? 'text-[#F26522] bg-orange-50'
                    : 'text-slate-500 hover:text-[#F26522] hover:bg-white/70'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#F26522]' : ''}`} />
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#354E68] truncate">{description}</p>
        </div>
      </div>
      {actions && <div className="flex items-center gap-1.5 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}

export function SortHeader({
  label,
  active,
  dir,
  onClick,
  align = 'left',
}: {
  label: string;
  active: boolean;
  dir: 'asc' | 'desc';
  onClick: () => void;
  align?: 'left' | 'right';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 hover:text-[#F9C66B] transition-colors cursor-pointer ${
        align === 'right' ? 'flex-row-reverse' : ''
      }`}
    >
      <span>{label}</span>
      {active ? (
        dir === 'asc' ? (
          <ArrowUp className="w-3 h-3 text-[#F5B942]" />
        ) : (
          <ArrowDown className="w-3 h-3 text-[#F5B942]" />
        )
      ) : (
        <ArrowUpDown className="w-3 h-3 opacity-50" />
      )}
    </button>
  );
}

export function KpiMetric({
  label,
  value,
  meta,
  accentClass = 'text-[#1E3246]',
}: {
  label: string;
  value: string;
  meta?: string;
  accentClass?: string;
}) {
  return (
    <div className="bg-white border border-[#94ACC7] rounded-[2px] px-3 py-2.5">
      <div className="text-[11px] font-semibold text-[#354E68]">{label}</div>
      <div className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${accentClass}`}>
        {value}
      </div>
      {meta && <div className="text-[11px] text-slate-600 mt-0.5">{meta}</div>}
    </div>
  );
}

export function StatusText({
  label,
  colorClass,
}: {
  label: string;
  colorClass: string;
}) {
  return (
    <span className={`text-[11px] font-bold whitespace-nowrap ${colorClass}`}>
      {label}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-10 px-6 text-center bg-[#F8FAFD]">
      <h3 className="text-xs font-bold text-[#1E3246]">{title}</h3>
      <p className="text-[11px] text-[#45607B] mt-1 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className={`mt-3 ${btnPrimaryCls}`}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ModalShell({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[70] bg-[#162638]/35 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} bg-[#EBF1F8] border border-[#5B7A9E] brudam-window-shadow rounded-[2px] max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="brudam-titlebar-active flex items-center justify-between gap-3 px-2.5 py-1.5 select-none shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-4 h-4 rounded-[2px] bg-[#F26522] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
              B
            </span>
            <div className="min-w-0 flex items-baseline gap-2">
              <h2 className="text-[12px] font-bold text-[#0E233A] truncate">{title}</h2>
              {subtitle && (
                <span className="text-[11px] text-[#35516E] truncate hidden sm:inline">
                  — {subtitle}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="w-6 h-5 rounded-[2px] brudam-win-btn brudam-win-btn-close flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="p-3.5 bg-[#F2F6FB] overflow-y-auto brudam-scroll">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  required,
  children,
  hint,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold text-[#173049] mb-0.5">
        {label}
        {required && <span className="text-red-600 ml-0.5">*</span>}
      </span>
      {children}
      {hint && <span className="block text-[10px] text-[#4B637C] mt-0.5">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full h-[30px] px-2.5 text-[12px] text-[#0F172A] placeholder:text-slate-400 bg-white border border-[#94ACC7] rounded-[2px] focus:outline-none focus:ring-1 focus:ring-[#F26522] focus:border-[#F26522] transition-colors disabled:bg-slate-100 disabled:text-slate-500';

export const btnPrimaryCls =
  'inline-flex items-center justify-center gap-1.5 h-[30px] px-3.5 text-[12px] font-bold text-white bg-gradient-to-b from-[#FF7B3B] to-[#E55615] border border-[#C2410C] rounded-[2px] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] hover:from-[#F26522] hover:to-[#C8470F] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const btnSecondaryCls =
  'inline-flex items-center justify-center gap-1.5 h-[30px] px-3 text-[12px] font-semibold text-[#16304A] brudam-desk-btn rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const tableHeadRowCls =
  'bg-[#232E36] text-white text-[11px] font-semibold tracking-wide';

export const tableCellCls =
  'py-2 px-3 text-[12px] text-[#1E293B] align-middle';

export const segmentedTrackCls =
  'inline-flex items-center gap-0.5 p-0.5 bg-[#E6EEF7] border border-[#B5C8DE] rounded-[2px]';

export function segmentedBtnCls(active: boolean): string {
  return `h-[24px] px-2.5 text-[11px] font-semibold rounded-[2px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
    active
      ? 'bg-white text-[#0F2438] shadow-sm border border-[#94ACC7]'
      : 'text-[#45607B] hover:text-[#0F2438] border border-transparent'
  }`;
}
