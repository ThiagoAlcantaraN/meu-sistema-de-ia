import type { AbaId } from '../tipos';

export const ABERTURA =
  'Trabalho na ponte entre negócio e tecnologia. Comecei como desenvolvedor, segui para produto e projetos e nunca larguei a área técnica. Nos últimos 4 anos, levei IA generativa para produtos usados no dia a dia. Aqui estão os cases, os métodos e como cada um funciona na prática.';

export const CICLO: Array<{ etapa: string; pergunta: string; sai: string; aba: AbaId }> = [
  { etapa: 'Entender', pergunta: 'Qual é a dor, e de quem?', sai: 'Problema descrito com evidência', aba: 'descoberta' },
  { etapa: 'Escolher', pergunta: 'Vale resolver isso agora?', sai: 'Prioridade justificada', aba: 'priorizacao' },
  { etapa: 'Planejar', pergunta: 'Em que ordem, e por quê?', sai: 'Roadmap por resultado', aba: 'roadmap' },
  { etapa: 'Detalhar', pergunta: 'O que é o mínimo que já ajuda?', sai: 'Histórias e critérios de aceite', aba: 'historias' },
  { etapa: 'Entregar', pergunta: 'Como liberar com pouco risco?', sai: 'Piloto e expansão por etapas', aba: 'historias' },
  { etapa: 'Medir', pergunta: 'Melhorou mesmo?', sai: 'Antes, depois e critério', aba: 'metricas' },
  { etapa: 'Aprender', pergunta: 'Continuar, ajustar ou parar?', sai: 'Decisão registrada', aba: 'metricas' },
];

export const PERGUNTAS = ['Aumenta a receita?', 'Reduz o custo?', 'Melhora o uso?'];
export const DEPOIS_DAS_PERGUNTAS =
  'Se a resposta for não para as três, a ideia volta para a conversa. Se for sim, comparo o ganho com o custo de fazer.';

export const DESTAQUE = {
  origem: 'real',
  numero: '+30%',
  texto: 'de receita bruta com empréstimos no terceiro mês do piloto, em uma cooperativa de crédito.',
  caseId: 'agente-de-credito',
} as const;
