import React from 'react';
import { ArrowLeft, ArrowRight, Briefcase, ExternalLink, GraduationCap, Hammer } from 'lucide-react';
import type { AppView } from '../../shared/types/domain';
import { ProfileAvatar } from './ProfileAvatar';
import { DEMONSTRATED_SKILLS, PROFILE } from './profileData';

interface ProfileViewProps {
  onBackHome: () => void;
  onNavigate: (view: AppView) => void;
}

/** Aviso exibido nas seções que ainda não têm conteúdo, ligado à história do backlog. */
const UnderConstruction: React.FC<{ text: string; onOpenBoard: () => void }> = ({ text, onOpenBoard }) => (
  <div className="flex flex-col gap-3 rounded-lg border border-dashed border-slate-300 bg-white px-5 py-6 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex items-start gap-3">
      <Hammer className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      <div className="text-xs">
        <div className="font-semibold text-slate-900">Em construção</div>
        <p className="mt-0.5 leading-relaxed text-slate-600">{text}</p>
      </div>
    </div>
    <button
      type="button"
      onClick={onOpenBoard}
      className="inline-flex shrink-0 items-center gap-1 self-start rounded-md px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 sm:self-center"
    >
      Ver US-16 no Kanban
      <ArrowRight className="h-3 w-3" />
    </button>
  </div>
);

/**
 * Página "Quem sou eu": apresentação, competências demonstradas no portfólio e
 * histórico profissional. O conteúdo vem de profileData.ts.
 */
export const ProfileView: React.FC<ProfileViewProps> = ({ onBackHome, onNavigate }) => {
  const openBoard = () => onNavigate('tasks');

  return (
    <div className="space-y-8">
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
        <div className="h-24 bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900" aria-hidden="true" />
        <div className="flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-end">
          <ProfileAvatar size="lg" className="-mt-16" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-medium uppercase tracking-wide text-blue-700">Quem sou eu</div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {PROFILE.displayName || 'Trajetória e competências'}
            </h1>
            <p className="text-sm font-medium text-slate-600">{PROFILE.headline}</p>
          </div>
          {PROFILE.links.length > 0 && (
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
          )}
        </div>
        <div className="space-y-2 border-t border-slate-100 px-6 py-5 text-sm leading-relaxed text-slate-700">
          {PROFILE.intro.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </header>

      {/* Competências demonstradas */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">O que este portfólio mostra na prática</h2>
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

      {/* Histórico profissional */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Briefcase className="h-4 w-4 text-slate-500" />
          Histórico profissional
        </h2>
        {PROFILE.experiences.length === 0 ? (
          <UnderConstruction
            text="Linha do tempo com as experiências, os projetos de cada uma e o módulo do sistema que demonstra o que foi feito."
            onOpenBoard={openBoard}
          />
        ) : (
          <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
            {PROFILE.experiences.map((exp) => (
              <li key={`${exp.company}-${exp.period}`} className="relative">
                <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-blue-600" aria-hidden="true" />
                <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                    <div className="font-semibold text-slate-900">
                      {exp.role} · <span className="text-slate-600">{exp.company}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">{exp.period}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-700">{exp.summary}</p>
                  {exp.highlights.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-600">
                      {exp.highlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  )}
                  {exp.relatedModule && (
                    <button
                      type="button"
                      onClick={() => onNavigate(exp.relatedModule!)}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      Ver no sistema
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Formação */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <GraduationCap className="h-4 w-4 text-slate-500" />
          Formação e certificações
        </h2>
        {PROFILE.education.length === 0 && PROFILE.certifications.length === 0 ? (
          <UnderConstruction text="Formação acadêmica, cursos e certificações." onOpenBoard={openBoard} />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {PROFILE.education.map((ed) => (
              <div key={ed.title} className="rounded-lg border border-slate-200 bg-white p-4 text-xs">
                <div className="font-semibold text-slate-900">{ed.title}</div>
                <div className="text-slate-600">{ed.institution}</div>
                <div className="mt-1 font-mono text-[11px] text-slate-500">{ed.period}</div>
              </div>
            ))}
            {PROFILE.certifications.length > 0 && (
              <ul className="rounded-lg border border-slate-200 bg-white p-4 text-xs text-slate-700">
                {PROFILE.certifications.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
