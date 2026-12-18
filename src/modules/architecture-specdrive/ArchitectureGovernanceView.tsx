import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Database,
  FileCode2,
  GitBranch,
  Lock,
  Network,
  Shield,
} from 'lucide-react';
import { ACCESS_PROFILES, RBAC_PERMISSIONS } from '../../shared/rbac/accessControl';
import type { AccessProfile, AuditLogEntry } from '../../shared/types/domain';
import { ArchitectureDecisionSection } from './sections/ArchitectureDecisionSection';
import { SpecDriveMethodSection } from './sections/SpecDriveMethodSection';
import { ArchitectureMapsSection } from './sections/ArchitectureMapsSection';
import { SystemOverviewSection } from './sections/SystemOverviewSection';
import { TechStackSection } from './sections/TechStackSection';

interface ArchitectureGovernanceViewProps {
  activeProfile: AccessProfile;
  auditLogs: AuditLogEntry[];
  onBackHome: () => void;
  onOpenTasks: () => void;
}

interface StageSpec {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  modulePath: string;
  summary: string;
  inputs: string;
  outputs: string;
  securityControl: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PIPELINE_STAGES: StageSpec[] = [
  {
    id: 'ingest',
    number: '01',
    title: 'Ingestão & Markdown',
    subtitle: 'Normalização estrutural',
    modulePath: 'src/modules/rag/engine/chunkingEngine.ts',
    summary:
      'Converte arquivos heterogêneos (PDF, TXT, CSV, JSON) em Markdown canônico preservando hierarquia semântica de títulos, listas e tabelas.',
    inputs: 'Arquivo bruto + metadados de origem + classificação DLP',
    outputs: 'Documento normalizado em Markdown com marcadores de seção',
    securityControl:
      'Sanitização prévia de PII (CPF/chaves) e validação de formato antes de persistência.',
    icon: FileCode2,
  },
  {
    id: 'chunking',
    number: '02',
    title: 'Chunking & Overlap',
    subtitle: 'Segmentação com contexto',
    modulePath: 'src/modules/rag/engine/chunkingEngine.ts',
    summary:
      'Divide o Markdown em janelas deslizantes configuráveis, mantendo sobreposição (overlap) controlada entre blocos para não perder referências entre cláusulas.',
    inputs: 'Markdown estruturado + chunkSize + chunkOverlap',
    outputs: 'Lista de DocumentChunk com índice, tokens estimados e RBAC herdado',
    securityControl:
      'Cada chunk recebe metadado imutável accessProfile herdado da seção de origem.',
    icon: GitBranch,
  },
  {
    id: 'retrieval',
    number: '03',
    title: 'Recuperação Híbrida',
    subtitle: 'Pré-filtro RBAC + Ranking',
    modulePath: 'src/modules/rag/engine/retrievalEngine.ts',
    summary:
      'Executa busca combinando correspondência lexical (BM25) e relevância de seção/embedding. O filtro RBAC é aplicado antes da ordenação final entregue ao modelo.',
    inputs: 'Query do usuário + perfil RBAC + índice de chunks',
    outputs: 'Top-K chunks autorizados + contagem de trechos bloqueados',
    securityControl:
      'Pré-filtragem determinística (Pre-Retrieval ACL) impede vazamento no contexto do LLM.',
    icon: Database,
  },
  {
    id: 'mcp-api',
    number: '04',
    title: 'Agente, MCP & API',
    subtitle: 'Orquestração e ferramentas',
    modulePath: 'server/routes/agentChat.ts · src/modules/rag/engine/agentConnector.ts',
    summary:
      'Concentrei as chamadas ao Claude no servidor (/api/rag/ask, orquestrado por um grafo do LangGraph, e /api/agent/chat) com o SDK da Anthropic, e publiquei duas APIs públicas como tools num servidor MCP em /mcp.',
    inputs: 'Pergunta + histórico recente + Top-K chunks autorizados',
    outputs: 'Resposta aterrada com citações explícitas [Chunk #XX]',
    securityControl:
      'Chaves ANTHROPIC_API_KEY e COHERE_API_KEY isoladas no servidor; escopos MCP limitados e timeout rígido.',
    icon: Network,
  },
  {
    id: 'finetuning',
    number: '05',
    title: 'RAG vs. Fine-Tuning',
    subtitle: 'Estratégia de especialização',
    modulePath: 'Decisão Arquitetural',
    summary:
      'RAG resolve conhecimento factual dinâmico e auditável por fonte. Fine-tuning fica restrito a formatação específica, tom institucional ou classificação especializada.',
    inputs: 'Requisitos de atualização, governança e custo',
    outputs: 'Separação clara entre memória documental (RAG) e pesos do modelo',
    securityControl:
      'Documentos confidenciais nunca alimentam treinamento de modelos compartilhados.',
    icon: ArrowRight,
  },
  {
    id: 'governance',
    number: '06',
    title: 'Governança & Auditoria',
    subtitle: 'RBAC, LGPD e rastreabilidade',
    modulePath: 'src/shared/rbac/accessControl.ts',
    summary:
      'Garante rastreabilidade ponta a ponta: toda consulta registra usuário, perfil ativo, chunks recuperados e eventuais bloqueios de permissão.',
    inputs: 'Eventos de ingestão, chunking e consultas ao agente',
    outputs: 'Trilha de auditoria verificável e conformidade LGPD',
    securityControl:
      'Princípio do menor privilégio + resposta explicável por citação verificável.',
    icon: Shield,
  },
];

export const ArchitectureGovernanceView: React.FC<ArchitectureGovernanceViewProps> = ({
  activeProfile,
  auditLogs,
  onBackHome,
  onOpenTasks,
}) => {
  const [selectedStageId, setSelectedStageId] = useState<string>('retrieval');

  const selectedStage =
    PIPELINE_STAGES.find((s) => s.id === selectedStageId) ?? PIPELINE_STAGES[0];

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="h-3 w-3" />
            Home
          </button>
          <span aria-hidden="true">/</span>
          <span>Arquitetura/SpecDrive</span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          Arquitetura/SpecDrive — Decisões, Stack e Método de Entrega
        </h1>
        <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-600">
          Como pensei este sistema: o estilo de arquitetura que escolhi e o porquê, as tecnologias de
          cada camada, o método SpecDrive com que transformo especificações em entregas e, por fim, o
          pipeline de IA com os controles de segurança e governança que implementei.
        </p>
      </div>

      <ArchitectureMapsSection />
      <ArchitectureDecisionSection />
      <SystemOverviewSection />
      <TechStackSection />
      <SpecDriveMethodSection onOpenBoard={onOpenTasks} />

      <div className="border-t border-slate-200 pt-6">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Pipeline de IA e governança
        </div>
      </div>

      {/* 1. Fluxo interativo ponta a ponta */}
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            06. Fluxo do Pipeline e Camadas de Integração
          </h2>
          <span className="text-xs text-slate-500">
            Selecione um estágio para inspecionar contratos e controles
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {PIPELINE_STAGES.map((stage) => {
            const Icon = stage.icon;
            const active = stage.id === selectedStage.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setSelectedStageId(stage.id)}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {stage.number}
                  </span>
                  <Icon
                    className={`h-4 w-4 ${
                      active ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  />
                </div>
                <div className="text-xs font-semibold leading-snug">
                  {stage.title}
                </div>
                <div
                  className={`text-[11px] mt-0.5 leading-tight ${
                    active ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {stage.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        {/* Painel de detalhe técnico do estágio selecionado */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {selectedStage.number}. {selectedStage.title}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {selectedStage.summary}
              </p>
            </div>
            <code className="font-mono text-[11px] text-slate-600 bg-slate-100 px-2.5 py-1 rounded self-start sm:self-center whitespace-nowrap">
              {selectedStage.modulePath}
            </code>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
            <div>
              <div className="font-medium text-slate-500 mb-1">Entrada</div>
              <div className="text-slate-800 leading-relaxed">
                {selectedStage.inputs}
              </div>
            </div>
            <div>
              <div className="font-medium text-slate-500 mb-1">Saída</div>
              <div className="text-slate-800 leading-relaxed">
                {selectedStage.outputs}
              </div>
            </div>
            <div>
              <div className="font-medium text-slate-500 mb-1">
                Controle de Segurança
              </div>
              <div className="text-slate-800 leading-relaxed">
                {selectedStage.securityControl}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Matriz de decisão: RAG vs MCP vs Fine-Tuning */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          07. Critérios Arquiteturais: RAG vs. MCP/API vs. Fine-Tuning
        </h2>

        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <th className="px-4 py-2.5 font-semibold">Abordagem</th>
                <th className="px-4 py-2.5 font-semibold">Papel no Sistema</th>
                <th className="px-4 py-2.5 font-semibold">Atualização de Dados</th>
                <th className="px-4 py-2.5 font-semibold">Rastreabilidade</th>
                <th className="px-4 py-2.5 font-semibold">Quando Adotar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                  Pipeline RAG
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Injeta conhecimento documental sob demanda no prompt
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Imediata via reindexação de chunks
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Alta (citação por chunk e seção)
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Manuais, contratos, políticas, compliance e bases que mudam com frequência
                </td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                  MCP / API Tools
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Conecta o agente a sistemas transacionais em tempo real
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Tempo real via chamadas autenticadas
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Alta (log de invocação de ferramenta)
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Consultas de status, saldo, tickets, métricas operacionais e ações controladas
                </td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                  Fine-Tuning
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Ajusta pesos do modelo para estilo, léxico ou formato específico
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Lenta (novo ciclo de treino e avaliação)
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Baixa (conhecimento implícito nos pesos)
                </td>
                <td className="px-4 py-3 text-slate-700">
                  Extração estruturada repetitiva, redução de prompt longo ou jargão muito específico
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Matriz RBAC e Trilha de Auditoria da Sessão */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Matriz RBAC */}
        <div className="xl:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              08. Matriz de Controle de Acesso (RBAC)
            </h2>
            <span className="text-xs text-slate-500">
              Perfil ativo: <strong className="text-slate-800">{activeProfile}</strong>
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="px-3.5 py-2.5 font-semibold">Perfil Solicitante</th>
                  {ACCESS_PROFILES.map((col) => (
                    <th key={col} className="px-2.5 py-2.5 font-semibold text-center">
                      {col.split(' ')[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {ACCESS_PROFILES.map((role) => {
                  const isCurrent = role === activeProfile;
                  const allowed = RBAC_PERMISSIONS[role];
                  return (
                    <tr
                      key={role}
                      className={isCurrent ? 'bg-blue-50/50' : 'hover:bg-slate-50/60'}
                    >
                      <td className="px-3.5 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {role}
                      </td>
                      {ACCESS_PROFILES.map((target) => {
                        const granted = allowed.includes(target);
                        return (
                          <td key={target} className="px-2.5 py-2.5 text-center font-mono">
                            {granted ? (
                              <span className="text-emerald-700 font-medium">
                                Permitido
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-400">
                                <Lock className="h-3 w-3" />
                                Negado
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Trilha de Auditoria ao vivo */}
        <div className="xl:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              09. Trilha de Auditoria da Sessão
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {auditLogs.length} evento(s)
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="max-h-[260px] overflow-y-auto divide-y divide-slate-200">
              {auditLogs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Nenhum evento registrado ainda nesta sessão.
                </div>
              ) : (
                auditLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-4 py-2.5 text-xs flex flex-col gap-1 hover:bg-slate-50/60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span className="font-semibold text-slate-900">
                          {entry.action}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-blue-700">{entry.userProfile}</span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {new Date(entry.timestamp).toLocaleTimeString('pt-BR')}
                      </span>
                    </div>
                    <div className="text-slate-600 leading-snug">
                      {entry.details}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
