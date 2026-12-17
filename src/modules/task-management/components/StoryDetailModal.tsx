import React, { useEffect } from 'react';
import { CheckCircle2, Circle, ExternalLink, Sparkles, User, X } from 'lucide-react';
import { RELEASES } from '../../../shared/specdrive/backlog';
import { STATUS_COLUMNS, epicOf, featureOf } from '../../../shared/specdrive/metrics';
import type { SpecStatus, UserStory } from '../../../shared/specdrive/types';
import { DRIVER_STYLES, EPIC_STYLES, PRIORITY_STYLES, STATUS_STYLES } from './specStyles';

interface StoryDetailModalProps {
  story: UserStory;
  onClose: () => void;
  onMoveStory: (storyId: string, status: SpecStatus) => void;
}

/** Detalhe completo de uma história: narrativa, critérios, divisão Eu × IA e evidências. */
export const StoryDetailModal: React.FC<StoryDetailModalProps> = ({ story, onClose, onMoveStory }) => {
  const epic = epicOf(story);
  const feature = featureOf(story);
  const release = RELEASES.find((r) => r.id === epic.releaseId);
  const status = STATUS_STYLES[story.status];
  const priority = PRIORITY_STYLES[story.priority];
  const isDone = story.status === 'done';

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="story-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="sticky top-0 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span className={`rounded px-1.5 py-0.5 font-medium ring-1 ring-inset ${EPIC_STYLES[epic.color].badge}`}>
                {epic.id} · {epic.title}
              </span>
              <span aria-hidden="true">›</span>
              <span>
                {feature.id} · {feature.title}
              </span>
            </div>
            <h2 id="story-title" className="mt-1.5 text-base font-semibold text-slate-900">
              <span className="font-mono text-slate-400">{story.id}</span> {story.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-5 px-5 py-4 text-xs">
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className={`rounded px-2 py-0.5 font-medium ${status.pill}`}>{status.label}</span>
            <span className={`rounded px-2 py-0.5 font-medium ${priority.pill}`}>Prioridade {priority.label}</span>
            {story.businessDriver && (
              <span
                className={`rounded px-2 py-0.5 font-mono font-semibold ring-1 ring-inset ${DRIVER_STYLES[story.businessDriver].chip}`}
                title={DRIVER_STYLES[story.businessDriver].description}
              >
                {DRIVER_STYLES[story.businessDriver].hashtag}
              </span>
            )}
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-medium text-slate-600">{story.points} story points</span>
            {release && (
              <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                {release.id} · {release.name}
              </span>
            )}
            {story.completedAt && (
              <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                Entregue em {new Date(`${story.completedAt}T12:00:00`).toLocaleDateString('pt-BR')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Mover para a coluna">
            <span className="mr-1 text-[11px] font-medium text-slate-500">Mover para:</span>
            {STATUS_COLUMNS.map((column) => {
              const current = column.id === story.status;
              return (
                <button
                  key={column.id}
                  type="button"
                  disabled={current}
                  aria-pressed={current}
                  onClick={() => onMoveStory(story.id, column.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ring-1 ring-inset transition-colors ${
                    current
                      ? 'cursor-default bg-slate-900 text-white ring-slate-900'
                      : 'bg-white text-slate-700 ring-slate-200 hover:ring-slate-400'
                  }`}
                >
                  {column.label}
                </button>
              );
            })}
          </div>

          <section className="rounded-lg border border-slate-200 bg-slate-50 p-4 leading-relaxed text-slate-800">
            <p><strong>Como</strong> {story.asA},</p>
            <p><strong>quero</strong> {story.iWant},</p>
            <p><strong>para</strong> {story.soThat}.</p>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-semibold text-slate-900">Critérios de aceite</h3>
            <ul className="space-y-1.5">
              {story.acceptanceCriteria.map((criterion) => (
                <li key={criterion} className="flex items-start gap-2 text-slate-700">
                  {isDone ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                  )}
                  {criterion}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-semibold text-slate-900">Divisão de trabalho</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <User className="h-3.5 w-3.5" /> Eu · produto e decisões
                </div>
                <p className="leading-relaxed text-slate-700">{story.split.me}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <Sparkles className="h-3.5 w-3.5" /> IA · {story.aiTool ?? 'implementação'}
                </div>
                <p className="leading-relaxed text-slate-700">{story.split.ai}</p>
              </div>
            </div>
          </section>

          {story.evidence && story.evidence.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-semibold text-slate-900">Evidências da entrega</h3>
              <ul className="flex flex-wrap gap-2">
                {story.evidence.map((item) => (
                  <li key={item.url}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-mono text-[11px] text-blue-700 hover:border-blue-300 hover:bg-blue-50"
                    >
                      {item.label}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
