/**
 * A LLM de mentira: espera de 1 a 2 segundos e devolve um texto pronto. Nenhuma
 * chamada de rede sai daqui (tests/unit/labIsolation.test.ts garante).
 */
import type { LabQuestion } from './dataset';

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new Error('Simulação parada.'));
    const stop = () => {
      clearTimeout(timer);
      reject(new Error('Simulação parada.'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });

export async function fakeLlm(question: LabQuestion, attempt: number, signal: AbortSignal): Promise<string> {
  await sleep(question.llmMs, signal);
  if (attempt <= question.failedAttempts) throw new Error('A LLM simulada falhou (erro 529: sobrecarregada).');
  return question.answer;
}
