import React from 'react';
import { FEATURES } from '../../../shared/specdrive/backlog';
import { progressOf, storiesOfEpic } from '../../../shared/specdrive/metrics';
import type { Epic, UserStory } from '../../../shared/specdrive/types';
import { DRIVER_STYLES, EPIC_STYLES, STATUS_STYLES } from './specStyles';

interface BacklogTreeViewProps {
  epics: Epic[];
  stories: UserStory[];
  onOpenStory: (story: UserStory) => void;
}

/** Visão hierárquica do backlog: Épico → Feature → História. */
export const BacklogTreeView: React.FC<BacklogTreeViewProps> = ({ epics, stories, onOpenStory }) => (
  <div className="space-y-4">
    {epics.map((epic) => {
      const style = EPIC_STYLES[epic.color];
      const progress = progressOf(storiesOfEpic(epic.id, stories));
      const features = FEATURES.filter((f) => f.epicId === epic.id);
      return (
        <section key={epic.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <header className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${style.dot}`} aria-hidden="true" />
                <span className="font-mono text-[11px] font-semibold text-slate-500">
                  Épico {epic.id} · {epic.releaseId}
                </span>
              </div>
              <h3 className="mt-0.5 text-sm font-semibold text-slate-900">{epic.title}</h3>
              <p className="text-[11px] text-slate-600">{epic.goal}</p>
            </div>
            <div className="w-full shrink-0 sm:w-44">
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>{progress.done}/{progress.total} histórias</span>
                <span className="font-mono">{progress.percent}%</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
                <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${progress.percent}%` }} />
              </div>
            </div>
          </header>

          <div className="divide-y divide-slate-100">
            {features.map((feature) => {
              const featureStories = stories.filter((s) => s.featureId === feature.id);
              if (featureStories.length === 0) return null;
              return (
                <div key={feature.id} className="px-4 py-3">
                  <div className="text-[11px] text-slate-500">
                    <span className="font-mono font-semibold">Feature {feature.id}</span> · {feature.description}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-800">{feature.title}</div>
                  <ul className="mt-2 space-y-1 border-l-2 border-slate-100 pl-3">
                    {featureStories.map((story) => {
                      const status = STATUS_STYLES[story.status];
                      return (
                        <li key={story.id}>
                          <button
                            type="button"
                            onClick={() => onOpenStory(story)}
                            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-50"
                          >
                            <span className="font-mono text-[11px] text-slate-400">{story.id}</span>
                            <span className="min-w-0 flex-1 truncate text-slate-800">{story.title}</span>
                            {story.businessDriver && (
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ring-1 ring-inset ${DRIVER_STYLES[story.businessDriver].chip}`}
                              >
                                {DRIVER_STYLES[story.businessDriver].hashtag}
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-slate-400">{story.points} pts</span>
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${status.pill}`}>
                              {status.label}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      );
    })}
  </div>
);
