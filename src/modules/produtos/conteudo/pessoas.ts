import type { Metodo } from '../tipos';

export const PESSOAS: Metodo[] = [
  {
    id: 'mapa-de-interessados',
    titulo: 'Mapa de interessados',
    origem: 'didatico',
    oQueE: 'Separar as pessoas por influência e interesse.',
    quandoUsar: 'No começo de iniciativas com várias áreas.',
    exemplo: [
      {
        tipo: 'matriz',
        quadrantes: [
          { eixos: 'muita influência, muito interesse', titulo: 'Decidir junto', texto: 'diretor de crédito' },
          { eixos: 'muita influência, pouco interesse', titulo: 'Manter satisfeito', texto: 'jurídico' },
          { eixos: 'pouca influência, muito interesse', titulo: 'Manter informado', texto: 'analistas' },
          { eixos: 'pouca influência, pouco interesse', titulo: 'Acompanhar', texto: 'demais áreas' },
        ],
      },
    ],
    cuidado: 'Quem usa todo dia tem pouca influência no papel e muita no sucesso.',
  },
  {
    id: 'daci',
    titulo: 'Quem decide? (DACI)',
    origem: 'didatico',
    oQueE: 'Quatro papéis: quem conduz, quem aprova, quem contribui e quem é informado.',
    quandoUsar: 'Quando a mesma decisão volta em toda reunião.',
    exemplo: [
      {
        tipo: 'pares',
        itens: [
          { rotulo: 'Decisão', texto: 'regra de taxa' },
          { rotulo: 'Conduz', texto: 'produto' },
          { rotulo: 'Aprova', texto: 'diretor de crédito' },
          { rotulo: 'Contribuem', texto: 'engenharia e risco' },
          { rotulo: 'Informados', texto: 'atendimento' },
        ],
      },
    ],
    cuidado: 'Uma pessoa só aprova. Com duas, ninguém decide.',
  },
  {
    id: 'dizer-nao',
    titulo: 'Dizer não',
    origem: 'didatico',
    oQueE: 'Recusar o pedido sem recusar a pessoa.',
    quandoUsar: 'Quando o pedido não cabe ou não serve ao objetivo.',
    exemplo: [
      {
        tipo: 'texto',
        texto:
          '"Entendi a dor. Hoje o foco é reduzir o tempo de decisão, e isso não ajuda nesse ponto. Se entrar agora, o resumo do pedido sai. Quer que a gente troque, ou revemos no fim do mês?"',
      },
    ],
    cuidado: '"Vou colocar no backlog" é um não disfarçado. As pessoas percebem.',
  },
  {
    id: 'nao-da-ou-nao-faz-sentido',
    titulo: '"Não dá" ou "não faz sentido"?',
    origem: 'didatico',
    oQueE: 'Separar o limite técnico da decisão de produto.',
    quandoUsar: 'Quando engenharia e negócio travam na mesma conversa.',
    exemplo: [
      {
        tipo: 'colunas',
        colunas: [
          { titulo: '"Não dá para fazer" pede outra pergunta', itens: ['Com que prazo e custo daria?'] },
          { titulo: '"Não faz sentido" pede', itens: ['Qual objetivo isso atende?'] },
        ],
      },
    ],
    cuidado: 'Usar a engenharia como desculpa para um não de produto tira a confiança do time.',
  },
  {
    id: 'resistencia',
    titulo: 'Resistência à mudança',
    origem: 'didatico',
    oQueE: 'Medo, em geral de perder espaço, que aparece como crítica à ferramenta.',
    quandoUsar: 'Ao levar automação ou IA para uma equipe.',
    exemplo: [
      {
        tipo: 'lista',
        itens: ['Ouvir o medo primeiro.', 'Chamar a equipe para validar.', 'Mostrar o que sai do dia dela.', 'Deixar claro quem decide.'],
      },
    ],
    cuidado: 'Não prometa o que não depende de você.',
    verCase: { texto: 'Veja no case 1', caseId: 'agente-de-credito' },
  },
  {
    id: 'atualizacao-lideranca',
    titulo: 'Atualização para a liderança',
    origem: 'didatico',
    oQueE: 'Um resumo que se lê em um minuto.',
    quandoUsar: 'Toda semana ou a cada marco.',
    exemplo: [
      {
        tipo: 'pares',
        itens: [
          { rotulo: 'Situação', texto: 'atenção' },
          { rotulo: 'Avançou', texto: 'simulação liberada para o grupo pequeno' },
          { rotulo: 'Resultado', texto: '34% das simulações viram pedido; a meta é 40%' },
          { rotulo: 'Risco', texto: 'o serviço de taxas ficou lento em horário de pico' },
          { rotulo: 'Decisão necessária', texto: 'adiar a expansão em uma semana. Preciso da resposta até quinta.' },
        ],
      },
    ],
    cuidado: 'Má notícia cedo é gestão. Tarde, é surpresa.',
  },
];
