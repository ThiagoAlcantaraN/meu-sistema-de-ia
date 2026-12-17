/**
 * Modelo SpecDrive: a forma como o produto é especificado e entregue.
 *
 *   Release (marco do roadmap)
 *     └─ Épico   — objetivo de negócio
 *         └─ Feature — capacidade entregável
 *             └─ História de usuário — "Como / Quero / Para" + critérios de aceite
 *
 * Cada história registra a divisão de trabalho entre mim (produto, decisões,
 * validação) e a IA (implementação assistida), além da evidência da entrega.
 */

export type SpecStatus = 'backlog' | 'todo' | 'doing' | 'done';

/** Priorização MoSCoW. */
export type SpecPriority = 'Must' | 'Should' | 'Could';

export type AiTool = 'Google AI Studio' | 'Claude Code';

/** Objetivo de negócio que justifica priorizar uma história. */
export type BusinessDriver = 'receita' | 'reducao-despesa' | 'engajamento';

export interface Release {
  id: string;
  name: string;
  goal: string;
}

export interface Epic {
  id: string;
  title: string;
  goal: string;
  releaseId: string;
  /** Classe Tailwind de cor usada para identificar o épico nos cartões. */
  color: 'violet' | 'blue' | 'emerald' | 'amber' | 'rose';
}

export interface Feature {
  id: string;
  epicId: string;
  title: string;
  description: string;
}

export interface Evidence {
  label: string;
  url: string;
}

export interface UserStory {
  id: string;
  featureId: string;
  title: string;
  /** "Como ..." */
  asA: string;
  /** "Quero ..." */
  iWant: string;
  /** "Para ..." */
  soThat: string;
  acceptanceCriteria: string[];
  status: SpecStatus;
  priority: SpecPriority;
  /** Estimativa em story points (Fibonacci). */
  points: number;
  /** Divisão de responsabilidades entre mim e a IA. */
  split: {
    me: string;
    ai: string;
  };
  aiTool?: AiTool;
  /** Priorização por objetivo de negócio (receita, redução de despesa ou engajamento). */
  businessDriver?: BusinessDriver;
  evidence?: Evidence[];
  /** Data de conclusão (ISO), quando status = done. */
  completedAt?: string;
}
