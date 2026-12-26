import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2, RefreshCw, Search } from 'lucide-react';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile } from '../../../../shared/types/domain';
import { ragApi, type ChunkEmbedding, type Quota, type DocumentDetail, type RagStatus, type StoredChunk } from '../../api/ragApi';
import { MAX_CHUNK_CHARS, MAX_OVERLAP_CHARS, MIN_CHUNK_CHARS, toChars, toTokens, type SizeUnit } from '../../engine/chunkSize';
import type { ParseFormat } from '../../engine/documentParser';
import { ChunkWalkthrough } from './ChunkWalkthrough';
import { StageSection } from './StageSection';

interface ChunkingStageProps {
  ready: boolean;
  busy: boolean;
  detail: { document: DocumentDetail; chunks: StoredChunk[] } | null;
  status: RagStatus | null;
  parseFormat: ParseFormat;
  onReindex: (params: { chunkSize: number; chunkOverlap: number; defaultProfile: AccessProfile }) => void;
  /** Reindexar muda o documento para todos: só o dono, dentro da cota dele. */
  quota: Quota | null;
}

/** Quantos chunks a lista mostra por vez: um documento grande tem mais de mil. */
const PAGE_SIZE = 50;

const UNIT_NOTES: Record<SizeUnit, { title: string; text: string }> = {
  chars: {
    title: 'Caracteres',
    text: 'É simples, rápido e não depende do modelo. Serve bem quando o chunk está longe do limite, como aqui.',
  },
  tokens: {
    title: 'Tokens',
    text: 'É melhor quando preciso controlar custo ou chego perto do limite do modelo. O porém é que cada modelo conta de um jeito, e aqui há dois: Cohere e Claude. Por isso uso uma estimativa de 4 caracteres por token.',
  },
};

const UnitSelect: React.FC<{ label: string; unit: SizeUnit; onChange: (unit: SizeUnit) => void }> = ({ label, unit, onChange }) => (
  <select
    aria-label={label}
    value={unit}
    onChange={(e) => onChange(e.target.value as SizeUnit)}
    className="cursor-pointer rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
  >
    <option value="chars">chars</option>
    <option value="tokens">tokens</option>
  </select>
);

const label = (chunk: { chunk_index: number }) => `#${String(chunk.chunk_index + 1).padStart(2, '0')}`;

/** Cor de uma posição do vetor: azul para valores positivos, laranja para negativos. */
function cellColor(value: number, max: number) {
  const intensity = Math.min(1, Math.abs(value) / (max || 1));
  if (intensity < 0.05) return 'rgb(241 245 249)';
  return value > 0 ? `rgba(37, 99, 235, ${0.15 + intensity * 0.85})` : `rgba(234, 88, 12, ${0.15 + intensity * 0.85})`;
}

const NEIGHBOURS_SQL = `SELECT n.chunk_index, 1 - (n.embedding <=> c.embedding) AS similaridade
  FROM rag.chunks c
  JOIN rag.chunks n ON n.document_id = c.document_id AND n.id <> c.id
 WHERE c.id = :chunk
 ORDER BY n.embedding <=> c.embedding   -- distância de cosseno (pgvector)
 LIMIT 3;`;

/**
 * Etapa 2 da pipeline: os chunks gravados em rag.chunks, o overlap entre eles
 * e o embedding de cada um (gerado pela Cohere e guardado numa coluna vector).
 */
export const ChunkingStage: React.FC<ChunkingStageProps> = ({ ready, busy, detail, status, parseFormat, onReindex, quota }) => {
  const doc = detail?.document ?? null;
  const chunks = useMemo(() => detail?.chunks ?? [], [detail]);

  const [chunkSize, setChunkSize] = useState(650);
  const [unit, setUnit] = useState<SizeUnit>('chars');
  const [chunkOverlap, setChunkOverlap] = useState(100);
  const [defaultProfile, setDefaultProfile] = useState<AccessProfile>('Público Interno');
  useEffect(() => {
    if (!doc) return;
    setChunkSize(doc.chunk_size);
    setChunkOverlap(doc.chunk_overlap);
    setDefaultProfile(doc.default_access_profile);
  }, [doc]);
  const changed =
    !!doc && (chunkSize !== doc.chunk_size || chunkOverlap !== doc.chunk_overlap || defaultProfile !== doc.default_access_profile);

  const [chunkSearch, setChunkSearch] = useState('');
  const [profileFilter, setProfileFilter] = useState<AccessProfile | 'Todos'>('Todos');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  useEffect(() => setVisible(PAGE_SIZE), [doc?.id, chunkSearch, profileFilter]);

  const [embeddingChunkId, setEmbeddingChunkId] = useState<string | null>(null);
  const [embedding, setEmbedding] = useState<ChunkEmbedding | null>(null);
  const [embeddingError, setEmbeddingError] = useState<string | null>(null);
  const embeddingChunk = chunks.find((c) => c.id === embeddingChunkId) ?? chunks[0] ?? null;

  useEffect(() => {
    if (!embeddingChunk) return;
    let active = true;
    setEmbedding(null);
    setEmbeddingError(null);
    ragApi
      .chunkEmbedding(embeddingChunk.id)
      .then((e) => active && setEmbedding(e))
      .catch((e: Error) => active && setEmbeddingError(e.message));
    return () => {
      active = false;
    };
  }, [embeddingChunk?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredChunks = useMemo(() => {
    const q = chunkSearch.trim().toLowerCase();
    return chunks.filter((chunk) => {
      if (profileFilter !== 'Todos' && chunk.access_profile !== profileFilter) return false;
      return !q || chunk.content.toLowerCase().includes(q) || chunk.section_heading.toLowerCase().includes(q);
    });
  }, [chunks, chunkSearch, profileFilter]);

  const metrics = useMemo(() => {
    if (chunks.length === 0) return { avgChars: 0, avgTokens: 0, withOverlap: 0 };
    return {
      avgChars: Math.round(chunks.reduce((acc, c) => acc + c.content.length, 0) / chunks.length),
      avgTokens: Math.round(chunks.reduce((acc, c) => acc + c.token_estimate, 0) / chunks.length),
      withOverlap: chunks.filter((c) => c.overlap_chars > 0).length,
    };
  }, [chunks]);

  if (!doc) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
        Selecione ou envie um documento na etapa Documento para ver os chunks.
      </p>
    );
  }

  const vector = embedding?.embedding ?? [];
  const vectorMax = vector.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-slate-100 px-3 py-2 font-mono text-[11px] tabular-nums text-slate-600">
        <span className="max-w-[18rem] truncate font-semibold text-slate-800">{doc.file_name}</span>
        <span aria-hidden="true">·</span>
        <span>{chunks.length} chunks em rag.chunks</span>
        <span aria-hidden="true">·</span>
        <span>
          média {metrics.avgChars} chars (~{metrics.avgTokens} tokens)
        </span>
        <span aria-hidden="true">·</span>
        <span>{metrics.withOverlap} com overlap</span>
        <span aria-hidden="true">·</span>
        <span>
          {doc.embedding_model} · {status?.embeddingDimensions ?? chunks[0]?.dimensions} dimensões
        </span>
      </div>

      {/* 2.1 Divisão */}
      <StageSection
        step="2.1"
        title="Divisão em chunks"
        description={`Divido as ${parseFormat === 'json' ? 'seções do JSON' : 'seções do Markdown'} em trechos menores, cortando de preferência em fim de parágrafo ou de frase. É o chunk que a busca encontra e que vai para o prompt, por isso calibrei o tamanho: pequeno demais perde contexto, grande demais traz ruído e gasta tokens.`}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="chunk-size" className="font-medium text-slate-700">
                Tamanho do chunk
              </label>
              <span className="flex items-center gap-1.5 font-mono font-medium tabular-nums text-slate-900">
                {unit === 'chars' ? chunkSize : `~${toTokens(chunkSize)}`}
                <UnitSelect label="Medida do tamanho do chunk" unit={unit} onChange={setUnit} />
              </span>
            </div>
            <input
              id="chunk-size"
              type="range"
              min={unit === 'chars' ? MIN_CHUNK_CHARS : toTokens(MIN_CHUNK_CHARS)}
              max={unit === 'chars' ? MAX_CHUNK_CHARS : toTokens(MAX_CHUNK_CHARS)}
              step={unit === 'chars' ? 50 : 5}
              value={unit === 'chars' ? chunkSize : toTokens(chunkSize)}
              onChange={(e) => setChunkSize(unit === 'chars' ? Number(e.target.value) : toChars(Number(e.target.value)))}
              aria-describedby="chunk-unit-note"
              className="w-full cursor-pointer accent-slate-900"
            />
            <p id="chunk-unit-note" aria-live="polite" className="mt-2 text-xs leading-relaxed text-slate-600">
              <strong className="font-semibold text-slate-900">{UNIT_NOTES[unit].title}:</strong> {UNIT_NOTES[unit].text}{' '}
              <span className="text-slate-500">
                Este tamanho equivale a {unit === 'chars' ? `cerca de ${toTokens(chunkSize)} tokens` : `${chunkSize} caracteres`}.
              </span>
            </p>
          </div>
          <div>
            <label htmlFor="pipeline-default-profile" className="mb-1.5 block text-xs font-medium text-slate-700">
              Perfil de acesso dos trechos sem marcação
            </label>
            <select
              id="pipeline-default-profile"
              value={defaultProfile}
              onChange={(e) => setDefaultProfile(e.target.value as AccessProfile)}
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
        <p className="mt-4 max-w-3xl text-xs leading-relaxed text-slate-700">
          <strong className="font-semibold text-slate-900">Tabela eu corto de outro jeito:</strong> nunca no meio de uma linha, e cada linha leva o
          nome das colunas. Se a tabela não cabe num chunk, separo em grupos de linhas inteiras. Como cada linha já se explica sozinha, não
          uso overlap entre elas.
        </p>
      </StageSection>

      {/* 2.2 Overlap */}
      <StageSection
        step="2.2"
        title="Overlap (sobreposição) e o recorte de cada chunk"
        description="Fiz cada chunk começar repetindo o fim do anterior: uma frase ou cláusula cortada na fronteira aparece inteira em pelo menos um dos dois, e a busca não perde a ideia no meio. O custo é armazenar e processar um pouco de texto repetido; por isso fico na faixa usual, entre 10% e 20% do tamanho do chunk."
      >
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <label htmlFor="chunk-overlap" className="font-medium text-slate-700">
            Overlap
          </label>
          <span className="flex items-center gap-1.5 font-mono font-medium tabular-nums text-slate-900">
            {unit === 'chars' ? chunkOverlap : `~${toTokens(chunkOverlap)}`}
            <UnitSelect label="Medida do overlap" unit={unit} onChange={setUnit} />
            <span>· {Math.round((chunkOverlap / chunkSize) * 100)}% do chunk</span>
          </span>
        </div>
        <input
          id="chunk-overlap"
          type="range"
          min={0}
          max={unit === 'chars' ? MAX_OVERLAP_CHARS : toTokens(MAX_OVERLAP_CHARS)}
          step={unit === 'chars' ? 20 : 5}
          value={unit === 'chars' ? chunkOverlap : toTokens(chunkOverlap)}
          onChange={(e) => setChunkOverlap(unit === 'chars' ? Number(e.target.value) : toChars(Number(e.target.value)))}
          className="w-full cursor-pointer accent-amber-600"
        />

        <ChunkWalkthrough documentId={doc.id} chunks={chunks} chunkSize={doc.chunk_size} chunkOverlap={doc.chunk_overlap} />
      </StageSection>

      {changed && (
        <div className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 sm:flex-row sm:items-center sm:justify-between">
          <span>Parâmetros alterados. Aplicar refaz os chunks deste documento e gera os embeddings de novo na Cohere.</span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setChunkSize(doc.chunk_size);
                setChunkOverlap(doc.chunk_overlap);
                setDefaultProfile(doc.default_access_profile);
              }}
              className="rounded-md px-3 py-1.5 font-medium text-blue-800 hover:bg-blue-100"
            >
              Desfazer
            </button>
            <button
              type="button"
              onClick={() => onReindex({ chunkSize, chunkOverlap, defaultProfile })}
              disabled={!ready || busy || !quota?.owner || !quota.document.allowed}
              title={quota?.owner ? quota.document.message : 'Só com o login do dono do site'}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 font-medium text-white hover:bg-blue-800 disabled:opacity-40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Aplicar e reindexar
            </button>
          </div>
        </div>
      )}

      {/* 2.3 Embedding */}
      <StageSection
        step="2.3"
        title="Embedding"
        description={`Transformo cada chunk num vetor de ${status?.embeddingDimensions ?? 1024} números que representa o significado do texto, para que textos parecidos fiquem próximos mesmo com palavras diferentes. Gero o vetor com o modelo ${doc.embedding_model} da Cohere e gravo na coluna embedding (tipo vector do pgvector), com um índice HNSW para buscar os mais próximos rápido.`}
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
                    {label(c)} · {c.section_heading.slice(0, 40)}
                  </option>
                ))}
              </select>
              {vector.length > 0 ? (
                <>
                  <div
                    role="img"
                    aria-label={`Vetor de ${vector.length} dimensões do chunk ${label(embeddingChunk)}`}
                    className="grid w-fit grid-cols-32 gap-px rounded-md border border-slate-200 bg-white p-1"
                  >
                    {vector.map((value, i) => (
                      <span
                        key={i}
                        title={`d${i}: ${value.toFixed(4)}`}
                        className="h-2 w-2 rounded-[1px] sm:h-2.5 sm:w-2.5"
                        style={{ backgroundColor: cellColor(value, vectorMax) }}
                      />
                    ))}
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-500">
                    {vector.length} posições · <span className="text-blue-700">azul</span> positivo ·{' '}
                    <span className="text-orange-700">laranja</span> negativo
                  </p>
                </>
              ) : (
                <p className="flex h-40 w-64 items-center justify-center gap-2 rounded-md border border-dashed border-slate-200 text-[11px] text-slate-500">
                  {embeddingError ?? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Lendo o vetor do banco…
                    </>
                  )}
                </p>
              )}
            </div>

            <div className="min-w-0 space-y-3 text-[11px] leading-relaxed text-slate-600">
              {vector.length > 0 && (
                <p className="break-all font-mono text-[10px] text-slate-500">
                  [{vector.slice(0, 6).map((v) => v.toFixed(4)).join(', ')}, … mais {vector.length - 6}]
                </p>
              )}
              <div>
                <p className="mb-1 font-semibold text-slate-800">Chunks mais parecidos (similaridade de cosseno)</p>
                {embedding && embedding.neighbours.length === 0 && <p>Este documento só tem um chunk.</p>}
                <ul className="space-y-1">
                  {embedding?.neighbours.map((n) => (
                    <li key={n.id} className="flex items-center gap-2">
                      <span className="w-8 shrink-0 font-mono font-semibold text-slate-700">{label(n)}</span>
                      <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-slate-100">
                        <span className="block h-full rounded-full bg-blue-500" style={{ width: `${Math.max(0, n.similarity) * 100}%` }} />
                      </span>
                      <span className="w-10 shrink-0 font-mono tabular-nums">{n.similarity.toFixed(2)}</span>
                      <span className="truncate">{n.section_heading}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1 font-semibold text-slate-800">Calculado no próprio Postgres</p>
                <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-[10px] leading-relaxed text-slate-100">
                  {NEIGHBOURS_SQL}
                </pre>
              </div>
            </div>
          </div>
        )}
      </StageSection>

      {/* Chunks gravados */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Chunks gravados ({filteredChunks.length})</h2>
              <p className="text-xs text-slate-500">
                Linhas de rag.chunks deste documento, com o overlap destacado e o perfil de acesso de cada trecho.
              </p>
            </div>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={chunkSearch}
                onChange={(e) => setChunkSearch(e.target.value)}
                placeholder="Filtrar texto ou seção..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(['Todos', ...ACCESS_PROFILES] as const).map((profile) => (
              <button
                key={profile}
                type="button"
                onClick={() => setProfileFilter(profile)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  profileFilter === profile ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
              >
                {profile}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[640px] divide-y divide-slate-200 overflow-y-auto">
          {filteredChunks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Nenhum chunk encontrado para os filtros aplicados.</div>
          ) : (
            filteredChunks.slice(0, visible).map((chunk) => {
              const isOpen = expandedId === chunk.id;
              const prefix = chunk.content.slice(0, chunk.overlap_chars);
              const core = chunk.content.slice(chunk.overlap_chars);
              return (
                <article key={chunk.id} className="space-y-2.5 p-4 transition-colors hover:bg-slate-50/50">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5 text-slate-600">
                      <span className="font-mono font-semibold tabular-nums text-slate-900">{label(chunk)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-800">{chunk.section_heading}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-blue-700">{chunk.access_profile}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500">
                      <span>{chunk.content.length} chars</span>
                      <span aria-hidden="true">·</span>
                      <span>~{chunk.token_estimate} tok</span>
                      <span aria-hidden="true">·</span>
                      <span>overlap {chunk.overlap_chars}</span>
                    </div>
                  </div>
                  <div className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                    {prefix && (
                      <span
                        title="Trecho herdado por overlap do chunk anterior"
                        className="mr-1 rounded-xs border-b border-amber-200 bg-amber-50 px-1 py-0.5 text-amber-900"
                      >
                        {prefix}
                      </span>
                    )}
                    <span>{core}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : chunk.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    Linha no banco
                  </button>
                  {isOpen && (
                    <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700">
                      {JSON.stringify(
                        {
                          id: chunk.id,
                          chunk_index: chunk.chunk_index,
                          section_heading: chunk.section_heading,
                          access_profile: chunk.access_profile,
                          overlap_chars: chunk.overlap_chars,
                          char_start: chunk.char_start,
                          char_end: chunk.char_end,
                          token_estimate: chunk.token_estimate,
                          embedding: `vector(${chunk.dimensions})`,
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
          {filteredChunks.length > visible && (
            <button
              type="button"
              onClick={() => setVisible((n) => n + PAGE_SIZE)}
              className="w-full p-3 text-xs font-medium text-blue-700 hover:bg-slate-50"
            >
              Mostrar mais (vendo {visible} de {filteredChunks.length})
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
