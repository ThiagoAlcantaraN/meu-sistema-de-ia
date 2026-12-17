/**
 * Consultas e indicadores sobre o backlog SpecDrive, usados pelo Kanban,
 * pelo roadmap e pelo resumo na tela de Arquitetura.
 */
import { EPICS, FEATURES, RELEASES, USER_STORIES } from './backlog';
import type { Epic, Feature, SpecStatus, UserStory } from './types';

export const STATUS_COLUMNS: { id: SpecStatus; label: string; hint: string }[] = [
  { id: 'backlog', label: 'Backlog', hint: 'Ideias priorizadas, ainda não refinadas para execução' },
  { id: 'todo', label: 'A fazer', hint: 'Refinadas e prontas para começar' },
  { id: 'doing', label: 'Em andamento', hint: 'Em desenvolvimento' },
  { id: 'done', label: 'Concluído', hint: 'Entregues e publicadas, com evidência' },
];

export function featureOf(story: UserStory): Feature {
  return FEATURES.find((f) => f.id === story.featureId)!;
}

export function epicOf(story: UserStory): Epic {
  const feature = featureOf(story);
  return EPICS.find((e) => e.id === feature.epicId)!;
}

export function storiesOfEpic(epicId: string, stories: UserStory[] = USER_STORIES): UserStory[] {
  const featureIds = new Set(FEATURES.filter((f) => f.epicId === epicId).map((f) => f.id));
  return stories.filter((s) => featureIds.has(s.featureId));
}

export interface Progress {
  total: number;
  done: number;
  points: number;
  donePoints: number;
  percent: number;
}

export function progressOf(stories: UserStory[]): Progress {
  const done = stories.filter((s) => s.status === 'done');
  const points = stories.reduce((sum, s) => sum + s.points, 0);
  const donePoints = done.reduce((sum, s) => sum + s.points, 0);
  return {
    total: stories.length,
    done: done.length,
    points,
    donePoints,
    percent: points === 0 ? 0 : Math.round((donePoints / points) * 100),
  };
}

export function releaseStatus(
  releaseId: string,
  allStories: UserStory[] = USER_STORIES
): 'done' | 'current' | 'planned' {
  const stories = EPICS.filter((e) => e.releaseId === releaseId).flatMap((e) =>
    storiesOfEpic(e.id, allStories)
  );
  if (stories.length > 0 && stories.every((s) => s.status === 'done')) return 'done';
  const firstOpen = RELEASES.find((r) =>
    EPICS.filter((e) => e.releaseId === r.id)
      .flatMap((e) => storiesOfEpic(e.id, allStories))
      .some((s) => s.status !== 'done')
  );
  return firstOpen?.id === releaseId ? 'current' : 'planned';
}

export const BACKLOG_SUMMARY = {
  epics: EPICS.length,
  features: FEATURES.length,
  stories: USER_STORIES.length,
  ...progressOf(USER_STORIES),
};
