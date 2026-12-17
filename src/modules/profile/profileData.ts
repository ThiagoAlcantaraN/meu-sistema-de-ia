/**
 * Conteúdo da página "Quem sou eu".
 *
 * Tudo o que aparece na página vem daqui. Para atualizar o histórico
 * profissional, basta preencher as listas abaixo: seções vazias mostram um
 * aviso de "em construção" em vez de conteúdo inventado.
 */
import type { AppView } from '../../shared/types/domain';
import profilePhoto from '../../assets/profile/foto-perfil.jpg';

export interface Experience {
  role: string;
  company: string;
  period: string;
  summary: string;
  highlights: string[];
  /** Módulo do sistema que demonstra esta experiência, se houver. */
  relatedModule?: AppView;
}

export interface Education {
  title: string;
  institution: string;
  period: string;
}

export interface ProfileLink {
  label: string;
  url: string;
}

export const PROFILE = {
  photo: profilePhoto,
  photoAlt: 'Foto de perfil',
  /** Nome exibido no topo da página. Vazio enquanto não for definido. */
  displayName: '',
  headline: 'IA aplicada · Arquitetura de software · Produtos digitais',
  intro: [
    'Este portfólio reúne, num sistema publicado e funcionando, o que eu já apliquei em projetos de inteligência artificial, arquitetura de software e gestão de produtos digitais.',
    'Em vez de só listar tecnologias, cada módulo mostra uma dessas frentes na prática, e o código fica aberto para quem quiser ver como foi feito.',
  ],
  experiences: [] as Experience[],
  education: [] as Education[],
  certifications: [] as string[],
  links: [
    { label: 'GitHub', url: 'https://github.com/ThiagoAlcantaraN' },
  ] as ProfileLink[],
};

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
    text: 'Quando usar Fine-tuning, quando usar RAG e como preparar os dados.',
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
