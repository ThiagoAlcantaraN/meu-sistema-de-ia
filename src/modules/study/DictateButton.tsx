import React, { useEffect } from 'react';
import { Mic, Square } from 'lucide-react';
import { secondaryButton } from './mentorUi';
import { useDictation } from './useDictation';

/**
 * Ditado para qualquer resposta escrita: clicar, falar, clicar de novo. O texto
 * reconhecido entra no fim do que já estava escrito, e dá para editar depois.
 */
export const DictateButton: React.FC<{ onText: (text: string) => void; disabled?: boolean }> = ({ onText, disabled = false }) => {
  const speech = useDictation(onText);
  const { listening, stop } = speech;

  // Enviou a resposta ou a tela travou: o microfone desliga junto.
  useEffect(() => {
    if (disabled && listening) stop();
  }, [disabled, listening, stop]);

  if (!speech.supported) return null;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={listening ? stop : speech.start}
          aria-pressed={listening}
          title="O ditado é do navegador: no Chrome, o áudio é transcrito pelo Google. Não guardo a gravação."
          className={`${secondaryButton} ${listening ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100' : ''}`}
        >
          {listening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {listening ? `Parar o ditado · ${speech.seconds} s` : 'Ditar a resposta'}
        </button>
        {listening && (
          <span className="inline-flex items-center gap-1.5 text-xs text-rose-700" aria-live="polite">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" aria-hidden="true" />
            Ouvindo, pode falar.
          </span>
        )}
        {speech.error && <span className="text-xs text-rose-700">{speech.error}</span>}
      </div>
      {listening && speech.interim && <p className="text-xs italic text-slate-500">{speech.interim}…</p>}
    </div>
  );
};

/** Junta o trecho ditado ao que já está escrito. */
export const appendDictated = (current: string, dictated: string) => (current.trim() ? `${current.trimEnd()} ${dictated}` : dictated);
