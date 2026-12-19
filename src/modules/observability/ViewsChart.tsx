import React, { useState } from 'react';
import { shortDate } from '../study/studyApi';
import type { ObservabilityMetrics } from './observabilityApi';

const WIDTH = 560;
const HEIGHT = 160;
const PAD = { top: 12, right: 8, bottom: 22, left: 32 };
const PLOT_W = WIDTH - PAD.left - PAD.right;
const PLOT_H = HEIGHT - PAD.top - PAD.bottom;
const BASE = PAD.top + PLOT_H;

/** Barras de uma série só; o valor do dia aparece ao passar o mouse ou focar. */
export const ViewsChart: React.FC<{ days: ObservabilityMetrics['days'] }> = ({ days }) => {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(4, ...days.map((d) => d.views));
  const step = 10 ** Math.floor(Math.log10(max));
  // Topo par, para a linha do meio também cair em um número inteiro.
  const top = Math.ceil(max / (2 * step)) * 2 * step;
  const slot = PLOT_W / days.length;
  const barW = Math.min(18, slot * 0.55);
  const y = (value: number) => BASE - (value / top) * PLOT_H;
  const labelEvery = days.length > 14 ? 5 : 1;
  const center = (i: number) => PAD.left + slot * i + slot / 2;
  const active = hover === null ? null : days[hover];

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Telas vistas por dia nos últimos ${days.length} dias`}
      >
        {[0, top / 2, top].map((value) => (
          <g key={value}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(value)} y2={y(value)} stroke={value ? '#e2e8f0' : '#cbd5e1'} />
            <text x={PAD.left - 6} y={y(value) + 3} textAnchor="end" className="fill-slate-500" fontSize={9}>
              {value.toLocaleString('pt-BR')}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = center(i) - barW / 2;
          const yTop = y(d.views);
          const r = Math.min(4, (BASE - yTop) / 2, barW / 2);
          return (
            <g key={d.day}>
              {d.views > 0 && (
                <path
                  d={`M${x},${BASE} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + barW - r} Q${x + barW},${yTop} ${x + barW},${yTop + r} V${BASE} Z`}
                  className={hover === i ? 'fill-blue-800' : 'fill-blue-600'}
                />
              )}
              {(days.length - 1 - i) % labelEvery === 0 && (
                <text x={center(i)} y={HEIGHT - 6} textAnchor="middle" className="fill-slate-500" fontSize={9}>
                  {shortDate(d.day)}
                </text>
              )}
              {/* Área de toque maior que a barra. */}
              <rect
                x={PAD.left + slot * i}
                y={PAD.top}
                width={slot}
                height={PLOT_H}
                fill="transparent"
                tabIndex={0}
                aria-label={`${shortDate(d.day)}: ${d.views} telas vistas, ${d.users} visitantes`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="focus:outline-none"
              />
            </g>
          );
        })}
      </svg>
      {active && hover !== null && (
        <div
          className="pointer-events-none absolute top-0 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] text-white shadow"
          style={{
            left: `${(center(hover) / WIDTH) * 100}%`,
            // Nas pontas o balão encosta na borda em vez de sair do cartão.
            transform: `translateX(-${(center(hover) / WIDTH) * 100}%)`,
          }}
        >
          <div className="font-medium">{shortDate(active.day)}</div>
          <div className="tabular-nums">
            {active.views} {active.views === 1 ? 'tela vista' : 'telas vistas'} · {active.users}{' '}
            {active.users === 1 ? 'visitante' : 'visitantes'}
          </div>
        </div>
      )}
    </div>
  );
};
