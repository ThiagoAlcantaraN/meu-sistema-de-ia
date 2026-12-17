import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ChevronUp,
  Circle,
  CircleDot,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import { RELEASES } from '../../../shared/specdrive/backlog';
import { STATUS_COLUMNS, epicOf, progressOf, releaseStatus, storiesOfEpic } from '../../../shared/specdrive/metrics';
import type { BusinessDriver, Epic, Release, SpecStatus, UserStory } from '../../../shared/specdrive/types';
import { PrioritizeControl } from './PrioritizeControl';
import { DRIVER_STYLES, EPIC_STYLES } from './specStyles';
import { useStoryDrag } from './useStoryDrag';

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

/** Tipo de dado do arrastar de releases (diferente do das histórias). */
const RELEASE_DRAG_TYPE = 'application/x-specdrive-release';
/** Preferências deste navegador: ordem das releases e quais estão recolhidas. */
const ORDER_KEY = 'specdrive:roadmap-ordem';
const COLLAPSED_KEY = 'specdrive:roadmap-recolhidas';

const DEFAULT_ORDER = RELEASES.map((r) => r.id);

function readList(key: string): string[] | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(value) && value.every((v) => typeof v === 'string') ? value : null;
  } catch {
    return null;
  }
}

function writeList(key: string, value: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* preferência visual: sem localStorage, vale só nesta visita */
  }
}

/** Ordem salva, ignorando releases que não existem mais e incluindo as novas no fim. */
function initialOrder(): string[] {
  const saved = (readList(ORDER_KEY) ?? []).filter((id) => DEFAULT_ORDER.includes(id));
  return [...saved, ...DEFAULT_ORDER.filter((id) => !saved.includes(id))];
}

interface RoadmapViewProps {
  /** Épicos visíveis (respeita o filtro por épico). */
  epics: Epic[];
  /** Histórias visíveis, já com as mudanças feitas na sessão. */
  stories: UserStory[];
  /** Todas as histórias, para o status da release não mudar com o filtro. */
  allStories: UserStory[];
  onOpenStory: (story: UserStory) => void;
  onMoveStory: (storyId: string, status: SpecStatus) => void;
  onChangeDriver: (storyId: string, driver: BusinessDriver | null) => void;
}

interface MiniStoryCardProps {
  story: UserStory;
  menuAlign: 'left' | 'right';
  isDragging: boolean;
  onDragStart: (event: React.DragEvent) => void;
  onDragEnd: () => void;
  onOpen: (story: UserStory) => void;
  onChangeDriver: (storyId: string, driver: BusinessDriver | null) => void;
}

/**
 * Cartão compacto de história no mini-Kanban da release. Arrastável entre as
 * colunas, abre o detalhe ao clicar e tem o botão Priorizar.
 */
const MiniStoryCard: React.FC<MiniStoryCardProps> = ({
  story,
  menuAlign,
  isDragging,
  onDragStart,
  onDragEnd,
  onOpen,
  onChangeDriver,
}) => {
  const epicStyle = EPIC_STYLES[epicOf(story).color];
  const driver = story.businessDriver ? DRIVER_STYLES[story.businessDriver] : null;
  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`group relative cursor-grab rounded-md border px-2 pb-1 pt-1.5 shadow-sm transition hover:shadow active:cursor-grabbing ${
        isDragging ? 'opacity-40' : ''
      } ${driver ? driver.card : 'border-slate-200 bg-white hover:border-slate-300'}`}
    >
      {/* Área clicável do cartão inteiro (div e não <button>, para o Firefox permitir arrastar) */}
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
        className="absolute inset-0 cursor-[inherit] rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      />
      <div className="pointer-events-none relative">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-slate-500">
            <span className={`h-1.5 w-1.5 rounded-full ${epicStyle.dot}`} aria-hidden="true" />
            {story.id}
          </span>
          <span className="font-mono text-[9px] tabular-nums text-slate-400">{story.points} pts</span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-slate-800">{story.title}</p>
      </div>
      <div className="relative -ml-1 mt-0.5">
        <PrioritizeControl
          compact
          menuAlign={menuAlign}
          storyId={story.id}
          driver={story.businessDriver}
          onChange={(next) => onChangeDriver(story.id, next)}
        />
      </div>
    </article>
  );
};

interface ReleaseSummaryProps {
  release: Release;
  epics: Epic[];
  stories: UserStory[];
  status: keyof typeof RELEASE_BADGE;
  collapsed: boolean;
}

/** O "cartão do roadmap": objetivo, status e progresso dos épicos da release. */
const ReleaseSummary: React.FC<ReleaseSummaryProps> = ({ release, epics, stories, status, collapsed }) => {
  const badge = RELEASE_BADGE[status];
  const progress = progressOf(stories);

  const epicBars = (
    <div className="space-y-2.5">
      {epics.map((epic) => {
        const epicProgress = progressOf(storiesOfEpic(epic.id, stories));
        const style = EPIC_STYLES[epic.color];
        return (
          <div key={epic.id}>
            <div className="flex items-start justify-between gap-2 text-[11px]">
              <span className="font-medium leading-snug text-slate-800">
                <span className="font-mono text-slate-400">{epic.id}</span> {epic.title}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-slate-500">{epicProgress.percent}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${epicProgress.percent}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );

  // Quantas histórias há em cada fase (aparece quando o Kanban está recolhido).
  const statusCounts = (
    <div className="flex flex-wrap gap-1.5">
      {STATUS_COLUMNS.map((column) => (
        <span
          key={column.id}
          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
        >
          {column.label}
          <span className={`font-mono font-semibold tabular-nums ${COLUMN_ACCENT[column.id]}`}>
            {stories.filter((s) => s.status === column.id).length}
          </span>
        </span>
      ))}
    </div>
  );

  return (
    <div className={collapsed ? 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]' : ''}>
      <div>
        <span
          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${badge.className}`}
        >
          <badge.Icon className="h-3 w-3" />
          {badge.label}
        </span>
        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
          <span className="font-mono text-xs text-slate-400">{release.id}</span> {release.name}
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{release.goal}</p>
        {collapsed && <div className="mt-2">{statusCounts}</div>}
      </div>

      <div className={collapsed ? '' : 'mt-3 border-t border-slate-100 pt-3'}>
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">{progress.percent}%</span>
          <span className="text-[10px] text-slate-500">
            {progress.done}/{progress.total} histórias · {progress.donePoints}/{progress.points} pts
          </span>
        </div>
        <div className="mt-2">{epicBars}</div>
      </div>
    </div>
  );
};

/**
 * Roadmap por release, em linha do tempo. Cada release mostra o objetivo, o
 * progresso dos épicos e um mini-Kanban com as histórias dela em cada fase.
 * As histórias podem ser arrastadas entre as colunas da própria release e
 * priorizadas; as releases podem ser recolhidas e reordenadas (a ordem e o
 * estado recolhido ficam salvos neste navegador).
 */
export const RoadmapView: React.FC<RoadmapViewProps> = ({
  epics,
  stories,
  allStories,
  onOpenStory,
  onMoveStory,
  onChangeDriver,
}) => {
  const [order, setOrder] = useState<string[]>(initialOrder);
  const [collapsed, setCollapsed] = useState<string[]>(() => readList(COLLAPSED_KEY) ?? []);
  const [draggingRelease, setDraggingRelease] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; where: 'before' | 'after' } | null>(null);

  useEffect(() => writeList(ORDER_KEY, order), [order]);
  useEffect(() => writeList(COLLAPSED_KEY, collapsed), [collapsed]);

  // Uma história só pode ser solta nas colunas da própria release.
  const releaseOfStory = (storyId: string) => {
    const story = allStories.find((s) => s.id === storyId);
    return story ? epicOf(story).releaseId : null;
  };
  const drag = useStoryDrag(onMoveStory, (storyId, zoneKey) => zoneKey.startsWith(`${releaseOfStory(storyId)}:`));

  const releases = order
    .map((id) => RELEASES.find((r) => r.id === id)!)
    .filter((r) => epics.some((e) => e.releaseId === r.id));

  const isCollapsed = (id: string) => collapsed.includes(id);
  const toggleCollapsed = (id: string) =>
    setCollapsed((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const allCollapsed = releases.every((r) => isCollapsed(r.id));
  const setAllCollapsed = (value: boolean) => setCollapsed(value ? DEFAULT_ORDER : []);

  /** Move a release `id` para antes/depois de `targetId`. */
  const moveRelease = (id: string, targetId: string, where: 'before' | 'after') => {
    if (id === targetId) return;
    setOrder((prev) => {
      const without = prev.filter((x) => x !== id);
      const index = without.indexOf(targetId) + (where === 'after' ? 1 : 0);
      return [...without.slice(0, index), id, ...without.slice(index)];
    });
  };
  /** Sobe ou desce uma posição (alternativa ao arrastar, para teclado e celular). */
  const shiftRelease = (id: string, delta: -1 | 1) =>
    setOrder((prev) => {
      const index = prev.indexOf(id);
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const orderChanged = order.join() !== DEFAULT_ORDER.join();

  return (
    <div className="space-y-3">
      {/* Ferramentas do roadmap */}
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {orderChanged && (
          <button
            type="button"
            onClick={() => setOrder(DEFAULT_ORDER)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
          >
            <RotateCcw className="h-3 w-3" />
            Restaurar ordem original
          </button>
        )}
        <button
          type="button"
          onClick={() => setAllCollapsed(!allCollapsed)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-slate-400"
        >
          {allCollapsed ? <ChevronsUpDown className="h-3 w-3" /> : <ChevronsDownUp className="h-3 w-3" />}
          {allCollapsed ? 'Expandir tudo' : 'Recolher tudo'}
        </button>
      </div>

      <div className="relative">
        {/* Linha vertical do roadmap */}
        <div className="absolute bottom-6 left-[9px] top-6 w-0.5 bg-slate-200" aria-hidden="true" />

        <ol className="space-y-5">
          {releases.map((release, index) => {
            const status = releaseStatus(release.id, allStories);
            const badge = RELEASE_BADGE[status];
            const releaseEpics = epics.filter((e) => e.releaseId === release.id);
            const releaseStories = releaseEpics.flatMap((e) => storiesOfEpic(e.id, stories));
            const closed = isCollapsed(release.id);
            const indicator = dropTarget?.id === release.id ? dropTarget.where : null;

            return (
              <li
                key={release.id}
                className={`relative pl-8 transition-opacity ${draggingRelease === release.id ? 'opacity-40' : ''}`}
                onDragOver={(event) => {
                  if (!event.dataTransfer.types.includes(RELEASE_DRAG_TYPE)) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                  const rect = event.currentTarget.getBoundingClientRect();
                  const where = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  if (dropTarget?.id !== release.id || dropTarget.where !== where) setDropTarget({ id: release.id, where });
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropTarget(null);
                }}
                onDrop={(event) => {
                  if (!event.dataTransfer.types.includes(RELEASE_DRAG_TYPE)) return;
                  event.preventDefault();
                  const id = event.dataTransfer.getData(RELEASE_DRAG_TYPE);
                  const rect = event.currentTarget.getBoundingClientRect();
                  if (id) moveRelease(id, release.id, event.clientY < rect.top + rect.height / 2 ? 'before' : 'after');
                  setDropTarget(null);
                  setDraggingRelease(null);
                }}
              >
                {/* Indicador de onde a release vai cair */}
                {indicator && (
                  <span
                    className={`absolute left-8 right-0 h-1 rounded-full bg-blue-500 ${indicator === 'before' ? '-top-3' : '-bottom-3'}`}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`absolute left-0 top-5 h-5 w-5 rounded-full border-[3px] border-white ring-2 ${badge.node}`}
                  aria-hidden="true"
                />

                <article
                  className={`rounded-xl border bg-white ${
                    status === 'current' ? 'border-blue-300 ring-1 ring-blue-200' : 'border-slate-200'
                  }`}
                >
                  {/* Barra do cartão: alça para arrastar, mover e recolher */}
                  <div className="flex items-center justify-between gap-2 rounded-t-xl border-b border-slate-100 px-2 py-1">
                    <div className="flex items-center gap-0.5">
                      <span
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData(RELEASE_DRAG_TYPE, release.id);
                          event.dataTransfer.effectAllowed = 'move';
                          const card = event.currentTarget.closest('li');
                          if (card) event.dataTransfer.setDragImage(card, 24, 24);
                          setDraggingRelease(release.id);
                        }}
                        onDragEnd={() => {
                          setDraggingRelease(null);
                          setDropTarget(null);
                        }}
                        title="Arraste para mudar a posição desta release"
                        className="cursor-grab rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing"
                      >
                        <GripVertical className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <button
                        type="button"
                        onClick={() => shiftRelease(release.id, -1)}
                        disabled={index === 0}
                        aria-label={`Subir ${release.id}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => shiftRelease(release.id, 1)}
                        disabled={index === releases.length - 1}
                        aria-label={`Descer ${release.id}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleCollapsed(release.id)}
                      aria-expanded={!closed}
                      aria-controls={`roadmap-kanban-${release.id}`}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      {closed ? 'Expandir' : 'Recolher'}
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${closed ? '' : 'rotate-180'}`} />
                    </button>
                  </div>

                  <div className={closed ? 'p-4' : 'grid grid-cols-1 lg:grid-cols-[260px_1fr]'}>
                    <div className={closed ? '' : 'border-b border-slate-100 p-4 lg:border-b-0 lg:border-r'}>
                      <ReleaseSummary
                        release={release}
                        epics={releaseEpics}
                        stories={releaseStories}
                        status={status}
                        collapsed={closed}
                      />
                    </div>

                    {/* Mini-Kanban da release */}
                    {!closed && (
                      <div
                        id={`roadmap-kanban-${release.id}`}
                        className="grid grid-cols-2 gap-2 rounded-b-xl bg-slate-50/70 p-3 sm:grid-cols-4 lg:rounded-bl-none"
                        aria-label={`Kanban da release ${release.id}`}
                      >
                        {STATUS_COLUMNS.map((column, columnIndex) => {
                          const zoneKey = `${release.id}:${column.id}`;
                          const columnStories = releaseStories.filter((s) => s.status === column.id);
                          const over = drag.isOver(zoneKey);
                          return (
                            <section key={column.id} aria-label={column.label} className="flex min-w-0 flex-col">
                              <header className="mb-1.5 flex items-center justify-between px-0.5">
                                <h4 className="text-[11px] font-semibold text-slate-700">{column.label}</h4>
                                <span className={`font-mono text-[10px] font-semibold tabular-nums ${COLUMN_ACCENT[column.id]}`}>
                                  {columnStories.length}
                                </span>
                              </header>
                              <div
                                {...drag.zoneProps(zoneKey, column.id)}
                                className={`flex-1 space-y-1.5 rounded-lg border p-1.5 transition-colors ${
                                  over ? 'border-blue-400 bg-blue-50 ring-2 ring-blue-200' : 'border-slate-200/80 bg-slate-100/60'
                                }`}
                              >
                                {columnStories.length === 0 ? (
                                  <div className={`py-3 text-center text-[10px] ${over ? 'text-blue-700' : 'text-slate-400'}`}>
                                    {over ? 'Solte aqui' : '—'}
                                  </div>
                                ) : (
                                  columnStories.map((story) => (
                                    <MiniStoryCard
                                      key={story.id}
                                      story={story}
                                      // Nas colunas da direita, o menu abre para a esquerda, para não sair da tela.
                                      menuAlign={columnIndex >= 2 ? 'right' : 'left'}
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
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
