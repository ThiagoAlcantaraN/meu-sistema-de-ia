import React, { useEffect, useState } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import { ragApi, type CostSummary } from '../../api/ragApi';
import { SqlSnippet } from './SqlSnippet';
import { StageSection } from './StageSection';

const REPO = 'https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main';

const usd = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 4 });
const seconds = (ms: number) => `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;

/** Pares medidos com scripts/calibrate-cache.ts em 19/12/2026 (20 pares no total). */
const PAIRS: { similarity: number; a: string; b: string; same: boolean }[] = [
  { similarity: 0.976, a: 'Meta de latência p99 no Gateway Pix?', b: 'Meta de latência p95 no Gateway Pix?', same: false },
  { similarity: 0.928, a: 'O que posso enviar para o modelo externo?', b: 'O que não posso enviar para o modelo externo?', same: false },
  { similarity: 0.886, a: 'Quem responde pelo banco vetorial?', b: 'Quem é o responsável pelo banco vetorial?', same: true },
  {
    similarity: 0.688,
    a: 'A cada quantos dias as chaves KMS do banco vetorial são rotacionadas?',
    b: 'De quanto em quanto tempo as chaves que protegem o banco vetorial são trocadas?',
    same: true,
  },
];

const RULES: { title: string; text: string }[] = [
  { title: 'Separado por perfil', text: 'A resposta da Diretoria nunca atende outro perfil, e as fontes passam de novo pelo filtro de acesso.' },
  { title: 'Preso à versão da base', text: 'A chave leva a impressão digital dos chunks ativos e dos modelos. Mudou um documento, a resposta antiga não é mais encontrada.' },
  { title: 'Só o que foi verificado', text: 'Entra apenas resposta aprovada nos guardrails de saída e de pergunta feita sem conversa antes. Vence em 7 dias.' },
];

const CACHE_SQL = `SELECT question, access_profile, hits, answer_model,
       generation_cost_usd, generation_ms, created_at, expires_at
  FROM rag.answer_cache
 ORDER BY hits DESC, created_at DESC
 LIMIT 15;`;

/** O cache semântico da estação Cache: como decide, o que o protege e quanto já evitou. */
export const AnswerCachePanel: React.FC<{ ready: boolean; refreshKey: unknown }> = ({ ready, refreshKey }) => {
  const [stats, setStats] = useState<CostSummary['cache'] | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    ragApi
      .costs()
      .then((d) => active && setStats(d.cache))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ready, refreshKey]);

  const tiles = stats
    ? [
        {
          label: 'Respondidas pelo cache',
          value: `${stats.hits} de ${stats.lookups}`,
          note: stats.lookups ? `${Math.round((stats.hits / stats.lookups) * 100)}% das consultas ao cache` : 'nenhuma consulta ainda',
        },
        { label: 'Custo evitado', value: usd(stats.savedUsd), note: 'rerank, resposta e verificação' },
        {
          label: 'Tempo médio',
          value: stats.hits ? seconds(stats.hitMs) : '—',
          note: stats.missMs ? `sem o cache: ${seconds(stats.missMs)}` : 'sem comparação ainda',
        },
        { label: 'Respostas guardadas', value: String(stats.entries), note: 'ainda no prazo' },
      ]
    : [];

  return (
    <StageSection
      step="Como funciona"
      title="Cache semântico: a mesma pergunta não paga duas vezes"
      description="Depois da análise, o servidor procura se alguém com o mesmo perfil já fez essa pergunta, mesmo com outras palavras. Se sim, entrega a resposta pronta e pula busca, geração e verificação. Guardei no pgvector, que o projeto já usa, em vez de manter um Redis só para isso."
      aside={
        <a
          href={`${REPO}/server/rag/answerCache.ts`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900"
        >
          server/rag/answerCache.ts <ExternalLink className="h-3 w-3" />
        </a>
      }
    >
      {tiles.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-lg border border-slate-200 p-3">
              <dt className="text-[11px] text-slate-500">{t.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold text-slate-900">{t.value}</dd>
              <dd className="text-[11px] text-slate-500">{t.note}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <h4 className="text-xs font-semibold text-slate-900">Por que similaridade sozinha não basta</h4>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
            Medi 20 pares de perguntas. Os três mais parecidos pediam coisas diferentes, então nenhum corte separaria os
            grupos. A similaridade só escolhe as candidatas (a partir de 0,60); quem confirma é o Haiku, que acertou os 20 pares.
          </p>
          <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {PAIRS.map((p) => (
              <li key={p.a} className="flex items-start gap-3 px-3 py-2 text-[11px]">
                <span className="shrink-0 font-mono tabular-nums text-slate-900">
                  {p.similarity.toLocaleString('pt-BR', { minimumFractionDigits: 3 })}
                </span>
                <span className="min-w-0 flex-1 text-slate-700">
                  {p.a}
                  <span className="block">{p.b}</span>
                </span>
                <span className={`inline-flex shrink-0 items-center gap-1 ${p.same ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {p.same ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                  {p.same ? 'mesma' : 'outra'}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0">
          <h4 className="text-xs font-semibold text-slate-900">O que protege a resposta guardada</h4>
          <dl className="mt-1 space-y-2">
            {RULES.map((r) => (
              <div key={r.title} className="text-[11px] leading-relaxed">
                <dt className="font-medium text-slate-800">{r.title}</dt>
                <dd className="text-slate-600">{r.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-[11px] text-slate-600 hover:text-slate-900">Ver no banco</summary>
        <div className="mt-2">
          <SqlSnippet title="Respostas no cache" sql={CACHE_SQL} />
        </div>
      </details>
    </StageSection>
  );
};
