import React, { useState } from 'react';
import { ChevronDown, FileUp, Loader2, Mic, Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '../../shared/components/ConfirmDialog';
import {
  BulletList,
  CoverageNote,
  CoverageSummary,
  CreatedCards,
  Loading,
  Panel,
  ScoreDots,
  StatusNote,
  SubTitle,
  inputClass,
  primaryButton,
  secondaryButton,
  useMentorList,
  useStudyErrors,
} from './mentorUi';
import { INTERVIEW_TRACK, dateLabel, studyApi, type InterviewRow, type JobRow } from './studyApi';

const KIND_STYLE: Record<string, string> = {
  'erro técnico': 'border-rose-200 bg-rose-50 text-rose-800',
  inconsistência: 'border-rose-200 bg-rose-50 text-rose-800',
  estrutura: 'border-amber-200 bg-amber-50 text-amber-900',
  postura: 'border-amber-200 bg-amber-50 text-amber-900',
  'oportunidade perdida': 'border-sky-200 bg-sky-50 text-sky-900',
};

const PERFORMANCE: Record<'bem' | 'parcial' | 'mal', { label: string; className: string }> = {
  bem: { label: 'Foi bem', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  parcial: { label: 'Parcial', className: 'border-amber-200 bg-amber-50 text-amber-900' },
  mal: { label: 'Foi mal', className: 'border-rose-200 bg-rose-50 text-rose-800' },
};

/** Entrevistas: colo a transcrição e o mentor mostra onde perdi pontos e como dizer melhor. */
export const InterviewsPanel: React.FC = () => {
  const { items, error, reload } = useMentorList(studyApi.interviews);
  const jobs = useMentorList(studyApi.jobs);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <Panel
      title="Entrevistas"
      subtitle="Cole a transcrição de uma entrevista. O mentor dá nota por dimensão, aponta os trechos que custaram pontos com a forma melhor de dizer, e os vícios que se repetem. Os temas que você ainda não treina entram no treino."
      actions={
        !adding && (
          <button type="button" onClick={() => setAdding(true)} className={primaryButton}>
            <Plus className="h-4 w-4" />
            Adicionar entrevista
          </button>
        )
      }
    >
      {adding && (
        <NewInterviewForm
          jobs={jobs.items ?? []}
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
      {items && items.length === 0 && !adding && <p className="text-sm text-slate-500">Nenhuma entrevista ainda.</p>}
      {items && items.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
          {items.map((it) => (
            <InterviewItem
              key={it.id}
              interview={it}
              jobName={jobs.items?.find((j) => j.id === it.jobId)?.company ?? null}
              open={openId === it.id}
              onToggle={() => setOpenId(openId === it.id ? null : it.id)}
              onDeleted={() => void reload()}
            />
          ))}
        </ul>
      )}
    </Panel>
  );
};

const NewInterviewForm: React.FC<{ jobs: JobRow[]; onCancel: () => void; onCreated: (id: string) => void }> = ({ jobs, onCancel, onCreated }) => {
  const toMessage = useStudyErrors();
  const [company, setCompany] = useState('');
  const [jobId, setJobId] = useState('');
  const [transcript, setTranscript] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 600_000) return setError('Arquivo grande demais (máximo de 600 KB de texto).');
    setTranscript(await file.text());
    if (!company) setCompany(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { id } = await studyApi.createInterview({ company, jobId: jobId || null, transcript });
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
          <input value={company} onChange={(e) => setCompany(e.target.value)} className={inputClass} required />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-700">
          Vaga relacionada (opcional)
          <select value={jobId} onChange={(e) => setJobId(e.target.value)} className={inputClass}>
            <option value="">Nenhuma</option>
            {jobs
              .filter((j) => j.status === 'ready')
              .map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company}
                  {j.role ? ` · ${j.role}` : ''}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label className="block space-y-1 text-xs font-medium text-slate-700">
        Transcrição
        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          rows={10}
          className={inputClass}
          placeholder="Cole a transcrição. Erros do transcritor automático não contam contra você."
          required
        />
      </label>
      <label className={`${secondaryButton} cursor-pointer`}>
        <FileUp className="h-4 w-4" />
        Carregar arquivo .txt
        <input type="file" accept=".txt,.md,text/plain" className="sr-only" onChange={(e) => void loadFile(e.target.files?.[0])} />
      </label>
      {error && <p className="text-xs text-rose-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !company.trim() || transcript.trim().length < 300} className={primaryButton}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
          Analisar com o mentor
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Cancelar
        </button>
      </div>
    </form>
  );
};

const InterviewItem: React.FC<{
  interview: InterviewRow;
  jobName: string | null;
  open: boolean;
  onToggle: () => void;
  onDeleted: () => void;
}> = ({ interview, jobName, open, onToggle, onDeleted }) => {
  const confirm = useConfirm();
  const toMessage = useStudyErrors();
  const [error, setError] = useState<string | null>(null);
  const a = interview.analysis;
  const average = a ? a.scores.reduce((s, x) => s + x.score, 0) / Math.max(1, a.scores.length) : null;

  const remove = async () => {
    const ok = await confirm({
      title: `Apagar a entrevista ${interview.company}?`,
      message: `A transcrição, o raio-x e os ${interview.cardCount} cards criados a partir dela somem, com o progresso deles.`,
      confirmLabel: 'Apagar',
      danger: true,
    });
    if (!ok) return;
    try {
      await studyApi.deleteInterview(interview.id);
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
            <span className="block truncate text-sm font-medium text-slate-900">{interview.company}</span>
            <span className="block text-[11px] text-slate-500">
              {dateLabel(interview.createdAt)} · {interview.words.toLocaleString('pt-BR')} palavras{jobName ? ` · vaga ${jobName}` : ''}
            </span>
          </span>
        </button>
        <div className="flex items-center gap-3">
          {average !== null ? (
            <span className="text-xs text-slate-600">
              Média <span className="font-semibold tabular-nums text-slate-900">{average.toFixed(1).replace('.', ',')}</span> de 5
            </span>
          ) : (
            <StatusNote status={interview.status} error={interview.error} what="a entrevista" />
          )}
          <button type="button" onClick={() => void remove()} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label={`Apagar a entrevista ${interview.company}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
      {open && a && <InterviewDetail interview={interview} />}
    </li>
  );
};

const InterviewDetail: React.FC<{ interview: InterviewRow }> = ({ interview }) => {
  const a = interview.analysis!;
  return (
    <div className="mt-4 space-y-6 pl-6">
      <p className="text-sm text-slate-800">{a.summary}</p>

      <div className="space-y-2">
        <SubTitle>Notas</SubTitle>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {a.scores.map((s) => (
            <li key={s.dimension} className="grid gap-1 px-3 py-2 sm:grid-cols-[180px_110px_1fr] sm:items-center sm:gap-3">
              <span className="text-sm font-medium text-slate-900">{s.dimension}</span>
              <ScoreDots score={s.score} label={`${s.dimension}: ${s.score} de 5`} />
              <span className="text-xs text-slate-600">{s.comment}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <SubTitle>Mantenha</SubTitle>
          <BulletList items={a.strengths} tone="good" />
        </div>
        <div className="space-y-2">
          <SubTitle>Vícios a corrigir</SubTitle>
          <BulletList items={a.habits} tone="warn" />
        </div>
      </div>

      <div className="space-y-2">
        <SubTitle>Onde perdeu pontos</SubTitle>
        <ol className="space-y-3">
          {a.moments.map((m, i) => (
            <li key={i} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-medium ${KIND_STYLE[m.kind] ?? 'border-slate-200 bg-slate-50 text-slate-700'}`}>
                {m.kind}
              </span>
              <blockquote className="border-l-2 border-slate-300 pl-3 text-sm italic text-slate-600">“{m.quote}”</blockquote>
              <p className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">Por que pesa: </span>
                {m.problem}
              </p>
              <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-950">
                <span className="mb-1 block text-xs font-semibold text-emerald-800">Como dizer</span>
                {m.better}
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="space-y-2">
        <SubTitle>Antes da próxima entrevista</SubTitle>
        <BulletList items={a.nextSteps} />
      </div>

      {a.topics && a.topics.length > 0 && (
        <div className="space-y-2">
          <SubTitle>O que perguntaram</SubTitle>
          <CoverageSummary coverage={interview.coverage} newCards={a.newCards.length} what="temas" />
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {a.topics.map((t, i) => (
              <li key={i} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-start sm:gap-3">
                <span className={`w-16 shrink-0 rounded border px-1.5 py-0.5 text-center text-[11px] font-medium ${PERFORMANCE[t.performance].className}`}>
                  {PERFORMANCE[t.performance].label}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-900">{t.topic}</span>
                  <CoverageNote coverage={interview.coverage[i]} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2">
        <SubTitle>O que esta entrevista trouxe de novo para o treino</SubTitle>
        <CreatedCards cards={a.newCards} track={INTERVIEW_TRACK} empty="Nenhum conceito novo para estudar nesta entrevista." />
        {a.newCards.length > 0 && (
          <p className="text-xs text-slate-500">O botão estuda a trilha de entrevistas inteira, com os cards de todas elas.</p>
        )}
      </div>
    </div>
  );
};
