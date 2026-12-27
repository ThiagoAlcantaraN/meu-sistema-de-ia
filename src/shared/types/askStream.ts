export interface QuestionAnalysis {
  ambiguous: boolean;
  /** A pergunta reescrita para ser entendida sem o histórico. */
  standaloneQuestion: string;
  /** Pergunta de volta ao usuário, quando a original é ambígua. */
  clarification: string;
  complexity: 'simples' | 'complexa';
  reason: string;
}

/**
 * O que o servidor transmite enquanto responde (POST /api/rag/ask com
 * Accept: text/event-stream). Cada evento é uma linha `data:` com este JSON.
 *
 * O texto chega antes da verificação de fidelidade, por isso é um rascunho até o
 * `done`: só o resultado final vale, e ele pode trazer um aviso no lugar do texto.
 */
export type AskStreamEvent<Result> =
  /** Um nó do grafo começou. */
  | { type: 'node'; node: string }
  /** Um nó terminou: o que decidiu e quanto tempo levou. */
  | { type: 'step'; step: { node: string; ms: number; detail: string; next: string; model?: string } }
  /** Como a pergunta foi entendida: chega antes da busca, para a tela mostrar o que segue adiante. */
  | { type: 'analysis'; analysis: QuestionAnalysis }
  /** Mais um pedaço da resposta, ainda não conferido. */
  | { type: 'text'; text: string }
  /** O rascunho foi reprovado e outro vai ser escrito: apague o que chegou até aqui. */
  | { type: 'reset' }
  | { type: 'done'; result: Result }
  /** Falhou no meio: o rascunho não vale. */
  | { type: 'error'; error: string };

/** O que sai do grafo durante a execução; o `done` e o `error` são da rota. */
export type AskProgress = Exclude<AskStreamEvent<never>, { type: 'done' } | { type: 'error' }>;
