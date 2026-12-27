import React from 'react';
import type { Turn } from '../../data/exampleQuestions';

/** Um trecho de conversa em balões: a pessoa à direita, o agente à esquerda. `current` é a mensagem de que a etapa trata. */
export const ChatBubbles: React.FC<{ turns: Turn[]; current: number }> = ({ turns, current }) => (
  <ol aria-label="Conversa" className="space-y-2 rounded-lg bg-[#efeae2] p-3">
    {turns.map((turn, i) => {
      const person = turn.role === 'user';
      return (
        <li key={i} className={`flex ${person ? 'justify-end' : 'justify-start'}`}>
          <div
            className={`max-w-[85%] rounded-xl px-3 py-1.5 text-[13px] leading-snug text-slate-900 shadow-sm sm:max-w-[70%] ${
              person ? 'rounded-tr-none bg-[#d9fdd3]' : 'rounded-tl-none bg-white'
            } ${i === current ? 'ring-2 ring-blue-600' : ''}`}
          >
            <p className={`text-[11px] font-semibold ${person ? 'text-emerald-800' : 'text-blue-800'}`}>
              {person ? 'Pessoa' : 'Agente'}
              {i === current && turns.length > 1 && <span className="font-normal text-slate-600"> · agora</span>}
            </p>
            <p className="whitespace-pre-wrap break-words">{turn.text}</p>
          </div>
        </li>
      );
    })}
  </ol>
);
