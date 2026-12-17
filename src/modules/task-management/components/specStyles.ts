/**
 * Mapeamento de cores e rótulos do SpecDrive para classes Tailwind.
 * As classes ficam escritas por extenso para o Tailwind encontrá-las no build.
 */
import type { BusinessDriver, Epic, SpecPriority, SpecStatus } from '../../../shared/specdrive/types';

export const EPIC_STYLES: Record<Epic['color'], { badge: string; bar: string; dot: string }> = {
  violet: { badge: 'bg-violet-50 text-violet-700 ring-violet-200', bar: 'bg-violet-500', dot: 'bg-violet-500' },
  blue: { badge: 'bg-blue-50 text-blue-700 ring-blue-200', bar: 'bg-blue-500', dot: 'bg-blue-500' },
  emerald: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  amber: { badge: 'bg-amber-50 text-amber-800 ring-amber-200', bar: 'bg-amber-500', dot: 'bg-amber-500' },
  rose: { badge: 'bg-rose-50 text-rose-700 ring-rose-200', bar: 'bg-rose-500', dot: 'bg-rose-500' },
};

export const STATUS_STYLES: Record<SpecStatus, { label: string; pill: string }> = {
  backlog: { label: 'Backlog', pill: 'bg-slate-100 text-slate-600' },
  todo: { label: 'A fazer', pill: 'bg-sky-50 text-sky-700' },
  doing: { label: 'Em andamento', pill: 'bg-amber-50 text-amber-800' },
  done: { label: 'Concluído', pill: 'bg-emerald-50 text-emerald-700' },
};

export const PRIORITY_STYLES: Record<SpecPriority, { label: string; pill: string }> = {
  Must: { label: 'Must', pill: 'bg-rose-50 text-rose-700' },
  Should: { label: 'Should', pill: 'bg-amber-50 text-amber-800' },
  Could: { label: 'Could', pill: 'bg-slate-100 text-slate-600' },
};

/**
 * Priorização por objetivo de negócio: cada tipo tem uma cor de fundo para o cartão.
 * Receita = verde dinheiro · Redução de despesa = azul · Engajamento = laranja.
 */
export const DRIVER_STYLES: Record<
  BusinessDriver,
  { label: string; hashtag: string; description: string; card: string; accent: string; dot: string; chip: string }
> = {
  receita: {
    label: 'Receita',
    hashtag: '#Receita',
    description: 'Gera ou protege receita',
    card: 'border-green-400 bg-green-200 hover:border-green-500',
    accent: 'text-green-800',
    dot: 'bg-green-600',
    chip: 'bg-green-100 text-green-800 ring-green-300',
  },
  'reducao-despesa': {
    label: 'Redução de despesa',
    hashtag: '#ReduçãoDespesa',
    description: 'Reduz custo ou esforço operacional',
    card: 'border-blue-400 bg-blue-200 hover:border-blue-500',
    accent: 'text-blue-800',
    dot: 'bg-blue-600',
    chip: 'bg-blue-100 text-blue-800 ring-blue-300',
  },
  engajamento: {
    label: 'Engajamento',
    hashtag: '#Engajamento',
    description: 'Aumenta o uso e o interesse de quem visita',
    card: 'border-orange-400 bg-orange-200 hover:border-orange-500',
    accent: 'text-orange-800',
    dot: 'bg-orange-500',
    chip: 'bg-orange-100 text-orange-800 ring-orange-300',
  },
};

export const DRIVER_ORDER: BusinessDriver[] = ['receita', 'reducao-despesa', 'engajamento'];
