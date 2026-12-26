import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { MarkdownRenderer } from '../../../../shared/components/MarkdownRenderer';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile } from '../../../../shared/types/domain';
import { isVerified, ragApi, type AskResult, type StoredAskRun } from '../../api/ragApi';
import { answerTimes, LIVE_START, type AnswerTimes, type LiveAsk } from '../../engine/liveAsk';
import { AnswerFeedback } from '../AnswerFeedback';
import { LiveAnswer, VerifiedBadge } from '../LiveAnswer';
import { dateTime } from './askRunLabels';
import { StageSection } from './StageSection';

const EXAMPLES: { label: string; question: string; profile: AccessProfile }[] = [
  { label: 'Resposta curta', question: 'Por quanto tempo a Idempotency-Key fica guardada?', profile: 'Engenharia' },
  {
    label: 'Resposta longa',
    question: 'Explique, passo a passo, as regras de chunking e de metadados que a política exige e por que cada uma importa.',
    profile: 'Diretoria & Segurança',
  },
];

const STEPS = [
  {
    title: '1. O modelo escreve aos poucos',
    text: 'O Claude gera a resposta em pedaços de poucas palavras. Sem streaming, o servidor espera o último pedaço para mandar tudo de uma vez.',
  },
  {
    title: '2. O servidor repassa na hora',
    text: 'A resposta HTTP fica aberta (Server-Sent Events) e cada pedaço sai assim que chega. Antes do texto, vão os avisos de cada passo: entendendo, buscando, escrevendo.',
  },
  {
    title: '3. A tela junta os pedaços',
    text: 'O texto cresce na tela com o aviso de rascunho, porque a conferência das fontes só pode começar quando ele termina.',
  },
  {
    title: '4. A conferência decide',
    text: 'Aprovado, o rascunho vira a resposta. Reprovado, ele sai da tela: ou vem uma segunda versão do modelo maior, ou um aviso.',
  },
];

const EVENTS = `POST /api/rag/ask
Accept: text/event-stream

data: {"type":"node","node":"buscar"}
data: {"type":"node","node":"responder"}
data: {"type":"text","text":"A chave fica "}
data: {"type":"text","text":"guardada por 24 horas [Fonte 1]."}
data: {"type":"node","node":"verificar"}
data: {"type":"done","result":{ ...resposta conferida, fontes e tempos }}

Se a conferência reprova o modelo menor, chega antes um
data: {"type":"reset"}   e a tela apaga o rascunho.`;

const seconds = (ms: number) => `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

/** Os três trechos da espera. `scale` deixa várias perguntas na mesma régua. */
const TimeBar: React.FC<{ times: AnswerTimes; scale: number }> = ({ times, scale }) => {
  const width = (ms: number) => `${(ms / scale) * 100}%`;
  return (
    <span className="flex h-4 w-full overflow-hidden rounded bg-slate-100" aria-hidden="true">
      <span className="bg-slate-400" style={{ width: width(times.firstMs) }} />
      <span className="border-l border-white bg-blue-600" style={{ width: width(times.writtenMs - times.firstMs) }} />
      <span className="border-l border-white bg-amber-400" style={{ width: width(times.totalMs - times.writtenMs) }} />
    </span>
  );
};

interface StreamingStageProps {
  ready: boolean;
  claudeReady: boolean;
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
  onUsage: () => void;
}

/** Etapa 6: a resposta aparece enquanto o modelo escreve, e só vale depois de conferida. */
export const StreamingStage: React.FC<StreamingStageProps> = ({ ready, claudeReady, userProfile, onChangeUserProfile, onUsage }) => {
  const [question, setQuestion] = useState('');
  const [live, setLive] = useState<LiveAsk | null>(null);
  const [result, setResult] = useState<AskResult | null>(null);
  const [runs, setRuns] = useState<StoredAskRun[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => ragApi.askRuns().then(setRuns).catch(() => undefined), []);
  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  const ask = async (text: string, profile: AccessProfile) => {
    if (!text.trim()) return;
    setQuestion(text);
    setError(null);
    setResult(null);
    setLive(LIVE_START);
    try {
      // Do cache a resposta vem pronta, sem nada para transmitir: aqui o modelo sempre escreve.
      setResult(await ragApi.ask({ question: text, accessProfile: profile, source: 'respostas', useCache: false }, setLive));
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLive(null);
      onUsage();
    }
  };

  const disabled = !ready || !claudeReady || live !== null;
  const times = result?.route ? answerTimes(result.route.steps, result.timingsMs.total) : null;
  const measured = runs.flatMap((run) => {
    const t = answerTimes(run.steps, run.totalMs);
    return t ? [{ run, times: t }] : [];
  });
  const scale = Math.max(1, ...measured.map((m) => m.times.totalMs));

  return (
    <div className="space-y-5">
      <StageSection
        step="6.1"
        title="A resposta aparece enquanto é escrita"
        description="Isso se chama streaming. O modelo não termina mais rápido: quem perguntou é que começa a ler antes, em vez de olhar para uma tela parada."
      >
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.title} className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs font-semibold text-slate-900">{s.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </StageSection>

      <StageSection step="6.2" title="Veja acontecer" description="Faça uma pergunta e acompanhe o texto chegar. O chat e a TAI respondem do mesmo jeito.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question, userProfile);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            placeholder="Faça uma pergunta sobre os documentos marcados para consulta…"
            aria-label="Pergunta"
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <select
            value={userProfile}
            onChange={(e) => onChangeUserProfile(e.target.value as AccessProfile)}
            aria-label="Perfil de acesso"
            className="rounded-md border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {ACCESS_PROFILES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={disabled || !question.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            Perguntar
          </button>
        </form>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
          Exemplos:
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              disabled={disabled}
              title={ex.question}
              onClick={() => {
                onChangeUserProfile(ex.profile);
                void ask(ex.question, ex.profile);
              }}
              className="rounded-full border border-slate-300 px-2.5 py-0.5 text-slate-700 hover:border-blue-300 hover:bg-blue-50 disabled:opacity-40"
            >
              {ex.label}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
            {error}
          </p>
        )}

        {(live || result) && (
          <div className="mt-4 rounded-lg border border-slate-200 p-4 text-sm text-slate-800">
            {live ? (
              <LiveAnswer live={live} />
            ) : (
              result && (
                <>
                  <MarkdownRenderer markdown={result.answer} />
                  {isVerified(result) && <VerifiedBadge />}
                  {result.route?.runId && <AnswerFeedback runId={result.route.runId} />}
                </>
              )
            )}
          </div>
        )}
        {times && (
          <p className="mt-3 text-xs leading-relaxed text-slate-700">
            A primeira palavra apareceu em <strong className="font-semibold text-slate-900">{seconds(times.firstMs)}</strong>. Sem streaming, a tela ficaria
            parada até a conferência terminar, em <strong className="font-semibold text-slate-900">{seconds(times.totalMs)}</strong>.
          </p>
        )}
      </StageSection>

      <StageSection
        step="6.3"
        title="Quanto a espera diminuiu"
        description="As últimas perguntas de verdade, desta tela, do chat ou da TAI. As que saíram do cache não aparecem: elas já chegam prontas e conferidas."
      >
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" /> esperando a primeira palavra
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" /> texto aparecendo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> conferindo com as fontes
          </span>
        </div>
        {measured.length === 0 ? (
          <p className="mt-3 text-xs text-slate-600">Nenhuma resposta transmitida ainda.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {measured.map(({ run, times: t }) => (
              <li key={run.id} className="grid items-center gap-x-3 gap-y-0.5 sm:grid-cols-[minmax(0,16rem)_1fr_14rem]">
                <span className="truncate text-[11px] text-slate-800" title={`${dateTime(run.createdAt)} · ${run.question}`}>
                  {run.question}
                </span>
                <TimeBar times={t} scale={scale} />
                <span className="text-[11px] tabular-nums text-slate-600">
                  1ª palavra em {seconds(t.firstMs)}, pronta em {seconds(t.totalMs)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </StageSection>

      <StageSection
        step="6.4"
        title="A escolha: mostrar antes de conferir"
        description="Streaming e verificação de fidelidade puxam para lados opostos, e eu tive de decidir."
        aside={
          <a
            href="https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main/server/http/eventStream.ts"
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900"
          >
            server/http/eventStream.ts <ExternalLink className="h-3 w-3" />
          </a>
        }
      >
        <dl className="grid gap-x-6 gap-y-3 text-xs leading-relaxed sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-slate-900">O que escolhi</dt>
            <dd className="text-slate-600">
              Mostrar o texto como rascunho e retirá-lo se a conferência reprovar. O risco é alguém ler por alguns segundos uma frase que depois some.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">Quando eu faria diferente</dt>
            <dd className="text-slate-600">
              Se uma frase errada lida por segundos já causasse dano, como em saúde ou crédito, eu transmitiria só os passos e mostraria o texto depois de conferido.
            </dd>
          </div>
        </dl>
        <details className="mt-4">
          <summary className="cursor-pointer text-[11px] text-slate-600 hover:text-slate-900">Ver o que passa pela conexão</summary>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">{EVENTS}</pre>
        </details>
      </StageSection>
    </div>
  );
};
