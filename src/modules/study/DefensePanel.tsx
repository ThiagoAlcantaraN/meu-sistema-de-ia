import React, { useEffect, useState } from 'react';
import { ChevronDown, Clock } from 'lucide-react';
import { studyApi, type DefenseQuestion } from './studyApi';
import { BulletList, DrillBox, Loading, Panel, SubTitle, secondaryButton, useStudyErrors } from './mentorUi';

const STEPS = [
  'Responda a pergunta na primeira frase. O contexto vem depois.',
  'Dê uma razão e um número que você mediu.',
  'Diga o limite antes que perguntem, junto com o que faria.',
  'Pare. Silêncio é o convite para a próxima pergunta.',
];

/** Treino das perguntas difíceis sobre este projeto: falar, ser corrigido e ver os fatos. */
export const DefensePanel: React.FC = () => {
  const toMessage = useStudyErrors();
  const [questions, setQuestions] = useState<DefenseQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());

  useEffect(() => {
    studyApi
      .defense()
      .then(setQuestions)
      .catch((err) => setError(toMessage(err)));
  }, [toMessage]);

  return (
    <>
      <Panel title="Como responder" subtitle="A mesma estrutura serve para todas as perguntas abaixo.">
        <ol className="grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-semibold text-emerald-800">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </Panel>

      <Panel
        title="Perguntas sobre o projeto"
        subtitle="Fale a resposta no tempo indicado antes de abrir os fatos. A correção confere com o que o projeto faz de verdade."
      >
        {error && <p className="text-sm text-rose-700">{error}</p>}
        {!questions && !error && <Loading />}
        <ul className="space-y-2">
          {questions?.map((q) => (
            <li key={q.id} className="rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setOpen(open === q.id ? null : q.id)}
                aria-expanded={open === q.id}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left"
              >
                <ChevronDown
                  className={`mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform ${open === q.id ? '' : '-rotate-90'}`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 text-sm font-medium text-slate-900">{q.question}</span>
                <span className="shrink-0 text-xs text-slate-500">{q.theme}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-slate-500">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {q.seconds} s
                </span>
              </button>
              {open === q.id && (
                <div className="space-y-3 border-t border-slate-100 px-3 py-3">
                  <DrillBox question={q.question} jobId={null} defenseId={q.id} targetSeconds={q.seconds} sawOutline={seen.has(q.id)} />
                  {seen.has(q.id) ? (
                    <>
                      <div className="space-y-1.5">
                        <SubTitle>Fatos que sustentam a resposta</SubTitle>
                        <BulletList items={q.facts} tone="good" />
                      </div>
                      <p className="text-sm text-slate-700">
                        <span className="font-medium text-slate-900">A próxima pergunta seria: </span>
                        {q.followUp}
                      </p>
                    </>
                  ) : (
                    <button type="button" onClick={() => setSeen(new Set(seen).add(q.id))} className={secondaryButton}>
                      Ver os fatos e a próxima pergunta
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
};
