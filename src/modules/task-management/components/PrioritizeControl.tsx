import React, { useEffect, useRef, useState } from 'react';
import { Check, Flag, X } from 'lucide-react';
import type { BusinessDriver } from '../../../shared/specdrive/types';
import { DRIVER_ORDER, DRIVER_STYLES } from './specStyles';

interface PrioritizeControlProps {
  storyId: string;
  driver?: BusinessDriver;
  onChange: (driver: BusinessDriver | null) => void;
  /** Versão menor, para os cartões compactos do Roadmap. */
  compact?: boolean;
  /** Lado para onde o menu abre (à direita, para colunas no fim da tela). */
  menuAlign?: 'left' | 'right';
}

/**
 * Botão "Priorizar" do cartão. Ao clicar, abre as opções de objetivo de negócio
 * (Receita, Redução de despesa, Engajamento). Depois de escolhido, mostra
 * "Priorizado" e a hashtag do tipo logo abaixo.
 */
export const PrioritizeControl: React.FC<PrioritizeControlProps> = ({
  storyId,
  driver,
  onChange,
  compact = false,
  menuAlign = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const style = driver ? DRIVER_STYLES[driver] : null;

  // Fecha o menu ao clicar fora ou apertar Esc.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (next: BusinessDriver | null) => {
    onChange(next);
    setOpen(false);
  };

  const menuId = `prioritize-menu-${storyId}`;

  return (
    <div ref={rootRef} className={`relative ${open ? 'z-40' : 'z-10'}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className={`inline-flex items-start rounded-md text-left transition-colors ${
          compact ? 'gap-1 px-1 py-0.5' : 'gap-1.5 px-1.5 py-1'
        } ${
          style ? `${style.accent} hover:bg-white/50` : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Flag className={`mt-px shrink-0 ${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} ${style ? 'fill-current' : ''}`} />
        <span className="leading-tight">
          <span className={`block font-semibold ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
            {style ? 'Priorizado' : 'Priorizar'}
          </span>
          {style && (
            <span className={`block font-mono font-semibold ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
              {style.hashtag}
            </span>
          )}
        </span>
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Objetivo da priorização"
          className={`absolute top-full z-30 mt-1 w-60 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg ${
            menuAlign === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Priorizar por objetivo
          </div>
          {DRIVER_ORDER.map((option) => {
            const optionStyle = DRIVER_STYLES[option];
            const selected = option === driver;
            return (
              <button
                key={option}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => choose(option)}
                className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-slate-50"
              >
                <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${optionStyle.dot}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-slate-900">{optionStyle.label}</span>
                  <span className="block text-[11px] text-slate-500">{optionStyle.description}</span>
                </span>
                {selected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-700" />}
              </button>
            );
          })}
          {driver && (
            <button
              type="button"
              role="menuitem"
              onClick={() => choose(null)}
              className="mt-1 flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-xs text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Remover priorização
            </button>
          )}
        </div>
      )}
    </div>
  );
};
