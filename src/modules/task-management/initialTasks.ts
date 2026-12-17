/**
 * Backlog inicial da Gestão de tarefas, vinculado aos pilares SpecDrive e perfis RBAC.
 */
import type { AccessProfile } from '../../shared/types/domain';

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
