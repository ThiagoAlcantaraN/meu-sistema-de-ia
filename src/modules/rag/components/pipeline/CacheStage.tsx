import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, Minus, Play, X } from 'lucide-react';
import type { CacheEntry } from '../../../../shared/types/pipelineQueue';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile } from '../../../../shared/types/domain';
import { ragApi, type CacheInfo, type StoredAskRun } from '../../api/ragApi';
import { EXAMPLE_PROFILE, SAME_QUESTION } from '../../data/exampleQuestions';
import { LIVE_START, type LiveAsk } from '../../engine/liveAsk';
import { LiveAnswer } from '../LiveAnswer';
import { AnswerCachePanel } from './AnswerCachePanel';
import { dateTime } from './askRunLabels';
import { StageSection } from './StageSection';

const MIN_SIMILARITY = 0.6;

const decimal = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const seconds = (ms: number) => `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;

type Rung = { title: string; result: 'yes' | 'no' | 'skipped'; text: string };

/** Os três degraus que a pergunta subiu, a partir do que o servidor gravou. */
function rungs(c: CacheInfo): Rung[] {
  const skipped = (title: string): Rung => ({ title, result: 'skipped', text: 'Não precisou.' });
  const [exact, near, judge] = ['1. O texto é igual?', '2. Há uma parecida?', '3. O Haiku confirma que é a mesma?'];
  if (c.kind === 'exact') return [{ title: exact, result: 'yes', text: 'Igual a uma já respondida. Sem embedding e sem modelo.' }, skipped(near), skipped(judge)];
  const similar = c.similarity !== undefined && c.similarity >= MIN_SIMILARITY;
  return [
    { title: exact, result: 'no', text: 'Ninguém perguntou com este texto.' },
    {
      title: near,
      result: similar ? 'yes' : 'no',
      text: c.similarity === undefined ? 'Nada guardado para este perfil.' : `“${c.matchedQuestion}”, similaridade ${decimal(c.similarity)} (mínimo ${decimal(MIN_SIMILARITY)}).`,
    },
    similar ? { title: judge, result: c.status === 'hit' ? 'yes' : 'no', text: c.reason ?? '' } : skipped(judge),
  ];
}

const ICON = { yes: Check, no: X, skipped: Minus } as const;
const TONE = { yes: 'border-emerald-300 bg-emerald-50 text-emerald-800', no: 'border-slate-300 bg-white text-slate-700', skipped: 'border-dashed border-slate-300 bg-white text-slate-500' } as const;
const ANSWER = { yes: 'Sim', no: 'Não', skipped: 'Pulou' } as const;

interface CacheStageProps {
  ready: boolean;
  claudeReady: boolean;
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
  onUsage: () => void;
  onOpenQueue: () => void;
}

/** Depois do Entendimento: esta pergunta já tem resposta? */
export const CacheStage: React.FC<CacheStageProps> = ({ ready, claudeReady, userProfile, onChangeUserProfile, onUsage, onOpenQueue }) => {
  const [runs, setRuns] = useState<StoredAskRun[]>([]);
  const [entries, setEntries] = useState<CacheEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [live, setLive] = useState<LiveAsk | null>(null);
  const busy = live !== null;
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, stored] = await Promise.all([ragApi.askRuns(), ragApi.cacheEntries()]);
    setRuns(list.filter((r) => r.cache && r.cache.status !== 'off'));
    setEntries(stored);
  }, []);
  useEffect(() => {
    if (ready) load().catch((e: Error) => setError(e.message));
  }, [ready, load]);

  const ask = async (text: string, profile: AccessProfile) => {
    if (!text.trim()) return;
    setQuestion(text);
    setLive(LIVE_START);
    setError(null);
    try {
      const result = await ragApi.ask({ question: text, accessProfile: profile, source: 'entendimento' }, setLive);
      await load();
      setSelectedId(result.route?.runId ?? null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLive(null);
      onUsage();
    }
  };

  const run = runs.find((r) => r.id === selectedId) ?? runs[0] ?? null;
  const cache = run?.cache ?? null;
  const disabled = !ready || !claudeReady || busy;

  return (
    <div className="space-y-5">
      <StageSection
        step="Cache"
        title="Esta pergunta já tem resposta?"
        description="Faça a mesma pergunta duas vezes, ou com outras palavras, e veja em que degrau ela para. Achou: a resposta sai daqui. Não achou: vai para a fila de perguntas."
      >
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
            {busy ? 'Perguntando…' : 'Perguntar'}
          </button>
        </form>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
          A mesma pergunta de dois jeitos:
          {SAME_QUESTION.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={disabled}
              onClick={() => {
                onChangeUserProfile(EXAMPLE_PROFILE);
                void ask(ex, EXAMPLE_PROFILE);
              }}
              className="rounded-full border border-slate-300 px-2.5 py-0.5 text-slate-700 hover:border-blue-300 hover:bg-blue-50 disabled:opacity-40"
            >
              {ex}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-2 rounded-md bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
            {error}
          </p>
        )}

        {live && (
          <div className="mt-3 rounded-lg border border-slate-200 p-3 text-xs text-slate-800">
            <LiveAnswer live={live} />
          </div>
        )}

        {run && cache ? (
          <div className="mt-4">
            <label className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
              Pergunta
              <select
                value={run.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="min-w-0 max-w-full flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {dateTime(r.createdAt)} · {r.cache?.status === 'hit' ? 'do cache' : 'nova'} · {r.question}
                  </option>
                ))}
              </select>
            </label>
            <ol className="mt-3 grid items-stretch gap-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
              {rungs(cache).map((r) => {
                const Icon = ICON[r.result];
                return (
                  <React.Fragment key={r.title}>
                    <li className={`min-w-0 rounded-lg border p-3 ${TONE[r.result]}`}>
                      <p className="text-xs font-semibold">{r.title}</p>
                      <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold">
                        <Icon className="h-4 w-4" aria-hidden="true" /> {ANSWER[r.result]}
                      </p>
                      <p className="mt-1 break-words text-[11px] leading-relaxed">{r.text}</p>
                    </li>
                    <li aria-hidden="true" className="hidden items-center text-slate-400 lg:flex">
                      <ArrowRight className="h-4 w-4" />
                    </li>
                  </React.Fragment>
                );
              })}
              <li className={`rounded-lg border p-3 ${cache.status === 'hit' ? 'border-emerald-600 bg-emerald-700 text-white' : 'border-amber-300 bg-amber-50 text-amber-950'}`}>
                <p className="text-xs font-semibold">{cache.status === 'hit' ? 'Saiu do cache' : 'Foi para a fila'}</p>
                <p className="mt-1 text-sm font-semibold tabular-nums">{seconds(run.totalMs)}</p>
                <p className="mt-1 text-[11px] leading-relaxed">
                  {cache.status === 'hit'
                    ? `Evitou ${(cache.savedUsd ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 })} e ${seconds(cache.savedMs ?? 0)} de busca, resposta e verificação.`
                    : cache.stored
                      ? 'A resposta foi verificada e guardada: a próxima igual sai do cache.'
                      : 'A resposta não foi guardada: só entra a aprovada na verificação e feita sem conversa antes.'}
                </p>
                {cache.status !== 'hit' && (
                  <button type="button" onClick={onOpenQueue} className="mt-1 text-[11px] font-semibold underline underline-offset-2">
                    Ver a fila de perguntas
                  </button>
                )}
              </li>
            </ol>
          </div>
        ) : (
          <p className="mt-4 text-xs text-slate-600">Nenhuma pergunta consultou o cache ainda.</p>
        )}
      </StageSection>

      <StageSection
        step="Dentro do cache"
        title="O que está guardado agora"
        description="Só as perguntas: a resposta aparece para quem tem o perfil certo. Quando um documento muda, as respostas da versão antiga param de valer."
      >
        {entries.length === 0 ? (
          <p className="text-xs text-slate-600">Vazio. A primeira resposta aprovada entra aqui.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] text-slate-600">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">Pergunta</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Perfil</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Já serviu</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((e) => (
                  <tr key={e.id} className={e.valid ? 'text-slate-800' : 'text-slate-500'}>
                    <td className="px-3 py-2">{e.question}</td>
                    <td className="whitespace-nowrap px-3 py-2">{e.accessProfile}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{e.hits === 1 ? '1 vez' : `${e.hits} vezes`}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {e.valid ? `vale até ${new Date(e.expiresAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : 'documentos mudaram: não vale mais'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </StageSection>

      <AnswerCachePanel ready={ready} refreshKey={runs} />
    </div>
  );
};
