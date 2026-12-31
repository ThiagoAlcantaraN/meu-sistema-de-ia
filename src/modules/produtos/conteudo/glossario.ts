export interface Termo {
  termo: string;
  texto: string;
}

export const GLOSSARIO: Termo[] = [
  { termo: 'AARRR', texto: 'aquisição, ativação, retenção, recomendação e receita.' },
  { termo: 'Backlog', texto: 'lista ordenada do que pode ser feito.' },
  { termo: 'CAC', texto: 'custo para conquistar um cliente.' },
  { termo: 'Churn', texto: 'parte dos clientes que saiu no período.' },
  { termo: 'Coorte', texto: 'grupo que começou no mesmo período, acompanhado ao longo do tempo.' },
  { termo: 'Critério de aceite', texto: 'condição que precisa ser verdadeira para a história estar pronta.' },
  { termo: 'CSAT', texto: 'satisfação com uma interação.' },
  { termo: 'DACI', texto: 'papéis em uma decisão: conduz, aprova, contribui, é informado.' },
  { termo: 'Definition of Done', texto: 'o combinado do que é estar pronto.' },
  { termo: 'Definition of Ready', texto: 'o que uma história precisa ter para começar.' },
  { termo: 'Delivery', texto: 'construir e entregar a solução.' },
  { termo: 'Discovery', texto: 'descobrir o problema certo antes de construir.' },
  { termo: 'Downstream', texto: 'construir, testar, liberar e acompanhar.' },
  { termo: 'Engenharia reversa', texto: 'descobrir a regra a partir do sistema que já existe.' },
  { termo: 'Épico', texto: 'entrega grande, dividida em histórias.' },
  { termo: 'Feature flag', texto: 'chave que liga ou desliga uma função sem nova publicação.' },
  { termo: 'Go-to-market', texto: 'plano para levar o produto ao público.' },
  { termo: 'HEART', texto: 'cinco lentes para medir a experiência.' },
  { termo: 'Hipótese', texto: 'aposta que pode ser testada e pode dar errado.' },
  { termo: 'Homologação', texto: 'ambiente e momento em que a área testa e aprova.' },
  { termo: 'INVEST', texto: 'seis qualidades de uma boa história.' },
  { termo: 'Jobs to be Done', texto: 'o progresso que a pessoa busca em uma situação.' },
  { termo: 'Kanban', texto: 'fluxo visual com limite de trabalho em andamento.' },
  { termo: 'KPI', texto: 'indicador importante, acompanhado sempre.' },
  { termo: 'Lead time', texto: 'tempo entre o pedido e a entrega.' },
  { termo: 'LTV', texto: 'valor que um cliente gera durante toda a relação.' },
  { termo: 'Métrica de proteção', texto: 'número que não pode piorar enquanto outro melhora.' },
  { termo: 'Métrica de vaidade', texto: 'número que cresce e não ajuda a decidir.' },
  { termo: 'MVP', texto: 'menor versão que responde a uma dúvida com uso de verdade.' },
  { termo: 'North Star', texto: 'métrica principal, ligada ao valor entregue ao cliente.' },
  { termo: 'NPS', texto: 'promotores menos detratores.' },
  { termo: 'OKR', texto: 'objetivo e resultados que mostram se ele foi atingido.' },
  { termo: 'Persona', texto: 'retrato de um tipo de usuário, baseado em pesquisa.' },
  { termo: 'Ponto de compromisso', texto: 'momento em que o time assume a entrega. Antes dele, tudo é opção.' },
  { termo: 'PRD', texto: 'documento que explica o quê e por quê.' },
  { termo: 'Product-market fit', texto: 'quando o produto atende bem uma necessidade forte do mercado.' },
  { termo: 'Requisito funcional', texto: 'o que o sistema faz.' },
  { termo: 'Requisito não funcional', texto: 'como ele se comporta: tempo, segurança, disponibilidade.' },
  { termo: 'RICE', texto: 'alcance x impacto x confiança, dividido por esforço.' },
  { termo: 'Rollback', texto: 'voltar para a versão anterior.' },
  { termo: 'Scrum', texto: 'trabalho em ciclos curtos, com papéis e reuniões definidos.' },
  { termo: 'Spec-driven development', texto: 'escrever a especificação primeiro e usá-la para guiar a construção, com IA ou sem.' },
  { termo: 'Stakeholder', texto: 'quem afeta o produto ou é afetado por ele.' },
  { termo: 'Teste A/B', texto: 'comparar duas versões com grupos sorteados.' },
  { termo: 'Time to value', texto: 'tempo até o cliente sentir o primeiro benefício.' },
  { termo: 'Trade-off', texto: 'o que se abre mão ao escolher.' },
  { termo: 'Upstream', texto: 'o que vem antes do código: entender, escolher e detalhar.' },
  { termo: 'WIP', texto: 'trabalho em andamento.' },
];

const semAcento = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Procura no termo e na explicação, sem ligar para acento nem maiúscula. */
export function buscarTermos(busca: string): Termo[] {
  const alvo = semAcento(busca.trim());
  return GLOSSARIO.filter((t) => semAcento(`${t.termo} ${t.texto}`).includes(alvo));
}
