/**
 * Peças compartilhadas pelas abas do mentor (Vagas, Entrevistas, Plano, Perfil).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, GraduationCap, Loader2, MessageSquareText, Mic, Square, X } from 'lucide-react';
import { useStudy } from './StudyAccess';
import { useDictation } from './useDictation';
import { ShownLevelNote } from './LevelPanel';
import { StudyApiError, studyApi, type Coverage, type DrillResult, type MentorCard } from './studyApi';

/** Mensagem de erro legível; um 401 fecha a área de estudo. */
export function useStudyErrors() {
  const { lock } = useStudy();
  return useCallback(
    (error: unknown): string => {
      if (error instanceof StudyApiError && error.status === 401) {
        lock();
        return 'A sessão expirou.';
      }
      return error instanceof Error ? error.message : 'Algo deu errado.';
    },
    [lock]
  );
}

/**
 * Carrega uma lista do mentor e, enquanto algum item estiver em análise,
 * consulta de novo a cada 4 segundos.
 */
export function useMentorList<T extends { status: string }>(load: () => Promise<T[]>) {
  const toMessage = useStudyErrors();
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(async () => {
    try {
      setItems(await loadRef.current());
      setError(null);
    } catch (err) {
      setError(toMessage(err));
    }
  }, [toMessage]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const processing = items?.some((i) => i.status === 'processing') ?? false;
  useEffect(() => {
    if (!processing) return;
    const timer = window.setInterval(() => void reload(), 4000);
    return () => window.clearInterval(timer);
  }, [processing, reload]);

  return { items, error, reload };
}

export const Panel: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }> = ({
  title,
  subtitle,
  actions,
  children,
}) => (
  <section className="rounded-xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {actions}
    </div>
    <div className="mt-4">{children}</div>
  </section>
);

/** Depois de alguns segundos, diz por que está demorando. */
export const Loading: React.FC<{ label?: string }> = ({ label = 'Carregando…' }) => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 5_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex items-center gap-2 text-sm text-slate-500" aria-live="polite">
      <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
      {slow ? 'O servidor estava desligado por falta de uso e está ligando. Leva cerca de um minuto; a tela carrega sozinha.' : label}
    </div>
  );
};

export const SubTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{children}</h3>
);

export const BulletList: React.FC<{ items: string[]; tone?: 'plain' | 'good' | 'warn' }> = ({ items, tone = 'plain' }) => (
  <ul className="space-y-1.5 text-sm text-slate-700">
    {items.map((item, i) => (
      <li key={i} className="flex gap-2">
        <span
          aria-hidden="true"
          className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${tone === 'good' ? 'bg-emerald-600' : tone === 'warn' ? 'bg-amber-500' : 'bg-slate-400'}`}
        />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

export const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600';

export const primaryButton =
  'inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60';

export const secondaryButton =
  'inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60';

/** Cards que o mentor criou, com o botão para estudá-los na repetição espaçada. */
export const CreatedCards: React.FC<{ cards: MentorCard[]; track: string; empty: string }> = ({ cards, track, empty }) => {
  const { openSession } = useStudy();
  if (!cards.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <div className="space-y-3">
      <ul className="grid gap-2 sm:grid-cols-2">
        {cards.map((c) => (
          <li key={c.title} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-sm font-medium text-slate-900">{c.title}</div>
            <div className="mt-0.5 line-clamp-2 text-xs text-slate-600">{c.points[0]}</div>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => openSession(track)} className={primaryButton}>
        <GraduationCap className="h-4 w-4" />
        Estudar {cards.length === 1 ? 'este card' : `estes ${cards.length} cards`}
      </button>
    </div>
  );
};

const COVERAGE_LABEL: Record<Coverage['status'], { text: string; className: string }> = {
  known: { text: 'Já treino', className: 'border-slate-200 bg-slate-50 text-slate-700' },
  new: { text: 'Treino novo', className: 'border-sky-200 bg-sky-50 text-sky-900' },
  none: { text: 'Sem card', className: 'border-slate-200 bg-white text-slate-500' },
};

/** O que já treino e o que entrou de novo num requisito ou tema. */
export const CoverageNote: React.FC<{ coverage: Coverage | undefined }> = ({ coverage }) => {
  if (!coverage) return null;
  const { text, className } = COVERAGE_LABEL[coverage.status];
  const added = coverage.cards.filter((c) => c.isNew);
  const known = coverage.cards.filter((c) => !c.isNew);
  const names = (cards: Coverage['cards']) => {
    const shown = cards.slice(0, 3).map((c) => `${c.title}${c.studied ? ' (já respondi)' : ''}`);
    return shown.join('; ') + (cards.length > 3 ? `; e mais ${cards.length - 3}` : '');
  };
  return (
    <span className="mt-1 block text-xs text-slate-600">
      <span className={`mr-1.5 inline-block rounded border px-1.5 py-0.5 text-[11px] font-medium ${className}`}>{text}</span>
      {added.length > 0 && <span>Entrou: {names(added)}. </span>}
      {known.length > 0 && <span>{added.length ? 'Já tinha' : 'Cards'}: {names(known)}.</span>}
    </span>
  );
};

/** Resumo de uma vaga ou entrevista: quantos itens já treinava e quantos viraram treino novo. */
export const CoverageSummary: React.FC<{ coverage: Coverage[]; newCards: number; what: string }> = ({ coverage, newCards, what }) => {
  const count = (s: Coverage['status']) => coverage.filter((c) => c.status === s).length;
  return (
    <p className="text-sm text-slate-700">
      <span className="font-medium text-slate-900">
        De {coverage.length} {what}, {count('known')} você já treina e {count('new')} {count('new') === 1 ? 'trouxe' : 'trouxeram'} conceito novo
      </span>{' '}
      ({newCards} {newCards === 1 ? 'card entrou' : 'cards entraram'} no treino).
      {count('none') > 0 && ` ${count('none')} sem card.`}
    </p>
  );
};

/** Escrevo a resposta como falaria e o mentor corrige como entrevistador. */
export const DrillBox: React.FC<{
  question: string;
  jobId: string | null;
  sawOutline: boolean;
  /** Pergunta da defesa do projeto: a correção usa os fatos dela. */
  defenseId?: string;
  targetSeconds?: number;
}> = ({ question, jobId, sawOutline, defenseId, targetSeconds = 90 }) => {
  const { bump } = useStudy();
  const toMessage = useStudyErrors();
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DrillResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const speech = useDictation((text) => setAnswer((a) => (a ? `${a.trimEnd()} ${text}` : text)));
  const id = useRef(`drill-${Math.random().toString(36).slice(2, 8)}`).current;

  const submit = async () => {
    speech.stop();
    setBusy(true);
    setError(null);
    try {
      const graded = await studyApi.drill({ question, answer, jobId, count: !sawOutline, defenseId, spokenSeconds: speech.seconds || undefined });
      setResult(graded);
      if (graded.counted) bump();
    } catch (err) {
      setError(toMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <label htmlFor={id} className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
        <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
        Treinar: {speech.supported ? 'fale ou escreva' : 'escreva'} como você responderia na entrevista
      </label>
      <textarea id={id} value={answer} onChange={(e) => setAnswer(e.target.value)} rows={5} className={inputClass} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || answer.trim().length < 20} onClick={() => void submit()} className={primaryButton}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {busy ? 'Corrigindo…' : result ? 'Corrigir de novo' : 'Corrigir minha resposta'}
        </button>
        {speech.supported && (
          <button type="button" disabled={busy} onClick={speech.listening ? speech.stop : speech.start} className={secondaryButton}>
            {speech.listening ? <Square className="h-4 w-4 text-rose-600" /> : <Mic className="h-4 w-4" />}
            {speech.listening ? 'Parar' : 'Falar a resposta'}
          </button>
        )}
        {(speech.listening || speech.seconds > 0) && (
          <span className={`text-xs tabular-nums ${speech.seconds > targetSeconds ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>
            {speech.seconds} s de {targetSeconds} s{speech.seconds > targetSeconds ? ' · passou do tempo' : ''}
          </span>
        )}
        {(error ?? speech.error) && <span className="text-xs text-rose-700">{error ?? speech.error}</span>}
      </div>
      {speech.supported && (
        <p className="text-[11px] text-slate-500">
          O ditado é do navegador: no Chrome, o áudio é transcrito pelo Google. Não guardo a gravação.
        </p>
      )}
      {result && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3" aria-live="polite">
          <div className="flex items-center gap-3">
            <ScoreDots score={result.score} label={`Nota ${result.score} de 5`} />
            <p className="text-sm font-medium text-slate-900">{result.verdict}</p>
          </div>
          <ShownLevelNote shown={result.shown} />
          <p className="text-xs text-slate-500">
            {result.counted
              ? `Contou para o seu nível em ${result.areaLabel}.`
              : 'Não contou para o nível: só vale a primeira tentativa, sem abrir o roteiro antes.'}
          </p>
          {result.strengths.length > 0 && (
            <div className="space-y-1.5">
              <SubTitle>O que funcionou</SubTitle>
              <BulletList items={result.strengths} tone="good" />
            </div>
          )}
          {result.gaps.length > 0 && (
            <div className="space-y-1.5">
              <SubTitle>O que faltou ou está errado</SubTitle>
              <BulletList items={result.gaps} tone="warn" />
            </div>
          )}
          <div className="space-y-1.5">
            <SubTitle>Resposta mais forte</SubTitle>
            <p className="whitespace-pre-line rounded-md bg-emerald-50 p-3 text-sm text-emerald-950">{result.better}</p>
          </div>
        </div>
      )}
    </div>
  );
};

/** Nota de 1 a 5 em pontos, com o número para quem não enxerga cor. */
export const ScoreDots: React.FC<{ score: number; label: string }> = ({ score, label }) => (
  <span className="inline-flex shrink-0 items-center gap-1.5" role="img" aria-label={label}>
    <span className="flex gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`h-2 w-4 rounded-sm ${n <= score ? (score >= 4 ? 'bg-emerald-600' : score === 3 ? 'bg-amber-500' : 'bg-rose-500') : 'bg-slate-200'}`} />
      ))}
    </span>
    <span className="text-xs font-semibold tabular-nums text-slate-700" aria-hidden="true">
      {score}/5
    </span>
  </span>
);

export const StatusNote: React.FC<{ status: string; error: string | null; what: string }> = ({ status, error, what }) => {
  if (status === 'processing')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
        Analisando {what}… leva de 1 a 3 minutos
      </span>
    );
  if (status === 'error')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-rose-700">
        <X className="h-3.5 w-3.5" />
        {error ?? 'A análise falhou.'}
      </span>
    );
  return null;
};
