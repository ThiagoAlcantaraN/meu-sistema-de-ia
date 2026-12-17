import React from 'react';
import { STATUS_COLUMNS } from '../../../shared/specdrive/metrics';
import type { BusinessDriver, SpecStatus, UserStory } from '../../../shared/specdrive/types';
import { StoryCard } from './StoryCard';
import { useStoryDrag } from './useStoryDrag';

interface KanbanBoardProps {
  stories: UserStory[];
  onOpenStory: (story: UserStory) => void;
  onChangeDriver: (storyId: string, driver: BusinessDriver | null) => void;
  onMoveStory: (storyId: string, status: SpecStatus) => void;
}

/**
 * Quadro Kanban: uma coluna por status, um cartão por história.
 * Os cartões podem ser arrastados entre as colunas (ver useStoryDrag).
 */
export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  stories,
  onOpenStory,
  onChangeDriver,
  onMoveStory,
}) => {
  const drag = useStoryDrag(onMoveStory);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {STATUS_COLUMNS.map((column) => {
        const columnStories = stories.filter((s) => s.status === column.id);
        const points = columnStories.reduce((sum, s) => sum + s.points, 0);
        const isOver = drag.isOver(column.id);
        return (
          <section
            key={column.id}
            aria-label={column.label}
            {...drag.zoneProps(column.id, column.id)}
            className={`flex flex-col rounded-xl border transition-colors ${
              isOver ? 'border-blue-400 bg-blue-50 ring-2 ring-blue-200' : 'border-slate-200 bg-slate-100/60'
            }`}
          >
            <header className="border-b border-slate-200 px-3 py-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">{column.label}</h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  {columnStories.length} · {points} pts
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-tight text-slate-500">{column.hint}</p>
            </header>

            <div className="flex-1 space-y-2 p-2.5">
              {columnStories.length === 0 ? (
                <div
                  className={`rounded-lg border border-dashed px-3 py-6 text-center text-[11px] ${
                    isOver ? 'border-blue-400 text-blue-700' : 'border-slate-300 text-slate-400'
                  }`}
                >
                  {isOver ? 'Solte aqui' : 'Nenhuma história nesta coluna'}
                </div>
              ) : (
                columnStories.map((story) => (
                  <StoryCard
                    key={story.id}
                    story={story}
                    {...drag.cardProps(story)}
                    onOpen={onOpenStory}
                    onChangeDriver={onChangeDriver}
                  />
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};
