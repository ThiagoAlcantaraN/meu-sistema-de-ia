import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Minus, RefreshCw } from 'lucide-react';
import type { DocumentChunk } from '../../../../shared/types/domain';
import type { FusedHit } from '../../engine/hybridSearch';
import { rerankCandidates, type RerankResult } from '../../engine/rerankConnector';
import { StageSection } from './StageSection';

interface RerankingStageProps {
  query: string;
  candidates: FusedHit[];
}

const label = (chunk: DocumentChunk) => `#${String(chunk.index + 1).padStart(2, '0')}`;

const excerpt = (chunk: DocumentChunk, size = 220) => {
  const text = chunk.content.replace(/^#+\s+.*$/m, '').replace(/\s+/g, ' ').trim();
  return text.length > size ? `${text.slice(0, size)}…` : text;
};

const Movement: React.FC<{ from: number; to: number }> = ({ from, to }) => {
  if (from === to)
    return (
      <span className="inline-flex items-center gap-0.5 text-slate-400" title="Mesma posição da busca híbrida">
        <Minus className="h-3 w-3" />
      </span>
    );
  const up = to < from;
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold ${up ? 'text-emerald-600' : 'text-rose-600'}`}
      title={`Era ${from}º na busca híbrida`}
    >
      {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {Math.abs(from - to)}
    </span>
  );
};

/**
 * Etapa 4 da pipeline: reranking. Os candidatos da busca híbrida são
 * reavaliados pelo Cohere Rerank, que lê a pergunta e cada trecho juntos.
 */
export const RerankingStage: React.FC<RerankingStageProps> = ({ query, candidates }) => {
  const [topN, setTopN] = useState(4);
  const [result, setResult] = useState<RerankResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [runId, setRunId] = useState(0);
  const candidateKey = candidates.map((c) => c.chunk.id).join(',');

  useEffect(() => {
    if (!query.trim() || candidates.length === 0) {
      setResult(null);
      return;
    }
    let active = true;
    setLoading(true);
    // Pequena espera para não chamar a API a cada tecla digitada.
    const timer = setTimeout(() => {
      rerankCandidates(
        query,
        candidates.map((c) => c.chunk),
        Math.min(topN, candidates.length)
      ).then((next) => {
        if (!active) return;
        setResult(next);
        setLoading(false);
      });
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, candidateKey, topN, runId]);

  return (
    <div className="space-y-5">
      <StageSection
        step="4.1"
        title="Reranking com Cohere"
        description="A busca híbrida é rápida porque compara vetores e palavras já calculados, mas olha pergunta e trecho separadamente. O reranker (um cross-encoder, aqui o Cohere Rerank) lê a pergunta e cada candidato juntos e dá uma nota de relevância bem mais precisa. Por ser mais caro, roda só sobre os poucos candidatos da fusão, e só os melhores seguem para o prompt."
      >
        <div className="grid grid-cols-1 gap-3 text-[11px] leading-relaxed text-slate-600 md:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Entrada</p>
            <p>
              Pergunta + os <span className="font-mono font-semibold">{candidates.length}</span> candidatos da fusão (RRF).
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Cohere Rerank</p>
            <p>
              <code className="font-mono text-[10px]">POST /v2/rerank</code> chamado pelo servidor; a chave{' '}
              <code className="font-mono text-[10px]">COHERE_API_KEY</code> nunca chega ao navegador.
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Saída</p>
            <p>Os melhores trechos por nota de relevância (0 a 1), que viram o contexto do modelo.</p>
          </div>
        </div>
      </StageSection>

      <StageSection
        step="4.2"
        title="Resultado do reranking"
        description={query.trim() ? <>Pergunta: “{query.trim()}”</> : 'Defina a pergunta na etapa de Busca híbrida.'}
        aside={
          <div className="flex shrink-0 items-center gap-2">
            <label htmlFor="rerank-topn" className="text-[11px] text-slate-600">
              Manter
            </label>
            <select
              id="rerank-topn"
              value={topN}
              onChange={(e) => setTopN(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {[3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} melhores
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setRunId((n) => n + 1)}
              disabled={loading || candidates.length === 0}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" />
              Rodar de novo
            </button>
          </div>
        }
      >
        {candidates.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">
            Sem candidatos: a busca híbrida não trouxe nenhum chunk para esta pergunta.
          </p>
        ) : loading && !result ? (
          <p className="flex items-center justify-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Reordenando os candidatos…
          </p>
        ) : result ? (
          <div className={loading ? 'opacity-60 transition-opacity' : ''}>
            <div
              className={`mb-3 rounded-lg px-3 py-2 text-[11px] ${
                result.provider === 'cohere' ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'
              }`}
            >
              {result.provider === 'cohere' ? (
                <>
                  Reordenado pelo <span className="font-semibold">Cohere</span> (modelo{' '}
                  <code className="font-mono">{result.model}</code>).
                </>
              ) : (
                <>
                  <span className="font-semibold">Usando o reranker local</span>: {result.notice} Com a chave configurada no
                  servidor, esta etapa chama o Cohere Rerank. O local só imita a ideia, premiando trechos que cobrem os
                  termos da pergunta na mesma ordem.
                </>
              )}
            </div>
            <ol className="space-y-2">
              {result.ranked.map((item) => (
                <li key={item.chunk.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold text-white">
                      {item.rank}
                    </span>
                    <span className="font-mono font-semibold text-slate-800">{label(item.chunk)}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{item.chunk.metadata.sectionHeading}</span>
                    <Movement from={item.previousRank} to={item.rank} />
                    <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                      <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${item.score * 100}%` }} />
                    </span>
                    <span className="w-10 text-right font-mono tabular-nums text-slate-800">{item.score.toFixed(2)}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{excerpt(item.chunk)}</p>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-[10px] text-slate-500">
              A seta mostra quanto o chunk subiu ou desceu em relação à posição na busca híbrida.
            </p>
          </div>
        ) : null}
      </StageSection>
    </div>
  );
};
