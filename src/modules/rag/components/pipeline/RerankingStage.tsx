import React, { useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Minus, RefreshCw, Timer } from 'lucide-react';
import type { SearchHit, SearchResult } from '../../api/ragApi';
import { SqlSnippet } from './SqlSnippet';
import { StageSection } from './StageSection';

interface RerankingStageProps {
  result: SearchResult | null;
  /** Abrindo a última busca gravada. */
  restoring: boolean;
  topN: number;
  onChangeTopN: (n: number) => void;
  onSearchAgain: () => void;
  busy: boolean;
}

const label = (hit: SearchHit) => (hit.chunkIndex < 0 ? '#??' : `#${String(hit.chunkIndex + 1).padStart(2, '0')}`);

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

const excerpt = (text: string, size = 240) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > size ? `${clean.slice(0, size)}…` : clean;
};

const Movement: React.FC<{ from: number; to: number }> = ({ from, to }) => {
  if (from === to)
    return (
      <span className="inline-flex w-8 items-center justify-end text-slate-400" title="Mesma posição da busca híbrida">
        <Minus className="h-3 w-3" />
      </span>
    );
  const up = to < from;
  return (
    <span
      className={`inline-flex w-8 items-center justify-end gap-0.5 font-mono text-3xs font-semibold ${up ? 'text-emerald-600' : 'text-rose-600'}`}
      title={`Era ${from}º na busca híbrida`}
    >
      {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {Math.abs(from - to)}
    </span>
  );
};

/** Quantos trechos cada lista mostra antes de pedir para ver todos. */
const SHORT_LIST = 10;

const rerankSql = (id: string) => `-- Antes (posição na fusão) e depois (posição no rerank) de cada candidato
SELECT r."previousRank" AS antes, r.rank AS depois,
       d.title AS documento, c.chunk_index + 1 AS chunk, c.section_heading,
       round(r.score::numeric, 3) AS nota_rerank
  FROM rag.queries q
 CROSS JOIN jsonb_to_recordset(q.reranked)
       AS r("chunkId" uuid, rank int, "previousRank" int, score float8)
  JOIN rag.chunks c ON c.id = r."chunkId"
  JOIN rag.documents d ON d.id = c.document_id
 WHERE q.id = '${id}'
 ORDER BY r.rank;`;

/**
 * Etapa 5 da pipeline: o Cohere Rerank reavalia os candidatos da busca híbrida
 * lendo a pergunta e cada trecho juntos, e só os melhores seguem para o prompt.
 */
export const RerankingStage: React.FC<RerankingStageProps> = ({ result, restoring, topN, onChangeTopN, onSearchAgain, busy }) => {
  const [hovered, setHovered] = useState<string | null>(null);
  const byId = new Map(result?.hits.map((h) => [h.chunkId, h]) ?? []);
  const after = (result?.reranked ?? []).filter((r) => byId.has(r.chunkId));
  const kept = after.slice(0, topN);
  // Todos os candidatos vão para o reranking; nas consultas mais antigas iam só os 10 primeiros.
  const before = result?.hits.slice(0, Math.max(SHORT_LIST, after.length)) ?? [];
  const [showAll, setShowAll] = useState(false);
  const keptIds = new Set(kept.map((k) => k.chunkId));
  /** Na lista curta, quem foi para o prompt aparece mesmo que tenha vindo de baixo. */
  const beforeShown = showAll ? before : before.filter((h, i) => i < SHORT_LIST || keptIds.has(h.chunkId));
  const afterShown = showAll ? after : after.slice(0, SHORT_LIST);

  // A história desta consulta: quem virou o 1º e qual foi o maior salto.
  const top = after[0];
  const biggest = [...after].sort((a, b) => b.previousRank - b.rank - (a.previousRank - a.rank))[0];
  const story = !top
    ? null
    : top.previousRank !== 1
      ? `O trecho ${label(byId.get(top.chunkId)!)} (“${byId.get(top.chunkId)!.sectionHeading}”) era o ${top.previousRank}º na busca híbrida e o reranking o colocou em 1º.`
      : biggest && biggest.previousRank - biggest.rank > 0
        ? `O reranking confirmou o 1º colocado da busca híbrida. O maior salto foi do ${label(byId.get(biggest.chunkId)!)}: de ${biggest.previousRank}º para ${biggest.rank}º.`
        : 'O reranking concordou com a ordem da busca híbrida.';

  const row = (hit: SearchHit, chunkId: string, inner: React.ReactNode, dim: boolean) => (
    <li
      key={chunkId}
      onMouseEnter={() => setHovered(chunkId)}
      onMouseLeave={() => setHovered(null)}
      className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-2xs transition-colors ${
        hovered === chunkId ? 'bg-amber-50 ring-1 ring-amber-300' : dim ? 'opacity-50' : ''
      }`}
    >
      {inner}
    </li>
  );

  return (
    <div className="space-y-5">
      <StageSection
        step="5.1"
        title="Reranking com Cohere"
        description="A busca híbrida é rápida porque compara índices já calculados, mas olha a pergunta e o trecho separadamente. Por isso acrescentei um reranker, um cross-encoder que lê a pergunta e cada candidato juntos e dá uma nota de relevância de 0 a 1, bem mais precisa. Ele reavalia todos os candidatos da fusão, porque o trecho certo pode ter chegado lá embaixo, e só os melhores viram contexto do modelo."
      >
        <div className="grid grid-cols-1 gap-3 text-2xs leading-relaxed text-slate-600 md:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Entrada</p>
            <p>A pergunta e todos os candidatos da fusão (RRF), no máximo 40. A Cohere cobra por busca, não por trecho.</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Cohere Rerank</p>
            <p>
              Chamo <code className="font-mono text-3xs">POST /v2/rerank</code> pelo servidor, modelo{' '}
              <code className="font-mono text-3xs">{result?.rerankModel ?? 'rerank-v3.5'}</code>, e mantenho a chave longe
              do navegador.
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Saída</p>
            <p>Todos reordenados, com a nota de cada um. Os {topN} primeiros vão para o prompt; os outros são descartados.</p>
          </div>
        </div>
      </StageSection>

      <StageSection
        step="5.2"
        title="Antes e depois do reranking"
        description={result ? <>Pergunta: “{result.query}” · perfil {result.accessProfile} · {dateTime(result.createdAt)}</> : restoring ? 'Abrindo a última busca gravada…' : 'Faça uma busca na etapa Busca híbrida ou abra uma consulta do histórico.'}
        aside={
          <div className="flex shrink-0 items-center gap-2">
            <label htmlFor="rerank-topn" className="text-2xs text-slate-600">
              Mandar para o prompt
            </label>
            <select
              id="rerank-topn"
              value={topN}
              onChange={(e) => onChangeTopN(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {[3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  os {n} melhores
                </option>
              ))}
            </select>
            {result && (
              <button
                type="button"
                onClick={onSearchAgain}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" />
                Buscar de novo
              </button>
            )}
          </div>
        }
      >
        {!result ? null : after.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-2xs text-slate-500">
            A busca híbrida não trouxe candidatos para esta pergunta.
          </p>
        ) : (
          <>
            {story && (
              <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">{story}</p>
            )}
            {after.length < before.length && (
              <p className="mb-3 text-2xs text-slate-500">
                Esta consulta foi gravada quando o registro guardava só os {after.length} trechos mantidos; os outros não têm
                a posição depois do reranking.
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto_1fr]">
              <div className="min-w-0">
                <p className="mb-1.5 text-2xs font-semibold text-slate-700">Chegaram da busca híbrida (ordem da fusão)</p>
                <ol className="space-y-0.5">
                  {beforeShown.map((hit, i) => (
                    <React.Fragment key={hit.chunkId}>
                      {i > 0 && hit.fusedRank - beforeShown[i - 1].fusedRank > 1 && (
                        <li className="px-2 text-center text-3xs text-slate-500">⋯</li>
                      )}
                      {row(
                        hit,
                        hit.chunkId,
                        <>
                          <span className="w-6 shrink-0 text-right font-mono font-semibold text-slate-400">{hit.fusedRank}º</span>
                          <span className="shrink-0 font-mono font-semibold text-slate-800">{label(hit)}</span>
                          <span className="min-w-0 flex-1 truncate text-slate-600">{hit.sectionHeading}</span>
                          <span className="shrink-0 font-mono tabular-nums text-slate-500">{hit.rrfScore.toFixed(4)}</span>
                        </>,
                        false
                      )}
                    </React.Fragment>
                  ))}
                </ol>
              </div>
              <div className="hidden items-center lg:flex" aria-hidden="true">
                <ArrowRight className="h-5 w-5 text-slate-300" />
              </div>
              <div className="min-w-0">
                <p className="mb-1.5 text-2xs font-semibold text-slate-700">Depois do reranking (nota da Cohere)</p>
                <ol className="space-y-0.5">
                  {afterShown.map((item, i) => {
                    const hit = byId.get(item.chunkId)!;
                    return (
                      <React.Fragment key={item.chunkId}>
                        {i === topN && (
                          <li className="flex items-center gap-2 py-1 text-3xs font-medium uppercase tracking-wide text-slate-400">
                            <span className="h-px flex-1 bg-slate-200" />
                            daqui para baixo fica fora do prompt
                            <span className="h-px flex-1 bg-slate-200" />
                          </li>
                        )}
                        {row(
                          hit,
                          item.chunkId,
                          <>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-3xs font-semibold ${
                                i < topN ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {item.rank}
                            </span>
                            <span className="shrink-0 font-mono font-semibold text-slate-800">{label(hit)}</span>
                            <span className="min-w-0 flex-1 truncate text-slate-600">{hit.sectionHeading}</span>
                            <Movement from={item.previousRank} to={item.rank} />
                            <span className="hidden h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-slate-100 xl:block">
                              <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${item.score * 100}%` }} />
                            </span>
                            <span className="w-10 shrink-0 text-right font-mono tabular-nums text-slate-800">{item.score.toFixed(3)}</span>
                          </>,
                          i >= topN
                        )}
                      </React.Fragment>
                    );
                  })}
                </ol>
              </div>
            </div>
            {before.length > SHORT_LIST && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                aria-expanded={showAll}
                className="mt-3 text-2xs font-medium text-blue-700 hover:text-blue-900"
              >
                {showAll ? `Mostrar só os ${SHORT_LIST} primeiros` : `Ver os ${before.length} candidatos`}
              </button>
            )}
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-3xs text-slate-500">
              <span>Passe o mouse num trecho para achá-lo nas duas listas. A seta mostra quantas posições ele subiu ou desceu.</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Timer className="h-3 w-3" />
                rerank {result.timingsMs.rerank} ms · total {result.timingsMs.total} ms
              </span>
            </p>
            <div className="mt-3">
              <SqlSnippet title="Ver o antes e depois direto no banco (rag.queries.reranked)" sql={rerankSql(result.queryId)} />
            </div>
          </>
        )}
      </StageSection>

      {result && kept.length > 0 && (
        <StageSection
          step="5.3"
          title={`Os ${kept.length} trechos que vão para o prompt`}
          description="É este texto, com a fonte de cada trecho, que o modelo recebe como contexto para responder. No chat, também descarto trecho com nota abaixo de 0,1: é o guardrail de relevância."
        >
          <ol className="space-y-2">
            {kept.map((item) => {
              const hit = byId.get(item.chunkId)!;
              return (
                <li key={item.chunkId} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2 text-2xs">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 font-mono text-2xs font-semibold text-white">
                      {item.rank}
                    </span>
                    <span className="font-mono font-semibold text-slate-800">{label(hit)}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-700">
                      {hit.sectionHeading} <span className="font-normal text-slate-400">· {hit.documentTitle}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-800">{item.score.toFixed(3)}</span>
                  </div>
                  <p className="mt-1.5 text-2xs leading-relaxed text-slate-600">{excerpt(hit.content)}</p>
                </li>
              );
            })}
          </ol>
        </StageSection>
      )}
    </div>
  );
};
