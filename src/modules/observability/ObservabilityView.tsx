import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, ExternalLink, Eye, RefreshCw, Server, Users } from 'lucide-react';
import { telemetryStatus } from '../../shared/telemetry/telemetry';
import { Loading, Panel, useStudyErrors } from '../study/mentorUi';
import { ViewsChart } from './ViewsChart';
import { VisitsPanel } from './VisitsPanel';
import { SCREEN_LABELS } from './screenLabels';
import { loadObservability, type ObservabilityMetrics, type ObservabilityReport, type Period } from './observabilityApi';

const PERIODS: Period[] = [7, 30];

const int = (value: number) => value.toLocaleString('pt-BR');
const decimal = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const duration = (ms: number) => (ms >= 1000 ? `${decimal(ms / 1000)} s` : `${Math.round(ms)} ms`);
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

const BUTTON =
  'inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600';

/** Uso e saúde do site. Só aparece com a área privada desbloqueada, como Estudos. */
export const ObservabilityView: React.FC = () => {
  const toMessage = useStudyErrors();
  const [days, setDays] = useState<Period>(7);
  const [includeMine, setIncludeMine] = useState(false);
  const [report, setReport] = useState<ObservabilityReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    loadObservability(days, includeMine)
      .then((r) => alive && setReport(r))
      .catch((err) => {
        if (!alive) return;
        setReport(null);
        setError(toMessage(err));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [days, includeMine, attempt, toMessage]);

  return (
    <div className="space-y-6" data-clarity-mask="true">
      <header className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Observabilidade</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Como os visitantes usam o site e onde ele falha. Os números vêm do Azure Application Insights; as gravações e os
            mapas de calor ficam no Microsoft Clarity. Minhas telas privadas nunca entram na conta.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <label className={`${BUTTON} cursor-pointer`} title="Meus são os navegadores em que já entrei com a senha da área de estudo.">
            <input type="checkbox" checked={includeMine} onChange={(e) => setIncludeMine(e.target.checked)} className="accent-slate-900" />
            Contar os meus acessos
          </label>
          <div role="group" aria-label="Período" className="flex rounded-md border border-slate-200 bg-white p-0.5">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={days === p}
                onClick={() => setDays(p)}
                className={`rounded px-2.5 py-1 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  days === p ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p} dias
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setAttempt((a) => a + 1)}
            disabled={loading}
            aria-label="Atualizar"
            className={`${BUTTON} disabled:opacity-50`}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {report || error ? <Tools missing={report?.missing ?? null} failed={error !== null} /> : <Loading />}
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
      {report?.metrics && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <Metrics metrics={report.metrics} />
        </div>
      )}
    </div>
  );
};

/** Situação de cada ferramenta e o que falta para ela funcionar. */
const Tools: React.FC<{ missing: ObservabilityReport['missing']; failed: boolean }> = ({ missing, failed }) => {
  const { clarityProjectId, appInsights } = telemetryStatus;
  const pending: string[] = [];
  if (!appInsights) pending.push('Envio: cadastrar VITE_APPINSIGHTS_CONNECTION_STRING nas Variables do GitHub e publicar de novo.');
  if (missing === 'app-id') pending.push('Leitura: cadastrar APPINSIGHTS_APP_ID nas App Settings do Azure.');
  if (missing)
    pending.push(
      'Leitura: ligar a identidade gerenciada do App Service com o papel Monitoring Reader. Ela só existe no Azure; no meu computador esta tela não lê os dados.'
    );

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <ToolCard
        name="Azure Application Insights"
        purpose="Visitas, chamadas à API e erros"
        ready={!failed && pending.length === 0}
        pending={pending}
        href="https://portal.azure.com/#browse/microsoft.insights%2Fcomponents"
        linkLabel="Abrir no Azure"
      />
      <ToolCard
        name="Microsoft Clarity"
        purpose="Gravações de sessão e mapas de calor"
        ready={clarityProjectId !== null}
        pending={clarityProjectId ? [] : ['Cadastrar VITE_CLARITY_PROJECT_ID nas Variables do GitHub e publicar de novo.']}
        href={clarityProjectId ? `https://clarity.microsoft.com/projects/view/${clarityProjectId}/dashboard` : 'https://clarity.microsoft.com/projects'}
        linkLabel="Abrir no Clarity"
      />
    </div>
  );
};

const ToolCard: React.FC<{ name: string; purpose: string; ready: boolean; pending: string[]; href: string; linkLabel: string }> = ({
  name,
  purpose,
  ready,
  pending,
  href,
  linkLabel,
}) => (
  <section className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">{name}</h2>
        <p className="mt-0.5 text-xs text-slate-500">{purpose}</p>
      </div>
      <a href={href} target="_blank" rel="noreferrer" className={BUTTON}>
        {linkLabel}
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    </div>
    {ready && (
      <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Configurado
      </p>
    )}
    {pending.length > 0 && (
      <div className="mt-3 text-xs text-slate-600">
        <p className="flex items-center gap-1.5 font-medium text-amber-700">
          <CircleDashed className="h-4 w-4" aria-hidden="true" /> Falta configurar
        </p>
        <ul className="mt-1.5 list-disc space-y-1 break-words pl-5">
          {pending.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      </div>
    )}
  </section>
);

const Metrics: React.FC<{ metrics: ObservabilityMetrics }> = ({ metrics }) => {
  const { totals } = metrics;
  const period = `Últimos ${metrics.days.length} dias`;
  return (
    <>
      <section aria-label="Resumo" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={Users} label="Visitantes" value={int(totals.users)} note={`${int(totals.sessions)} ${totals.sessions === 1 ? 'sessão' : 'sessões'}`} />
        <Tile icon={Eye} label="Telas vistas" value={int(totals.views)} note={period} />
        <Tile
          icon={Server}
          label="Chamadas com falha"
          value={totals.calls ? `${decimal((totals.failedCalls / totals.calls) * 100)}%` : '—'}
          note={`${int(totals.failedCalls)} de ${int(totals.calls)}`}
        />
        <Tile icon={AlertTriangle} label="Erros no navegador" value={int(totals.errors)} note={period} />
      </section>

      <VisitsPanel visits={metrics.visits} places={metrics.places} />

      <Panel title="Telas vistas por dia" subtitle="Horário de Brasília">
        <ViewsChart days={metrics.days} />
      </Panel>

      <Panel title="Telas mais vistas">
        <Table
          empty="Nenhuma visita no período."
          head={['Tela', 'Vistas', 'Visitantes']}
          rows={metrics.screens.map((s) => [SCREEN_LABELS[s.name] ?? s.name, int(s.views), int(s.users)])}
        />
      </Panel>

      <Panel
        title="Chamadas à API"
        subtitle="Tempo medido no navegador do visitante, com a rede incluída. p95: 95% das chamadas levaram até esse tempo."
      >
        <Table
          empty="Nenhuma chamada no período."
          mono
          head={['Rota', 'Chamadas', 'Falhas', 'Média', 'p95']}
          rows={metrics.calls.map((c) => [c.name, int(c.count), int(c.failed), duration(c.avgMs), duration(c.p95Ms)])}
        />
      </Panel>

      <Panel title="Erros no navegador">
        <Table
          empty="Nenhum erro no período."
          mono
          head={['Mensagem', 'Vezes', 'Último']}
          rows={metrics.errors.map((e) => [e.message, int(e.count), dateTime(e.lastAt)])}
        />
      </Panel>
    </>
  );
};

const Tile: React.FC<{ icon: typeof Users; label: string; value: string; note: string }> = ({ icon: Icon, label, value, note }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex items-center gap-1.5 text-xs text-slate-500">
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {label}
    </div>
    <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
    <div className="mt-0.5 text-2xs text-slate-500">{note}</div>
  </div>
);

/** Primeira coluna em texto; as demais são números, à direita. */
const Table: React.FC<{ head: string[]; rows: string[][]; empty: string; mono?: boolean }> = ({ head, rows, empty, mono }) =>
  rows.length === 0 ? (
    <p className="text-xs text-slate-500">{empty}</p>
  ) : (
    <div className="relative overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-slate-500">
          <tr className="border-b border-slate-200">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`py-2 font-medium ${i ? 'pl-4 text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) => (
                <td
                  key={head[i]}
                  className={`py-2.5 ${
                    i
                      ? 'whitespace-nowrap pl-4 text-right tabular-nums text-slate-700'
                      : `min-w-40 break-words font-medium text-slate-900 ${mono ? 'font-mono text-2xs' : ''}`
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
