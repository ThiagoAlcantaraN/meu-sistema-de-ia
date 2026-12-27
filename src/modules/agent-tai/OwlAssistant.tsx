import React, { useEffect, useRef, useState } from 'react';
import { CHAT_QUESTIONS } from '../rag/data/exampleQuestions';
import { ChevronDown, ChevronRight, FileUp, RotateCcw, Send, X } from 'lucide-react';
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
import { AnswerFeedback } from '../rag/components/AnswerFeedback';
import { LiveAnswer, VerifiedBadge } from '../rag/components/LiveAnswer';
import type { LiveAsk } from '../rag/engine/liveAsk';
import { CorujaTai } from './CorujaTai';

/** Nome do agente, exibido na pílula abaixo da coruja e no cabeçalho da conversa. */
export const ASSISTANT_NAME = 'TAI';

const POSITION_KEY = 'tai:posicao';
const OWL_WIDTH = 96; // área da coruja + pílula com o nome
const OWL_HEIGHT = 104;
const WINDOW_WIDTH = 330;
const WINDOW_HEIGHT = 400;
const DRAG_THRESHOLD = 4; // px: abaixo disso é clique, acima é arraste

const quickPrompts = (question: string) => ['Quero subir meu documento de regras de XPTO', question, 'Quero ver a Arquitetura/SpecDrive'];

interface OwlAssistantProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  agentState: AgentVisualState;
  /** A resposta sendo escrita agora. */
  live: LiveAsk | null;
  activeDocument: DocumentRecord;
  chunkCount: number;
  userProfile: AccessProfile;
  connectorMode: ConnectorMode;
  onChangeConnectorMode: (mode: ConnectorMode) => void;
  claudeConfigured: boolean;
  ragDatabaseReady: boolean;
  items: HomeConversationItem[];
  onSendPrompt: (message: string) => Promise<void>;
  /** O App lê o arquivo: texto direto no navegador, PDF pelo servidor. */
  onAttachFile: (input: { title: string; fileName: string; sourceType: DocumentSourceType; file: File }) => Promise<void>;
  onNavigate: (view: AppView) => void;
  onResetConversation: () => void;
}

interface Point {
  x: number;
  y: number;
}

/** Canto inferior direito, ou a última posição salva neste navegador. */
function initialPosition(): Point {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY) ?? 'null');
    if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') return saved;
  } catch {
    /* posição é só preferência */
  }
  return { x: window.innerWidth - OWL_WIDTH - 16, y: window.innerHeight - OWL_HEIGHT - 16 };
}

/** Mantém a coruja inteira dentro da tela (margem de 4 px). */
const clampToScreen = (p: Point): Point => ({
  x: Math.min(Math.max(4, p.x), window.innerWidth - OWL_WIDTH - 4),
  y: Math.min(Math.max(4, p.y), window.innerHeight - OWL_HEIGHT - 4),
});

function sourceTypeOf(fileName: string): DocumentSourceType {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? 'txt';
  if (ext === 'md' || ext === 'markdown') return 'md';
  if (ext === 'csv') return 'csv';
  if (ext === 'json') return 'json';
  if (ext === 'pdf') return 'pdf';
  return 'txt';
}

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Fontes citadas pela resposta, com o trecho expansível. */
const SourceList: React.FC<{ item: HomeConversationItem }> = ({ item }) => {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const sources = item.sources ?? [];
  if (sources.length === 0) return null;
  return (
    <div className="mt-1.5 rounded-lg border border-slate-200 bg-white p-1.5 text-[11px] text-slate-900">
      <p className="text-[10px] font-semibold text-slate-500">Fontes ({sources.length})</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {sources.map((src, sourceIndex) => {
          const key = src.chunk.id;
          const open = openKey === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setOpenKey(open ? null : key)}
              className={`inline-flex items-center gap-0.5 rounded border px-1 py-0.5 font-mono text-[10px] ${
                open ? 'border-coruja bg-coruja-muted text-coruja' : 'border-slate-200 bg-slate-50 hover:border-slate-300'
              }`}
            >
              {open ? <ChevronDown className="h-2.5 w-2.5" /> : <ChevronRight className="h-2.5 w-2.5" />}Fonte{' '}
              {sourceIndex + 1}
            </button>
          );
        })}
      </div>
      {sources
        .filter((src) => src.chunk.id === openKey)
        .map((src) => (
          <div key={src.chunk.id} className="mt-1 border-t border-slate-100 pt-1 leading-relaxed whitespace-pre-wrap text-slate-700">
            <div className="font-mono text-[10px] text-slate-500">
              {src.chunk.metadata.documentTitle} · {src.chunk.metadata.sectionHeading} · {src.chunk.metadata.accessProfile}
            </div>
            {src.chunk.content}
          </div>
        ))}
    </div>
  );
};

/**
 * TAI: a coruja assistente, presente em todas as telas.
 * Flutua no canto inferior direito; segurar e arrastar move a coruja (e a conversa, se aberta)
 * e a posição fica lembrada neste navegador. Clicar sem arrastar abre ou fecha a conversa,
 * um balão que sai da coruja. Visual e comportamento iguais aos da Zetsu do GSI-Flow; as respostas
 * usam o pipeline RAG deste sistema (com Claude real quando a chave está configurada no servidor).
 */
export const OwlAssistant: React.FC<OwlAssistantProps> = ({
  isOpen,
  onToggleOpen,
  agentState,
  live,
  activeDocument,
  chunkCount,
  userProfile,
  connectorMode,
  onChangeConnectorMode,
  claudeConfigured,
  ragDatabaseReady,
  items,
  onSendPrompt,
  onAttachFile,
  onNavigate,
  onResetConversation,
}) => {
  const [position, setPosition] = useState<Point>(() => clampToScreen(initialPosition()));
  const [blinking, setBlinking] = useState(false);
  const [input, setInput] = useState('');
  const drag = useRef<{ dx: number; dy: number; startX: number; startY: number; moved: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endOfList = useRef<HTMLDivElement | null>(null);

  /** Com o banco, a resposta vem de todos os documentos marcados, e não do documento de exemplo aberto na tela. */
  const usesDatabase = connectorMode === 'claude-api' && ragDatabaseReady;
  const isBusy = agentState === 'processing';

  // Mantém dentro da tela quando a janela do navegador muda de tamanho.
  useEffect(() => {
    const adjust = () => setPosition((p) => clampToScreen(p));
    window.addEventListener('resize', adjust);
    return () => window.removeEventListener('resize', adjust);
  }, []);

  // Pisca a cada 4,2 s, por 180 ms.
  useEffect(() => {
    const id = setInterval(() => {
      setBlinking(true);
      setTimeout(() => setBlinking(false), 180);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  // Rola para a última mensagem.
  useEffect(() => {
    if (isOpen) endOfList.current?.scrollIntoView({ block: 'end' });
  }, [items, isBusy, isOpen, live]);

  // Arrastar: segurando a coruja ou o topo da conversa. Moveu mais que 4 px = arraste (não abre/fecha).
  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { dx: e.clientX - position.x, dy: e.clientY - position.y, startX: e.clientX, startY: e.clientY, moved: false };
  };
  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_THRESHOLD) return;
    d.moved = true;
    setPosition(clampToScreen({ x: e.clientX - d.dx, y: e.clientY - d.dy }));
  };
  const endDrag = (toggle: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) {
      try {
        localStorage.setItem(POSITION_KEY, JSON.stringify(position));
      } catch {
        /* posição é só preferência */
      }
    } else if (toggle) {
      onToggleOpen();
    }
  };

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;
    setInput('');
    await onSendPrompt(trimmed);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isBusy) return;
    await onAttachFile({
      title: file.name.replace(/\.[^.]+$/, ''),
      fileName: file.name,
      sourceType: sourceTypeOf(file.name),
      file,
    });
  };

  // A conversa sai de cima da coruja; perto do topo da tela, sai de baixo. Alinhada pela direita da coruja.
  const windowWidth = Math.min(WINDOW_WIDTH, window.innerWidth - 16);
  const above = position.y > WINDOW_HEIGHT + 16;
  const windowX = Math.min(Math.max(8, position.x + OWL_WIDTH - windowWidth), window.innerWidth - windowWidth - 8);
  const windowY = above ? position.y - WINDOW_HEIGHT - 6 : position.y + OWL_HEIGHT + 6;
  const tailX = Math.min(Math.max(16, position.x + OWL_WIDTH / 2 - windowX - 8), windowWidth - 32);

  return (
    <>
      {isOpen && (
        <div
          role="dialog"
          aria-label={`Conversa com a ${ASSISTANT_NAME}`}
          className="fixed z-40 flex flex-col rounded-2xl border border-coruja/30 bg-white shadow-2xl"
          style={{
            left: windowX,
            top: windowY,
            width: windowWidth,
            height: WINDOW_HEIGHT,
            animation: 'coruja-surgir .16s ease-out',
            transformOrigin: above ? 'bottom right' : 'top right',
          }}
        >
          {/* cauda do balão, apontando para a coruja */}
          <div
            aria-hidden="true"
            className="absolute h-4 w-4 rotate-45 border-coruja/30 bg-white"
            style={{
              left: tailX,
              ...(above
                ? { bottom: -8, borderRightWidth: 1, borderBottomWidth: 1 }
                : { top: -8, borderLeftWidth: 1, borderTopWidth: 1, background: 'var(--color-coruja)' }),
            }}
          />

          {/* Cabeçalho: também arrasta a coruja e a conversa juntas */}
          <div
            className="relative flex cursor-move touch-none select-none items-center justify-between gap-2 rounded-t-2xl bg-coruja px-3 py-2 text-white"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={() => endDrag(false)}
            title="Segure e arraste para mover"
          >
            <div className="leading-tight">
              <p className="text-sm font-bold">{ASSISTANT_NAME}</p>
              <p className="text-[10px] opacity-80">Assistente de inteligência do Meu sistema de IA</p>
            </div>
            <div className="flex items-center gap-0.5">
              {items.length > 0 && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onResetConversation}
                  className="rounded-md p-1 hover:bg-white/15"
                  aria-label="Reiniciar conversa"
                  title="Reiniciar conversa"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onToggleOpen}
                className="rounded-md p-1 hover:bg-white/15"
                aria-label="Fechar conversa"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Contexto: documento ativo e motor de resposta */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-1 text-[10px]">
            <span className="truncate font-mono text-slate-500" title={usesDatabase ? userProfile : `${activeDocument.fileName} · ${userProfile}`}>
              {usesDatabase ? 'Documentos marcados para consulta' : `${activeDocument.fileName} · ${chunkCount} chunks`}
            </span>
            <div className="flex shrink-0 rounded-md bg-coruja-muted p-0.5" role="group" aria-label="Motor de resposta">
              {(
                [
                  ['local-rag', 'Local'],
                  ['claude-api', 'Claude'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeConnectorMode(mode)}
                  aria-pressed={connectorMode === mode}
                  title={mode === 'claude-api' && !claudeConfigured ? 'Requer ANTHROPIC_API_KEY no servidor' : undefined}
                  className={`rounded px-1.5 py-0.5 font-semibold ${
                    connectorMode === mode ? 'bg-white text-coruja shadow-sm' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Mensagens */}
          <div className="flex-1 space-y-2 overflow-y-auto px-3 py-2">
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-coruja-muted px-3 py-1.5 text-xs leading-snug text-slate-900">
                Olá! Eu sou a {ASSISTANT_NAME}, a assistente de inteligência do Meu sistema de IA. Posso responder sobre o
                documento ativo com as fontes citadas, receber um documento novo e te levar até a tela certa.
              </div>
            </div>

            {items.length === 0 && (
              <div className="space-y-1 pl-1">
                {quickPrompts(usesDatabase ? CHAT_QUESTIONS[0] : 'Quais os parâmetros obrigatórios de chunking?').map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => send(prompt)}
                    disabled={isBusy}
                    className="block w-full rounded-xl border border-coruja/20 px-2.5 py-1.5 text-left text-[11px] font-medium text-coruja hover:bg-coruja-muted disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {items.map((item) =>
              item.role === 'user' ? (
                <div key={item.id} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-coruja px-3 py-1.5 text-xs leading-snug text-white">
                    {item.content}
                  </div>
                </div>
              ) : (
                <div key={item.id} className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-coruja-muted px-3 py-1.5 text-xs leading-snug text-slate-900">
                    {item.error ? <span className="text-red-700">{item.error}</span> : <MarkdownRenderer markdown={item.content} />}
                    {item.verified && <VerifiedBadge />}
                    <SourceList item={item} />
                    {item.runId && <AnswerFeedback runId={item.runId} />}
                    {item.shortcuts?.map((sc) => (
                      <button
                        key={sc.label}
                        type="button"
                        onClick={() => onNavigate(sc.targetView)}
                        className="mt-1 block font-semibold text-coruja underline-offset-2 hover:underline"
                      >
                        {sc.label} →
                      </button>
                    ))}
                    {item.followUpQuestions && item.followUpQuestions.length > 0 && (
                      <div className="mt-1.5 space-y-1">
                        {item.followUpQuestions.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => send(q)}
                            disabled={isBusy}
                            className="block w-full rounded-lg border border-coruja/20 bg-white px-2 py-1 text-left text-[11px] hover:border-coruja/40 disabled:opacity-50"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="mt-1 text-right font-mono text-[9px] text-slate-400">{formatTime(item.timestamp)}</div>
                  </div>
                </div>
              )
            )}

            {isBusy && (
              <div className="flex justify-start">
                {live ? (
                  <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-coruja-muted px-3 py-1.5 text-xs leading-snug text-slate-900">
                    <LiveAnswer live={live} />
                  </div>
                ) : (
                  <p className="rounded-2xl rounded-bl-sm bg-coruja-muted px-3 py-1.5 text-xs text-slate-500">Pensando…</p>
                )}
              </div>
            )}
            <div ref={endOfList} />
          </div>

          {/* Campo de envio */}
          <form
            className="flex items-center gap-1.5 border-t border-slate-200 p-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf,.md,.markdown,.txt,.csv,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isBusy}
              aria-label="Anexar documento"
              title="Anexar documento (.md, .txt, .csv, .json)"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-coruja-muted hover:text-coruja disabled:opacity-40"
            >
              <FileUp className="h-3.5 w-3.5" />
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Pergunte algo para a ${ASSISTANT_NAME}...`}
              className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:ring-2 focus:ring-coruja/40"
            />
            <button
              type="submit"
              disabled={!input.trim() || isBusy}
              aria-label="Enviar"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-coruja text-white disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* A coruja: clique abre/fecha, segurar e arrastar move */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`${ASSISTANT_NAME}: ${isOpen ? 'fechar' : 'abrir'} conversa`}
        aria-expanded={isOpen}
        title={isOpen ? 'Clique para fechar · segure e arraste para mover' : 'Clique para conversar · segure e arraste para mover'}
        className="fixed z-40 flex cursor-grab touch-none select-none flex-col items-center rounded-2xl outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-coruja/50"
        style={{ left: position.x, top: position.y, width: OWL_WIDTH }}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={() => endDrag(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleOpen();
          }
        }}
      >
        <div
          className="coruja-flutuando"
          style={{
            animation: 'coruja-flutuar 3.2s ease-in-out infinite',
            filter: 'drop-shadow(0 6px 10px rgba(30,63,143,.35))',
          }}
        >
          <CorujaTai tamanho={72} piscando={blinking} falando={isOpen || isBusy} />
        </div>
        <span className="-mt-1 rounded-full bg-coruja px-2 py-0.5 text-[11px] font-bold tracking-wide text-white shadow">
          {ASSISTANT_NAME}
        </span>
      </div>
    </>
  );
};
