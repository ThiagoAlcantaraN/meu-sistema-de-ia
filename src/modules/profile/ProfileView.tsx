import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Briefcase,
  ExternalLink,
  FolderGit2,
  GraduationCap,
  MapPin,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { AppView } from '../../shared/types/domain';
import { ProfileAvatar } from './ProfileAvatar';
import {
  CAREER_PHASES,
  CERTIFICATIONS,
  DEMONSTRATED_SKILLS,
  EARLIER_ROLES,
  EDUCATION,
  EXPERIENCES,
  IMPACT_NUMBERS,
  PROFILE,
  PROJECTS,
  SKILL_GROUPS,
  type Experience,
} from './profileData';

interface ProfileViewProps {
  onBackHome: () => void;
  onNavigate: (view: AppView) => void;
}

const CAREER_START = CAREER_PHASES[0].start;
const CAREER_END = CAREER_PHASES[CAREER_PHASES.length - 1].end;
const CAREER_SPAN = CAREER_END - CAREER_START;
const YEAR_TICKS = [2006, 2010, 2015, 2020, 2025];

/** Título de seção com ícone. */
const SectionTitle: React.FC<{ icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }> = ({
  icon: Icon,
  children,
}) => (
  <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900">
    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white">
      <Icon className="h-3.5 w-3.5" />
    </span>
    {children}
  </h2>
);

/** Linha do tempo horizontal: as grandes fases da carreira, proporcionais ao tempo. */
const CareerArc: React.FC = () => (
  <div className="rounded-xl border border-slate-200 bg-white p-5">
    <div className="mb-4 flex items-baseline justify-between gap-2">
      <h3 className="text-sm font-semibold text-slate-900">Linha do tempo da carreira</h3>
      <span className="font-mono text-[11px] text-slate-500">2006 → hoje</span>
    </div>

    <div className="relative">
      <div className="flex h-3 overflow-hidden rounded-full">
        {CAREER_PHASES.map((phase) => (
          <div
            key={phase.label}
            className={`${phase.color} h-full border-r-2 border-white last:border-r-0`}
            style={{ width: `${((phase.end - phase.start) / CAREER_SPAN) * 100}%` }}
            title={phase.label}
          />
        ))}
      </div>
      {/* Marcador "hoje" pulsando no fim da faixa */}
      <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center" aria-hidden="true">
        <span className="absolute h-5 w-5 animate-ping rounded-full bg-emerald-400 opacity-60" />
        <span className="h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
      </span>

      <div className="relative mt-1.5 h-4 font-mono text-[10px] text-slate-400">
        {YEAR_TICKS.map((year) => (
          <span
            key={year}
            className="absolute -translate-x-1/2"
            style={{ left: `${((year - CAREER_START) / CAREER_SPAN) * 100}%` }}
          >
            {year}
          </span>
        ))}
      </div>
    </div>

    <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-5">
      {CAREER_PHASES.map((phase) => (
        <li key={phase.label} className="flex items-start gap-1.5 text-[11px] leading-tight">
          <span className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-sm ${phase.color}`} aria-hidden="true" />
          <span>
            <span className="block font-medium text-slate-800">{phase.label}</span>
            <span className="font-mono text-[10px] text-slate-500">
              {Math.floor(phase.start)} – {phase.end >= CAREER_END ? 'hoje' : Math.floor(phase.end)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  </div>
);

/** Um item da linha do tempo de experiências. */
const ExperienceItem: React.FC<{ exp: Experience; onNavigate: (view: AppView) => void }> = ({ exp, onNavigate }) => (
  <li className="relative pl-8">
    {/* Nó da linha do tempo */}
    <span
      className={`absolute left-0 top-5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-[3px] border-white ring-2 ${
        exp.current ? 'bg-emerald-500 ring-emerald-200' : 'bg-blue-600 ring-blue-100'
      }`}
      aria-hidden="true"
    />

    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-slate-900">{exp.company}</h3>
          <p className="text-xs text-slate-600">{exp.context}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
            <MapPin className="h-3 w-3" />
            {exp.location}
          </p>
        </div>
        {exp.current && (
          <span className="self-start rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
            Atual
          </span>
        )}
      </header>

      {/* Cargos: quando há mais de um, mostra a promoção */}
      <ol className="mt-3 space-y-1">
        {exp.roles.map((role, index) => (
          <li key={role.title} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-semibold text-blue-700">{role.title}</span>
            <span className="font-mono text-[11px] text-slate-500">{role.period}</span>
            {index === 0 && exp.roles.length > 1 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                <ArrowUp className="h-2.5 w-2.5" />
                Promoção
              </span>
            )}
          </li>
        ))}
      </ol>

      <ul className="mt-3 space-y-2">
        {exp.highlights.map((h) => (
          <li key={h.text} className="flex gap-2 text-xs leading-relaxed text-slate-700">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" aria-hidden="true" />
            <span>
              {h.text}
              {h.metric && (
                <span className="ml-1.5 inline-flex items-center gap-0.5 whitespace-nowrap rounded-md bg-emerald-50 px-1.5 py-0.5 align-middle text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <TrendingUp className="h-2.5 w-2.5" />
                  {h.metric}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap gap-1">
          {exp.tags.map((tag) => (
            <span key={tag} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
              {tag}
            </span>
          ))}
        </div>
        {exp.relatedModule && (
          <button
            type="button"
            onClick={() => onNavigate(exp.relatedModule!)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
          >
            Ver isso no sistema
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </footer>
    </article>
  </li>
);

/**
 * Página "Quem sou eu": o currículo em formato de página, com linha do tempo da
 * carreira, experiências, projetos, competências e formação.
 * O conteúdo vem de profileData.ts.
 */
export const ProfileView: React.FC<ProfileViewProps> = ({ onBackHome, onNavigate }) => (
  <div className="space-y-10">
    {/* Navegação */}
    <div className="flex items-center gap-2 text-xs text-slate-500">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="h-3 w-3" />
        Home
      </button>
      <span aria-hidden="true">/</span>
      <span>Quem sou eu</span>
    </div>

    {/* Apresentação */}
    <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="relative h-28 bg-gradient-to-r from-slate-900 via-blue-950 to-blue-800" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(52,211,153,0.25),transparent_45%)]" />
      </div>
      <div className="flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-end">
        {/* relative z-10: a foto fica por cima da faixa azul, que também é posicionada */}
        <ProfileAvatar size="lg" className="relative z-10 -mt-16" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">Quem sou eu</div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">{PROFILE.displayName}</h1>
          <p className="text-sm font-semibold text-slate-700">{PROFILE.headline}</p>
          <p className="flex items-center gap-1 text-xs text-slate-500">
            <MapPin className="h-3.5 w-3.5" />
            {PROFILE.location}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PROFILE.links.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-100"
            >
              {link.label}
              <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      </div>
      <div className="space-y-2.5 border-t border-slate-100 px-6 py-5 text-sm leading-relaxed text-slate-700">
        {PROFILE.intro.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </header>

    {/* Números de impacto */}
    <section aria-label="Resultados em destaque" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {IMPACT_NUMBERS.map((item) => (
        <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="font-display text-2xl font-bold tracking-tight text-slate-900">{item.value}</div>
          <div className="mt-0.5 text-xs leading-snug text-slate-600">{item.label}</div>
        </div>
      ))}
    </section>

    <CareerArc />

    {/* Experiência profissional */}
    <section className="space-y-4">
      <SectionTitle icon={Briefcase}>Experiência profissional</SectionTitle>
      <div className="relative">
        {/* Linha vertical da timeline */}
        <div className="absolute bottom-4 left-[8px] top-5 w-0.5 bg-gradient-to-b from-emerald-400 via-blue-500 to-slate-200" aria-hidden="true" />
        <ol className="space-y-5">
          {EXPERIENCES.map((exp) => (
            <ExperienceItem key={exp.company} exp={exp} onNavigate={onNavigate} />
          ))}

          {/* Trajetória anterior, mais compacta */}
          <li className="relative pl-8">
            <span className="absolute left-[3px] top-2 h-3 w-3 rounded-full border-2 border-white bg-slate-400 ring-2 ring-slate-100" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Trajetória anterior <span className="font-mono text-[11px] font-normal text-slate-500">2006 – 2013</span>
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
              {EARLIER_ROLES.map((role) => (
                <div key={role.company} className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {role.title} · <span className="font-normal text-slate-600">{role.company}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">{role.period}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{role.text}</p>
                </div>
              ))}
            </div>
          </li>
        </ol>
      </div>
    </section>

    {/* Projetos */}
    <section className="space-y-4">
      <SectionTitle icon={FolderGit2}>Projetos</SectionTitle>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {PROJECTS.map((project) => (
          <article key={project.name} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold leading-snug text-slate-900">{project.name}</h3>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">{project.period}</span>
            </div>
            <p className="text-xs font-medium text-blue-700">{project.context}</p>
            <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-700">{project.text}</p>
            <div className="mt-3 flex flex-wrap gap-1">
              {project.stack.map((s) => (
                <span key={s} className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-800">
                  {s}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>

    {/* Competências */}
    <section className="space-y-4">
      <SectionTitle icon={Sparkles}>Competências</SectionTitle>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {SKILL_GROUPS.map((group) => (
          <div key={group.area} className="flex flex-col gap-2 p-4 sm:flex-row sm:gap-4">
            <div className="w-36 shrink-0 text-xs font-semibold text-slate-900">{group.area}</div>
            <div className="flex flex-wrap gap-1.5">
              {group.items.map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>

    {/* Formação e certificações */}
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      <section className="space-y-4">
        <SectionTitle icon={GraduationCap}>Formação</SectionTitle>
        <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5">
          {EDUCATION.map((ed) => (
            <li key={ed.title} className="relative">
              <span
                className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white ${
                  ed.inProgress ? 'bg-emerald-500' : 'bg-blue-600'
                }`}
                aria-hidden="true"
              />
              <div className="font-mono text-[11px] text-slate-500">{ed.period}</div>
              <div className="text-sm font-semibold leading-snug text-slate-900">
                {ed.title}
                {ed.inProgress && (
                  <span className="ml-1.5 rounded-full bg-emerald-50 px-1.5 py-0.5 align-middle text-[10px] font-semibold text-emerald-700">
                    em andamento
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-600">{ed.institution}</div>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-4">
        <SectionTitle icon={Award}>Certificações</SectionTitle>
        <div className="space-y-3">
          {CERTIFICATIONS.map((group) => (
            <div key={group.area} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-900">{group.area}</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {group.items.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-200"
                  >
                    <Award className="h-3 w-3 text-amber-600" />
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>

    {/* Ponte para o portfólio */}
    <section className="space-y-4">
      <SectionTitle icon={ArrowRight}>O que este portfólio mostra na prática</SectionTitle>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {DEMONSTRATED_SKILLS.map((skill) => (
          <button
            key={skill.title}
            type="button"
            onClick={() => onNavigate(skill.module)}
            className="group flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-900"
          >
            <div>
              <div className="text-xs font-semibold text-slate-900">{skill.title}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{skill.text}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700">
              Ver no sistema
              <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        ))}
      </div>
    </section>
  </div>
);
