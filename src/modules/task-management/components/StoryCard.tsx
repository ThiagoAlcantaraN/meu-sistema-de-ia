import React from 'react';
import { Link2, Sparkles, User } from 'lucide-react';
import { epicOf, featureOf } from '../../../shared/specdrive/metrics';
import type { UserStory } from '../../../shared/specdrive/types';
import { EPIC_STYLES, PRIORITY_STYLES } from './specStyles';

interface StoryCardProps {
  story: UserStory;
  onOpen: (story: UserStory) => void;
}

/** Cartão de uma história de usuário no Kanban. */
export const StoryCard: React.FC<StoryCardProps> = ({ story, onOpen }) => {
  const epic = epicOf(story);
  const feature = featureOf(story);
  const epicStyle = EPIC_STYLES[epic.color];
  const priority = PRIORITY_STYLES[story.priority];

  return (
    <button
      type="button"
      onClick={() => onOpen(story)}
      className="w-full rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-slate-300 hover:shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold text-slate-500">{story.id}</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${epicStyle.badge}`}
          title={epic.title}
        >
          {epic.id}
        </span>
      </div>

      <div className="mt-1.5 text-xs font-semibold leading-snug text-slate-900">
        {story.title}
      </div>
      <div className="mt-0.5 text-[11px] leading-tight text-slate-500">
        {feature.id} · {feature.title}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className={`rounded px-1.5 py-0.5 font-medium ${priority.pill}`}>{priority.label}</span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-medium text-slate-600">
          {story.points} pts
        </span>
        <span
          className="inline-flex items-center gap-1 rounded bg-slate-900 px-1.5 py-0.5 font-medium text-white"
          title={story.aiTool ? `Eu + IA (${story.aiTool})` : 'Eu + IA'}
        >
          <User className="h-2.5 w-2.5" />
          Eu
          <span aria-hidden="true">+</span>
          <Sparkles className="h-2.5 w-2.5" />
          IA
        </span>
        {story.evidence && story.evidence.length > 0 && (
          <span className="ml-auto inline-flex items-center gap-0.5 text-slate-400" title="Evidências da entrega">
            <Link2 className="h-3 w-3" />
            {story.evidence.length}
          </span>
        )}
      </div>
    </button>
  );
};
