import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, SlidersHorizontal } from 'lucide-react';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile, DocumentChunk, DocumentRecord, PipelineConfig } from '../../../../shared/types/domain';
import type { ParseFormat } from '../../engine/documentParser';

interface ChunkingStageProps {
  activeDocument: DocumentRecord;
  chunks: DocumentChunk[];
  pipelineConfig: PipelineConfig;
  parseFormat: ParseFormat;
  onUpdateConfig: (next: PipelineConfig) => void;
}

/**
 * Etapa 2 da pipeline: dividir o documento em chunks com sobreposição e
 * inspecionar cada trecho (tamanho, tokens, overlap e perfil de acesso).
 */
export const ChunkingStage: React.FC<ChunkingStageProps> = ({
  activeDocument,
  chunks,
  pipelineConfig,
  parseFormat,
  onUpdateConfig,
}) => {
  const [chunkSearch, setChunkSearch] = useState('');
  const [profileFilter, setProfileFilter] = useState<AccessProfile | 'Todos'>('Todos');
  const [expandedMetadataId, setExpandedMetadataId] = useState<string | null>(null);

  const filteredChunks = useMemo(() => {
    const q = chunkSearch.trim().toLowerCase();
    return chunks.filter((chunk) => {
      if (profileFilter !== 'Todos' && chunk.metadata.accessProfile !== profileFilter) return false;
      if (!q) return true;
      return (
        chunk.content.toLowerCase().includes(q) ||
        chunk.metadata.sectionHeading.toLowerCase().includes(q) ||
        chunk.id.toLowerCase().includes(q)
      );
    });
  }, [chunks, chunkSearch, profileFilter]);

  const metrics = useMemo(() => {
    if (chunks.length === 0) return { avgChars: 0, avgTokens: 0 };
    return {
      avgChars: Math.round(chunks.reduce((acc, c) => acc + c.sizeChars, 0) / chunks.length),
      avgTokens: Math.round(chunks.reduce((acc, c) => acc + c.metadata.estimatedTokens, 0) / chunks.length),
    };
  }, [chunks]);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold text-blue-700">2</p>
            <h2 className="text-sm font-semibold text-slate-900">Chunking</h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-500">
              O documento do parse ({parseFormat === 'json' ? 'seções do JSON' : 'seções do Markdown'}) é dividido em trechos
              menores, que são o que a busca encontra e o que vai para o prompt. Cada seção vira um ou mais chunks, e a
              sobreposição repete o fim do trecho anterior para não cortar uma ideia no meio.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums text-slate-500">
            <span className="max-w-[16rem] truncate text-slate-700">{activeDocument.fileName}</span>
            <span aria-hidden="true">·</span>
            <span>{chunks.length} chunks</span>
            <span aria-hidden="true">·</span>
            <span>média {metrics.avgChars} chars</span>
            <span aria-hidden="true">·</span>
            <span>~{metrics.avgTokens} tokens/chunk</span>
          </div>
        </header>

        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-3">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                Tamanho do Chunk
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {pipelineConfig.chunkSize} chars
              </span>
            </div>
            <input
              type="range"
              min={300}
              max={1200}
              step={50}
              value={pipelineConfig.chunkSize}
              onChange={(e) =>
                onUpdateConfig({
                  ...pipelineConfig,
                  chunkSize: Number(e.target.value),
                })
              }
              className="w-full accent-slate-900 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Overlap (Sobreposição)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {pipelineConfig.chunkOverlap} chars
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={250}
              step={25}
              value={pipelineConfig.chunkOverlap}
              onChange={(e) =>
                onUpdateConfig({
                  ...pipelineConfig,
                  chunkOverlap: Number(e.target.value),
                })
              }
              className="w-full accent-slate-900 cursor-pointer"
            />
          </div>

          <div>
            <label
              htmlFor="pipeline-default-profile"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Classificação RBAC Padrão (fallback)
            </label>
            <select
              id="pipeline-default-profile"
              value={pipelineConfig.defaultAccessProfile}
              onChange={(e) =>
                onUpdateConfig({
                  ...pipelineConfig,
                  defaultAccessProfile: e.target.value as AccessProfile,
                })
              }
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {ACCESS_PROFILES.map((profile) => (
                <option key={profile} value={profile}>
                  {profile}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 bg-slate-50/70 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Chunks Indexados ({filteredChunks.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Um ou mais chunks por seção, com o overlap destacado e o perfil de acesso de cada trecho.
                </p>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={chunkSearch}
                  onChange={(e) => setChunkSearch(e.target.value)}
                  placeholder="Filtrar texto ou seção..."
                  className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Filtro segmentado por perfil RBAC */}
            <div className="flex flex-wrap items-center gap-1">
              {(['Todos', ...ACCESS_PROFILES] as const).map((profile) => {
                const active = profileFilter === profile;
                return (
                  <button
                    key={profile}
                    type="button"
                    onClick={() => setProfileFilter(profile)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {profile}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-slate-200 max-h-[640px] overflow-y-auto">
            {filteredChunks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Nenhum chunk encontrado para os filtros aplicados.
              </div>
            ) : (
              filteredChunks.map((chunk) => {
                const isMetaOpen = expandedMetadataId === chunk.id;
                const coreText = chunk.overlapPrefix
                  ? chunk.content.slice(chunk.overlapPrefix.length).trimStart()
                  : chunk.content;

                return (
                  <article key={chunk.id} className="p-4 space-y-2.5 hover:bg-slate-50/50 transition-colors">
                    {/* Metadados sem pílulas — texto limpo com separadores tipográficos */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-600">
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          #{String(chunk.index + 1).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-800">
                          {chunk.metadata.sectionHeading}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-blue-700">
                          {chunk.metadata.accessProfile}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500">
                        <span>{chunk.sizeChars} chars</span>
                        <span aria-hidden="true">·</span>
                        <span>~{chunk.metadata.estimatedTokens} tok</span>
                        <span aria-hidden="true">·</span>
                        <span>overlap {chunk.metadata.overlapChars}</span>
                      </div>
                    </div>

                    {/* Conteúdo do chunk destacando visualmente o trecho herdado por overlap */}
                    <div className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap font-sans">
                      {chunk.overlapPrefix && (
                        <span
                          title="Trecho herdado por overlap do chunk anterior"
                          className="bg-amber-50 text-amber-900 px-1 py-0.5 rounded-xs border-b border-amber-200 mr-1"
                        >
                          {chunk.overlapPrefix}
                        </span>
                      )}
                      <span>{coreText}</span>
                    </div>

                    {/* Botão discreto para inspecionar JSON completo de metadados */}
                    <div className="pt-1 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMetadataId(isMetaOpen ? null : chunk.id)
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                      >
                        {isMetaOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        Metadados e limites do índice
                      </button>

                      {chunk.overlapPrefix && (
                        <span className="text-[11px] text-amber-700">
                          Destaque em âmbar: overlap herdado
                        </span>
                      )}
                    </div>

                    {isMetaOpen && (
                      <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700">
                        {JSON.stringify(
                          {
                            chunkId: chunk.id,
                            index: chunk.index,
                            ...chunk.metadata,
                          },
                          null,
                          2
                        )}
                      </pre>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
    </div>
  );
};
