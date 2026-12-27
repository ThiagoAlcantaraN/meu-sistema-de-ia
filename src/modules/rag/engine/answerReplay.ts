/** A cena da etapa Respostas: uma pergunta gravada, tocada de novo como um vídeo, sem chamar o modelo. */
import type { SearchResult, StoredAskRun } from '../api/ragApi';
import { answerTimes, type AnswerTimes } from './liveAsk';

export interface ReplayChunk {
  /** Número do chunk como aparece nas outras etapas (#27). */
  chunk: number;
  heading: string;
  previousRank: number;
  score: number;
  content: string;
}

export interface ReplayStory {
  createdAt: string;
  /** A pergunta como foi para a busca. */
  search: string;
  candidates: number;
  /** Os trechos que foram para o prompt, na ordem do reranking: o primeiro é a Fonte 1. */
  top: ReplayChunk[];
  answer: string;
  times: AnswerTimes | null;
}

/** A execução gravada que tem tudo de que a cena precisa. */
export const replayable = (run: StoredAskRun) =>
  run.verdict === 'passed' && run.queryId !== null && run.steps.some((s) => s.answer);

export function storyFrom(run: StoredAskRun, search: SearchResult): ReplayStory | null {
  const answer = run.steps.filter((s) => s.answer).at(-1)?.answer;
  const byId = new Map(search.hits.map((h) => [h.chunkId, h]));
  const top = search.reranked.slice(0, search.topN).flatMap((r) => {
    const hit = byId.get(r.chunkId);
    if (!hit) return [];
    return [
      {
        chunk: hit.chunkIndex + 1,
        heading: hit.sectionHeading.split(' › ').at(-1)!,
        previousRank: r.previousRank,
        score: r.score,
        content: hit.content.replace(/^#{1,6} .*\n/, '').trim(),
      },
    ];
  });
  if (!answer || top.length === 0) return null;
  return { createdAt: run.createdAt, search: search.query, candidates: search.hits.length, top, answer, times: answerTimes(run.steps, run.totalMs) };
}

/** Quando cada parte da cena começa, em ms. */
export interface Timeline {
  typing: number;
  sent: number;
  search: number;
  rerank: number;
  writing: number;
  checking: number;
  end: number;
}

export function timelineOf(answer: string): Timeline {
  const writing = 8800;
  const checking = writing + Math.min(12_000, Math.max(3000, answer.length * 11));
  return { typing: 700, sent: 2600, search: 4400, rerank: 6200, writing, checking, end: checking + 2200 };
}

/** O texto já escrito num instante da cena, cortado em palavra inteira e com o negrito fechado. */
export function writtenAt(answer: string, t: number, { writing, checking }: Timeline): string {
  if (t < writing) return '';
  if (t >= checking) return answer;
  const cut = Math.floor((answer.length * (t - writing)) / (checking - writing));
  const text = answer.slice(0, Math.max(0, answer.lastIndexOf(' ', cut))).replace(/\*+$/, '');
  return (text.match(/\*\*/g)?.length ?? 0) % 2 ? `${text}**` : text;
}

/** Separa o trecho em pedaços, marcando os números que já apareceram na resposta. */
export function markShared(content: string, written: string): { text: string; shared: boolean }[] {
  const flat = written.replace(/\s+/g, ' ');
  return content
    .split(/(\d+(?:[.,]\d+)*(?:%| meses))/)
    .filter(Boolean)
    .map((text) => ({ text, shared: /^\d[\d.,]*(?:%| meses)$/.test(text) && new RegExp(`(?<![\\d.,])${text.replace(/[.]/g, '\\.')}`).test(flat) }));
}
