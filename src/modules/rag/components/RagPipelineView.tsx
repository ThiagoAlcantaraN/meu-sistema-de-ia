import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, FileInput, Scissors } from 'lucide-react';
import type { DocumentChunk, DocumentRecord, PipelineConfig } from '../../../shared/types/domain';
import type { ParseFormat } from '../engine/documentParser';
import { ChunkingStage } from './pipeline/ChunkingStage';
import { IngestStage, type UploadInput } from './pipeline/IngestStage';
import { PipelineStepper, type PipelineStage } from './pipeline/PipelineStepper';

type StageId = 'ingest' | 'chunking';

const STAGES: PipelineStage<StageId>[] = [
  { id: 'ingest', label: 'Documento', caption: 'Upload e parse para Markdown ou JSON', Icon: FileInput },
  { id: 'chunking', label: 'Chunking', caption: 'Divisão em trechos com sobreposição', Icon: Scissors },
];

interface RagPipelineViewProps {
  documents: DocumentRecord[];
  activeDocument: DocumentRecord;
  chunks: DocumentChunk[];
  pipelineConfig: PipelineConfig;
  onSelectDocument: (docId: string) => void;
  onUpdateConfig: (next: PipelineConfig) => void;
  onUploadDocument: (input: UploadInput) => void;
}

/**
 * A pipeline de RAG como uma trilha de etapas: clique numa bolinha para abrir
 * a etapa embaixo. Começa no recebimento e parse do documento e segue para o
 * chunking.
 */
export const RagPipelineView: React.FC<RagPipelineViewProps> = ({
  documents,
  activeDocument,
  chunks,
  pipelineConfig,
  onSelectDocument,
  onUpdateConfig,
  onUploadDocument,
}) => {
  const [stage, setStage] = useState<StageId>('ingest');
  const [parseFormat, setParseFormat] = useState<ParseFormat>('markdown');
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
        ) : (
          <ChunkingStage
            activeDocument={activeDocument}
            chunks={chunks}
            pipelineConfig={pipelineConfig}
            parseFormat={parseFormat}
            onUpdateConfig={onUpdateConfig}
          />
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
