import type { ReplayStory } from '../engine/answerReplay';

/**
 * A pergunta de exemplo do Entendimento, gravada em 27/12/2026: busca, reranking e tempos são dessa execução.
 * A resposta é do mesmo modelo, com os mesmos trechos. Vale até haver uma execução mais nova com a resposta gravada no banco.
 */
export const RECORDED_ANSWER: ReplayStory = {
  createdAt: '2026-12-27T19:29:26.462Z',
  search: 'Qual a taxa de um empréstimo com score 720 (risco R3) se eu der meu carro em garantia?',
  candidates: 24,
  top: [
    {
      chunk: 27,
      heading: '3.2 Regra 2 — Crédito com Garantia Única (1 Bem)',
      previousRank: 17,
      score: 0.552,
      content:
        'Aplicável quando o solicitante vincula um único bem elegível à operação, como um veículo quitado, um imóvel urbano regularizado ou uma aplicação financeira em renda fixa na instituição. A redução de risco permite a aplicação da taxa base de referência de 1,79% a.m. (faixa R3), com prazo estendido de até 60 meses. O valor financiado não pode ultrapassar 70% do valor de avaliação do bem para as faixas R1 a R3.',
    },
    { chunk: 12, heading: '2. Matriz de Precificação, Risco e Alçadas (R1 a R7)', previousRank: 5, score: 0.442, content: '' },
    { chunk: 11, heading: '2. Matriz de Precificação, Risco e Alçadas (R1 a R7)', previousRank: 8, score: 0.427, content: '' },
    { chunk: 10, heading: '2. Matriz de Precificação, Risco e Alçadas (R1 a R7)', previousRank: 2, score: 0.426, content: '' },
  ],
  answer: `Com score 720 (risco R3) e o carro como garantia, a **taxa base é de 1,79% ao mês** [Fonte 1][Fonte 3].

**Condições dessa modalidade (garantia de 1 bem):**
- **O carro precisa estar quitado** [Fonte 1].
- **Spread:** 0,45% ao mês [Fonte 3].
- **Prazo máximo:** 60 meses [Fonte 1][Fonte 3].
- **Valor máximo:** até 70% do valor de avaliação do carro [Fonte 1][Fonte 3].
- **Teto do empréstimo:** R$ 300.000 [Fonte 3].
- **Quem aprova:** Gerência de Agência [Fonte 3].

**Comparação:**
- Sem garantia, a taxa base é de 2,89% ao mês [Fonte 4].
- Com mais de uma garantia, a taxa base cai para 1,29% ao mês [Fonte 2].

**O que os trechos não informam:**
- Como a taxa base e o spread se combinam no custo final.
- Se existem outras tarifas ou encargos.`,
  times: { firstMs: 4849, writtenMs: 8372, totalMs: 13932 },
};
