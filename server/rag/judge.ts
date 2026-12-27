/**
 * O juiz dos Evals: compara a resposta do agente com o gabarito escrito por uma pessoa.
 * É outra pergunta que a da fidelidade: uma resposta pode estar apoiada num trecho
 * e mesmo assim estar errada, se o trecho é de uma versão antiga do documento.
 */
import { betaJSONSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { claudeClient } from '../ai/claudeClient';
import { traceChat } from '../observability/tracing';
import { recordClaudeUsage } from './usage';

export const JUDGE_MODEL = 'claude-haiku-5-5';

export interface Judgement {
  /** null quando o juiz não respondeu: a pergunta fica para uma pessoa. */
  correct: boolean | null;
  reason: string;
}

const JUDGE_SCHEMA = {
  type: 'object',
  properties: { reason: { type: 'string' }, correct: { type: 'boolean' } },
  required: ['reason', 'correct'],
  additionalProperties: false,
} as const;

const JUDGE_SYSTEM = [
  'Você corrige respostas de um agente que atende clientes de crédito.',
  'Recebe a PERGUNTA, o GABARITO escrito por uma pessoa e a RESPOSTA do agente.',
  'correct = true quando a resposta diz o mesmo que o gabarito no que a pergunta pede: mesmos números, mesmo sim ou não. As palavras podem ser outras.',
  'Informação a mais não reprova, desde que não contradiga o gabarito.',
  'correct = false quando um número é diferente, quando falta o que a pergunta pede ou quando a resposta apresenta dois valores sem dizer qual vale.',
  'Citar também o valor antigo não reprova quando a resposta deixa claro qual é o atual e qual é o anterior.',
  'Quando o gabarito diz que o documento não trata do assunto, a resposta certa é a que avisa isso sem inventar uma regra.',
  'O gabarito é a verdade, mesmo que a resposta pareça bem fundamentada e cite fontes.',
  'Em reason, explique em uma frase curta em português, com os valores comparados.',
].join('\n');

export async function judgeAnswer(input: { question: string; golden: string; answer: string }): Promise<Judgement> {
  if (!claudeClient) return { correct: null, reason: 'ANTHROPIC_API_KEY não configurada.' };
  try {
    const response = await traceChat('verification', JUDGE_MODEL, () =>
      claudeClient!.beta.messages.parse({
        model: JUDGE_MODEL,
        max_tokens: 4000,
        output_config: { effort: 'medium', format: betaJSONSchemaOutputFormat(JUDGE_SCHEMA) },
        system: JUDGE_SYSTEM,
        messages: [{ role: 'user', content: `PERGUNTA:\n${input.question}\n\nGABARITO:\n${input.golden}\n\nRESPOSTA:\n${input.answer}` }],
      })
    );
    recordClaudeUsage('verification', response.model, response.usage);
    if (response.stop_reason === 'refusal' || !response.parsed_output) return { correct: null, reason: 'O juiz não devolveu um resultado válido.' };
    return response.parsed_output;
  } catch (error) {
    console.error('Juiz dos Evals indisponível:', (error as Error).message);
    return { correct: null, reason: 'O juiz não respondeu nesta rodada.' };
  }
}
