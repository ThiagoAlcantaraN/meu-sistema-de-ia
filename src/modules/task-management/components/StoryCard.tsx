import React from 'react';
import { GripVertical, Link2, Sparkles, User } from 'lucide-react';
import { epicOf, featureOf } from '../../../shared/specdrive/metrics';
import type { BusinessDriver, UserStory } from '../../../shared/specdrive/types';
import { PrioritizeControl } from './PrioritizeControl';
import { DRIVER_STYLES, EPIC_STYLES, PRIORITY_STYLES } from './specStyles';

interface StoryCardProps {
  story: UserStory;
  onOpen: (story: UserStory) => void;
  onChangeDriver: (storyId: string, driver: BusinessDriver | null) => void;
  isDragging?: boolean;
  onDragStart?: (event: React.DragEvent) => void;
  onDragEnd?: () => void;
}

/**
 * Cartão de uma história de usuário no Kanban.
 * O cartão inteiro abre o detalhe; o botão "Priorizar" fica por cima e funciona
 * de forma independente. Cartões priorizados ganham a cor do objetivo de negócio.
 * O cartão pode ser arrastado para outra coluna do Kanban.
 */
export const StoryCard: React.FC<StoryCardProps> = ({
  story,
  onOpen,
  onChangeDriver,
  isDragging = false,
  onDragStart,
  onDragEnd,
}) => {
  const epic = epicOf(story);
  const feature = featureOf(story);
  const epicStyle = EPIC_STYLES[epic.color];
  const priority = PRIORITY_STYLES[story.priority];
  const driverStyle = story.businessDriver ? DRIVER_STYLES[story.businessDriver] : null;

  return (
    <article
      draggable={Boolean(onDragStart)}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`group relative rounded-lg border p-3 shadow-sm transition hover:shadow ${
        onDragStart ? 'cursor-grab active:cursor-grabbing' : ''
      } ${isDragging ? 'opacity-40' : ''} ${
        driverStyle ? driverStyle.card : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      {/* Área clicável do cartão inteiro (abre o detalhe da história).
          É um div com role="button" e não um <button>: o Firefox não inicia o
          arrastar a partir de um botão, e o cartão precisa ser arrastável. */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(story)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onOpen(story);
          }
        }}
        aria-label={`Abrir ${story.id}: ${story.title}`}
        className="absolute inset-0 cursor-[inherit] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      />

      <div className="pointer-events-none relative">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-slate-500">
            {onDragStart && (
              <GripVertical
                className="-ml-1 h-3.5 w-3.5 text-slate-300 transition-colors group-hover:text-slate-500"
                aria-hidden="true"
              />
            )}
            {story.id}
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${epicStyle.badge}`}
            title={epic.title}
          >
            {epic.id}
          </span>
        </div>

        <div className="mt-1.5 text-xs font-semibold leading-snug text-slate-900">{story.title}</div>
        <div className="mt-0.5 text-[11px] leading-tight text-slate-500">
          {feature.id} · {feature.title}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className={`rounded px-1.5 py-0.5 font-medium ${priority.pill}`}>{priority.label}</span>
          <span className="rounded bg-white/70 px-1.5 py-0.5 font-mono font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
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
      </div>

      <div className={`relative mt-2.5 border-t pt-1.5 ${driverStyle ? 'border-black/10' : 'border-slate-100'}`}>
        <PrioritizeControl
          storyId={story.id}
          driver={story.businessDriver}
          onChange={(driver) => onChangeDriver(story.id, driver)}
        />
      </div>
    </article>
  );
};
