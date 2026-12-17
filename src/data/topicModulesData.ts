import type { AccessProfile } from '../types/rag';

export interface McpToolSpec {
  name: string;
  serverName: string;
  description: string;
  mode: 'read-only' | 'controlled-write';
  requiredProfile: AccessProfile;
  timeoutMs: number;
  rateLimit: string;
  inputSchema: Record<string, unknown>;
  sampleInput: Record<string, unknown>;
  sampleOutput: Record<string, unknown>;
}

export const MCP_TOOLS: McpToolSpec[] = [
  {
    name: 'consultar_status_e2e',
    serverName: 'mcp-pix-core',
    description:
      'Consulta em tempo real o estado de liquidação de uma transação Pix pelo identificador EndToEndId.',
    mode: 'read-only',
    requiredProfile: 'Público Interno',
    timeoutMs: 3000,
    rateLimit: '120 req/min',
    inputSchema: {
      type: 'object',
      properties: {
        endToEndId: { type: 'string', description: 'Identificador E2E BACEN' },
        incluirEventos: { type: 'boolean' },
      },
      required: ['endToEndId'],
    },
    sampleInput: {
      endToEndId: 'E00000000202612161430XYZ99123',
      incluirEventos: true,
    },
    sampleOutput: {
      status: 'LIQUIDADA',
      valorCentavos: 145000,
      latenciaAutorizacaoMs: 142,
      idempotencyCacheHit: false,
      liquidadoEm: '2026-12-16T14:30:11Z',
    },
  },
  {
    name: 'listar_divergencias_med',
    serverName: 'mcp-pix-core',
    description:
      'Lista notificações abertas no Mecanismo Especial de Devolução (MED) para conciliação técnica.',
    mode: 'read-only',
    requiredProfile: 'Engenharia',
    timeoutMs: 3000,
    rateLimit: '60 req/min',
    inputSchema: {
      type: 'object',
      properties: {
        janelaHoras: { type: 'integer' },
        limite: { type: 'integer' },
      },
      required: ['janelaHoras'],
    },
    sampleInput: {
      janelaHoras: 24,
      limite: 2,
    },
    sampleOutput: {
      totalEncontradas: 2,
      itens: [
        { protocoloMed: 'MED-88412', estado: 'EM_ANALISE', bloqueioHoras: 48 },
        { protocoloMed: 'MED-88419', estado: 'BLOQUEIO_CAUTELAR', bloqueioHoras: 72 },
      ],
    },
  },
  {
    name: 'buscar_fatura_tenant',
    serverName: 'mcp-billing-audit',
    description:
      'Recupera resumo fiscal e créditos de SLA aplicados ao tenant sem expor dados bancários brutos.',
    mode: 'read-only',
    requiredProfile: 'Jurídico & Compliance',
    timeoutMs: 2500,
    rateLimit: '40 req/min',
    inputSchema: {
      type: 'object',
      properties: {
        tenantId: { type: 'string' },
        competencia: { type: 'string' },
      },
      required: ['tenantId', 'competencia'],
    },
    sampleInput: {
      tenantId: 'tenant-enterprise-04',
      competencia: '2026-11',
    },
    sampleOutput: {
      competencia: '2026-11',
      disponibilidadeApurada: '99.96%',
      creditoSlaAplicavel: false,
      armazenamentoWorm: 'retencao-5-anos-ativa',
    },
  },
  {
    name: 'acionar_circuit_breaker_mcp',
    serverName: 'mcp-security-ops',
    description:
      'Revoga temporariamente o token de uma fonte externa suspeita de prompt injection indireto.',
    mode: 'controlled-write',
    requiredProfile: 'Diretoria & Segurança',
    timeoutMs: 2000,
    rateLimit: '10 req/min',
    inputSchema: {
      type: 'object',
      properties: {
        connectorId: { type: 'string' },
        motivo: { type: 'string' },
        aprovacaoDuplaId: { type: 'string' },
      },
      required: ['connectorId', 'motivo', 'aprovacaoDuplaId'],
    },
    sampleInput: {
      connectorId: 'ext-feed-09',
      motivo: 'Anomalia de instrução detectada em payload de documento externo',
      aprovacaoDuplaId: '4EYES-2026-019',
    },
    sampleOutput: {
      acao: 'TOKEN_REVOGADO',
      socNotificadoEmSegundos: 4,
      isolamentoAtivo: true,
    },
  },
];

export interface FineTuningSample {
  id: string;
  domain: string;
  split: 'treino' | 'validacao';
  piiSanitized: boolean;
  systemPrompt: string;
  userInput: string;
  baseModelOutput: string;
  fineTunedOutput: string;
}

export const FINE_TUNING_SAMPLES: FineTuningSample[] = [
  {
    id: 'ft-01',
    domain: 'Extração Estruturada de SLA',
    split: 'treino',
    piiSanitized: true,
    systemPrompt:
      'Extraia exclusivamente severidade, prazo máximo e responsável em JSON estrito.',
    userInput:
      'O componente API Gateway é Tier 0 e exige resposta de 15 minutos pela equipe Plataforma Core.',
    baseModelOutput:
      'Claro! De acordo com o texto informado, o API Gateway tem criticidade Tier 0 e o time Plataforma Core deve responder em 15 minutos.',
    fineTunedOutput:
      '{"componente":"API Gateway","tier":"Tier 0","prazo_sev1_min":15,"responsavel":"Plataforma Core"}',
  },
  {
    id: 'ft-02',
    domain: 'Classificação de Risco MED',
    split: 'treino',
    piiSanitized: true,
    systemPrompt:
      'Classifique a ocorrência regulatória segundo a Resolução BCB nº 103 sem texto explicativo.',
    userInput:
      'Recebedor atingiu 0,48% de contestações sobre o volume diário após janela de liquidação.',
    baseModelOutput:
      'Esse índice de 0,48% parece acima do normal. Recomendo verificar os alertas de compliance do recebedor.',
    fineTunedOutput:
      '{"categoria":"ALERTA_COMPLIANCE_MED","limiar_excedido":true,"taxa_observada_pct":0.48,"acao":"NOTIFICAR_GRC"}',
  },
  {
    id: 'ft-03',
    domain: 'Normalização de Parecer LGPD',
    split: 'validacao',
    piiSanitized: true,
    systemPrompt:
      'Padronize o parecer técnico em no máximo duas frases objetivas citando retenção.',
    userInput:
      'Logs de prompt contendo CPF mascarado do titular na rota de consulta cadastral.',
    baseModelOutput:
      'Os logs possuem CPF mascarado. Isso ajuda na privacidade conforme a LGPD e deve ser guardado conforme política.',
    fineTunedOutput:
      'Registro em conformidade: identificador pessoal mascarado via tokenização reversível em cofre seguro. Retenção obrigatória configurada para 5 anos em trilha auditável.',
  },
];

export const INITIAL_TASKS: Array<{
  id: string;
  title: string;
  description: string;
  pillar: 'Arquitetura/SpecDrive' | 'RAG' | 'MCP' | 'Fine-tuning';
  ownerProfile: AccessProfile;
  priority: 'Alta' | 'Média' | 'Baixa';
  status: 'Pendente' | 'Em andamento' | 'Concluída';
  dueDate: string;
  specRef: string;
  agentAutomated: boolean;
}> = [
  {
    id: 'TASK-101',
    title: 'Validar especificação SpecDrive da política de pré-filtragem RBAC',
    description:
      'Garantir que toda consulta no pipeline RAG execute isChunkAuthorized antes do ranqueamento entregue ao modelo.',
    pillar: 'Arquitetura/SpecDrive',
    ownerProfile: 'Diretoria & Segurança',
    priority: 'Alta',
    status: 'Concluída',
    dueDate: '2026-12-18',
    specRef: 'SPEC-SEC-01',
    agentAutomated: true,
  },
  {
    id: 'TASK-102',
    title: 'Calibrar chunkSize (650 chars) e overlap (100 chars) para contratos SLA',
    description:
      'Avaliar cobertura de cláusulas multi-parágrafo sem fragmentar tabelas convertidas de CSV para Markdown.',
    pillar: 'RAG',
    ownerProfile: 'Engenharia',
    priority: 'Alta',
    status: 'Em andamento',
    dueDate: '2026-12-20',
    specRef: 'SPEC-RAG-04',
    agentAutomated: true,
  },
  {
    id: 'TASK-103',
    title: 'Homologar timeout de 3.000 ms no conector MCP consultar_status_e2e',
    description:
      'Configurar circuit breaker e escopo read-only para evitar bloqueio de thread durante picos de liquidação Pix.',
    pillar: 'MCP',
    ownerProfile: 'Engenharia',
    priority: 'Média',
    status: 'Em andamento',
    dueDate: '2026-12-22',
    specRef: 'SPEC-MCP-02',
    agentAutomated: false,
  },
  {
    id: 'TASK-104',
    title: 'Revisar lote JSONL de pareceres LGPD antes de ajuste LoRA',
    description:
      'Confirmar remoção de identificadores pessoais (CPF/CNPJ) pela etapa DLP antes do treinamento supervisionado.',
    pillar: 'Fine-tuning',
    ownerProfile: 'Jurídico & Compliance',
    priority: 'Alta',
    status: 'Pendente',
    dueDate: '2026-12-26',
    specRef: 'SPEC-FT-03',
    agentAutomated: false,
  },
  {
    id: 'TASK-105',
    title: 'Publicar guia operacional interno de consultas assistidas pelo Agente',
    description:
      'Disponibilizar exemplos de perguntas válidas e limites de perfil para equipes operacionais.',
    pillar: 'RAG',
    ownerProfile: 'Público Interno',
    priority: 'Baixa',
    status: 'Pendente',
    dueDate: '2026-12-30',
    specRef: 'SPEC-OPS-07',
    agentAutomated: true,
  },
];

