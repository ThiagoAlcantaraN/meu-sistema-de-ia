import { normalizeToMarkdown } from '../rag/engine/chunkingEngine';
import type {
  AccessProfile,
  DocumentRecord,
  DocumentSourceType,
  PipelineConfig,
} from '../../shared/types/domain';

export type HomeIntent = 'upload' | 'question' | 'navigate';

export interface ParsedHomeIntent {
  intent: HomeIntent;
  extractedTopic?: string;
  targetView?: 'readme' | 'architecture' | 'tasks' | 'rag' | 'mcp' | 'fine-tuning';
}

/**
 * Classifica a intenção natural do usuário na conversa com o robô.
 * Reconhece solicitações de upload/ingestão (ex.: "Quero subir meu documento de regras de XPTO"),
 * pedidos de navegação técnica ou perguntas analíticas sobre o documento ativo.
 */
export function detectHomeIntent(message: string): ParsedHomeIntent {
  const normalized = message.trim();
  const lower = normalized.toLowerCase();

  // Intenção de upload / ingestão / criação de documento
  const uploadRegex =
    /\b(subir|enviar|carregar|importar|upload|ingerir|processar|adicionar|novo documento|criar documento)\b/i;

  if (uploadRegex.test(lower)) {
    const topic = extractTopicFromUploadPrompt(normalized);
    return {
      intent: 'upload',
      extractedTopic: topic,
    };
  }

  // Intenção de navegação para inspeção técnica
  if (/\b(readme|documenta[cç][aã]o|manual|guia)\b/i.test(lower) && /\b(ver|abrir|mostrar|ir para|exibir)\b/i.test(lower)) {
    return { intent: 'navigate', targetView: 'readme' };
  }

  if (/\b(arquitetura|specdrive|governança|governanca|rbac|auditoria)\b/i.test(lower) && /\b(ver|abrir|mostrar|ir para|exibir)\b/i.test(lower)) {
    return { intent: 'navigate', targetView: 'architecture' };
  }

  if (/\b(tarefas?|gest[aã]o de tarefas?|backlog)\b/i.test(lower) && /\b(ver|abrir|mostrar|ir para|exibir)\b/i.test(lower)) {
    return { intent: 'navigate', targetView: 'tasks' };
  }

  if (/\b(mcp|ferramentas?|tool)\b/i.test(lower) && /\b(ver|abrir|mostrar|ir para|exibir)\b/i.test(lower)) {
    return { intent: 'navigate', targetView: 'mcp' };
  }

  if (/\b(fine-?tunn?ing|dataset|lora)\b/i.test(lower) && /\b(ver|abrir|mostrar|ir para|exibir)\b/i.test(lower)) {
    return { intent: 'navigate', targetView: 'fine-tuning' };
  }

  if (/\b(chunks?|markdown|inspecionar|pipeline|rag)\b/i.test(lower) && /\b(ver|abrir|mostrar|ir para|exibir)\b/i.test(lower)) {
    return { intent: 'navigate', targetView: 'rag' };
  }

  return { intent: 'question' };
}

function extractTopicFromUploadPrompt(prompt: string): string {
  // Tenta capturar o assunto após "documento de/sobre ...", "regras de ...", "arquivo ..."
  const match = prompt.match(
    /(?:documento|arquivo|manual|pol[ií]tica|especifica[cç][aã]o|guia|regras?)\s+(?:de|sobre|do|da|para)?\s*([^\n.!?]{2,60})/i
  );
  if (match && match[1]) {
    const cleaned = match[1]
      .replace(/^(meu|minha|um|uma|o|a)\s+/i, '')
      .trim();
    if (cleaned.length >= 2) {
      return capitalizeFirst(cleaned);
    }
  }

  // Fallback: remove verbos iniciais comuns
  const stripped = prompt
    .replace(/^(quero|preciso|gostaria de|pode|vamos)\s+/i, '')
    .replace(/^(subir|enviar|carregar|importar|ingerir|processar)\s+/i, '')
    .replace(/^(meu|minha|um|uma|o|a)\s+/i, '')
    .trim();

  return stripped.length >= 3 ? capitalizeFirst(stripped) : 'Regras Corporativas';
}

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Gera um documento técnico realista em Markdown para demonstração guiada
 * quando o usuário solicita o envio por linguagem natural sem anexar um arquivo físico.
 */
export function buildSimulatedDocumentFromTopic(
  topic: string,
  defaultProfile: AccessProfile
): {
  title: string;
  fileName: string;
  sourceType: DocumentSourceType;
  rawContent: string;
  markdownContent: string;
  suggestedQuestions: string[];
} {
  const cleanTopic = topic.trim() || 'Regras Operacionais';
  const slug = cleanTopic
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const title = cleanTopic.toLowerCase().startsWith('regras')
    ? `Documento de ${cleanTopic}`
    : `Norma Técnica: ${cleanTopic}`;
  const fileName = `${slug || 'documento-rag'}.md`;

  const rawContent = `# ${title}

<!-- rbac: Público Interno -->
## 1. Propósito e Escopo de ${cleanTopic}
Este documento consolida as regras operacionais, parâmetros técnicos e critérios de conformidade aplicáveis a **${cleanTopic}**. Todas as consultas automatizadas realizadas pelo Agente de IA devem citar explicitamente a seção e o chunk de origem.

<!-- rbac: Engenharia -->
## 2. Parâmetros Técnicos e Fluxo de Execução
Para garantir previsibilidade e baixa latência em produção, a execução relacionada a ${cleanTopic} segue três controles obrigatórios:
- Validação de entrada e normalização estrutural antes do processamento assíncrono.
- Limite operacional de timeout de 2.500 ms por chamada síncrona com retentativa idempotente (máximo de 3 tentativas).
- Registro estruturado de métricas (latência p95, taxa de sucesso e identificador de correlação).

<!-- rbac: Jurídico & Compliance -->
## 3. Governança, Retenção e Auditoria (${cleanTopic})
Toda exceção às regras de ${cleanTopic} requer aprovação formal documentada e retenção em trilha imutável pelo período mínimo de 5 anos. Dados pessoais ou identificadores sensíveis eventualmente presentes nos registros devem ser mascarados antes da indexação vetorial.

<!-- rbac: Diretoria & Segurança -->
## 4. Alçadas Críticas e Plano de Contingência
Alterações nos limites críticos de ${cleanTopic} ou desativação temporária de travas preventivas dependem de validação dupla (Four-Eyes Principle) pela Diretoria responsável e disparo imediato de alerta ao time de Segurança.`;

  const markdownContent = normalizeToMarkdown(rawContent, title, 'md');

  return {
    title,
    fileName,
    sourceType: 'md',
    rawContent,
    markdownContent,
    suggestedQuestions: [
      `Quais são os parâmetros técnicos e limites definidos para ${cleanTopic}?`,
      `Quais regras de governança e auditoria se aplicam a ${cleanTopic}?`,
      `O que exige aprovação da Diretoria & Segurança em ${cleanTopic}?`,
    ],
  };
}

/**
 * Formata um resumo conciso das etapas executadas pelo pipeline após ingestão.
 */
export function formatPipelineReceipt(
  doc: DocumentRecord,
  chunkCount: number,
  config: PipelineConfig
): string {
  const mdLines = doc.markdownContent.split(/\r?\n/).length;
  return (
    `Documento **${doc.title}** (\`${doc.fileName}\`) processado no pipeline RAG:\n\n` +
    `1. **Conversão para Markdown**: ${mdLines} linhas estruturadas preservando seções e listas.\n` +
    `2. **Segmentação (Chunking)**: ${chunkCount} chunks gerados com limite de ${config.chunkSize} chars e overlap de ${config.chunkOverlap} chars.\n` +
    `3. **Indexação & RBAC**: metadados e perfis de acesso atribuídos por seção.\n\n` +
    `Você já pode fazer perguntas sobre este documento aqui mesmo ou inspecionar os blocos gerados.`
  );
}
