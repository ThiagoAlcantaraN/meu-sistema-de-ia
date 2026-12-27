import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useQuota } from './pipeline/useQuota';
import { Activity, ArrowLeft, ArrowRight, ClipboardCheck, DatabaseZap, FileInput, GitBranch, Layers, ListOrdered, MessageSquareText, Scissors, SearchCode, ShieldCheck } from 'lucide-react';
import type { AccessProfile } from '../../../shared/types/domain';
import {
  ragApi,
  type DocumentDetail,
  type DocumentSummary,
  type QuerySummary,
  type RagStatus,
  type SearchResult,
  type StoredChunk,
  type UploadPayload,
} from '../api/ragApi';
import type { ParseFormat } from '../engine/documentParser';
import { AnswerStage } from './pipeline/AnswerStage';
import { CacheStage } from './pipeline/CacheStage';
import { ChunkingStage } from './pipeline/ChunkingStage';
import { CostPanel } from './pipeline/CostPanel';
import { DocumentQueueStage } from './pipeline/DocumentQueueStage';
import { EvalsStage } from './pipeline/EvalsStage';
import { HybridSearchStage } from './pipeline/HybridSearchStage';
import { IngestStage } from './pipeline/IngestStage';
import { ObserveStage } from './pipeline/ObserveStage';
import { QuestionQueueStage } from './pipeline/QuestionQueueStage';
import { PipelineStepper, type PipelineStage, type PipelineStation } from './pipeline/PipelineStepper';
import { RerankingStage } from './pipeline/RerankingStage';
import { SetupPanel } from './pipeline/SetupPanel';
import { StreamingStage } from './pipeline/StreamingStage';
import { UnderstandingStage } from './pipeline/UnderstandingStage';
import { WhatChanged } from './pipeline/WhatChanged';
import { useQueueState } from './pipeline/useQueueState';

type StepId = 'ingest' | 'chunking' | 'understand' | 'search' | 'rerank' | 'streaming' | 'answer' | 'evals' | 'observe';
type StationId = 'document-queue' | 'cache' | 'question-queue';
type StageId = StepId | StationId;

const STAGES: PipelineStage<StageId>[] = [
  { id: 'ingest', label: 'Documento', caption: 'Upload e parse para Markdown ou JSON', Icon: FileInput },
  { id: 'chunking', label: 'Chunking', caption: 'Divisão, overlap e embedding', Icon: Scissors },
  { id: 'understand', label: 'Entendimento', caption: 'Desambiguação e roteamento com LangGraph', Icon: GitBranch },
  { id: 'search', label: 'Busca híbrida', caption: 'Lexical + embeddings no Postgres', Icon: SearchCode },
  { id: 'rerank', label: 'Reranking', caption: 'Reordenação com Cohere', Icon: ListOrdered },
  { id: 'streaming', label: 'Respostas', caption: 'Texto na tela enquanto é escrito', Icon: MessageSquareText },
  { id: 'answer', label: 'Guardrails', caption: 'Resposta conferida com as fontes', Icon: ShieldCheck },
  { id: 'evals', label: 'Evals', caption: 'Qualidade medida a cada rodada', Icon: ClipboardCheck },
  { id: 'observe', label: 'Observar', caption: 'Rastro, custo e qualidade das perguntas reais', Icon: Activity },
];

/** As paradas entre as etapas, desenhadas embaixo da trilha no ponto em que entram. */
const STATIONS: PipelineStation<StageId>[] = [
  { id: 'document-queue', label: 'Fila', caption: 'documentos a indexar', Icon: Layers, tone: 'queue', center: 0.6, arrow: { at: 0.5, direction: 'down', fromLine: true } },
  { id: 'cache', label: 'Cache', caption: 'já tem resposta?', Icon: DatabaseZap, tone: 'cache', center: 2, arrow: { at: 2, direction: 'down' }, next: true },
  { id: 'question-queue', label: 'Fila', caption: 'perguntas sem cache', Icon: Layers, tone: 'queue', center: 3.5, arrow: { at: 3, direction: 'up' } },
];

/** A ordem de quem segue pelos botões de avançar. `step` é a última etapa numerada já percorrida. */
const ORDER: { id: StageId; name: string; step: number }[] = [
  { id: 'ingest', name: 'Documento', step: 0 },
  { id: 'document-queue', name: 'Fila de documentos', step: 0 },
  { id: 'chunking', name: 'Chunking', step: 1 },
  { id: 'understand', name: 'Entendimento', step: 2 },
  { id: 'cache', name: 'Cache', step: 2 },
  { id: 'question-queue', name: 'Fila de perguntas', step: 2 },
  { id: 'search', name: 'Busca híbrida', step: 3 },
  { id: 'rerank', name: 'Reranking', step: 4 },
  { id: 'streaming', name: 'Respostas', step: 5 },
  { id: 'answer', name: 'Guardrails', step: 6 },
  { id: 'evals', name: 'Evals', step: 7 },
  { id: 'observe', name: 'Observar', step: 8 },
];

/** Quantos trechos vão para o prompt, dentro do que o seletor da etapa oferece. */
const topNOf = (search: SearchResult) => Math.min(5, Math.max(3, search.topN));

/** Depois de reindexar, a busca antiga aponta para trechos que não existem mais. */
const hasLiveChunks = (search: SearchResult) => search.hits.some((h) => h.documentId);

interface RagPipelineViewProps {
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
}

/**
 * A pipeline de RAG como uma trilha de etapas. Cada etapa mostra o que de fato
 * aconteceu no servidor: o documento e os chunks gravados no Postgres, os
 * embeddings da Cohere, a busca híbrida em SQL (pgvector + full-text), o
 * reranking, a resposta com os guardrails, os evals que medem a qualidade a cada
 * mudança e o que aconteceu com as perguntas reais.
 */
export const RagPipelineView: React.FC<RagPipelineViewProps> = ({ userProfile, onChangeUserProfile }) => {
  const [stage, setStage] = useState<StageId>('ingest');
  const [parseFormat, setParseFormat] = useState<ParseFormat>('markdown');

  const [status, setStatus] = useState<RagStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  /** Muda quando um documento é refeito, para a tela reler os chunks. */
  const [detailVersion, setDetailVersion] = useState(0);
  const [detail, setDetail] = useState<{ document: DocumentDetail; chunks: StoredChunk[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [searchAll, setSearchAll] = useState(false);
  const [topN, setTopN] = useState(4);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);

  const ready = status?.database === 'ok' && status.cohere;
  const { quota, refresh: refreshQuota } = useQuota(Boolean(ready));

  const refreshDocuments = useCallback(async (selectId?: string) => {
    const list = await ragApi.listDocuments();
    setDocuments(list);
    setActiveId((current) => selectId ?? (current && list.some((d) => d.id === current) ? current : list[0]?.id ?? null));
    setStatus((s) => (s ? { ...s, documents: list.length, chunks: list.reduce((acc, d) => acc + d.chunk_count, 0) } : s));
  }, []);

  useEffect(() => {
    ragApi
      .status()
      .then((s) => {
        setStatus(s);
        if (s.database === 'ok') return refreshDocuments();
      })
      .catch((e: Error) => setStatusError(e.message));
  }, [refreshDocuments]);

  useEffect(() => {
    if (!activeId) {
      setDetail(null);
      return;
    }
    let active = true;
    ragApi
      .getDocument(activeId)
      .then((d) => active && setDetail(d))
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [activeId, detailVersion]);

  /** Executa uma ação no servidor mostrando o que está acontecendo e o erro, se houver. */
  // Cada operação que chama a Cohere ou o Claude atualiza o bloco de custos.
  const [costKey, setCostKey] = useState(0);
  const bumpCost = useCallback(() => setCostKey((k) => k + 1), []);

  const run = async (label: string, action: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      bumpCost();
      refreshQuota();
    }
  };

  // -------------------------------------------------------------------------
  // A fila de documentos: enviar só põe nela; quem termina o trabalho é o worker.
  // -------------------------------------------------------------------------
  const queue = useQueueState(ragApi.documentQueue, {
    enabled: Boolean(ready),
    open: stage === 'document-queue',
    busy: (s) => s.jobs.some((j) => j.status === 'waiting' || j.status === 'processing'),
  });
  const pending = useRef(new Set<string>());
  useEffect(() => {
    const finished = (queue.state?.jobs ?? []).filter((job) => {
      if (job.status === 'waiting' || job.status === 'processing') pending.current.add(job.id);
      else return pending.current.delete(job.id);
      return false;
    });
    if (finished.length === 0) return;
    const indexed = finished.find((j) => j.kind === 'index' && j.documentId);
    void refreshDocuments(indexed?.documentId ?? undefined).catch(() => undefined);
    setDetailVersion((v) => v + 1);
    setSearchResult(null);
    ragApi.status().then(setStatus).catch(() => undefined);
    bumpCost();
    refreshQuota();
  }, [queue.state, refreshDocuments, bumpCost, refreshQuota]);

  /** Depois de pôr na fila, abre a tela dela: é onde dá para ver o documento andando. */
  const watchQueue = async () => {
    await queue.refresh();
    setStage('document-queue');
  };

  const handleUpload = (payloads: UploadPayload[]) =>
    run('Pondo na fila…', async () => {
      try {
        // Um depois do outro, para a fila respeitar a ordem escolhida.
        for (const payload of payloads) await ragApi.upload(payload);
      } finally {
        // Se um for recusado, os anteriores já estão na fila.
        await queue.refresh();
      }
      await watchQueue();
    });

  const handleToggleActive = (id: string, active: boolean) =>
    run(active ? 'Marcando para consulta…' : 'Tirando da consulta…', async () => {
      await ragApi.setActive(id, active);
      await refreshDocuments();
      setStatus(await ragApi.status());
    });

  const handleIndexSamples = () =>
    run('Pondo os exemplos na fila…', async () => {
      await ragApi.indexSamples();
      await watchQueue();
    });

  const handleReindexAll = () =>
    run('Pondo os documentos na fila…', async () => {
      await ragApi.reindexAll();
      await watchQueue();
    });

  const handleRemove = (id: string) =>
    run('Removendo o documento…', async () => {
      await ragApi.remove(id);
      await refreshDocuments();
      setStatus(await ragApi.status());
    });

  const handleReindex = (params: { chunkSize: number; chunkOverlap: number; defaultProfile: AccessProfile }) =>
    run('Pondo na fila…', async () => {
      if (!activeId) return;
      await ragApi.reindex(activeId, params);
      await queue.refresh();
      setNotice('O documento entrou na fila. Os chunks daqui se atualizam quando o worker terminar.');
    });

  const handleSetAccess = (section: string, profile: AccessProfile) =>
    run('Mudando a permissão…', async () => {
      if (!activeId) return;
      await ragApi.setAccess(activeId, section, profile);
      setSearchResult(null);
      setDetailVersion((v) => v + 1);
    });

  const [queryHistory, setQueryHistory] = useState<QuerySummary[]>([]);
  const refreshHistory = async (): Promise<QuerySummary[]> => {
    const history = await ragApi.queries().catch(() => []);
    setQueryHistory(history);
    return history;
  };
  /** Sem busca aberta (a página recarregou, por exemplo), abre a última gravada: só lê o banco. */
  const [restoring, setRestoring] = useState(false);
  useEffect(() => {
    if (!ready || (stage !== 'search' && stage !== 'rerank')) return;
    const history = refreshHistory();
    if (searchResult) return;
    let active = true;
    setRestoring(true);
    history
      .then(async ([latest]) => {
        const stored = latest && (await ragApi.query(latest.id));
        if (!active || !stored || !hasLiveChunks(stored)) return;
        setSearchResult((open) => open ?? stored);
        setQuery((typed) => typed || stored.query);
        setTopN(topNOf(stored));
      })
      .catch(() => undefined)
      .finally(() => active && setRestoring(false));
    return () => {
      active = false;
    };
  }, [ready, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = () =>
    run('Buscando…', async () => {
      setSearchResult(
        await ragApi.search({ query, accessProfile: userProfile, documentId: searchAll ? null : activeId, topN })
      );
      await refreshHistory();
    });

  const handleOpenQuery = (id: string) =>
    run('Abrindo a consulta gravada…', async () => {
      const stored = await ragApi.query(id);
      setSearchResult(stored);
      setQuery(stored.query);
      setTopN(topNOf(stored));
      setStage('rerank');
    });

  const index = ORDER.findIndex((s) => s.id === stage);
  const previous = ORDER[index - 1];
  const next = ORDER[index + 1];
  const inQueue = queue.state?.jobs.filter((j) => j.status === 'waiting' || j.status === 'processing').length ?? 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Como venho implementando RAG</h1>
        <div className="mt-1 max-w-3xl space-y-2 text-xs leading-relaxed text-slate-600">
          <p>
            Com o objetivo de mostrar como já implementei RAG ao longo da minha experiência atual, criei este menu no meu
            sistema de exemplo. Nele, mostro cada etapa do que considero ser a pipeline ideal para a aplicação de RAG em
            sistemas, seja usando um documento ou uma base de dados.
          </p>
          <p>
            Montei este sistema para ter a oportunidade de mostrar algo que não é de nenhum cliente da empresa em que
            trabalho nem é sigiloso. Tudo aqui é exemplo e usa dados fictícios.
          </p>
          <p>Vamos à explicação da pipeline:</p>
        </div>
      </div>

      <SetupPanel status={status} error={statusError} />

      {status?.database === 'ok' && <CostPanel refreshKey={costKey} canReset={quota?.owner ?? false} onReset={bumpCost} />}

      <PipelineStepper
        stages={STAGES}
        stations={STATIONS.map((s) => (s.id === 'document-queue' ? { ...s, count: inQueue } : s))}
        activeId={stage}
        progress={ORDER[index].step}
        onSelect={setStage}
      />

      {(busy || error || notice) && (
        <div
          role="status"
          className={`rounded-lg px-4 py-2.5 text-xs ${
            busy ? 'bg-blue-50 text-blue-900' : error ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-900'
          }`}
        >
          {busy ?? error ?? notice}
        </div>
      )}

      <WhatChanged stage={stage} documents={documents} owner={quota?.owner ?? false} />

      <div role="region" aria-label={`Etapa: ${ORDER[index].name}`}>
        {stage === 'ingest' ? (
          <IngestStage
            ready={Boolean(ready)}
            busy={Boolean(busy)}
            documents={documents}
            activeId={activeId}
            detail={detail}
            parseFormat={parseFormat}
            onChangeParseFormat={setParseFormat}
            onSelectDocument={setActiveId}
            onUpload={handleUpload}
            onIndexSamples={handleIndexSamples}
            onRemove={handleRemove}
            onToggleActive={handleToggleActive}
            quota={quota}
          />
        ) : stage === 'document-queue' ? (
          <DocumentQueueStage
            state={queue.state}
            offset={queue.offset}
            busy={Boolean(busy) || !ready}
            activeDocuments={documents.filter((d) => d.active).length}
            quota={quota}
            onReindexAll={handleReindexAll}
          />
        ) : stage === 'cache' ? (
          <CacheStage
            ready={Boolean(ready)}
            claudeReady={Boolean(status?.claude)}
            userProfile={userProfile}
            onChangeUserProfile={onChangeUserProfile}
            onUsage={bumpCost}
            onOpenQueue={() => setStage('question-queue')}
          />
        ) : stage === 'streaming' ? (
          <StreamingStage ready={Boolean(ready)} />
        ) : stage === 'question-queue' ? (
          <QuestionQueueStage ready={Boolean(ready)} quota={quota} onUsage={bumpCost} />
        ) : stage === 'chunking' ? (
          <ChunkingStage
            busy={Boolean(busy)}
            ready={Boolean(ready)}
            detail={detail}
            status={status}
            parseFormat={parseFormat}
            onReindex={handleReindex}
            onSetAccess={handleSetAccess}
            quota={quota}
          />
        ) : stage === 'understand' ? (
          <UnderstandingStage
            ready={Boolean(ready)}
            claudeReady={Boolean(status?.claude)}
            userProfile={userProfile}
            onChangeUserProfile={onChangeUserProfile}
            onUsage={bumpCost}
            onOpenSearch={(q, profile) => {
              setQuery(q);
              onChangeUserProfile(profile);
              // O chat procura em todos os documentos marcados; aqui, igual.
              setSearchAll(true);
              setSearchResult(null);
              setStage('search');
            }}
          />
        ) : stage === 'search' ? (
          <HybridSearchStage
            ready={Boolean(ready)}
            busy={Boolean(busy)}
            activeDocument={detail?.document ?? null}
            query={query}
            onChangeQuery={setQuery}
            searchAll={searchAll}
            onChangeSearchAll={setSearchAll}
            userProfile={userProfile}
            onChangeUserProfile={onChangeUserProfile}
            onSearch={handleSearch}
            result={searchResult}
            sql={status?.hybridSearchSql ?? ''}
            history={queryHistory}
            onOpenQuery={handleOpenQuery}
          />
        ) : stage === 'answer' ? (
          <AnswerStage
            ready={Boolean(ready)}
            claudeReady={Boolean(status?.claude)}
            userProfile={userProfile}
            onChangeUserProfile={onChangeUserProfile}
            onUsage={bumpCost}
          />
        ) : stage === 'evals' ? (
          <EvalsStage ready={Boolean(ready)} onUsage={bumpCost} />
        ) : stage === 'observe' ? (
          <ObserveStage ready={Boolean(ready)} />
        ) : (
          <RerankingStage
            result={searchResult}
            restoring={restoring}
            topN={topN}
            onChangeTopN={setTopN}
            onSearchAgain={handleSearch}
            busy={Boolean(busy)}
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
            Voltar: {previous.name}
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
            Próxima etapa: {next.name}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
