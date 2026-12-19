import React, { useState } from 'react';
import { Briefcase, ChevronDown, Loader2, Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '../../shared/components/ConfirmDialog';
import {
  BulletList,
  CoverageNote,
  CoverageSummary,
  CreatedCards,
  DrillBox,
  Loading,
  Panel,
  StatusNote,
  SubTitle,
  inputClass,
  primaryButton,
  secondaryButton,
  useMentorList,
  useStudyErrors,
} from './mentorUi';
import { dateLabel, jobTrack, studyApi, type JobRow, type RequirementLevel } from './studyApi';

const LEVEL: Record<RequirementLevel, { label: string; className: string }> = {
  forte: { label: 'Forte', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  parcial: { label: 'Parcial', className: 'border-amber-200 bg-amber-50 text-amber-900' },
  lacuna: { label: 'Lacuna', className: 'border-rose-200 bg-rose-50 text-rose-800' },
};

/** Vagas: colo a descrição e o mentor me prepara para ela. */
export const JobsPanel: React.FC = () => {
  const { items, error, reload } = useMentorList(studyApi.jobs);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <Panel
        title="Vagas"
        subtitle="Cole uma vaga. O mentor compara com o seu perfil, marca o que é forte, parcial ou lacuna, prevê as perguntas e escreve o seu pitch. O que você já treina não se repete; cada conceito novo entra no treino."
        actions={
          !adding && (
            <button type="button" onClick={() => setAdding(true)} className={primaryButton}>
              <Plus className="h-4 w-4" />
              Adicionar vaga
            </button>
          )
        }
      >
        {adding && (
          <NewJobForm
            onCancel={() => setAdding(false)}
            onCreated={(id) => {
              setAdding(false);
              setOpenId(id);
              void reload();
            }}
          />
        )}
        {error && <p className="text-sm text-rose-700">{error}</p>}
        {!items && !error && <Loading />}
        {items && items.length === 0 && !adding && <p className="text-sm text-slate-500">Nenhuma vaga ainda.</p>}
        {items && items.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
            {items.map((job) => (
              <JobItem
                key={job.id}
                job={job}
                open={openId === job.id}
                onToggle={() => setOpenId(openId === job.id ? null : job.id)}
                onDeleted={() => void reload()}
              />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};

const NewJobForm: React.FC<{ onCancel: () => void; onCreated: (id: string) => void }> = ({ onCancel, onCreated }) => {
  const toMessage = useStudyErrors();
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { id } = await studyApi.createJob({ company, role, description });
      onCreated(id);
    } catch (err) {
      setError(toMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="mb-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-slate-700">
          Empresa
          <input value={company} onChange={(e) => setCompany(e.target.value)} className={inputClass} required data-autofocus />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-700">
          Cargo
          <input value={role} onChange={(e) => setRole(e.target.value)} className={inputClass} placeholder="Ex.: Especialista de IA (Tech Lead)" />
        </label>
      </div>
      <label className="block space-y-1 text-xs font-medium text-slate-700">
        Descrição da vaga
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={10}
          className={inputClass}
          placeholder="Cole aqui o texto inteiro: responsabilidades, requisitos e diferenciais. Se souber algo do processo (o que o RH contou), cole também."
          required
        />
      </label>
      {error && <p className="text-xs text-rose-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !company.trim() || description.trim().length < 80} className={primaryButton}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Briefcase className="h-4 w-4" />}
          Analisar com o mentor
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Cancelar
        </button>
      </div>
    </form>
  );
};

const JobItem: React.FC<{ job: JobRow; open: boolean; onToggle: () => void; onDeleted: () => void }> = ({ job, open, onToggle, onDeleted }) => {
  const confirm = useConfirm();
  const toMessage = useStudyErrors();
  const [error, setError] = useState<string | null>(null);
  const a = job.analysis;

  const remove = async () => {
    const ok = await confirm({
      title: `Apagar a vaga ${job.company}?`,
      message: `A análise e os ${job.cardCount} cards criados para ela somem, com o progresso deles. As revisões já feitas continuam no histórico.`,
      confirmLabel: 'Apagar',
      danger: true,
    });
    if (!ok) return;
    try {
      await studyApi.deleteJob(job.id);
      onDeleted();
    } catch (err) {
      setError(toMessage(err));
    }
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 items-center gap-2 text-left">
          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? '' : '-rotate-90'}`} aria-hidden="true" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-slate-900">
              {job.company}
              {job.role && <span className="font-normal text-slate-600"> · {job.role}</span>}
            </span>
            <span className="block text-[11px] text-slate-500">Adicionada em {dateLabel(job.createdAt)}</span>
          </span>
        </button>
        <div className="flex items-center gap-3">
          {a ? <FitBadge score={a.fitScore} /> : <StatusNote status={job.status} error={job.error} what="a vaga" />}
          <button type="button" onClick={() => void remove()} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label={`Apagar a vaga ${job.company}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
      {open && a && <JobDetail job={job} />}
      {open && !a && job.status === 'processing' && (
        <p className="mt-3 text-sm text-slate-600">O mentor está lendo a vaga e o seu perfil. Esta lista se atualiza sozinha.</p>
      )}
    </li>
  );
};

const FitBadge: React.FC<{ score: number }> = ({ score }) => (
  <span className="inline-flex items-center gap-2 text-xs text-slate-600">
    Aderência
    <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
      <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${score}%` }} />
    </span>
    <span className="font-semibold tabular-nums text-slate-900">{score}%</span>
  </span>
);

const JobDetail: React.FC<{ job: JobRow }> = ({ job }) => {
  const a = job.analysis!;
  const [openQuestion, setOpenQuestion] = useState<number | null>(0);
  /** Perguntas em que abri o roteiro: a resposta delas não conta para o nível. */
  const [outlines, setOutlines] = useState<ReadonlySet<number>>(new Set());
  const counts = (['forte', 'parcial', 'lacuna'] as RequirementLevel[]).map((l) => ({
    level: l,
    n: a.requirements.filter((r) => r.level === l).length,
  }));

  return (
    <div className="mt-4 space-y-6 pl-6">
      <div className="space-y-2">
        <p className="text-sm text-slate-800">{a.summary}</p>
        <p className="text-sm text-slate-600">
          <span className="font-medium text-slate-900">Aderência {a.fitScore}%:</span> {a.fitVerdict}
        </p>
      </div>

      <div className="space-y-2">
        <SubTitle>Requisitos</SubTitle>
        <p className="text-xs text-slate-500">{counts.map((c) => `${c.n} ${LEVEL[c.level].label.toLowerCase()}`).join(' · ')}</p>
        <CoverageSummary coverage={job.coverage} newCards={a.newCards.length} what="requisitos" />
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {a.requirements.map((r, i) => (
            <li key={i} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-start sm:gap-3">
              <span className={`w-16 shrink-0 rounded border px-1.5 py-0.5 text-center text-[11px] font-medium ${LEVEL[r.level].className}`}>
                {LEVEL[r.level].label}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900">{r.requirement}</span>
                <span className="block text-xs text-slate-600">{r.evidence}</span>
                <CoverageNote coverage={job.coverage[i]} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <SubTitle>Seu pitch para esta vaga (60 a 90 segundos)</SubTitle>
        <p className="whitespace-pre-line rounded-lg border-l-4 border-emerald-500 bg-emerald-50 p-4 text-sm leading-relaxed text-emerald-950">{a.pitch}</p>
        <p className="text-xs text-slate-500">Leia em voz alta com cronômetro até sair natural, sem decorar palavra por palavra.</p>
      </div>

      <div className="space-y-2">
        <SubTitle>Perguntas prováveis</SubTitle>
        <ul className="space-y-2">
          {a.questions.map((q, i) => (
            <li key={i} className="rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setOpenQuestion(openQuestion === i ? null : i)}
                aria-expanded={openQuestion === i}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left"
              >
                <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform ${openQuestion === i ? '' : '-rotate-90'}`} aria-hidden="true" />
                <span className="text-sm font-medium text-slate-900">{q.question}</span>
              </button>
              {openQuestion === i && (
                <div className="space-y-3 border-t border-slate-100 px-3 py-3">
                  <p className="text-sm text-slate-700">
                    <span className="font-medium text-slate-900">O que querem avaliar: </span>
                    {q.why}
                  </p>
                  <DrillBox question={q.question} jobId={job.id} sawOutline={outlines.has(i)} />
                  {outlines.has(i) ? (
                    <>
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-slate-700">Roteiro de uma resposta forte</p>
                        <BulletList items={q.outline} tone="good" />
                      </div>
                      <p className="text-sm text-slate-700">
                        <span className="font-medium text-rose-800">Evite: </span>
                        {q.avoid}
                      </p>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => setOutlines(new Set([...outlines, i]))} className={secondaryButton}>
                        Ver o roteiro
                      </button>
                      <span className="text-xs text-slate-500">Responda antes: se abrir o roteiro primeiro, a resposta não conta para o nível.</span>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <SubTitle>Puxe para a conversa</SubTitle>
          <BulletList items={a.emphasize} tone="good" />
        </div>
        <div className="space-y-2">
          <SubTitle>Onde vão te questionar</SubTitle>
          <ul className="space-y-2.5">
            {a.risks.map((r, i) => (
              <li key={i} className="text-sm">
                <span className="block font-medium text-slate-900">{r.risk}</span>
                <span className="block text-slate-600">{r.howToHandle}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="space-y-2">
        <SubTitle>O que esta vaga trouxe de novo para o treino</SubTitle>
        <CreatedCards cards={a.newCards} track={jobTrack(job.id)} empty="Nada novo: você já treina tudo o que esta vaga pede." />
      </div>
    </div>
  );
};
