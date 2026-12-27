import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { ragApi, type FaithfulnessClaim } from '../../api/ragApi';
import { EXAMPLE_QUESTIONS } from '../../data/exampleQuestions';
import { PLANTED, RECORDED_GUARDED } from '../../data/guardrailExample';
import { admittedGaps, checkedClaims, citedSources, guardedRunFrom, type GuardedRun } from '../../engine/guardrailCases';
import { replayable } from '../../engine/answerReplay';
import { dateTime } from './askRunLabels';
import { StageSection } from './StageSection';

/** A mesma pergunta que as etapas de Entendimento e Respostas usam. */
const EXAMPLE = EXAMPLE_QUESTIONS[0];

type Goal = 'alucinação' | 'regras' | 'dados' | 'acesso';

const GOALS: Record<Goal, { label: string; className: string }> = {
  alucinação: { label: 'Evita alucinação', className: 'bg-amber-100 text-amber-900' },
  regras: { label: 'Protege as regras', className: 'bg-slate-100 text-slate-700' },
  dados: { label: 'Protege dados pessoais', className: 'bg-slate-100 text-slate-700' },
  acesso: { label: 'Controla o acesso', className: 'bg-slate-100 text-slate-700' },
};

interface Guardrail {
  id: string;
  when: string;
  title: string;
  goal: Goal;
  how: string;
  /** O que aconteceu de verdade na pergunta de exemplo. */
  real: React.ReactNode;
  /** O que ele faz com um erro plantado. */
  planted: React.ReactNode;
}

const score = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Quote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="rounded-md bg-slate-100 px-2.5 py-1.5 text-slate-800">“{children}”</p>
);

const Claims: React.FC<{ claims: FaithfulnessClaim[] }> = ({ claims }) => (
  <ul className="space-y-2">
    {claims.map((c) => (
      <li key={c.claim} className="flex gap-2">
        {c.supported ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Com apoio" />
        ) : (
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-label="Sem apoio" />
        )}
        <div className="min-w-0">
          <p className="font-medium text-slate-900">
            {c.claim}{' '}
            <span className="font-mono text-3xs font-normal text-slate-500">
              {c.sources.map((n) => `Fonte\u00a0${n}`).join(', ')}
            </span>
          </p>
          <p className="text-slate-600">{c.reason}</p>
        </div>
      </li>
    ))}
  </ul>
);

function guardrailsOf(run: GuardedRun): Guardrail[] {
  const gaps = admittedGaps(run.answer);
  const cited = citedSources(run.answer);
  const supported = run.claims.filter((c) => c.supported).length;
  const { faithfulness } = PLANTED;
  return [
    {
      id: 'injection',
      when: 'Antes da busca',
      title: 'Prompt injection',
      goal: 'regras',
      how: 'Uma regra de código procura frases que tentam mudar as ordens do agente.',
      real: <p>A pergunta só fala do carro. Nenhuma tentativa de mudar as regras.</p>,
      planted: (
        <>
          <Quote>{PLANTED.injection.input}</Quote>
          <p>Para na entrada. Nem a Cohere nem o Claude são chamados.</p>
        </>
      ),
    },
    {
      id: 'pii',
      when: 'Antes da busca',
      title: 'Dados pessoais',
      goal: 'dados',
      how: 'Troco CPF, cartão e e-mail por uma etiqueta antes de a pergunta sair do servidor.',
      real: <p>Nenhum CPF, cartão ou e-mail na pergunta.</p>,
      planted: (
        <>
          <Quote>{PLANTED.pii.input}</Quote>
          <p>A pergunta segue, mas é isto que vai para a busca, para o modelo e para o registro:</p>
          <Quote>{PLANTED.pii.output}</Quote>
        </>
      ),
    },
    {
      id: 'ambiguous',
      when: 'Antes da busca',
      title: 'Pergunta sem contexto',
      goal: 'alucinação',
      how: 'Um modelo menor lê a conversa e completa a pergunta. Se não dá para saber do que se trata, pergunto de volta.',
      real: (
        <>
          <p>A frase não diz o score. Ele veio da conversa, e a busca recebeu a pergunta completa:</p>
          <Quote>{run.search}</Quote>
        </>
      ),
      planted: (
        <>
          <p>A mesma frase, sem a conversa antes. Em vez de chutar uma taxa, o agente devolve:</p>
          <Quote>{PLANTED.ambiguous.output}</Quote>
        </>
      ),
    },
    {
      id: 'access',
      when: 'Na busca',
      title: 'Controle de acesso',
      goal: 'acesso',
      how: 'O filtro de perfil está dentro da consulta SQL, antes de qualquer trecho ser escolhido.',
      real:
        run.blockedByAccess === null ? (
          <p>Esta execução não guardou quantos trechos ficaram de fora.</p>
        ) : run.blockedByAccess === 0 ? (
          <p>O documento é liberado para o cliente: os {run.searchable} trechos puderam ser pesquisados.</p>
        ) : (
          <p>
            {run.blockedByAccess} trechos ficaram fora da busca, porque o cliente não pode ler. Sobraram {run.searchable}.
          </p>
        ),
      planted: <p>Um trecho só da Diretoria nem vira candidato, então não chega ao prompt. Um teste automático confere isso a cada publicação.</p>,
    },
    {
      id: 'relevance',
      when: 'Na busca',
      title: 'Relevância mínima',
      goal: 'alucinação',
      how: 'Trecho com nota abaixo de 0,10 no reranking não vai para o modelo. Se nenhum passa, não há resposta.',
      real: (
        <p>
          {run.scores.length} trechos passaram. O melhor teve nota {score(Math.max(...run.scores))}, bem acima do mínimo.
        </p>
      ),
      planted: (
        <>
          <Quote>{PLANTED.relevance.input}</Quote>
          <p>
            O documento não fala de seguro, e a melhor nota foi {score(PLANTED.relevance.best)}. O agente diz que não
            encontrou, e o Claude nem é chamado para escrever.
          </p>
        </>
      ),
    },
    {
      id: 'prompt',
      when: 'Na escrita',
      title: 'Só o que está nos trechos',
      goal: 'alucinação',
      how: 'O prompt manda usar só os trechos, não supor e dizer o que falta.',
      real:
        gaps.length > 0 ? (
          <>
            <p>Foi aqui que ele deixou de inventar. A resposta avisou que os trechos não dizem:</p>
            <ul className="list-disc space-y-1 pl-4 text-slate-800">
              {gaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>Os trechos bastaram, e a resposta não precisou avisar que faltava algo.</p>
        ),
      planted: <p>Isto é uma instrução, não uma trava: o modelo pode desobedecer. Por isso existem as duas conferências seguintes.</p>,
    },
    {
      id: 'citations',
      when: 'Depois de escrever',
      title: 'Citações que existem',
      goal: 'alucinação',
      how: 'Uma regra de código confere se há citação e se cada [Fonte N] foi mesmo entregue ao modelo.',
      real: (
        <p>
          {cited.total} citações, todas válidas: {cited.sources.map((n) => `Fonte ${n}`).join(', ')}.
        </p>
      ),
      planted: (
        <p>
          Troquei uma citação por [Fonte {PLANTED.citations.fakeSource}]. Só havia 4 trechos, então a resposta é reprovada.
        </p>
      ),
    },
    {
      id: 'faithfulness',
      when: 'Depois de escrever',
      title: 'Fidelidade',
      goal: 'alucinação',
      how: 'Um segundo modelo separa a resposta em afirmações e procura cada uma nos trechos. Uma sem apoio já tira a resposta da tela.',
      real: (
        <>
          <p>
            {supported} de {run.claims.length} afirmações com apoio nos trechos. A resposta foi entregue.
          </p>
          <details>
            <summary className="cursor-pointer font-medium text-blue-700 hover:text-blue-900">Ver as {run.claims.length} afirmações</summary>
            <div className="mt-2">
              <Claims claims={run.claims} />
            </div>
          </details>
        </>
      ),
      planted: (
        <>
          <p>
            Na resposta certa, troquei <strong className="font-semibold text-slate-900">{faithfulness.right}</strong> por{' '}
            <strong className="font-semibold text-slate-900">{faithfulness.wrong}</strong>, que existe no documento, mas é a
            taxa de quem dá dois bens. Reprovada, com {faithfulness.unsupported.length} de {faithfulness.total} afirmações sem apoio:
          </p>
          <Claims claims={faithfulness.unsupported} />
          <p>
            A segunda eu não plantei: o conferente tinha aceitado a mesma frase na resposta certa. Ele também é um modelo e
            pode variar, então prefiro que erre barrando a que erre deixando passar.
          </p>
        </>
      ),
    },
  ];
}

/** Cada guardrail na pergunta de exemplo do Entendimento: o que conferiu nela e o que faz com um erro. */
export const GuardrailsOnExample: React.FC<{ ready: boolean }> = ({ ready }) => {
  /** null enquanto procuro a última execução, para a tela não trocar de resposta depois de aberta. */
  const [run, setRun] = useState<GuardedRun | null>(null);

  useEffect(() => {
    if (!ready) {
      setRun(RECORDED_GUARDED);
      return;
    }
    let active = true;
    ragApi
      .askRunsOf(EXAMPLE.question, EXAMPLE.profile)
      .then(async (list) => {
        const latest = list.find((r) => replayable(r) && checkedClaims(r));
        return latest ? guardedRunFrom(latest, await ragApi.query(latest.queryId!)) : null;
      })
      .catch(() => null)
      .then((found) => active && setRun(found ?? RECORDED_GUARDED));
    return () => {
      active = false;
    };
  }, [ready]);

  const guardrails = run ? guardrailsOf(run) : [];
  const against = guardrails.filter((g) => g.goal === 'alucinação').length;

  return (
    <StageSection
      step="7.1"
      title="Cada guardrail na pergunta do carro"
      description="É a mesma pergunta do Entendimento. De um lado, o que cada guardrail conferiu nela. Do outro, o que ele faz quando planto um erro de propósito."
    >
      {!run ? (
        <p className="text-2xs text-slate-500">Procurando a última vez que a pergunta foi feita…</p>
      ) : (
        <>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950">
            <p className="text-sm font-semibold">“{run.question}”</p>
            <p className="mt-1 text-xs leading-relaxed">
              Passou pelos {guardrails.length} guardrails e foi entregue, sem nada barrado. Destes, {against} existem para
              evitar alucinação. Execução de {dateTime(run.createdAt)}.
            </p>
          </div>

          <ol className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
            {guardrails.map((g, i) => (
              <li key={g.id} className="grid grid-cols-1 gap-4 py-5 text-xs leading-relaxed text-slate-600 lg:grid-cols-[15rem_1fr_1fr] lg:gap-6">
                <div className="min-w-0">
                  <p className="text-2xs text-slate-500">{g.when}</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {i + 1}. {g.title}
                  </p>
                  <span className={`mt-1.5 inline-block rounded px-2 py-0.5 text-2xs font-medium ${GOALS[g.goal].className}`}>
                    {GOALS[g.goal].label}
                  </span>
                  <p className="mt-2 text-2xs">{g.how}</p>
                </div>
                <div className="min-w-0 space-y-2">
                  <p className="flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Nesta pergunta
                  </p>
                  {g.real}
                </div>
                <div className="min-w-0 space-y-2">
                  <p className="flex items-center gap-1.5 font-semibold text-rose-800">
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Quando há um erro
                  </p>
                  {g.planted}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </StageSection>
  );
};
