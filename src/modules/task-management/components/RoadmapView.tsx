import React from 'react';
import { CheckCircle2, CircleDot, Circle } from 'lucide-react';
import { EPICS, RELEASES } from '../../../shared/specdrive/backlog';
import { progressOf, releaseStatus, storiesOfEpic } from '../../../shared/specdrive/metrics';
import type { UserStory } from '../../../shared/specdrive/types';
import { EPIC_STYLES } from './specStyles';

const RELEASE_BADGE = {
  done: { label: 'Concluída', className: 'bg-emerald-50 text-emerald-700', Icon: CheckCircle2 },
  current: { label: 'Próxima', className: 'bg-blue-50 text-blue-700', Icon: CircleDot },
  planned: { label: 'Planejada', className: 'bg-slate-100 text-slate-600', Icon: Circle },
} as const;

interface RoadmapViewProps {
  stories: UserStory[];
}

/** Roadmap por release: o que cada marco entrega e o progresso dos épicos. */
export const RoadmapView: React.FC<RoadmapViewProps> = ({ stories }) => (
  <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
    {RELEASES.map((release) => {
      const status = releaseStatus(release.id, stories);
      const badge = RELEASE_BADGE[status];
      const epics = EPICS.filter((e) => e.releaseId === release.id);
      return (
        <li
          key={release.id}
          className={`flex flex-col rounded-xl border bg-white p-4 ${
            status === 'current' ? 'border-blue-300 ring-1 ring-blue-200' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-slate-400">{release.id}</span>
            <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}>
              <badge.Icon className="h-3 w-3" />
              {badge.label}
            </span>
          </div>
          <h3 className="mt-1 text-sm font-semibold text-slate-900">{release.name}</h3>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{release.goal}</p>

          <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
            {epics.map((epic) => {
              const progress = progressOf(storiesOfEpic(epic.id, stories));
              const style = EPIC_STYLES[epic.color];
              return (
                <div key={epic.id}>
                  <div className="flex items-start justify-between gap-2 text-[11px]">
                    <span className="font-medium leading-snug text-slate-800">
                      <span className="font-mono text-slate-400">{epic.id}</span> {epic.title}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-slate-500">{progress.percent}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${progress.percent}%` }} />
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500">
                    {progress.done}/{progress.total} histórias · {progress.donePoints}/{progress.points} pts
                  </div>
                </div>
              );
            })}
          </div>
        </li>
      );
    })}
  </ol>
);
