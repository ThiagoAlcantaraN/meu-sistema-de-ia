import type { Metodo, Origem } from '../tipos';

export const HISTORIA = {
  origem: 'didatico' as Origem,
  titulo: 'Simular empréstimo na conversa',
  historia: 'Como associado, quero simular um empréstimo na conversa, para decidir sem esperar um atendente.',
  contexto: 'A dúvida mais comum antes do pedido é o valor da parcela. Hoje a resposta depende de um atendente livre.',
  criterios: [
    { dado: 'que estou logado', quando: 'informo valor e número de parcelas', entao: 'vejo a parcela, a taxa e o total a pagar.' },
    { dado: 'que peço um valor acima do meu limite', quando: 'simulo', entao: 'vejo o limite e a opção de falar com um atendente.' },
    {
      dado: 'que o serviço de taxas está fora do ar',
      quando: 'simulo',
      entao: 'sou avisado e encaminhado a um atendente, sem ver nenhuma taxa estimada.',
    },
    { dado: 'que vi uma simulação', quando: 'escolho seguir', entao: 'o pedido é criado uma única vez, mesmo que eu toque duas vezes.' },
  ],
  foraDoEscopo: 'contratação automática, crédito com garantia.',
  comoSaberemos: 'mais simulações viram pedido, e nenhuma taxa exibida difere da tabela oficial.',
  dependencias: 'tabela de taxas aprovada, login no portal.',
  nota: 'O critério 3 é o que costuma ser esquecido: o que acontece quando algo falha.',
};

export const HISTORIAS: Metodo[] = [
  {
    id: 'invest',
    titulo: 'INVEST',
    origem: 'didatico',
    oQueE: 'Seis perguntas para saber se a história está boa.',
    quandoUsar: 'Antes de levar a história para o planejamento.',
    exemplo: [
      {
        tipo: 'pares',
        itens: [
          { rotulo: 'I · Independente', texto: 'Dá para entregar sozinha?' },
          { rotulo: 'N · Negociável', texto: 'Há espaço para conversar?' },
          { rotulo: 'V · Valiosa', texto: 'Alguém ganha algo?' },
          { rotulo: 'E · Estimável', texto: 'O time consegue estimar?' },
          { rotulo: 'S · Pequena (small)', texto: 'Cabe em um ciclo?' },
          { rotulo: 'T · Testável', texto: 'Dá para provar que está pronta?' },
        ],
      },
    ],
    cuidado: '"Criar a tabela no banco" não é história. É uma tarefa dentro de uma.',
  },
  {
    id: 'quebrar-entrega',
    titulo: 'Quebrar uma entrega grande',
    origem: 'didatico',
    oQueE: 'Cortar em fatias que já ajudam alguém, em vez de cortar por camada técnica.',
    quandoUsar: 'Quando a estimativa passa de um ciclo ou depende de muitas áreas.',
    exemplo: [
      {
        tipo: 'colunas',
        colunas: [
          { titulo: 'Por camada (ruim)', tom: 'ruim', numerada: true, itens: ['banco', 'API', 'tela'], depois: 'Ninguém usa nada até o fim.' },
          {
            titulo: 'Por valor (bom)',
            tom: 'bom',
            numerada: true,
            itens: [
              'simular um tipo de crédito com taxa fixa',
              'usar a taxa conforme o perfil',
              'enviar o pedido ao analista',
              'incluir crédito com garantia',
            ],
          },
        ],
      },
    ],
    cuidado: 'A primeira fatia deve atacar a maior dúvida, e não a parte mais fácil.',
  },
  {
    id: 'mvp',
    titulo: 'MVP',
    origem: 'didatico',
    oQueE: 'A menor versão que responde a uma dúvida importante com uso de verdade.',
    quandoUsar: 'Quando construir tudo sai caro e a hipótese ainda não foi provada.',
    exemplo: [
      {
        tipo: 'pares',
        itens: [
          { rotulo: 'Hipótese', texto: '"se a pessoa vê a parcela na hora, ela pede mais"' },
          { rotulo: 'MVP', texto: 'simulação para um tipo de crédito e um grupo pequeno, com um atendente acompanhando.' },
        ],
      },
    ],
    cuidado: 'MVP não é versão malfeita. No que ele promete fazer, precisa funcionar bem.',
  },
  {
    id: 'prd',
    titulo: 'Documento de produto em uma página',
    origem: 'didatico',
    oQueE: 'O PRD curto, que alinha todo mundo antes de começar.',
    quandoUsar: 'Em iniciativas com mais de uma área envolvida.',
    exemplo: [
      {
        tipo: 'lista',
        itens: [
          'Problema e evidência.',
          'Para quem.',
          'Resultado esperado e métrica.',
          'O que entra.',
          'O que não entra.',
          'Riscos e como reduzir.',
          'Áreas envolvidas e quem decide.',
          'Plano de liberação.',
          'Perguntas em aberto.',
        ],
      },
    ],
    cuidado: 'O campo mais útil é "o que não entra".',
  },
  {
    id: 'liberar-aos-poucos',
    titulo: 'Liberar aos poucos',
    origem: 'didatico',
    oQueE: 'Abrir a novidade por etapas, com critério para avançar ou voltar.',
    quandoUsar: 'Quando o erro custa caro ou o comportamento é difícil de prever.',
    exemplo: [
      {
        tipo: 'escada',
        degraus: [
          { titulo: 'Time interno.', avanca: 'Avança se nenhum erro grave aparecer.' },
          { titulo: 'Grupo pequeno, com acompanhamento diário.', avanca: 'Avança se a métrica principal não piorar.' },
          { titulo: 'Metade dos usuários.', avanca: 'Avança se o resultado se mantiver.' },
          { titulo: 'Todos, com plano de volta pronto.' },
        ],
      },
    ],
    cuidado: 'O critério é definido antes. Depois do resultado, todo número parece bom.',
  },
  {
    id: 'pronto',
    titulo: 'Pronto para começar, pronto para entregar',
    origem: 'didatico',
    oQueE: 'Dois combinados do time, conhecidos como Definition of Ready e Definition of Done.',
    quandoUsar: 'Quando histórias voltam muito ou "pronto" significa uma coisa para cada pessoa.',
    exemplo: [
      {
        tipo: 'colunas',
        colunas: [
          { titulo: 'Pronto para começar', itens: ['problema claro', 'critérios de aceite escritos', 'dependências conhecidas', 'desenho validado'] },
          {
            titulo: 'Pronto para entregar',
            itens: ['critérios atendidos', 'testes passando', 'revisão feita', 'métrica sendo registrada', 'área avisada'],
          },
        ],
      },
    ],
    cuidado: 'É um combinado para ajudar, e não uma barreira burocrática.',
  },
];
