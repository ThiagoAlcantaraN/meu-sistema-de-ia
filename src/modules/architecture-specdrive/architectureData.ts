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
    'Produto de demonstração que mantenho sozinho com apoio de IA, hospedado no plano gratuito do Azure App Service (uma instância). Os módulos compartilham o mesmo domínio (documentos, perfis de acesso, auditoria) e precisam evoluir rápido.',
  decision:
    'Montei uma única aplicação implantável: o servidor Express entrega a interface React e a API /api. Por dentro, dividi o código em módulos com fronteiras claras (src/modules/*, src/shared, server/routes). O que é comum fica em shared; quando um módulo usa outro (o agente TAI reaproveita o motor do RAG), deixo a dependência explícita e numa só direção.',
  reasons: [
    'Um pipeline, um deploy e uma URL: operação simples e custo zero no plano F1.',
    'Sem chamadas de rede entre serviços: menos latência e menos pontos de falha.',
    'Centralizei os tipos de domínio em domain.ts para manter contratos consistentes entre módulos.',
    'Refatorar entre módulos é barato enquanto o produto ainda está descobrindo seu formato.',
  ],
  tradeoffs: [
    'Todos os módulos escalam juntos: não dá para dar mais recursos só ao RAG.',
    'Um deploy publica tudo de uma vez; um erro afeta a aplicação inteira (mitigado pelo CI e pelo smoke test).',
    'As fronteiras entre módulos dependem da minha disciplina, não de isolamento físico.',
  ],
  evolution:
    'Extraio um serviço quando um módulo precisar escalar ou ser publicado de forma independente. Os candidatos que já identifiquei: a ingestão do RAG (quando houver vetorização pesada) e os servidores MCP reais, que pelo próprio protocolo já rodam como processos separados.',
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
      { name: 'React 19', why: 'Escolhi para montar a interface em componentes reutilizáveis, um por tela e por parte da tela.' },
      { name: 'TypeScript', why: 'Tipei os contratos entre módulos para pegar os erros antes de publicar.' },
      { name: 'Vite', why: 'Build e recarga rápidos enquanto desenvolvo.' },
      { name: 'Tailwind CSS', why: 'Mantenho o visual consistente sem arquivos de CSS próprios.' },
    ],
  },
  {
    layer: 'Back-end',
    items: [
      { name: 'Node.js 24 LTS', why: 'Escolhi pela mesma linguagem do front-end e pelo suporte de longo prazo no Azure.' },
      { name: 'Express', why: 'Montei uma API enxuta (/api/health, /api/rag, /api/agent/chat e o servidor MCP em /mcp) que também entrega a interface e guarda as chaves de IA.' },
      { name: 'esbuild', why: 'Uso para empacotar o servidor num único arquivo para o deploy.' },
    ],
  },
  {
    layer: 'Inteligência artificial',
    items: [
      { name: 'Claude (@anthropic-ai/sdk)', why: 'Chamo o modelo só no servidor, com a chave fora do navegador.' },
      { name: 'RAG próprio', why: 'Escrevi à mão o chunking, a busca híbrida no PostgreSQL com pgvector e o filtro RBAC dentro do SQL, para mostrar cada etapa.' },
      { name: 'MCP e Fine-tuning', why: 'O MCP é real: um servidor em /mcp com duas APIs públicas como tools. No fine-tuning não há treino: comparo o mesmo modelo sem e com exemplos no prompt, em chamadas reais.' },
    ],
  },
  {
    layer: 'Nuvem e DevOps',
    items: [
      { name: 'GitHub + GitHub Actions', why: 'Deixei o código público, com validação automática a cada mudança.' },
      { name: 'Azure App Service (Linux)', why: 'Escolhi pela hospedagem gerenciada para Node, no plano gratuito.' },
      { name: 'Entra ID com OIDC', why: 'Configurei o deploy sem senha nem segredo guardado no GitHub.' },
      { name: 'Azure CLI (script)', why: 'Deixei a infraestrutura reproduzível com um comando.' },
    ],
  },
  {
    layer: 'Desenvolvimento com IA',
    items: [
      { name: 'Google AI Studio', why: 'Gerou o protótipo a partir da minha especificação.' },
      { name: 'Claude Code', why: 'Uso como engenharia assistida: organização, pipeline, documentação e novas features.' },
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
