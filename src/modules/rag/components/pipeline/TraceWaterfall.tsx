import React from 'react';
import type { GraphNode, SpanType, StoredAskRun, TraceSpan } from '../../api/ragApi';
import { NODE_LABEL, shortModel } from './askRunLabels';

const TYPES: Record<SpanType, { label: string; color: string }> = {
  node: { label: 'Nó do grafo', color: '#94a3b8' },
  chat: { label: 'Claude', color: '#2563eb' },
  embeddings: { label: 'Cohere', color: '#d97706' },
  rerank: { label: 'Cohere', color: '#d97706' },
  retrieval: { label: 'Postgres', color: '#0d9488' },
};
const LEGEND: SpanType[] = ['node', 'chat', 'embeddings', 'retrieval'];

const int = (n: number) => n.toLocaleString('pt-BR');
export const usd = (n: number) =>
  n.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: n > 0 && n < 0.001 ? 6 : 4,
  });
export const duration = (ms: number) =>
  ms < 1000
    ? `${Math.round(ms)} ms`
    : `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

function spanName(span: TraceSpan): string {
  if (span.type === 'node') return NODE_LABEL[span.name as GraphNode] ?? span.name;
  if (span.type === 'chat') return `Claude ${shortModel(span.model)}`;
  if (span.type === 'embeddings') return 'Embedding da pergunta';
  if (span.type === 'rerank') return 'Rerank';
  return 'Busca híbrida (SQL)';
}

function spanDetail(span: TraceSpan): string {
  const tokens =
    span.outputTokens !== undefined
      ? `${int(span.inputTokens ?? 0)} tokens de entrada, ${int(span.outputTokens)} de saída`
      : span.inputTokens !== undefined
        ? `${int(span.inputTokens)} tokens`
        : '';
  return [
    tokens,
    span.costUsd !== undefined ? usd(span.costUsd) : '',
    span.retries ? `${span.retries} ${span.retries === 1 ? 'nova tentativa' : 'novas tentativas'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Cada nó seguido das chamadas que ele fez. */
const inTreeOrder = (spans: TraceSpan[]) =>
  spans.filter((s) => s.parentId === null).flatMap((node) => [node, ...spans.filter((s) => s.parentId === node.id)]);

/** O rastro de uma pergunta em cascata: o que rodou, quando começou e quanto durou. */
export const TraceWaterfall: React.FC<{ run: StoredAskRun }> = ({ run }) => {
  if (!run.spans?.length) {
    return <p className="text-[11px] text-slate-500">Esta pergunta foi gravada antes de o rastreamento existir.</p>;
  }
  const total = Math.max(1, run.totalMs, ...run.spans.map((s) => s.startMs + s.ms));

  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
        {LEGEND.map((type) => (
          <li key={type} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: TYPES[type].color }} aria-hidden="true" />
            {TYPES[type].label}
          </li>
        ))}
      </ul>
      <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {inTreeOrder(run.spans).map((span) => {
          const detail = spanDetail(span);
          const child = span.parentId !== null;
          return (
            <li
              key={span.id}
              className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-2 px-3 py-1.5 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_3.5rem]"
            >
              <div className={`min-w-0 ${child ? 'pl-3' : ''}`}>
                <p className={`text-[11px] ${child ? 'text-slate-600' : 'font-semibold text-slate-900'}`}>
                  {spanName(span)}
                  {span.error && <span className="ml-1.5 font-semibold text-rose-700">falhou ({span.error})</span>}
                </p>
                {detail && <p className="text-[10px] leading-snug text-slate-500">{detail}</p>}
              </div>
              <div className="relative order-last col-span-2 mt-1 h-3 rounded-sm bg-slate-50 sm:order-none sm:col-span-1 sm:mt-0" aria-hidden="true">
                <span
                  className={`absolute inset-y-0 rounded-sm ${span.error ? 'ring-2 ring-rose-600' : ''}`}
                  style={{
                    left: `${Math.min(99, (span.startMs / total) * 100)}%`,
                    width: `max(2px, ${(span.ms / total) * 100}%)`,
                    background: TYPES[span.type].color,
                  }}
                />
              </div>
              <span className="text-right font-mono text-[10px] tabular-nums text-slate-600">{duration(span.ms)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
