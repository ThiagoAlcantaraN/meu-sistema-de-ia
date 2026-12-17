import type React from 'react';
import { useState } from 'react';
import type { SpecStatus, UserStory } from '../../../shared/specdrive/types';

/** Tipo de dado usado no arrastar e soltar de histórias, para não aceitar outros conteúdos. */
export const STORY_DRAG_TYPE = 'application/x-specdrive-story';

/**
 * Arrastar e soltar histórias entre colunas (HTML5 drag and drop), usado pelo
 * Kanban e pelo mini-Kanban de cada release do Roadmap.
 *
 * Cada coluna é uma "zona" com uma chave própria; `canDrop` decide se a história
 * que está sendo arrastada pode cair naquela zona (no Roadmap, só na própria release).
 */
export function useStoryDrag(
  onMoveStory: (storyId: string, status: SpecStatus) => void,
  canDrop: (storyId: string, zoneKey: string) => boolean = () => true
) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overZone, setOverZone] = useState<string | null>(null);

  const reset = () => {
    setDraggingId(null);
    setOverZone(null);
  };

  /** Propriedades para o cartão arrastável. */
  const cardProps = (story: UserStory) => ({
    isDragging: draggingId === story.id,
    onDragStart: (event: React.DragEvent) => {
      event.stopPropagation();
      event.dataTransfer.setData(STORY_DRAG_TYPE, story.id);
      event.dataTransfer.effectAllowed = 'move';
      setDraggingId(story.id);
    },
    onDragEnd: reset,
  });

  /** Propriedades para a coluna que recebe o cartão. */
  const zoneProps = (zoneKey: string, status: SpecStatus) => ({
    onDragOver: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes(STORY_DRAG_TYPE)) return;
      if (draggingId && !canDrop(draggingId, zoneKey)) return;
      event.preventDefault(); // permite soltar aqui
      event.dataTransfer.dropEffect = 'move';
      if (overZone !== zoneKey) setOverZone(zoneKey);
    },
    onDragLeave: (event: React.DragEvent) => {
      // Só limpa quando o cursor sai da coluna, não ao passar sobre um cartão filho.
      if (!event.currentTarget.contains(event.relatedTarget as Node)) setOverZone(null);
    },
    onDrop: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes(STORY_DRAG_TYPE)) return;
      event.preventDefault();
      const storyId = event.dataTransfer.getData(STORY_DRAG_TYPE);
      if (storyId && canDrop(storyId, zoneKey)) onMoveStory(storyId, status);
      reset();
    },
  });

  return { cardProps, zoneProps, isOver: (zoneKey: string) => overZone === zoneKey };
}
