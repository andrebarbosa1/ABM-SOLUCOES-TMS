import React from 'react';

/**
 * Medidor estilo velocímetro (gauge) característico do dashboard do Brudam TMS.
 */
export function GaugeMeter({
  label,
  value,
  subtitle,
  color,
}: {
  label: string;
  value: number;
  subtitle: string;
  color: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  // Ângulo de -90° (esquerda) a +90° (direita)
  const angleDeg = -90 + (pct / 100) * 180;
  const radius = 58;
  const cx = 75;
  const cy = 72;

  const arcPath = (startPct: number, endPct: number) => {
    const startRad = (Math.PI * (180 - startPct * 1.8)) / 180;
    const endRad = (Math.PI * (180 - endPct * 1.8)) / 180;
    const x1 = cx + radius * Math.cos(startRad);
    const y1 = cy - radius * Math.sin(startRad);
    const x2 = cx + radius * Math.cos(endRad);
    const y2 = cy - radius * Math.sin(endRad);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  return (
    <div className="bg-white border border-[#D4DCE4] rounded p-4 flex flex-col items-center text-center">
      <div className="text-xs font-semibold text-[#232E36] mb-1">{label}</div>
      <svg
        viewBox="0 0 150 92"
        className="w-40 h-24 overflow-visible"
        role="img"
        aria-label={`${label}: ${pct}%`}
      >
        {/* Faixa de fundo (vermelho / amarelo / verde) igual ao medidor operacional */}
        <path d={arcPath(0, 35)} fill="none" stroke="#FEE2E2" strokeWidth="11" strokeLinecap="butt" />
        <path d={arcPath(35, 70)} fill="none" stroke="#FEF3C7" strokeWidth="11" strokeLinecap="butt" />
        <path d={arcPath(70, 100)} fill="none" stroke="#DCFCE7" strokeWidth="11" strokeLinecap="butt" />

        {/* Progresso ativo */}
        {pct > 0 && (
          <path
            d={arcPath(0, pct)}
            fill="none"
            stroke={color}
            strokeWidth="11"
            strokeLinecap="round"
          />
        )}

        {/* Ponteiro */}
        <g transform={`rotate(${angleDeg} ${cx} ${cy})`}>
          <line x1={cx} y1={cy} x2={cx} y2={cy - 44} stroke="#232E36" strokeWidth="2.5" strokeLinecap="round" />
        </g>
        <circle cx={cx} cy={cy} r="5" fill="#232E36" />
        <circle cx={cx} cy={cy} r="2" fill="#FFFFFF" />

        {/* Valor percentual */}
        <text
          x={cx}
          y={cy + 18}
          textAnchor="middle"
          className="font-mono font-bold fill-[#232E36]"
          fontSize="16"
        >
          {pct}%
        </text>
      </svg>
      <div className="text-[11px] text-slate-500 mt-1">{subtitle}</div>
    </div>
  );
}
