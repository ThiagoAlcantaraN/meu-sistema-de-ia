import type { GraphNode, RunVerdict } from '../../api/ragApi';

/** Nomes e cores de uma pergunta gravada, iguais nas etapas Entendimento e Observar. */
export const VERDICT_TEXT: Record<RunVerdict, { label: string; tone: string }> = {
  passed: { label: 'Resposta entregue', tone: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  clarify: { label: 'Pergunta devolvida', tone: 'bg-sky-50 text-sky-800 ring-sky-200' },
  'no-context': { label: 'Sem trechos', tone: 'bg-amber-50 text-amber-800 ring-amber-200' },
  'no-documents': { label: 'Sem documentos', tone: 'bg-amber-50 text-amber-800 ring-amber-200' },
  'blocked-input': { label: 'Bloqueada na entrada', tone: 'bg-rose-50 text-rose-800 ring-rose-200' },
  'blocked-output': { label: 'Bloqueada na saída', tone: 'bg-rose-50 text-rose-800 ring-rose-200' },
  error: { label: 'Falhou', tone: 'bg-rose-50 text-rose-800 ring-rose-200' },
};

export const NODE_LABEL: Record<GraphNode, string> = {
  entrada: 'Entrada',
  analisar: 'Analisar',
  esclarecer: 'Esclarecer',
  cache: 'Cache',
  fila: 'Fila',
  buscar: 'Buscar',
  responder: 'Responder',
  verificar: 'Verificar',
};

export const shortModel = (model?: string | null) =>
  !model ? '' : model.includes('haiku') ? 'Haiku' : model.includes('opus') ? 'Opus' : model.includes('sonnet') ? 'Sonnet' : model;

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
