import React from 'react';
import { ArrowDown, ArrowRight, DatabaseZap, Flag, MessageCircleQuestion, MessageSquare, SearchCode, ShieldCheck, type LucideIcon } from 'lucide-react';
import { RBAC_PERMISSIONS } from '../../../../shared/rbac/accessControl';
import { queryTerms } from '../../../../shared/search/textSearch';
import type { GraphNode } from '../../api/ragApi';
import { shortModel } from './askRunLabels';
import type { RunView } from './askRunView';
import { ChatBubbles } from './ChatBubbles';

const Stop: React.FC<{ Icon: LucideIcon; title: string; note?: string; highlight?: boolean; first?: boolean; children: React.ReactNode }> = ({
  Icon,
  title,
  note,
  highlight,
  first,
  children,
}) => (
  <li>
    {!first && <ArrowDown className="mx-auto my-1 h-4 w-4 text-blue-700" aria-hidden="true" />}
    <div className={`rounded-lg border p-3 ${highlight ? 'border-blue-300 bg-blue-50/60' : 'border-slate-200 bg-white'}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Icon className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
        <h3 className="text-xs font-semibold text-slate-900">{title}</h3>
        {note && <span className="ml-auto text-[11px] text-slate-500">{note}</span>}
      </div>
      <div className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-slate-700">{children}</div>
    </div>
  </li>
);

const Quote: React.FC<{ label: string; children: React.ReactNode; strong?: boolean }> = ({ label, children, strong }) => (
  <div className={`rounded-md border px-3 py-2 ${strong ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-slate-50'}`}>
    <p className="text-[11px] text-slate-600">{label}</p>
    <p className={strong ? 'font-medium text-blue-900' : 'text-slate-900'}>{children}</p>
  </div>
);

const seconds = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

/** O caminho de uma pergunta, parada por parada, desde que chegou até entrar na busca híbrida (ou parar antes dela). */
export const QuestionTrail: React.FC<{ run: RunView; onOpenSearch: (run: RunView) => void }> = ({ run, onOpenSearch }) => {
  const step = (node: GraphNode) => run.steps.find((s) => s.node === node);
  const note = (node: GraphNode) => {
    const s = step(node);
    return s && [shortModel(s.model), s.ms >= 100 ? seconds(s.ms) : ''].filter(Boolean).join(' · ');
  };
  const [entrada, analisar, cache, fila] = [step('entrada'), step('analisar'), step('cache'), step('fila')];
  const a = run.analysis;
  const rewritten = a && a.standaloneQuestion.trim() !== run.question.trim();
  const searched = a?.standaloneQuestion ?? run.question;
  const saved = run.cache?.status === 'hit' ? run.cache : null;

  return (
    <ol aria-label="Caminho da pergunta">
      <Stop first Icon={MessageSquare} title="A pergunta chegou assim" note={run.accessProfile}>
        <ChatBubbles turns={[...run.history, { role: 'user', text: run.question }]} current={run.history.length} />
      </Stop>

      {entrada && (
        <Stop Icon={ShieldCheck} title="Confiro se é segura" note={note('entrada')}>
          <p>{entrada.detail}</p>
        </Stop>
      )}

      {analisar && (
        <Stop Icon={MessageCircleQuestion} title="Desambiguo" note={note('analisar')}>
          {!a ? (
            <p>{analisar.detail}</p>
          ) : a.ambiguous ? (
            <p>Não dá para saber do que a pessoa fala, nem pela conversa. {a.reason}</p>
          ) : (
            <>
              {rewritten ? (
                <>
                  <p>Usei a conversa para completar a pergunta:</p>
                  <div className="grid items-center gap-1.5 sm:grid-cols-[1fr_auto_1.4fr]">
                    <Quote label="Antes">{run.question}</Quote>
                    <ArrowRight className="mx-auto h-4 w-4 rotate-90 text-blue-700 sm:rotate-0" aria-hidden="true" />
                    <Quote label="Depois" strong>
                      {a.standaloneQuestion}
                    </Quote>
                  </div>
                </>
              ) : (
                <p>Já dava para entender a pergunta sozinha, então ela segue igual.</p>
              )}
              <p className="text-slate-600">
                Também já decido quem vai responder. Aqui, {a.complexity === 'simples' ? 'simples: o modelo menor (Haiku)' : 'complexa: o modelo maior (Opus)'}. {a.reason}
              </p>
            </>
          )}
        </Stop>
      )}

      {cache && (
        <Stop Icon={DatabaseZap} title="Olho no cache se já respondi" note={note('cache')}>
          <p>{cache.detail}</p>
          {run.history.length > 0 && run.cache?.status === 'miss' && (
            <p>A resposta desta também não vai para o cache: ela dependeu da conversa de uma pessoa e não serviria para outra.</p>
          )}
          {run.cache?.matchedQuestion && (
            <p className="text-slate-600">
              {saved ? 'Pergunta que já tinha resposta' : 'A mais parecida que eu tinha'}: “{run.cache.matchedQuestion}”
            </p>
          )}
        </Stop>
      )}

      {fila ? (
        <Stop highlight Icon={SearchCode} title="O que chega na busca híbrida">
          <p>{fila.detail === 'Havia vaga: passou direto.' ? 'Havia vaga na fila, então entrou direto.' : `Na fila: ${fila.detail}`} A mesma pergunta segue de duas formas, uma para cada busca:</p>
          <Quote label="Pergunta" strong>
            {searched}
          </Quote>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
              <p className="text-[11px] text-slate-600">Para a busca por palavras: só os termos que importam</p>
              <p className="mt-1 flex flex-wrap gap-1">
                {queryTerms(searched).map((term) => (
                  <span key={term} className="rounded bg-slate-100 px-1.5 py-px font-mono text-[11px] text-slate-800">
                    {term}
                  </span>
                ))}
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
              <p className="text-[11px] text-slate-600">Para a busca por significado: o embedding da pergunta</p>
              <p className="mt-1">1024 números, gerados pelo mesmo modelo dos chunks, para eu poder comparar os dois.</p>
            </div>
          </div>
          <p>
            <span className="font-medium text-slate-900">Junto vai a permissão:</span> só procuro em chunks de {RBAC_PERMISSIONS[run.accessProfile]?.join(', ') ?? run.accessProfile}.
          </p>
          <button
            type="button"
            onClick={() => onOpenSearch(run)}
            className="inline-flex items-center gap-1 rounded-md border border-blue-700 bg-white px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-50"
          >
            Levar esta pergunta para a Busca híbrida <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </Stop>
      ) : (
        run.verdict && (
          <Stop highlight Icon={Flag} title="Parou aqui, antes da busca">
            <p>
              {saved
                ? `Entreguei a resposta que já estava conferida. Economizei a busca, a geração e a verificação${
                    saved.savedMs ? `: ${seconds(saved.savedMs)} de espera` : ''
                  }${saved.savedUsd ? ` e ${saved.savedUsd.toLocaleString('pt-BR', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 })}` : ''}.`
                : run.verdict === 'clarify'
                  ? 'Devolvi uma pergunta em vez de buscar no escuro e arriscar uma resposta errada.'
                  : run.verdict === 'blocked-input'
                    ? 'A pergunta não chegou a nenhum modelo nem aos documentos.'
                    : run.verdict === 'no-documents'
                      ? 'Não há documento marcado para consulta, então não havia onde buscar.'
                      : 'Algo falhou no caminho, e a pergunta não chegou à busca.'}
            </p>
            {run.clarification && (
              <ChatBubbles
                turns={[
                  { role: 'user', text: run.question },
                  { role: 'assistant', text: run.clarification },
                ]}
                current={1}
              />
            )}
          </Stop>
        )
      )}
    </ol>
  );
};
