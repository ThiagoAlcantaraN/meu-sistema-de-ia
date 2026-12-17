import React from 'react';
import { ArrowDown, ArrowUp, Minus, RefreshCw, Timer } from 'lucide-react';
import type { SearchResult } from '../../api/ragApi';
import { StageSection } from './StageSection';

interface RerankingStageProps {
  result: SearchResult | null;
  topN: number;
  onChangeTopN: (n: number) => void;
  onSearchAgain: () => void;
  busy: boolean;
}

const excerpt = (text: string, size = 240) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > size ? `${clean.slice(0, size)}…` : clean;
};

const Movement: React.FC<{ from: number; to: number }> = ({ from, to }) => {
  if (from === to)
    return (
      <span className="inline-flex items-center text-slate-400" title="Mesma posição da busca híbrida">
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
 * Etapa 4 da pipeline: o Cohere Rerank reavalia os candidatos da busca híbrida
 * lendo a pergunta e cada trecho juntos, e só os melhores seguem para o prompt.
 */
export const RerankingStage: React.FC<RerankingStageProps> = ({ result, topN, onChangeTopN, onSearchAgain, busy }) => {
  const byId = new Map(result?.hits.map((h) => [h.chunkId, h]) ?? []);

  return (
    <div className="space-y-5">
      <StageSection
        step="4.1"
        title="Reranking com Cohere"
        description="A busca híbrida é rápida porque compara índices já calculados, mas olha a pergunta e o trecho separadamente. O reranker é um cross-encoder: lê a pergunta e cada candidato juntos e dá uma nota de relevância bem mais precisa. Por ser mais caro, roda só sobre os 10 primeiros da fusão, e só os melhores viram contexto do modelo."
      >
        <div className="grid grid-cols-1 gap-3 text-[11px] leading-relaxed text-slate-600 md:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Entrada</p>
            <p>A pergunta e os 10 primeiros candidatos da fusão (RRF).</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Cohere Rerank</p>
            <p>
              <code className="font-mono text-[10px]">POST /v2/rerank</code> chamado pelo servidor, modelo{' '}
              <code className="font-mono text-[10px]">{result?.rerankModel ?? 'rerank-v3.5'}</code>. A chave nunca chega ao
              navegador.
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-800">Saída</p>
            <p>Os melhores trechos com nota de 0 a 1, gravados com a busca em rag.queries.</p>
          </div>
        </div>
      </StageSection>

      <StageSection
        step="4.2"
        title="Resultado do reranking"
        description={result ? <>Pergunta: “{result.query}” · perfil {result.accessProfile}</> : 'Faça uma busca na etapa Busca híbrida.'}
        aside={
          <div className="flex shrink-0 items-center gap-2">
            <label htmlFor="rerank-topn" className="text-[11px] text-slate-600">
              Manter
            </label>
            <select
              id="rerank-topn"
              value={topN}
              onChange={(e) => onChangeTopN(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {[3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} melhores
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
        {!result ? null : result.reranked.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">
            A busca híbrida não trouxe candidatos para esta pergunta.
          </p>
        ) : (
          <>
            <ol className="space-y-2">
              {result.reranked.map((item) => {
                const hit = byId.get(item.chunkId);
                if (!hit) return null;
                return (
                  <li key={item.chunkId} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold text-white">
                        {item.rank}
                      </span>
                      <span className="font-mono font-semibold text-slate-800">#{String(hit.chunkIndex + 1).padStart(2, '0')}</span>
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{hit.sectionHeading}</span>
                      <Movement from={item.previousRank} to={item.rank} />
                      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                        <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${item.score * 100}%` }} />
                      </span>
                      <span className="w-12 text-right font-mono tabular-nums text-slate-800">{item.score.toFixed(3)}</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{excerpt(hit.content)}</p>
                  </li>
                );
              })}
            </ol>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
              <span>A seta mostra quanto o chunk subiu ou desceu em relação à fusão.</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Timer className="h-3 w-3" />
                rerank {result.timingsMs.rerank} ms · total {result.timingsMs.total} ms
              </span>
              <span className="font-mono">rag.queries.id = {result.queryId}</span>
            </p>
          </>
        )}
      </StageSection>
    </div>
  );
};
