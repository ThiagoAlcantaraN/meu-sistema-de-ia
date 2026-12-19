import React, { useEffect, useState } from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { ragApi, type FeedbackValue } from '../api/ragApi';

/** "A resposta ajudou?": o voto fica na própria pergunta gravada. Clicar de novo desfaz. */
export const AnswerFeedback: React.FC<{ runId: string }> = ({ runId }) => {
  const [vote, setVote] = useState<FeedbackValue>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setVote(null);
    setFailed(false);
  }, [runId]);

  const choose = async (value: 1 | -1) => {
    const previous = vote;
    const next = vote === value ? null : value;
    setVote(next);
    setFailed(false);
    try {
      await ragApi.sendFeedback(runId, next);
    } catch {
      setVote(previous);
      setFailed(true);
    }
  };

  const button = (value: 1 | -1, label: string, Icon: typeof ThumbsUp, active: string) => (
    <button
      type="button"
      onClick={() => void choose(value)}
      aria-pressed={vote === value}
      aria-label={label}
      title={label}
      className={`rounded p-1 ${vote === value ? active : 'text-slate-500 hover:bg-slate-200/60 hover:text-slate-800'}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );

  return (
    <div className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
      <span role="status">
        {failed ? 'O voto não foi gravado. Tente de novo.' : vote === null ? 'A resposta ajudou?' : 'Voto gravado, obrigado.'}
      </span>
      {button(1, 'Ajudou', ThumbsUp, 'bg-emerald-100 text-emerald-800')}
      {button(-1, 'Não ajudou', ThumbsDown, 'bg-rose-100 text-rose-800')}
    </div>
  );
};
