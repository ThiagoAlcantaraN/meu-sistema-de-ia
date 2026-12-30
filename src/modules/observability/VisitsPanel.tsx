import React from 'react';
import { Panel } from '../study/mentorUi';
import { BrazilMap } from './BrazilMap';
import type { ObservabilityMetrics } from './observabilityApi';
import { SCREEN_LABELS } from './screenLabels';

type Visit = ObservabilityMetrics['visits'][number];

const TIME_ZONE = 'America/Sao_Paulo';
const day = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: TIME_ZONE, weekday: 'short', day: '2-digit', month: '2-digit' });
const time = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' });
const countryName = (country: string) => (country === 'Brazil' ? 'Brasil' : country);
const placeName = (p: { city: string; state: string; country: string }) =>
  [...new Set([p.city, p.state, countryName(p.country)].filter(Boolean))].join(', ').replace(/\bSao\b/g, 'São') || 'Lugar desconhecido';

function stay({ startedAt, endedAt, views }: Visit): string {
  if (views === 1) return 'uma tela só';
  const minutes = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 60_000);
  return minutes < 1 ? 'menos de 1 min entre telas' : `${minutes} min entre a primeira e a última tela`;
}

export const VisitsPanel: React.FC<Pick<ObservabilityMetrics, 'visits' | 'places'>> = ({ visits, places }) => {
  const outside = places.filter((p) => !p.uf);
  return (
    <Panel
      title="Quem visitou e de onde"
      subtitle="Uma linha por visita, no horário de Brasília. A mesma letra é o mesmo navegador, não necessariamente a mesma pessoa. O nome do link aparece quando a visita veio de um que eu gerei na Home."
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div className="space-y-3">
          <BrazilMap places={places} />
          {outside.length > 0 && (
            <div className="text-xs text-slate-700">
              <h3 className="font-medium text-slate-500">Fora do mapa</h3>
              <ul className="mt-1 space-y-0.5">
                {outside.map((p) => (
                  <li key={`${p.city}|${p.state}|${p.country}`} className="flex justify-between gap-3">
                    <span>{placeName(p)}</span>
                    <span className="tabular-nums">{p.sessions}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {visits.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma visita no período.</p>
        ) : (
          <ol className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto pr-2 text-xs" tabIndex={0} aria-label="Visitas">
            {visits.map((v) => (
              <li key={`${v.visitor}${v.startedAt}`} className="space-y-0.5 py-2.5 first:pt-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium tabular-nums text-slate-900">
                    {day(v.startedAt)}, {time(v.startedAt)}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-2xs font-medium text-slate-700">Visitante {v.visitor}</span>
                  {v.origin && (
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-2xs font-medium text-emerald-800 [overflow-wrap:anywhere]">Link: {v.origin}</span>
                  )}
                  {v.mine && <span className="rounded bg-blue-50 px-1.5 py-0.5 text-2xs font-medium text-blue-800">Meu acesso</span>}
                </div>
                <div className="text-slate-700">
                  {placeName(v)} · {v.device}
                </div>
                <div className="text-slate-500">
                  {v.screens.map((s) => SCREEN_LABELS[s] ?? s).join(' → ')} · {stay(v)}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-500">
        O lugar é estimado pelo IP, que o Azure usa e descarta: ele pode mostrar a cidade do provedor ou da VPN da empresa. Quem usa bloqueador de
        rastreamento não aparece aqui. A lista mostra até 50 visitas.
      </p>
    </Panel>
  );
};
