import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, Database, Loader2 } from 'lucide-react';
import { ragApi, type QuerySource, type QuerySummary, type SearchHit, type SearchResult } from '../../api/ragApi';
import { SqlSnippet } from './SqlSnippet';
import { StageSection } from './StageSection';

const SOURCE_LABELS: Record<QuerySource, string> = {
  pipeline: 'Pipeline',
  chat: 'Chat',
  guardrails: 'Guardrails',
  entendimento: 'Entendimento',
  respostas: 'Respostas',
};
/** Quantos candidatos a lista mostra antes de pedir para ver todos. */
const SHORT_LIST = 10;

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const label = (hit: SearchHit) => (hit.chunkIndex < 0 ? '#??' : `#${String(hit.chunkIndex + 1).padStart(2, '0')}`);

const traceSql = (id: string) => `-- A pergunta, quem e quando
SELECT created_at, access_profile, source, query,
       vector_dims(query_embedding) AS dimensoes
  FROM rag.queries
 WHERE id = '${id}';

-- Os candidatos achados, com o motivo de cada um
SELECT f.rank, f."documentTitle", f."sectionHeading",
       f."matchedTerms" AS palavras_iguais, l.rank AS posicao_palavras,
       round(s.score::numeric, 3) AS similaridade, s.rank AS posicao_embedding
  FROM rag.queries q
 CROSS JOIN jsonb_to_recordset(q.fused) AS f("chunkId" uuid, rank int,
       "documentTitle" text, "sectionHeading" text, "matchedTerms" jsonb)
  LEFT JOIN jsonb_to_recordset(q.lexical)  AS l("chunkId" uuid, rank int) ON l."chunkId" = f."chunkId"
  LEFT JOIN jsonb_to_recordset(q.semantic) AS s("chunkId" uuid, rank int, score float8) ON s."chunkId" = f."chunkId"
 WHERE q.id = '${id}'
 ORDER BY f.rank;`;

const Step: React.FC<{ n: number; title: string; children: React.ReactNode }> = ({ n, title, children }) => (
  <li className="relative flex gap-3 pb-4 last:pb-0">
    <span className="absolute left-3 top-6 h-[calc(100%-1.5rem)] w-px bg-slate-200 group-last:hidden" aria-hidden="true" />
    <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[11px] font-semibold text-white">
      {n}
    </span>
    <div className="min-w-0 flex-1 text-[11px] leading-relaxed text-slate-600">
      <p className="text-xs font-semibold text-slate-900">{title}</p>
      {children}
    </div>
  </li>
);

/** O caminho de uma pergunta: quem e quando → embedding e termos → candidatos com o motivo → reranking. */
const Trace: React.FC<{ result: SearchResult; onOpenInRerank: (id: string) => void }> = ({ result, onOpenInRerank }) => {
  const [showSql, setShowSql] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const candidates = result.hits;
  /** As consultas mais antigas mandavam só os 10 primeiros. */
  const sent = Math.min(candidates.length, Math.max(SHORT_LIST, result.reranked.length));

  return (
    <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-4">
      <ol>
        <Step n={1} title="A pergunta">
          Em {dateTime(result.createdAt)}, um usuário com o perfil{' '}
          <strong className="font-semibold text-slate-800">{result.accessProfile}</strong> perguntou
          {result.source && result.source !== 'pipeline' ? ` (pelo ${SOURCE_LABELS[result.source]})` : ''}:{' '}
          <span className="text-slate-900">“{result.query}”</span>
        </Step>

        <Step n={2} title="Virou um embedding e uma lista de palavras">
          {result.queryEmbeddingPreview ? (
            <p>
              Embedding ({result.embeddingModel}, {result.embeddingDimensions} números):{' '}
              <code className="break-all rounded bg-white px-1 font-mono text-[10px] text-slate-700 ring-1 ring-slate-200">
                [{result.queryEmbeddingPreview.map((v) => v.toFixed(4)).join(', ')}, … mais{' '}
                {result.embeddingDimensions - result.queryEmbeddingPreview.length}]
              </code>
            </p>
          ) : (
            <p>Embedding: não gravado (busca feita antes de o registro guardar o vetor).</p>
          )}
          <p className="mt-1">
            Palavras para a busca lexical:{' '}
            {result.terms.length ? (
              result.terms.map((t) => (
                <span key={t} className="mr-1 inline-block rounded bg-violet-50 px-1.5 font-mono text-[10px] text-violet-800 ring-1 ring-violet-200">
                  {t}
                </span>
              ))
            ) : (
              <span className="text-slate-500">nenhuma (só palavras comuns, como "qual" e "de")</span>
            )}
          </p>
        </Step>

        <Step n={3} title={`A busca híbrida achou ${candidates.length} ${candidates.length === 1 ? 'trecho' : 'trechos'}`}>
          {candidates.length === 0 ? (
            <p>Nenhum trecho: não havia documento marcado para consulta que o perfil pudesse ler.</p>
          ) : (
            <>
              <ol className="mt-1.5 space-y-1.5">
                {(showAll ? candidates : candidates.slice(0, SHORT_LIST)).map((hit) => (
                  <li key={hit.chunkId} className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono font-semibold text-slate-400">{hit.fusedRank}º</span>
                      <span className="font-mono font-semibold text-slate-800">{label(hit)}</span>
                      <span className="min-w-0 truncate font-medium text-slate-800">{hit.sectionHeading}</span>
                      <span className="truncate text-[10px] text-slate-400">· {hit.documentTitle}</span>
                    </div>
                    {hit.content && <p className="mt-0.5 line-clamp-2 text-[10px] text-slate-500">{hit.content.replace(/\s+/g, ' ')}</p>}
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                      {hit.lexical && (
                        <span className="rounded bg-violet-50 px-1.5 py-0.5 text-violet-800 ring-1 ring-violet-200">
                          Palavras iguais
                          {hit.matchedTerms?.length ? `: ${hit.matchedTerms.join(', ')}` : ''} · {hit.lexical.rank}º por palavras
                        </span>
                      )}
                      {hit.semantic && (
                        <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-800 ring-1 ring-sky-200">
                          Significado próximo: similaridade {hit.semantic.score.toFixed(2)} · {hit.semantic.rank}º por embedding
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {candidates.length > SHORT_LIST && (
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  aria-expanded={showAll}
                  className="mt-2 text-[11px] font-medium text-blue-700 hover:text-blue-900"
                >
                  {showAll ? `Mostrar só os ${SHORT_LIST} primeiros` : `Ver os ${candidates.length} trechos`}
                </button>
              )}
            </>
          )}
        </Step>

        {candidates.length > 0 && (
          <Step n={4} title="Seguem para o reranking">
            <p>
              {sent === 1 ? 'Esse trecho vai' : sent < candidates.length ? `Os ${sent} primeiros vão` : `Todos os ${sent} vão`} para o reranking da
              Cohere, que lê a pergunta junto com cada um, dá uma nota e manda{' '}
              {sent > result.topN ? `os ${result.topN} melhores` : 'os que passarem da nota mínima'} para o prompt.
            </p>
            <button
              type="button"
              onClick={() => onOpenInRerank(result.queryId)}
              className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800"
            >
              Ver o que o reranking fez com eles <ArrowRight className="h-3 w-3" />
            </button>
          </Step>
        )}
      </ol>

      <button
        type="button"
        onClick={() => setShowSql((v) => !v)}
        aria-expanded={showSql}
        className="mt-4 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
      >
        {showSql ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        <Database className="h-3.5 w-3.5" /> Ver no banco (rag.queries)
      </button>
      {showSql && (
        <div className="mt-2">
          <SqlSnippet title="O mesmo rastro, direto no Postgres" sql={traceSql(result.queryId)} />
        </div>
      )}
    </div>
  );
};

/**
 * Seção 4.2: cada busca gravada em rag.queries, da mais nova para a mais antiga.
 * Abrir uma mostra o caminho da pergunta até os candidatos do reranking.
 */
export const QueryTraceList: React.FC<{
  history: QuerySummary[];
  current: SearchResult | null;
  onOpenInRerank: (id: string) => void;
}> = ({ history, current, onOpenInRerank }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Record<string, SearchResult>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A busca que acabou de rodar já abre aberta.
  useEffect(() => {
    if (current) setOpenId(current.queryId);
  }, [current]);

  const toggle = async (id: string) => {
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    setError(null);
    if (current?.queryId === id || loaded[id]) return;
    setLoadingId(id);
    try {
      const result = await ragApi.query(id);
      setLoaded((prev) => ({ ...prev, [id]: result }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <StageSection
      step="4.2"
      title="Rastro de cada busca"
      description="Gravo toda pergunta em rag.queries, venha ela daqui, do chat ou da etapa Guardrails. Cada uma abre o caminho que fez: quem perguntou e quando, o embedding da pergunta e os trechos que a busca híbrida achou, com o motivo de cada um entrar."
    >
      {history.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">
          Nenhuma busca gravada ainda. Faça uma pergunta acima.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200">
          {history.map((q) => {
            const isOpen = openId === q.id;
            const result = current?.queryId === q.id ? current : loaded[q.id];
            return (
              <li key={q.id}>
                <button
                  type="button"
                  onClick={() => toggle(q.id)}
                  aria-expanded={isOpen}
                  className={`flex w-full items-start gap-2 px-3 py-2.5 text-left text-[11px] hover:bg-slate-50 ${isOpen ? 'bg-slate-50' : ''}`}
                >
                  {isOpen ? (
                    <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-slate-500">
                      {dateTime(q.createdAt)} · perfil {q.accessProfile}
                      {q.source ? ` · ${SOURCE_LABELS[q.source]}` : ''}
                    </span>
                    <span className="block truncate text-xs font-medium text-slate-900">“{q.query}”</span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-slate-500">
                    {q.candidates} {q.candidates === 1 ? 'trecho' : 'trechos'}
                  </span>
                </button>
                {isOpen &&
                  (result ? (
                    <Trace result={result} onOpenInRerank={onOpenInRerank} />
                  ) : loadingId === q.id ? (
                    <p className="flex items-center gap-1.5 border-t border-slate-100 px-4 py-3 text-[11px] text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando o rastro…
                    </p>
                  ) : (
                    error && <p className="border-t border-slate-100 px-4 py-3 text-[11px] text-rose-700">{error}</p>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </StageSection>
  );
};
