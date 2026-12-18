import React from 'react';
import { ArrowLeft, ExternalLink, FileCode2, FolderTree, Sparkles } from 'lucide-react';
import { SKILLS, SKILLS_REPO } from './skillsCatalog';

interface SkillsModuleViewProps {
  onBackHome: () => void;
}

export const SkillsModuleView: React.FC<SkillsModuleViewProps> = ({ onBackHome }) => (
  <div className="space-y-6">
    <div className="border-b border-slate-200 pb-4">
      <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
        <button type="button" onClick={onBackHome} className="inline-flex items-center gap-1 transition-colors hover:text-slate-900">
          <ArrowLeft className="h-3 w-3" />
          Home
        </button>
        <span aria-hidden="true">/</span>
        <span>Skills</span>
      </div>
      <h1 className="text-xl font-semibold tracking-tight text-slate-900">Skills</h1>
      <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600">
        Skills são pacotes de conhecimento que o Claude Code carrega quando a tarefa pede: uma pasta com um{' '}
        <code className="font-mono">SKILL.md</code> (nome, descrição e instruções) e, se precisar, scripts e referências. O Claude
        lê só a descrição de cada uma e abre o resto na hora certa. Estas são as que estão em uso ou instaladas neste sistema.
      </p>
    </div>

    <section aria-labelledby="skills-list">
      <h2 id="skills-list" className="mb-3 text-[11px] font-medium uppercase tracking-wide text-slate-500">
        Neste projeto · {SKILLS.length}
      </h2>
      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {SKILLS.map((skill) => (
          <li key={skill.name} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  {skill.title}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">{skill.name}</p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                {skill.scope}
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">{skill.summary}</p>

            <p className="mt-4 text-[11px] font-medium text-slate-700">Onde entrou no projeto</p>
            {skill.usedFor.length === 0 ? (
              <p className="mt-1 text-[11px] text-slate-500">Instalada, ainda não usada.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {skill.usedFor.map((use) => (
                  <li key={use} className="flex gap-1.5 text-[11px] leading-relaxed text-slate-600">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-blue-600" aria-hidden="true" />
                    {use}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-[10px] text-slate-500">
              <span>
                Autor: {skill.origin}
                {skill.license && ` · licença ${skill.license}`}
              </span>
              {skill.sourceUrl && (
                <a href={skill.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Origem no GitHub
                </a>
              )}
              {skill.files?.map((f) => (
                <a
                  key={f.path}
                  href={`${SKILLS_REPO}${f.path}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-blue-700 hover:underline"
                >
                  <FileCode2 className="h-3 w-3" aria-hidden="true" />
                  {f.label}
                </a>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>

    <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="skills-anatomy">
      <h2 id="skills-anatomy" className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
        <FolderTree className="h-4 w-4 text-slate-500" aria-hidden="true" />
        Como uma Skill é montada
      </h2>
      <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[10px] leading-relaxed text-slate-100">{`.claude/skills/minha-skill/
├── SKILL.md          # obrigatório
├── references/       # textos que ela abre quando precisa
└── scripts/          # código que ela pode rodar

--- SKILL.md ---
---
name: minha-skill
description: Quando usar e o que faz. É só isto
  que o Claude lê para decidir se carrega a Skill.
---
# Instruções
Passo a passo, regras e exemplos...`}</pre>
        <ul className="space-y-2 text-[11px] leading-relaxed text-slate-600">
          <li>
            <strong className="font-semibold text-slate-800">Embutida:</strong> vem com o Claude Code, como a claude-api e a dataviz.
          </li>
          <li>
            <strong className="font-semibold text-slate-800">Do projeto:</strong> fica em{' '}
            <code className="font-mono">.claude/skills/</code> dentro do repositório e vale para quem trabalhar nele, como a
            arch-maps.
          </li>
          <li>
            <strong className="font-semibold text-slate-800">Do usuário:</strong> fica em{' '}
            <code className="font-mono">~/.claude/skills/</code> e vale para todos os projetos de quem instalou.
          </li>
          <li>
            A descrição é o gatilho: o Claude compara o pedido com a descrição de cada Skill e só então lê as instruções. Por isso
            muitas Skills instaladas custam pouco contexto.
          </li>
        </ul>
      </div>
    </section>
  </div>
);
