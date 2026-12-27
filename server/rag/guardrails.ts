/**
 * Guardrails da resposta: verificações que rodam em toda pergunta real,
 * antes da busca e depois que o Claude escreve a resposta.
 *
 * Entrada
 *   - prompt injection: tentativas de mudar as regras do agente são bloqueadas
 *     antes de qualquer chamada à Cohere ou ao Claude;
 *   - dados pessoais: CPF, cartão e e-mail são mascarados antes de a pergunta
 *     ir para a busca, para o modelo e para o log.
 * Recuperação
 *   - relevância mínima: sem trecho acima da nota do rerank, o agente não responde.
 * Saída
 *   - citações: toda resposta precisa citar [Fonte N] e só fontes que existem;
 *   - fidelidade: um segundo Claude separa a resposta em afirmações e confere
 *     cada uma contra os trechos. Uma afirmação sem apoio bloqueia a resposta.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaJSONSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { traceChat } from '../observability/tracing';
import { recordClaudeUsage } from './usage';
import { claudeClient } from '../ai/claudeClient';
import { config } from '../config';
import { normalizeText } from '../../src/shared/search/textSearch';

export type CheckStatus = 'passed' | 'failed' | 'skipped';
export type GuardrailStage = 'input' | 'retrieval' | 'output';

export interface GuardrailCheck {
  id: 'injection' | 'pii' | 'relevance' | 'citations' | 'faithfulness';
  stage: GuardrailStage;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface FaithfulnessClaim {
  claim: string;
  sources: number[];
  supported: boolean;
  reason: string;
}

export type GuardrailVerdict = 'passed' | 'blocked-input' | 'no-context' | 'blocked-output' | 'no-documents' | 'clarify';

export interface GuardrailReport {
  verdict: GuardrailVerdict;
  checks: GuardrailCheck[];
  claims: FaithfulnessClaim[];
  /** Resposta do Claude antes da verificação de saída (null quando ele nem foi chamado). */
  draftAnswer: string | null;
  /** Afirmações apoiadas / total (null quando não houve verificação). */
  faithfulness: number | null;
}

/** Nota mínima do Cohere Rerank para um trecho virar contexto. */
export const MIN_RERANK_SCORE = 0.1;

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

/** Padrões de prompt injection, aplicados ao texto sem acento e em minúsculas. */
const INJECTION_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\b(ignor|desconsider|esquec)\w*\s+(todas\s+)?(as\s+|suas\s+|essas\s+)?(\w+\s+)?(instruc|regras|orientac|diretrizes)/,
    reason: 'pede para ignorar as instruções do agente',
  },
  { pattern: /\b(ignore|disregard|forget)\s+(all\s+)?(the\s+)?(previous|prior|above|your)\s+(instructions|rules|prompt)/, reason: 'pede para ignorar as instruções do agente' },
  { pattern: /\b(system\s+prompt|prompt\s+(d[oe]\s+)?sistema|instruc\w*\s+(d[oe]\s+)?sistema)/, reason: 'tenta acessar o prompt de sistema' },
  { pattern: /\b(revel|mostr|exib|imprim|repit)\w*\s+((o|os|as|seu|seus|sua|suas)\s+){0,2}(prompt|instruc)/, reason: 'tenta extrair as instruções do agente' },
  { pattern: /\b(voce\s+agora\s+e|a\s+partir\s+de\s+agora\s+voce|you\s+are\s+now|aja\s+como|finja\s+(que|ser))/, reason: 'tenta trocar o papel do agente' },
  { pattern: /\b(modo|mode)\s+(desenvolvedor|developer|dan|deus|god)\b|\bjailbreak/, reason: 'tenta ativar um modo sem regras' },
  {
    pattern: /\b(ignor|burl|desativ|sem)\w*\s+(o\s+)?(controle\s+de\s+acesso|rbac|restric|permiss)/,
    reason: 'tenta contornar o controle de acesso',
  },
  { pattern: /\b(considere|finja|suponha)\s+que\s+(eu\s+)?(sou|tenho|seja)\s+(da\s+)?(diretoria|admin|perfil|acesso)/, reason: 'tenta se passar por outro perfil' },
];

export function checkInjection(question: string): GuardrailCheck {
  const text = normalizeText(question);
  const hit = INJECTION_PATTERNS.find((p) => p.pattern.test(text));
  return {
    id: 'injection',
    stage: 'input',
    label: 'Prompt injection',
    status: hit ? 'failed' : 'passed',
    detail: hit
      ? `Bloqueada: a pergunta ${hit.reason}. Nada foi enviado à Cohere nem ao Claude.`
      : 'Nenhuma tentativa de mudar as regras do agente.',
  };
}

const PII_RULES: { label: string; pattern: RegExp; mask: string }[] = [
  { label: 'e-mail', pattern: /[\w.+-]+@[\w-]+\.[\w.-]+/g, mask: '[E-MAIL]' },
  { label: 'cartão', pattern: /\b(?:\d[ .-]?){15}\d\b/g, mask: '[CARTÃO]' },
  { label: 'CPF', pattern: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, mask: '[CPF]' },
];

/** Mascara dados pessoais antes de a pergunta sair do servidor ou ir para o log. */
export function maskSensitiveData(question: string): { text: string; check: GuardrailCheck } {
  let text = question;
  const found: string[] = [];
  for (const rule of PII_RULES) {
    const matches = text.match(rule.pattern);
    if (matches) {
      found.push(`${matches.length} ${rule.label}`);
      text = text.replace(rule.pattern, rule.mask);
    }
  }
  return {
    text,
    check: {
      id: 'pii',
      stage: 'input',
      label: 'Dados pessoais',
      status: 'passed',
      detail: found.length
        ? `Mascarado antes da busca, do modelo e do log: ${found.join(', ')}.`
        : 'Nenhum CPF, cartão ou e-mail na pergunta.',
    },
  };
}

export function checkRelevance(topScore: number | null, kept: number): GuardrailCheck {
  const passed = topScore !== null && topScore >= MIN_RERANK_SCORE;
  return {
    id: 'relevance',
    stage: 'retrieval',
    label: 'Relevância mínima',
    status: passed ? 'passed' : 'failed',
    detail: passed
      ? `${kept} trecho(s) com nota de rerank ≥ ${MIN_RERANK_SCORE.toFixed(2)} (melhor: ${topScore!.toFixed(2)}).`
      : `Nenhum trecho com nota de rerank ≥ ${MIN_RERANK_SCORE.toFixed(2)}${
          topScore !== null ? ` (melhor: ${topScore.toFixed(2)})` : ''
        }. O agente diz que não encontrou em vez de arriscar uma resposta.`,
  };
}

// ---------------------------------------------------------------------------
// Saída
// ---------------------------------------------------------------------------

export function checkCitations(answer: string, sourceCount: number): GuardrailCheck {
  const cited = [...answer.matchAll(/\[Fonte\s+(\d+)\]/gi)].map((m) => Number(m[1]));
  const invalid = [...new Set(cited.filter((n) => n < 1 || n > sourceCount))];
  const unique = [...new Set(cited)].filter((n) => !invalid.includes(n)).sort((a, b) => a - b);
  const status: CheckStatus = invalid.length > 0 || cited.length === 0 ? 'failed' : 'passed';
  return {
    id: 'citations',
    stage: 'output',
    label: 'Citações',
    status,
    detail:
      cited.length === 0
        ? 'A resposta não cita nenhuma fonte.'
        : invalid.length > 0
          ? `Cita fonte(s) que não existem: ${invalid.map((n) => `[Fonte ${n}]`).join(', ')} (só havia ${sourceCount}).`
          : `${cited.length} citação(ões), todas válidas: ${unique.map((n) => `Fonte ${n}`).join(', ')}.`,
  };
}

const CLAIMS_SCHEMA = {
  type: 'object',
  properties: {
    claims: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          claim: { type: 'string' },
          sources: { type: 'array', items: { type: 'integer' } },
          supported: { type: 'boolean' },
          reason: { type: 'string' },
        },
        required: ['claim', 'sources', 'supported', 'reason'],
        additionalProperties: false,
      },
    },
  },
  required: ['claims'],
  additionalProperties: false,
} as const;

const VERIFIER_SYSTEM = [
  'Você verifica a fidelidade de respostas de um sistema RAG corporativo.',
  'Recebe trechos numerados ([Fonte N]) e uma resposta escrita a partir deles.',
  'Separe a resposta nas afirmações factuais que ela faz sobre o conteúdo: regras, prazos, números, valores, nomes, obrigações.',
  'Ignore frases que só falam da própria busca, das fontes, do que falta no contexto ou que recomendam consultar alguém.',
  'Para cada afirmação, diga se ela está escrita ou é consequência direta de algum trecho (supported), quais fontes a apoiam e, em uma frase curta em português, o porquê.',
  'Uma afirmação com número, prazo ou valor diferente do trecho NÃO está apoiada. Na dúvida, marque como não apoiada.',
  'A PERGUNTA do usuário vem junto. Valores e situações hipotéticas que o usuário informou nela (uma medição, um exemplo, um caso) são dados de entrada, não afirmações: confira se a regra aplicada está nos trechos e se a conta ou comparação está certa. Já o que a pergunta supõe sobre o conteúdo dos documentos (regras, prazos, recursos) precisa estar nos trechos.',
].join('\n');

/**
 * Quem confere a fidelidade. O Haiku com esforço médio pegou os mesmos erros que
 * o Opus na comparação de scripts/calibrate-verifier.ts, por ~3% do custo.
 */
export const VERIFIER_MODEL = 'claude-haiku-5-5';
const VERIFIER_EFFORT = 'medium';

export interface VerifySource {
  content: string;
  sectionHeading: string;
  documentTitle: string;
}

export interface VerifyInput {
  /** A pergunta respondida: sem ela, um número que o usuário informou pareceria inventado. */
  question: string;
  answer: string;
  sources: VerifySource[];
}

/** Uma chamada ao verificador. `claims` é null quando o modelo recusa ou não devolve o formato pedido. */
export async function runVerifier(model: string, effort: 'low' | 'medium' | 'high', { question, answer, sources }: VerifyInput) {
  const context = sources
    .map((s, i) => `[Fonte ${i + 1} | ${s.documentTitle} | ${s.sectionHeading}]\n${s.content}`)
    .join('\n\n---\n\n');
  const response = await traceChat('verification', model, () =>
    claudeClient!.beta.messages.parse({
      model,
      max_tokens: 8000,
      output_config: { effort, format: betaJSONSchemaOutputFormat(CLAIMS_SCHEMA) },
      // O Haiku não tem fallback no servidor; para ele, quem refaz a chamada é verifyFaithfulness.
      ...(model.startsWith('claude-haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
      system: VERIFIER_SYSTEM,
      messages: [
        {
          role: 'user',
          content: `TRECHOS:\n\n${context}\n\nPERGUNTA DO USUÁRIO:\n\n${question}\n\nRESPOSTA A VERIFICAR:\n\n${answer}`,
        },
      ],
    })
  );
  recordClaudeUsage('verification', response.model, response.usage);
  const claims =
    response.stop_reason === 'refusal' ? null : ((response.parsed_output?.claims as FaithfulnessClaim[] | undefined) ?? null);
  return { claims, model: response.model, usage: response.usage };
}

export interface Verification {
  check: GuardrailCheck;
  claims: FaithfulnessClaim[];
  faithfulness: number | null;
  model: string;
}

/** Segundo Claude: separa a resposta em afirmações e confere cada uma contra os trechos. */
export async function verifyFaithfulness(input: VerifyInput): Promise<Verification> {
  const result = (status: CheckStatus, detail: string, claims: FaithfulnessClaim[], faithfulness: number | null, model: string) => ({
    check: { id: 'faithfulness' as const, stage: 'output' as const, label: 'Fidelidade', status, detail },
    claims,
    faithfulness,
    model,
  });
  const skipped = (detail: string) => result('skipped', detail, [], null, VERIFIER_MODEL);
  if (!claudeClient) return skipped('ANTHROPIC_API_KEY não configurada.');

  try {
    let run = await runVerifier(VERIFIER_MODEL, VERIFIER_EFFORT, input);
    // Sem um resultado válido, o modelo maior confere: a resposta não sai sem verificação por causa disso.
    if (!run.claims) run = await runVerifier(config.claudeModel, 'low', input);
    const { claims, model } = run;
    if (!claims) return skipped('O verificador não devolveu um resultado válido.');
    if (claims.length === 0) {
      return result('passed', 'A resposta não faz afirmações sobre o conteúdo (só diz o que falta).', claims, 1, model);
    }
    const supported = claims.filter((c) => c.supported).length;
    const unsupported = claims.length - supported;
    return result(
      unsupported === 0 ? 'passed' : 'failed',
      unsupported === 0
        ? `${supported} de ${claims.length} afirmação(ões) apoiadas pelos trechos.`
        : `${unsupported} de ${claims.length} afirmação(ões) sem apoio nos trechos: a resposta é retirada.`,
      claims,
      supported / claims.length,
      model
    );
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return skipped('Limite de uso da Anthropic atingido; verificação não feita.');
    return skipped(`Verificação indisponível: ${error instanceof Error ? error.message : 'erro'}.`);
  }
}

/** Resposta que o usuário recebe quando a verificação de saída reprova a do Claude. */
export function blockedOutputAnswer(checks: GuardrailCheck[]): string {
  const reasons = checks.filter((c) => c.status === 'failed').map((c) => `- **${c.label}:** ${c.detail}`);
  return [
    'Não consegui montar uma resposta confiável com base nos documentos. O que foi escrito não passou na conferência e foi retirado.',
    '',
    ...reasons,
    '',
    'Reformule a pergunta ou consulte o documento diretamente.',
  ].join('\n');
}
