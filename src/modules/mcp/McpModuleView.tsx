import React, { useState } from 'react';
import { ArrowLeft, Lock, Play, Terminal } from 'lucide-react';
import { MCP_TOOLS, type McpToolSpec } from './mcpTools';
import { isChunkAuthorized } from '../../shared/rbac/accessControl';
import type { AccessProfile } from '../../shared/types/domain';

interface McpModuleViewProps {
  userProfile: AccessProfile;
  onBackHome: () => void;
}

export const McpModuleView: React.FC<McpModuleViewProps> = ({
  userProfile,
  onBackHome,
}) => {
  const [selectedToolName, setSelectedToolName] = useState<string>(
    MCP_TOOLS[0].name
  );
  const [executionResult, setExecutionResult] = useState<{
    allowed: boolean;
    latencyMs: number;
    payload: Record<string, unknown>;
  } | null>(null);

  const selectedTool: McpToolSpec =
    MCP_TOOLS.find((t) => t.name === selectedToolName) ?? MCP_TOOLS[0];

  const isAuthorized = isChunkAuthorized(
    userProfile,
    selectedTool.requiredProfile
  );

  const handleSelectTool = (toolName: string) => {
    setSelectedToolName(toolName);
    setExecutionResult(null);
  };

  const handleSimulateCall = () => {
    const simulatedLatency = Math.min(selectedTool.timeoutMs - 400, 145);
    if (!isAuthorized) {
      setExecutionResult({
        allowed: false,
        latencyMs: 18,
        payload: {
          jsonrpc: '2.0',
          error: {
            code: -32003,
            message: `Acesso negado pela política RBAC: ferramenta "${selectedTool.name}" exige perfil "${selectedTool.requiredProfile}", mas a sessão opera como "${userProfile}".`,
          },
        },
      });
      return;
    }

    setExecutionResult({
      allowed: true,
      latencyMs: simulatedLatency,
      payload: {
        jsonrpc: '2.0',
        tool: selectedTool.name,
        server: selectedTool.serverName,
        result: selectedTool.sampleOutput,
      },
    });
  };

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
            <span>MCP</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            MCP — Model Context Protocol e Ferramentas Conectadas
          </h1>
        </div>

        <div className="text-xs font-mono text-slate-600 shrink-0">
          Perfil ativo: <strong className="text-slate-900">{userProfile}</strong>
        </div>
      </div>

      {/* Resumo arquitetural do protocolo */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          01. Papel do MCP na Arquitetura
        </h2>
        <p className="text-xs leading-relaxed text-slate-600 max-w-4xl">
          Enquanto o pipeline RAG recupera conhecimento documental estático ou versionado, o{' '}
          <strong className="font-semibold text-slate-900">MCP (Model Context Protocol)</strong>{' '}
          padroniza como o Agente invoca ferramentas corporativas em tempo real (APIs internas, bancos transacionais e filas) com esquema tipado, escopo OAuth/RBAC e limites rígidos de timeout.
        </p>

        <div className="grid grid-cols-1 gap-4 pt-2 border-t border-slate-200 md:grid-cols-3 text-xs">
          <div>
            <div className="font-medium text-slate-500 mb-1">Contrato Padronizado</div>
            <div className="text-slate-800">
              JSON-RPC 2.0 com descoberta dinâmica de ferramentas e validação de schema antes da execução.
            </div>
          </div>
          <div>
            <div className="font-medium text-slate-500 mb-1">Isolamento de Credenciais</div>
            <div className="text-slate-800">
              O modelo recebe apenas o resultado estruturado; tokens e strings de conexão permanecem no servidor MCP.
            </div>
          </div>
          <div>
            <div className="font-medium text-slate-500 mb-1">Governança de Escrita</div>
            <div className="text-slate-800">
              Ferramentas de escrita exigem escopo elevado e confirmação explícita fora do fluxo autônomo.
            </div>
          </div>
        </div>
      </section>

      {/* Catálogo e Simulador Interativo de Chamada MCP */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Lista de ferramentas */}
        <section className="xl:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              02. Catálogo de Ferramentas MCP ({MCP_TOOLS.length})
            </h2>
            <p className="text-xs text-slate-500">
              Selecione uma ferramenta para inspecionar contrato e testar permissão RBAC.
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            {MCP_TOOLS.map((tool) => {
              const selected = tool.name === selectedTool.name;
              const allowed = isChunkAuthorized(userProfile, tool.requiredProfile);
              return (
                <button
                  key={tool.name}
                  type="button"
                  onClick={() => handleSelectTool(tool.name)}
                  className={`w-full p-4 text-left transition-colors ${
                    selected ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-xs font-semibold truncate">
                      {tool.name}
                    </span>
                    <span
                      className={`font-mono text-[11px] shrink-0 ${
                        selected
                          ? 'text-slate-300'
                          : allowed
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {allowed ? 'Autorizada' : 'Restrita'}
                    </span>
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      selected ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {tool.description}
                  </p>
                  <div
                    className={`mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums ${
                      selected ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    <span>{tool.serverName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tool.mode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tool.requiredProfile}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Inspetor & Executor */}
        <section className="xl:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 font-mono">
                {selectedTool.name}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 font-mono tabular-nums">
                <span>Timeout {selectedTool.timeoutMs} ms</span>
                <span aria-hidden="true">·</span>
                <span>Rate limit {selectedTool.rateLimit}</span>
                <span aria-hidden="true">·</span>
                <span>Exige {selectedTool.requiredProfile}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSimulateCall}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthorized ? (
                <Play className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              Simular Chamada MCP
            </button>
          </div>

          <div className="p-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <div className="text-xs font-medium text-slate-700 mb-1.5">
                  Schema de Entrada (JSON Schema)
                </div>
                <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700">
                  {JSON.stringify(selectedTool.inputSchema, null, 2)}
                </pre>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-700 mb-1.5">
                  Argumentos Enviados pelo Agente
                </div>
                <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700">
                  {JSON.stringify(selectedTool.sampleInput, null, 2)}
                </pre>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <Terminal className="h-3.5 w-3.5 text-slate-400" />
                  Resposta do Servidor MCP
                </span>
                {executionResult && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      executionResult.allowed
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {executionResult.allowed ? '200 OK' : '403 RBAC_DENIED'} ·{' '}
                    {executionResult.latencyMs} ms
                  </span>
                )}
              </div>

              {executionResult ? (
                <pre
                  className={`overflow-x-auto rounded-md border p-3.5 font-mono text-[11px] leading-relaxed ${
                    executionResult.allowed
                      ? 'border-slate-200 bg-slate-900 text-slate-100'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {JSON.stringify(executionResult.payload, null, 2)}
                </pre>
              ) : (
                <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  Clique em <strong>Simular Chamada MCP</strong> para observar o retorno estruturado ou a validação de permissão para o perfil{' '}
                  <strong>{userProfile}</strong>.
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
