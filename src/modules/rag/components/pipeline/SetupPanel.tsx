import React from 'react';
import { CheckCircle2, CircleAlert } from 'lucide-react';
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
 * Aviso de configuração: só aparece quando o servidor não responde ou falta o
 * banco ou a chave da Cohere, e diz o que configurar em vez de simular o resultado.
 */
export const SetupPanel: React.FC<SetupPanelProps> = ({ status, error }) => {
  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
        Não foi possível falar com o servidor: {error}
      </div>
    );
  }
  // Carregando ou tudo ligado: nada a mostrar. O painel só aparece quando falta algo.
  if (!status || (status.database === 'ok' && status.cohere)) return null;

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs">
      <p className="font-semibold text-amber-900">A pipeline precisa do banco e da chave da Cohere no servidor</p>
      <p className="mt-0.5 text-amber-900/80">
        Não simulei nada aqui: sem eles, as etapas não têm o que mostrar. Deixei as variáveis no ambiente do servidor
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
