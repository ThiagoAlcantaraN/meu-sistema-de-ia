import React from 'react';
import type { LabOrigin, LabQuestionStatus, LabQuestionView, LabRun } from '../../shared/types/lab';
import { duration, int, money, optionsLabel, percent } from './format';

export const Tile: React.FC<{ label: string; value: string; note?: string; tone?: 'plain' | 'bad' }> = ({ label, value, note, tone = 'plain' }) => (
  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
    <div className="text-xs text-slate-500">{label}</div>
    <div className={`mt-0.5 text-lg font-semibold tabular-nums ${tone === 'bad' ? 'text-rose-700' : 'text-slate-900'}`}>{value}</div>
    {note && <div className="text-[11px] text-slate-500">{note}</div>}
  </div>
);

const SEGMENTS = [
  { key: 'done', label: 'concluídas', color: 'bg-emerald-600' },
  { key: 'processing', label: 'processando', color: 'bg-sky-500' },
  { key: 'pending', label: 'esperando', color: 'bg-slate-300' },
  { key: 'lost', label: 'sem resposta', color: 'bg-rose-500' },
] as const;

/** Painel ao vivo da fila. */
export const QueuePanel: React.FC<{ run: LabRun }> = ({ run }) => {
  const m = run.metrics;
  const { useQueue, size } = run.options;
  const parts = {
    done: m.done,
    processing: m.processing,
    pending: m.waiting + m.retrying + m.following,
    lost: useQueue ? m.dlq : m.failed,
  };
  return (
    <div className="space-y-3">
      <div>
        <div
          className="flex h-3 overflow-hidden rounded-full bg-slate-100"
          role="img"
          aria-label={SEGMENTS.map((s) => `${int(parts[s.key])} ${s.label}`).join(', ')}
        >
          {SEGMENTS.map((s) => (
            <span key={s.key} className={s.color} style={{ width: `${(parts[s.key] / size) * 100}%` }} />
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-hidden="true">
          {SEGMENTS.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${s.color}`} />
              {int(parts[s.key])} {s.label}
            </span>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <Tile label="Recebidas" value={int(m.received)} note={`de ${int(size)}`} />
        <Tile
          label={useQueue ? 'Na fila' : 'Esperando vaga'}
          value={int(m.waiting + m.retrying)}
          note={
            [m.retrying && `${int(m.retrying)} para tentar de novo`, m.following && `outras ${int(m.following)} esperam uma igual`].filter(Boolean).join(' · ') ||
            undefined
          }
        />
        <Tile label="Processando" value={int(m.processing)} />
        <Tile label="Concluídas" value={int(m.done)} />
        <Tile
          label="Com erro"
          value={int(m.failed)}
          tone={!useQueue && m.failed ? 'bad' : 'plain'}
          note={
            useQueue
              ? `falharam ao menos uma vez · ${int(m.retries)} novas tentativas`
              : `${int(m.refused)} recusadas · ${int(m.timeouts)} timeouts · ${int(m.failed - m.refused - m.timeouts)} falhas`
          }
        />
        <Tile
          label="Na DLQ"
          value={useQueue ? int(m.dlq) : '—'}
          tone={m.dlq ? 'bad' : 'plain'}
          note={useQueue ? 'falharam nas 3 tentativas' : 'só existe com fila'}
        />
        <Tile label="Tempo médio" value={duration(m.avgMs)} note="da chegada à resposta, das concluídas" />
        <Tile label="Tempo total" value={duration(m.totalMs)} note={m.throughput ? `${m.throughput.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por segundo` : undefined} />
      </div>
      <p className="text-xs text-slate-600">
        {useQueue ? (
          <>
            Quem perguntou recebeu o ID em {duration(m.avgRequestMs)}, em média, e não ficou com a conexão aberta.
            {m.duplicatesIgnored > 0 &&
              ` ${m.duplicatesIgnored === 1 ? 'Uma mensagem reenviada foi ignorada' : `${int(m.duplicatesIgnored)} mensagens reenviadas foram ignoradas`}: o ID já tinha sido processado.`}
          </>
        ) : (
          <>Cada requisição ficou aberta por {duration(m.avgRequestMs)}, em média, até a resposta ou o erro.</>
        )}
      </p>
    </div>
  );
};

/** Quanto da execução ficou sem resposta: sem isto, a vazão do modo sem fila parece boa. */
const lostShare = (run: LabRun) => (run.options.useQueue ? run.metrics.dlq : run.metrics.failed) / Math.max(1, run.metrics.received);

export const MillionEstimate: React.FC<{ run: LabRun }> = ({ run }) => {
  const m = run.metrics;
  if (run.status === 'rodando' || !m.throughput || !m.millionSeconds) return null;
  const lost = lostShare(run);
  return (
    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      <strong className="font-semibold">Estimativa</strong> para 1 milhão de perguntas nesta configuração: {duration(m.millionSeconds * 1000)}. É só
      1.000.000 ÷ {m.throughput.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} concluídas por segundo; nada disso foi executado.
      {lost > 0 && ` Nesta execução, ${percent(lost)} ficaram sem resposta, e o tempo não conta essas.`}
      {run.options.useCache && ' Com cache, supõe que as perguntas se repitam na mesma proporção desta execução.'}
    </p>
  );
};

const STATUS: Record<LabQuestionStatus, { label: string; className: string }> = {
  'na-fila': { label: 'Esperando', className: 'bg-slate-100 text-slate-700' },
  'aguardando-igual': { label: 'Esperando uma igual', className: 'bg-slate-100 text-slate-700' },
  processando: { label: 'Processando', className: 'bg-sky-100 text-sky-900' },
  'aguardando-retry': { label: 'Vai tentar de novo', className: 'bg-amber-100 text-amber-900' },
  concluida: { label: 'Concluída', className: 'bg-emerald-100 text-emerald-900' },
  dlq: { label: 'DLQ', className: 'bg-rose-100 text-rose-900' },
  erro: { label: 'Erro', className: 'bg-rose-100 text-rose-900' },
  timeout: { label: 'Timeout', className: 'bg-rose-100 text-rose-900' },
  recusada: { label: 'Recusada', className: 'bg-rose-100 text-rose-900' },
  parada: { label: 'Parada', className: 'bg-slate-100 text-slate-700' },
};

const ORIGIN: Record<LabOrigin, string> = {
  LLM: 'border-violet-200 bg-violet-50 text-violet-900',
  'cache exato': 'border-teal-200 bg-teal-50 text-teal-900',
  'cache semântico': 'border-sky-200 bg-sky-50 text-sky-900',
  reaproveitada: 'border-amber-200 bg-amber-50 text-amber-900',
};

export const QuestionList: React.FC<{ questions: LabQuestionView[]; empty: string }> = ({ questions, empty }) => {
  if (!questions.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto" tabIndex={0} aria-label="Perguntas">
      {questions.map((q) => (
        <li key={q.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <p className="text-sm text-slate-900">{q.text}</p>
            <p className={`text-xs ${q.answer ? 'text-slate-600' : 'text-rose-700'}`}>{q.answer ?? q.error}</p>
            {q.source && (
              <p className="text-xs text-slate-500">
                Resposta de “{q.source.question}”, similaridade {q.source.similarity.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            )}
            <p className="font-mono text-[11px] text-slate-500">
              {q.id}
              {q.attempts > 1 && ` · ${q.attempts} tentativas`}
              {q.ms !== null && ` · ${duration(q.ms)}`}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1.5">
            {q.personal && <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">dado pessoal</span>}
            {q.origin && <span className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${ORIGIN[q.origin]}`}>{q.origin}</span>}
            <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${STATUS[q.status].className}`}>{STATUS[q.status].label}</span>
          </div>
        </li>
      ))}
    </ul>
  );
};

/** As últimas execuções lado a lado: cada coluna é uma. */
export const RunComparison: React.FC<{ runs: LabRun[]; price: number }> = ({ runs, price }) => {
  if (!runs.length) return <p className="text-sm text-slate-500">Rode com e sem fila, e com e sem cache, para comparar. As execuções aparecem aqui quando terminam.</p>;
  const rows: { label: string; value: (r: LabRun) => string }[] = [
    { label: 'Fila', value: (r) => (r.options.useQueue ? 'Com fila' : 'Sem fila') },
    { label: 'Cache', value: (r) => (!r.options.useCache ? 'Sem cache' : r.cachedAtStart ? `Com ${int(r.cachedAtStart)} prontas` : 'Começou vazio') },
    { label: 'Chegada', value: (r) => (r.options.spread ? 'Espalhada' : 'Todas juntas') },
    { label: 'Workers', value: (r) => String(r.options.workers) },
    { label: 'Concluídas', value: (r) => `${int(r.metrics.done)} de ${int(r.options.size)}` },
    { label: 'Sem resposta', value: (r) => int(r.options.useQueue ? r.metrics.dlq : r.metrics.failed) },
    { label: 'Chamadas à LLM', value: (r) => int(r.metrics.llmCalls) },
    { label: 'Chamadas evitadas', value: (r) => int(r.metrics.llmAvoided) },
    { label: 'Economia estimada', value: (r) => money(r.metrics.llmAvoided * price) },
    { label: 'Requisição aberta', value: (r) => duration(r.metrics.avgRequestMs) },
    { label: 'Tempo médio', value: (r) => duration(r.metrics.avgMs) },
    { label: 'Tempo total', value: (r) => duration(r.metrics.totalMs) },
    { label: 'Estimativa para 1 milhão', value: (r) => (r.metrics.millionSeconds ? duration(r.metrics.millionSeconds * 1000) : '—') },
    { label: 'Perguntas perdidas', value: (r) => percent(lostShare(r)) },
  ];
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Comparação das últimas execuções">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-2 pr-4 font-medium">Execução</th>
            {runs.map((r) => (
              <th key={r.id} title={optionsLabel(r.options)} className="whitespace-nowrap py-2 pr-4 font-medium">
                {new Date(r.startedAt).toLocaleTimeString('pt-BR')}
                {r.status === 'parada' && <span className="block font-normal text-amber-800">parada antes do fim</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.label}>
              <th className="whitespace-nowrap py-2 pr-4 font-medium text-slate-700">{row.label}</th>
              {runs.map((r) => (
                <td key={r.id} className="whitespace-nowrap py-2 pr-4 tabular-nums text-slate-900">
                  {row.value(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
