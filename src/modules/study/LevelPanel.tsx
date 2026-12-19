import React, { useEffect, useState } from 'react';
import { ArrowUp, Gauge } from 'lucide-react';
import { useStudy } from './StudyAccess';
import { BulletList, Loading, Panel, primaryButton, secondaryButton, useStudyErrors } from './mentorUi';
import { studyApi, type AreaLevel, type Level, type LevelReport, type LevelStanding, type ShownLevel } from './studyApi';

const ORDER: Level[] = ['iniciante', 'junior', 'pleno', 'senior', 'especialista'];
/** Um tom só, do claro ao escuro: é uma escada, não categorias. */
const TONE: Record<Level, string> = {
  iniciante: 'border-slate-300 bg-slate-50 text-slate-700',
  junior: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  pleno: 'border-emerald-300 bg-emerald-100 text-emerald-900',
  senior: 'border-emerald-600 bg-emerald-600 text-white',
  especialista: 'border-emerald-900 bg-emerald-900 text-white',
};

export const LevelBadge: React.FC<{ level: Level; label: string }> = ({ level, label }) => (
  <span className={`inline-block shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${TONE[level]}`}>{label}</span>
);

/** O nível que uma resposta mostrou, por quê, e o que diria para soar um nível acima. */
export const ShownLevelNote: React.FC<{ shown: ShownLevel }> = ({ shown }) => (
  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-700">
    <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
      Nível que esta resposta mostra
      <LevelBadge level={shown.level} label={shown.label} />
    </p>
    {shown.reason && <p>{shown.reason}</p>}
    {shown.nextStep && (
      <p className="flex gap-1.5">
        <ArrowUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>
          <span className="font-medium text-slate-900">Para subir:</span> {shown.nextStep}
        </span>
      </p>
    )}
  </div>
);

/** O que mudou no nível da área depois de uma resposta. */
export const LevelChange: React.FC<{ areaLabel: string; before: LevelStanding | null; after: LevelStanding }> = ({ areaLabel, before, after }) => {
  const step = before ? ORDER.indexOf(after.level) - ORDER.indexOf(before.level) : 0;
  const text = !before
    ? `Primeira medida em ${areaLabel}`
    : step > 0
      ? `Você subiu de ${before.label} para ${after.label} em ${areaLabel}`
      : step < 0
        ? `Você voltou de ${before.label} para ${after.label} em ${areaLabel}`
        : areaLabel;
  return (
    <div className={`space-y-2 rounded-xl border px-4 py-3 ${step > 0 ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-900">{text}</span>
        <LevelBadge level={after.level} label={after.label} />
      </div>
      <p className="text-xs tabular-nums text-slate-600">
        {after.score} pontos{before ? ` (antes, ${before.score})` : ''}
        {after.next ? `. ${missingLabel(after.next)}.` : '.'}
      </p>
    </div>
  );
};

const missingLabel = (next: NonNullable<LevelStanding['next']>) =>
  `${next.missing === 1 ? 'Falta 1 ponto' : `Faltam ${next.missing} pontos`} para ${next.label}`;

/** A régua de 0 a 100 com onde cada nível começa e onde eu estou. */
const LevelScale: React.FC<{ report: LevelReport; standing: LevelStanding }> = ({ report, standing }) => (
  <div>
    <div
      className="relative flex h-3 gap-0.5"
      role="img"
      aria-label={`${standing.label}, ${standing.score} de 100 pontos`}
    >
      {report.scale.map((s, i) => {
        const to = report.scale[i + 1]?.from ?? 100;
        const filled = Math.max(0, Math.min(1, (standing.score - s.from) / (to - s.from)));
        return (
          <span key={s.level} className="h-full overflow-hidden rounded-sm bg-slate-100" style={{ flexGrow: to - s.from, flexBasis: 0 }}>
            <span className="block h-full bg-emerald-600" style={{ width: `${filled * 100}%` }} />
          </span>
        );
      })}
    </div>
    <div className="mt-1.5 flex gap-0.5" aria-hidden="true">
      {report.scale.map((s, i) => (
        <span
          key={s.level}
          className={`min-w-0 truncate text-[11px] ${s.level === standing.level ? 'font-semibold text-slate-900' : 'text-slate-500'}`}
          style={{ flexGrow: (report.scale[i + 1]?.from ?? 100) - s.from, flexBasis: 0 }}
        >
          <span className="hidden sm:inline">{s.label}</span>
          <span className="sm:hidden">{s.label.slice(0, 3)}.</span>
        </span>
      ))}
    </div>
  </div>
);

/** Meu nível geral e por área, com o caminho para o próximo. */
export const LevelPanel: React.FC = () => {
  const { openPlacement, revision } = useStudy();
  const toMessage = useStudyErrors();
  const [report, setReport] = useState<LevelReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    studyApi
      .level()
      .then((r) => alive && setReport(r))
      .catch((err) => alive && setError(toMessage(err)));
    return () => {
      alive = false;
    };
  }, [revision, toMessage]);

  return (
    <Panel
      title="Meu nível"
      subtitle="Medido pela profundidade das minhas respostas, pela dificuldade das perguntas e pela velocidade."
      actions={
        report && (
          <button type="button" onClick={openPlacement} className={report.placementDone ? secondaryButton : primaryButton}>
            <Gauge className="h-4 w-4" />
            {report.placementDone ? 'Refazer o nivelamento' : 'Fazer o teste de nivelamento'}
          </button>
        )
      }
    >
      {error && <p className="text-sm text-rose-700">{error}</p>}
      {!report && !error && <Loading />}
      {report && <LevelSummary report={report} />}
    </Panel>
  );
};

export const LevelSummary: React.FC<{ report: LevelReport }> = ({ report }) => {
  const { overall } = report;
  const measured = report.areas.some((a) => a.standing);
  return (
    <div className="space-y-5">
      {overall ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-3xl font-semibold tracking-tight text-slate-900">{overall.label}</span>
            <span className="text-sm tabular-nums text-slate-600">
              {overall.score} pontos{overall.next ? `. ${missingLabel(overall.next)}.` : '.'}
            </span>
          </div>
          <LevelScale report={report} standing={overall} />
          {report.measuredCore < report.totalCore && (
            <p className="text-xs text-slate-600">
              Resultado parcial: {report.measuredCore} de {report.totalCore} áreas técnicas medidas.
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-slate-700">
          {measured
            ? `O nível geral aparece com pelo menos ${report.minCore} áreas técnicas medidas. Por enquanto, ${report.measuredCore === 1 ? 'há 1' : `há ${report.measuredCore}`}.`
            : 'Ainda não sei o seu nível. O teste passa pelas 6 áreas técnicas e termina com uma pergunta de experiência: são 13 perguntas, e dá para terminar antes. Se preferir, é só estudar: cada conceito avaliado também conta.'}
        </p>
      )}

      {measured && (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {report.areas.map((a) => (
            <AreaRow key={a.area} area={a} />
          ))}
        </ul>
      )}

      <details className="text-xs text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-700">Como o nível é calculado</summary>
        <div className="mt-2">
          <BulletList
            items={[
              'A resposta aberta vale 75%. Júnior diz o que é; pleno explica como funciona e aplica ao caso; sênior decide com trade-offs e trata o que quebra em produção; especialista traz o que não é óbvio e muda a decisão.',
              'As perguntas rápidas valem 25%, e acertar uma pergunta difícil vale mais. A dificuldade acompanha o meu nível em cada área.',
              'A velocidade soma ou tira até 5 pontos. Conta o tempo até escolher e até começar a escrever, não o tempo digitando.',
              'Cada área usa as últimas 8 respostas, com as mais recentes pesando mais. O nível geral é a média das áreas técnicas; produto e entrevista aparecem à parte.',
              'No treino de perguntas de vaga, só a primeira tentativa conta, e só se eu não abrir o roteiro antes.',
            ]}
          />
        </div>
      </details>
    </div>
  );
};

const AreaRow: React.FC<{ area: AreaLevel }> = ({ area }) => (
  <li className="space-y-1 px-3 py-2.5">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="text-sm font-medium text-slate-900">
        {area.label}
        {!area.core && <span className="font-normal text-slate-500"> · fora do nível geral</span>}
      </span>
      {area.standing ? (
        <span className="flex items-center gap-2 text-xs tabular-nums text-slate-600">
          {area.standing.score} pontos
          <LevelBadge level={area.standing.level} label={area.standing.label} />
        </span>
      ) : (
        <span className="text-xs text-slate-500">Não medida</span>
      )}
    </div>
    {area.standing && (
      <p className="text-xs text-slate-600">
        {area.answers} {area.answers === 1 ? 'resposta' : 'respostas'}
        {area.provisional ? ', ainda uma estimativa' : ''}
        {area.nextStep && (
          <>
            . <span className="font-medium text-slate-800">Para subir:</span> {area.nextStep}
          </>
        )}
      </p>
    )}
  </li>
);
