import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, ExternalLink, Lightbulb, Loader2, MessageSquarePlus, RotateCcw, Sparkles, X } from 'lucide-react';
import { useConfirm } from '../../shared/components/ConfirmDialog';
import { DictateButton, appendDictated } from './DictateButton';
import { LevelChange, ShownLevelNote } from './LevelPanel';
import { StudyModal } from './StudyModal';
import { RetryRound, retryItemsFrom } from './RetryRound';
import {
  PAGE_LABELS,
  StudyApiError,
  inDaysLabel,
  shortDate,
  studyApi,
  type GradeResult,
  type RateResult,
  type RatingName,
  type StudySession,
  type StudyPage,
  type StudyTrack,
} from './studyApi';

type Phase = 'loading' | 'empty' | 'intro' | 'choice' | 'open' | 'grading' | 'result' | 'retry' | 'summary' | 'error';

const RATING_INFO: Record<RatingName, { label: string; hint: string; tone: string; ring: string }> = {
  again: { label: 'De novo', hint: 'Não lembrei ou precisei de dica', tone: 'border-rose-200 bg-rose-50 text-rose-900', ring: 'ring-rose-500' },
  hard: { label: 'Difícil', hint: 'Lembrei com muito esforço', tone: 'border-amber-200 bg-amber-50 text-amber-900', ring: 'ring-amber-500' },
  good: { label: 'Bom', hint: 'Lembrei com esforço normal', tone: 'border-emerald-200 bg-emerald-50 text-emerald-900', ring: 'ring-emerald-600' },
  easy: { label: 'Fácil', hint: 'Lembrei na hora', tone: 'border-sky-200 bg-sky-50 text-sky-900', ring: 'ring-sky-600' },
};

interface SummaryRow {
  title: string;
  rating: RatingName;
  nextDate: string;
  inDays: number;
  xp: number;
  correct: number;
  source: string;
}

/**
 * Uma sessão de estudo no método da Skill spaced-repetition: até 2 conceitos,
 * cada um com 2 perguntas curtas de múltipla escolha e 1 aberta. A correção só
 * aparece no fim de cada conceito, com a nota sugerida e quando ele volta.
 */
export const StudySessionDialog: React.FC<{
  page: StudyTrack;
  onClose: () => void;
  onRated: () => void;
  onExpired: () => void;
}> = ({ page, onClose, onRated, onExpired }) => {
  const confirm = useConfirm();
  const [phase, setPhase] = useState<Phase>('loading');
  const [session, setSession] = useState<StudySession | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [choices, setChoices] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [openText, setOpenText] = useState('');
  /** Relógio da velocidade: quando a pergunta apareceu, o tempo de cada escolha e a primeira tecla da aberta. */
  const shownAt = useRef(0);
  const choiceTimes = useRef<number[]>([]);
  const thinkMs = useRef<number | null>(null);
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [rated, setRated] = useState<RateResult | null>(null);
  const [rating, setRating] = useState(false);
  /** Índices das perguntas que errei e acertei na rodada "Tentar de novo"; null = ainda não tentei. */
  const [retryFixed, setRetryFixed] = useState<number[] | null>(null);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof StudyApiError && err.status === 401) {
        onExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Algo deu errado.');
    },
    [onExpired]
  );

  const start = useCallback(
    async (early = false) => {
      setPhase('loading');
      setError(null);
      setCardIndex(0);
      setSummary([]);
      try {
        const s = await studyApi.session(page, early);
        setSession(s);
        resetCard();
        setPhase(s.cards.length ? 'intro' : 'empty');
      } catch (err) {
        handleError(err);
        setPhase('error');
      }
    },
    [page, handleError]
  );

  useEffect(() => {
    void start();
  }, [start]);

  useEffect(() => {
    if (phase === 'choice' || phase === 'open') shownAt.current = performance.now();
  }, [phase, cardIndex, questionIndex]);

  // A cada passo novo, o foco vai para o campo ou botão principal dele.
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase === 'grading') return;
    bodyRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [phase, cardIndex, questionIndex, rated]);

  function resetCard() {
    setQuestionIndex(0);
    setChoices([]);
    setSelected(null);
    setOpenText('');
    choiceTimes.current = [];
    thinkMs.current = null;
    setGrade(null);
    setRated(null);
    setRetryFixed(null);
  }

  const card = session?.cards[cardIndex];
  const totalCards = session?.cards.length ?? 0;
  const inProgress = ['intro', 'choice', 'open', 'grading', 'result', 'retry'].includes(phase) && !rated;
  const retryItems = useMemo(() => (grade ? retryItemsFrom(grade.results) : []), [grade]);

  const requestClose = async () => {
    if (
      inProgress &&
      (phase !== 'intro' || cardIndex > 0) &&
      !(await confirm({
        title: 'Sair do estudo?',
        message: 'O conceito em andamento não é salvo. Os que você já avaliou continuam salvos.',
        confirmLabel: 'Sair',
        cancelLabel: 'Continuar estudando',
      }))
    ) {
      return;
    }
    onClose();
  };

  const answerChoice = () => {
    if (selected === null || !card) return;
    const next = [...choices, selected];
    choiceTimes.current.push(performance.now() - shownAt.current);
    setChoices(next);
    setSelected(null);
    if (questionIndex + 1 < card.choices.length) setQuestionIndex(questionIndex + 1);
    else setPhase('open');
  };

  const submitOpen = async () => {
    if (!card || !session?.sessionId) return;
    setPhase('grading');
    setError(null);
    try {
      const times = choiceTimes.current;
      setGrade(
        await studyApi.grade({
          sessionId: session.sessionId,
          cardId: card.id,
          choices,
          open: openText,
          choiceMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
          thinkMs: thinkMs.current,
        })
      );
      setPhase('result');
    } catch (err) {
      handleError(err);
      setPhase('open');
    }
  };

  const rate = async (name: RatingName) => {
    if (!card || !session?.sessionId || !grade || rating) return;
    setRating(true);
    setError(null);
    try {
      const result = await studyApi.rate(session.sessionId, card.id, name);
      setRated(result);
      setSummary((rows) => [
        ...rows,
        { title: card.title, rating: name, nextDate: result.nextDate, inDays: result.inDays, xp: result.xp, correct: grade.correctCount, source: grade.source },
      ]);
      onRated();
    } catch (err) {
      handleError(err);
    } finally {
      setRating(false);
    }
  };

  const nextCard = () => {
    if (cardIndex + 1 < totalCards) {
      setCardIndex(cardIndex + 1);
      resetCard();
      setPhase('intro');
    } else {
      setPhase('summary');
    }
  };

  // Progresso: 4 passos por conceito (2 escolhas, a aberta e a correção avaliada).
  const stepsDone =
    cardIndex * 4 +
    (phase === 'choice' ? questionIndex : phase === 'open' || phase === 'grading' ? 2 : phase === 'result' || phase === 'retry' ? (rated ? 4 : 3) : 0);
  const progress = phase === 'summary' ? 1 : totalCards ? stepsDone / (totalCards * 4) : 0;
  const scope = page === 'all' ? 'tudo o que vence hoje' : session?.label ?? PAGE_LABELS[page as StudyPage] ?? 'Estudo';

  const progressBar =
    totalCards > 0 && phase !== 'empty' ? (
      <div className="px-5 pt-3">
        <div
          className="h-2 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label="Progresso da sessão"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    ) : null;

  return (
    <StudyModal title={`Estudo · ${scope}`} labelId="study-session-title" onClose={requestClose} header={progressBar}>
      <div ref={bodyRef}>
      {phase === 'loading' && (
        <div className="flex flex-col items-center gap-3 py-12 text-center text-sm text-slate-600">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
          Preparando as perguntas…
        </div>
      )}

      {phase === 'error' && (
        <div className="space-y-4 py-6 text-center">
          <p className="text-sm text-rose-700">{error}</p>
          <button type="button" onClick={() => void start()} className="rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800">
            Tentar de novo
          </button>
        </div>
      )}

      {phase === 'empty' && session && (
        <div className="space-y-4 py-6 text-center">
          <Check className="mx-auto h-8 w-8 text-emerald-600" />
          <p className="text-sm font-medium text-slate-900">Nada para revisar agora em {scope}.</p>
          {session.nextDate && <p className="text-xs text-slate-600">A próxima revisão vence em {shortDate(session.nextDate)}.</p>}
          {page !== 'all' && session.nextDate && (
            <button
              type="button"
              onClick={() => void start(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Revisar antes
            </button>
          )}
        </div>
      )}

      {phase === 'intro' && card && (
        <div className="space-y-4 py-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Conceito {cardIndex + 1} de {totalCards}
            {card.isNew && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 normal-case tracking-normal text-emerald-800">novo</span>}
          </p>
          <h3 className="text-xl font-semibold text-slate-900">{card.title}</h3>
          <p className="text-sm text-slate-600">
            Tema: {card.topic}. São 2 perguntas rápidas e 1 aberta, de nível {card.levelLabel}. A correção vem no fim.
          </p>
          <button
            type="button"
            data-autofocus
            onClick={() => setPhase('choice')}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
          >
            Começar <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {phase === 'choice' && card && (
        <div className="space-y-4">
          <QuestionHeader title={card.title} index={questionIndex + 1} />
          <p className="text-base font-medium leading-snug text-slate-900">{card.choices[questionIndex].question}</p>
          <div role="radiogroup" aria-label="Alternativas" className="space-y-2">
            {card.choices[questionIndex].options.map((option, i) => (
              <button
                key={`${questionIndex}-${i}`}
                type="button"
                role="radio"
                aria-checked={selected === i}
                data-autofocus={i === 0 ? true : undefined}
                onClick={() => setSelected(i)}
                className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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
          <ContinueButton disabled={selected === null} onClick={answerChoice} label="Responder" />
        </div>
      )}

      {(phase === 'open' || phase === 'grading') && card && (
        <div className="space-y-4">
          <QuestionHeader title={card.title} index={3} />
          <p className="text-base font-medium leading-snug text-slate-900">{card.open}</p>
          <label htmlFor="study-open" className="sr-only">
            Sua resposta
          </label>
          <textarea
            id="study-open"
            data-autofocus
            rows={5}
            value={openText}
            disabled={phase === 'grading'}
            onChange={(e) => {
              thinkMs.current ??= performance.now() - shownAt.current;
              setOpenText(e.target.value);
            }}
            placeholder="Responda como numa entrevista, em 2 a 4 frases. Escreva ou dite."
            className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none disabled:bg-slate-50"
          />
          <DictateButton
            key={cardIndex}
            disabled={phase === 'grading'}
            onText={(dictated) => {
              thinkMs.current ??= performance.now() - shownAt.current;
              setOpenText((current) => appendDictated(current, dictated));
            }}
          />
          {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
          <ContinueButton
            disabled={phase === 'grading'}
            onClick={() => void submitOpen()}
            label={phase === 'grading' ? 'Corrigindo…' : openText.trim() ? 'Enviar para correção' : 'Não sei'}
            busy={phase === 'grading'}
          />
        </div>
      )}

      {phase === 'result' && card && grade && (
        <div className="space-y-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-lg font-semibold text-slate-900">{card.title}</h3>
            <span className={`text-sm font-semibold ${grade.correctCount === 3 ? 'text-emerald-700' : 'text-slate-700'}`}>
              {grade.correctCount} de 3
            </span>
          </div>

          <ol className="space-y-3">
            {grade.results.map((r, i) => (
              <li key={i} className={`rounded-xl border p-3 ${r.correct ? 'border-emerald-200 bg-emerald-50/50' : 'border-rose-200 bg-rose-50/50'}`}>
                <div className="flex items-start gap-2">
                  {r.correct ? (
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-label="Certo" />
                  ) : (
                    <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-label="Errado" />
                  )}
                  <div className="min-w-0 space-y-1.5 text-xs leading-relaxed">
                    <p className="font-medium text-slate-900">{r.question}</p>
                    {!r.correct && retryFixed?.includes(i) && (
                      <span className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                        Corrigi na nova tentativa
                      </span>
                    )}
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-700">Sua resposta:</span> {r.yourAnswer}
                    </p>
                    {r.kind === 'open' && <p className="text-slate-700">{r.feedback}</p>}
                    {r.kind === 'choice' && !r.correct && <p className="text-slate-700">{r.feedback}</p>}
                    {r.couldAdd && (
                      <p className="flex gap-1.5 text-slate-700">
                        <MessageSquarePlus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700" aria-hidden="true" />
                        {r.couldAdd}
                      </p>
                    )}
                    <p className="flex gap-1.5 rounded-md bg-white/70 px-2 py-1.5 text-slate-800">
                      <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                      <span>
                        <span className="font-medium">Resposta modelo:</span> {r.modelAnswer}
                      </span>
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <ShownLevelNote shown={grade.shown} />

          {!rated && retryItems.length > 0 && retryFixed === null && (
            <div className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-sky-950">
                Errou {retryItems.length === 1 ? '1 pergunta' : `${retryItems.length} perguntas`}. Tente de novo agora, com a
                correção fresca, antes de dar a nota.
              </p>
              <button
                type="button"
                data-autofocus
                onClick={() => setPhase('retry')}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Tentar de novo
              </button>
            </div>
          )}

          {!rated ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-900">Quão difícil foi lembrar?</p>
              {retryFixed !== null && (
                <p className="text-xs text-slate-600">
                  A nota sugerida conta a primeira tentativa: é ela que mostra quanto você lembrava. A nova tentativa fixa a
                  ideia, e o conceito volta logo para conferir.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(RATING_INFO) as RatingName[]).map((name) => {
                  const info = RATING_INFO[name];
                  const suggested = grade.suggested === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={rating}
                      onClick={() => void rate(name)}
                      className={`rounded-xl border px-3 py-2 text-left transition-shadow disabled:opacity-50 focus:outline-none focus-visible:ring-2 ${info.tone} ${
                        suggested ? `ring-2 ${info.ring}` : 'hover:shadow-sm'
                      }`}
                    >
                      <span className="flex items-center justify-between text-sm font-semibold">
                        {info.label}
                        {suggested && <span className="text-[10px] font-medium uppercase tracking-wide">sugerida</span>}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug opacity-80">{info.hint}</span>
                      <span className="mt-1 block text-[11px] font-medium">Volta {inDaysLabel(grade.daysIfRated[name])}</span>
                    </button>
                  );
                })}
              </div>
              {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white">
                <span>
                  <span className="font-semibold">{card.title}</span> volta em {shortDate(rated.nextDate)} ({inDaysLabel(rated.inDays)}).
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />+{rated.xp} XP
                </span>
              </div>
              <LevelChange {...rated.level} />
              {rated.struggling && (
                <p className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Este conceito está difícil: errou 3 das últimas 4 revisões. Vale reler a fonte antes da próxima.{' '}
                    {grade.source && (
                      <a href={grade.source} target="_blank" rel="noreferrer" className="font-medium underline">
                        Abrir a fonte
                      </a>
                    )}
                  </span>
                </p>
              )}
              <ContinueButton autoFocus onClick={nextCard} label={cardIndex + 1 < totalCards ? 'Próximo conceito' : 'Ver o resumo'} />
            </div>
          )}
        </div>
      )}

      {phase === 'retry' && grade && (
        <RetryRound
          items={retryItems}
          onDone={(fixed) => {
            setRetryFixed(fixed);
            setPhase('result');
          }}
        />
      )}

      {phase === 'summary' && session && (
        <div className="space-y-4">
          <div className="text-center">
            <Sparkles className="mx-auto h-8 w-8 text-emerald-600" aria-hidden="true" />
            <p className="mt-2 text-lg font-semibold text-slate-900">Sessão concluída</p>
            <p className="text-sm text-emerald-700">+{summary.reduce((sum, r) => sum + r.xp, 0)} XP</p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Conceito</th>
                  <th className="px-3 py-2 font-medium">Acertos</th>
                  <th className="px-3 py-2 font-medium">Nota</th>
                  <th className="px-3 py-2 font-medium">Volta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.map((row) => (
                  <tr key={row.title}>
                    <td className="px-3 py-2 text-slate-900">
                      {row.title}
                      {row.rating === 'again' && row.source && (
                        <a href={row.source} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-0.5 text-blue-700 hover:underline">
                          reler <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-slate-700">{row.correct} de 3</td>
                    <td className="px-3 py-2 text-slate-700">{RATING_INFO[row.rating].label}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-700">{shortDate(row.nextDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
              Fechar
            </button>
            {session.leftAfterThis > 0 && (
              <button
                type="button"
                onClick={() => void start()}
                className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                Mais uma rodada ({session.leftAfterThis} restantes)
              </button>
            )}
          </div>
        </div>
      )}
      </div>
    </StudyModal>
  );
};

const QuestionHeader: React.FC<{ title: string; index: number }> = ({ title, index }) => (
  <p className="text-xs font-medium text-slate-500">
    {title} · pergunta {index} de 3
  </p>
);

const ContinueButton: React.FC<{ onClick: () => void; label: string; disabled?: boolean; busy?: boolean; autoFocus?: boolean }> = ({
  onClick,
  label,
  disabled,
  busy,
  autoFocus,
}) => (
  <div className="flex justify-end pt-1">
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-autofocus={autoFocus ? true : undefined}
      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 sm:w-auto"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {label}
    </button>
  </div>
);
