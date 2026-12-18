import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Lightbulb, X } from 'lucide-react';
import type { QuestionResult } from './studyApi';

/**
 * "Tentar de novo", como no Duolingo: só o que errei volta, com resposta na
 * hora. A múltipla escolha volta com as alternativas embaralhadas; a aberta
 * volta como a resposta modelo com um termo em lacuna para completar.
 * O que errar de novo volta mais uma vez no fim da fila (até 3 tentativas).
 */

type Item =
  | { key: number; kind: 'choice'; question: string; options: string[]; correct: number }
  | { key: number; kind: 'cloze'; question: string; before: string; after: string; answers: string[] };

const MAX_TRIES = 3;

function shuffled<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Sem acento, caixa, pontuação nem espaços sobrando. */
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = temp;
    }
  }
  return row[b.length];
}

/** 'exact' | 'typo' (uma letra trocada num termo de 6+ letras) | 'wrong'. */
function checkTerm(typed: string, answers: string[]): 'exact' | 'typo' | 'wrong' {
  const t = normalize(typed);
  if (!t) return 'wrong';
  let typo = false;
  for (const answer of answers) {
    const a = normalize(answer);
    if (t === a) return 'exact';
    if (a.length >= 6 && distance(t, a) <= 1) typo = true;
  }
  return typo ? 'typo' : 'wrong';
}

export function retryItemsFrom(results: QuestionResult[]): Item[] {
  const items: Item[] = [];
  results.forEach((r, key) => {
    if (r.correct) return;
    if (r.kind === 'choice' && r.options && r.correctIndex !== undefined) {
      const order = shuffled(r.options.map((_, i) => i));
      items.push({ key, kind: 'choice', question: r.question, options: order.map((i) => r.options![i]), correct: order.indexOf(r.correctIndex) });
    } else if (r.kind === 'open' && r.cloze) {
      const [before, after] = r.cloze.text.split('____');
      items.push({ key, kind: 'cloze', question: r.question, before, after: after ?? '', answers: r.cloze.answers });
    }
  });
  return items;
}

export const RetryRound: React.FC<{
  items: Item[];
  onDone: (fixed: number[]) => void;
}> = ({ items, onDone }) => {
  const total = items.length;
  const [queue, setQueue] = useState<Item[]>(items);
  const [tries, setTries] = useState<Record<number, number>>({});
  const [fixed, setFixed] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [verdict, setVerdict] = useState<null | { ok: boolean; typo?: boolean; reveal: string; finalTry: boolean }>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);

  const item = queue[0];
  const hint = useMemo(() => {
    if (item?.kind !== 'cloze') return '';
    const word = item.answers[0];
    return `Começa com "${word[0]}" e tem ${word.length} ${word.length === 1 ? 'letra' : 'letras'}.`;
  }, [item]);

  useEffect(() => {
    if (verdict) continueRef.current?.focus();
    else if (item?.kind === 'cloze') inputRef.current?.focus();
    else firstOptionRef.current?.focus();
  }, [verdict, item]);

  if (!item) return null;

  const canCheck = item.kind === 'choice' ? picked !== null : typed.trim().length > 0;

  const check = () => {
    if (!canCheck || verdict) return;
    const attempt = (tries[item.key] ?? 0) + 1;
    setTries((t) => ({ ...t, [item.key]: attempt }));
    let ok: boolean;
    let typo = false;
    let reveal: string;
    if (item.kind === 'choice') {
      ok = picked === item.correct;
      reveal = item.options[item.correct];
    } else {
      const result = checkTerm(typed, item.answers);
      ok = result !== 'wrong';
      typo = result === 'typo';
      reveal = item.answers[0];
    }
    if (ok) setFixed((f) => [...f, item.key]);
    setVerdict({ ok, typo, reveal, finalTry: !ok && attempt >= MAX_TRIES });
  };

  const next = () => {
    const rest = queue.slice(1);
    // Errou e ainda tem tentativa: volta para o fim da fila, com as alternativas em outra ordem.
    if (verdict && !verdict.ok && !verdict.finalTry) {
      rest.push(item.kind === 'choice' ? reshuffle(item) : item);
    }
    setVerdict(null);
    setPicked(null);
    setTyped('');
    setShowHint(false);
    if (rest.length === 0) onDone(fixed);
    else setQueue(rest);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs font-medium text-slate-500">
        Tentar de novo · {fixed.length} de {total} corrigidas
      </p>

      {item.kind === 'choice' ? (
        <>
          <p className="text-base font-medium leading-snug text-slate-900">{item.question}</p>
          <div role="radiogroup" aria-label="Alternativas" className="space-y-2">
            {item.options.map((option, i) => {
              const isRight = verdict && i === item.correct;
              const isWrongPick = verdict && !verdict.ok && i === picked;
              return (
                <button
                  key={`${item.key}-${option}`}
                  ref={i === 0 ? firstOptionRef : undefined}
                  type="button"
                  role="radio"
                  aria-checked={picked === i}
                  disabled={!!verdict}
                  onClick={() => setPicked(i)}
                  className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isRight
                      ? 'border-emerald-500 bg-emerald-50 text-slate-900'
                      : isWrongPick
                        ? 'border-rose-400 bg-rose-50 text-slate-900'
                        : picked === i
                          ? 'border-sky-500 bg-sky-50 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-slate-300 text-[11px] font-semibold text-slate-500">
                    {String.fromCharCode(65 + i)}
                  </span>
                  {option}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-600">Complete a resposta modelo de: “{item.question}”</p>
          <p className="rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-base leading-loose text-slate-900">
            {item.before}
            <label htmlFor="retry-blank" className="sr-only">
              Termo que falta
            </label>
            <input
              id="retry-blank"
              ref={inputRef}
              value={typed}
              disabled={!!verdict}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  check();
                }
              }}
              autoComplete="off"
              spellCheck={false}
              size={Math.max(8, item.answers[0].length + 2)}
              className={`mx-1 inline-block rounded-md border-b-2 bg-slate-50 px-2 py-0.5 text-base font-medium focus:outline-none ${
                verdict ? (verdict.ok ? 'border-emerald-500 text-emerald-800' : 'border-rose-400 text-rose-800') : 'border-sky-500 text-slate-900'
              }`}
            />
            {item.after}
          </p>
          {!verdict && (
            <button
              type="button"
              onClick={() => setShowHint(true)}
              disabled={showHint}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:underline disabled:no-underline disabled:text-slate-600"
            >
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              {showHint ? hint : 'Ver dica'}
            </button>
          )}
        </>
      )}

      {verdict ? (
        <div
          role="status"
          className={`flex flex-col gap-3 rounded-xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
            verdict.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2 text-sm">
            {verdict.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>
              {verdict.ok ? (
                verdict.typo ? (
                  <>
                    Isso! Cuidado com a digitação: <span className="font-semibold">{verdict.reveal}</span>.
                  </>
                ) : (
                  'Isso!'
                )
              ) : (
                <>
                  A resposta é <span className="font-semibold">{verdict.reveal}</span>.
                  {verdict.finalTry ? ' Fica para a próxima revisão.' : ' Ela volta no fim para você tentar de novo.'}
                </>
              )}
            </span>
          </div>
          <button
            ref={continueRef}
            type="button"
            onClick={next}
            className={`shrink-0 rounded-xl px-5 py-2 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
              verdict.ok ? 'bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-600' : 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-600'
            }`}
          >
            Continuar
          </button>
        </div>
      ) : (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={check}
            disabled={!canCheck}
            className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 sm:w-auto"
          >
            Verificar
          </button>
        </div>
      )}
    </div>
  );
};

function reshuffle(item: Extract<Item, { kind: 'choice' }>): Item {
  const order = shuffled(item.options.map((_, i) => i));
  return { ...item, options: order.map((i) => item.options[i]), correct: order.indexOf(item.correct) };
}
