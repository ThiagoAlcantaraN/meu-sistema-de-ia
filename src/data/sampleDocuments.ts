import type { AccessProfile, DocumentRecord } from '../types/rag';

/**
 * Hierarquia e matriz de permissões RBAC.
 * Define exatamente quais classificações de chunks cada perfil pode recuperar.
 */
export const RBAC_PERMISSIONS: Record<AccessProfile, AccessProfile[]> = {
  'Público Interno': ['Público Interno'],
  Engenharia: ['Público Interno', 'Engenharia'],
  'Jurídico & Compliance': ['Público Interno', 'Jurídico & Compliance'],
  'Diretoria & Segurança': [
    'Público Interno',
    'Engenharia',
    'Jurídico & Compliance',
    'Diretoria & Segurança',
  ],
};

export const ACCESS_PROFILES: AccessProfile[] = [
  'Público Interno',
  'Engenharia',
  'Jurídico & Compliance',
  'Diretoria & Segurança',
];

/**
 * Documentos técnicos pré-carregados para demonstração imediata ao vivo.
 * Comentários HTML `<!-- rbac: Perfil -->` simulam classificadores de DLP/metadados
 * atribuídos durante a ingestão documental.
 */
export const SAMPLE_DOCUMENTS: DocumentRecord[] = [
  {
    id: 'doc-politica-ia-seguranca',
    title: 'Política Corporativa de IA Generativa, RAG e Segurança',
    fileName: 'politica-ia-seguranca-v2.md',
    sourceType: 'md',
    sizeBytes: 4820,
    uploadedAt: '2026-11-18T10:30:00Z',
    isPreset: true,
    suggestedQuestions: [
      'Quais são os requisitos obrigatórios de chunking e retenção de logs?',
      'Como funciona o bloqueio de dados pessoais (PII) antes da indexação vetorial?',
      'Quais chaves e limites operacionais estão restritos à Diretoria & Segurança?',
    ],
    rawContent: `# Política Corporativa de IA Generativa, RAG e Segurança

<!-- rbac: Público Interno -->
## 1. Visão Geral e Escopo
Esta norma estabelece as diretrizes oficiais para construção, implantação e auditoria de sistemas baseados em Geração Aumentada por Recuperação (RAG) e Agentes de IA na organização. Aplica-se a todas as squads de produto, plataformas de dados e fornecedores integrados via API ou protocolo MCP.

O princípio fundamental é o aterramento factual (grounding): nenhuma resposta automatizada para clientes ou analistas pode afirmar políticas contratuais sem referência explícita a um documento homologado no repositório institucional.

<!-- rbac: Engenharia -->
## 2. Padrões Técnicos do Pipeline de Ingestão e Chunking
Todo documento ingerido (PDF, DOCX, HTML ou CSV) deve ser normalizado para Markdown estruturado antes da segmentação. A normalização preserva hierarquia de títulos (#, ##, ###), tabelas e listas numeradas para evitar perda de contexto semântico.

Os parâmetros padrão homologados pela Engenharia de Plataforma são:
- Tamanho alvo de chunk: entre 550 e 800 caracteres (~140 a 200 tokens).
- Overlap obrigatório: mínimo de 15% (entre 90 e 140 caracteres) para preservar continuidade em cláusulas e definições técnicas.
- Índice vetorial híbrido: combinação de embeddings densos (768 dimensões) com índice léxico BM25 para códigos de erro, siglas e identificadores de contrato.
- Metadados obrigatórios em cada chunk: document_id, section_heading, ingested_at, source_hash e access_profile.

<!-- rbac: Jurídico & Compliance -->
## 3. Conformidade LGPD, Retenção e Dados Pessoais (PII)
Antes da geração de embeddings, o estágio de sanitização (DLP) deve detectar e mascarar CPF, CNPJ, e-mails pessoais e dados bancários não essenciais utilizando tokens reversíveis apenas em cofre seguro.

Logs de consultas ao agente devem ser mantidos por 5 anos para trilhas de auditoria regulatória (BACEN e ANPD), registrando obrigatoriamente o identificador do usuário, perfil RBAC ativo, hashes dos chunks recuperados e timestamp UTC. É proibido utilizar prompts ou documentos confidenciais de clientes para fine-tuning de modelos externos de terceiros.

<!-- rbac: Diretoria & Segurança -->
## 4. Controles Críticos, Chaves KMS e Resposta a Incidentes
As chaves de criptografia de envelope (AES-256-GCM) do banco vetorial são rotacionadas automaticamente a cada 30 dias via Cloud KMS dedicado em us-east1. O acesso direto ao namespace de snapshots de auditoria exige aprovação dupla (Four-Eyes Principle) pela Diretoria de Segurança da Informação.

Em caso de suspeita de exfiltração via Prompt Injection indireto em documentos externos, o circuito de isolamento (Circuit Breaker) revoga imediatamente o token MCP da fonte comprometida e notifica o SOC em até 15 minutos.`,
    markdownContent: '',
  },
  {
    id: 'doc-arquitetura-pagamentos-pix',
    title: 'Especificação Técnica: Gateway Pix & Core de Liquidação v3',
    fileName: 'spec-gateway-pix-v3.txt',
    sourceType: 'txt',
    sizeBytes: 4290,
    uploadedAt: '2026-12-02T14:15:00Z',
    isPreset: true,
    suggestedQuestions: [
      'Qual é o SLA de latência p99 e a estratégia de idempotência do Gateway Pix?',
      'Como o conector MCP expõe consultas de liquidação para o Agente de Operações?',
      'Quais são os limites de alçada e contingência aprovados pela Diretoria?',
    ],
    rawContent: `# Especificação Técnica: Gateway Pix & Core de Liquidação v3

<!-- rbac: Público Interno -->
## 1. Resumo Executivo da Arquitetura
O Gateway Pix v3 centraliza iniciação de pagamentos instantâneos, conciliação D+0 e tratamento de devoluções (MED) com alta disponibilidade ativo-ativo em duas regiões. A camada de mensageria opera sobre tópicos particionados com garantia de entrega pelo menos uma vez e processamento idempotente.

<!-- rbac: Engenharia -->
## 2. SLAs, Idempotência e Conector MCP
A meta operacional de latência ponta a ponta no fluxo de autorização síncrona é de p95 <= 180 ms e p99 <= 420 ms, com disponibilidade mensal mínima de 99,97%.

Regras de engenharia obrigatórias:
1. Toda requisição POST /v3/pix/transfers exige o cabeçalho Idempotency-Key (UUID v4), mantido em cache distribuído por 24 horas.
2. Timeouts com o SPI (Sistema de Pagamentos Instantâneos) disparam máquina de estados assíncrona com backoff exponencial (1s, 4s, 16s) antes da reconciliação.
3. O servidor MCP (Model Context Protocol) expõe exclusivamente ferramentas read-only (consultar_status_e2e, listar_divergencias_med) com escopo OAuth limitado e timeout de 3 segundos.

<!-- rbac: Jurídico & Compliance -->
## 3. Regras Regulatórias MED e Bloqueio Cautelar
Nos termos da Resolução BCB nº 103, notificações de infração via Mecanismo Especial de Devolução (MED) bloqueiam preventivamente o saldo contestado por até 72 horas. A equipe de Compliance deve receber alerta estruturado sempre que o índice de contestação de um recebedor ultrapassar 0,35% do volume diário.

<!-- rbac: Diretoria & Segurança -->
## 4. Alçadas Executivas e Contingência de Liquidez
Transações unitárias acima de R$ 2.500.000,00 ou lotes de liquidação noturna fora da janela padrão exigem assinatura criptográfica HSM vinculada à alçada da Diretoria Financeira. A reserva de contingência mantida em conta PI deve cobrir no mínimo 125% do pico histórico de saída das últimas 6 semanas.`,
    markdownContent: '',
  },
  {
    id: 'doc-contrato-sla-cloud',
    title: 'Anexo Técnico: SLA Corporativo & Matriz de Responsabilidades',
    fileName: 'anexo-sla-corporativo.csv',
    sourceType: 'csv',
    sizeBytes: 2150,
    uploadedAt: '2026-12-08T09:00:00Z',
    isPreset: true,
    suggestedQuestions: [
      'Qual é o tempo máximo de resposta para incidentes Severidade 1 (Crítico)?',
      'Quais créditos financeiros se aplicam quando a disponibilidade fica abaixo de 99,9%?',
      'Quem é o responsável pela rotação de segredos e auditoria trimestral?',
    ],
    rawContent: `Componente,Nivel_Criticidade,SLA_Disponibilidade,Tempo_Resposta_Sev1,Perfil_Acesso,Responsavel
API Gateway & Roteamento RAG,Critico (Tier 0),99.95%,15 minutos,Engenharia,Plataforma Core
Banco Vetorial & Embeddings,Alto (Tier 1),99.90%,30 minutos,Engenharia,Dados & IA
Trilha de Auditoria & Cofre PII,Critico (Tier 0),99.99%,15 minutos,Jurídico & Compliance,Segurança & GRC
Painel Operacional Interno,Medio (Tier 2),99.50%,2 horas,Público Interno,Operações
Rotação de Chaves KMS & HSM,Critico (Tier 0),99.99%,10 minutos,Diretoria & Segurança,CISO / Infraestrutura
Credito Contratual por Violacao (<99.9%),Clausula Financeira,10% da fatura mensal,Notificacao em 5 dias uteis,Jurídico & Compliance,Jurídico Corporativo`,
    markdownContent: '',
  },
];
