import React, { useRef } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';

export interface MdiWindowGeom {
  x: number;
  y: number;
  w: number;
  h: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
}

export function MdiWindow({
  code,
  title,
  moduleName,
  geom,
  isActive,
  isMobile,
  hideWhenInactive = false,
  workspaceRef,
  onFocus,
  onMinimize,
  onToggleMaximize,
  onClose,
  onMoveResize,
  children,
}: {
  code: string;
  title: string;
  moduleName: string;
  geom: MdiWindowGeom;
  isActive: boolean;
  isMobile: boolean;
  hideWhenInactive?: boolean;
  workspaceRef: React.RefObject<HTMLDivElement | null>;
  onFocus: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onMoveResize: (next: Partial<Pick<MdiWindowGeom, 'x' | 'y' | 'w' | 'h'>>) => void;
  children: React.ReactNode;
}) {
  const dragStateRef = useRef<{
    kind: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const isEffectiveMax = isMobile || geom.maximized;

  const handlePointerDownHeader = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus();
    if (isEffectiveMax) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      kind: 'move',
      startX: e.clientX,
      startY: e.clientY,
      origX: geom.x,
      origY: geom.y,
      origW: geom.w,
      origH: geom.h,
    };
  };

  const handlePointerMoveHeader = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || st.kind !== 'move') return;
    const rect = workspaceRef.current?.getBoundingClientRect();
    const maxW = rect ? rect.width : 1200;
    const maxH = rect ? rect.height : 700;
    const nx = Math.max(-st.origW + 180, Math.min(maxW - 180, st.origX + (e.clientX - st.startX)));
    const ny = Math.max(0, Math.min(maxH - 34, st.origY + (e.clientY - st.startY)));
    onMoveResize({ x: nx, y: ny });
  };

  const handlePointerUpHeader = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.kind === 'move') {
      dragStateRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handlePointerDownResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || isEffectiveMax) return;
    e.stopPropagation();
    onFocus();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      kind: 'resize',
      startX: e.clientX,
      startY: e.clientY,
      origX: geom.x,
      origY: geom.y,
      origW: geom.w,
      origH: geom.h,
    };
  };

  const handlePointerMoveResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || st.kind !== 'resize') return;
    const rect = workspaceRef.current?.getBoundingClientRect();
    const maxW = rect ? rect.width - st.origX : 1400;
    const maxH = rect ? rect.height - st.origY : 800;
    const nw = Math.max(420, Math.min(Math.max(420, maxW), st.origW + (e.clientX - st.startX)));
    const nh = Math.max(260, Math.min(Math.max(260, maxH), st.origH + (e.clientY - st.startY)));
    onMoveResize({ w: nw, h: nh });
  };

  const handlePointerUpResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.kind === 'resize') {
      dragStateRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  // Mantém a tela montada mesmo minimizada ou inativa (preserva rascunhos de digitação)
  const hiddenClass =
    geom.minimized || ((isMobile || hideWhenInactive) && isEffectiveMax && !isActive)
      ? 'hidden'
      : 'flex';

  const containerStyle: React.CSSProperties = isEffectiveMax
    ? {
        position: 'absolute',
        inset: 0,
        zIndex: geom.zIndex,
      }
    : {
        position: 'absolute',
        left: `${Math.round(geom.x)}px`,
        top: `${Math.round(geom.y)}px`,
        width: `${Math.round(geom.w)}px`,
        height: `${Math.round(geom.h)}px`,
        zIndex: geom.zIndex,
      };

  return (
    <section
      style={containerStyle}
      onPointerDown={() => {
        if (!isActive) onFocus();
      }}
      className={`${hiddenClass} flex-col bg-[#EBF1F8] overflow-hidden ${
        isEffectiveMax
          ? 'border-0'
          : isActive
            ? 'border-2 border-[#4A6F98] rounded-[3px] brudam-window-shadow'
            : 'border border-[#89A0B9] rounded-[3px] shadow-md'
      }`}
      aria-label={`${title} (${code})`}
    >
      {/* Classic Brudam / Windows MDI Title Bar */}
      <div
        onPointerDown={handlePointerDownHeader}
        onPointerMove={handlePointerMoveHeader}
        onPointerUp={handlePointerUpHeader}
        onDoubleClick={() => {
          if (!isMobile) onToggleMaximize();
        }}
        className={`h-[26px] px-2 flex items-center justify-between gap-2 select-none shrink-0 no-print ${
          isActive || isEffectiveMax ? 'brudam-titlebar-active' : 'brudam-titlebar-inactive'
        } ${!isEffectiveMax ? 'cursor-move' : 'cursor-default'}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-4 h-4 rounded-[2px] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
              isActive || isEffectiveMax ? 'bg-[#F26522]' : 'bg-[#7A8DA2]'
            }`}
          >
            B
          </span>
          <span className="text-[11px] font-bold truncate">
            {title}
          </span>
          <span className="text-[10px] font-mono opacity-80 shrink-0 hidden sm:inline">
            [{code}]
          </span>
          <span className="text-[10px] opacity-65 truncate hidden lg:inline">
            — {moduleName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onMinimize}
            title="Minimizar janela"
            aria-label={`Minimizar ${title}`}
            className="w-[22px] h-[18px] rounded-[2px] brudam-win-btn flex items-center justify-center cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          {!isMobile && (
            <button
              type="button"
              onClick={onToggleMaximize}
              title={geom.maximized ? 'Restaurar para janela flutuante' : 'Maximizar janela'}
              aria-label={geom.maximized ? `Restaurar ${title}` : `Maximizar ${title}`}
              className="w-[22px] h-[18px] rounded-[2px] brudam-win-btn flex items-center justify-center cursor-pointer"
            >
              {geom.maximized ? (
                <Copy className="w-2.5 h-2.5" />
              ) : (
                <Square className="w-2.5 h-2.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Fechar tela"
            aria-label={`Fechar ${title}`}
            className="w-[26px] h-[19px] rounded-[2px] brudam-win-btn brudam-win-btn-close flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* Scrollable Inner Screen Content */}
      <div className="relative flex-1 min-h-0 overflow-auto brudam-scroll bg-[#DFE8F3] p-2">
        {children}
      </div>

      {!isActive && !isMobile && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[26px] bottom-0 brudam-inactive-veil z-10"
        />
      )}

      {/* Bottom-right resize grip for floating MDI windows */}
      {!isEffectiveMax && (
        <div
          onPointerDown={handlePointerDownResize}
          onPointerMove={handlePointerMoveResize}
          onPointerUp={handlePointerUpResize}
          title="Arraste para redimensionar"
          className="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize no-print flex items-end justify-end p-[2px]"
          aria-hidden="true"
        >
          <span className="block w-2 h-2 border-r-2 border-b-2 border-[#647E9C]/80" />
        </div>
      )}
    </section>
  );
}
