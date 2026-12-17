import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FileUp,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import type {
  AccessProfile,
  AgentVisualState,
  AppView,
  ConnectorMode,
  DocumentRecord,
  DocumentSourceType,
  HomeConversationItem,
} from '../../shared/types/domain';
import { MarkdownRenderer } from '../../shared/components/MarkdownRenderer';

interface FloatingRobotChatProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  agentState: AgentVisualState;
  activeDocument: DocumentRecord;
  chunkCount: number;
  userProfile: AccessProfile;
  connectorMode: ConnectorMode;
  onChangeConnectorMode: (mode: ConnectorMode) => void;
  geminiConfigured: boolean;
  items: HomeConversationItem[];
  onSendPrompt: (message: string) => Promise<void>;
  onAttachFile: (input: {
    title: string;
    fileName: string;
    sourceType: DocumentSourceType;
    rawContent: string;
  }) => Promise<void>;
  onNavigate: (view: AppView) => void;
  onResetConversation: () => void;
}

const STATE_LABEL: Record<AgentVisualState, string> = {
  idle: 'Ocioso',
  processing: 'Processando...',
  completed: 'Concluído',
};

const QUICK_PROMPTS = [
  'Quero subir meu documento de regras de XPTO',
  'Quais os parâmetros obrigatórios de chunking?',
  'Quero ver a Arquitetura/SpecDrive',
];

/**
 * Botão flutuante com imagem vetorial do robô que abre uma caixa de conversa
 * no formato mensageiro (estilo WhatsApp) para interação direta com o Agente de IA.
 */
export const FloatingRobotChat: React.FC<FloatingRobotChatProps> = ({
  isOpen,
  onToggleOpen,
  agentState,
  activeDocument,
  chunkCount,
  userProfile,
  connectorMode,
  onChangeConnectorMode,
  geminiConfigured,
  items,
  onSendPrompt,
  onAttachFile,
  onNavigate,
  onResetConversation,
}) => {
  const [input, setInput] = useState('');
  const [expandedSourceKey, setExpandedSourceKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const isBusy = agentState === 'processing';

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy) return;
    setInput('');
    await onSendPrompt(trimmed);
    scrollToBottom();
  };

  const handleQuickPrompt = async (prompt: string) => {
    if (isBusy) return;
    await onSendPrompt(prompt);
    scrollToBottom();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || isBusy) return;

    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';
    const sourceType: DocumentSourceType =
      ext === 'md' || ext === 'markdown'
        ? 'md'
        : ext === 'csv'
          ? 'csv'
          : ext === 'json'
            ? 'json'
            : ext === 'pdf'
              ? 'pdf-simulado'
              : 'txt';

    const rawContent = await file.text();
    const title = file.name.replace(/\.[^.]+$/, '');
    e.target.value = '';

    await onAttachFile({
      title,
      fileName: file.name,
      sourceType,
      rawContent,
    });
    scrollToBottom();
  };

  const antennaColor =
    agentState === 'processing'
      ? '#3B82F6'
      : agentState === 'completed'
        ? '#16A34A'
        : '#94A3B8';

  return (
    <>
      {/* Caixa de conversa flutuante estilo WhatsApp */}
      {isOpen && (
        <section
          aria-label="Conversa com TAI"
          className="fixed top-24 right-4 lg:right-auto lg:left-[284px] z-50 w-[400px] max-w-[calc(100vw-2rem)] h-[540px] max-h-[calc(100vh-7.5rem)] rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col overflow-hidden"
        >
          {/* Cabeçalho estilo mensageiro */}
          <header className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                <RobotIcon state={agentState} className="h-7 w-7" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">
                  TAI · Meu sistema de IA
                </div>
                <div className="text-[11px] font-mono text-slate-300 truncate">
                  {STATE_LABEL[agentState]} · {userProfile}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={onResetConversation}
                  title="Reiniciar conversa"
                  className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleOpen}
                title="Fechar conversa"
                aria-label="Fechar conversa"
                className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Barra contextual do conector e documento ativo */}
          <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] shrink-0">
            <span className="font-mono text-slate-600 truncate">
              {activeDocument.fileName} ({chunkCount} chunks)
            </span>

            <div className="flex items-center gap-1 rounded bg-slate-200/80 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => onChangeConnectorMode('local-rag')}
                className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                  connectorMode === 'local-rag'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Local
              </button>
              <button
                type="button"
                onClick={() => onChangeConnectorMode('gemini-api')}
                className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                  connectorMode === 'gemini-api'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title={
                  geminiConfigured
                    ? 'API Gemini ativa no servidor'
                    : 'Requer GEMINI_API_KEY configurada no servidor'
                }
              >
                Gemini
              </button>
            </div>
          </div>

          {/* Área de mensagens estilo WhatsApp */}
          <div className="flex-1 overflow-y-auto bg-slate-100/80 p-3.5 space-y-3">
            {items.length === 0 ? (
              <div className="space-y-3 pt-2">
                <div className="rounded-lg rounded-tl-xs border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700">
                  Olá! Sou <strong>TAI</strong>, o agente de IA do <strong>Meu sistema de IA</strong>. Peça em linguagem natural para subir um documento (ex.:{' '}
                  <em>“Quero subir meu documento de regras de XPTO”</em>), anexe um arquivo ou tire dúvidas sobre a base ativa.
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500 px-0.5">
                    Sugestões rápidas:
                  </div>
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleQuickPrompt(prompt)}
                      disabled={isBusy}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium text-slate-800 hover:border-slate-400 transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              items.map((item) => {
                if (item.role === 'user') {
                  return (
                    <div key={item.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-lg rounded-tr-xs bg-slate-900 px-3 py-2 text-xs text-white space-y-1">
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {item.content}
                        </p>
                        <div className="text-[10px] font-mono text-slate-400 text-right tabular-nums">
                          {new Date(item.timestamp).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                    </div>
                  );
                }

                const sources = item.sources ?? [];

                return (
                  <div key={item.id} className="flex justify-start">
                    <div className="max-w-[92%] rounded-lg rounded-tl-xs border border-slate-200 bg-white p-3 space-y-2.5">
                      {item.error ? (
                        <div className="rounded border border-red-200 bg-red-50 p-2 text-xs text-red-800">
                          {item.error}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-800">
                          <MarkdownRenderer markdown={item.content} />
                        </div>
                      )}

                      {sources.length > 0 && (
                        <div className="border-t border-slate-100 pt-2 space-y-1.5">
                          <div className="text-[10px] font-medium text-slate-500">
                            Fontes ({sources.length}):
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {sources.map((src) => {
                              const key = `${item.id}-${src.chunk.id}`;
                              const open = expandedSourceKey === key;
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() =>
                                    setExpandedSourceKey(open ? null : key)
                                  }
                                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-mono ${
                                    open
                                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                                  }`}
                                >
                                  {open ? (
                                    <ChevronDown className="h-2.5 w-2.5" />
                                  ) : (
                                    <ChevronRight className="h-2.5 w-2.5" />
                                  )}
                                  #{String(src.chunk.index + 1).padStart(2, '0')}
                                </button>
                              );
                            })}
                          </div>

                          {sources.map((src) => {
                            const key = `${item.id}-${src.chunk.id}`;
                            if (expandedSourceKey !== key) return null;
                            return (
                              <div
                                key={`${key}-body`}
                                className="rounded border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-700 whitespace-pre-wrap leading-relaxed"
                              >
                                <div className="font-mono text-[10px] text-slate-500 mb-1">
                                  {src.chunk.metadata.sectionHeading} ·{' '}
                                  {src.chunk.metadata.accessProfile}
                                </div>
                                {src.chunk.content}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {item.shortcuts && item.shortcuts.length > 0 && (
                        <div className="border-t border-slate-100 pt-2 flex flex-wrap gap-1.5">
                          {item.shortcuts.map((sc) => (
                            <button
                              key={sc.label}
                              type="button"
                              onClick={() => onNavigate(sc.targetView)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100"
                            >
                              {sc.label}
                              <ArrowRight className="h-3 w-3 text-slate-500" />
                            </button>
                          ))}
                        </div>
                      )}

                      {item.followUpQuestions &&
                        item.followUpQuestions.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {item.followUpQuestions.map((q) => (
                              <button
                                key={q}
                                type="button"
                                onClick={() => handleQuickPrompt(q)}
                                disabled={isBusy}
                                className="block w-full rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] text-slate-700 hover:bg-slate-100"
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        )}

                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                        <span>{item.userProfile}</span>
                        <span>
                          {new Date(item.timestamp).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {isBusy && (
              <div className="flex justify-start">
                <div className="rounded-lg rounded-tl-xs border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                  Processando pipeline e formulando resposta...
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Rodapé estilo WhatsApp com anexo + campo de texto + envio */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 bg-white p-2.5 flex items-center gap-1.5 shrink-0"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt,.csv,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isBusy}
              title="Anexar arquivo (.md, .txt, .csv, .json)"
              aria-label="Anexar arquivo"
              className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 shrink-0"
            >
              <FileUp className="h-4 w-4" />
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isBusy}
              placeholder="Digite uma mensagem..."
              className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />

            <button
              type="submit"
              disabled={isBusy || !input.trim()}
              aria-label="Enviar mensagem"
              className="rounded-lg bg-slate-900 p-2 text-white hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      {/* Botão flutuante maior com imagem do robô TAI na parte superior esquerda ao lado do menu */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label={isOpen ? 'Minimizar conversa com TAI' : 'Abrir conversa com TAI'}
        className="fixed top-4 right-4 lg:right-auto lg:left-[284px] z-50 inline-flex items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900 pl-3 pr-5 py-2.5 text-white shadow-xl hover:bg-slate-800 transition-transform hover:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <span className="relative flex h-14 w-14 items-center justify-center rounded-xl bg-slate-800 border border-slate-600 shrink-0">
          <RobotIcon state={agentState} className="h-12 w-12" />
        </span>
        <span className="text-left">
          <span className="block text-sm font-bold tracking-tight leading-tight whitespace-nowrap">
            TAI
          </span>
          <span
            className="block font-mono text-[11px] leading-tight mt-0.5 whitespace-nowrap"
            style={{ color: antennaColor }}
          >
            {STATE_LABEL[agentState]}
          </span>
        </span>
      </button>
    </>
  );
};

const RobotIcon: React.FC<{ state: AgentVisualState; className?: string }> = ({
  state,
  className = 'h-8 w-8',
}) => {
  const accent =
    state === 'processing'
      ? '#3B82F6'
      : state === 'completed'
        ? '#22C55E'
        : '#94A3B8';

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <line
        x1="32"
        y1="6"
        x2="32"
        y2="14"
        stroke="#CBD5E1"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="6" r="3" fill={accent} />
      <rect x="13" y="14" width="38" height="32" rx="8" fill="#1E293B" stroke="#475569" strokeWidth="2" />
      <rect x="18" y="20" width="28" height="16" rx="4" fill="#F8FAFC" />
      {state === 'idle' && (
        <>
          <rect x="23" y="26" width="4.5" height="4.5" rx="1.5" fill="#0F172A" />
          <rect x="36.5" y="26" width="4.5" height="4.5" rx="1.5" fill="#0F172A" />
        </>
      )}
      {state === 'processing' && (
        <>
          <rect x="22" y="27" width="5" height="2.5" rx="1" fill="#2563EB" />
          <rect x="29.5" y="25.5" width="5" height="5.5" rx="1.5" fill="#1D4ED8" />
          <rect x="37" y="27" width="5" height="2.5" rx="1" fill="#2563EB" />
        </>
      )}
      {state === 'completed' && (
        <path
          d="M24 28.5 L29 33 L40 23.5"
          fill="none"
          stroke="#15803D"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <line
        x1="26"
        y1="41"
        x2="38"
        y2="41"
        stroke="#64748B"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M20 50 C20 47 44 47 44 50 L46 57 L18 57 Z" fill="#334155" />
    </svg>
  );
};
