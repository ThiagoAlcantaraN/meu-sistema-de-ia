import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BadgeCheck, Check, LoaderCircle, Pause, Play, RotateCcw, SendHorizontal } from 'lucide-react';
import { MarkdownRenderer } from '../../../../shared/components/MarkdownRenderer';
import type { Turn } from '../../data/exampleQuestions';
import { markShared, timelineOf, writtenAt, type ReplayStory } from '../../engine/answerReplay';

const TICK_MS = 50;

const Bubble: React.FC<{ person?: boolean; children: React.ReactNode }> = ({ person, children }) => (
  <li className={`flex ${person ? 'justify-end' : 'justify-start'}`}>
    <div
      className={`max-w-[90%] rounded-xl px-3 py-1.5 text-sm leading-snug text-slate-900 shadow-sm ${
        person ? 'rounded-tr-none bg-[#d9fdd3]' : 'rounded-tl-none bg-white'
      }`}
    >
      <p className={`text-2xs font-semibold ${person ? 'text-emerald-800' : 'text-blue-800'}`}>{person ? 'Cliente' : 'Agente'}</p>
      {children}
    </div>
  </li>
);

const Step: React.FC<{ state: 'todo' | 'now' | 'done'; title: string; children?: React.ReactNode }> = ({ state, title, children }) => (
  <li className={`flex gap-2.5 transition-opacity ${state === 'todo' ? 'opacity-40' : ''}`}>
    <span
      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
        state === 'done' ? 'bg-emerald-600 text-white' : state === 'now' ? 'bg-blue-100 text-blue-700' : 'bg-slate-200'
      }`}
    >
      {state === 'done' ? <Check className="h-3.5 w-3.5" /> : state === 'now' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : null}
    </span>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      {state !== 'todo' && children}
    </div>
  </li>
);

interface AnswerReplayProps {
  history: Turn[];
  question: string;
  story: ReplayStory;
}

/** A conversa tocando como um vídeo: o cliente pergunta, o agente busca, escreve aos poucos e confere. */
export const AnswerReplay: React.FC<AnswerReplayProps> = ({ history, question, story }) => {
  const line = useMemo(() => timelineOf(story.answer), [story.answer]);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLOListElement>(null);

  // Começa sozinha quando aparece na tela. Para quem prefere menos movimento, já mostra o fim.
  useEffect(() => {
    setT(0);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setT(line.end);
      return;
    }
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setPlaying(true);
        seen.disconnect();
      },
      { threshold: 0.35 }
    );
    seen.observe(boxRef.current!);
    return () => seen.disconnect();
  }, [line]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      // Com a aba escondida o navegador atrasa o relógio: a cena espera em vez de pular.
      const passed = Math.min(now - last, TICK_MS * 4);
      last = now;
      setT((v) => Math.min(line.end, v + passed));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [playing, line]);

  const over = t >= line.end;
  useEffect(() => {
    if (over) setPlaying(false);
  }, [over]);

  const written = writtenAt(story.answer, t, line);
  const sent = t >= line.sent;
  const typed = sent ? '' : question.slice(0, Math.max(0, Math.floor((question.length * (t - line.typing)) / (line.sent - 400 - line.typing))));

  // A conversa acompanha a última mensagem, sem mexer na rolagem da página.
  useEffect(() => {
    if (playing && chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [playing, written, sent, typed]);

  const stateOf = (from: number, to: number) => (t < from ? 'todo' : t < to ? 'now' : 'done');
  const [first] = story.top;
  const status = t < line.search ? 'Entendendo a pergunta…' : t < line.writing ? 'Buscando nos documentos…' : t < line.checking ? 'Escrevendo…' : 'Conferindo com as fontes…';

  return (
    <div ref={boxRef}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (over) setT(0);
            setPlaying(over || !playing);
          }}
          className="inline-flex w-32 shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {over ? <RotateCcw className="h-3.5 w-3.5" /> : playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {over ? 'Ver de novo' : playing ? 'Pausar' : 'Continuar'}
        </button>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
          <span className="block h-full rounded-full bg-blue-700" style={{ width: `${(t / line.end) * 100}%` }} />
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex h-[34rem] min-w-0 flex-col lg:h-[44rem] overflow-hidden rounded-lg border border-slate-200 bg-[#efeae2]">
          <ol ref={chatRef} aria-label="Conversa do cliente com o agente" className="flex-1 space-y-2 overflow-y-auto p-3">
            {history.map((turn, i) => (
              <Bubble key={i} person={turn.role === 'user'}>
                <p>{turn.text}</p>
              </Bubble>
            ))}
            {sent && (
              <Bubble person>
                <p>{question}</p>
              </Bubble>
            )}
            {sent && (
              <Bubble>
                {written && <MarkdownRenderer markdown={written} />}
                {over ? (
                  <p className="mt-1.5 inline-flex items-center gap-1 text-2xs font-medium text-emerald-800">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Conferida com as fontes
                  </p>
                ) : (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-2xs text-slate-600">
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin text-blue-700 motion-reduce:animate-none" aria-hidden="true" />
                    {status}
                  </p>
                )}
              </Bubble>
            )}
          </ol>
          <div className="flex items-center gap-2 bg-[#f0f2f5] p-2" aria-hidden="true">
            <span className="min-h-9 min-w-0 flex-1 rounded-full bg-white px-4 py-2 text-sm leading-5 text-slate-900">
              {typed || <span className="text-slate-500">Mensagem</span>}
              {typed && <span className="ml-px animate-pulse">|</span>}
            </span>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${typed ? 'bg-emerald-700' : 'bg-slate-400'}`}>
              <SendHorizontal className="h-4 w-4" />
            </span>
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 p-4 lg:h-[44rem] lg:overflow-y-auto">
          <p className="text-sm font-semibold text-slate-900">O que o agente faz enquanto isso</p>
          <ol className="mt-3 space-y-4">
            <Step state={stateOf(line.sent, line.search)} title="Entende a pergunta">
              <p className="text-xs leading-relaxed text-slate-600">Junta com a conversa e busca por: “{story.search}”</p>
            </Step>
            <Step state={stateOf(line.search, line.rerank)} title={t < line.search ? 'Faz a busca híbrida' : `A busca híbrida acha ${story.candidates} trechos`}>
              <p className="text-xs leading-relaxed text-slate-600">
                O trecho #{first.chunk} chega em {first.previousRank}º lugar.
              </p>
            </Step>
            <Step state={stateOf(line.rerank, line.writing)} title={t < line.rerank ? 'Reordena com o reranking' : `O reranking ${first.previousRank === 1 ? 'mantém' : 'põe'} o #${first.chunk} em 1º`}>
              <ol className="mt-1 space-y-1 text-xs">
                {story.top.map((c, i) => (
                  <li
                    key={c.chunk}
                    className={`flex items-center gap-2 rounded-md px-2 py-1 ${i === 0 ? 'bg-emerald-50 font-medium text-emerald-900 ring-1 ring-emerald-300' : 'text-slate-600'}`}
                  >
                    <span className="w-5 shrink-0 tabular-nums">{i + 1}º</span>
                    <span className="shrink-0 font-mono">#{c.chunk}</span>
                    <span className="min-w-0 flex-1 truncate">{c.heading}</span>
                    <span className="shrink-0 font-mono tabular-nums">{c.score.toFixed(3)}</span>
                  </li>
                ))}
              </ol>
            </Step>
            <Step state={stateOf(line.writing, line.checking)} title="Escreve a resposta com esses trechos">
              <div className="mt-1 rounded-md border border-emerald-300 bg-emerald-50/50 p-2.5">
                <p className="text-xs font-semibold text-emerald-900">
                  Fonte 1: o trecho #{first.chunk}, 1º do reranking
                </p>
                <p className="mt-1 max-h-48 overflow-y-auto text-xs leading-relaxed text-slate-700">
                  {markShared(first.content, written).map((part, i) =>
                    part.shared ? (
                      <mark key={i} className="rounded bg-amber-200 px-0.5 font-semibold text-slate-900">
                        {part.text}
                      </mark>
                    ) : (
                      <span key={i}>{part.text}</span>
                    )
                  )}
                </p>
              </div>
              <p className="mt-1 text-2xs text-slate-600">Em amarelo, os números deste trecho que já apareceram na resposta.</p>
            </Step>
            <Step state={stateOf(line.checking, line.end)} title="Confere com as fontes">
              <p className="text-xs leading-relaxed text-slate-600">
                {over ? 'Aprovada: o rascunho vira a resposta final.' : 'Outro modelo compara cada afirmação com os trechos.'}
              </p>
            </Step>
          </ol>
        </div>
      </div>
    </div>
  );
};
