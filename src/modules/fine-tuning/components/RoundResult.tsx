import React from 'react';
import { Check, X } from 'lucide-react';
import { FIELDS } from '../engine/dataset';
import { percent, scoreAnswer, summarize, type Answer, type Round, type RoundCase } from '../engine/scoring';
import { showValue } from './Section';

const number = (n: number) => n.toLocaleString('pt-BR');
const usd = (n: number) => `US$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 6, maximumFractionDigits: 6 })}`;
const seconds = (ms: number) => `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

export const RoundResult: React.FC<{ round: Round }> = ({ round }) => {
  const before = summarize(round.cases, 'before');
  const after = summarize(round.cases, 'after');
  const gain = after.correctFields - before.correctFields;
  const rows: [string, string, string][] = [
    [
      'Campos corretos',
      `${percent(before.correctFields, before.totalFields)}% (${before.correctFields} de ${before.totalFields})`,
      `${percent(after.correctFields, after.totalFields)}% (${after.correctFields} de ${after.totalFields})`,
    ],
    [
      'Sem contar a ação',
      `${percent(before.correctWithoutAction, before.totalWithoutAction)}% (${before.correctWithoutAction} de ${before.totalWithoutAction})`,
      `${percent(after.correctWithoutAction, after.totalWithoutAction)}% (${after.correctWithoutAction} de ${after.totalWithoutAction})`,
    ],
    ['JSON válido', `${percent(before.validJson, before.answers)}% (${before.validJson} de ${before.answers})`, `${percent(after.validJson, after.answers)}% (${after.validJson} de ${after.answers})`],
    ['Tokens de entrada', number(before.inputTokens), number(after.inputTokens)],
    ['Tokens de saída', number(before.outputTokens), number(after.outputTokens)],
    ['Custo da rodada', usd(before.costUsd), usd(after.costUsd)],
    ['Tempo médio por resposta', seconds(before.averageMs), seconds(after.averageMs)],
  ];

  return (
    <div className="space-y-4">
      <p
        className={`rounded-md border px-3 py-2 text-xs font-medium ${
          gain > 0 ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-300 bg-amber-50 text-amber-950'
        }`}
      >
        {gain > 0
          ? `Com os exemplos, o modelo acertou ${gain} ${gain === 1 ? 'campo' : 'campos'} a mais.`
          : gain === 0
            ? 'Os exemplos não mudaram o total de acertos nesta rodada.'
            : `Com os exemplos, o modelo acertou ${-gain} ${gain === -1 ? 'campo' : 'campos'} a menos nesta rodada.`}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3 font-medium">Medida</th>
              <th className="py-2 pr-3 font-medium">Antes, sem exemplos</th>
              <th className="py-2 font-medium">Depois, com {round.trainCount} exemplos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums text-slate-900">
            {rows.map(([label, a, b]) => (
              <tr key={label}>
                <th scope="row" className="py-2 pr-3 font-medium text-slate-600">{label}</th>
                <td className="py-2 pr-3">{a}</td>
                <td className="py-2">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-4">
        {round.cases.map((item) => (
          <article key={item.test.id} className="rounded-md border border-slate-200 p-4 space-y-3">
            <div className="text-xs">
              <span className="font-mono text-2xs text-slate-500">{item.test.id}</span>
              <p className="leading-relaxed text-slate-800">{item.test.entrada}</p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <AnswerCard title="Antes, sem exemplos" item={item} answer={item.before} />
              <AnswerCard title="Depois, com exemplos" item={item} answer={item.after} />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

const AnswerCard: React.FC<{ title: string; item: RoundCase; answer: Answer }> = ({ title, item, answer }) => {
  const score = scoreAnswer(answer.text, item.test.saida);
  return (
    <div className="min-w-0 rounded-md border border-slate-200 bg-slate-50/50 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
        <span className="font-semibold text-slate-900">{title}</span>
        <span className={score.validJson ? 'text-emerald-800' : 'text-rose-800'}>{score.validJson ? 'JSON válido' : 'JSON inválido'}</span>
      </div>
      <ul className="space-y-1 text-xs">
        {FIELDS.map((field) => {
          const ok = score.correct[field];
          const Icon = ok ? Check : X;
          return (
            <li key={field} className={`flex gap-1.5 rounded px-1.5 py-1 ${ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
              <Icon className="mt-0.5 h-3 w-3 shrink-0" aria-label={ok ? 'Certo' : 'Errado'} />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <span className="font-mono text-2xs">{field}: </span>
                {showValue(score.values[field])}
                {!ok && <div className="text-2xs text-slate-600">Esperado: {showValue(item.test.saida[field])}</div>}
              </div>
            </li>
          );
        })}
      </ul>
      <details className="text-xs text-slate-600">
        <summary className="cursor-pointer">Resposta como o modelo escreveu</summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-md bg-slate-900 p-3 font-mono text-2xs text-slate-100 [overflow-wrap:anywhere]">{answer.text || '(vazia)'}</pre>
      </details>
    </div>
  );
};
