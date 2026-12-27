/** O lado do navegador do streaming: lê os eventos do servidor e monta o que a tela mostra. */
import type { AskStreamEvent, QuestionAnalysis } from '../../../shared/types/askStream';

/** Uma resposta em andamento. O texto é um rascunho: ainda não passou pela verificação. */
export interface LiveAsk {
  node: string | null;
  steps: Extract<AskStreamEvent<never>, { type: 'step' }>['step'][];
  analysis: QuestionAnalysis | null;
  text: string;
  /** A primeira versão foi reprovada e outra está sendo escrita. */
  retrying: boolean;
}

export const LIVE_START: LiveAsk = { node: null, steps: [], analysis: null, text: '', retrying: false };

export function applyEvent(live: LiveAsk, event: AskStreamEvent<unknown>): LiveAsk {
  switch (event.type) {
    case 'node':
      return { ...live, node: event.node };
    case 'step':
      return { ...live, steps: [...live.steps, event.step] };
    case 'analysis':
      return { ...live, analysis: event.analysis };
    case 'text':
      return { ...live, text: live.text + event.text };
    case 'reset':
      return { ...live, text: '', retrying: true };
    default:
      return live;
  }
}

const NODE_STATUS: Record<string, string> = {
  entrada: 'Conferindo a pergunta…',
  analisar: 'Entendendo a pergunta…',
  esclarecer: 'Preparando uma pergunta de volta…',
  cache: 'Procurando uma resposta pronta…',
  fila: 'Esperando a vez…',
  buscar: 'Buscando nos documentos…',
  responder: 'Escrevendo a resposta…',
  verificar: 'Conferindo a resposta com as fontes…',
};

export const liveStatus = (live: LiveAsk) =>
  live.node === 'responder' && live.retrying
    ? 'A primeira versão foi reprovada: escrevendo outra com o modelo maior…'
    : ((live.node && NODE_STATUS[live.node]) ?? 'Enviando a pergunta…');

/** Lê a transmissão até o fim e devolve o resultado. Cada evento termina numa linha em branco. */
export async function readAskStream<Result>(body: ReadableStream<Uint8Array>, onEvent: (event: AskStreamEvent<Result>) => void): Promise<Result> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  for (;;) {
    const { done, value } = await reader.read();
    // stream: true guarda a metade de um caractere acentuado cortado entre dois pedaços.
    pending += decoder.decode(value, { stream: !done });
    const blocks = pending.split('\n\n');
    pending = blocks.pop()!;
    for (const block of blocks) {
      if (!block.startsWith('data: ')) continue;
      const event = JSON.parse(block.slice(6)) as AskStreamEvent<Result>;
      if (event.type === 'done') return event.result;
      if (event.type === 'error') throw new Error(event.error);
      onEvent(event);
    }
    if (done) throw new Error('A conexão caiu antes do fim da resposta. Tente de novo.');
  }
}

export interface AnswerTimes {
  /** Da pergunta até a primeira palavra na tela. */
  firstMs: number;
  /** Da pergunta até a última palavra. */
  writtenMs: number;
  /** Da pergunta até a resposta conferida: quando ela apareceria sem streaming. */
  totalMs: number;
}

/** Os três momentos de uma pergunta gravada; null se nada foi transmitido (cache, bloqueio ou anterior ao streaming). */
export function answerTimes(steps: { node: string; startedAt?: string; firstTextMs?: number }[], totalMs: number): AnswerTimes | null {
  const firstMs = steps.find((s) => s.firstTextMs !== undefined)?.firstTextMs;
  const start = steps[0]?.startedAt;
  const verify = steps.filter((s) => s.node === 'verificar').at(-1)?.startedAt;
  if (firstMs === undefined || !start || !verify) return null;
  return { firstMs, writtenMs: Math.max(firstMs, Date.parse(verify) - Date.parse(start)), totalMs };
}
