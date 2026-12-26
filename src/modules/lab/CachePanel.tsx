import React, { useState } from 'react';
import { FileWarning, Trash2 } from 'lucide-react';
import type { LabCacheState, LabRun } from '../../shared/types/lab';
import { inputClass, secondaryButton } from '../study/mentorUi';
import { Tile } from './LabPanels';
import { duration, int, money, percent } from './format';

/** Painel ao vivo do cache. */
export const CachePanel: React.FC<{ run: LabRun; price: number }> = ({ run, price }) => {
  const m = run.metrics;
  const hits = m.exactHits + m.semanticHits;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Tile label="Taxa de acerto" value={m.done ? percent(hits / m.done) : '—'} note={`${int(m.exactHits)} no exato · ${int(m.semanticHits)} no semântico`} />
        <Tile label="Reaproveitadas" value={int(m.reused)} note="esperaram uma igual que já estava a caminho" />
        <Tile label="Chamadas evitadas" value={int(m.llmAvoided)} note={`${int(m.llmCalls)} chamadas feitas à LLM simulada`} />
        <Tile label="Tempo com cache" value={duration(m.avgHitMs)} note={m.reused ? `reaproveitadas: ${duration(m.avgReusedMs)}` : 'resposta que já estava pronta'} />
        <Tile label="Tempo sem cache" value={duration(m.avgLlmMs)} note="as que foram até a LLM" />
        <Tile label="Economia estimada" value={money(m.llmAvoided * price)} note={`${int(m.llmAvoided)} × ${money(price)}`} />
      </div>
      <p className={`text-xs ${m.wrongAnswers ? 'font-medium text-rose-700' : 'text-slate-600'}`}>
        {m.wrongAnswers
          ? `${int(m.wrongAnswers)} perguntas receberam a resposta de outro assunto.`
          : 'Nenhuma pergunta recebeu a resposta de outro assunto.'}{' '}
        {m.personal > 0 && `${int(m.personal)} tinham dado pessoal e não passaram pelo cache.`}
      </p>
    </div>
  );
};

/** O que está guardado, e os botões que apagam. */
export const CacheContents: React.FC<{
  cache: LabCacheState;
  busy: boolean;
  onDocumentChanged: (id: string) => Promise<number | null>;
  onClear: () => Promise<unknown>;
}> = ({ cache, busy, onDocumentChanged, onClear }) => {
  const [selected, setSelected] = useState(cache.documents[0]?.id ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const name = cache.documents.find((d) => d.id === selected)?.name;

  const change = async () => {
    const removed = await onDocumentChanged(selected);
    if (removed !== null) setMessage(`${name}: ${removed === 1 ? '1 resposta apagada' : `${int(removed)} respostas apagadas`}. As dos outros documentos ficaram.`);
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium text-slate-700">
          Documento
          <select value={selected} onChange={(e) => setSelected(e.target.value)} className={`${inputClass} mt-1 block`}>
            {cache.documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({int(d.answers)})
              </option>
            ))}
          </select>
        </label>
        <button type="button" disabled={busy} onClick={() => void change()} className={secondaryButton}>
          <FileWarning className="h-4 w-4" /> Documento mudou
        </button>
        <button
          type="button"
          disabled={busy || cache.answers === 0}
          onClick={() => void onClear().then(() => setMessage('Cache vazio.'))}
          className={secondaryButton}
        >
          <Trash2 className="h-4 w-4" /> Limpar cache
        </button>
      </div>
      <p role="status" className="text-xs text-slate-600">
        {message ?? 'Entre parênteses, quantas respostas guardadas saíram de cada documento.'}
      </p>
    </div>
  );
};
