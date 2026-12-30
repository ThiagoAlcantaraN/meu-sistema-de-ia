import type { Metodo } from '../tipos';

export const PRODUTO_DE_IA: Metodo[] = [
  {
    id: 'precisa-de-ia',
    titulo: 'Precisa de IA?',
    origem: 'didatico',
    oQueE: 'A primeira pergunta, antes do modelo.',
    quandoUsar: 'Sempre que alguém pede "algo com IA".',
    exemplo: [
      {
        tipo: 'pares',
        itens: [
          { rotulo: 'Regra fixa e clara', texto: 'código comum.' },
          { rotulo: 'Texto livre, linguagem ou documento', texto: 'IA pode ajudar.' },
          { rotulo: 'Erro inaceitável', texto: 'IA sugere, e código ou pessoa confirma.' },
        ],
      },
    ],
    cuidado: 'Uma regra simples em código é mais barata e não inventa.',
  },
  {
    id: 'autonomia',
    titulo: 'Autonomia conforme o risco',
    origem: 'didatico',
    oQueE: 'Quanto maior o dano de um erro, mais controle humano.',
    quandoUsar: 'Ao definir o que a IA faz sozinha.',
    exemplo: [
      {
        tipo: 'regua',
        de: 'Risco menor',
        ate: 'Risco maior',
        pontos: [
          { titulo: 'Responder dúvida', texto: 'sozinha, com fonte.' },
          { titulo: 'Simular', texto: 'sozinha, com a taxa vinda do sistema.' },
          { titulo: 'Montar a proposta', texto: 'ela prepara, e a pessoa revisa.' },
          { titulo: 'Liberar valor alto', texto: 'a pessoa decide.' },
        ],
      },
    ],
    cuidado: 'A autonomia cresce com evidência, uma faixa por vez.',
  },
  {
    id: 'medir-qualidade',
    titulo: 'Como medir qualidade',
    origem: 'didatico',
    oQueE: 'Testes com perguntas e respostas corretas, chamados de evals.',
    quandoUsar: 'Antes de lançar e a cada mudança de modelo, prompt ou documento.',
    exemplo: [
      {
        tipo: 'lista',
        itens: [
          'Gabarito com perguntas verdadeiras, validado por quem entende do assunto.',
          'Se a nota cai, a mudança não sobe.',
          'Perguntas críticas não podem falhar nenhuma vez.',
        ],
      },
    ],
    cuidado: 'A média esconde o erro grave.',
  },
  {
    id: 'a-conta-fecha',
    titulo: 'A conta fecha?',
    origem: 'didatico',
    oQueE: 'Custo por conversa comparado ao valor que ela gera.',
    quandoUsar: 'Antes de abrir para todos.',
    exemplo: [
      {
        tipo: 'texto',
        texto: '50.000 conversas por mês a R$ 0,10 cada custam R$ 5.000 por mês. Compare com as horas economizadas e a receita a mais.',
      },
    ],
    cuidado: 'Sucesso aumenta o custo. Planeje modelo menor para pergunta simples e reaproveitamento de respostas.',
  },
  {
    id: 'quando-a-ia-erra',
    titulo: 'Quando a IA erra',
    origem: 'didatico',
    oQueE: 'O caminho de saída, desenhado desde o início.',
    quandoUsar: 'Em qualquer tela com IA.',
    exemplo: [
      {
        tipo: 'lista',
        itens: [
          'Dizer "não encontrei" em vez de chutar.',
          'Mostrar a fonte.',
          'Passar para uma pessoa sem perder a conversa.',
          'Registrar o erro para virar teste.',
        ],
      },
    ],
    cuidado: 'Uma resposta errada dita com segurança custa mais do que uma demora.',
  },
];
