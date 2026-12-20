import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Brain, Briefcase, CalendarClock, Compass, Flame, GraduationCap, Loader2, MessagesSquare, Mic, Sparkles, Target, UserRound } from 'lucide-react';
import { DefensePanel } from './DefensePanel';
import { InterviewsPanel } from './InterviewsPanel';
import { JobsPanel } from './JobsPanel';
import { LevelPanel } from './LevelPanel';
import { MentorPlanPanel } from './MentorPlanPanel';
import { ProfilePanel } from './ProfilePanel';
import { useStudy } from './StudyAccess';
import { StudyApiError, shortDate, studyApi, type RatingName, type StudyStats } from './studyApi';

type Tab = 'painel' | 'plano' | 'defesa' | 'vagas' | 'entrevistas' | 'perfil';

const TABS: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'painel', label: 'Desempenho', icon: BarChart3 },
  { id: 'plano', label: 'Plano do mentor', icon: Compass },
  { id: 'defesa', label: 'Defesa do projeto', icon: MessagesSquare },
  { id: 'vagas', label: 'Vagas', icon: Briefcase },
  { id: 'entrevistas', label: 'Entrevistas', icon: Mic },
  { id: 'perfil', label: 'Meu perfil', icon: UserRound },
];
const TAB_KEY = 'study-tab';

const RATING_LABEL: Record<RatingName, string> = { again: 'De novo', hard: 'Difícil', good: 'Bom', easy: 'Fácil' };
const pct = (value: number | null) => (value === null ? '—' : `${Math.round(value * 100)}%`);

/**
 * Área de estudo e mentor de carreira. Só aparece com a área desbloqueada.
 * Abas: desempenho na repetição espaçada, plano da semana, vagas, entrevistas e perfil.
 */
export const StudiesView: React.FC = () => {
  const { openSession, lock, revision } = useStudy();
  const [stats, setStats] = useState<StudyStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem(TAB_KEY) as Tab | null) ?? 'painel');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const trackTopics = useMemo(() => new Map((stats?.pages ?? []).map((p) => [p.page, p.topic])), [stats]);

  const selectTab = (next: Tab, focus = false) => {
    setTab(next);
    sessionStorage.setItem(TAB_KEY, next);
    if (focus) tabRefs.current[TABS.findIndex((t) => t.id === next)]?.focus();
  };

  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    selectTab(TABS[(index + delta + TABS.length) % TABS.length].id, true);
  };

  useEffect(() => {
    let alive = true;
    studyApi
      .stats()
      .then((s) => alive && setStats(s))
      .catch((err) => {
        if (err instanceof StudyApiError && err.status === 401) lock();
        else if (alive) setError(err instanceof Error ? err.message : 'Não foi possível carregar.');
      });
    return () => {
      alive = false;
    };
  }, [revision, lock, tab]);

  return (
    <div className="space-y-6" data-clarity-mask="true">
      <header className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Estudos</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Meu mentor de carreira: repetição espaçada nos temas do site e do guia de entrevista (o FSRS traz cada
            conceito de volta perto de quando eu esqueceria), meu nível em cada área, análise das vagas e das minhas entrevistas e um plano da
            semana. Esta área só aparece com a senha.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => openSession('all')}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <GraduationCap className="h-4 w-4" />
            Estudar agora
          </button>
        </div>
      </header>

      <div role="tablist" aria-label="Seções de Estudos" className="flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_#e2e8f0]">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`study-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`study-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => selectTab(t.id)}
            onKeyDown={(e) => onTabKey(e, i)}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium ${
              tab === t.id ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`study-panel-${tab}`} aria-labelledby={`study-tab-${tab}`} className="space-y-6">
      {tab === 'plano' && <MentorPlanPanel trackTopics={trackTopics} />}
      {tab === 'defesa' && <DefensePanel />}
      {tab === 'vagas' && <JobsPanel />}
      {tab === 'entrevistas' && <InterviewsPanel />}
      {tab === 'perfil' && <ProfilePanel />}

      {tab === 'painel' && <LevelPanel />}
      {tab === 'painel' && error && <p className="text-sm text-rose-700">{error}</p>}
      {tab === 'painel' && !stats && !error && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      )}

      {tab === 'painel' && stats && (
        <>
          <section aria-label="Resumo" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Tile icon={Sparkles} label="XP total" value={stats.totals.xp.toLocaleString('pt-BR')} />
            <Tile
              icon={Flame}
              label="Sequência"
              value={`${stats.totals.streak} ${stats.totals.streak === 1 ? 'dia' : 'dias'}`}
              note={stats.totals.studiedToday ? 'Já estudei hoje' : stats.totals.streak ? 'Estude hoje para manter' : undefined}
            />
            <Tile
              icon={Target}
              label="Acertos"
              value={stats.totals.questions ? pct(stats.totals.correct / stats.totals.questions) : '—'}
              note={`${stats.totals.correct} de ${stats.totals.questions} perguntas`}
            />
            <Tile icon={Brain} label="Conceitos em dia" value={`${stats.cards.learned} de ${stats.cards.total}`} note={`${stats.cards.new} ainda novos`} />
            <Tile icon={CalendarClock} label="Vencem hoje" value={String(stats.dueToday)} />
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">XP por dia</h2>
            <p className="text-xs text-slate-500">Últimos 14 dias</p>
            <XpChart days={stats.days} />
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Desempenho por tema</h2>
            <p className="text-xs text-slate-500">
              Lembrança estimada hoje pelo FSRS, entre os conceitos que já estudei; acertos somam todas as revisões.
            </p>
            <div className="relative mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="text-slate-500">
                  <tr className="border-b border-slate-200">
                    <th className="py-2 pr-3 font-medium">Tema</th>
                    <th className="py-2 pr-3 font-medium">Conceitos iniciados</th>
                    <th className="py-2 pr-3 font-medium">Lembrança hoje</th>
                    <th className="py-2 pr-3 font-medium">Acertos</th>
                    <th className="py-2 pr-3 font-medium">Vencem</th>
                    <th className="py-2 font-medium">
                      <span className="sr-only">Ação</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.pages.map((p) => (
                    <tr key={p.page}>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{p.topic}</div>
                        <div className="text-[11px] text-slate-500">{p.label}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Meter value={p.started / p.total} label={`${p.started} de ${p.total}`} />
                      </td>
                      <td className="py-2.5 pr-3">
                        {p.recall === null ? <span className="text-slate-400">—</span> : <Meter value={p.recall} label={pct(p.recall)} />}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-slate-700">{pct(p.accuracy)}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-slate-700">{p.due}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => openSession(p.page)}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                        >
                          Estudar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Últimas revisões</h2>
            {stats.recent.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">Nenhuma revisão ainda. Abra o ícone de estudo em qualquer tela para começar.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {stats.recent.map((r) => (
                  <li key={`${r.at}-${r.cardId}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2 text-xs">
                    <span className="font-medium text-slate-900">
                      {r.title} <span className="font-normal text-slate-500">· {r.pageLabel}</span>
                    </span>
                    <span className="tabular-nums text-slate-600">
                      {r.correct} de 3 · {RATING_LABEL[r.rating]} · volta {shortDate(r.nextDate)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      </div>
    </div>
  );
};

const Tile: React.FC<{ icon: React.ComponentType<{ className?: string }>; label: string; value: string; note?: string }> = ({
  icon: Icon,
  label,
  value,
  note,
}) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex items-center gap-1.5 text-xs text-slate-500">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </div>
    <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
    {note && <div className="mt-0.5 text-[11px] text-slate-500">{note}</div>}
  </div>
);

const Meter: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div className="flex items-center gap-2">
    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
    <span className="whitespace-nowrap tabular-nums text-slate-700">{label}</span>
  </div>
);

/** Barras finas de uma série só, sem legenda; o valor aparece ao passar o mouse ou focar a barra. */
const XpChart: React.FC<{ days: StudyStats['days'] }> = ({ days }) => {
  const [hover, setHover] = useState<number | null>(null);
  const width = 560;
  const height = 160;
  const pad = { top: 12, right: 8, bottom: 22, left: 32 };
  const max = Math.max(10, ...days.map((d) => d.xp));
  const niceMax = Math.ceil(max / 10) * 10;
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / days.length;
  const barW = Math.min(18, slot * 0.55);
  const y = (v: number) => pad.top + plotH - (v / niceMax) * plotH;
  const active = hover !== null ? days[hover] : null;

  return (
    <div className="relative mt-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="XP ganho por dia nos últimos 14 dias">
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(niceMax * t)} y2={y(niceMax * t)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={pad.left - 6} y={y(niceMax * t) + 3} textAnchor="end" className="fill-slate-400" fontSize={9}>
              {Math.round(niceMax * t)}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = pad.left + slot * i + (slot - barW) / 2;
          const h = Math.max(0, pad.top + plotH - y(d.xp));
          const r = Math.min(4, h / 2, barW / 2);
          const bottom = pad.top + plotH;
          return (
            <g key={d.day}>
              {d.xp > 0 && (
                <path
                  d={`M${x},${bottom} V${bottom - h + r} Q${x},${bottom - h} ${x + r},${bottom - h} H${x + barW - r} Q${x + barW},${bottom - h} ${x + barW},${bottom - h + r} V${bottom} Z`}
                  className={hover === i ? 'fill-emerald-700' : 'fill-emerald-500'}
                />
              )}
              {/* Área de toque maior que a barra. */}
              <rect
                x={pad.left + slot * i}
                y={pad.top}
                width={slot}
                height={plotH}
                fill="transparent"
                tabIndex={0}
                aria-label={`${shortDate(d.day)}: ${d.xp} XP, ${d.reviews} conceitos revisados`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="cursor-default focus:outline-none"
              />
              {(i % 2 === 1 || i === days.length - 1) && (
                <text x={pad.left + slot * i + slot / 2} y={height - 6} textAnchor="middle" className="fill-slate-400" fontSize={9}>
                  {shortDate(d.day)}
                </text>
              )}
            </g>
          );
        })}
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="#cbd5e1" strokeWidth={1} />
      </svg>
      {active && hover !== null && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] text-white shadow"
          style={{ left: `${((pad.left + slot * hover + slot / 2) / width) * 100}%`, top: 0 }}
        >
          <div className="font-medium">{shortDate(active.day)}</div>
          <div className="tabular-nums">
            {active.xp} XP · {active.reviews} {active.reviews === 1 ? 'conceito' : 'conceitos'}
            {active.questions ? ` · ${Math.round((active.correct / active.questions) * 100)}% acertos` : ''}
          </div>
        </div>
      )}
    </div>
  );
};
