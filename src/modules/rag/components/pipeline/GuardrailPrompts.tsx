import React from 'react';
import { ChevronRight, Code2, MessageSquareText } from 'lucide-react';
import {
  ANALYSIS_SYSTEM,
  buildSystemInstruction,
  CITATION_PATTERN,
  INJECTION_PATTERNS,
  MIN_RERANK_SCORE,
  PII_RULES,
  VERIFIER_SYSTEM,
} from '../../../../shared/guardrails/definitions';
import { EXAMPLE_PROFILE } from '../../data/exampleQuestions';
import { StageSection } from './StageSection';

interface Item {
  title: string;
  /** Qual guardrail da lista de cima ele sustenta. */
  guardrail: string;
  what: string;
  content: string;
}

const PROMPTS: Item[] = [
  {
    title: 'Entender a pergunta antes de buscar',
    guardrail: 'Pergunta sem contexto',
    what: 'Vai para um modelo menor. Se não dá para saber do que a pessoa fala, ele pergunta de volta.',
    content: ANALYSIS_SYSTEM,
  },
  {
    title: 'Escrever só com o que está nos trechos',
    guardrail: 'Só o que está nos trechos',
    what: 'Vai para o modelo que escreve a resposta. Este é o texto para o perfil Cliente.',
    content: buildSystemInstruction(EXAMPLE_PROFILE),
  },
  {
    title: 'Conferir cada afirmação da resposta',
    guardrail: 'Fidelidade',
    what: 'Vai para um segundo modelo, que não escreveu a resposta e só procura o que ficou sem apoio.',
    content: VERIFIER_SYSTEM,
  },
];

const RULES: Item[] = [
  {
    title: 'Barrar quem tenta mudar as regras',
    guardrail: 'Prompt injection',
    what: 'Procura frases conhecidas na pergunta. Se uma aparece, nenhum modelo é chamado.',
    content: INJECTION_PATTERNS.map((p) => `A pergunta ${p.reason}:\n${p.pattern}`).join('\n\n'),
  },
  {
    title: 'Esconder dados pessoais',
    guardrail: 'Dados pessoais',
    what: 'Troca cada dado por uma etiqueta antes de a pergunta sair do servidor.',
    content: PII_RULES.map((r) => `${r.label} vira ${r.mask}:\n${r.pattern}`).join('\n\n'),
  },
  {
    title: 'Buscar só o que o perfil pode ler',
    guardrail: 'Controle de acesso',
    what: 'É um filtro dentro da consulta SQL. $3 é a lista de permissões de quem pergunta.',
    content: 'access_profile = ANY($3)',
  },
  {
    title: 'Descartar trecho pouco relevante',
    guardrail: 'Relevância mínima',
    what: 'Se nenhum trecho alcança a nota, o agente diz que não encontrou.',
    content: `nota do reranking >= ${MIN_RERANK_SCORE}`,
  },
  {
    title: 'Exigir citação que existe',
    guardrail: 'Citações que existem',
    what: 'Acha as citações na resposta e confere se cada número é de um trecho que foi entregue ao modelo.',
    content: `${CITATION_PATTERN}\n\nReprova se não houver nenhuma citação ou se N for maior que o total de trechos.`,
  },
];

const List: React.FC<{ title: string; help: string; items: Item[]; Icon: typeof Code2 }> = ({ title, help, items, Icon }) => (
  <div>
    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
      <Icon className="h-4 w-4 text-blue-700" aria-hidden="true" />
      {title}
    </h3>
    <p className="mt-0.5 text-2xs text-slate-500">{help}</p>
    <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200">
      {items.map((item) => (
        <li key={item.title}>
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-90" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-xs font-medium text-slate-900">{item.title}</span>
                <span className="block text-2xs text-slate-500">Guardrail: {item.guardrail}</span>
              </span>
            </summary>
            <div className="px-3 pb-3 sm:pl-10">
              <p className="text-2xs leading-relaxed text-slate-600">{item.what}</p>
              <pre className="mt-2 whitespace-pre-wrap rounded-md bg-slate-100 p-3 font-mono text-2xs leading-relaxed text-slate-800 [overflow-wrap:anywhere]">
                {item.content}
              </pre>
            </div>
          </details>
        </li>
      ))}
    </ul>
  </div>
);

/** O que está escrito dentro de cada guardrail. O texto vem do mesmo arquivo que o servidor usa. */
export const GuardrailPrompts: React.FC = () => (
  <StageSection
    step="7.2"
    title="Os prompts que criei como guardrails"
    description="Nem todo guardrail é prompt. Dos oito, três são prompts e cinco são regras de código. Clique em um para ler o que está dentro."
  >
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 [&>div]:min-w-0">
      <List
        title={`${PROMPTS.length} prompts`}
        help="Entendem o sentido do texto, mas o modelo pode errar ou desobedecer."
        items={PROMPTS}
        Icon={MessageSquareText}
      />
      <List
        title={`${RULES.length} regras de código`}
        help="Dão sempre o mesmo resultado e não custam nada, mas só pegam o que eu previ."
        items={RULES}
        Icon={Code2}
      />
    </div>
  </StageSection>
);
