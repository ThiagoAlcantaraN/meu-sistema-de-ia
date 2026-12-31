import type { Origem } from '../tipos';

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

export const ORIGEM_CALCULADORAS: Origem = 'didatico';
export const INICIATIVAS = [
  { nome: 'Responder dúvidas sobre regras', alcance: 6000, impacto: 1, confianca: 1, esforco: 3 },
  { nome: 'Simulação na conversa', alcance: 4000, impacto: 2, confianca: 0.8, esforco: 4 },
  { nome: 'Lembrete de proposta parada', alcance: 1500, impacto: 1, confianca: 0.8, esforco: 1 },
  { nome: 'Oferta conforme o histórico', alcance: 800, impacto: 3, confianca: 0.5, esforco: 6 },
  { nome: 'Painel para o gestor', alcance: 100, impacto: 1, confianca: 0.8, esforco: 2 },
];
export const NOTA_RICE =
  'A nota abre a conversa, e não encerra. Obrigação legal, dependência e risco podem mudar a ordem. O importante é dizer o motivo.';

export const EXEMPLO_AB = { conversao: 10, aumento: 2, visitantesPorDia: 1000 };
export const NOTA_AB = 'Rode semanas completas, porque o comportamento muda entre dias úteis e fim de semana.';
