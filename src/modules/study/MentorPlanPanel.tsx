import React, { useEffect, useState } from 'react';
import { Compass, GraduationCap, Loader2, RefreshCw } from 'lucide-react';
import { useStudy } from './StudyAccess';
import { BulletList, Loading, Panel, SubTitle, primaryButton, secondaryButton, useStudyErrors } from './mentorUi';
import { studyApi, type MentorPlan } from './studyApi';

/** O plano da semana: o mentor junta desempenho, vagas e entrevistas e diz por onde ir. */
export const MentorPlanPanel: React.FC<{ trackTopics: Map<string, string> }> = ({ trackTopics }) => {
  const { openSession } = useStudy();
  const toMessage = useStudyErrors();
  const [data, setData] = useState<{ plan: MentorPlan; generatedAt: string } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    studyApi
      .plan()
      .then(setData)
      .catch((err) => {
        setError(toMessage(err));
        setData(null);
      });
  }, [toMessage]);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      setData(await studyApi.buildPlan());
    } catch (err) {
      setError(toMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const generatedLabel = data
    ? new Date(data.generatedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
    : '';

  return (
    <Panel
      title="Plano do mentor"
      subtitle={
        data
          ? `Gerado em ${generatedLabel}. Atualize depois de estudar, de adicionar uma vaga ou de analisar uma entrevista.`
          : 'O mentor cruza seu desempenho nas trilhas, as lacunas das vagas e o que apareceu nas entrevistas, e monta a semana.'
      }
      actions={
        data !== undefined && (
          <button type="button" onClick={() => void generate()} disabled={busy} className={data ? secondaryButton : primaryButton}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : data ? <RefreshCw className="h-4 w-4" /> : <Compass className="h-4 w-4" />}
            {busy ? 'Montando o plano…' : data ? 'Atualizar plano' : 'Gerar plano'}
          </button>
        )
      }
    >
      {error && <p className="mb-3 text-sm text-rose-700">{error}</p>}
      {data === undefined && <Loading />}
      {data === null && !busy && (
        <p className="text-sm text-slate-600">
          Para um plano melhor, preencha <strong>Meu perfil</strong> e adicione as vagas e entrevistas antes de gerar.
        </p>
      )}
      {data && (
        <div className="space-y-6" aria-busy={busy}>
          <p className="text-base font-medium text-slate-900">{data.plan.headline}</p>

          <div className="space-y-2">
            <SubTitle>Prioridades</SubTitle>
            <ol className="space-y-2">
              {data.plan.priorities.map((p, i) => (
                <li key={i} className="flex gap-3 rounded-lg border border-slate-200 p-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-semibold text-white">{i + 1}</span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-sm font-semibold text-slate-900">{p.title}</div>
                    <p className="text-xs text-slate-600">{p.why}</p>
                    <p className="text-sm text-slate-800">{p.action}</p>
                    {p.track && (
                      <button
                        type="button"
                        onClick={() => openSession(p.track)}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                      >
                        <GraduationCap className="h-3.5 w-3.5" />
                        Estudar {trackTopics.get(p.track) ?? 'a trilha'}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              <SubTitle>A semana</SubTitle>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {data.plan.week.map((d, i) => (
                  <li key={i} className="grid grid-cols-[72px_1fr] gap-2 px-3 py-2 text-sm">
                    <span className="font-medium text-slate-900">{d.day}</span>
                    <span className="text-slate-700">{d.task}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <SubTitle>Treine em voz alta</SubTitle>
              <BulletList items={data.plan.habits} tone="warn" />
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
};
