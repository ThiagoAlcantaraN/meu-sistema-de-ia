import React, { useMemo, useState } from 'react';
import { ArrowLeft, Columns3, Flag, ListTree, Map as MapIcon, Sparkles, User } from 'lucide-react';
import { EPICS, FEATURES, RELEASES, USER_STORIES } from '../../shared/specdrive/backlog';
import { progressOf, releaseStatus } from '../../shared/specdrive/metrics';
import type { BusinessDriver, SpecStatus, UserStory } from '../../shared/specdrive/types';
import { BacklogTreeView } from './components/BacklogTreeView';
import { KanbanBoard } from './components/KanbanBoard';
import { RoadmapView } from './components/RoadmapView';
import { StoryDetailModal } from './components/StoryDetailModal';
import { DRIVER_ORDER, DRIVER_STYLES, EPIC_STYLES } from './components/specStyles';

interface TaskManagementViewProps {
  onBackHome: () => void;
}

type BoardTab = 'kanban' | 'roadmap' | 'structure';

const TABS: { id: BoardTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'roadmap', label: 'Roadmap', icon: MapIcon },
  { id: 'kanban', label: 'Kanban', icon: Columns3 },
  { id: 'structure', label: 'Épico → Feature → História', icon: ListTree },
];

/**
 * Gestão de tarefas: o backlog SpecDrive real deste projeto, em três visões
 * (Roadmap com mini-Kanban por release, Kanban e estrutura hierárquica). Os dados vêm de
 * src/shared/specdrive/backlog.ts.
 */
export const TaskManagementView: React.FC<TaskManagementViewProps> = ({ onBackHome }) => {
  const [tab, setTab] = useState<BoardTab>('roadmap');
  const [epicFilter, setEpicFilter] = useState<string>('all');
  const [openStoryId, setOpenStoryId] = useState<string | null>(null);
  // Priorizações feitas nesta sessão; sem alteração, vale o que está no backlog.
  const [driverOverrides, setDriverOverrides] = useState<Record<string, BusinessDriver | null>>({});
  // Movimentações feitas nesta sessão (arrastar entre colunas ou "Mover para").
  const [statusOverrides, setStatusOverrides] = useState<Record<string, SpecStatus>>({});

  const stories = useMemo(
    () =>
      USER_STORIES.map((story) => ({
        ...story,
        status: statusOverrides[story.id] ?? story.status,
        businessDriver:
          story.id in driverOverrides ? driverOverrides[story.id] ?? undefined : story.businessDriver,
      })),
    [driverOverrides, statusOverrides]
  );

  const handleChangeDriver = (storyId: string, driver: BusinessDriver | null) =>
    setDriverOverrides((prev) => ({ ...prev, [storyId]: driver }));

  const handleMoveStory = (storyId: string, status: SpecStatus) =>
    setStatusOverrides((prev) => ({ ...prev, [storyId]: status }));

  const hasSessionChanges =
    Object.keys(statusOverrides).length > 0 || Object.keys(driverOverrides).length > 0;
  const resetSessionChanges = () => {
    setStatusOverrides({});
    setDriverOverrides({});
  };

  const filteredStories = useMemo(() => {
    if (epicFilter === 'all') return stories;
    const featureIds = new Set(FEATURES.filter((f) => f.epicId === epicFilter).map((f) => f.id));
    return stories.filter((s) => featureIds.has(s.featureId));
  }, [epicFilter, stories]);

  const openStory = stories.find((s) => s.id === openStoryId) ?? null;
  const openStoryById = (story: UserStory) => setOpenStoryId(story.id);

  const filteredEpics = epicFilter === 'all' ? EPICS : EPICS.filter((e) => e.id === epicFilter);
  const releasesDone = RELEASES.filter((r) => releaseStatus(r.id, stories) === 'done').length;
  const progress = progressOf(stories);

  const metrics = [
    { label: 'Épicos', value: String(EPICS.length) },
    { label: 'Features', value: String(FEATURES.length) },
    { label: 'Histórias', value: `${progress.done}/${progress.total}`, hint: 'concluídas' },
    { label: 'Story points', value: `${progress.donePoints}/${progress.points}`, hint: 'entregues' },
    { label: 'Releases', value: `${releasesDone}/${RELEASES.length}`, hint: 'concluídas' },
  ];

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="border-b border-slate-200 pb-4">
        <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-3 w-3" />
            Home
          </button>
          <span aria-hidden="true">/</span>
          <span>Gestão de tarefas</span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          Gestão de tarefas — Roadmap do Produto e Kanban SpecDrive
        </h1>
        <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-600">
          Este é o backlog real deste projeto: como ele foi idealizado, dividido em épicos, features e
          histórias e entregue em parceria entre mim, cuidando do produto e das decisões, e a IA, na
          implementação assistida. Cada evolução do sistema entra aqui primeiro, como uma nova história.
        </p>
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {metrics.map((m) => (
          <div key={m.label} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] text-slate-500">{m.label}</div>
            <div className="font-mono text-lg font-semibold tabular-nums text-slate-900">{m.value}</div>
            {m.hint && <div className="text-[10px] text-slate-400">{m.hint}</div>}
          </div>
        ))}
      </div>

      {/* Divisão de trabalho */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <div className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
            <User className="h-3.5 w-3.5" />
          </span>
          <div className="text-xs">
            <div className="font-semibold text-slate-900">Eu · Product Owner e arquiteto</div>
            <p className="leading-relaxed text-slate-600">
              Visão do produto, escrita e priorização das histórias, decisões de arquitetura, custo e
              segurança, e aceite de cada entrega.
            </p>
          </div>
        </div>
        <div className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div className="text-xs">
            <div className="font-semibold text-slate-900">IA · engenharia assistida</div>
            <p className="leading-relaxed text-slate-600">
              Google AI Studio no protótipo e Claude Code a partir da publicação: implementação, testes,
              pipeline e documentação, sempre a partir das histórias e com validação antes de publicar.
            </p>
          </div>
        </div>
      </div>

      {/* Abas e filtro */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="tablist">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5" aria-label="Filtrar por épico">
          <button
            type="button"
            onClick={() => setEpicFilter('all')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset transition-colors ${
              epicFilter === 'all' ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300'
            }`}
          >
            Todos os épicos
          </button>
          {EPICS.map((epic) => (
            <button
              key={epic.id}
              type="button"
              onClick={() => setEpicFilter(epic.id)}
              title={epic.title}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset transition-colors ${
                epicFilter === epic.id ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${EPIC_STYLES[epic.color].dot}`} aria-hidden="true" />
              {epic.id}
            </button>
          ))}
        </div>
      </div>

      {tab === 'kanban' && (
        <>
          {/* Legenda da priorização por objetivo de negócio */}
          <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <Flag className="h-3.5 w-3.5" />
                Priorização por objetivo de negócio
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Use o botão Priorizar de cada cartão para dizer qual objetivo ele atende.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 sm:ml-auto">
              {DRIVER_ORDER.map((driver) => {
                const style = DRIVER_STYLES[driver];
                const count = stories.filter((s) => s.businessDriver === driver).length;
                return (
                  <span
                    key={driver}
                    title={style.description}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ring-1 ring-inset ${style.chip}`}
                  >
                    {style.hashtag}
                    <span className="tabular-nums opacity-70">{count}</span>
                  </span>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col gap-1 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Arraste os cartões entre as colunas, ou abra um cartão e use "Mover para". As mudanças valem
              para esta visita e voltam ao histórico real ao recarregar.
            </span>
            {hasSessionChanges && (
              <button
                type="button"
                onClick={resetSessionChanges}
                className="self-start rounded-md px-2 py-1 font-medium text-blue-700 hover:bg-blue-50 sm:self-auto"
              >
                Restaurar quadro original
              </button>
            )}
          </div>
          <KanbanBoard
            stories={filteredStories}
            onOpenStory={openStoryById}
            onChangeDriver={handleChangeDriver}
            onMoveStory={handleMoveStory}
          />
        </>
      )}
      {tab === 'roadmap' && (
        <>
          <div className="flex flex-col gap-1 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Cada release mostra as histórias dela em cada fase. Arraste os cartões entre as colunas, priorize
              ou clique para ver o detalhe. Arraste a alça de uma release para mudar a ordem do roadmap.
            </span>
            {hasSessionChanges && (
              <button
                type="button"
                onClick={resetSessionChanges}
                className="self-start rounded-md px-2 py-1 font-medium text-blue-700 hover:bg-blue-50 sm:self-auto"
              >
                Restaurar quadro original
              </button>
            )}
          </div>
          <RoadmapView
            epics={filteredEpics}
            stories={filteredStories}
            allStories={stories}
            onOpenStory={openStoryById}
            onMoveStory={handleMoveStory}
            onChangeDriver={handleChangeDriver}
          />
        </>
      )}
      {tab === 'structure' && (
        <BacklogTreeView epics={filteredEpics} stories={filteredStories} onOpenStory={openStoryById} />
      )}

      {openStory && (
        <StoryDetailModal
          story={openStory}
          onClose={() => setOpenStoryId(null)}
          onMoveStory={handleMoveStory}
        />
      )}
    </div>
  );
};
