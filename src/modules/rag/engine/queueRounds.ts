/**
 * Transforma o que as filas gravaram em algo que dá para ver andando: cada item
 * vira uma sequência de fases com início e fim, e itens que se cruzaram no tempo
 * formam uma rodada. Onde cada item está num instante é só uma conta (laneAt),
 * então o ao vivo e o replay usam o mesmo desenho.
 */
import type { DocumentJob, JobEvent, QueuedQuestion } from '../../../shared/types/pipelineQueue';

export type PhaseKind = 'wait' | 'work' | 'prepare';

export interface Phase {
  lane: string;
  label: string;
  kind: PhaseKind;
  start: number;
  /** null: ainda está nela. */
  end: number | null;
  note?: string;
}

export interface EngineItem {
  key: string;
  title: string;
  phases: Phase[];
  /** Onde o item parou; null enquanto anda. */
  final: { lane: string; label: string; tone: 'ok' | 'cache' | 'bad' } | null;
}

export interface Round {
  key: string;
  start: number;
  end: number;
  items: EngineItem[];
}

const JOB_PHASE: Partial<Record<JobEvent['type'], Pick<Phase, 'lane' | 'label' | 'kind'>>> = {
  entrou: { lane: 'fila', label: 'Esperando', kind: 'wait' },
  pegou: { lane: 'worker', label: 'Worker pegou', kind: 'work' },
  parse: { lane: 'worker', label: 'Parse', kind: 'work' },
  chunking: { lane: 'worker', label: 'Chunking', kind: 'work' },
  embedding: { lane: 'worker', label: 'Embeddings', kind: 'work' },
  gravacao: { lane: 'worker', label: 'Gravando no banco', kind: 'work' },
  falhou: { lane: 'fila', label: 'Falhou, espera para tentar de novo', kind: 'wait' },
};

export function documentItem(job: DocumentJob): EngineItem {
  const phases = job.events.flatMap((e, i): Phase[] => {
    const phase = JOB_PHASE[e.type];
    const next = job.events[i + 1];
    // A última falha não volta para a fila: vai direto para a DLQ.
    if (!phase || next?.type === 'dlq') return [];
    return [{ ...phase, start: Date.parse(e.at), end: next ? Date.parse(next.at) : null, note: e.note }];
  });
  const last = job.events.at(-1);
  const final =
    job.status === 'done'
      ? { lane: 'pronto', label: last?.note ?? `${job.result?.chunks ?? 0} chunks no banco`, tone: 'ok' as const }
      : job.status === 'dead'
        ? { lane: 'dlq', label: `Falhou ${job.attempts} vezes`, tone: 'bad' as const }
        : null;
  // Se o servidor caiu, o histórico termina numa fase aberta que não está mais acontecendo.
  if (final && phases.length > 0 && phases.at(-1)!.end === null) phases.at(-1)!.end = Date.parse(last!.at);
  return { key: job.id, title: job.title, phases, final };
}

const NODE_PHASE: Record<string, Pick<Phase, 'lane' | 'label' | 'kind'>> = {
  entrada: { lane: 'entendimento', label: 'Guardrails de entrada', kind: 'prepare' },
  analisar: { lane: 'entendimento', label: 'Entendimento', kind: 'prepare' },
  esclarecer: { lane: 'entendimento', label: 'Pedindo mais detalhes', kind: 'prepare' },
  cache: { lane: 'entendimento', label: 'Procurando no cache', kind: 'prepare' },
  fila: { lane: 'fila', label: 'Esperando vaga', kind: 'wait' },
  buscar: { lane: 'atendimento', label: 'Busca e reranking', kind: 'work' },
  responder: { lane: 'atendimento', label: 'Claude respondendo', kind: 'work' },
  verificar: { lane: 'atendimento', label: 'Conferindo a resposta', kind: 'work' },
};

export function questionItem(q: QueuedQuestion): EngineItem {
  const phases = q.steps.flatMap((s): Phase[] => {
    const phase = NODE_PHASE[s.node];
    return phase ? [{ ...phase, start: Date.parse(s.startedAt), end: s.endedAt ? Date.parse(s.endedAt) : null, note: s.detail }] : [];
  });
  const final = q.running
    ? null
    : q.cache?.status === 'hit'
      ? { lane: 'pronto', label: 'Resposta do cache', tone: 'cache' as const }
      : q.verdict === 'passed'
        ? { lane: 'pronto', label: 'Respondida', tone: 'ok' as const }
        : { lane: 'pronto', label: q.verdict === 'error' ? 'Falhou' : 'Sem resposta', tone: 'bad' as const };
  // A pergunta muda de id quando sai da memória e vai para o banco; a hora em que chegou, não.
  return { key: `${q.steps[0]?.startedAt}|${q.question}`, title: q.question, phases, final };
}

export const itemStart = (item: EngineItem) => item.phases[0].start;
export const itemEnd = (item: EngineItem, now: number) => item.phases.at(-1)!.end ?? now;

/**
 * Itens com até 2 s de folga entre um e outro contam como a mesma rodada. Recebe e
 * devolve da mais nova para a mais antiga; dentro da rodada, vale a ordem de chegada.
 */
export function groupRounds(items: EngineItem[], now: number, gapMs = 2000): Round[] {
  const rounds: Round[] = [];
  const arrived = items.filter((i) => i.phases.length > 0).reverse();
  for (const item of arrived.sort((a, b) => itemStart(a) - itemStart(b))) {
    const start = itemStart(item);
    const end = itemEnd(item, now);
    const current = rounds.at(-1);
    if (current && start <= current.end + gapMs) {
      current.items.push(item);
      current.end = Math.max(current.end, end);
    } else {
      rounds.push({ key: item.key, start, end, items: [item] });
    }
  }
  return rounds.reverse();
}

export type Position = { lane: string; phase: Phase | null; label: string };

/** Onde o item está no instante `t`; null se ainda não chegou. */
export function positionAt(item: EngineItem, t: number): Position | null {
  if (t < itemStart(item)) return null;
  const phase = item.phases.filter((p) => p.start <= t).at(-1)!;
  if (item.final && phase.end !== null && t >= phase.end && phase === item.phases.at(-1)) return { lane: item.final.lane, phase: null, label: item.final.label };
  return { lane: phase.lane, phase, label: phase.label };
}

/** Quanto tempo o item passou esperando e trabalhando. */
export const timeIn = (item: EngineItem, kind: PhaseKind, now: number) =>
  item.phases.filter((p) => p.kind === kind).reduce((sum, p) => sum + (p.end ?? now) - p.start, 0);
