import React from 'react';
import { CheckCircle2, CircleAlert, Database, Loader2 } from 'lucide-react';
import type { RagStatus } from '../../api/ragApi';

interface SetupPanelProps {
  status: RagStatus | null;
  error: string | null;
}

const Item: React.FC<{ ok: boolean; label: string; detail: string }> = ({ ok, label, detail }) => (
  <li className="flex items-start gap-2">
    {ok ? (
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
    ) : (
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
    )}
    <span>
      <span className="font-semibold text-slate-800">{label}</span> <span className="text-slate-600">{detail}</span>
    </span>
  </li>
);

/**
 * O que está ligado no servidor. Quando falta algo (banco ou chave), diz o que
 * configurar em vez de simular o resultado.
 */
export const SetupPanel: React.FC<SetupPanelProps> = ({ status, error }) => {
  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
        Não foi possível falar com o servidor: {error}
      </div>
    );
  }
  if (!status) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Verificando o banco e as chaves no servidor…
      </div>
    );
  }

  const ready = status.database === 'ok' && status.cohere;
  if (ready) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 font-mono text-[11px] text-emerald-900">
        <span className="inline-flex items-center gap-1.5 font-sans font-semibold">
          <Database className="h-3.5 w-3.5" />
          PostgreSQL + pgvector conectado
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {status.documents} documentos · {status.chunks} chunks
        </span>
        <span aria-hidden="true">·</span>
        <span>
          embeddings {status.embeddingModel} ({status.embeddingDimensions} dim)
        </span>
        <span aria-hidden="true">·</span>
        <span>rerank {status.rerankModel}</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs">
      <p className="font-semibold text-amber-900">A pipeline precisa do banco e da chave da Cohere no servidor</p>
      <p className="mt-0.5 text-amber-900/80">
        Nada aqui é simulado: sem eles, as etapas não têm o que mostrar. As variáveis ficam no ambiente do servidor
        (arquivo .env local ou App Settings da Azure), nunca no navegador.
      </p>
      <ul className="mt-3 space-y-1.5">
        <Item
          ok={status.database === 'ok'}
          label="Banco (DATABASE_URL)"
          detail={
            status.database === 'ok'
              ? 'PostgreSQL com pgvector conectado.'
              : status.database === 'error'
                ? `configurado, mas com erro: ${status.databaseDetail ?? 'sem detalhe'}`
                : 'não configurado.'
          }
        />
        <Item
          ok={status.cohere}
          label="Cohere (COHERE_API_KEY)"
          detail={status.cohere ? 'embeddings e reranking disponíveis.' : 'não configurada: sem ela não há embeddings nem reranking.'}
        />
        <Item
          ok={status.claude}
          label="Claude (ANTHROPIC_API_KEY)"
          detail={status.claude ? 'respostas do agente disponíveis.' : 'opcional nesta tela; usado pelo agente para responder.'}
        />
      </ul>
    </div>
  );
};
