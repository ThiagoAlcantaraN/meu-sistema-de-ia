import type { Origem } from '../tipos';

/** Todos os blocos do roadmap são do produto fictício. */
export const ORIGEM_ROADMAP: Origem = 'didatico';

export const LINK_TAREFAS = 'O roadmap e o kanban deste próprio sistema estão em Gestão de tarefas.';

export const VISAO =
  'Para associados de cooperativas que precisam de crédito, o produto mostra na hora quanto dá para pegar e quanto custa. Diferente do atendimento por fila, a resposta é imediata e segue a política da cooperativa.';

export const COLUNAS = [
  {
    titulo: 'Agora',
    certeza: 'alta',
    itens: [
      { resultado: 'tirar dúvidas sem fila', iniciativa: 'respostas sobre as regras de crédito', metrica: 'dúvidas resolvidas sem atendente' },
      { resultado: 'nenhuma taxa errada', iniciativa: 'conferência das taxas por uma pessoa', metrica: 'taxas divergentes, com meta zero' },
    ],
  },
  {
    titulo: 'Próximo',
    certeza: 'média',
    itens: [
      { resultado: 'mais pedidos concluídos', iniciativa: 'simulação na conversa', metrica: 'simulações que viram pedido' },
      { resultado: 'analista decide mais rápido', iniciativa: 'resumo do pedido pronto', metrica: 'tempo entre pedido e decisão' },
    ],
  },
  {
    titulo: 'Depois',
    certeza: 'baixa',
    itens: [
      { resultado: 'atender o cliente antes do concorrente', iniciativa: 'oferta conforme o histórico', metrica: 'tempo até a primeira oferta' },
      { resultado: 'chegar a mais cooperativas', iniciativa: 'configuração feita pela própria cooperativa', metrica: 'tempo para ativar uma nova' },
    ],
  },
];
export const NOTA_COLUNAS = 'Quanto mais longe, menos detalhe. Data firme só para o que está em Agora.';

export const OKR = {
  objetivo: 'Tornar o pedido de crédito simples e confiável.',
  resultados: [
    'Subir de 30% para 40% as simulações que viram pedido.',
    'Reduzir de 24 para 8 horas o tempo entre pedido e decisão.',
    'Manter em zero as taxas exibidas com erro.',
  ],
  nota: '"Lançar o simulador" não é resultado-chave, é uma entrega. O resultado é o que muda por causa dela.',
};

export const CONDUCAO = [
  { quando: 'Toda semana', texto: 'olhar métricas e impedimentos com o time. Ajustar o Agora.' },
  { quando: 'A cada duas semanas', texto: 'mostrar o que foi entregue e ouvir quem usa.' },
  { quando: 'Todo mês', texto: 'rever o Próximo com as áreas. O que mudou na evidência?' },
  { quando: 'Todo trimestre', texto: 'rever objetivos com a liderança. Decidir o que sai, e não só o que entra.' },
];

export const MUDANCA = [
  'Dizer o que mudou, com o dado.',
  'Mostrar o que sai para o novo entrar.',
  'Dizer quem é afetado.',
  'Registrar a decisão e o motivo.',
];
