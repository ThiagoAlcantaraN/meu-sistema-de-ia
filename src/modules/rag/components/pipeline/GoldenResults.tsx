import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, CheckCircle2, HelpCircle, X, XCircle } from 'lucide-react';
import { MarkdownRenderer } from '../../../../shared/components/MarkdownRenderer';
import { ragApi, type EvalCaseResult, type EvalRun } from '../../api/ragApi';
import { GOLDEN_CASES } from '../../data/goldenAnswers';
import { changeOf, goldenScore, isRight } from '../../engine/goldenReview';
import { StageSection } from './StageSection';

interface GoldenResultsProps {
  run: EvalRun;
  results: EvalCaseResult[] | undefined;
  previous: Map<string, EvalCaseResult>;
  /** Só o dono do site dá nota; os visitantes veem. */
  owner: boolean;
  /** Rodada da simulação: não está no banco, então não recebe voto. */
  recorded: boolean;
  onReviewed: (question: string, correct: boolean | null) => void;
}

const Grade: React.FC<{ right: boolean | null }> = ({ right }) =>
  right === null ? (
    <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
      <HelpCircle className="h-4 w-4" /> Sem nota
    </span>
  ) : right ? (
    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
      <CheckCircle2 className="h-4 w-4" /> Certa
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
      <XCircle className="h-4 w-4" /> Errada
    </span>
  );

/** A resposta do agente ao lado do gabarito, com a nota do juiz e o voto de quem confere. */
export const GoldenResults: React.FC<GoldenResultsProps> = ({ run, results, previous, owner, recorded, onReviewed }) => {
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const order = new Map(GOLDEN_CASES.map((c, i) => [c.question, i]));
  const graded = (results?.filter((r) => r.answer?.graded) ?? []).sort(
    (a, b) => (order.get(a.question) ?? order.size) - (order.get(b.question) ?? order.size)
  );
  const score = goldenScore(graded);

  const review = async (question: string, correct: boolean | null) => {
    setSaving(question);
    setError(null);
    try {
      await ragApi.reviewAnswer(run.id, question, correct);
      onReviewed(question, correct);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <StageSection
      step="8.4"
      title="A resposta do agente e o gabarito"
      description={
        <>
          Rodada “{run.label}”, com o gabarito da {run.config.golden}. Consultou {run.config.documents.map((d) => d.file_name).join(' e ')}.
        </>
      }
    >
      {!results ? (
        <p className="text-2xs text-slate-500">Carregando…</p>
      ) : (
        <>
          <div className="space-y-1 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-700">
            <p>
              <strong className="font-semibold text-slate-900">
                {score.right} de {score.total} respostas certas.
              </strong>{' '}
              {score.reviewed === 0
                ? 'Por enquanto a nota é só do juiz: nenhuma foi conferida por uma pessoa.'
                : `Conferi ${score.reviewed}, e o juiz tinha dado a mesma nota em ${score.agreed}. Onde discordamos, vale a minha.`}
            </p>
            {score.faithfulButWrong > 0 && (
              <p>
                {score.faithfulButWrong === 1 ? 'Uma resposta errada passou' : `${score.faithfulButWrong} respostas erradas passaram`} pela
                conferência de fidelidade: o que foi dito está nos trechos, mas não responde certo à pergunta. Só o gabarito mostra isso.
              </p>
            )}
            {score.rightButBlocked > 0 && (
              <p>
                {score.rightButBlocked === 1 ? 'Uma resposta certa foi barrada' : `${score.rightButBlocked} respostas certas foram barradas`} pelos
                guardrails. O cliente veria um aviso no lugar dela.
              </p>
            )}
          </div>
          {error && <p className="mt-2 rounded-md bg-rose-50 px-3 py-2 text-2xs text-rose-800">{error}</p>}

          <ol className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
            {graded.map((r) => {
              const g = r.answer!.graded!;
              const change = changeOf(r, previous.get(r.question));
              return (
                <li key={r.question} className="py-4 text-xs leading-relaxed">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="min-w-0 flex-1 basis-64 font-semibold text-slate-900">{r.question}</p>
                    {change && (
                      <span className={`inline-flex items-center gap-1 text-2xs font-medium ${change === 'piorou' ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {change === 'piorou' ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUp className="h-3.5 w-3.5" />}
                        {change === 'piorou' ? 'Antes estava certa' : 'Antes estava errada'}
                      </span>
                    )}
                    <Grade right={isRight(r)} />
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1.6fr_1.2fr]">
                    <div className="min-w-0">
                      <p className="text-2xs font-semibold text-slate-500">Gabarito</p>
                      <p className="mt-0.5 text-slate-800">{g.golden}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-2xs font-semibold text-slate-500">
                        Resposta do agente
                        {r.answer!.verdict === 'blocked-output' && <span className="text-rose-700"> (barrada pelos guardrails)</span>}
                      </p>
                      <div className="mt-0.5 max-h-44 overflow-y-auto text-slate-800">
                        {g.text ? <MarkdownRenderer markdown={g.text} /> : 'Não encontrou trecho para responder.'}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-2xs font-semibold text-slate-500">
                        Juiz{g.judge.correct === null ? '' : g.judge.correct ? ': certa' : ': errada'}
                      </p>
                      <p className="mt-0.5 text-slate-600">{g.judge.reason}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-2xs">
                        {owner ? (
                          [
                            { value: true, label: 'Acertou', Icon: Check, on: 'border-emerald-600 bg-emerald-50 text-emerald-800' },
                            { value: false, label: 'Errou', Icon: X, on: 'border-rose-600 bg-rose-50 text-rose-800' },
                          ].map(({ value, label, Icon, on }) => (
                            <button
                              key={label}
                              type="button"
                              aria-pressed={g.human === value}
                              disabled={saving === r.question}
                              onClick={() => review(r.question, g.human === value ? null : value)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-medium disabled:opacity-40 ${
                                g.human === value ? on : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                              {label}
                            </button>
                          ))
                        ) : (
                          <span className="text-slate-500">
                            {g.human === null ? 'Ainda não conferi esta.' : `Eu conferi: ${g.human ? 'acertou' : 'errou'}.`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {recorded ? (
            <p className="mt-2 text-2xs text-slate-500">Nas rodadas feitas aqui no site, marco Acertou ou Errou em cada resposta.</p>
          ) : !owner && <p className="mt-2 text-2xs text-slate-500">Quem marca acertou ou errou sou eu, com o meu login.</p>}
        </>
      )}
    </StageSection>
  );
};
