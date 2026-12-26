import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Zap } from 'lucide-react';
import type { AccessProfile } from '../../../../shared/types/domain';
import { ragApi, type Quota } from '../../api/ragApi';
import { questionItem } from '../../engine/queueRounds';
import { QueueEngine, type Lane } from './QueueEngine';
import { StageSection } from './StageSection';
import { useQueueState } from './useQueueState';

const lanes = (slots: number): Lane[] => [
  { id: 'entendimento', label: 'Entendimento e cache', caption: 'O Haiku entende a pergunta e ela procura resposta pronta.', tone: 'prepare' },
  { id: 'fila', label: 'Na fila', caption: 'Não estava no cache: espera uma vaga.', tone: 'wait' },
  { id: 'atendimento', label: 'Em atendimento', caption: `${slots} por vez: busca, resposta e verificação.`, tone: 'work' },
  { id: 'pronto', label: 'Terminou', caption: 'As do cache chegam aqui sem passar pela fila.', tone: 'done' },
];

/** Cinco: o navegador abre poucas conexões por site, e uma precisa sobrar para acompanhar a fila. */
const QUESTIONS = [
  'Qual o tamanho alvo de um chunk?',
  'Por quanto tempo precisamos guardar o histórico de conversas com o agente?',
  'Qual a meta de latência p99 da autorização no Gateway Pix?',
  'Por quanto tempo a Idempotency-Key fica guardada?',
  'Quanto tempo um valor contestado fica retido quando há pedido de devolução?',
];
const PROFILE: AccessProfile = 'Diretoria & Segurança';

interface QuestionQueueStageProps {
  ready: boolean;
  quota: Quota | null;
  onUsage: () => void;
}

/** Entre o cache e a Busca híbrida: só quem não tinha resposta pronta espera aqui. */
export const QuestionQueueStage: React.FC<QuestionQueueStageProps> = ({ ready, quota, onUsage }) => {
  const [sending, setSending] = useState(false);
  const [useCache, setUseCache] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [avgUsd, setAvgUsd] = useState<number | null>(null);
  const { state, offset, refresh } = useQueueState(ragApi.questionQueue, {
    enabled: ready,
    open: true,
    busy: (s) => sending || s.questions.some((q) => q.running),
  });
  const items = useMemo(() => (state?.questions ?? []).map(questionItem), [state]);

  const owner = quota?.owner ?? false;
  useEffect(() => {
    if (owner) ragApi.askMetrics(30).then((m) => setAvgUsd(m.cost.avgUsd)).catch(() => undefined);
  }, [owner]);

  const sendAll = async () => {
    setSending(true);
    setError(null);
    const asked = QUESTIONS.map((question) => ragApi.ask({ question, accessProfile: PROFILE, source: 'entendimento', useCache }));
    // A fila já tem gente: não espera a próxima consulta de rotina.
    setTimeout(() => void refresh().catch(() => undefined), 150);
    const failed = (await Promise.allSettled(asked)).filter((r) => r.status === 'rejected');
    if (failed.length > 0) setError(`${failed.length} de ${QUESTIONS.length} falharam: ${(failed[0].reason as Error).message}`);
    setSending(false);
    await refresh().catch(() => undefined);
    onUsage();
  };

  return (
    <div className="space-y-5">
      <StageSection
        step="Fila de perguntas"
        title="Quem não achou resposta no cache espera a vez"
        description="Buscar, responder e verificar são os passos lentos e pagos. Só algumas perguntas passam por eles ao mesmo tempo; as outras esperam, por ordem de chegada. Com o site calmo, ninguém espera."
      >
        {owner && (
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <button
              type="button"
              disabled={!ready || sending}
              onClick={() => void sendAll()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5" />
              {sending ? 'Respondendo…' : `Fazer ${QUESTIONS.length} perguntas de uma vez`}
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
              <input type="checkbox" checked={useCache} disabled={sending} onChange={(e) => setUseCache(e.target.checked)} className="h-3.5 w-3.5 accent-blue-600" />
              Consultar o cache antes
            </label>
            <p className="w-full text-[11px] leading-relaxed text-slate-600">
              Na primeira vez a fila enche. Repita com o cache ligado: as respostas já estão guardadas e ninguém espera. Desligue o cache para encher a
              fila de novo. São chamadas de verdade ao Claude e à Cohere
              {avgUsd ? `, em média ${avgUsd.toLocaleString('pt-BR', { style: 'currency', currency: 'USD', maximumFractionDigits: 3 })} por pergunta` : ''}.
            </p>
            {error && (
              <p role="alert" className="w-full text-[11px] text-rose-800">
                {error}
              </p>
            )}
          </div>
        )}
        {state ? (
          <QueueEngine
            items={items}
            lanes={lanes(state.slots)}
            offset={offset}
            noun={{ one: 'pergunta', many: 'perguntas' }}
            empty="Nenhuma pergunta passou por aqui ainda. Faça uma na etapa Entendimento ou no chat."
          />
        ) : (
          <p className="text-xs text-slate-600">{ready ? 'Carregando a fila…' : 'Configure o banco e a Cohere para ver a fila.'}</p>
        )}
      </StageSection>

      <StageSection
        step="Duas filas"
        title="Por que esta fica na memória e a de documentos no banco"
        description="A escolha depende de quem está esperando."
        aside={
          <a
            href="https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main/server/rag/questionQueue.ts"
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900"
          >
            server/rag/questionQueue.ts <ExternalLink className="h-3 w-3" />
          </a>
        }
      >
        <dl className="grid gap-x-6 gap-y-3 text-xs leading-relaxed sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-slate-900">Pergunta: na memória</dt>
            <dd className="text-slate-600">
              Quem perguntou está com a tela aberta. Se o servidor cair, a conexão cai junto e não há a quem responder; guardar a espera no banco não salvaria
              nada. Com mais de um servidor, o limite passaria a ser por servidor, e aí eu usaria um Redis.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">Documento: no banco</dt>
            <dd className="text-slate-600">
              Quem enviou já recebeu a resposta e pode ter fechado a tela. O trabalho precisa sobreviver a um reinício, e por isso cada documento é uma linha em
              rag.jobs.
            </dd>
          </div>
        </dl>
      </StageSection>
    </div>
  );
};
