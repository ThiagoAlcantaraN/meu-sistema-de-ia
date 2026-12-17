import React from 'react';
import { CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { RELEASES } from '../../../shared/specdrive/backlog';
import { STATUS_COLUMNS, epicOf, progressOf, releaseStatus, storiesOfEpic } from '../../../shared/specdrive/metrics';
import type { Epic, SpecStatus, UserStory } from '../../../shared/specdrive/types';
import { DRIVER_STYLES, EPIC_STYLES } from './specStyles';

const RELEASE_BADGE = {
  done: { label: 'Concluída', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200', Icon: CheckCircle2, node: 'bg-emerald-500 ring-emerald-100' },
  current: { label: 'Próxima', className: 'bg-blue-50 text-blue-700 ring-blue-200', Icon: CircleDot, node: 'bg-blue-600 ring-blue-100' },
  planned: { label: 'Planejada', className: 'bg-slate-100 text-slate-600 ring-slate-200', Icon: Circle, node: 'bg-slate-300 ring-slate-100' },
} as const;

/** Cor do contador de cada coluna no mini-Kanban. */
const COLUMN_ACCENT: Record<SpecStatus, string> = {
  backlog: 'text-slate-500',
  todo: 'text-amber-600',
  doing: 'text-blue-600',
  done: 'text-emerald-600',
};

interface RoadmapViewProps {
  /** Épicos visíveis (respeita o filtro por épico). */
  epics: Epic[];
  /** Histórias visíveis, já com as mudanças feitas na sessão. */
  stories: UserStory[];
  /** Todas as histórias, para o status da release não mudar com o filtro. */
  allStories: UserStory[];
  onOpenStory: (story: UserStory) => void;
}

/** Cartão compacto de história, usado no mini-Kanban de cada release. */
const MiniStoryCard: React.FC<{ story: UserStory; onOpen: (story: UserStory) => void }> = ({ story, onOpen }) => {
  const epicStyle = EPIC_STYLES[epicOf(story).color];
  const driver = story.businessDriver ? DRIVER_STYLES[story.businessDriver] : null;
  return (
    <button
      type="button"
      onClick={() => onOpen(story)}
      title={`${story.id}: ${story.title}`}
      className={`w-full rounded-md border px-2 py-1.5 text-left shadow-sm transition hover:shadow focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 ${
        driver ? driver.card : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-slate-500">
          <span className={`h-1.5 w-1.5 rounded-full ${epicStyle.dot}`} aria-hidden="true" />
          {story.id}
        </span>
        <span className="font-mono text-[9px] tabular-nums text-slate-400">{story.points} pts</span>
      </div>
      <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-slate-800">{story.title}</p>
      {driver && <p className={`mt-0.5 font-mono text-[9px] font-semibold ${driver.accent}`}>{driver.hashtag}</p>}
    </button>
  );
};

/**
 * Roadmap por release, em linha do tempo. Cada release mostra o objetivo, o
 * progresso dos épicos e um mini-Kanban com as histórias daquela release em
 * cada status, para enxergar o que já foi entregue e o que ainda falta.
 */
export const RoadmapView: React.FC<RoadmapViewProps> = ({ epics, stories, allStories, onOpenStory }) => {
  const releases = RELEASES.filter((r) => epics.some((e) => e.releaseId === r.id));

  return (
    <div className="relative">
      {/* Linha vertical do roadmap */}
      <div className="absolute bottom-6 left-[9px] top-6 w-0.5 bg-slate-200" aria-hidden="true" />

      <ol className="space-y-5">
        {releases.map((release) => {
          const status = releaseStatus(release.id, allStories);
          const badge = RELEASE_BADGE[status];
          const releaseEpics = epics.filter((e) => e.releaseId === release.id);
          const releaseStories = releaseEpics.flatMap((e) => storiesOfEpic(e.id, stories));
          const releaseProgress = progressOf(releaseStories);

          return (
            <li key={release.id} className="relative pl-8">
              <span
                className={`absolute left-0 top-5 h-5 w-5 rounded-full border-[3px] border-white ring-2 ${badge.node}`}
                aria-hidden="true"
              />

              <article
                className={`grid grid-cols-1 overflow-hidden rounded-xl border bg-white lg:grid-cols-[260px_1fr] ${
                  status === 'current' ? 'border-blue-300 ring-1 ring-blue-200' : 'border-slate-200'
                }`}
              >
                {/* O marco: objetivo, status e progresso dos épicos */}
                <div className="border-b border-slate-100 p-4 lg:border-b-0 lg:border-r">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-400">{release.id}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${badge.className}`}
                    >
                      <badge.Icon className="h-3 w-3" />
                      {badge.label}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{release.name}</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{release.goal}</p>

                  <div className="mt-3 flex items-baseline gap-1.5 border-t border-slate-100 pt-3">
                    <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                      {releaseProgress.percent}%
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {releaseProgress.done}/{releaseProgress.total} histórias · {releaseProgress.donePoints}/
                      {releaseProgress.points} pts
                    </span>
                  </div>

                  <div className="mt-2 space-y-2.5">
                    {releaseEpics.map((epic) => {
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
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${progress.percent}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Mini-Kanban da release */}
                <div className="grid grid-cols-2 gap-2 bg-slate-50/70 p-3 sm:grid-cols-4" aria-label={`Kanban da release ${release.id}`}>
                  {STATUS_COLUMNS.map((column) => {
                    const columnStories = releaseStories.filter((s) => s.status === column.id);
                    return (
                      <section key={column.id} aria-label={column.label} className="flex min-w-0 flex-col">
                        <header className="mb-1.5 flex items-center justify-between px-0.5">
                          <h4 className="text-[11px] font-semibold text-slate-700">{column.label}</h4>
                          <span className={`font-mono text-[10px] font-semibold tabular-nums ${COLUMN_ACCENT[column.id]}`}>
                            {columnStories.length}
                          </span>
                        </header>
                        <div className="flex-1 space-y-1.5 rounded-lg border border-slate-200/80 bg-slate-100/60 p-1.5">
                          {columnStories.length === 0 ? (
                            <div className="py-3 text-center text-[10px] text-slate-400">—</div>
                          ) : (
                            columnStories.map((story) => (
                              <MiniStoryCard key={story.id} story={story} onOpen={onOpenStory} />
                            ))
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </article>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
