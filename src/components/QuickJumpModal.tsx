import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft } from 'lucide-react';
import { SCREENS } from '../lib/tmsUtils';
import { ScreenCode } from '../lib/types';

export function QuickJumpModal({
  open,
  onClose,
  onSelect,
  allowedCodes,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (code: ScreenCode) => void;
  allowedCodes?: ScreenCode[];
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const availableScreens = useMemo(() => {
    if (!allowedCodes || allowedCodes.length === 0) return SCREENS;
    const set = new Set(allowedCodes);
    return SCREENS.filter((s) => set.has(s.code));
  }, [allowedCodes]);

  const filtered = useMemo(() => {
    const q = query.trim().replace(/^#/, '').toLowerCase();
    if (!q) return availableScreens;
    return availableScreens.filter(
      (s) =>
        s.code.includes(q) ||
        s.label.toLowerCase().includes(q) ||
        s.module.toLowerCase().includes(q) ||
        s.keywords.includes(q),
    );
  }, [query, availableScreens]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      onSelect(filtered[activeIndex].code);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#162638]/35 flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Executar rotina"
    >
      <div
        className="w-full max-w-lg bg-[#EBF1F8] border border-[#5B7A9E] rounded-[2px] overflow-hidden brudam-window-shadow"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="brudam-titlebar-active px-2.5 py-1.5 flex items-center justify-between select-none">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-[2px] bg-[#F26522] text-white text-[10px] font-extrabold flex items-center justify-center">
              B
            </span>
            <span className="text-[12px] font-bold text-[#0E233A]">
              Executar Rotina (#Atalho)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[10px] font-mono font-bold text-[#173049] brudam-desk-btn rounded-[2px] px-1.5 py-0.5 cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div className="flex items-center gap-2 px-3 py-2 bg-[#F4F7FC] border-b border-[#9EB4CF]">
          <Search className="w-4 h-4 text-[#45607B] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Digite #001, 126, 130, 382 ou o nome da rotina..."
            className="w-full px-2 py-1 text-xs text-[#0F172A] placeholder:text-slate-500 bg-white border border-[#8EA4BE] rounded-[2px] focus:outline-none focus:border-[#F26522]"
          />
        </div>

        <div className="max-h-80 overflow-y-auto brudam-scroll bg-white divide-y divide-[#E4ECF5]">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#45607B]">
              Nenhuma tela encontrada para "{query}".
            </div>
          ) : (
            filtered.map((screen, idx) => (
              <button
                key={screen.code}
                type="button"
                onClick={() => {
                  onSelect(screen.code);
                  onClose();
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left transition-colors cursor-pointer ${
                  idx === activeIndex
                    ? 'bg-[#0078D7] text-white'
                    : 'hover:bg-[#E7F0FA] text-[#0F172A]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono tabular-nums text-[11px] font-bold w-10 shrink-0 ${
                      idx === activeIndex ? 'text-[#FFE09E]' : 'text-[#F26522]'
                    }`}
                  >
                    #{screen.code}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{screen.label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        idx === activeIndex ? 'text-blue-100' : 'text-[#4B637C]'
                      }`}
                    >
                      {screen.module} · {screen.description}
                    </div>
                  </div>
                </div>
                {idx === activeIndex && (
                  <CornerDownLeft className="w-3.5 h-3.5 text-white shrink-0" />
                )}
              </button>
            ))
          )}
        </div>

        <div className="px-3 py-1.5 bg-[#DCE6F2] border-t border-[#9EB4CF] flex items-center justify-between text-[11px] text-[#28425C]">
          <span>Use as setas e pressione Enter</span>
          <span className="font-mono font-semibold">Ctrl + Espaço</span>
        </div>
      </div>
    </div>
  );
}
