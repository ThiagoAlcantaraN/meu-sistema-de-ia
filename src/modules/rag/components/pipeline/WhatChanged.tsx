import React, { useEffect, useState } from 'react';
import { AlertTriangle, FileDiff } from 'lucide-react';
import { ragApi, type DocumentSummary } from '../../api/ragApi';
import { CHANGE_DATE, CHUNK_CHANGES, RULE_CHANGES, SCENARIOS } from '../../data/documentChange';
import { EXAMPLE_PROFILE, EXAMPLE_QUESTIONS } from '../../data/exampleQuestions';
import type { GoldenVersion } from '../../data/goldenAnswers';

const Version: React.FC<{ v: GoldenVersion }> = ({ v }) => (
  <span className={`rounded px-1.5 py-0.5 font-mono text-3xs font-semibold ${v === 'v02' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-900'}`}>{v}</span>
);

/** Uma linha por item, com o valor em cada versão. No celular, os valores ficam embaixo do nome. */
const Compare: React.FC<{ rows: { name: string; v01: React.ReactNode; v02: React.ReactNode }[] }> = ({ rows }) => (
  <ul className="divide-y divide-slate-200 border-y border-slate-200">
    {rows.map((r) => (
      <li key={r.name} className="grid grid-cols-2 gap-x-4 gap-y-1 py-2 md:grid-cols-[1.3fr_1fr_1fr]">
        <span className="col-span-2 font-medium text-slate-900 md:col-span-1">{r.name}</span>
        {(['v01', 'v02'] as const).map((v) => (
          <span key={v} className={v === 'v02' ? 'text-slate-900' : 'text-slate-600'}>
            <Version v={v} /> {r[v]}
          </span>
        ))}
      </li>
    ))}
  </ul>
);

const Scenarios: React.FC<{ children: (s: (typeof SCENARIOS)[number]) => React.ReactNode }> = ({ children }) => (
  <>
    <p>
      A pergunta é “{EXAMPLE_QUESTIONS[0].question}”, de quem tem score 720. Simulei em {CHANGE_DATE}, num banco separado do site.
    </p>
    <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
      {SCENARIOS.map((s) => (
        <div key={s.label} className="min-w-0">
          <p className="font-semibold text-slate-900">{s.label}</p>
          <div className="mt-1.5">{children(s)}</div>
        </div>
      ))}
    </div>
  </>
);

interface Change {
  /** O que mudou, em uma frase. */
  title: string;
  text: React.ReactNode;
  evidence?: { label: string; content: React.ReactNode };
}

const CHANGES: Record<string, Change> = {
  ingest: {
    title: 'A política de crédito ganhou uma versão nova',
    text: 'Taxas, prazos e estados com desconto mudaram. Como o arquivo tem outro nome, ele entrou como um segundo documento, e o antigo continuou sendo consultado até alguém desmarcar.',
    evidence: {
      label: 'Ver as regras que mudaram',
      content: <Compare rows={RULE_CHANGES.map((r) => ({ name: r.rule, v01: r.v01, v02: r.v02 }))} />,
    },
  },
  'document-queue': {
    title: 'Só o documento novo passou pela fila',
    text: 'A v02 entrou, virou trechos e embeddings, e a v01 ficou como estava. Não precisei refazer o que já existia.',
  },
  chunking: {
    title: 'De 34 para 35 trechos, e nenhum com o texto igual ao antigo',
    text: 'A regra nova sobre veículos virou um trecho só dela. Os demais mudaram de texto, então a v02 inteira precisou de embeddings novos.',
    evidence: {
      label: 'Ver os trechos por parte do documento',
      content: <Compare rows={CHUNK_CHANGES.map((c) => ({ name: c.section, v01: c.v01, v02: c.v02 }))} />,
    },
  },
  understand: {
    title: 'O documento novo não muda esta etapa',
    text: 'Ela lê a pergunta e a conversa, nunca o documento. Mas a conversa de exemplo cita 2,89% sem garantia, que era a taxa da v01. Na simulação com a v02, o agente percebeu e corrigiu para 3,15%.',
  },
  cache: {
    title: 'As respostas guardadas deixaram de valer',
    text: 'Cada resposta fica ligada aos documentos que estavam na consulta. Entrou a v02, mudou o conjunto, e as perguntas voltaram a passar pela busca. Sem isso, o cache continuaria devolvendo a taxa antiga.',
  },
  'question-queue': {
    title: 'O documento novo não muda esta etapa',
    text: 'A fila só controla quantas perguntas rodam ao mesmo tempo. O que muda é que, com o cache vazio, mais perguntas passam por ela no começo.',
  },
  search: {
    title: 'As duas versões passaram a disputar a mesma busca',
    text: 'Os textos são muito parecidos, e a busca não sabe qual versão vale. Com as duas marcadas, mais da metade dos candidatos ainda era da antiga.',
    evidence: {
      label: 'Ver de onde vieram os candidatos',
      content: (
        <Scenarios>
          {({ candidates: c }) => {
            const total = c.v01 + c.v02;
            return (
              <>
                <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                  {c.v01 > 0 && <span className="bg-amber-600" style={{ width: `${(c.v01 / total) * 100}%` }} />}
                  {c.v02 > 0 && <span className="bg-blue-600" style={{ width: `${(c.v02 / total) * 100}%` }} />}
                </div>
                <p className="mt-1.5">
                  {total} candidatos: {[c.v01 && `${c.v01} da v01`, c.v02 && `${c.v02} da v02`].filter(Boolean).join(' e ')}.
                </p>
              </>
            );
          }}
        </Scenarios>
      ),
    },
  },
  rerank: {
    title: 'Com as duas versões, a regra antiga ficou em primeiro',
    text: 'O reranking mede o quanto o trecho combina com a pergunta, não se ele ainda vale. A regra da v01 cita “veículo quitado”, que combina com “meu carro”. A da v02 só fala em “bem”.',
    evidence: {
      label: 'Ver os 4 trechos que foram para o prompt',
      content: (
        <Scenarios>
          {({ top }) => (
            <ol className="space-y-1.5">
              {top.map((t, i) => (
                <li key={t.version + t.heading} className="flex items-baseline gap-2">
                  <span className="font-mono text-slate-500">{i + 1}</span>
                  <Version v={t.version} />
                  <span className="min-w-0 flex-1">{t.heading}</span>
                  <span className="font-mono text-slate-500">{t.score.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                </li>
              ))}
            </ol>
          )}
        </Scenarios>
      ),
    },
  },
  streaming: {
    title: 'A mesma pergunta, outra taxa',
    text: 'Com um documento só, a resposta é direta. Com os dois, o agente às vezes acerta e explica a mudança, e às vezes mostra as duas taxas sem dizer qual vale.',
    evidence: {
      label: 'Ver as três respostas',
      content: <Scenarios>
          {({ answer, note }) => (
            <>
              <p className="rounded-md bg-slate-100 px-2.5 py-2 text-slate-800">“{answer}”</p>
              {note && <p className="mt-1.5 text-2xs text-slate-500">{note}</p>}
            </>
          )}
        </Scenarios>,
    },
  },
  answer: {
    title: 'Nenhum guardrail sabe qual versão vale',
    text: 'Se a v01 continua marcada, responder 1,79% passa em todos: a citação existe e a taxa está escrita no trecho. Quem evita esse erro é tirar o documento antigo da consulta. Quem descobre é o gabarito dos Evals.',
  },
  evals: {
    title: 'A nota caiu com as duas versões e voltou quando tirei a antiga',
    text: 'Foi para isso que escrevi um gabarito para cada versão: as perguntas são as mesmas, mas a resposta certa mudou em 9 das 10.',
  },
  observe: {
    title: 'O que passei a acompanhar depois da troca',
    text: 'As perguntas feitas antes da v02 continuam aqui com a resposta que valia naquele dia. Nas novas, olho os votos negativos e as que ficaram sem trecho, que são o primeiro sinal de que a troca quebrou alguma coisa.',
  },
};

/** O documento novo que o cliente ainda não pode ler por inteiro. Só o dono recebe o aviso, porque só ele resolve. */
function useBlockedChunks(documents: DocumentSummary[], owner: boolean) {
  const [blocked, setBlocked] = useState<{ title: string; count: number; total: number } | null>(null);
  const current = documents.find((d) => d.active && /v02/i.test(d.file_name));
  const id = owner ? current?.id : undefined;
  useEffect(() => {
    setBlocked(null);
    if (!id) return;
    let active = true;
    ragApi
      .getDocument(id)
      .then(({ document, chunks }) => {
        const count = chunks.filter((c) => c.access_profile !== EXAMPLE_PROFILE).length;
        if (active && count > 0) setBlocked({ title: document.title, count, total: chunks.length });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [id, documents]);
  return blocked;
}

/** O que a segunda versão do documento mudou na etapa aberta. */
export const WhatChanged: React.FC<{ stage: string; documents: DocumentSummary[]; owner: boolean }> = ({ stage, documents, owner }) => {
  const blocked = useBlockedChunks(documents, owner);
  const change = CHANGES[stage];
  if (!change) return null;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 text-xs leading-relaxed text-slate-600" aria-label="O que mudou com a v02">
      <p className="flex items-center gap-1.5 text-2xs font-semibold text-blue-700">
        <FileDiff className="h-4 w-4" aria-hidden="true" />
        O que mudou com a v02 do documento
      </p>
      <h2 className="mt-1 text-sm font-semibold text-slate-900">{change.title}</h2>
      <p className="mt-0.5 max-w-3xl">{change.text}</p>
      {change.evidence && (
        <details key={stage} className="mt-2">
          <summary className="cursor-pointer font-medium text-blue-700 hover:text-blue-900">{change.evidence.label}</summary>
          <div className="mt-3">{change.evidence.content}</div>
        </details>
      )}
      {blocked && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900" role="status">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            O perfil Cliente ainda não lê {blocked.count} dos {blocked.total} trechos de “{blocked.title}”, então as perguntas de exemplo
            e os Evals não usam esses trechos. Para liberar, abra o documento no Chunking e reindexe com o perfil Cliente.
          </span>
        </p>
      )}
    </section>
  );
};
