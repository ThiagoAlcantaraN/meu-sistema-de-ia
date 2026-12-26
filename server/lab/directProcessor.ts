/**
 * O modo sem fila: todas as requisições chegam juntas a um processador com
 * vagas limitadas. Sobra pouca gente esperando com a conexão aberta; quem não
 * cabe é recusado na hora, e quem espera demais leva timeout.
 */
export class RefusedError extends Error {}
export class WaitTimeoutError extends Error {}

export class DirectProcessor {
  private running = 0;
  private waiting: (() => void)[] = [];

  constructor(private readonly options: { capacity: number; backlog: number; waitMs: number }) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.running >= this.options.capacity) await this.waitForSlot();
    else this.running += 1;
    try {
      return await work();
    } finally {
      // A vaga passa direto para o próximo; sem ninguém esperando, fica livre.
      const next = this.waiting.shift();
      if (next) next();
      else this.running -= 1;
    }
  }

  private waitForSlot(): Promise<void> {
    if (this.waiting.length >= this.options.backlog) {
      return Promise.reject(new RefusedError('Servidor cheio: a requisição foi recusada (503).'));
    }
    return new Promise((resolve, reject) => {
      const enter = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.waiting = this.waiting.filter((w) => w !== enter);
        reject(new WaitTimeoutError(`Esperou ${Math.round(this.options.waitMs / 1000)} s por uma vaga e desistiu (504).`));
      }, this.options.waitMs);
      this.waiting.push(enter);
    });
  }
}
