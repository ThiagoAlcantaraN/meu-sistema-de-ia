import React from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Flag, Layers, ListChecks, Puzzle } from 'lucide-react';
import { USER_STORIES } from '../../../shared/specdrive/backlog';
import { BACKLOG_SUMMARY } from '../../../shared/specdrive/metrics';
import { DEFINITION_OF_DONE } from '../architectureData';

interface SpecDriveMethodSectionProps {
  onOpenBoard: () => void;
}

const LEVELS = [
  { icon: Flag, name: 'Release', text: 'Marco do roadmap com um objetivo claro (ex.: R1 · Fundação e publicação).' },
  { icon: Layers, name: 'Épico', text: 'Objetivo de negócio que agrupa features (ex.: Engenharia e entrega contínua).' },
  { icon: Puzzle, name: 'Feature', text: 'Capacidade entregável do produto (ex.: Pipeline CI/CD).' },
  { icon: BookOpen, name: 'História', text: 'Escrevo a necessidade de um usuário no formato Como / Quero / Para.' },
  { icon: ListChecks, name: 'Critérios de aceite', text: 'Condições verificáveis que uso para dizer quando a história está pronta.' },
];

const WORKFLOW = [
  { who: 'Eu', step: 'Defino o objetivo e escrevo a história com critérios de aceite.' },
  { who: 'IA', step: 'Analisa o código, propõe a solução e implementa.' },
  { who: 'Eu', step: 'Decido os pontos de produto, custo e segurança e aprovo.' },
  { who: 'CI/CD', step: 'Valida tipos e build, publica na Azure e testa o site.' },
  { who: 'Eu + IA', step: 'A história vai para Concluído com o link do commit como evidência.' },
];

/** Método SpecDrive: como as especificações viram entregas, com exemplo real do backlog. */
export const SpecDriveMethodSection: React.FC<SpecDriveMethodSectionProps> = ({ onOpenBoard }) => {
  const example = USER_STORIES.find((s) => s.id === 'US-09') ?? USER_STORIES[0];

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 className="text-sm font-semibold text-slate-900">05. Método SpecDrive</h2>
        <span className="text-xs text-slate-500">Desenvolvo guiado por especificações escritas como histórias</span>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        {/* Hierarquia */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-4">
          <h3 className="mb-3 text-xs font-semibold text-slate-900">Como organizo uma especificação</h3>
          <ol className="space-y-2.5">
            {LEVELS.map(({ icon: Icon, name, text }, i) => (
              <li key={name} className="flex gap-2.5" style={{ paddingLeft: `${i * 8}px` }}>
                <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <div className="text-[11px] leading-relaxed">
                  <span className="font-semibold text-slate-900">{name}:</span>{' '}
                  <span className="text-slate-600">{text}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* Exemplo real */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-4">
          <h3 className="mb-3 text-xs font-semibold text-slate-900">Exemplo real deste projeto</h3>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-700">
            <div className="mb-1 font-mono font-semibold text-slate-500">
              {example.id} · {example.title}
            </div>
            <p><strong>Como</strong> {example.asA},</p>
            <p><strong>quero</strong> {example.iWant},</p>
            <p><strong>para</strong> {example.soThat}.</p>
            <ul className="mt-2 space-y-1">
              {example.acceptanceCriteria.map((c) => (
                <li key={c} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                  {c}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Fluxo de trabalho e DoD */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-4">
          <h3 className="mb-3 text-xs font-semibold text-slate-900">Fluxo de trabalho entre mim e a IA</h3>
          <ol className="space-y-2">
            {WORKFLOW.map(({ who, step }, i) => (
              <li key={step} className="flex gap-2 text-[11px] leading-relaxed">
                <span className="font-mono text-slate-400">{i + 1}.</span>
                <span>
                  <span className="font-semibold text-slate-900">{who}:</span>{' '}
                  <span className="text-slate-600">{step}</span>
                </span>
              </li>
            ))}
          </ol>
          <h4 className="mb-1.5 mt-4 text-[11px] font-semibold text-slate-900">Definição de pronto</h4>
          <ul className="space-y-1">
            {DEFINITION_OF_DONE.map((item) => (
              <li key={item} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenBoard}
        className="group flex w-full flex-col gap-2 rounded-lg border border-blue-200 bg-blue-50 px-5 py-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-100/70 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <div className="text-sm font-semibold text-blue-900">Ver todas as especificações no Roadmap e no Kanban</div>
          <div className="text-xs text-blue-800/80">
            {BACKLOG_SUMMARY.epics} épicos · {BACKLOG_SUMMARY.features} features · {BACKLOG_SUMMARY.stories} histórias ·{' '}
            {BACKLOG_SUMMARY.done} concluídas, com roadmap por release
          </div>
        </div>
        <span className="inline-flex items-center gap-1 self-start rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white sm:self-center">
          Abrir Gestão de tarefas
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </button>
    </section>
  );
};
