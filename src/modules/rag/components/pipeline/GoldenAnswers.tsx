import React from 'react';
import { GOLDEN_CASES } from '../../data/goldenAnswers';
import { StageSection } from './StageSection';

const changed = GOLDEN_CASES.filter((c) => c.golden.v01.answer !== c.golden.v02.answer).length;

/** O gabarito inteiro, sempre na tela: não depende de rodada nem do banco. */
export const GoldenAnswers: React.FC = () => (
  <StageSection
    step="8.2"
    title="O gabarito: as perguntas e as respostas certas"
    description={`As respostas foram conferidas nos dois documentos. As ${GOLDEN_CASES.length} perguntas são sempre as mesmas, mas a resposta certa mudou em ${changed} delas quando a v02 chegou.`}
  >
    <div className="hidden gap-x-5 border-b border-slate-300 pb-2 text-2xs font-semibold text-slate-600 md:grid md:grid-cols-[2rem_1.2fr_1fr_1fr]">
      <span />
      <span>Pergunta</span>
      <span>Resposta certa na v01</span>
      <span>Resposta certa na v02</span>
    </div>
    <ol className="divide-y divide-slate-200 text-xs leading-relaxed">
      {GOLDEN_CASES.map((c, i) => (
        <li key={c.question} className="grid grid-cols-[2rem_1fr] gap-x-2 gap-y-1.5 py-3 md:grid-cols-[2rem_1.2fr_1fr_1fr] md:gap-x-5">
          <span className="font-mono text-slate-500">{i + 1}</span>
          <span className="font-semibold text-slate-900">{c.question}</span>
          {(['v01', 'v02'] as const).map((v) => (
            <span key={v} className="col-start-2 text-slate-700 md:col-start-auto">
              <span className="mr-1 font-mono text-3xs font-semibold text-slate-500 md:hidden">{v}</span>
              {v === 'v02' && c.golden.v01.answer === c.golden.v02.answer ? 'Continua igual.' : c.golden[v].answer}
            </span>
          ))}
        </li>
      ))}
    </ol>
  </StageSection>
);
