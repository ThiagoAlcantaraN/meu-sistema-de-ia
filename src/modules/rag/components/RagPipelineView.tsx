import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, FileInput, ListOrdered, Scissors, SearchCode } from 'lucide-react';
import type { AccessProfile, DocumentChunk, DocumentRecord, PipelineConfig } from '../../../shared/types/domain';
import type { ParseFormat } from '../engine/documentParser';
import { hybridSearch } from '../engine/hybridSearch';
import { ChunkingStage } from './pipeline/ChunkingStage';
import { HybridSearchStage } from './pipeline/HybridSearchStage';
import { RerankingStage } from './pipeline/RerankingStage';
import { IngestStage, type UploadInput } from './pipeline/IngestStage';
import { PipelineStepper, type PipelineStage } from './pipeline/PipelineStepper';

type StageId = 'ingest' | 'chunking' | 'search' | 'rerank';

const STAGES: PipelineStage<StageId>[] = [
  { id: 'ingest', label: 'Documento', caption: 'Upload e parse para Markdown ou JSON', Icon: FileInput },
  { id: 'chunking', label: 'Chunking', caption: 'Divisão, overlap e embedding', Icon: Scissors },
  { id: 'search', label: 'Busca híbrida', caption: 'Lexical (BM25) + embeddings', Icon: SearchCode },
  { id: 'rerank', label: 'Reranking', caption: 'Reordenação com Cohere', Icon: ListOrdered },
];

interface RagPipelineViewProps {
  documents: DocumentRecord[];
  activeDocument: DocumentRecord;
  chunks: DocumentChunk[];
  pipelineConfig: PipelineConfig;
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
  onSelectDocument: (docId: string) => void;
  onUpdateConfig: (next: PipelineConfig) => void;
  onUploadDocument: (input: UploadInput) => void;
}

/**
 * A pipeline de RAG como uma trilha de etapas: clique numa bolinha para abrir
 * a etapa embaixo: documento (upload e parse), chunking (com overlap e
 * embedding), busca híbrida e reranking com Cohere.
 */
export const RagPipelineView: React.FC<RagPipelineViewProps> = ({
  documents,
  activeDocument,
  chunks,
  pipelineConfig,
  userProfile,
  onChangeUserProfile,
  onSelectDocument,
  onUpdateConfig,
  onUploadDocument,
}) => {
  const [stage, setStage] = useState<StageId>('ingest');
  const [parseFormat, setParseFormat] = useState<ParseFormat>('markdown');
  const [query, setQuery] = useState(activeDocument.suggestedQuestions[0] ?? '');
  // Ao trocar de documento, a pergunta volta para a primeira sugestão dele.
  useEffect(() => setQuery(activeDocument.suggestedQuestions[0] ?? ''), [activeDocument.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const searchResult = useMemo(() => hybridSearch(query, chunks, userProfile), [query, chunks, userProfile]);
  const index = STAGES.findIndex((s) => s.id === stage);
  const previous = STAGES[index - 1];
  const next = STAGES[index + 1];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Pipeline de RAG</h1>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">
          O caminho que um documento faz até virar contexto para o modelo. Clique em cada etapa para ver o que acontece
          nela.
        </p>
      </div>

      <PipelineStepper stages={STAGES} activeId={stage} onSelect={setStage} />

      <div role="region" aria-label={`Etapa ${index + 1}: ${STAGES[index].label}`}>
        {stage === 'ingest' ? (
          <IngestStage
            documents={documents}
            activeDocument={activeDocument}
            defaultProfile={pipelineConfig.defaultAccessProfile}
            parseFormat={parseFormat}
            onChangeParseFormat={setParseFormat}
            onSelectDocument={onSelectDocument}
            onUploadDocument={onUploadDocument}
          />
        ) : stage === 'chunking' ? (
          <ChunkingStage
            activeDocument={activeDocument}
            chunks={chunks}
            pipelineConfig={pipelineConfig}
            parseFormat={parseFormat}
            onUpdateConfig={onUpdateConfig}
          />
        ) : stage === 'search' ? (
          <HybridSearchStage
            activeDocument={activeDocument}
            query={query}
            onChangeQuery={setQuery}
            userProfile={userProfile}
            onChangeUserProfile={onChangeUserProfile}
            result={searchResult}
          />
        ) : (
          <RerankingStage query={query} candidates={searchResult.fused} />
        )}
      </div>

      {/* Navegação entre etapas */}
      <div className="flex items-center justify-between gap-2">
        {previous ? (
          <button
            type="button"
            onClick={() => setStage(previous.id)}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar: {previous.label}
          </button>
        ) : (
          <span />
        )}
        {next && (
          <button
            type="button"
            onClick={() => {
              setStage(next.id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
          >
            Próxima etapa: {next.label}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
