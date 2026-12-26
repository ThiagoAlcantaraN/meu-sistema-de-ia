/**
 * Quem já foi processado. Uma fila pode entregar a mesma mensagem duas vezes
 * (reenvio de quem publica, worker que caiu antes do ack); aqui é onde a
 * segunda entrega descobre que não há nada a fazer.
 */
type Claim = 'new' | 'busy' | 'done';

export class ProcessedIds {
  private entries = new Map<string, 'done' | { until: number }>();

  /** A reserva vence: se o worker morrer no meio, outro pode assumir. */
  constructor(private readonly leaseMs = 30_000) {}

  claim(id: string, now = Date.now()): Claim {
    const entry = this.entries.get(id);
    if (entry === 'done') return 'done';
    if (entry && entry.until > now) return 'busy';
    this.entries.set(id, { until: now + this.leaseMs });
    return 'new';
  }

  finish(id: string) {
    this.entries.set(id, 'done');
  }

  release(id: string) {
    if (this.entries.get(id) !== 'done') this.entries.delete(id);
  }
}
