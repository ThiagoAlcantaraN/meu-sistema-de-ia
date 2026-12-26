import React from 'react';
import { BadgeCheck, LoaderCircle } from 'lucide-react';
import { MarkdownRenderer } from '../../../shared/components/MarkdownRenderer';
import { liveStatus, type LiveAsk } from '../engine/liveAsk';

/** A resposta enquanto chega: o passo atual, o texto já escrito e o aviso de que ele ainda não foi conferido. */
export const LiveAnswer: React.FC<{ live: LiveAsk }> = ({ live }) => (
  <div>
    {live.text && (
      <div aria-busy="true" className="mb-2">
        <MarkdownRenderer markdown={live.text} />
      </div>
    )}
    <p role="status" className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
      <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-700 motion-reduce:animate-none" aria-hidden="true" />
      {liveStatus(live)}
    </p>
    {live.text && <p className="mt-1 text-[11px] text-amber-800">Rascunho: some da tela se a conferência reprovar.</p>}
  </div>
);

export const VerifiedBadge: React.FC = () => (
  <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800">
    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Conferida com as fontes
  </p>
);
