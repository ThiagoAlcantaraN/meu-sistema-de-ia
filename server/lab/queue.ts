/**
 * O contrato da fila. O resto do laboratório só conhece esta interface: para
 * usar o RabbitMQ, basta outra implementação dela (publish com confirmação,
 * prefetch no canal, ack, fila de espera com TTL para o retry e uma DLQ).
 */
export interface LabMessage<T> {
  /** Identidade da pergunta: a mesma em todo reenvio. */
  id: string;
  body: T;
  /** 1 na primeira entrega. */
  attempt: number;
}

/** Uma mensagem entregue a um worker. Enquanto ele não decide, ela continua pertencendo à fila. */
export interface Delivery<T> {
  message: LabMessage<T>;
  /** Processada: sai da fila de vez. */
  ack(): Promise<void>;
  /** Falhou: volta depois da espera, como a próxima tentativa. */
  retry(delayMs: number): Promise<void>;
  /** Não é a vez dela: volta depois da espera sem gastar tentativa. */
  requeue(delayMs: number): Promise<void>;
  /** Esgotou as tentativas: vai para a DLQ, com o motivo. */
  deadLetter(reason: string): Promise<void>;
}

export interface Consumer {
  /** Desliga o worker. O que ele tinha recebido sem ack volta para a fila. */
  stop(): Promise<void>;
}

export interface QueueStats {
  ready: number;
  delayed: number;
  unacked: number;
  dead: number;
}

export interface LabQueue<T> {
  publish(id: string, body: T): Promise<void>;
  /** `prefetch`: quantas mensagens sem ack o worker pode segurar ao mesmo tempo. */
  consume(handler: (delivery: Delivery<T>) => Promise<void>, prefetch: number): Promise<Consumer>;
  stats(): Promise<QueueStats>;
  deadLetters(): Promise<{ message: LabMessage<T>; reason: string }[]>;
  /** Descarta tudo, inclusive a DLQ, e desliga os workers. */
  close(): Promise<void>;
}
