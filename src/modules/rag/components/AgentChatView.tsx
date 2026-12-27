import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CHAT_QUESTIONS } from '../data/exampleQuestions';
import {
  ChevronDown,
  ChevronRight,
  Database,
  Lock,
  RotateCcw,
  Send,
} from 'lucide-react';
import { ACCESS_PROFILES, isChunkAuthorized } from '../../../shared/rbac/accessControl';
import type {
  AccessProfile,
  ChatMessage,
  ConnectorMode,
  DocumentChunk,
  DocumentRecord,
} from '../../../shared/types/domain';
import type { LiveAsk } from '../engine/liveAsk';
import { AnswerFeedback } from './AnswerFeedback';
import { LiveAnswer, VerifiedBadge } from './LiveAnswer';
import { MarkdownRenderer } from '../../../shared/components/MarkdownRenderer';

interface AgentChatViewProps {
  activeDocument: DocumentRecord;
  chunks: DocumentChunk[];
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
  connectorMode: ConnectorMode;
  onChangeConnectorMode: (mode: ConnectorMode) => void;
  claudeConfigured: boolean;
  /** Banco + Cohere prontos: com a API Claude, a busca acontece na pipeline real. */
  ragDatabaseReady: boolean;
  messages: ChatMessage[];
  isLoading: boolean;
  /** A resposta sendo escrita agora. */
  live: LiveAsk | null;
  onSendMessage: (question: string) => Promise<void>;
  onClearChat: () => void;
}

export const AgentChatView: React.FC<AgentChatViewProps> = ({
  activeDocument,
  chunks,
  userProfile,
  onChangeUserProfile,
  connectorMode,
  onChangeConnectorMode,
  claudeConfigured,
  ragDatabaseReady,
  messages,
  isLoading,
  live,
  onSendMessage,
  onClearChat,
}) => {
  const [input, setInput] = useState('');
  const [expandedSourceKey, setExpandedSourceKey] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Acompanha o texto que cresce, a menos que a pessoa tenha rolado para reler algo.
  useEffect(() => {
    const list = listRef.current;
    if (live && list && list.scrollHeight - list.scrollTop - list.clientHeight < 160) list.scrollTop = list.scrollHeight;
  }, [live]);

  const authorizedCount = useMemo(
    () =>
      chunks.filter((c) => isChunkAuthorized(userProfile, c.metadata.accessProfile))
        .length,
    [chunks, userProfile]
  );

  const restrictedCount = chunks.length - authorizedCount;
  const usesDatabase = connectorMode === 'claude-api' && ragDatabaseReady;
  const suggestions = usesDatabase ? CHAT_QUESTIONS : activeDocument.suggestedQuestions;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    await onSendMessage(trimmed);
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleSuggestedClick = async (question: string) => {
    if (isLoading) return;
    await onSendMessage(question);
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-3rem)] min-h-[620px]">
      {/* Cabeçalho da visão */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4 shrink-0">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 mb-1">
            Workspace / Agente & Chat
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Agente Conversacional Fundamentado (RAG)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Seletor de conector real vs local */}
          <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => onChangeConnectorMode('local-rag')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                connectorMode === 'local-rag'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Simulador RAG Local
            </button>
            <button
              type="button"
              onClick={() => onChangeConnectorMode('claude-api')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                connectorMode === 'claude-api'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              API Claude {claudeConfigured ? '(Ativa)' : '(Requer Chave)'}
            </button>
          </div>

          <button
            type="button"
            onClick={onClearChat}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpar
          </button>
        </div>
      </div>

      {/* Barra contextual de documento + RBAC ao vivo */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs shrink-0">
        {usesDatabase ? (
          <div className="flex flex-wrap items-center gap-2 text-slate-600 min-w-0">
            <Database className="h-3.5 w-3.5 text-emerald-600" />
            <span className="font-medium text-slate-900">Documentos marcados para consulta</span>
            <span aria-hidden="true">·</span>
            <span>busca híbrida no Postgres (pgvector) + rerank Cohere + Claude</span>
          </div>
        ) : (
        <div className="flex flex-wrap items-center gap-2 text-slate-600 min-w-0">
          <span className="font-medium text-slate-900 truncate max-w-xs">
            {activeDocument.title}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-700">
            {authorizedCount}/{chunks.length} chunks liberados
          </span>
          {restrictedCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-mono tabular-nums">
                <Lock className="h-3 w-3" />
                {restrictedCount} restrito(s)
              </span>
            </>
          )}
        </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-slate-500">Simular perfil:</span>
          <select
            value={userProfile}
            onChange={(e) => onChangeUserProfile(e.target.value as AccessProfile)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {ACCESS_PROFILES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Área de mensagens */}
      <div ref={listRef} className="mt-4 flex-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 space-y-5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto py-8 space-y-5">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900">
                {usesDatabase ? 'Pronto para consultar os documentos indexados' : 'Pronto para consultar o documento ativo'}
              </h2>
              <p className="text-xs leading-relaxed text-slate-500">
                Implementei uma pré-filtragem RBAC: os trechos recuperados passam pelo filtro do perfil{' '}
                <strong className="font-medium text-slate-700">{userProfile}</strong>{' '}
                antes de chegar ao agente. Troque o perfil acima e o controle de acesso muda na hora.
              </p>
            </div>

            {suggestions.length > 0 && (
              <div className="w-full space-y-2 text-left">
                <div className="text-xs font-medium text-slate-500">
                  Perguntas sugeridas para demonstração:
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {suggestions.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSuggestedClick(q)}
                      className="w-full rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 hover:border-slate-300 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-2xl rounded-lg bg-slate-900 px-4 py-3 text-xs leading-relaxed text-white space-y-1">
                    <div className="text-[11px] text-slate-300 font-mono">
                      Você · {msg.userProfile}
                    </div>
                    <p className="whitespace-pre-wrap text-sm">{msg.content}</p>
                  </div>
                </div>
              );
            }

            const sources = msg.sources ?? [];

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="w-full max-w-3xl rounded-lg border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                  {/* Metadado discreto da resposta */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono">
                    <span className="font-semibold text-slate-800 font-sans text-xs">
                      TAI
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{msg.modelLabel || 'Modelo'}</span>
                    <span aria-hidden="true">·</span>
                    <span>Perfil: {msg.userProfile}</span>
                    {typeof msg.blockedByRbacCount === 'number' && msg.blockedByRbacCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700">
                          {msg.blockedByRbacCount} trecho(s) retido(s) por RBAC
                        </span>
                      </>
                    )}
                  </div>

                  {msg.error ? (
                    <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      {msg.error}
                    </div>
                  ) : (
                    <div className="text-sm text-slate-800">
                      <MarkdownRenderer markdown={msg.content} />
                      {msg.verified && <VerifiedBadge />}
                      {msg.runId && <AnswerFeedback runId={msg.runId} />}
                    </div>
                  )}

                  {/* Fontes / Chunks que embasaram a resposta (exibição discreta e expansível) */}
                  {sources.length > 0 && (
                    <div className="border-t border-slate-200 pt-2.5 space-y-2">
                      <div className="text-[11px] font-medium text-slate-500">
                        Fontes utilizadas na resposta ({sources.length}):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {sources.map((src, sourceIndex) => {
                          const sourceKey = `${msg.id}-${src.chunk.id}`;
                          const isExpanded = expandedSourceKey === sourceKey;
                          return (
                            <button
                              key={sourceKey}
                              type="button"
                              onClick={() =>
                                setExpandedSourceKey(isExpanded ? null : sourceKey)
                              }
                              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-mono transition-colors ${
                                isExpanded
                                  ? 'border-blue-600 bg-blue-50 text-blue-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3 w-3" />
                              ) : (
                                <ChevronRight className="h-3 w-3" />
                              )}
                              <span className="font-semibold">Fonte {sourceIndex + 1}</span>
                              <span className="text-slate-400">·</span>
                              <span>
                                Chunk #{String(src.chunk.index + 1).padStart(2, '0')}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="font-sans truncate max-w-[160px]">
                                {src.chunk.metadata.sectionHeading}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="tabular-nums text-slate-500">
                                {Math.round(src.score * 100)}%
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {sources.map((src) => {
                        const sourceKey = `${msg.id}-${src.chunk.id}`;
                        if (expandedSourceKey !== sourceKey) return null;
                        return (
                          <div
                            key={`${sourceKey}-detail`}
                            className="rounded-md border border-slate-200 bg-white p-3 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-mono">
                              <span>
                                {src.chunk.metadata.documentTitle} · {src.chunk.metadata.accessProfile}
                              </span>
                              <span>
                                {src.chunk.sizeChars} chars · overlap{' '}
                                {src.chunk.metadata.overlapChars}
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                              {src.chunk.content}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isLoading && (
          <div className="flex justify-start">
            {live ? (
              <div className="w-full max-w-3xl rounded-lg border border-slate-200 bg-slate-50/40 p-4 text-sm text-slate-800">
                <LiveAnswer live={live} />
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                Recuperando chunks autorizados e sintetizando resposta...
              </div>
            )}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Formulário de entrada */}
      <form onSubmit={handleSubmit} className="mt-3 flex items-center gap-2 shrink-0">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            usesDatabase
              ? `Pergunte sobre os documentos indexados como ${userProfile}...`
              : `Pergunte sobre "${activeDocument.title}" como ${userProfile}...`
          }
          disabled={isLoading}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          Enviar
        </button>
      </form>
    </div>
  );
};
