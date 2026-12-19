import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Loader2, X } from 'lucide-react';
import { useConfirm } from '../../shared/components/ConfirmDialog';
import { LevelSummary, ShownLevelNote } from './LevelPanel';
import { StudyModal } from './StudyModal';
import { SubTitle, inputClass, primaryButton, secondaryButton } from './mentorUi';
import { StudyApiError, studyApi, type PlacementQuestion, type PlacementResult } from './studyApi';

type Phase = 'intro' | 'loading' | 'question' | 'finishing' | 'result';

/**
 * Teste de nivelamento: uma pergunta rápida e uma aberta por área técnica, mais
 * uma de experiência. A correção só aparece no fim, com o nível de cada área.
 */
export const PlacementDialog: React.FC<{ onClose: () => void; onFinished: () => void; onExpired: () => void }> = ({
  onClose,
  onFinished,
  onExpired,
}) => {
  const confirm = useConfirm();
  const [phase, setPhase] = useState<Phase>('intro');
  const [id, setId] = useState<string | null>(null);
  const [question, setQuestion] = useState<PlacementQuestion | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [openCount, setOpenCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0);
  const firstKeyAt = useRef<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const fail = useCallback(
    (err: unknown) => {
      if (err instanceof StudyApiError && err.status === 401) return onExpired();
      setError(err instanceof Error ? err.message : 'Algo deu errado.');
    },
    [onExpired]
  );

  // Cada pergunta nova zera o relógio e leva o foco para a resposta.
  useEffect(() => {
    if (phase !== 'question') return;
    shownAt.current = performance.now();
    firstKeyAt.current = null;
    bodyRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [phase, question]);

  const show = (next: PlacementQuestion) => {
    setQuestion(next);
    setSelected(null);
    setText('');
    setPhase('question');
  };

  const start = async () => {
    setPhase('loading');
    setError(null);
    try {
      const started = await studyApi.startPlacement();
      setId(started.id);
      show(started.question);
    } catch (err) {
      fail(err);
      setPhase('intro');
    }
  };

  const finish = async (placementId: string) => {
    setPhase('finishing');
    setError(null);
    try {
      setResult(await studyApi.finishPlacement(placementId));
      setPhase('result');
      onFinished();
    } catch (err) {
      fail(err);
    }
  };

  const answer = async () => {
    if (!id || !question || sending) return;
    setSending(true);
    setError(null);
    const now = performance.now();
    try {
      const { question: next } = await studyApi.answerPlacement({
        id,
        index: question.index,
        choice: selected,
        open: text,
        ms: now - shownAt.current,
        thinkMs: firstKeyAt.current === null ? null : firstKeyAt.current - shownAt.current,
      });
      if (question.kind === 'open') setOpenCount((n) => n + 1);
      if (next) show(next);
      else await finish(id);
    } catch (err) {
      fail(err);
    } finally {
      setSending(false);
    }
  };

  const requestClose = async () => {
    if (
      phase === 'question' &&
      !(await confirm({
        title: 'Sair do teste?',
        message: openCount
          ? 'As respostas deste teste não contam se você sair. Para aproveitar o que já respondeu, use "Terminar agora e ver o nível".'
          : 'O teste recomeça do zero na próxima vez.',
        confirmLabel: 'Sair',
        cancelLabel: 'Continuar o teste',
      }))
    ) {
      return;
    }
    onClose();
  };

  const progress = phase === 'result' || phase === 'finishing' ? 1 : question && phase === 'question' ? question.index / question.total : 0;

  return (
    <StudyModal
      title="Teste de nivelamento"
      labelId="placement-title"
      onClose={() => void requestClose()}
      header={
        phase !== 'intro' && phase !== 'loading' ? (
          <div className="px-5 pt-3">
            <div
              className="h-2 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label="Progresso do teste"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
            >
              <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
        ) : null
      }
    >
      <div ref={bodyRef}>
        {phase === 'intro' && (
          <div className="space-y-4 py-2">
            <h3 className="text-xl font-semibold text-slate-900">De onde você parte?</h3>
            <div className="space-y-2 text-sm text-slate-700">
              <p>São 13 perguntas: uma rápida e uma aberta em cada uma das 6 áreas técnicas, e uma de experiência no fim.</p>
              <p>Responda como numa entrevista, em 2 a 5 frases. Diga o porquê da sua escolha e o que pode dar errado: é isso que separa os níveis.</p>
              <p>Se não souber, diga que não sabe. A correção aparece só no fim, e você pode terminar antes.</p>
            </div>
            {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
            <button type="button" data-autofocus onClick={() => void start()} className={primaryButton}>
              Começar <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {(phase === 'loading' || (phase === 'finishing' && !error)) && (
          <div className="flex flex-col items-center gap-3 py-12 text-center text-sm text-slate-600" aria-live="polite">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
            {phase === 'loading' ? 'Preparando as perguntas…' : 'Corrigindo as respostas e calculando o nível…'}
          </div>
        )}

        {phase === 'finishing' && error && (
          <div className="space-y-4 py-6 text-center">
            <p className="text-sm text-rose-700">{error}</p>
            <button type="button" onClick={() => id && void finish(id)} className={secondaryButton}>
              Tentar de novo
            </button>
          </div>
        )}

        {phase === 'question' && question && (
          <div className="space-y-4">
            <p className="text-xs font-medium text-slate-500">
              {question.areaLabel} · pergunta {question.index + 1} de {question.total}
            </p>
            <p className="text-base font-medium leading-snug text-slate-900">{question.question}</p>

            {question.kind === 'choice' ? (
              <div role="radiogroup" aria-label="Alternativas" className="space-y-2">
                {question.options.map((option, i) => (
                  <button
                    key={`${question.index}-${i}`}
                    type="button"
                    role="radio"
                    aria-checked={selected === i}
                    data-autofocus={i === 0 ? true : undefined}
                    onClick={() => setSelected(i)}
                    className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      selected === i ? 'border-emerald-500 bg-emerald-50 text-slate-900' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-semibold ${
                        selected === i ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 text-slate-500'
                      }`}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    {option}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <label htmlFor="placement-open" className="sr-only">
                  Sua resposta
                </label>
                <textarea
                  id="placement-open"
                  data-autofocus
                  rows={6}
                  value={text}
                  onChange={(e) => {
                    firstKeyAt.current ??= performance.now();
                    setText(e.target.value);
                  }}
                  placeholder="O que você faria, por que, e o que pode dar errado."
                  className={inputClass}
                />
              </>
            )}

            {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              {openCount > 0 ? (
                <button type="button" disabled={sending} onClick={() => id && void finish(id)} className={`${secondaryButton} justify-center`}>
                  Terminar agora e ver o nível
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={sending || (question.kind === 'choice' && selected === null)}
                onClick={() => void answer()}
                className={`${primaryButton} justify-center`}
              >
                {sending && <Loader2 className="h-4 w-4 animate-spin" />}
                {question.kind === 'open' && !text.trim() ? 'Não sei' : 'Responder'}
              </button>
            </div>
          </div>
        )}

        {phase === 'result' && result && (
          <div className="space-y-6">
            <LevelSummary report={result.report} />
            {result.failed > 0 && (
              <p className="text-xs text-amber-900">
                {result.failed === 1 ? '1 resposta não pôde ser corrigida e ficou' : `${result.failed} respostas não puderam ser corrigidas e ficaram`} de fora.
              </p>
            )}
            <div className="space-y-3">
              <SubTitle>Suas respostas</SubTitle>
              {result.answers.map((a, i) => (
                <div key={i} className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs leading-relaxed text-slate-700">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-500">{a.areaLabel}</span>
                    {a.choiceCorrect !== null && (
                      <span className={`inline-flex items-center gap-1 ${a.choiceCorrect ? 'text-emerald-800' : 'text-rose-800'}`}>
                        {a.choiceCorrect ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}
                        Pergunta rápida {a.choiceCorrect ? 'certa' : 'errada'}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900">{a.question}</p>
                  <p className="whitespace-pre-line">{a.answer}</p>
                  <ShownLevelNote shown={a.shown} />
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className={primaryButton}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </div>
    </StudyModal>
  );
};
