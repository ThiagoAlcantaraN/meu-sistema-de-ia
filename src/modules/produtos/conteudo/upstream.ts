export const FRASE =
  'Upstream é tudo o que acontece antes do código: entender o problema, escolher o que vale e detalhar até ficar pronto para construir.';
export const COMPARACAO = {
  cabecalho: ['Upstream', 'Downstream'],
  linhas: [
    ['Pergunta: estamos construindo a coisa certa?', 'Pergunta: estamos construindo do jeito certo?'],
    ['Entender, escolher, detalhar', 'Construir, testar, liberar, acompanhar'],
    ['Sai: card pronto para desenvolver', 'Sai: produto funcionando em uso'],
    ['Descartar uma ideia é um bom resultado', 'Descartar aqui custa caro'],
  ],
};
export const COM_IA = 'A IA constrói rápido. Se o card estiver errado, ela só chega mais rápido ao lugar errado.';

export interface Cartao {
  id: string;
  titulo: string;
  falta: string;
  proximo: string;
  /** O item que tem o card completo na etapa 6 do workflow. */
  temCard?: boolean;
}

export const COLUNAS: Array<{ nome: string; pergunta: string; limite: string; cartoes: Cartao[] }> = [
  {
    nome: 'Entrada',
    pergunta: 'Que problema isso resolve, e de quem?',
    limite: 'Sem limite',
    cartoes: [
      {
        id: 'planilha',
        titulo: 'Exportar extrato para planilha',
        falta: 'Saber quem precisa e para quê',
        proximo: 'Conversa de 20 minutos com o atendimento',
      },
    ],
  },
  {
    nome: 'Entender',
    pergunta: 'Temos evidência, e vale fazer agora?',
    limite: 'Limite: 3',
    cartoes: [
      {
        id: 'h4',
        titulo: 'H4. Auditoria consulta os registros de acesso',
        falta: 'Definir por quanto tempo guardar os registros',
        proximo: 'Decisão da auditoria',
      },
    ],
  },
  {
    nome: 'Detalhar',
    pergunta: 'Regras, exceções e critérios estão claros?',
    limite: 'Limite: 3',
    cartoes: [
      { id: 'h3', titulo: 'H3. Exportar o extrato em PDF', falta: 'Modelo do documento aprovado', proximo: 'Validar um desenho com uma analista' },
    ],
  },
  {
    nome: 'Pronto',
    pergunta: 'O time consegue começar sem perguntar nada?',
    limite: 'Limite: 5',
    cartoes: [
      { id: 'h1', titulo: 'H1. Buscar um cliente da minha carteira', falta: 'Nada', proximo: 'Entra na sprint 1' },
      { id: 'h2', titulo: 'H2. Consultar saldo e extrato', falta: 'Nada', proximo: 'Entra na sprint 1', temCard: true },
    ],
  },
];
export const MOMENTO = 'Momento: planejamento da sprint 1';
export const COMPROMISSO = 'Antes desta linha é opção: pode mudar ou sair. Depois dela, o time se comprometeu a entregar.';
export const DESCARTADOS = [{ titulo: 'Botão de imprimir em formulário contínuo', motivo: 'ninguém usa mais.' }];

export const CAMINHO_DA_IDEIA = [
  { titulo: 'Entrada', texto: 'O pedido chegou assim: "Refazer a tela de consulta igual à antiga."' },
  {
    titulo: 'Entender',
    texto:
      'Na conversa, a analista contou que abre duas janelas para responder a uma pergunta só. O problema não era a tela velha, era trocar de janela com o cliente esperando.',
  },
  {
    titulo: 'Detalhar',
    texto:
      'O código mostrou o limite de 90 dias, que ninguém lembrava. A auditoria pediu o registro das consultas. As regras ganharam número e critério de aceite.',
  },
  { titulo: 'Pronto', texto: 'O desenvolvedor e a IA leram o card e não tiveram dúvidas. Entrou na sprint 1.' },
];
export const FIM_DA_IDEIA = 'O pedido era copiar a tela. O card entrega uma consulta em um lugar só.';

export const SINAIS = {
  cabecalho: ['Sinal', 'O que costuma significar', 'O que fazer'],
  linhas: [
    ['O time para no meio para perguntar regra', 'O card passou cedo demais', 'Rever a pergunta da coluna Detalhar'],
    ['O time fica sem card pronto', 'Pouco upstream', 'Manter cards prontos para 1 ou 2 sprints'],
    ['Há cards prontos para meses', 'Upstream demais, e o detalhe envelhece', 'Parar de detalhar e voltar a entender'],
    ['Nada é descartado', 'Ninguém está escolhendo', 'Perguntar o valor antes de detalhar'],
  ],
};
