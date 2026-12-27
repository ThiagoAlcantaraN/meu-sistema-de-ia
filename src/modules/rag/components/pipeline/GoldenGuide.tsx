import React from 'react';
import { GOLDEN_CASES } from '../../data/goldenAnswers';
import { StageSection } from './StageSection';

const STEPS = [
  {
    title: '1. Eu defino a resposta certa',
    text: 'Para cada pergunta, confiro no documento qual é a resposta. Isso é o gabarito, e é a parte que precisa de uma pessoa.',
  },
  {
    title: '2. As mesmas perguntas rodam sempre',
    text: 'Se elas mudassem a cada rodada, eu não saberia se a nota caiu por causa do sistema ou da pergunta.',
  },
  {
    title: '3. Um juiz compara',
    text: 'O agente nunca escreve com as mesmas palavras. Outro modelo diz se a resposta bate com o gabarito no que importa.',
  },
  {
    title: '4. Eu confiro o juiz',
    text: 'Marco acertou ou errou e vejo em quantas ele deu a mesma nota. Se concorda quase sempre, posso olhar só uma amostra.',
  },
];

const ROUNDS = [
  { name: 'Ponto de partida', documents: 'Só a v01', golden: 'v01', right: 10, expected: 'É a nota que serve de comparação.' },
  {
    name: 'Documento novo sem tirar o antigo',
    documents: 'v01 e v02',
    golden: 'v02',
    right: 7,
    expected: 'As duas versões disputam os mesmos 4 lugares no prompt. Numa pergunta vieram dois valores; em outras duas, o trecho que respondia ficou de fora.',
  },
  { name: 'Só o documento que vale', documents: 'Só a v02', golden: 'v02', right: 10, expected: 'Sem a regra antiga na base, a nota volta.' },
];

/** De onde vem a certeza dos Evals: o gabarito, o juiz e as três rodadas que mostram a nota cair e voltar. */
export const GoldenGuide: React.FC = () => (
  <StageSection
    step="8.1"
    title="Como eu sei que a resposta está certa"
    description="A IA não sabe sozinha quando acerta. Alguém precisa dizer antes qual é a resposta certa, e aí dá para medir a cada mudança."
  >
    <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {STEPS.map((s) => (
        <li key={s.title} className="rounded-lg border border-slate-200 p-3">
          <p className="text-xs font-semibold text-slate-900">{s.title}</p>
          <p className="mt-1 text-2xs leading-relaxed text-slate-600">{s.text}</p>
        </li>
      ))}
    </ol>

    <h3 className="mt-5 text-xs font-semibold text-slate-900">As três rodadas que mostram a nota piorar e melhorar</h3>
    <p className="mt-0.5 text-2xs text-slate-500">Simulei as três em 27/12/2026, num banco separado do site, com os modelos de verdade e a nota do juiz. Para repetir aqui, a
      coluna Consultar, na etapa Documento, escolhe quais versões entram.</p>
    <ol className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 text-2xs">
      {ROUNDS.map((r, i) => (
        <li key={r.name} className="grid gap-x-4 gap-y-0.5 px-3 py-2.5 md:grid-cols-[13rem_9rem_7rem_5rem_1fr]">
          <span className="font-semibold text-slate-900">
            {i + 1}. {r.name}
          </span>
          <span className="text-slate-700">Consulta: {r.documents}</span>
          <span className="text-slate-700">Gabarito: {r.golden}</span>
          <span className="font-semibold text-slate-900">
            {r.right} de {GOLDEN_CASES.length}
          </span>
          <span className="text-slate-600">{r.expected}</span>
        </li>
      ))}
    </ol>
  </StageSection>
);
