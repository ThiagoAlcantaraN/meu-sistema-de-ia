import React, { useEffect, useState } from 'react';
import { CircleDollarSign, Loader2 } from 'lucide-react';
import { ragApi, type CostSummary, type UsageOperation, type UsageStage } from '../../api/ragApi';

/** Cores da comparação (validadas antes nos Evals): com roteamento azul, sem roteamento âmbar. */
const WITH_COLOR = '#2563eb';
const WITHOUT_COLOR = '#d97706';

const STAGE_PURPOSE: Record<UsageStage, string> = {
  'embed-documents': 'Embeddings dos chunks ao indexar',
  'embed-query': 'Embedding da pergunta',
  rerank: 'Reordenar os candidatos da busca',
  answer: 'Escrever a resposta com os trechos',
  verification: 'Conferir a fidelidade (guardrail)',
};
const STAGE_ORDER: UsageStage[] = ['embed-documents', 'embed-query', 'rerank', 'answer', 'verification'];

const OPERATIONS: { id: UsageOperation; label: string; what: string }[] = [
  { id: 'ingest', label: 'Indexar documentos', what: 'Sem índice: não há o que fazer' },
  { id: 'search', label: 'Buscas', what: 'Lê todos os documentos para achar os trechos' },
  { id: 'ask', label: 'Perguntas', what: 'Responde e confere com os documentos inteiros' },
  { id: 'eval', label: 'Casos dos Evals', what: 'Cada caso, como uma busca ou pergunta' },
];

const int = (n: number) => n.toLocaleString('pt-BR');

function money(value: number, currency: 'USD' | 'BRL') {
  const digits = value === 0 ? 2 : value >= 1 ? 2 : value >= 0.01 ? 4 : 6;
  return value.toLocaleString('pt-BR', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const usageText = (stage: UsageStage, row: { inputTokens: number; outputTokens: number; searchUnits: number }) =>
  stage === 'rerank'
    ? `${int(row.searchUnits)} ${row.searchUnits === 1 ? 'busca' : 'buscas'}`
    : stage === 'answer' || stage === 'verification'
      ? `${int(row.inputTokens)} entr.\n${int(row.outputTokens)} saída`
      : `${int(row.inputTokens)} tokens`;

const th = 'px-2 py-1.5 font-medium';
const td = 'px-2 py-1.5';

/**
 * Bloco de custos da pipeline: quanto cada modelo custou (com os tokens que as
 * APIs cobraram) e quanto a mesma pipeline custaria sem roteamento, com o
 * Claude Opus fazendo tudo. Atualiza a cada operação (refreshKey).
 */
export const CostPanel: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [visitStart] = useState(() => new Date().toISOString());
  const [scope, setScope] = useState<'all' | 'visit'>('all');
  const [data, setData] = useState<CostSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    ragApi
      .costs(scope === 'visit' ? visitStart : undefined)
      .then((d) => {
        if (!active) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [scope, refreshKey, visitStart]);

  const rate = data?.exchange.rate ?? 0;
  const rows = [...(data?.byModel ?? [])].sort(
    (a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)
  );
  const models = [...new Set(rows.map((r) => r.model))];
  const total = rows.reduce((sum, r) => sum + r.costUsd, 0);
  const byOp = new Map((data?.byOperation ?? []).map((o) => [o.operation, o]));
  const baselineTotal = (data?.byOperation ?? []).reduce((sum, o) => sum + o.baselineUsd, 0);
  const max = Math.max(total, baselineTotal, 1e-12);
  const saving = baselineTotal > 0 ? 1 - total / baselineTotal : 0;

  const Money: React.FC<{ usd: number; bold?: boolean }> = ({ usd, bold }) => (
    <>
      <td className={`${td} whitespace-nowrap text-right font-mono tabular-nums ${bold ? 'font-semibold text-slate-900' : 'text-slate-800'}`}>
        {money(usd, 'USD')}
      </td>
      <td className={`${td} whitespace-nowrap text-right font-mono tabular-nums ${bold ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
        {money(usd * rate, 'BRL')}
      </td>
    </>
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="cost-title">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 id="cost-title" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <CircleDollarSign className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Custo da pipeline
          </h2>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-500">
            Calculado com os tokens e as buscas que a Cohere e a Anthropic cobraram em cada chamada. Atualiza a cada etapa
            que você roda.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1.5 lg:items-end">
          <div className="flex rounded-md border border-slate-200 p-0.5" role="group" aria-label="Período">
            {(
              [
                ['visit', 'Nesta visita'],
                ['all', 'Desde o início'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setScope(id)}
                aria-pressed={scope === id}
                className={`rounded px-2.5 py-0.5 text-[11px] ${scope === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {data && (
            <p className={`text-[10px] ${data.exchange.live ? 'text-slate-500' : 'text-amber-700'}`}>
              US$ 1 = {money(rate, 'BRL')} · {data.exchange.source}
              {data.exchange.quotedAt && `, ${new Date(data.exchange.quotedAt.replace(' ', 'T')).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`}
            </p>
          )}
        </div>
      </header>

      {error ? (
        <p className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-[11px] text-rose-800">{error}</p>
      ) : !data ? (
        <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando os custos…
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2">
          {/* Com roteamento */}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">Com roteamento: cada tarefa no modelo certo</p>
            <p className="text-[11px] text-slate-500">Como a pipeline roda hoje.</p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[400px] text-left text-[11px]">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className={th}>Modelo</th>
                    <th className={th}>Para quê</th>
                    <th className={`${th} text-right`}>Uso</th>
                    <th className={`${th} text-right`}>US$</th>
                    <th className={`${th} text-right`}>R$</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className={`${td} py-4 text-center text-slate-500`}>
                        Nenhuma chamada paga {scope === 'visit' ? 'nesta visita' : 'ainda'}. Rode uma etapa para ver o custo
                        aparecer.
                      </td>
                    </tr>
                  )}
                  {models.map((model) => {
                    const modelRows = rows.filter((r) => r.model === model);
                    return modelRows.map((r, i) => (
                      <tr key={`${r.model}-${r.stage}`}>
                        {i === 0 && (
                          <td rowSpan={modelRows.length} className={`${td} align-top`}>
                            <span className="block whitespace-nowrap font-mono font-medium text-slate-900">{r.model}</span>
                            <span className="text-[10px] text-slate-500">{r.provider}</span>
                          </td>
                        )}
                        <td className={`${td} text-slate-700`}>{STAGE_PURPOSE[r.stage]}</td>
                        <td className={`${td} whitespace-pre text-right font-mono tabular-nums text-slate-500`}>
                          {usageText(r.stage, r)}
                        </td>
                        <Money usd={r.costUsd} />
                      </tr>
                    ));
                  })}
                </tbody>
                <tfoot className="border-t border-slate-300">
                  <tr>
                    <td colSpan={3} className={`${td} font-semibold text-slate-900`}>
                      Total
                    </td>
                    <Money usd={total} bold />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Sem roteamento */}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">Sem roteamento: o {data.baselineModel} faz tudo</p>
            <p className="text-[11px] text-slate-500">
              Sem índice nem reranker: os documentos inteiros vão para o prompt (≈ 4 caracteres por token).
            </p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[400px] text-left text-[11px]">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className={th}>Operação e o que o Opus faria</th>
                    <th className={`${th} text-right`}>Tokens</th>
                    <th className={`${th} text-right`}>US$</th>
                    <th className={`${th} text-right`}>R$</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {OPERATIONS.map((op) => {
                    const o = byOp.get(op.id);
                    return (
                      <tr key={op.id}>
                        <td className={td}>
                          <span className="text-slate-900">
                            {op.label} <span className="font-mono text-slate-400">({o?.operations ?? 0})</span>
                          </span>
                          <span className="block text-[10px] text-slate-500">{op.what}</span>
                        </td>
                        <td className={`${td} whitespace-nowrap text-right font-mono tabular-nums text-slate-500`}>
                          {o && o.baselineInputTokens > 0 ? (
                            <>
                              {int(o.baselineInputTokens)} entr.
                              <span className="block">{int(o.baselineOutputTokens)} saída</span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <Money usd={o?.baselineUsd ?? 0} />
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-300">
                  <tr>
                    <td colSpan={2} className={`${td} font-semibold text-slate-900`}>
                      Total
                    </td>
                    <Money usd={baselineTotal} bold />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Comparação */}
          {(total > 0 || baselineTotal > 0) && (
            <div className="lg:col-span-2">
              <div className="space-y-1.5">
                {[
                  { label: 'Com roteamento', value: total, color: WITH_COLOR },
                  { label: 'Sem roteamento', value: baselineTotal, color: WITHOUT_COLOR },
                ].map((bar) => (
                  <div key={bar.label} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-[11px]">
                    <span className="text-slate-700">{bar.label}</span>
                    <div className="h-2.5 rounded-full bg-slate-100">
                      <div className="h-2.5 rounded-full" style={{ width: `${(bar.value / max) * 100}%`, background: bar.color }} />
                    </div>
                    <span className="w-44 text-right font-mono tabular-nums text-slate-900">
                      {money(bar.value, 'USD')} · {money(bar.value * rate, 'BRL')}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-700">
                {saving > 0 ? (
                  <>
                    O roteamento custa <strong className="font-semibold text-emerald-700">{Math.round(saving * 100)}% menos</strong>
                    : economia de {money(baselineTotal - total, 'USD')} ({money((baselineTotal - total) * rate, 'BRL')}). A
                    diferença cresce com a base: sem roteamento, cada pergunta paga a leitura de todos os documentos.
                  </>
                ) : (
                  <>
                    Por enquanto o roteamento não sai mais barato: com poucas operações pesam as indexações, que sem
                    roteamento não existiriam. A conta vira a partir das buscas e perguntas.
                  </>
                )}
              </p>
              <p className="mt-1 text-[10px] text-slate-500">
                Preços de tabela conferidos em {new Date(`${data.pricesCheckedAt}T12:00:00`).toLocaleDateString('pt-BR')}:{' '}
                {data.prices.map((p) => `${p.model} US$ ${p.price.toLocaleString('pt-BR')}/${p.unit}`).join(' · ')}.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
