import React from 'react';
import type { ObservabilityMetrics } from './observabilityApi';

/** Mapa em blocos: um quadrado por estado, perto de onde ele fica. Assim os estados pequenos também dá para ler. */
const TILES: Record<string, [column: number, row: number]> = {
  RR: [1, 0], AP: [3, 0],
  AM: [1, 1], PA: [2, 1], MA: [3, 1], PI: [4, 1], CE: [5, 1], RN: [6, 1],
  AC: [0, 2], RO: [1, 2], MT: [2, 2], TO: [3, 2], BA: [4, 2], PE: [5, 2], PB: [6, 2],
  MS: [2, 3], GO: [3, 3], DF: [4, 3], SE: [5, 3], AL: [6, 3],
  SP: [3, 4], MG: [4, 4], ES: [5, 4],
  PR: [3, 5], RJ: [4, 5],
  SC: [3, 6], RS: [3, 7],
};
const SIZE = 40;
const GAP = 4;

interface Props {
  places: ObservabilityMetrics['places'];
}

export const BrazilMap: React.FC<Props> = ({ places }) => {
  const byState = new Map<string, number>();
  for (const { uf, sessions } of places) if (uf) byState.set(uf, (byState.get(uf) ?? 0) + sessions);
  const max = Math.max(1, ...byState.values());
  const summary = [...byState].map(([uf, n]) => `${uf}: ${n}`).join(', ') || 'nenhuma visita no Brasil';

  return (
    <svg
      viewBox={`0 0 ${7 * (SIZE + GAP) - GAP} ${8 * (SIZE + GAP) - GAP}`}
      className="mx-auto h-auto w-full max-w-[300px]"
      role="img"
      aria-label={`Visitas por estado. ${summary}`}
    >
      {Object.entries(TILES).map(([uf, [column, row]]) => {
        const n = byState.get(uf) ?? 0;
        // Quatro tons de azul, do claro ao escuro.
        const level = n ? Math.ceil((n / max) * 4) : 0;
        const fill = ['fill-slate-100', 'fill-blue-200', 'fill-blue-300', 'fill-blue-600', 'fill-blue-800'][level];
        const ink = level >= 3 ? 'fill-white' : n ? 'fill-blue-950' : 'fill-slate-500';
        const x = column * (SIZE + GAP);
        const y = row * (SIZE + GAP);
        return (
          <g key={uf}>
            <title>{`${uf}: ${n} ${n === 1 ? 'visita' : 'visitas'}`}</title>
            <rect x={x} y={y} width={SIZE} height={SIZE} rx={5} className={fill} />
            <text x={x + SIZE / 2} y={y + (n ? 17 : 25)} textAnchor="middle" fontSize={12} className={ink}>
              {uf}
            </text>
            {n > 0 && (
              <text x={x + SIZE / 2} y={y + 33} textAnchor="middle" fontSize={14} fontWeight={600} className={ink}>
                {n}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};
