import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckSquare,
  Cpu,
  Database,
  Layers,
  Network,
  Package,
} from 'lucide-react';
import { BACKLOG_SUMMARY } from '../../shared/specdrive/metrics';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { PROFILE } from '../profile/profileData';
import { useStudy } from '../study/StudyAccess';
import { VisitLinkButton } from './VisitLinkButton';
import type { AccessProfile, AppView } from '../../shared/types/domain';

interface HomeViewProps {
  documentCount: number;
  chunkCount: number;
  mcpToolCount: number;
  fineTuningSampleCount: number;
  auditEventCount: number;
  userProfile: AccessProfile;
  onSelectModule: (view: AppView) => void;
  onOpenAgentChat: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  documentCount,
  chunkCount,
  mcpToolCount,
  fineTuningSampleCount,
  auditEventCount,
  userProfile,
  onSelectModule,
  onOpenAgentChat,
}) => {
  const { unlocked } = useStudy();
  const topicCards: Array<{
    id: AppView;
    index: string;
    title: string;
    subtitle: string;
    description: string;
    meta: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'readme',
      index: '01',
      title: 'Readme',
      subtitle: 'Documentação e Guia da Demonstração',
      description:
        'Visão inicial do projeto, mapa completo dos módulos, estrutura do código em TypeScript e o roteiro que uso na apresentação técnica ao vivo.',
      meta: '6 módulos · Guia técnico',
      icon: BookOpen,
    },
    {
      id: 'architecture',
      index: '02',
      title: 'Arquitetura/SpecDrive',
      subtitle: 'Decisões, Stack e Método de Entrega',
      description:
        'Por que escolhi um monólito modular, a stack de cada camada, o método SpecDrive de especificação e o pipeline de IA com RBAC e auditoria.',
      meta: `ADR-001 · ${auditEventCount} eventos auditados`,
      icon: Layers,
    },
    {
      id: 'tasks',
      index: '03',
      title: 'Gestão de tarefas',
      subtitle: 'Roadmap do Produto e Kanban SpecDrive',
      description:
        'O backlog real deste projeto: épicos, features e histórias, divisão de trabalho entre mim e a IA e evidência de cada entrega.',
      meta: `${BACKLOG_SUMMARY.done}/${BACKLOG_SUMMARY.stories} histórias concluídas`,
      icon: CheckSquare,
    },
    {
      id: 'produtos',
      index: '04',
      title: 'Produtos',
      subtitle: 'Cases e métodos',
      description:
        'Cases reais e os métodos de gestão de produtos: descoberta, histórias, roadmap, priorização, métricas, pessoas e produto de IA.',
      meta: '5 cases · 10 seções',
      icon: Package,
    },
    {
      id: 'rag',
      index: '05',
      title: 'RAG',
      subtitle: 'Retrieval-Augmented Generation',
      description:
        'O pipeline que implementei de ingestão documental, conversão para Markdown, geração de chunks com overlap, pré-filtragem RBAC e consulta com citações.',
      meta: `${documentCount} documentos · ${chunkCount} chunks ativos`,
      icon: Database,
    },
    {
      id: 'mcp',
      index: '06',
      title: 'MCP',
      subtitle: 'Model Context Protocol',
      description:
        'Integrei duas APIs públicas reais (CEP e cotação do dólar), da API pura à tool do agente e ao servidor MCP que qualquer agente pode conectar.',
      meta: `${mcpToolCount} APIs reais · servidor MCP em /mcp`,
      icon: Network,
    },
    {
      id: 'fine-tuning',
      index: '07',
      title: 'Fine-tuning',
      subtitle: 'Especialização Supervisionada & LoRA',
      description:
        'Simulador com exemplos no prompt: valida o arquivo JSONL, mascara CPF, aponta contradições e compara o mesmo modelo antes e depois.',
      meta: `${fineTuningSampleCount} exemplos JSONL · SFT / LoRA`,
      icon: Cpu,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Cabeçalho principal da Home */}
      <header className="border-b border-slate-200 pb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex max-w-2xl flex-col gap-6">
          {/* Quem sou eu: foto, nome e headline, acima do título */}
          <button
            type="button"
            onClick={() => onSelectModule('profile')}
            className="group flex items-center gap-4 self-start rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            aria-label={`Quem sou eu: ${PROFILE.displayName}, ${PROFILE.headline}`}
          >
            <span className="shrink-0 rounded-full p-[3px] bg-gradient-to-tr from-blue-600 via-sky-400 to-emerald-400 transition-transform group-hover:scale-105">
              <ProfileAvatar size="xl" />
            </span>
            <span className="min-w-0">
              <span className="block text-xl font-bold leading-tight tracking-tight text-slate-900">
                {PROFILE.displayName}
              </span>
              <span className="mt-0.5 block text-sm font-medium leading-snug text-blue-700">{PROFILE.headline}</span>
              <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 group-hover:text-slate-900">
                Quem sou eu
                <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </span>
          </button>

          <div className="space-y-1.5">
            <div className="text-xs text-slate-500">Workspace / Home</div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Meu sistema de IA
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Selecione um dos módulos abaixo para explorar o funcionamento técnico ao vivo ou clique na coruja no canto da tela para conversar com a TAI.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 shrink-0">
          <span className="font-mono">
            Perfil ativo: <strong className="text-slate-900">{userProfile}</strong>
          </span>
          <button
            type="button"
            onClick={onOpenAgentChat}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Conversar com TAI
          </button>
          {unlocked && <VisitLinkButton />}
        </div>
      </header>

      {/* Grade: Readme -> Arquitetura/SpecDrive -> Gestão de tarefas -> Produtos -> RAG -> MCP -> Fine-tuning */}
      <section aria-label="Módulos do sistema">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {topicCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectModule(card.id)}
                className="group rounded-lg border border-slate-200 bg-white p-6 text-left transition-colors hover:border-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-400 group-hover:text-slate-900 transition-colors">
                      {card.index}
                    </span>
                    <Icon className="h-5 w-5 text-slate-400 group-hover:text-slate-900 transition-colors" />
                  </div>

                  <div>
                    <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                      {card.title}
                    </h2>
                    <div className="text-xs font-medium text-blue-700 mt-0.5">
                      {card.subtitle}
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600">
                    {card.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                  <span className="font-mono tabular-nums text-slate-500">
                    {card.meta}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-900 group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                    Acessar
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
