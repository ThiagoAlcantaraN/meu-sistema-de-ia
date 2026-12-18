import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy } from 'lucide-react';
import type { AppView } from '../../shared/types/domain';
import { MarkdownRenderer } from '../../shared/components/MarkdownRenderer';

interface ReadmeModuleViewProps {
  onBackHome: () => void;
  onNavigate: (view: AppView) => void;
}

const README_MARKDOWN = `# Meu sistema de IA

Plataforma modular que construí como demonstração técnica de análise documental com Agente de IA, pipeline **RAG**, protocolo **MCP**, estratégia de **Fine-tuning**, **Arquitetura/SpecDrive** e **Gestão de tarefas**.

## 1. Mapa de Módulos

- **Readme**: Visão inicial de documentação, estrutura do código e roteiro de apresentação ao vivo.
- **Arquitetura/SpecDrive**: Decisão arquitetural (monólito modular) com alternativas e trade-offs, stack por camada, método SpecDrive, pipeline de IA, matriz RBAC e trilha de auditoria.
- **Gestão de tarefas**: roadmap (com um mini-Kanban por release) e Kanban do backlog real do projeto, organizado em épicos, features e histórias, com a divisão de trabalho entre mim e a IA.
- **RAG**: Upload e ingestão documental, conversão para Markdown, geração de chunks com overlap e chat fundamentado com citações rastreáveis.
- **MCP**: Catálogo de ferramentas corporativas via Model Context Protocol, contratos JSON Schema e simulação de permissões.
- **Fine-tuning**: Curadoria de exemplos JSONL, parâmetros LoRA/SFT, sanitização prévia de PII e comparativo de saída estruturada.

## 2. Organização Modular do Código

Organizei cada módulo da tela na sua própria pasta em \`src/modules/\`, com tela, regras e dados juntos.

- \`src/modules/rag/engine/\`: chunking (\`chunkingEngine.ts\`), recuperação com pré-filtro RBAC (\`retrievalEngine.ts\`) e conector do agente (\`agentConnector.ts\`).
- \`src/modules/agent-tai/\`: coruja assistente TAI (\`OwlAssistant.tsx\`, \`CorujaTai.tsx\`) e detecção de intenção (\`homeWorkflowEngine.ts\`).
- \`src/modules/mcp/\`, \`fine-tuning/\`, \`task-management/\`, \`architecture-specdrive/\`, \`home/\`, \`readme/\`: uma pasta por módulo.
- \`src/shared/\`: tipos de domínio (\`types/domain.ts\`), regras RBAC (\`rbac/accessControl.ts\`) e componentes reutilizáveis.
- \`server/\`: backend Express. Rotas em \`server/routes/\` e integração com o Claude e a Cohere em \`server/ai/\`.
- \`docs/ARQUITETURA.md\`: Documentação técnica consolidada do projeto.

## 3. Roteiro que Uso na Demonstração ao Vivo

1. Abro **Arquitetura/SpecDrive** para explicar a decisão pelo monólito modular, a stack e o método SpecDrive.
2. Em **Gestão de tarefas**, mostro o roadmap, com as histórias de cada release em cada fase, e o Kanban: cada história com critérios de aceite, divisão Eu × IA e o commit que a entregou.
3. Clico na **coruja (TAI)** no canto inferior direito (ela pode ser arrastada para qualquer lugar) e envio *"Quero subir meu documento de regras de XPTO"* para disparar a ingestão conversacional.
4. Abro o **RAG** para inspecionar o documento convertido em Markdown, ajustar \`chunkSize\` e \`overlap\` em tempo real e validar citações por chunk.`;

export const ReadmeModuleView: React.FC<ReadmeModuleViewProps> = ({
  onBackHome,
  onNavigate,
}) => {
  const [viewMode, setViewMode] = useState<'rendered' | 'source'>('rendered');
  const [copied, setCopied] = useState(false);

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(README_MARKDOWN);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const quickLinks: Array<{ label: string; view: AppView }> = [
    { label: 'Arquitetura/SpecDrive', view: 'architecture' },
    { label: 'Gestão de tarefas', view: 'tasks' },
    { label: 'RAG', view: 'rag' },
    { label: 'MCP', view: 'mcp' },
    { label: 'Fine-tuning', view: 'fine-tuning' },
  ];

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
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
            <span>Readme</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Readme — Documentação Técnica e Guia de Apresentação
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('rendered')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'rendered'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Leitura
            </button>
            <button
              type="button"
              onClick={() => setViewMode('source')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'source'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Fonte .md
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Copiado' : 'Copiar Markdown'}
          </button>
        </div>
      </div>

      {/* Atalhos rápidos para os módulos */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-600">
          Acesso direto aos módulos documentados:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {quickLinks.map((link) => (
            <button
              key={link.view}
              type="button"
              onClick={() => onNavigate(link.view)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              {link.label}
              <ArrowRight className="h-3 w-3 text-slate-500" />
            </button>
          ))}
        </div>
      </section>

      {/* Conteúdo principal do Readme */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        {viewMode === 'rendered' ? (
          <div className="max-w-4xl">
            <MarkdownRenderer markdown={README_MARKDOWN} />
          </div>
        ) : (
          <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700 overflow-x-auto">
            {README_MARKDOWN}
          </pre>
        )}
      </section>
    </div>
  );
};
