import type { Metodo, Origem } from '../tipos';

export const IMPACTOS = [
  { valor: 3, rotulo: '3 (enorme)' },
  { valor: 2, rotulo: '2 (alto)' },
  { valor: 1, rotulo: '1 (médio)' },
  { valor: 0.5, rotulo: '0,5 (baixo)' },
  { valor: 0.25, rotulo: '0,25 (mínimo)' },
];
export const CONFIANCAS = [
  { valor: 1, rotulo: '100%' },
  { valor: 0.8, rotulo: '80%' },
  { valor: 0.5, rotulo: '50%' },
];

export const ORIGEM_RICE: Origem = 'didatico';
export const INICIATIVAS = [
  { nome: 'Responder dúvidas sobre regras', alcance: 6000, impacto: 1, confianca: 1, esforco: 3 },
  { nome: 'Simulação na conversa', alcance: 4000, impacto: 2, confianca: 0.8, esforco: 4 },
  { nome: 'Lembrete de proposta parada', alcance: 1500, impacto: 1, confianca: 0.8, esforco: 1 },
  { nome: 'Oferta conforme o histórico', alcance: 800, impacto: 3, confianca: 0.5, esforco: 6 },
  { nome: 'Painel para o gestor', alcance: 100, impacto: 1, confianca: 0.8, esforco: 2 },
];
export const NOTA_RICE =
  'A nota abre a conversa, e não encerra. Obrigação legal, dependência e risco podem mudar a ordem. O importante é dizer o motivo.';

export const PRIORIZACAO: Metodo[] = [
  {
    id: 'valor-esforco',
    titulo: 'Valor x Esforço',
    origem: 'didatico',
    oQueE: 'Um quadro de quatro partes para separar rápido.',
    quandoUsar: 'Em reunião, com muitas ideias e pouco tempo.',
    exemplo: [
      {
        tipo: 'matriz',
        quadrantes: [
          { eixos: 'valor alto, esforço baixo', titulo: 'Fazer já', texto: 'lembrete de proposta parada' },
          { eixos: 'valor alto, esforço alto', titulo: 'Planejar', texto: 'simulação na conversa' },
          { eixos: 'valor baixo, esforço baixo', titulo: 'Encaixar se sobrar tempo', texto: 'trocar textos da tela' },
          { eixos: 'valor baixo, esforço alto', titulo: 'Evitar', texto: 'refazer o visual inteiro' },
        ],
      },
    ],
    cuidado: 'Sem alguém técnico na sala, o esforço é chute.',
  },
  {
    id: 'moscow',
    titulo: 'MoSCoW',
    origem: 'didatico',
    oQueE: 'Separar o escopo em precisa ter, deveria ter, poderia ter e não terá agora.',
    quandoUsar: 'Para fechar o escopo de uma entrega com data.',
    exemplo: [
      {
        tipo: 'pares',
        itens: [
          { rotulo: 'Precisa', texto: 'parcela e taxa corretas' },
          { rotulo: 'Deveria', texto: 'enviar o pedido ao analista' },
          { rotulo: 'Poderia', texto: 'comparar dois prazos' },
          { rotulo: 'Não agora', texto: 'crédito com garantia' },
        ],
      },
    ],
    cuidado: 'Se tudo é "precisa ter", nada foi priorizado.',
  },
  {
    id: 'kano',
    titulo: 'Kano',
    origem: 'didatico',
    oQueE: 'Separar o básico, o que satisfaz quanto mais tiver e o que encanta.',
    quandoUsar: 'Para equilibrar o essencial e o diferencial.',
    exemplo: [
      {
        tipo: 'pares',
        itens: [
          { rotulo: 'Básico', texto: 'taxa correta' },
          { rotulo: 'Quanto mais, melhor', texto: 'rapidez da resposta' },
          { rotulo: 'Encanta', texto: 'sugerir um prazo que cabe no orçamento' },
        ],
      },
    ],
    cuidado: 'O que encanta hoje vira básico amanhã.',
  },
  {
    id: 'custo-do-atraso',
    titulo: 'Custo do atraso',
    origem: 'didatico',
    oQueE: 'Perguntar quanto se perde a cada mês sem a entrega.',
    quandoUsar: 'Quando duas iniciativas valem parecido.',
    exemplo: [
      {
        tipo: 'colunas',
        colunas: [
          { titulo: 'A', itens: ['Vale R$ 30 mil por mês e leva 3 meses: 30 / 3 = 10.'] },
          { titulo: 'B', tom: 'bom', itens: ['Vale R$ 20 mil por mês e leva 1 mês: 20 / 1 = 20.'], depois: 'B vai primeiro.' },
        ],
      },
    ],
    cuidado: 'O valor é uma estimativa. Mostre de onde saiu.',
  },
];

export const QUAL_USAR = [
  ['Muitas ideias com dados de alcance', 'RICE'],
  ['Decisão rápida em reunião', 'Valor x Esforço'],
  ['Data fixa, escopo flexível', 'MoSCoW'],
  ['Equilibrar básico e diferencial', 'Kano'],
  ['Valores parecidos, prazos diferentes', 'Custo do atraso'],
];
