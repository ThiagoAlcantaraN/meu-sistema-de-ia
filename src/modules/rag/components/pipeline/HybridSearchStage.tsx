import React, { useState } from 'react';
import { ChevronDown, ChevronRight, History, Lock, Search, Timer } from 'lucide-react';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile } from '../../../../shared/types/domain';
import type { DocumentDetail, QuerySource, QuerySummary, SearchHit, SearchResult } from '../../api/ragApi';
import { SqlSnippet } from './SqlSnippet';
import { StageSection } from './StageSection';

interface HybridSearchStageProps {
  ready: boolean;
  busy: boolean;
  activeDocument: DocumentDetail | null;
  query: string;
  onChangeQuery: (query: string) => void;
  searchAll: boolean;
  onChangeSearchAll: (value: boolean) => void;
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
  onSearch: () => void;
  result: SearchResult | null;
  sql: string;
  history: QuerySummary[];
  onOpenQuery: (id: string) => void;
}

export const SOURCE_LABELS: Record<QuerySource, string> = { pipeline: 'Pipeline', chat: 'Chat', guardrails: 'Guardrails' };

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const shortDateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

const recordSql = (id: string) => `-- A consulta: quando, quem (perfil) e o quê
SELECT created_at, source, access_profile, query
  FROM rag.queries
 WHERE id = '${id}';

-- Os candidatos que a busca híbrida achou, na ordem da fusão (RRF)
SELECT f.rank, d.title AS documento, c.chunk_index + 1 AS chunk, c.section_heading,
       round(f.score::numeric, 4) AS nota_rrf
  FROM rag.queries q
 CROSS JOIN jsonb_to_recordset(q.fused) AS f("chunkId" uuid, rank int, score float8)
  JOIN rag.chunks c ON c.id = f."chunkId"
  JOIN rag.documents d ON d.id = c.document_id
 WHERE q.id = '${id}'
 ORDER BY f.rank;`;

const label = (hit: SearchHit) => `#${String(hit.chunkIndex + 1).padStart(2, '0')}`;

const excerpt = (text: string, size = 110) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > size ? `${clean.slice(0, size)}…` : clean;
};

const ScoreBar: React.FC<{ value: number; max: number; color: string }> = ({ value, max, color }) => (
  <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-slate-100">
    <span className={`block h-full rounded-full ${color}`} style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
  </span>
);

const Empty: React.FC<{ text: string }> = ({ text }) => (
  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">{text}</p>
);

/** Lista de uma das buscas (lexical ou semântica), na ordem daquela busca. */
const RankedList: React.FC<{ hits: SearchHit[]; kind: 'lexical' | 'semantic'; color: string; emptyText: string }> = ({
  hits,
  kind,
  color,
  emptyText,
}) => {
  const ranked = hits.filter((h) => h[kind]).sort((a, b) => a[kind]!.rank - b[kind]!.rank).slice(0, 8);
  if (ranked.length === 0) return <Empty text={emptyText} />;
  const max = ranked[0][kind]!.score;
  return (
    <ol className="space-y-2">
      {ranked.map((hit) => (
        <li key={hit.chunkId} className="rounded-lg border border-slate-200 p-2.5">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="font-mono font-semibold text-slate-400">{hit[kind]!.rank}º</span>
            <span className="font-mono font-semibold text-slate-800">{label(hit)}</span>
            <span className="min-w-0 flex-1 truncate text-slate-600">{hit.sectionHeading}</span>
            <ScoreBar value={hit[kind]!.score} max={max} color={color} />
            <span className="w-12 text-right font-mono tabular-nums text-slate-700">{hit[kind]!.score.toFixed(3)}</span>
          </div>
          <p className="mt-1 line-clamp-1 text-[10px] text-slate-500">{excerpt(hit.content)}</p>
        </li>
      ))}
    </ol>
  );
};

/**
 * Etapa 3 da pipeline: busca híbrida no Postgres. Uma única consulta SQL faz a
 * busca por palavras (full-text) e a busca por embeddings (pgvector), já com o
 * filtro de acesso, e funde as duas listas por Reciprocal Rank Fusion.
 */
export const HybridSearchStage: React.FC<HybridSearchStageProps> = ({
  ready,
  busy,
  activeDocument,
  query,
  onChangeQuery,
  searchAll,
  onChangeSearchAll,
  userProfile,
  onChangeUserProfile,
  onSearch,
  result,
  sql,
  history,
  onOpenQuery,
}) => {
  const [showSql, setShowSql] = useState(false);
  const canSearch = ready && !busy && query.trim().length > 0 && (searchAll || !!activeDocument);
  const fusedMax = result?.hits[0]?.rrfScore ?? 0;

  return (
    <div className="space-y-5">
      {/* 3.1 Pergunta */}
      <StageSection
        step="3.1"
        title="Pergunta e filtro de acesso"
        description="A pergunta vira duas coisas: termos para a busca por palavras e um embedding (Cohere, input_type search_query) para a busca por significado. O filtro de acesso entra no próprio SQL: um chunk que o perfil não pode ler nunca é candidato, nem chega ao prompt."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSearch) onSearch();
          }}
          className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px_auto]"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              aria-label="Pergunta"
              value={query}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder="Pergunte algo sobre o documento..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <select
            aria-label="Perfil de acesso de quem pergunta"
            value={userProfile}
            onChange={(e) => onChangeUserProfile(e.target.value as AccessProfile)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {ACCESS_PROFILES.map((p) => (
              <option key={p} value={p}>
                Perfil: {p}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!canSearch}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
          >
            Buscar
          </button>
        </form>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <label className="inline-flex items-center gap-1.5">
            <input type="radio" checked={!searchAll} onChange={() => onChangeSearchAll(false)} />
            Só no documento selecionado{activeDocument ? ` (${activeDocument.file_name})` : ''}
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="radio" checked={searchAll} onChange={() => onChangeSearchAll(true)} />
            Em todos os marcados para consulta
          </label>
        </div>

        {result && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
            <span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">{result.searchable}</span> chunks
              pesquisáveis
            </span>
            {!!result.blockedByAccess && (
              <span className="inline-flex items-center gap-1 text-rose-700">
                <Lock className="h-3 w-3" />
                <span className="font-mono font-semibold tabular-nums">{result.blockedByAccess}</span> fora da busca pelo
                perfil
              </span>
            )}
            <span>
              tsquery: <code className="rounded bg-slate-100 px-1 font-mono text-[10px] text-slate-700">{result.tsquery || '(vazia)'}</code>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
              <Timer className="h-3 w-3" />
              embedding {result.timingsMs.embedding} ms · SQL {result.timingsMs.hybridSql} ms
            </span>
          </div>
        )}
      </StageSection>

      <StageSection
        step="3.2"
        title="Registro da consulta"
        description="Toda busca vira uma linha em rag.queries: quando foi, o perfil de quem perguntou, a pergunta e a lista de cada etapa (palavras, embeddings, fusão e reranking). Abra uma consulta antiga para rever o que aconteceu com ela."
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr]">
          <div className="min-w-0 space-y-3">
            {result ? (
              <>
                <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3 text-[11px] leading-relaxed text-slate-700">
                  <p>
                    Em <strong className="font-semibold text-slate-900">{dateTime(result.createdAt)}</strong>, um usuário com o
                    perfil <strong className="font-semibold text-slate-900">{result.accessProfile}</strong> perguntou
                    {result.source && result.source !== 'pipeline' && <> (pelo {SOURCE_LABELS[result.source]})</>}:
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-900">“{result.query}”</p>
                  <p className="mt-1.5">
                    A busca híbrida achou{' '}
                    <strong className="font-semibold text-slate-900">{Math.min(10, result.hits.length)} candidatos</strong>, que
                    estão na tabela 3.5 e seguem para a peneira do reranking.
                  </p>
                </div>
                <SqlSnippet title="Ver esta consulta direto no banco (tabela rag.queries)" sql={recordSql(result.queryId)} />
              </>
            ) : (
              <Empty text="Faça uma pergunta acima ou abra uma consulta do histórico." />
            )}
          </div>
          <div className="min-w-0">
            <p className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
              <History className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Últimas consultas gravadas
            </p>
            {history.length === 0 ? (
              <p className="text-[11px] text-slate-500">Nenhuma consulta ainda.</p>
            ) : (
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                {history.map((q) => (
                  <li key={q.id}>
                    <button
                      type="button"
                      onClick={() => onOpenQuery(q.id)}
                      aria-current={result?.queryId === q.id ? 'true' : undefined}
                      className={`w-full px-3 py-2 text-left text-[11px] hover:bg-slate-50 ${result?.queryId === q.id ? 'bg-blue-50' : ''}`}
                    >
                      <span className="block truncate text-slate-900">{q.query}</span>
                      <span className="text-[10px] text-slate-500">
                        {shortDateTime(q.createdAt)} · {q.accessProfile} · {q.source ? `${SOURCE_LABELS[q.source]} · ` : ''}
                        {q.candidates} candidatos
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </StageSection>

      {!result ? null : (
        <>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <StageSection
              step="3.3"
              title="Busca lexical por palavras"
              description="Full-text search do Postgres em português: tira acentos, reduz as palavras ao radical (prazo, prazos → praz) e ranqueia com ts_rank_cd, que valoriza termos que aparecem mais e mais próximos. Imbatível para siglas, códigos e números (LGPD, KMS, 120 req/min), mas não entende sinônimos."
            >
              <RankedList
                hits={result.hits}
                kind="lexical"
                color="bg-violet-500"
                emptyText="Nenhum termo da pergunta aparece nos chunks permitidos."
              />
            </StageSection>

            <StageSection
              step="3.4"
              title="Busca por embeddings"
              description="O embedding da pergunta é comparado com o de cada chunk pela distância de cosseno do pgvector (operador <=>, índice HNSW). Acha trechos com o mesmo significado mesmo sem as mesmas palavras, mas pode deixar passar um código ou sigla específicos."
            >
              <RankedList hits={result.hits} kind="semantic" color="bg-sky-500" emptyText="Nenhum chunk permitido para buscar." />
            </StageSection>
          </div>

          <StageSection
            step="3.5"
            title="Fusão das duas buscas (Reciprocal Rank Fusion)"
            description="As notas das duas buscas estão em escalas diferentes, então a fusão usa só a posição: cada chunk soma 1 / (60 + posição) em cada lista em que aparece. Quem vai bem nas duas sobe. Os 10 primeiros seguem para o reranking."
            aside={
              <button
                type="button"
                onClick={() => setShowSql((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-900"
              >
                {showSql ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                Ver o SQL da busca híbrida
              </button>
            }
          >
            {showSql && (
              <pre className="mb-4 overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-[10px] leading-relaxed text-slate-100">
                {sql}
              </pre>
            )}
            {result.hits.length === 0 ? (
              <Empty text="Sem candidatos para fundir." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[11px]">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-1.5 pr-2 font-medium">Posição</th>
                      <th className="py-1.5 pr-2 font-medium">Chunk</th>
                      <th className="py-1.5 pr-2 font-medium">Palavras</th>
                      <th className="py-1.5 pr-2 font-medium">Embeddings</th>
                      <th className="py-1.5 font-medium">Nota RRF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.hits.slice(0, 10).map((hit) => (
                      <tr key={hit.chunkId}>
                        <td className="py-1.5 pr-2 font-mono font-semibold text-slate-900">{hit.fusedRank}º</td>
                        <td className="max-w-[18rem] py-1.5 pr-2">
                          <span className="font-mono font-semibold text-slate-800">{label(hit)}</span>{' '}
                          <span className="text-slate-600">{hit.sectionHeading}</span>
                          <span className="block truncate text-[10px] text-slate-400">{hit.documentTitle}</span>
                        </td>
                        <td className="py-1.5 pr-2 font-mono tabular-nums text-violet-700">{hit.lexical ? `${hit.lexical.rank}º` : '—'}</td>
                        <td className="py-1.5 pr-2 font-mono tabular-nums text-sky-700">{hit.semantic ? `${hit.semantic.rank}º` : '—'}</td>
                        <td className="py-1.5">
                          <span className="flex items-center gap-2">
                            <ScoreBar value={hit.rrfScore} max={fusedMax} color="bg-blue-600" />
                            <span className="font-mono tabular-nums text-slate-700">{hit.rrfScore.toFixed(4)}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </StageSection>
        </>
      )}
    </div>
  );
};
