import type { Metodo, Origem } from '../tipos';

/** Os números desta aba são todos inventados para explicar. */
export const ORIGEM_METRICAS: Origem = 'didatico';

export const TIPOS_DE_METRICA = [
  { titulo: 'Métrica principal (North Star)', itens: ['pedidos de crédito resolvidos por mês'], depois: 'Mostra que o cliente recebeu valor.' },
  { titulo: 'Métricas que a movem', itens: ['pessoas que simulam', 'simulações que viram pedido', 'tempo até a decisão'] },
  { titulo: 'Métricas de proteção', itens: ['inadimplência', 'taxas com erro', 'reclamações'], depois: 'Se elas pioram, o ganho não vale.' },
];

export const FUNIL = [
  { nome: 'Abriram a conversa', pessoas: 10000 },
  { nome: 'Simularam', pessoas: 4000 },
  { nome: 'Enviaram o pedido', pessoas: 1200 },
  { nome: 'Foram aprovados', pessoas: 900 },
  { nome: 'Contrataram', pessoas: 720 },
];
export const NOTA_FUNIL = 'É aqui que eu começaria a investigar. O número diz onde, e a conversa com o usuário diz por quê.';

export const CONTAR_RESULTADO = [
  { titulo: 'Antes', texto: 'qual era o número, e em que período' },
  { titulo: 'Depois', texto: 'qual ficou, e em que período' },
  { titulo: 'Como medi', texto: 'grupo de controle ou antes e depois; o que mais mudou no período' },
  { titulo: 'Critério', texto: 'o que definimos, antes de começar, como sucesso' },
];

export const EXEMPLO_AB = { conversao: 10, aumento: 2, visitantesPorDia: 1000 };
export const NOTA_AB = 'Rode semanas completas, porque o comportamento muda entre dias úteis e fim de semana.';

export const METRICAS: Metodo[] = [
  {
    id: 'hipotese',
    titulo: 'Hipótese bem escrita',
    origem: 'didatico',
    oQueE: 'Uma aposta que pode dar errado.',
    quandoUsar: 'Antes de qualquer teste.',
    exemplo: [
      {
        tipo: 'texto',
        texto:
          '"Acreditamos que mostrar a parcela na conversa, para quem pede crédito pessoal, vai aumentar de 30% para 35% os pedidos enviados. Se ficar abaixo de 32%, não expandimos."',
      },
    ],
    cuidado: 'Sem o número que faz parar, é só torcida.',
  },
  {
    id: 'teste-nao-confirmou',
    titulo: 'E se o teste não confirmar?',
    origem: 'didatico',
    oQueE: 'A decisão de parar, ajustar ou tentar outro caminho.',
    quandoUsar: 'Quando o resultado contraria alguém importante.',
    exemplo: [
      {
        tipo: 'lista',
        numerada: true,
        itens: ['Conferir se o teste rodou certo.', 'Mostrar o critério combinado antes.', 'Dizer o que aprendemos.', 'Propor o próximo passo.'],
      },
    ],
    cuidado: 'Procurar um subgrupo que deu certo, depois do fato, é um jeito fácil de se enganar.',
  },
  {
    id: 'sem-controle',
    titulo: 'Sem grupo de controle',
    origem: 'didatico',
    oQueE: 'Comparar antes e depois quando não dá para dividir os usuários.',
    quandoUsar: 'Com base pequena, poucos clientes ou regra que vale para todos.',
    exemplo: [
      {
        tipo: 'texto',
        texto:
          'Usar o mesmo período do ano anterior, liberar em um cliente por vez e listar o que mais mudou, como campanhas e época do ano.',
      },
    ],
    cuidado: 'Diga "contribuiu para", e não "causou".',
  },
  {
    id: 'retencao-e-churn',
    titulo: 'Retenção e churn',
    origem: 'didatico',
    oQueE: 'Quantos ficam e quantos saem em um período.',
    quandoUsar: 'Em produto de uso recorrente ou assinatura.',
    exemplo: [{ tipo: 'texto', texto: '1.000 clientes no início do mês e 30 saíram. Churn de 3%, retenção de 97%.' }],
    cuidado: 'A média esconde grupos. Olhe por mês de entrada (análise de coorte).',
  },
  {
    id: 'nps-e-csat',
    titulo: 'Satisfação: NPS e CSAT',
    origem: 'didatico',
    oQueE: 'NPS mede recomendação. CSAT mede satisfação com uma interação.',
    quandoUsar: 'NPS para a relação como um todo, CSAT logo após o atendimento.',
    exemplo: [
      {
        tipo: 'pares',
        itens: [
          { rotulo: 'NPS', texto: '55% promotores menos 20% detratores = 35.' },
          { rotulo: 'CSAT', texto: '160 de 200 pessoas satisfeitas = 80%.' },
        ],
      },
    ],
    cuidado: 'A nota sozinha não explica. Leia os comentários.',
  },
  {
    id: 'aarrr-e-heart',
    titulo: 'Funil pirata e HEART',
    origem: 'didatico',
    oQueE: 'Dois roteiros para escolher métricas. AARRR olha o negócio; HEART olha a experiência.',
    quandoUsar: 'Quando o time não sabe o que medir.',
    exemplo: [
      {
        tipo: 'colunas',
        colunas: [
          { titulo: 'AARRR', itens: ['aquisição', 'ativação', 'retenção', 'recomendação', 'receita'] },
          { titulo: 'HEART', itens: ['satisfação', 'engajamento', 'adoção', 'retenção', 'sucesso na tarefa'] },
        ],
      },
    ],
    cuidado: 'Escolha duas ou três. Medir tudo é o mesmo que não medir.',
  },
];
