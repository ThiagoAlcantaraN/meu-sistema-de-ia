import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { ragApi, type StoredAskRun } from '../../api/ragApi';
import { EXAMPLE_QUESTIONS } from '../../data/exampleQuestions';
import { RECORDED_ANSWER } from '../../data/recordedAnswer';
import { replayable, storyFrom, type ReplayStory } from '../../engine/answerReplay';
import { answerTimes, type AnswerTimes } from '../../engine/liveAsk';
import { AnswerReplay } from './AnswerReplay';
import { dateTime } from './askRunLabels';
import { StageSection } from './StageSection';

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
data: {"type":"text","text":"Você precisa do CRLV-e "}
data: {"type":"text","text":"e do laudo cautelar [Fonte 1]."}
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

/** A primeira pergunta de exemplo do Entendimento: a única que passa por todas as etapas até a resposta. */
const EXAMPLE = EXAMPLE_QUESTIONS[0];

/** Etapa 6: a resposta aparece enquanto o modelo escreve, e só vale depois de conferida. */
export const StreamingStage: React.FC<{ ready: boolean }> = ({ ready }) => {
  const [runs, setRuns] = useState<StoredAskRun[]>([]);
  /** null enquanto procuro a última execução, para a cena não começar com uma e trocar para outra. */
  const [story, setStory] = useState<ReplayStory | null>(null);

  useEffect(() => {
    if (!ready) {
      setStory(RECORDED_ANSWER);
      return;
    }
    ragApi.askRuns().then(setRuns).catch(() => undefined);
    ragApi
      .askRunsOf(EXAMPLE.question, EXAMPLE.profile)
      .then(async (list) => {
        const run = list.find(replayable);
        return run ? storyFrom(run, await ragApi.query(run.queryId!)) : null;
      })
      .catch(() => null)
      .then((found) => setStory(found ?? RECORDED_ANSWER));
  }, [ready]);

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
              <p className="mt-1 text-2xs leading-relaxed text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </StageSection>

      <StageSection
        step="6.2"
        title="Veja acontecer"
        description="É a pergunta de exemplo do Entendimento, a mesma que passou pela busca híbrida e pelo reranking. Repare que a resposta sai do trecho que ficou em 1º lugar."
      >
        {story && (
          <>
            <AnswerReplay history={EXAMPLE.history ?? []} question={EXAMPLE.question} story={story} />
            <p className="mt-3 text-xs leading-relaxed text-slate-700">
              {story.times && (
                <>
                  Na pergunta gravada, a primeira palavra apareceu em <strong className="font-semibold text-slate-900">{seconds(story.times.firstMs)}</strong>. Sem
                  streaming, a tela ficaria parada até a conferência terminar, em{' '}
                  <strong className="font-semibold text-slate-900">{seconds(story.times.totalMs)}</strong>.{' '}
                </>
              )}
              A cena repete essa pergunta, de {dateTime(story.createdAt)}, em outro ritmo, sem chamar o modelo de novo.
            </p>
          </>
        )}
      </StageSection>

      <StageSection
        step="6.3"
        title="Quanto a espera diminuiu"
        description="As últimas perguntas de verdade, do Entendimento, do chat ou da TAI. As que saíram do cache não aparecem: elas já chegam prontas e conferidas."
      >
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-2xs text-slate-600">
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
              <li key={run.id} className="grid items-center gap-x-3 gap-y-0.5 sm:grid-cols-[minmax(0,17rem)_1fr_17rem]">
                <span className="truncate text-2xs text-slate-800" title={`${dateTime(run.createdAt)} · ${run.question}`}>
                  {run.question}
                </span>
                <TimeBar times={t} scale={scale} />
                <span className="text-2xs tabular-nums text-slate-600">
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
            className="inline-flex shrink-0 items-center gap-1 text-2xs text-slate-600 hover:text-slate-900"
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
          <summary className="cursor-pointer text-2xs text-slate-600 hover:text-slate-900">Ver o que passa pela conexão</summary>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-2xs leading-relaxed text-slate-100">{EVENTS}</pre>
        </details>
      </StageSection>
    </div>
  );
};
