import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile, DocumentChunk, DocumentRecord, PipelineConfig } from '../../../../shared/types/domain';
import type { ParseFormat } from '../../engine/documentParser';
import { EMBEDDING_DIMS, cosine, embedText } from '../../engine/hybridSearch';
import { StageSection } from './StageSection';

interface ChunkingStageProps {
  activeDocument: DocumentRecord;
  chunks: DocumentChunk[];
  pipelineConfig: PipelineConfig;
  parseFormat: ParseFormat;
  onUpdateConfig: (next: PipelineConfig) => void;
}

/** Cor de uma posição do vetor: azul para valores positivos, laranja para negativos. */
function cellColor(value: number, max: number) {
  const intensity = Math.min(1, Math.abs(value) / (max || 1));
  if (intensity < 0.04) return 'rgb(241 245 249)';
  return value > 0
    ? `rgba(37, 99, 235, ${0.15 + intensity * 0.85})`
    : `rgba(234, 88, 12, ${0.15 + intensity * 0.85})`;
}

/**
 * Etapa 2 da pipeline: dividir o documento em chunks, com sobreposição
 * (overlap), e gerar o embedding de cada chunk.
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
  const [embeddingChunkId, setEmbeddingChunkId] = useState<string | null>(null);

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
    if (chunks.length === 0) return { avgChars: 0, avgTokens: 0, withOverlap: 0 };
    return {
      avgChars: Math.round(chunks.reduce((acc, c) => acc + c.sizeChars, 0) / chunks.length),
      avgTokens: Math.round(chunks.reduce((acc, c) => acc + c.metadata.estimatedTokens, 0) / chunks.length),
      withOverlap: chunks.filter((c) => c.overlapPrefix).length,
    };
  }, [chunks]);

  // Primeiro par de chunks vizinhos com overlap, para mostrar a emenda.
  const overlapExample = useMemo(() => {
    const index = chunks.findIndex((c, i) => i > 0 && c.overlapPrefix);
    return index > 0 ? { previous: chunks[index - 1], current: chunks[index] } : null;
  }, [chunks]);

  const embeddings = useMemo(() => new Map(chunks.map((c) => [c.id, embedText(c.content)])), [chunks]);
  const embeddingChunk =
    chunks.find((c) => c.id === embeddingChunkId) ?? chunks.find((c) => c.sizeChars > 200) ?? chunks[0];
  const embeddingVector = embeddingChunk ? embeddings.get(embeddingChunk.id)! : [];
  const embeddingMax = Math.max(...embeddingVector.map(Math.abs), 0);
  // Os chunks mais parecidos com o escolhido, pelo cosseno entre os vetores.
  const neighbours = embeddingChunk
    ? chunks
        .filter((c) => c.id !== embeddingChunk.id)
        .map((c) => ({ chunk: c, similarity: cosine(embeddingVector, embeddings.get(c.id)!) }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 3)
    : [];

  const label = (chunk: DocumentChunk) => `#${String(chunk.index + 1).padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-slate-100 px-3 py-2 font-mono text-[11px] tabular-nums text-slate-600">
        <span className="max-w-[18rem] truncate font-semibold text-slate-800">{activeDocument.fileName}</span>
        <span aria-hidden="true">·</span>
        <span>{chunks.length} chunks</span>
        <span aria-hidden="true">·</span>
        <span>média {metrics.avgChars} chars (~{metrics.avgTokens} tokens)</span>
        <span aria-hidden="true">·</span>
        <span>{metrics.withOverlap} com overlap</span>
        <span aria-hidden="true">·</span>
        <span>{EMBEDDING_DIMS} dimensões por embedding</span>
      </div>

      {/* 2.1 Divisão */}
      <StageSection
        step="2.1"
        title="Divisão em chunks"
        description={`As ${parseFormat === 'json' ? 'seções do JSON' : 'seções do Markdown'} são divididas em trechos menores. É o chunk que a busca encontra e que vai para o prompt: pequeno demais perde contexto, grande demais traz ruído e gasta tokens.`}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="chunk-size" className="font-medium text-slate-700">
                Tamanho do chunk
              </label>
              <span className="font-mono font-medium tabular-nums text-slate-900">{pipelineConfig.chunkSize} chars</span>
            </div>
            <input
              id="chunk-size"
              type="range"
              min={300}
              max={1200}
              step={50}
              value={pipelineConfig.chunkSize}
              onChange={(e) => onUpdateConfig({ ...pipelineConfig, chunkSize: Number(e.target.value) })}
              className="w-full cursor-pointer accent-slate-900"
            />
          </div>
          <div>
            <label htmlFor="pipeline-default-profile" className="mb-1.5 block text-xs font-medium text-slate-700">
              Perfil de acesso dos trechos sem marcação
            </label>
            <select
              id="pipeline-default-profile"
              value={pipelineConfig.defaultAccessProfile}
              onChange={(e) => onUpdateConfig({ ...pipelineConfig, defaultAccessProfile: e.target.value as AccessProfile })}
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
      </StageSection>

      {/* 2.2 Overlap */}
      <StageSection
        step="2.2"
        title="Overlap (sobreposição)"
        description="Cada chunk começa repetindo o fim do anterior. Assim uma frase ou cláusula cortada na fronteira aparece inteira em pelo menos um dos dois, e a busca não perde a ideia no meio. O custo é armazenar e processar um pouco de texto repetido; o usual é algo entre 10% e 20% do tamanho do chunk."
      >
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <label htmlFor="chunk-overlap" className="font-medium text-slate-700">
            Overlap
          </label>
          <span className="font-mono font-medium tabular-nums text-slate-900">
            {pipelineConfig.chunkOverlap} chars ·{' '}
            {Math.round((pipelineConfig.chunkOverlap / pipelineConfig.chunkSize) * 100)}% do chunk
          </span>
        </div>
        <input
          id="chunk-overlap"
          type="range"
          min={0}
          max={250}
          step={25}
          value={pipelineConfig.chunkOverlap}
          onChange={(e) => onUpdateConfig({ ...pipelineConfig, chunkOverlap: Number(e.target.value) })}
          className="w-full cursor-pointer accent-amber-600"
        />

        {overlapExample ? (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {[overlapExample.previous, overlapExample.current].map((chunk, i) => {
              const shared = overlapExample.current.overlapPrefix;
              const text = chunk.content;
              return (
                <div key={chunk.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-1.5 font-mono text-[11px] font-semibold text-slate-700">
                    Chunk {label(chunk)} {i === 0 ? '· fim do trecho' : '· começo do trecho'}
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    {i === 0 ? (
                      <>
                        …{text.slice(Math.max(0, text.length - shared.length - 140), text.length - shared.length)}
                        <mark className="rounded-xs bg-amber-100 px-0.5 text-amber-900">{text.slice(text.length - shared.length)}</mark>
                      </>
                    ) : (
                      <>
                        <mark className="rounded-xs bg-amber-100 px-0.5 text-amber-900">{shared}</mark>
                        {text.slice(shared.length, shared.length + 140)}…
                      </>
                    )}
                  </p>
                </div>
              );
            })}
            <p className="text-[11px] text-amber-700 md:col-span-2">
              Em âmbar: o trecho que aparece nos dois chunks ({overlapExample.current.overlapPrefix.length} chars).
            </p>
          </div>
        ) : (
          <p className="mt-3 text-[11px] text-slate-500">
            Com estes parâmetros nenhum chunk herdou texto do anterior (overlap zero ou seções curtas).
          </p>
        )}
      </StageSection>

      {/* 2.3 Embedding */}
      <StageSection
        step="2.3"
        title="Embedding"
        description="Cada chunk vira um vetor de números que representa o seu conteúdo. Textos parecidos geram vetores próximos, e é isso que permite a busca por similaridade na próxima etapa: a pergunta também vira vetor e procuramos os chunks mais perto dela."
      >
        {embeddingChunk && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[auto_1fr]">
            <div>
              <label htmlFor="embedding-chunk" className="mb-1 block text-[11px] font-medium text-slate-700">
                Chunk
              </label>
              <select
                id="embedding-chunk"
                value={embeddingChunk.id}
                onChange={(e) => setEmbeddingChunkId(e.target.value)}
                className="mb-3 w-full max-w-xs rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {chunks.map((c) => (
                  <option key={c.id} value={c.id}>
                    {label(c)} · {c.metadata.sectionHeading.slice(0, 40)}
                  </option>
                ))}
              </select>
              <div
                role="img"
                aria-label={`Vetor de ${EMBEDDING_DIMS} dimensões do chunk ${label(embeddingChunk)}`}
                className="grid w-fit grid-cols-16 gap-px rounded-md border border-slate-200 bg-white p-1"
              >
                {embeddingVector.map((value, i) => (
                  <span
                    key={i}
                    title={`d${i}: ${value.toFixed(3)}`}
                    className="h-3 w-3 rounded-[2px] sm:h-3.5 sm:w-3.5"
                    style={{ backgroundColor: cellColor(value, embeddingMax) }}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-[10px] text-slate-500">
                {EMBEDDING_DIMS} posições · <span className="text-blue-700">azul</span> positivo ·{' '}
                <span className="text-orange-700">laranja</span> negativo
              </p>
            </div>

            <div className="space-y-3 text-[11px] leading-relaxed text-slate-600">
              <p className="font-mono text-[10px] text-slate-500">
                {embeddingVector
                  .map((v, i) => ({ v, i }))
                  .filter(({ v }) => v !== 0)
                  .slice(0, 5)
                  .map(({ v, i }) => `d${i}: ${v.toFixed(3)}`)
                  .join(' · ')}{' '}
                … ({embeddingVector.filter((v) => v !== 0).length} de {EMBEDDING_DIMS} posições preenchidas)
              </p>
              <div>
                <p className="mb-1 font-semibold text-slate-800">Chunks mais parecidos (cosseno)</p>
                <ul className="space-y-1">
                  {neighbours.map(({ chunk, similarity }) => (
                    <li key={chunk.id} className="flex items-center gap-2">
                      <span className="w-8 shrink-0 font-mono font-semibold text-slate-700">{label(chunk)}</span>
                      <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-slate-100">
                        <span className="block h-full rounded-full bg-blue-500" style={{ width: `${Math.max(0, similarity) * 100}%` }} />
                      </span>
                      <span className="w-10 shrink-0 font-mono tabular-nums">{similarity.toFixed(2)}</span>
                      <span className="truncate">{chunk.metadata.sectionHeading}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="rounded-md bg-amber-50 px-2.5 py-2 text-amber-900">
                <span className="font-semibold">Como foi gerado aqui:</span> no navegador, por <em>feature hashing</em> das
                palavras e trigramas de cada chunk, sem chamar API. Pega palavras e variações parecidas, mas não sinônimos.
                Em produção, um modelo de embedding (como o Cohere embed-multilingual ou o embedding do Gemini) gera
                vetores de 768 a 1024 dimensões que capturam o significado.
              </p>
            </div>
          </div>
        )}
      </StageSection>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 bg-slate-50/70 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Chunks gerados ({filteredChunks.length})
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
