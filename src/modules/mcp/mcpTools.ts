/**
 * Catálogo de ferramentas MCP (Model Context Protocol) usado na demonstração.
 * Cada ferramenta declara modo (read-only/controlled-write), perfil RBAC exigido,
 * timeout, rate limit e exemplos de entrada/saída.
 */
import type { AccessProfile } from '../../shared/types/domain';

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
