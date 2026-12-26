import type { LabOptions } from '../../shared/types/lab';

export const int = (n: number) => Math.round(n).toLocaleString('pt-BR');

export const percent = (share: number) => share.toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: share < 0.1 ? 1 : 0 });

export const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 4 });

export function duration(ms: number | null): string {
  if (ms === null) return '—';
  if (ms < 1) return '< 1 ms';
  if (ms < 1000) return `${int(ms)} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.floor(minutes)} min ${Math.round(seconds % 60)} s`;
  const hours = minutes / 60;
  if (hours < 48) return `${hours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} horas`;
  return `${(hours / 24).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias`;
}

export const optionsLabel = (o: LabOptions) =>
  `${int(o.size)} perguntas · ${o.useQueue ? 'com fila' : 'sem fila'} · ${o.useCache ? 'com cache' : 'sem cache'} · ${o.workers} ${o.workers === 1 ? 'worker' : 'workers'}${o.spread ? ' · chegada espalhada' : ''}`;
