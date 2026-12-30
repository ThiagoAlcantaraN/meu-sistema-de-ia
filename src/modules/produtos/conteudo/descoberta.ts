import type { Metodo } from '../tipos';

export const INTRO_DESCOBERTA = 'Os exemplos desta aba usam um produto fictício de crédito para cooperativas.';

export const DESCOBERTA: Metodo[] = [
  {
    id: 'problema-antes-da-solucao',
    titulo: 'Problema antes da solução',
    origem: 'didatico',
    oQueE: 'Escrever a dor sem citar a funcionalidade.',
    quandoUsar: 'Sempre que o pedido já chega como solução ("quero um botão que...").',
    exemplo: [
      {
        tipo: 'colunas',
        colunas: [
          { titulo: 'Pedido', itens: ['"Precisamos de um chatbot."'] },
          {
            titulo: 'Problema',
            tom: 'bom',
            itens: ['"Quem pede empréstimo à noite só recebe resposta no dia seguinte, e parte dessas pessoas fecha com outro banco."'],
          },
        ],
      },
    ],
    cuidado: 'Se a frase só faz sentido com uma solução, ainda não é o problema.',
  },
  {
    id: 'entrevista',
    titulo: 'Entrevista com usuário',
    origem: 'didatico',
    oQueE: 'Conversa sobre o que a pessoa já fez, e não sobre o que ela acha que faria.',
    quandoUsar: 'Para entender uma dor nova ou um número que ninguém explica.',
    exemplo: [
      {
        tipo: 'lista',
        numerada: true,
        itens: [
          'Me conta a última vez que você pediu um empréstimo.',
          'O que você fez primeiro? E depois?',
          'Em que momento ficou difícil ou demorado?',
          'O que você fez para contornar?',
          'O que quase te fez desistir?',
          'Tem algo que eu não perguntei e deveria?',
        ],
      },
    ],
    cuidado: '"Você usaria isso?" quase sempre recebe um sim por educação. Pergunte sobre o passado.',
  },
  {
    id: 'arvore-de-oportunidades',
    titulo: 'Árvore de oportunidades',
    origem: 'didatico',
    oQueE: 'Um desenho que liga o resultado desejado às dores, às soluções e aos testes.',
    quandoUsar: 'Quando há muitas ideias soltas e é difícil dizer por que uma está na frente da outra.',
    exemplo: [
      {
        tipo: 'arvore',
        resultado: 'mais pessoas concluem o pedido de crédito',
        dores: [
          {
            dor: 'não sei quanto vou pagar',
            solucoes: [
              { solucao: 'simulação na conversa', teste: 'simulação feita à mão por um atendente, para 20 pessoas' },
              { solucao: 'tabela de exemplos', teste: 'protótipo com 5 pessoas' },
            ],
          },
          {
            dor: 'não sei quais documentos enviar',
            solucoes: [{ solucao: 'lista conforme o tipo de crédito', teste: 'mensagem pronta no atendimento atual' }],
          },
          {
            dor: 'não sei em que pé está o pedido',
            solucoes: [{ solucao: 'aviso a cada etapa', teste: 'aviso manual por uma semana' }],
          },
        ],
      },
    ],
    cuidado: 'A dor precisa vir de evidência, e não da reunião.',
  },
  {
    id: 'jobs-to-be-done',
    titulo: 'Jobs to be Done',
    origem: 'didatico',
    oQueE: 'Descrever o progresso que a pessoa busca em uma situação.',
    quandoUsar: 'Para sair de "perfil do cliente" e chegar ao motivo da escolha.',
    exemplo: [
      {
        tipo: 'texto',
        texto: '"Quando aparece uma despesa inesperada, quero saber na hora quanto posso pegar e quanto vou pagar, para decidir sem medo de me enrolar."',
      },
    ],
    cuidado: 'O concorrente pode não ser outro app. Pode ser pedir dinheiro a um parente.',
  },
  {
    id: 'quatro-riscos',
    titulo: 'Os quatro riscos',
    origem: 'didatico',
    oQueE: 'Quatro perguntas para testar antes de construir.',
    quandoUsar: 'Antes de comprometer o time com uma aposta grande.',
    exemplo: [
      {
        tipo: 'tabela',
        cabecalho: ['Risco', 'Pergunta', 'Como testar barato'],
        linhas: [
          ['Valor', 'Alguém quer isso?', 'Entrevista, página de teste'],
          ['Uso', 'A pessoa consegue usar?', 'Protótipo com 5 pessoas'],
          ['Viabilidade técnica', 'Dá para construir?', 'Prova de conceito curta'],
          ['Negócio', 'Vale para a empresa?', 'Conta de custo, jurídico, risco'],
        ],
      },
    ],
    cuidado: 'Comece pelo risco maior, e não pelo mais fácil de testar.',
  },
];
