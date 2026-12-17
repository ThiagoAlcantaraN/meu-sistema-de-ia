/**
 * Conteúdo da explicação arquitetural exibida na tela Arquitetura/SpecDrive:
 * a decisão de estilo arquitetural (no formato de um ADR) e a stack com o motivo
 * de cada escolha.
 */

export const ARCHITECTURE_DECISION = {
  id: 'ADR-001',
  title: 'Monólito modular',
  status: 'Aceita',
  context:
    'Produto de demonstração mantido por uma pessoa com apoio de IA, hospedado no plano gratuito do Azure App Service (uma instância). Os módulos compartilham o mesmo domínio (documentos, perfis de acesso, auditoria) e precisam evoluir rápido.',
  decision:
    'Uma única aplicação implantável: o servidor Express entrega a interface React e a API /api. Por dentro, o código é dividido em módulos com fronteiras claras (src/modules/*, src/shared, server/routes). O que é comum fica em shared; quando um módulo usa outro (o agente TAI reaproveita o motor do RAG), a dependência é explícita e numa só direção.',
  reasons: [
    'Um pipeline, um deploy e uma URL: operação simples e custo zero no plano F1.',
    'Sem chamadas de rede entre serviços: menos latência e menos pontos de falha.',
    'Tipos de domínio compartilhados (domain.ts) garantem contratos consistentes entre módulos.',
    'Refatorar entre módulos é barato enquanto o produto ainda está descobrindo seu formato.',
  ],
  tradeoffs: [
    'Todos os módulos escalam juntos: não dá para dar mais recursos só ao RAG.',
    'Um deploy publica tudo de uma vez; um erro afeta a aplicação inteira (mitigado pelo CI e pelo smoke test).',
    'As fronteiras entre módulos dependem de disciplina, não de isolamento físico.',
  ],
  evolution:
    'Extrair um serviço quando um módulo precisar escalar ou ser publicado de forma independente. Candidatos naturais: a ingestão do RAG (quando houver vetorização pesada) e os servidores MCP reais, que pelo próprio protocolo já rodam como processos separados.',
};

export const ARCHITECTURE_ALTERNATIVES: {
  option: string;
  chosen: boolean;
  cost: string;
  complexity: string;
  fit: string;
}[] = [
  {
    option: 'Monólito modular',
    chosen: true,
    cost: 'Zero (1 App Service F1)',
    complexity: 'Baixa: um deploy, um processo',
    fit: 'Ideal para uma equipe pequena e um domínio coeso',
  },
  {
    option: 'Microsserviços',
    chosen: false,
    cost: 'Maior: vários serviços, rede e observabilidade',
    complexity: 'Alta: contratos entre serviços, deploys coordenados',
    fit: 'Faz sentido com vários times ou escala desigual entre módulos',
  },
  {
    option: 'Site estático + funções serverless',
    chosen: false,
    cost: 'Baixo',
    complexity: 'Média: backend dividido em funções isoladas',
    fit: 'Bom para sites com pouca lógica no servidor; aqui a API do agente concentra a lógica',
  },
];

export interface StackItem {
  name: string;
  why: string;
}

export interface StackLayer {
  layer: string;
  items: StackItem[];
}

export const TECH_STACK: StackLayer[] = [
  {
    layer: 'Front-end',
    items: [
      { name: 'React 19', why: 'Interface em componentes reutilizáveis, um por tela e por parte da tela.' },
      { name: 'TypeScript', why: 'Contratos tipados entre módulos; erros aparecem antes de publicar.' },
      { name: 'Vite', why: 'Build e recarga rápidos durante o desenvolvimento.' },
      { name: 'Tailwind CSS', why: 'Visual consistente sem manter arquivos de CSS próprios.' },
    ],
  },
  {
    layer: 'Back-end',
    items: [
      { name: 'Node.js 24 LTS', why: 'Mesma linguagem do front-end e suporte de longo prazo no Azure.' },
      { name: 'Express', why: 'API enxuta (/api/health, /api/agent/chat e /api/rerank) que também entrega a interface e guarda as chaves de IA.' },
      { name: 'esbuild', why: 'Empacota o servidor num único arquivo para o deploy.' },
    ],
  },
  {
    layer: 'Inteligência artificial',
    items: [
      { name: 'Google Gemini (@google/genai)', why: 'Modelo chamado só no servidor, com a chave fora do navegador.' },
      { name: 'RAG próprio', why: 'Chunking, ranqueamento e filtro RBAC escritos à mão para mostrar cada etapa, sem banco vetorial.' },
      { name: 'MCP e Fine-tuning', why: 'Demonstrados como estratégia e contrato; integrações reais estão no roadmap.' },
    ],
  },
  {
    layer: 'Nuvem e DevOps',
    items: [
      { name: 'GitHub + GitHub Actions', why: 'Código público e validação automática a cada mudança.' },
      { name: 'Azure App Service (Linux)', why: 'Hospedagem gerenciada para Node, no plano gratuito.' },
      { name: 'Entra ID com OIDC', why: 'Deploy sem senha ou segredo guardado no GitHub.' },
      { name: 'Azure CLI (script)', why: 'Infraestrutura reproduzível com um comando.' },
    ],
  },
  {
    layer: 'Desenvolvimento com IA',
    items: [
      { name: 'Google AI Studio', why: 'Gerou o protótipo a partir da minha especificação.' },
      { name: 'Claude Code', why: 'Engenharia assistida: organização, pipeline, documentação e novas features.' },
    ],
  },
];

export const DEFINITION_OF_DONE = [
  'Critérios de aceite da história atendidos',
  'Checagem de tipos e build passando no CI',
  'Publicado na Azure com /api/health respondendo',
  'Nenhuma chave ou dado sensível no repositório',
  'README e documentação do módulo atualizados',
];
