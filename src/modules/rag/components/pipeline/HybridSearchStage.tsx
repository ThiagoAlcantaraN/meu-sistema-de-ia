import React from 'react';
import { Lock, Search } from 'lucide-react';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile, DocumentChunk, DocumentRecord } from '../../../../shared/types/domain';
import { RRF_K, type HybridSearchResult } from '../../engine/hybridSearch';
import { StageSection } from './StageSection';

interface HybridSearchStageProps {
  activeDocument: DocumentRecord;
  query: string;
  onChangeQuery: (query: string) => void;
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
  result: HybridSearchResult;
}

const label = (chunk: DocumentChunk) => `#${String(chunk.index + 1).padStart(2, '0')}`;

const excerpt = (chunk: DocumentChunk, size = 150) => {
  const text = chunk.content.replace(/^#+\s+.*$/m, '').replace(/\s+/g, ' ').trim();
  return text.length > size ? `${text.slice(0, size)}…` : text;
};

const ScoreBar: React.FC<{ value: number; max: number; color: string }> = ({ value, max, color }) => (
  <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-slate-100">
    <span className={`block h-full rounded-full ${color}`} style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
  </span>
);

const EmptyResult: React.FC<{ text: string }> = ({ text }) => (
  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">{text}</p>
);

/**
 * Etapa 3 da pipeline: busca híbrida. A mesma pergunta passa pela busca
 * lexical (BM25) e pela busca por embeddings, e as duas listas são fundidas.
 */
export const HybridSearchStage: React.FC<HybridSearchStageProps> = ({
  activeDocument,
  query,
  onChangeQuery,
  userProfile,
  onChangeUserProfile,
  result,
}) => {
  const hasQuery = result.queryTerms.length > 0;
  const lexicalMax = result.lexical[0]?.score ?? 0;
  const vectorMax = result.vector[0]?.score ?? 0;
  const fusedMax = result.fused[0]?.score ?? 0;

  return (
    <div className="space-y-5">
      {/* 3.1 Pergunta */}
      <StageSection
        step="3.1"
        title="Pergunta e pré-filtro de acesso"
        description="A busca começa pela pergunta. Antes de procurar qualquer coisa, os chunks que o perfil não pode ler são retirados: um trecho sem permissão nunca entra na busca, nem no prompt."
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px]">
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
        </div>
        {activeDocument.suggestedQuestions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {activeDocument.suggestedQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChangeQuery(q)}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                  q === query ? 'border-blue-500 bg-blue-50 text-blue-800' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
          <span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">{result.searchable}</span> chunks pesquisáveis
          </span>
          {result.blockedByRbac > 0 && (
            <span className="inline-flex items-center gap-1 text-rose-700">
              <Lock className="h-3 w-3" />
              <span className="font-mono font-semibold tabular-nums">{result.blockedByRbac}</span> fora da busca pelo perfil
            </span>
          )}
          {hasQuery && (
            <span>
              Termos:{' '}
              {result.queryTerms.map((t) => (
                <code key={t} className="mr-1 rounded bg-slate-100 px-1 font-mono text-[10px] text-slate-700">
                  {t}
                </code>
              ))}
            </span>
          )}
        </div>
      </StageSection>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* 3.2 Lexical */}
        <StageSection
          step="3.2"
          title="Busca lexical por palavras (BM25)"
          description="Procura as palavras exatas da pergunta. Valoriza termos raros no documento e desconta chunks longos. É imbatível para siglas, códigos, nomes e números (LGPD, KMS, 120 req/min), mas não entende sinônimos."
        >
          {!hasQuery ? (
            <EmptyResult text="Digite uma pergunta para buscar." />
          ) : result.lexical.length === 0 ? (
            <EmptyResult text="Nenhuma palavra da pergunta aparece nos chunks permitidos." />
          ) : (
            <ol className="space-y-2">
              {result.lexical.map((hit) => (
                <li key={hit.chunk.id} className="rounded-lg border border-slate-200 p-2.5">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-slate-400">{hit.rank}º</span>
                    <span className="font-mono font-semibold text-slate-800">{label(hit.chunk)}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-600">{hit.chunk.metadata.sectionHeading}</span>
                    <ScoreBar value={hit.score} max={lexicalMax} color="bg-violet-500" />
                    <span className="w-10 text-right font-mono tabular-nums text-slate-700">{hit.score.toFixed(2)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {hit.matchedTerms.map((t) => (
                      <code key={t} className="rounded bg-violet-50 px-1 font-mono text-[10px] text-violet-800">
                        {t}
                      </code>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </StageSection>

        {/* 3.3 Embeddings */}
        <StageSection
          step="3.3"
          title="Busca por embeddings"
          description="A pergunta vira um vetor, com o mesmo embedding dos chunks, e a busca traz os chunks cujo vetor está mais perto (similaridade de cosseno). Acha trechos parecidos mesmo sem as palavras exatas, mas pode deixar passar um código ou sigla específicos."
        >
          {!hasQuery ? (
            <EmptyResult text="Digite uma pergunta para buscar." />
          ) : result.vector.length === 0 ? (
            <EmptyResult text="Nenhum chunk com similaridade positiva." />
          ) : (
            <ol className="space-y-2">
              {result.vector.map((hit) => (
                <li key={hit.chunk.id} className="rounded-lg border border-slate-200 p-2.5">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-slate-400">{hit.rank}º</span>
                    <span className="font-mono font-semibold text-slate-800">{label(hit.chunk)}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-600">{hit.chunk.metadata.sectionHeading}</span>
                    <ScoreBar value={hit.score} max={vectorMax} color="bg-sky-500" />
                    <span className="w-10 text-right font-mono tabular-nums text-slate-700">{hit.score.toFixed(2)}</span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-[10px] text-slate-500">{excerpt(hit.chunk, 110)}</p>
                </li>
              ))}
            </ol>
          )}
        </StageSection>
      </div>

      {/* 3.4 Fusão */}
      <StageSection
        step="3.4"
        title="Fusão das duas buscas (Reciprocal Rank Fusion)"
        description={`As notas do BM25 e do cosseno estão em escalas diferentes, então a fusão usa só a posição: cada chunk soma 1 / (${RRF_K} + posição) em cada lista em que aparece. Quem vai bem nas duas sobe. Esta lista é a dos candidatos que seguem para o reranking.`}
      >
        {result.fused.length === 0 ? (
          <EmptyResult text="Sem candidatos para fundir." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[11px]">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-1.5 pr-2 font-medium">Posição</th>
                  <th className="py-1.5 pr-2 font-medium">Chunk</th>
                  <th className="py-1.5 pr-2 font-medium">Lexical</th>
                  <th className="py-1.5 pr-2 font-medium">Embeddings</th>
                  <th className="py-1.5 font-medium">Nota RRF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.fused.map((hit) => (
                  <tr key={hit.chunk.id}>
                    <td className="py-1.5 pr-2 font-mono font-semibold text-slate-900">{hit.rank}º</td>
                    <td className="max-w-[18rem] py-1.5 pr-2">
                      <span className="font-mono font-semibold text-slate-800">{label(hit.chunk)}</span>{' '}
                      <span className="text-slate-600">{hit.chunk.metadata.sectionHeading}</span>
                    </td>
                    <td className="py-1.5 pr-2 font-mono tabular-nums text-violet-700">{hit.lexicalRank ? `${hit.lexicalRank}º` : '—'}</td>
                    <td className="py-1.5 pr-2 font-mono tabular-nums text-sky-700">{hit.vectorRank ? `${hit.vectorRank}º` : '—'}</td>
                    <td className="py-1.5">
                      <span className="flex items-center gap-2">
                        <ScoreBar value={hit.score} max={fusedMax} color="bg-blue-600" />
                        <span className="font-mono tabular-nums text-slate-700">{hit.score.toFixed(4)}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </StageSection>
    </div>
  );
};
