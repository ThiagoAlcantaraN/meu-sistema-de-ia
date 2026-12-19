/**
 * Rastreamento distribuído com OpenTelemetry: um trace por pergunta, um span por
 * nó do grafo e um span por chamada ao Claude, à Cohere e à busca no Postgres.
 *
 * A instrumentação é uma só e tem dois destinos:
 * - rag.ask_runs.spans, que a etapa "Observabilidade" desenha;
 * - o Azure Application Insights, se APPLICATIONINSIGHTS_CONNECTION_STRING existir.
 *
 * Os nomes seguem as convenções do OpenTelemetry para IA generativa (gen_ai.*).
 * Pergunta, resposta, trechos e mensagens de erro nunca entram em um span.
 *
 * O provider não é registrado como global de propósito: bibliotecas que também
 * emitem spans (o SDK da Anthropic, por exemplo) não mandam nada por aqui.
 */
import { AzureMonitorTraceExporter } from '@azure/monitor-opentelemetry-exporter';
import { SpanKind, SpanStatusCode, context, trace, type Attributes, type Span } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, NodeTracerProvider, type ReadableSpan, type SpanProcessor } from '@opentelemetry/sdk-trace-node';
import { claudeCost } from '../ai/pricing';
import { config } from '../config';

export type SpanType = 'node' | 'chat' | 'embeddings' | 'rerank' | 'retrieval';

/** O span resumido que fica no banco e vai para a tela. */
export interface TraceSpan {
  id: string;
  /** null quando o pai é a própria pergunta. */
  parentId: string | null;
  name: string;
  type: SpanType;
  startMs: number;
  ms: number;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  /** Novas tentativas por limite de uso ou falha de rede. */
  retries?: number;
  error?: string;
}

const toMs = (time: [number, number]) => time[0] * 1000 + time[1] / 1e6;

/** Junta os spans terminados de cada pergunta em andamento. */
class QuestionCollector implements SpanProcessor {
  private readonly open = new Map<string, { rootId: string; startedAt: number; spans: ReadableSpan[] }>();

  start(root: Span) {
    const { traceId, spanId } = root.spanContext();
    this.open.set(traceId, { rootId: spanId, startedAt: toMs((root as unknown as ReadableSpan).startTime), spans: [] });
  }

  read(traceId: string): TraceSpan[] {
    const entry = this.open.get(traceId);
    if (!entry) return [];
    return entry.spans
      .map((span): TraceSpan => {
        const a = span.attributes;
        const parent = span.parentSpanContext?.spanId;
        const retries = span.events.filter((e) => e.name === 'retry').length;
        return {
          id: span.spanContext().spanId,
          parentId: !parent || parent === entry.rootId ? null : parent,
          name: span.name,
          type: a['rag.span.type'] as SpanType,
          startMs: Math.max(0, Math.round(toMs(span.startTime) - entry.startedAt)),
          ms: Math.round(toMs(span.duration)),
          model: (a['gen_ai.response.model'] ?? a['gen_ai.request.model']) as string | undefined,
          inputTokens: a['gen_ai.usage.input_tokens'] as number | undefined,
          outputTokens: a['gen_ai.usage.output_tokens'] as number | undefined,
          costUsd: a['rag.cost_usd'] as number | undefined,
          retries: retries || undefined,
          error: a['error.type'] as string | undefined,
        };
      })
      .sort((x, y) => x.startMs - y.startMs || (x.parentId === null ? -1 : 1));
  }

  stop(traceId: string) {
    this.open.delete(traceId);
  }

  onStart() {}
  onEnd(span: ReadableSpan) {
    this.open.get(span.spanContext().traceId)?.spans.push(span);
  }
  async forceFlush() {}
  async shutdown() {}
}

/** Sem a variável, ou se ela for inválida, o rastro fica só no banco. */
function azureProcessor(): SpanProcessor[] {
  if (!config.appInsightsConnectionString) return [];
  // Desliga as métricas que o exportador manda à Microsoft sobre ele mesmo.
  process.env.APPLICATION_INSIGHTS_NO_STATSBEAT ??= 'true';
  process.env.APPLICATIONINSIGHTS_STATSBEAT_DISABLED ??= 'true';
  try {
    return [
      new BatchSpanProcessor(
        new AzureMonitorTraceExporter({ connectionString: config.appInsightsConnectionString, disableOfflineStorage: true })
      ),
    ];
  } catch (error) {
    console.error('Traces não serão enviados ao Azure:', (error as Error).message);
    return [];
  }
}

const collector = new QuestionCollector();
const azure = azureProcessor();
export const exportsToAzure = azure.length > 0;

const provider = new NodeTracerProvider({
  resource: resourceFromAttributes({ 'service.name': 'meu-sistema-de-ia' }),
  spanProcessors: [collector, ...azure],
});
context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
const tracer = provider.getTracer('rag');

/** Envia o que ainda estiver na fila. Chamado quando o servidor vai parar. */
export const flushTraces = () => provider.shutdown().catch(() => undefined);

/** Identificador curto da falha, sem a mensagem (ela pode trazer dados). */
const errorType = (error: unknown) => {
  const status = (error as { status?: unknown })?.status;
  return typeof status === 'number' ? String(status) : error instanceof Error ? error.constructor.name : 'unknown';
};

async function runSpan<T>(name: string, options: { kind?: SpanKind; attributes?: Attributes; root?: boolean }, fn: (span: Span) => Promise<T>) {
  return tracer.startActiveSpan(name, options, async (span) => {
    try {
      return await fn(span);
    } catch (error) {
      span.setAttribute('error.type', errorType(error));
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

/**
 * Fora de uma pergunta (ingestão, evals, estudo) não há trace aberto: a função
 * roda sem span, para o Azure receber só o que o painel explica.
 */
const childSpan = <T>(name: string, options: { kind: SpanKind; attributes: Attributes }, fn: (span: Span | null) => Promise<T>) =>
  trace.getActiveSpan() ? runSpan(name, options, fn) : fn(null);

export interface QuestionTrace {
  id: string;
  spans: () => TraceSpan[];
  set: (attributes: Attributes) => void;
}

/** O span raiz: a pergunta inteira. */
export async function traceQuestion<T>(attributes: Attributes, fn: (question: QuestionTrace) => Promise<T>): Promise<T> {
  return runSpan('rag.ask', { kind: SpanKind.SERVER, root: true, attributes }, async (span) => {
    const id = span.spanContext().traceId;
    collector.start(span);
    try {
      return await fn({ id, spans: () => collector.read(id), set: (a) => void span.setAttributes(a) });
    } finally {
      collector.stop(id);
    }
  });
}

/** Um nó do grafo. */
export const traceNode =
  <S, R>(name: string, node: (state: S) => Promise<R>) =>
  (state: S): Promise<R> =>
    childSpan(name, { kind: SpanKind.INTERNAL, attributes: { 'rag.span.type': 'node' } }, () => node(state));

interface ClaudeResponse {
  model: string;
  stop_reason: string | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number | null;
    cache_read_input_tokens?: number | null;
  };
}

/** Uma chamada ao Claude, com modelo, tokens e custo. */
export const traceChat = <R extends ClaudeResponse>(stage: string, model: string, call: () => Promise<R>): Promise<R> =>
  childSpan(
    `chat ${model}`,
    {
      kind: SpanKind.CLIENT,
      attributes: {
        'rag.span.type': 'chat',
        'rag.stage': stage,
        'gen_ai.operation.name': 'chat',
        'gen_ai.provider.name': 'anthropic',
        'gen_ai.request.model': model,
      },
    },
    async (span) => {
      const response = await call();
      const cacheWriteTokens = response.usage.cache_creation_input_tokens ?? 0;
      const cacheReadTokens = response.usage.cache_read_input_tokens ?? 0;
      span?.setAttributes({
        'gen_ai.response.model': response.model,
        'gen_ai.response.finish_reasons': response.stop_reason ? [response.stop_reason] : [],
        'gen_ai.usage.input_tokens': response.usage.input_tokens + cacheWriteTokens + cacheReadTokens,
        'gen_ai.usage.output_tokens': response.usage.output_tokens,
        'rag.cost_usd': claudeCost(response.model, {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          cacheWriteTokens,
          cacheReadTokens,
        }),
      });
      return response;
    }
  );

/** Uma chamada à Cohere. `billed` lê da resposta os tokens e o custo. */
export const traceCohere = <R>(
  operation: 'embeddings' | 'rerank',
  model: string,
  call: () => Promise<R>,
  billed: (response: R) => { inputTokens?: number; costUsd: number }
): Promise<R> =>
  childSpan(
    `${operation} ${model}`,
    {
      kind: SpanKind.CLIENT,
      attributes: {
        'rag.span.type': operation,
        'gen_ai.operation.name': operation,
        'gen_ai.provider.name': 'cohere',
        'gen_ai.request.model': model,
      },
    },
    async (span) => {
      const response = await call();
      const { inputTokens, costUsd } = billed(response);
      span?.setAttributes({ 'rag.cost_usd': costUsd, ...(inputTokens === undefined ? {} : { 'gen_ai.usage.input_tokens': inputTokens }) });
      return response;
    }
  );

/** A busca híbrida no Postgres. */
export const traceRetrieval = <T extends unknown[]>(call: () => Promise<T>): Promise<T> =>
  childSpan(
    'retrieval rag.chunks',
    {
      kind: SpanKind.CLIENT,
      attributes: {
        'rag.span.type': 'retrieval',
        'gen_ai.operation.name': 'retrieval',
        'gen_ai.data_source.id': 'rag.chunks',
        'db.system.name': 'postgresql',
      },
    },
    async (span) => {
      const hits = await call();
      span?.setAttribute('rag.retrieval.candidates', hits.length);
      return hits;
    }
  );

/** Marca no span atual que a chamada precisou de outra tentativa. */
export const noteRetry = (reason: 'rate-limit' | 'network') => {
  trace.getActiveSpan()?.addEvent('retry', { reason });
};

/** A nota do guardrail de fidelidade, como o resultado de uma avaliação. */
export const noteFaithfulness = (score: number | null, passed: boolean) => {
  if (score === null) return;
  trace.getActiveSpan()?.addEvent('gen_ai.evaluation.result', {
    'gen_ai.evaluation.name': 'faithfulness',
    'gen_ai.evaluation.score.value': score,
    'gen_ai.evaluation.score.label': passed ? 'pass' : 'fail',
  });
};
