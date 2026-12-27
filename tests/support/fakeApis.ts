/**
 * Cohere e Claude simulados na camada de rede (fetch). O código do servidor e o
 * SDK da Anthropic rodam de verdade; só a resposta HTTP é nossa. Assim os testes
 * são de graça, dão sempre o mesmo resultado e cobrem falhas difíceis de provocar.
 */
import { normalizeText } from '../../src/shared/search/textSearch';

const DIMENSIONS = 1024;

/** Raiz bem simples da palavra, para "prazo" e "prazos" contarem como a mesma. */
const stems = (text: string) =>
  normalizeText(text)
    .split(' ')
    .filter((w) => w.length > 2)
    .map((w) => w.slice(0, 5));

const bucket = (word: string) => [...word].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % DIMENSIONS;

/** Embedding determinístico: textos com palavras em comum ficam próximos. */
export function fakeEmbedding(text: string): number[] {
  const vector = new Array<number>(DIMENSIONS).fill(0);
  for (const word of stems(text)) vector[bucket(word)] += 1;
  const norm = Math.hypot(...vector);
  // O cosseno não existe para o vetor zero: um texto sem palavras vira um vetor neutro.
  return norm ? vector.map((v) => v / norm) : vector.fill(1 / Math.sqrt(DIMENSIONS));
}

/** Nota do rerank: a fração das palavras da pergunta que o trecho tem. */
export function fakeRelevance(query: string, document: string): number {
  const words = new Set(stems(query));
  const found = new Set(stems(document));
  return words.size ? [...words].filter((w) => found.has(w)).length / words.size : 0;
}

export type ClaudeRole = 'judge' | 'analysis' | 'cache' | 'answer' | 'verification';

export interface ClaudeRequest {
  role: ClaudeRole;
  model: string;
  /** Texto da mensagem do usuário. */
  text: string;
}

interface Claim {
  claim: string;
  sources: number[];
  supported: boolean;
  reason: string;
}

interface Analysis {
  ambiguous: boolean;
  standaloneQuestion: string;
  clarification: string;
  complexity: 'simples' | 'complexa';
  reason: string;
}

/** O que cada papel do Claude responde. Um teste troca só o que interessa a ele. */
interface ClaudeScript {
  judge: (r: ClaudeRequest) => { correct: boolean; reason: string };
  analysis: (r: ClaudeRequest) => Analysis;
  cache: (r: ClaudeRequest) => { match: number; reason: string };
  answer: (r: ClaudeRequest) => string;
  verification: (r: ClaudeRequest) => { claims: Claim[] } | 'refusal';
}

export const claim = (supported: boolean): Claim => ({ claim: 'afirmação', sources: [1], supported, reason: 'teste' });

export const analysis = (r: ClaudeRequest, changes: Partial<Analysis> = {}): Analysis => ({
  ambiguous: false,
  standaloneQuestion: r.text.split('PERGUNTA ATUAL:\n')[1] ?? r.text,
  clarification: '',
  complexity: 'simples',
  reason: 'teste',
  ...changes,
});

const defaultScript = (): ClaudeScript => ({
  judge: () => ({ correct: true, reason: 'teste' }),
  analysis: (r) => analysis(r),
  cache: () => ({ match: 0, reason: 'Perguntas diferentes.' }),
  answer: () => 'Resposta de teste [Fonte 1].',
  verification: () => ({ claims: [claim(true)] }),
});

type CohereOverride = (endpoint: string) => Response | Promise<Response> | undefined;

export const fake = {
  claude: defaultScript(),
  /** Chamadas feitas, para conferir quem foi chamado, com que modelo e com que texto. */
  claudeCalls: [] as ClaudeRequest[],
  cohereCalls: [] as { endpoint: string; body: Record<string, unknown> }[],
  /** Resposta HTTP no lugar da normal (undefined = normal). */
  cohere: undefined as CohereOverride | undefined,
};

export function resetFakeApis() {
  fake.claude = defaultScript();
  fake.claudeCalls = [];
  fake.cohereCalls = [];
  fake.cohere = undefined;
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } });

async function cohere(endpoint: string, body: Record<string, unknown>) {
  fake.cohereCalls.push({ endpoint, body });
  const override = await fake.cohere?.(endpoint);
  if (override) return override;
  if (endpoint === 'embed') {
    const texts = body.texts as string[];
    return json({ embeddings: { float: texts.map(fakeEmbedding) }, meta: { billed_units: { input_tokens: texts.length * 10 } } });
  }
  const results = (body.documents as string[])
    .map((document, index) => ({ index, relevance_score: fakeRelevance(body.query as string, document) }))
    .sort((a, b) => b.relevance_score - a.relevance_score)
    .slice(0, body.top_n as number);
  return json({ results, meta: { billed_units: { search_units: 1 } } });
}

/** Cada papel pede um formato de saída próprio; a resposta final é a única em texto livre. */
function roleOf(body: Record<string, unknown>): ClaudeRole {
  const schema = JSON.stringify((body.output_config as { format?: unknown } | undefined)?.format ?? '');
  if (schema.includes('"correct"')) return 'judge';
  if (schema.includes('"claims"')) return 'verification';
  if (schema.includes('"standaloneQuestion"')) return 'analysis';
  if (schema.includes('"match"')) return 'cache';
  return 'answer';
}

function claude(body: Record<string, unknown>) {
  const text = (body.messages as { content: string }[])[0].content;
  const request: ClaudeRequest = { role: roleOf(body), model: body.model as string, text };
  fake.claudeCalls.push(request);
  const output = fake.claude[request.role](request);
  const refused = output === 'refusal';
  const message = {
    id: 'msg_teste',
    type: 'message',
    role: 'assistant',
    model: request.model,
    content: refused ? [] : [{ type: 'text', text: typeof output === 'string' ? output : JSON.stringify(output), citations: null }],
    stop_reason: refused ? 'refusal' : 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  };
  return body.stream ? streamed(message) : json(message);
}

/** A mesma mensagem como a API a transmite, com o texto palavra por palavra. */
function streamed(message: { content: { text: string }[]; stop_reason: string; usage: object }) {
  const events: { type: string; [key: string]: unknown }[] = [
    { type: 'message_start', message: { ...message, content: [], stop_reason: null } },
    ...message.content.flatMap((block, index) => [
      { type: 'content_block_start', index, content_block: { ...block, text: '' } },
      ...(block.text.match(/\S+\s*/g) ?? []).map((text) => ({ type: 'content_block_delta', index, delta: { type: 'text_delta', text } })),
      { type: 'content_block_stop', index },
    ]),
    { type: 'message_delta', delta: { stop_reason: message.stop_reason, stop_sequence: null }, usage: message.usage },
    { type: 'message_stop' },
  ];
  return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  });
}

export function installFakeApis() {
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const body = JSON.parse(String(init?.body ?? '{}'));
    if (url.hostname === 'api.cohere.com') return cohere(url.pathname.split('/').pop()!, body);
    if (url.hostname === 'api.anthropic.com') return claude(body);
    throw new Error(`Rede bloqueada nos testes: ${url.hostname}`);
  };
}
