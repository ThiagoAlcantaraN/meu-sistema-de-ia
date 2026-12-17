/**
 * Modelos de domínio compartilhados do Meu sistema de IA.
 * Centraliza contratos de documentos, chunks, perfis de acesso RBAC,
 * respostas do agente e registros de auditoria.
 */

export type AppView =
  | 'home'
  | 'readme'
  | 'architecture'
  | 'tasks'
  | 'rag'
  | 'mcp'
  | 'fine-tuning';

/**
 * Estado visual simples do personagem Agente de IA na tela inicial.
 */
export type AgentVisualState = 'idle' | 'processing' | 'completed';

/**
 * Perfis de controle de acesso baseados em papel (RBAC).
 * Aplicados em pré-filtragem antes da etapa de geração do agente.
 */
export type AccessProfile =
  | 'Público Interno'
  | 'Engenharia'
  | 'Jurídico & Compliance'
  | 'Diretoria & Segurança';

export type DocumentSourceType = 'md' | 'txt' | 'csv' | 'json' | 'pdf-simulado';

export type ConnectorMode = 'gemini-api' | 'local-rag';

export interface PipelineConfig {
  /** Tamanho máximo alvo de cada chunk em caracteres */
  chunkSize: number;
  /** Sobreposição em caracteres entre chunks adjacentes */
  chunkOverlap: number;
  /** Perfil RBAC padrão quando a seção não declara classificação explícita */
  defaultAccessProfile: AccessProfile;
  /** Quantidade máxima de chunks enviados ao contexto do agente */
  topK: number;
}

export interface ChunkMetadata {
  documentId: string;
  documentTitle: string;
  sectionHeading: string;
  accessProfile: AccessProfile;
  charStart: number;
  charEnd: number;
  estimatedTokens: number;
  overlapChars: number;
  sourceFormat: DocumentSourceType;
  ingestedAt: string;
}

export interface DocumentChunk {
  id: string;
  index: number;
  content: string;
  /** Trecho exato herdado do final do chunk anterior (overlap) */
  overlapPrefix: string;
  sizeChars: number;
  metadata: ChunkMetadata;
}

export interface DocumentRecord {
  id: string;
  title: string;
  fileName: string;
  sourceType: DocumentSourceType;
  sizeBytes: number;
  uploadedAt: string;
  rawContent: string;
  markdownContent: string;
  suggestedQuestions: string[];
  isPreset?: boolean;
}

export interface RetrievedSource {
  chunk: DocumentChunk;
  /** Pontuação normalizada de relevância (0 a 1) */
  score: number;
  matchedTerms: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  userProfile: AccessProfile;
  connectorUsed?: ConnectorMode;
  modelLabel?: string;
  sources?: RetrievedSource[];
  blockedByRbacCount?: number;
  error?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: 'INGESTAO' | 'CHUNKING' | 'CONSULTA_AGENTE' | 'BLOQUEIO_RBAC';
  documentTitle: string;
  userProfile: AccessProfile;
  details: string;
  connector?: ConnectorMode;
}

export interface HomeActionShortcut {
  label: string;
  targetView: AppView;
}

export interface HomeConversationItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  userProfile: AccessProfile;
  sources?: RetrievedSource[];
  blockedByRbacCount?: number;
  shortcuts?: HomeActionShortcut[];
  followUpQuestions?: string[];
  error?: string;
}

export type TaskStatus = 'Pendente' | 'Em andamento' | 'Concluída';

export type TaskPriority = 'Alta' | 'Média' | 'Baixa';

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  pillar: 'Arquitetura/SpecDrive' | 'RAG' | 'MCP' | 'Fine-tuning';
  ownerProfile: AccessProfile;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  specRef: string;
  agentAutomated: boolean;
}

