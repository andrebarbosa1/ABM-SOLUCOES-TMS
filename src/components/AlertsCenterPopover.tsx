import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  DollarSign,
  Truck,
} from 'lucide-react';
import { AlertCategory, AlertSeverity, WorkspaceAlertsSummary } from '../lib/alerts';
import { ScreenCode } from '../lib/types';

type AlertFilterTab = 'todos' | AlertCategory;

const SEVERITY_TEXT_CLS: Record<AlertSeverity, string> = {
  critico: 'text-red-700 font-bold',
  atencao: 'text-amber-700 font-bold',
  pendente: 'text-[#1565C0] font-semibold',
};

function CategoryIcon({ category, severity }: { category: AlertCategory; severity: AlertSeverity }) {
  const color =
    severity === 'critico'
      ? 'text-red-600'
      : severity === 'atencao'
        ? 'text-amber-600'
        : 'text-[#1565C0]';
  if (category === 'vencimentos') return <CalendarClock className={`w-3.5 h-3.5 ${color} shrink-0 mt-0.5`} />;
  if (category === 'financeiro') return <DollarSign className={`w-3.5 h-3.5 ${color} shrink-0 mt-0.5`} />;
  if (category === 'operacao') return <Truck className={`w-3.5 h-3.5 ${color} shrink-0 mt-0.5`} />;
  return <AlertTriangle className={`w-3.5 h-3.5 ${color} shrink-0 mt-0.5`} />;
}

export function AlertsCenterPopover({
  alerts,
  open,
  onToggle,
  onClose,
  onNavigate,
  compact = false,
}: {
  alerts: WorkspaceAlertsSummary;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onNavigate: (target: ScreenCode) => void;
  compact?: boolean;
}) {
  const [tab, setTab] = useState<AlertFilterTab>('todos');

  const visibleItems = useMemo(() => {
    const base = tab === 'todos' ? alerts.items : alerts.items.filter((i) => i.category === tab);
    return base.slice(0, 40);
  }, [alerts.items, tab]);

  const badgeBg = alerts.criticalCount > 0 ? 'bg-red-600' : 'bg-[#D95314]';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        title={
          alerts.criticalCount > 0
            ? `${alerts.totalCount} alerta(s) · ${alerts.criticalCount} crítico(s)`
            : 'Central de Alertas e Vencimentos'
        }
        aria-label="Abrir central de alertas"
        className={`relative inline-flex items-center justify-center brudam-desk-btn rounded-[2px] cursor-pointer ${
          compact ? 'h-[21px] w-[24px]' : 'p-1.5'
        }`}
      >
        <Bell className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-[#173049]`} />
        {alerts.totalCount > 0 && (
          <span
            className={`absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-[2px] ${badgeBg} text-white text-[8px] font-bold font-mono tabular-nums flex items-center justify-center leading-none border border-white`}
          >
            {alerts.totalCount > 99 ? '99+' : alerts.totalCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 w-[340px] max-w-[calc(100vw-24px)] bg-[#F6F9FC] border border-[#7E98B7] rounded-[2px] brudam-window-shadow z-[80] overflow-hidden">
          <div className="brudam-titlebar-active px-2.5 py-1.5 flex items-center justify-between text-[11px] font-bold">
            <span>Central de Alertas e Vencimentos</span>
            <span className="font-mono tabular-nums text-[#0E233A]">
              {alerts.totalCount}
              {alerts.criticalCount > 0 && (
                <span className="text-red-700 ml-1">· {alerts.criticalCount} crít.</span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-0.5 px-1.5 py-1 bg-[#E8F0F9] border-b border-[#C5D5E8] text-[10px]">
            {(
              [
                { key: 'todos', label: 'Todos', count: alerts.totalCount },
                { key: 'vencimentos', label: 'Vencimentos', count: alerts.vencimentosCount },
                { key: 'financeiro', label: 'Financeiro', count: alerts.financeiroCount },
                { key: 'operacao', label: 'Operação', count: alerts.operacaoCount },
              ] as Array<{ key: AlertFilterTab; label: string; count: number }>
            ).map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`flex-1 py-1 px-1 rounded-[2px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#0F2438] border border-[#94ACC7]'
                      : 'text-[#45607B] hover:text-[#0F2438] border border-transparent'
                  }`}
                >
                  {t.label}{' '}
                  <span className="font-mono tabular-nums opacity-80">{t.count}</span>
                </button>
              );
            })}
          </div>

          <div className="max-h-80 overflow-y-auto brudam-scroll bg-white divide-y divide-[#E4ECF5]">
            {visibleItems.length === 0 ? (
              <div className="p-5 text-[11px] text-[#45607B] text-center">
                Nenhum alerta nesta categoria.
              </div>
            ) : (
              visibleItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(item.target);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-[#EDF4FB] flex items-start gap-2 transition-colors cursor-pointer"
                >
                  <CategoryIcon category={item.category} severity={item.severity} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#0F2438] truncate">
                        {item.title}
                      </span>
                      <span className={`text-[10px] shrink-0 whitespace-nowrap ${SEVERITY_TEXT_CLS[item.severity]}`}>
                        {item.kindLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#45607B] truncate mt-0.5">
                      {item.detail}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
