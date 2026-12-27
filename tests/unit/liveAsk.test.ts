import { describe, expect, it } from 'vitest';
import { answerTimes, applyEvent, LIVE_START, readAskStream } from '../../src/modules/rag/engine/liveAsk';
import type { AskStreamEvent } from '../../src/shared/types/askStream';

const sse = (...events: AskStreamEvent<string>[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');

/** Entrega os bytes em pedaços pequenos, cortando eventos e caracteres acentuados no meio. */
const body = (text: string, size = 3) => {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
      controller.close();
    },
  });
};

describe('leitura da transmissão', () => {
  it('monta os eventos mesmo cortados no meio, com acentos', async () => {
    let live = LIVE_START;
    const text = sse({ type: 'node', node: 'responder' }, { type: 'text', text: 'Não há ' }, { type: 'text', text: 'exceção.\n\nFim' }, { type: 'done', result: 'ok' });
    await expect(readAskStream<string>(body(text), (e) => (live = applyEvent(live, e)))).resolves.toBe('ok');
    expect(live).toMatchObject({ node: 'responder', text: 'Não há exceção.\n\nFim' });
  });

  it('erro do servidor e conexão caída viram erro', async () => {
    await expect(readAskStream(body(sse({ type: 'error', error: 'Falhou.' })), () => undefined)).rejects.toThrow('Falhou.');
    await expect(readAskStream(body(sse({ type: 'text', text: 'Pela met' })), () => undefined)).rejects.toThrow('conexão caiu');
  });
});

it('reprovado: o rascunho some e a tela sabe que é a segunda versão', () => {
  const draft = applyEvent(LIVE_START, { type: 'text', text: 'Errado' });
  expect(applyEvent(draft, { type: 'reset' })).toMatchObject({ text: '', retrying: true });
});

describe('os três momentos da resposta', () => {
  const at = (ms: number) => new Date(1_800_000_000_000 + ms).toISOString();
  it('primeira palavra, texto completo e conferida', () => {
    const steps = [{ node: 'entrada', startedAt: at(0) }, { node: 'responder', startedAt: at(2000), firstTextMs: 2900 }, { node: 'verificar', startedAt: at(5000) }];
    expect(answerTimes(steps, 7000)).toEqual({ firstMs: 2900, writtenMs: 5000, totalMs: 7000 });
  });
  it('do cache ou de antes do streaming: não há o que medir', () => {
    expect(answerTimes([{ node: 'entrada', startedAt: at(0) }, { node: 'cache', startedAt: at(5) }], 10)).toBeNull();
  });
});

it('mostra como a pergunta foi entendida antes de a resposta chegar', () => {
  const analysis = { ambiguous: false, standaloneQuestion: 'Pergunta completa?', clarification: '', complexity: 'simples' as const, reason: 'Fato direto.' };
  expect(applyEvent(LIVE_START, { type: 'analysis', analysis }).analysis).toEqual(analysis);
});
