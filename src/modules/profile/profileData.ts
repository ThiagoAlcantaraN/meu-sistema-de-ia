/**
 * Conteúdo da página "Quem sou eu": o currículo de Thiago Alcantara.
 *
 * Tudo o que aparece na página vem daqui. Para atualizar o currículo, edite só
 * este arquivo; a página (ProfileView.tsx) apenas apresenta estes dados.
 */
import type { AppView } from '../../shared/types/domain';
import profilePhoto from '../../assets/profile/foto-perfil.jpg';

export interface Highlight {
  text: string;
  /** Resultado em destaque, exibido como selo (ex.: "+30% receita"). */
  metric?: string;
}

export interface Role {
  title: string;
  period: string;
}

export interface Experience {
  company: string;
  /** Cargos na empresa, do mais recente ao mais antigo (promoções aparecem juntas). */
  roles: Role[];
  location: string;
  context: string;
  highlights: Highlight[];
  tags: string[];
  current?: boolean;
  /** Módulo do sistema que demonstra esta experiência, se houver. */
  relatedModule?: AppView;
}

export interface EarlierRole {
  period: string;
  title: string;
  company: string;
  text: string;
}

export interface CareerPhase {
  label: string;
  start: number;
  end: number;
  /** Classe de cor da faixa na linha do tempo da carreira. */
  color: string;
}

export interface Project {
  name: string;
  context: string;
  period: string;
  stack: string[];
  text: string;
}

export interface Education {
  period: string;
  title: string;
  institution: string;
  inProgress?: boolean;
}

export interface CertificationGroup {
  area: string;
  items: string[];
}

export interface SkillGroup {
  area: string;
  items: string[];
}

export interface ProfileLink {
  label: string;
  url: string;
}

export const PROFILE = {
  photo: profilePhoto,
  photoAlt: 'Foto de Thiago Alcantara',
  displayName: 'Thiago Alcantara',
  /** Headline no estilo LinkedIn, exibida abaixo do nome. */
  headline: 'Engenheiro de IA & Especialista de Produtos',
  location: 'São Paulo, Brasil',
  intro: [
    'Levo IA generativa para produção: agentes, RAG e automações que rodam de verdade, com governança e resultado medido. Construí agentes com orquestração em LangChain e n8n, integrados a LLMs (Claude API, OpenRouter, Ollama) e a APIs REST em Python/FastAPI e .NET/C#, com aprovação humana nas ações críticas, e RAG com pgvector no PostgreSQL sobre políticas de crédito, com citação da fonte.',
    'Trabalho com prompts versionados e testados (evals), guardrails, observabilidade e controle de custo de tokens, dentro da LGPD. São mais de 15 anos em produtos digitais como Product Manager e Product Lead no setor financeiro: entendo custo, ROI e dor do usuário antes de escrever a primeira linha.',
  ],
  links: [
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/thgoalcantara' },
    { label: 'GitHub', url: 'https://github.com/ThiagoAlcantaraN' },
  ] as ProfileLink[],
};

/** Números de impacto em destaque no topo do currículo. */
export const IMPACT_NUMBERS: { value: string; label: string }[] = [
  { value: '15+', label: 'anos em produtos digitais' },
  { value: '+30%', label: 'receita de empréstimos com agentes de IA' },
  { value: '-60%', label: 'esforço operacional com automações' },
  { value: '6 squads', label: 'e 25 pessoas lideradas' },
];

/** Grandes fases da carreira, para a linha do tempo horizontal. */
export const CAREER_PHASES: CareerPhase[] = [
  { label: 'Ensino', start: 2006, end: 2009, color: 'bg-slate-300' },
  { label: 'Desenvolvimento e análise', start: 2009, end: 2013, color: 'bg-slate-400' },
  { label: 'Product Owner', start: 2013, end: 2020, color: 'bg-sky-500' },
  { label: 'Product Manager e Lead', start: 2020, end: 2023.9, color: 'bg-blue-600' },
  { label: 'AI Engineer', start: 2023.9, end: 2027, color: 'bg-emerald-500' },
];

export const EXPERIENCES: Experience[] = [
  {
    company: 'Threeo IT Company',
    roles: [
      { title: 'AI Engineer', period: 'dez/2023 – atual' },
      { title: 'Product Manager', period: 'nov/2022 – dez/2023' },
    ],
    location: 'São Bernardo do Campo, SP · Híbrido',
    context: 'SaaS B2B/B2C do setor financeiro (cooperativas de crédito)',
    current: true,
    highlights: [
      {
        text: 'Agentes e automações com LangChain e n8n, integrados a LLMs (Claude API, OpenRouter, Ollama) e a APIs REST, com human-in-the-loop nas ações críticas.',
        metric: '-60% esforço operacional',
      },
      {
        text: 'RAG com pgvector (PostgreSQL) sobre políticas de crédito, com citação da fonte, apoiando a análise na esteira de crédito.',
      },
      {
        text: 'Agentes de IA no crédito aumentaram a receita de empréstimos sem aumentar a inadimplência, trouxeram novos clientes e reduziram o suporte em mais da metade.',
        metric: '+30% receita',
      },
      {
        text: 'Prompts versionados e testados (evals), guardrails, observabilidade e controle de custo de tokens, dentro da LGPD.',
      },
      {
        text: 'Como Product Manager, estruturei discovery e delivery (RICE/ICE, OKRs, JTBD, testes A/B) e levei uma conta nova ao Go-to-Market: os contratos viraram a maior frente da empresa.',
        metric: '+40% receita',
      },
      {
        text: 'Reorganizei o suporte com triagem, classificação e dashboards executivos.',
        metric: '-30% chamados',
      },
    ],
    tags: ['LangChain', 'n8n', 'Claude API', 'RAG', 'pgvector', 'Evals', 'LGPD', 'Power BI'],
    relatedModule: 'rag',
  },
  {
    company: 'Stefanini Brasil',
    roles: [{ title: 'Product Manager | Product Lead', period: 'abr/2021 – nov/2022' }],
    location: 'São Paulo, SP · Remoto',
    context: 'Grandes contas do setor financeiro e de governo',
    highlights: [
      {
        text: 'Liderança de 6 squads e 25 pessoas (PMs, POs, designers, devs, QAs): apps mobile, portais web, integrações via API e produtos com PIX.',
        metric: '6 squads',
      },
      {
        text: 'Scrum, Kanban e SAFe em ambiente distribuído; gestão de escopo, cronograma, orçamento, riscos e múltiplos fornecedores.',
      },
      {
        text: 'Roadmaps, OKRs e priorização MoSCoW com stakeholders executivos: meta de receita da conta superada.',
        metric: '+15% meta',
      },
    ],
    tags: ['SAFe', 'OKRs', 'MoSCoW', 'PIX', 'Mobile'],
    relatedModule: 'tasks',
  },
  {
    company: 'Afferolab',
    roles: [{ title: 'Product Manager', period: 'mar/2020 – abr/2021' }],
    location: 'São Paulo, SP · Híbrido',
    context: 'EdTech: plataforma B2B/B2C de trilhas de aprendizagem corporativa (conta Itaú)',
    highlights: [
      {
        text: 'Backlog, critérios de aceite e priorização RICE/MoSCoW como elo entre engenharia, design e negócio; discovery contínuo com entrevistas e JTBD.',
      },
      {
        text: 'Lançamento de MVP que validou novas frentes de negócio e troca do motor de workflow.',
        metric: '-60% despesas',
      },
    ],
    tags: ['Discovery', 'JTBD', 'RICE', 'MVP'],
  },
  {
    company: 'Confitec',
    roles: [{ title: 'Product Owner', period: 'dez/2013 – fev/2020' }],
    location: 'São Paulo, SP',
    context: 'PROJUR: plataforma B2B de gestão jurídica e provisões para grandes seguradoras',
    highlights: [
      {
        text: 'Evolução do produto sob normas da SUSEP, integrado a SAP e GEPRO; requisitos, backlog (Jira, Azure Boards) e SQL para análise de dados.',
      },
      {
        text: 'Coleta automática de andamentos processuais, reduzindo o risco de revelia. Primeiro produto lançado dentro da empresa, aberto para venda a outros clientes.',
        metric: '+50% lucratividade',
      },
    ],
    tags: ['SUSEP', 'SAP', 'Jira', 'SQL'],
  },
];

export const EARLIER_ROLES: EarlierRole[] = [
  {
    period: '2012 – 2013',
    title: 'Gestor de Produto',
    company: 'PW Consulting',
    text: 'Migração de scripts SQL de base internacional (Nassau) para o ambiente brasileiro do Itaú, com a BRQ; desenho funcional (BPMN) para a Porto Seguro.',
  },
  {
    period: '2011 – 2012',
    title: 'Analista de Negócios',
    company: 'ZAP Sistemas',
    text: 'Requisitos e procedures em Oracle PL/SQL para sistemas críticos do setor financeiro.',
  },
  {
    period: '2009 – 2011',
    title: 'Desenvolvedor',
    company: 'CM Capital',
    text: '.NET (WPF), VB6 e Oracle PL/SQL para mercado de capitais; migração do sistema de tesouraria de VB6 para .NET.',
  },
  {
    period: '2006 – 2009',
    title: 'Professor de Informática',
    company: 'Inepro',
    text: 'Ensino de informática.',
  },
];

export const PROJECTS: Project[] = [
  {
    name: 'Sistema multiagente para desenvolvimento de software',
    context: 'Projeto próprio',
    period: '2026',
    stack: ['Claude API', 'Claude Code', 'PostgreSQL/pgvector', 'GitHub', 'Docker'],
    text: '7 agentes com funções distintas (gestão, desenvolvimento, arquitetura, QA, segurança, observabilidade e auditoria) recebem demandas e entregam o pull request pronto, com base de conhecimento vetorial, trilha de auditoria e aprovação final sempre humana.',
  },
  {
    name: 'Prontuário e gestão em saúde pública',
    context: 'NualCody (fundador)',
    period: '2025 – 2026',
    stack: ['.NET/C#', 'React', 'PostgreSQL', 'Docker', 'Azure'],
    text: 'Sistema completo para contrato público de saúde, publicado no Azure com homologação, produção e deploy com aprovação; integrações com e-SUS/PEC, CNES, RNDS, geolocalização e WhatsApp. Construído com Claude Code em fluxo spec-driven.',
  },
];

export const SKILL_GROUPS: SkillGroup[] = [
  {
    area: 'IA generativa',
    items: ['Agentes de IA', 'RAG (pgvector)', 'Claude API', 'OpenRouter', 'Ollama', 'LangChain', 'LangGraph', 'n8n', 'Prompt e context engineering', 'Evals', 'Guardrails', 'Human-in-the-loop', 'Observabilidade', 'Custo de tokens', 'MCP', 'LGPD aplicada a IA'],
  },
  {
    area: 'Engenharia',
    items: ['Python', 'FastAPI', 'Pydantic', 'pytest', 'APIs REST', 'C#/.NET', 'Node.js', 'React', 'TypeScript', 'PostgreSQL', 'Oracle PL/SQL', 'Docker', 'Azure', 'Git/GitHub', 'Claude Code', 'Spec-driven development'],
  },
  {
    area: 'Produto',
    items: ['Product strategy', 'Discovery contínuo', 'JTBD', 'Testes A/B', 'Roadmap', 'RICE / MoSCoW / ICE', 'OKRs', 'Critérios de aceite', 'Go-to-Market', 'P&L'],
  },
  {
    area: 'Métricas',
    items: ['NPS', 'North Star Metric', 'MRR/ARR', 'LTV', 'CAC', 'Adoção e retenção'],
  },
  {
    area: 'Métodos e dados',
    items: ['Scrum (CSM, CSPO)', 'Kanban', 'SAFe', 'Dual Track', 'Power BI', 'Análise de dados'],
  },
];

export const EDUCATION: Education[] = [
  {
    period: '2026 – 2027',
    title: 'Pós-graduação em Inteligência Artificial e Ciência de Dados',
    institution: 'Universidade Anhembi Morumbi',
    inProgress: true,
  },
  {
    period: '2021 – 2022',
    title: 'Graduação em Gestão em Tecnologia da Informação',
    institution: 'Universidade Cruzeiro do Sul',
  },
  {
    period: '2011 – 2012',
    title: 'Graduação em Análise e Desenvolvimento de Sistemas',
    institution: 'Estácio',
  },
];

export const CERTIFICATIONS: CertificationGroup[] = [
  {
    area: 'IA',
    items: ['LangChain (2025)', 'Anthropic (2025)', 'AI Product Leaders · Tera (2025)'],
  },
  {
    area: 'Engenharia',
    items: ['Software Engineer · HackerRank (2026)', 'SQL Advanced · HackerRank (2026)'],
  },
  {
    area: 'Produto e ágil',
    items: ['CSPO · Scrum Alliance', 'CSM · Scrum Alliance', 'Certified Agile Coach · Massimus', 'Management 3.0', 'OKR · Massimus'],
  },
];

/** O que este portfólio demonstra, com o módulo onde cada competência aparece. */
export const DEMONSTRATED_SKILLS: { title: string; text: string; module: AppView }[] = [
  {
    title: 'IA generativa e RAG',
    text: 'Pipeline completo de recuperação aumentada, com citação das fontes.',
    module: 'rag',
  },
  {
    title: 'Segurança e governança em IA',
    text: 'Controle de acesso aplicado antes do modelo, chaves só no backend e auditoria.',
    module: 'architecture',
  },
  {
    title: 'Integração de agentes (MCP)',
    text: 'Ferramentas com contrato, permissão, timeout e limites de uso.',
    module: 'mcp',
  },
  {
    title: 'Estratégia de modelos',
    text: 'Quando escolho Fine-tuning, quando escolho RAG e como preparo os dados.',
    module: 'fine-tuning',
  },
  {
    title: 'Arquitetura e DevOps',
    text: 'Decisões registradas, monólito modular e entrega contínua na Azure.',
    module: 'architecture',
  },
  {
    title: 'Gestão de produtos digitais',
    text: 'Roadmap, épicos, features, histórias e priorização por valor de negócio.',
    module: 'tasks',
  },
];
