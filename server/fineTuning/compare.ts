/**
 * Simulador de fine-tuning: a mesma instrução e o mesmo modelo, sem e com os
 * exemplos de treino no prompt. Nenhum peso muda e nada vai para o banco: por
 * isso o custo desta tela também não entra no painel de custos do RAG.
 */
import { claudeClient } from '../ai/claudeClient';
import { claudeCost } from '../ai/pricing';
import { testRows, trainRows, type ExampleRow } from '../../src/modules/fine-tuning/engine/dataset';
import { INSTRUCTION, messageAfter, messageBefore } from '../../src/modules/fine-tuning/engine/prompt';
import type { Answer, Round, RoundCase } from '../../src/modules/fine-tuning/engine/scoring';

/** O modelo mais barato que o projeto já usa. */
export const TUNING_MODEL = 'claude-haiku-5-5';
export const MAX_ANSWER_TOKENS = 400;
/** Na primeira rodada real, estes prompts deram 1,95 caractere por token. Com 1,8 a estimativa fica um pouco acima. */
const CHARS_PER_TOKEN = 1.8;

export interface Estimate {
  model: string;
  calls: number;
  testCount: number;
  trainCount: number;
  inputTokens: number;
  /** Teto: conta como se toda resposta usasse o limite de tokens. */
  maxCostUsd: number;
}

export function estimateRound(rows: ExampleRow[]): Estimate {
  const tests = testRows(rows);
  const prompts = tests.flatMap((test) => [messageBefore(test), messageAfter(rows, test)]);
  const inputTokens = prompts.reduce((sum, prompt) => sum + Math.ceil((INSTRUCTION.length + prompt.length) / CHARS_PER_TOKEN), 0);
  return {
    model: TUNING_MODEL,
    calls: prompts.length,
    testCount: tests.length,
    trainCount: trainRows(rows).length,
    inputTokens,
    maxCostUsd: claudeCost(TUNING_MODEL, { inputTokens, outputTokens: prompts.length * MAX_ANSWER_TOKENS }),
  };
}

async function ask(content: string): Promise<Answer> {
  if (!claudeClient) throw new Error('ANTHROPIC_API_KEY não configurada no servidor.');
  const startedAt = performance.now();
  const response = await claudeClient.messages.create(
    {
      model: TUNING_MODEL,
      max_tokens: MAX_ANSWER_TOKENS,
      // Sem raciocínio: ele gastaria o limite de tokens e esconderia o efeito dos exemplos.
      thinking: { type: 'disabled' },
      system: INSTRUCTION,
      messages: [{ role: 'user', content }],
    },
    { timeout: 30_000, maxRetries: 1 }
  );
  const { input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens } = response.usage;
  const cacheWriteTokens = cache_creation_input_tokens ?? 0;
  const cacheReadTokens = cache_read_input_tokens ?? 0;
  return {
    text: response.content.map((block) => (block.type === 'text' ? block.text : '')).join(''),
    inputTokens: input_tokens + cacheWriteTokens + cacheReadTokens,
    outputTokens: output_tokens,
    costUsd: claudeCost(TUNING_MODEL, { inputTokens: input_tokens, outputTokens: output_tokens, cacheWriteTokens, cacheReadTokens }),
    ms: Math.round(performance.now() - startedAt),
  };
}

/** Se uma chamada falhar, a rodada inteira falha: um erro de rede não pode contar como resposta errada. */
export async function compareRound(rows: ExampleRow[]): Promise<Round> {
  const cases: RoundCase[] = [];
  for (const test of testRows(rows)) {
    const [before, after] = await Promise.all([ask(messageBefore(test)), ask(messageAfter(rows, test))]);
    cases.push({ test, before, after });
  }
  return { ranAt: new Date().toISOString(), model: TUNING_MODEL, trainCount: trainRows(rows).length, cases };
}
