/**
 * Backlog SpecDrive do próprio projeto "Meu sistema de IA".
 *
 * É o histórico real de como o produto foi idealizado, dividido e entregue.
 * As histórias concluídas apontam para os commits que as entregaram.
 * A cada evolução do projeto, novas histórias são adicionadas aqui.
 */
import type { Epic, Feature, Release, UserStory } from './types';

const REPO = 'https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia';
const commit = (hash: string, label?: string) => ({
  label: label ?? `commit ${hash}`,
  url: `${REPO}/commit/${hash}`,
});
const file = (path: string, label?: string) => ({
  label: label ?? path,
  url: `${REPO}/blob/main/${path}`,
});
const folder = (path: string, label?: string) => ({
  label: label ?? path,
  url: `${REPO}/tree/main/${path}`,
});

export const RELEASES: Release[] = [
  {
    id: 'R0',
    name: 'Protótipo',
    goal: 'Validar a ideia: uma plataforma única para demonstrar técnicas de IA aplicada.',
  },
  {
    id: 'R1',
    name: 'Fundação e publicação',
    goal: 'Colocar o produto no ar com segurança, versionamento e entrega contínua.',
  },
  {
    id: 'R2',
    name: 'Portfólio técnico',
    goal: 'Transformar o sistema numa vitrine legível para recrutadores e entrevistadores.',
  },
  {
    id: 'R3',
    name: 'Perfil profissional',
    goal: 'Apresentar quem eu sou, minha trajetória e os projetos ligados a cada módulo.',
  },
  {
    id: 'R4',
    name: 'IA em produção',
    goal: 'Trocar as simulações por integrações reais e persistência.',
  },
];

export const EPICS: Epic[] = [
  {
    id: 'EP-01',
    title: 'Plataforma de demonstração de IA',
    goal: 'Ter, numa só aplicação, módulos que mostram RAG, MCP, Fine-tuning e governança funcionando.',
    releaseId: 'R0',
    color: 'violet',
  },
  {
    id: 'EP-02',
    title: 'Engenharia e entrega contínua',
    goal: 'Repositório público seguro e deploy automático na Azure a cada mudança.',
    releaseId: 'R1',
    color: 'blue',
  },
  {
    id: 'EP-03',
    title: 'Portfólio técnico',
    goal: 'Código, documentação e telas que expliquem as decisões técnicas e de produto.',
    releaseId: 'R2',
    color: 'emerald',
  },
  {
    id: 'EP-04',
    title: 'Perfil profissional',
    goal: 'Contar minha história profissional e conectar cada experiência ao que o sistema demonstra.',
    releaseId: 'R3',
    color: 'amber',
  },
  {
    id: 'EP-05',
    title: 'IA em produção',
    goal: 'Respostas reais do modelo, ferramentas MCP conectadas e dados persistidos.',
    releaseId: 'R4',
    color: 'rose',
  },
];

export const FEATURES: Feature[] = [
  // EP-01
  { id: 'FT-01.1', epicId: 'EP-01', title: 'Shell e navegação modular', description: 'Home, menu lateral e uma tela por módulo.' },
  { id: 'FT-01.2', epicId: 'EP-01', title: 'Pipeline RAG com RBAC', description: 'Ingestão, chunking, recuperação filtrada por perfil e respostas com citação.' },
  { id: 'FT-01.3', epicId: 'EP-01', title: 'Agente conversacional TAI', description: 'Robô flutuante que entende intenções e aciona os módulos.' },
  { id: 'FT-01.4', epicId: 'EP-01', title: 'Módulos MCP e Fine-tuning', description: 'Demonstração de ferramentas MCP e da estratégia de ajuste de modelo.' },
  // EP-02
  { id: 'FT-02.1', epicId: 'EP-02', title: 'Repositório público seguro', description: 'Nenhum segredo versionado e documentação de execução.' },
  { id: 'FT-02.2', epicId: 'EP-02', title: 'Pipeline CI/CD', description: 'Validação em todo push e deploy automático da main.' },
  { id: 'FT-02.3', epicId: 'EP-02', title: 'Infraestrutura Azure', description: 'App Service provisionado por script, com login sem senha (OIDC).' },
  // EP-03
  { id: 'FT-03.1', epicId: 'EP-03', title: 'Código legível para entrevistas', description: 'Estrutura por módulo, fácil de navegar ao vivo.' },
  { id: 'FT-03.2', epicId: 'EP-03', title: 'Narrativa do portfólio', description: 'README que explica o objetivo e guia quem lê o código.' },
  { id: 'FT-03.3', epicId: 'EP-03', title: 'Arquitetura explicada na aplicação', description: 'Decisões, stack e método de trabalho visíveis na tela.' },
  { id: 'FT-03.4', epicId: 'EP-03', title: 'Gestão de produto visível', description: 'Kanban e roadmap SpecDrive com o histórico real do projeto.' },
  // EP-04
  { id: 'FT-04.1', epicId: 'EP-04', title: 'Apresentação pessoal', description: 'Foto e chamada "Quem sou eu" em destaque.' },
  { id: 'FT-04.2', epicId: 'EP-04', title: 'Histórico profissional', description: 'Página dedicada à trajetória, experiências e formação.' },
  // EP-05
  { id: 'FT-05.1', epicId: 'EP-05', title: 'Modelo real em produção', description: 'Gemini respondendo no ambiente publicado.' },
  { id: 'FT-05.2', epicId: 'EP-05', title: 'Ferramentas MCP reais', description: 'Ao menos uma ferramenta MCP conectada a um sistema real.' },
  { id: 'FT-05.3', epicId: 'EP-05', title: 'Persistência', description: 'Auditoria e documentos guardados entre sessões.' },
];

export const USER_STORIES: UserStory[] = [
  // ───────────── EP-01 · R0 Protótipo ─────────────
  {
    id: 'US-01',
    featureId: 'FT-01.1',
    title: 'Navegar pelos módulos a partir da Home',
    asA: 'visitante do portfólio',
    iWant: 'ver todos os módulos na tela inicial e no menu lateral',
    soThat: 'eu entenda rapidamente o que o sistema demonstra',
    acceptanceCriteria: [
      'Home exibe um cartão por módulo com descrição e atalho',
      'Menu lateral permite trocar de módulo sem recarregar a página',
      'Perfil de acesso ativo fica visível em todas as telas',
    ],
    status: 'done',
    priority: 'Must',
    points: 5,
    split: {
      me: 'Idealizei o produto, defini os módulos e escrevi os prompts de geração.',
      ai: 'Gerou a interface React e a navegação entre módulos.',
    },
    aiTool: 'Google AI Studio',
    evidence: [commit('80ee69b', 'commit inicial (protótipo)')],
  },
  {
    id: 'US-02',
    featureId: 'FT-01.2',
    title: 'Ingerir documento e inspecionar chunks',
    asA: 'avaliador técnico',
    iWant: 'enviar um documento e ver o Markdown gerado e os chunks com overlap',
    soThat: 'eu veja como o texto é preparado antes de chegar ao modelo',
    acceptanceCriteria: [
      'Aceita TXT, MD, CSV e JSON e converte para Markdown',
      'Tamanho do chunk e overlap são ajustáveis em tempo real',
      'Cada chunk mostra o perfil RBAC herdado da seção',
    ],
    status: 'done',
    priority: 'Must',
    points: 8,
    split: {
      me: 'Defini as regras de chunking, overlap e classificação por perfil.',
      ai: 'Implementou o motor de chunking e a tela de inspeção.',
    },
    aiTool: 'Google AI Studio',
    evidence: [commit('80ee69b'), file('src/modules/rag/engine/chunkingEngine.ts', 'chunkingEngine.ts')],
  },
  {
    id: 'US-03',
    featureId: 'FT-01.2',
    title: 'Perguntar ao documento com citações e filtro RBAC',
    asA: 'usuário com um perfil de acesso',
    iWant: 'fazer perguntas e receber respostas citando os trechos usados',
    soThat: 'eu confie na resposta e nunca veja o que meu perfil não permite',
    acceptanceCriteria: [
      'Dado um perfil, quando pergunto, então só chunks autorizados entram no prompt',
      'A resposta cita as fontes no formato [Chunk #XX]',
      'Sem chave de API, um simulador local responde de forma determinística',
    ],
    status: 'done',
    priority: 'Must',
    points: 8,
    split: {
      me: 'Defini a regra de segurança: filtrar por perfil antes do modelo, nunca depois.',
      ai: 'Implementou a recuperação, o conector do agente e a rota no servidor.',
    },
    aiTool: 'Google AI Studio',
    evidence: [commit('80ee69b'), file('src/shared/rbac/accessControl.ts', 'accessControl.ts')],
  },
  {
    id: 'US-04',
    featureId: 'FT-01.3',
    title: 'Conversar com o agente TAI',
    asA: 'visitante',
    iWant: 'pedir em linguagem natural coisas como "quero subir um documento"',
    soThat: 'eu use o sistema sem conhecer cada tela',
    acceptanceCriteria: [
      'Reconhece intenções de upload, pergunta e navegação',
      'Abre o módulo correspondente a partir da conversa',
    ],
    status: 'done',
    priority: 'Should',
    points: 5,
    split: {
      me: 'Desenhei a experiência conversacional e os exemplos de intenção.',
      ai: 'Implementou o robô flutuante e a detecção de intenção.',
    },
    aiTool: 'Google AI Studio',
    evidence: [commit('80ee69b')],
  },
  {
    id: 'US-05',
    featureId: 'FT-01.4',
    title: 'Explorar MCP e Fine-tuning',
    asA: 'avaliador técnico',
    iWant: 'ver o catálogo de ferramentas MCP e a estratégia de Fine-tuning',
    soThat: 'eu entenda quando usar cada técnica além do RAG',
    acceptanceCriteria: [
      'Ferramentas MCP mostram contrato, modo, permissão, timeout e rate limit',
      'Fine-tuning mostra dataset, hiperparâmetros e comparação base × ajustado',
    ],
    status: 'done',
    priority: 'Should',
    points: 5,
    split: {
      me: 'Escolhi os cenários e os critérios de decisão entre as técnicas.',
      ai: 'Gerou as telas e os dados ilustrativos.',
    },
    aiTool: 'Google AI Studio',
    evidence: [commit('80ee69b')],
  },

  // ───────────── EP-02 · R1 Fundação e publicação ─────────────
  {
    id: 'US-06',
    featureId: 'FT-02.1',
    title: 'Revisar segurança antes do primeiro commit',
    asA: 'dono do produto',
    iWant: 'garantir que nenhuma chave ou dado sensível vá para o repositório público',
    soThat: 'o projeto possa ser aberto sem risco',
    acceptanceCriteria: [
      'Varredura por chaves, tokens e dados pessoais no código',
      '.gitignore cobre dependências, builds, .env e logs',
      '.env.example lista só os nomes das variáveis, sem valores',
    ],
    status: 'done',
    priority: 'Must',
    points: 3,
    split: {
      me: 'Defini a regra: chaves só no backend e em variáveis de ambiente.',
      ai: 'Fez a varredura, ajustou .gitignore e .env.example.',
    },
    aiTool: 'Claude Code',
    evidence: [commit('80ee69b')],
    completedAt: '2026-12-16',
  },
  {
    id: 'US-07',
    featureId: 'FT-02.1',
    title: 'Publicar o repositório no GitHub',
    asA: 'recrutador',
    iWant: 'acessar o código e um README que explique como rodar',
    soThat: 'eu avalie o projeto sem depender de uma apresentação',
    acceptanceCriteria: [
      'Repositório público com branch main',
      'README com estrutura, execução local e o que é simulado',
      'npm install e npm run build passam do zero',
    ],
    status: 'done',
    priority: 'Must',
    points: 2,
    split: {
      me: 'Escolhi o nome e aprovei a publicação.',
      ai: 'Corrigiu o conflito de dependências, escreveu o README e criou o repositório.',
    },
    aiTool: 'Claude Code',
    evidence: [commit('80ee69b')],
    completedAt: '2026-12-16',
  },
  {
    id: 'US-08',
    featureId: 'FT-02.2',
    title: 'Validar cada mudança automaticamente',
    asA: 'desenvolvedor do projeto',
    iWant: 'que todo push e pull request rode checagem de tipos e build',
    soThat: 'nada quebrado chegue à main',
    acceptanceCriteria: [
      'Workflow roda npm ci, tsc e build em PRs e pushes',
      'Gera um pacote de produção como artefato',
    ],
    status: 'done',
    priority: 'Must',
    points: 3,
    split: {
      me: 'Pedi o pipeline e defini que o deploy só sai da main.',
      ai: 'Escreveu o workflow do GitHub Actions e o empacotamento do servidor.',
    },
    aiTool: 'Claude Code',
    evidence: [commit('e806eaa'), file('.github/workflows/azure-webapp.yml', 'azure-webapp.yml')],
    completedAt: '2026-12-16',
  },
  {
    id: 'US-09',
    featureId: 'FT-02.2',
    title: 'Publicar na Azure a cada push na main',
    asA: 'dono do produto',
    iWant: 'que o site seja atualizado sozinho depois de cada mudança aprovada',
    soThat: 'eu evolua o portfólio sem passos manuais de deploy',
    acceptanceCriteria: [
      'Login na Azure via OIDC, sem senha guardada no GitHub',
      'Deploy só a partir da main',
      'Smoke test em /api/health falha o pipeline se o site não responder',
    ],
    status: 'done',
    priority: 'Must',
    points: 5,
    split: {
      me: 'Aprovei a criação dos recursos e o login sem senha.',
      ai: 'Implementou o deploy e corrigiu as duas falhas de login encontradas.',
    },
    aiTool: 'Claude Code',
    evidence: [commit('e806eaa', 'pipeline'), commit('3009521', 'correção da permissão'), commit('48da10c', 'correção do OIDC')],
    completedAt: '2026-12-16',
  },
  {
    id: 'US-10',
    featureId: 'FT-02.3',
    title: 'Provisionar a infraestrutura por script',
    asA: 'dono do produto',
    iWant: 'criar o App Service e as permissões com um comando reexecutável',
    soThat: 'o ambiente seja reproduzível e com custo zero',
    acceptanceCriteria: [
      'Script idempotente: reexecutar não duplica recursos',
      'Plano F1 (gratuito), HTTPS obrigatório, TLS 1.2, FTP desligado',
      'Permissão mínima: Website Contributor só no Web App',
    ],
    status: 'done',
    priority: 'Must',
    points: 5,
    split: {
      me: 'Escolhi o plano gratuito (F1) e a região Brazil South.',
      ai: 'Escreveu o script com Azure CLI e documentou o processo.',
    },
    aiTool: 'Claude Code',
    evidence: [file('scripts/azure-setup.sh', 'azure-setup.sh'), file('docs/DEPLOY_AZURE.md', 'DEPLOY_AZURE.md')],
    completedAt: '2026-12-16',
  },

  // ───────────── EP-03 · R2 Portfólio técnico ─────────────
  {
    id: 'US-11',
    featureId: 'FT-03.1',
    title: 'Organizar o código por módulo',
    asA: 'entrevistador',
    iWant: 'abrir o projeto e achar cada funcionalidade numa pasta própria',
    soThat: 'eu entenda a implementação sem precisar de guia',
    acceptanceCriteria: [
      'Uma pasta por módulo em src/modules, código comum em src/shared',
      'Backend dividido em config, rotas e IA',
      'README curto em cada pasta de módulo',
      'Nenhuma mudança de layout ou comportamento',
    ],
    status: 'done',
    priority: 'Must',
    points: 8,
    split: {
      me: 'Defini que o código seria mostrado em entrevistas e precisava ser intuitivo.',
      ai: 'Propôs a estrutura, moveu os arquivos mantendo o histórico e validou tudo.',
    },
    aiTool: 'Claude Code',
    evidence: [commit('18e4d16')],
    completedAt: '2026-12-16',
  },
  {
    id: 'US-12',
    featureId: 'FT-03.2',
    title: 'Explicar o objetivo do portfólio no README',
    asA: 'recrutador',
    iWant: 'entender em segundos o que é o projeto e para que ele existe',
    soThat: 'eu saiba o que avaliar',
    acceptanceCriteria: [
      'README apresenta o projeto como portfólio técnico',
      'Tabela "Quero ver... → Abra" leva direto ao arquivo certo',
      'URL publicada e status do pipeline no topo',
    ],
    status: 'done',
    priority: 'Must',
    points: 3,
    split: {
      me: 'Defini o posicionamento: site e currículo que evolui.',
      ai: 'Redigiu o README e o guia de navegação pelo código.',
    },
    aiTool: 'Claude Code',
    evidence: [commit('9399553', 'URL publicada'), commit('18e4d16', 'README de portfólio')],
    completedAt: '2026-12-16',
  },
  {
    id: 'US-13',
    featureId: 'FT-03.3',
    title: 'Mostrar arquitetura, stack e método na tela',
    asA: 'entrevistador',
    iWant: 'ver por que o sistema é um monólito modular e qual stack foi usada',
    soThat: 'eu avalie a maturidade das decisões técnicas',
    acceptanceCriteria: [
      'Decisão arquitetural com contexto, alternativas e trade-offs',
      'Stack agrupada por camada, com o motivo de cada escolha',
      'Método SpecDrive explicado com link para o Kanban',
    ],
    status: 'done',
    priority: 'Must',
    points: 5,
    split: {
      me: 'Pedi a explicação das decisões e do método de trabalho.',
      ai: 'Documentou a decisão arquitetural e construiu as seções da tela.',
    },
    aiTool: 'Claude Code',
    evidence: [commit('2a820ed'), folder('src/modules/architecture-specdrive', 'módulo architecture-specdrive')],
    completedAt: '2026-12-16',
  },
  {
    id: 'US-14',
    featureId: 'FT-03.4',
    title: 'Acompanhar o produto num Kanban SpecDrive',
    asA: 'entrevistador',
    iWant: 'ver épicos, features e histórias com status, prioridade e responsáveis',
    soThat: 'eu avalie a organização de produto por trás do sistema',
    acceptanceCriteria: [
      'Kanban com colunas Backlog, A fazer, Em andamento e Concluído',
      'Roadmap por release com progresso de cada épico',
      'Cada história mostra o que foi feito por mim e pela IA, com evidência',
    ],
    status: 'done',
    priority: 'Must',
    points: 8,
    split: {
      me: 'Defini o modelo épico → feature → história e o objetivo de mostrar a divisão de trabalho.',
      ai: 'Levantou o histórico real, modelou os dados e construiu o Kanban e o roadmap.',
    },
    aiTool: 'Claude Code',
    evidence: [commit('2a820ed'), file('src/shared/specdrive/backlog.ts', 'backlog.ts'), folder('src/modules/task-management', 'módulo task-management')],
    completedAt: '2026-12-16',
  },

  // ───────────── EP-04 · R3 Perfil profissional ─────────────
  {
    id: 'US-15',
    featureId: 'FT-04.1',
    title: 'Ver "Quem sou eu" com minha foto',
    asA: 'visitante',
    iWant: 'ver uma foto em círculo com a chamada "Quem sou eu"',
    soThat: 'eu saiba de quem é o portfólio e chegue ao histórico profissional',
    acceptanceCriteria: [
      'Foto circular visível na Home',
      'Clique leva à página de histórico profissional',
    ],
    status: 'todo',
    priority: 'Must',
    points: 3,
    split: {
      me: 'Fornecer a foto e o texto de apresentação.',
      ai: 'Implementar o componente e a navegação.',
    },
    aiTool: 'Claude Code',
  },
  {
    id: 'US-16',
    featureId: 'FT-04.2',
    title: 'Ler meu histórico profissional',
    asA: 'recrutador',
    iWant: 'uma página com trajetória, experiências, formação e competências',
    soThat: 'eu avalie meu perfil sem sair do site',
    acceptanceCriteria: [
      'Linha do tempo de experiências',
      'Formação, certificações e competências',
      'Cada experiência pode apontar para o módulo que a demonstra',
    ],
    status: 'backlog',
    priority: 'Must',
    points: 8,
    split: {
      me: 'Escrever e revisar o conteúdo da minha trajetória.',
      ai: 'Estruturar a página e o modelo de dados.',
    },
    aiTool: 'Claude Code',
  },

  // ───────────── EP-05 · R4 IA em produção ─────────────
  {
    id: 'US-17',
    featureId: 'FT-05.1',
    title: 'Responder com o Gemini no site publicado',
    asA: 'visitante',
    iWant: 'que o chat do RAG use o modelo de verdade em produção',
    soThat: 'a demonstração mostre a IA real, não só o simulador',
    acceptanceCriteria: [
      'GEMINI_API_KEY configurada nas App Settings, nunca no GitHub',
      '/api/health retorna geminiConfigured: true',
      'Respostas continuam citando os chunks',
    ],
    status: 'backlog',
    priority: 'Should',
    points: 2,
    split: {
      me: 'Gerar a chave e configurá-la no App Service.',
      ai: 'Validar as respostas e ajustar o prompt se necessário.',
    },
    aiTool: 'Claude Code',
  },
  {
    id: 'US-18',
    featureId: 'FT-05.2',
    title: 'Conectar uma ferramenta MCP real',
    asA: 'avaliador técnico',
    iWant: 'ver o agente chamar uma ferramenta MCP real, somente leitura',
    soThat: 'eu veja o protocolo funcionando além da simulação',
    acceptanceCriteria: [
      'Servidor MCP read-only com contrato JSON Schema',
      'Checagem de permissão RBAC antes da chamada',
    ],
    status: 'backlog',
    priority: 'Could',
    points: 8,
    split: {
      me: 'Escolher o sistema de origem e os limites de acesso.',
      ai: 'Implementar o servidor e a integração.',
    },
    aiTool: 'Claude Code',
  },
  {
    id: 'US-19',
    featureId: 'FT-05.3',
    title: 'Guardar auditoria e documentos entre sessões',
    asA: 'dono do produto',
    iWant: 'que eventos de auditoria e documentos enviados fiquem salvos',
    soThat: 'a governança seja demonstrável ao longo do tempo',
    acceptanceCriteria: [
      'Persistência com custo zero ou mínimo na Azure',
      'Nenhum dado pessoal armazenado sem necessidade',
    ],
    status: 'backlog',
    priority: 'Could',
    points: 5,
    split: {
      me: 'Decidir o armazenamento e a política de retenção.',
      ai: 'Implementar a camada de dados.',
    },
    aiTool: 'Claude Code',
  },
];
