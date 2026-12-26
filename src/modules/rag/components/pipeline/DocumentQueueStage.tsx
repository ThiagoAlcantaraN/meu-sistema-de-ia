import React, { useMemo } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type { DocumentQueueState } from '../../../../shared/types/pipelineQueue';
import { useConfirm } from '../../../../shared/components/ConfirmDialog';
import type { Quota } from '../../api/ragApi';
import { documentItem } from '../../engine/queueRounds';
import { QueueEngine, type Lane } from './QueueEngine';
import { SqlSnippet } from './SqlSnippet';
import { StageSection } from './StageSection';

const LANES: Lane[] = [
  { id: 'fila', label: 'Na fila', caption: 'Já responderam para quem enviou; esperam a vez.', tone: 'wait' },
  { id: 'worker', label: 'Worker', caption: 'Um por vez: parse, chunking, embeddings e banco.', tone: 'work' },
  { id: 'pronto', label: 'Pronto', caption: 'Chunks e vetores gravados.', tone: 'done' },
  { id: 'dlq', label: 'DLQ', caption: 'Falharam 3 vezes: saem para não travar os outros.', tone: 'bad' },
];

const REASONS = [
  { title: 'Quem envia não espera', text: 'O servidor grava o documento na fila e responde na hora. O trabalho pesado acontece depois.' },
  { title: 'Um pico não vira uma rajada', text: 'Dez documentos de uma vez viram dez trabalhos em sequência, e não dez chamadas simultâneas à Cohere.' },
  { title: 'Falha não perde documento', text: 'Se a Cohere falhar, o documento volta para a fila, com uma espera maior a cada tentativa.' },
  { title: 'Reiniciar não perde documento', text: 'A fila é uma tabela. Se o servidor cair no meio, o prazo do trabalho vence e ele é refeito, sem duplicar.' },
];

const CLAIM_SQL = `-- O worker pega o próximo. SKIP LOCKED: com dois servidores,
-- o segundo pula o que o primeiro já pegou, sem esperar por ele.
UPDATE rag.jobs
   SET status = 'processing', attempts = attempts + 1,
       lease_until = now() + interval '5 minutes'
 WHERE id = (SELECT id FROM rag.jobs
              WHERE (status = 'waiting' AND run_after <= now())
                 OR (status = 'processing' AND lease_until < now())
              ORDER BY seq
              LIMIT 1
                FOR UPDATE SKIP LOCKED)
RETURNING *;`;

interface DocumentQueueStageProps {
  state: DocumentQueueState | null;
  offset: number;
  busy: boolean;
  activeDocuments: number;
  quota: Quota | null;
  onReindexAll: () => void;
}

/** Entre Documento e Chunking: a fila dos documentos a indexar, andando de verdade. */
export const DocumentQueueStage: React.FC<DocumentQueueStageProps> = ({ state, offset, busy, activeDocuments, quota, onReindexAll }) => {
  const confirm = useConfirm();
  const items = useMemo(() => (state?.jobs ?? []).map(documentItem), [state]);
  const running = state?.jobs.some((j) => j.status === 'waiting' || j.status === 'processing') ?? false;
  const count = Math.min(6, activeDocuments);
  const documents = count === 1 ? '1 documento' : `${count} documentos`;

  return (
    <div className="space-y-5">
      <StageSection
        step="Fila de documentos"
        title="O documento entra na fila antes de virar chunks"
        description="Cada documento enviado passa por aqui. Os cartões mostram onde cada um está agora; depois que termina, dá para rever a rodada passo a passo."
        aside={
          quota?.owner && (
            <button
              type="button"
              disabled={busy || running || count === 0 || !quota.document.allowed}
              title={quota.document.message}
              onClick={async () => {
                const ok = await confirm({
                  title: `Refazer ${documents} pela fila?`,
                  message:
                    'Os chunks e os embeddings dos documentos marcados são gerados de novo, com os mesmos parâmetros. Gasta uma análise da sua cota e as respostas guardadas no cache deixam de valer, porque a base muda.',
                  confirmLabel: 'Pôr na fila',
                });
                if (ok) onReindexAll();
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Pôr {documents} na fila
            </button>
          )
        }
      >
        {state ? (
          <QueueEngine
            items={items}
            lanes={LANES}
            offset={offset}
            noun={{ one: 'documento', many: 'documentos' }}
            empty="Nenhum documento passou pela fila ainda. Envie um ou mais arquivos na etapa Documento para vê-la andar."
          />
        ) : (
          <p className="text-xs text-slate-600">Carregando a fila…</p>
        )}
      </StageSection>

      <StageSection
        step="Por que uma fila"
        title="O que ela resolve"
        description="Usei o próprio Postgres como fila, em vez de manter um RabbitMQ ou SQS só para isso. Com muito mais volume ou outros sistemas consumindo, eu trocaria por um deles."
        aside={
          <a
            href="https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main/server/rag/documentQueue.ts"
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900"
          >
            server/rag/documentQueue.ts <ExternalLink className="h-3 w-3" />
          </a>
        }
      >
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {REASONS.map((r) => (
            <div key={r.title} className="text-xs leading-relaxed">
              <dt className="font-semibold text-slate-900">{r.title}</dt>
              <dd className="text-slate-600">{r.text}</dd>
            </div>
          ))}
        </dl>
        <details className="mt-4">
          <summary className="cursor-pointer text-[11px] text-slate-600 hover:text-slate-900">Ver como o worker pega o próximo</summary>
          <div className="mt-2">
            <SqlSnippet title="Pegar um trabalho" sql={CLAIM_SQL} />
          </div>
        </details>
      </StageSection>
    </div>
  );
};
