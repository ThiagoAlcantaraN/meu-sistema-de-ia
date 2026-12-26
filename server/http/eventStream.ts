/** Server-Sent Events: a resposta HTTP fica aberta e cada `send` chega na hora. */
import type { Request, Response } from 'express';

export const wantsEventStream = (req: Request) => (req.get('accept') ?? '').includes('text/event-stream');

export function openEventStream<T>(res: Response) {
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    // no-transform e X-Accel-Buffering: nenhum proxy no caminho deve juntar os pedaços.
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  return {
    send(event: T) {
      // Quem perguntou pode ter fechado a tela: a pergunta termina mesmo assim, e a resposta vai para o cache.
      if (!res.destroyed && !res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
    },
    close: () => void res.end(),
  };
}
