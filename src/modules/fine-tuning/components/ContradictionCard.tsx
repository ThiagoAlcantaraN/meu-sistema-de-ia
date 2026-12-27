import React, { useState } from 'react';
import { conflictingFields, FIELDS, NUMBER_FIELDS, type ClauseOutput, type Contradiction, type ExampleRow, type Field } from '../engine/dataset';
import { primaryButton, secondaryButton, showValue } from './Section';

interface Props {
  conflict: Contradiction;
  onResolve: (chosen: ExampleRow) => void;
}

const isNumber = (field: Field) => (NUMBER_FIELDS as readonly string[]).includes(field);
const toDraft = (saida: ClauseOutput) => Object.fromEntries(FIELDS.map((f) => [f, saida[f] === null ? '' : String(saida[f])])) as Record<Field, string>;

/** Aceita "1.930,50" e "1930.50". undefined quando não é número. */
function readNumber(text: string): number | null | undefined {
  const clean = text.trim();
  if (!clean) return null;
  const value = Number(clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean);
  return Number.isFinite(value) ? value : undefined;
}

export const ContradictionCard: React.FC<Props> = ({ conflict, onResolve }) => {
  const [draft, setDraft] = useState<Record<Field, string> | null>(null);
  const different = conflictingFields(conflict.rows);
  const invalid = draft ? FIELDS.filter((f) => (isNumber(f) ? readNumber(draft[f]) === undefined : !draft[f].trim())) : [];

  const saveDraft = () => {
    if (!draft || invalid.length) return;
    const saida = Object.fromEntries(FIELDS.map((f) => [f, isNumber(f) ? readNumber(draft[f]) : draft[f].trim()])) as unknown as ClauseOutput;
    onResolve({ ...conflict.rows[0], especialista: 'C', saida });
  };

  return (
    <div className="rounded-md border border-amber-300 bg-amber-50/50 p-4 space-y-3">
      <p className="text-xs leading-relaxed text-slate-800">{conflict.entrada}</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {conflict.rows.map((row) => (
          <div key={row.id} className="min-w-0 rounded-md border border-slate-200 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">Especialista {row.especialista}</span>
              <span className="font-mono text-2xs text-slate-500">{row.id}</span>
            </div>
            <dl className="space-y-1 text-xs">
              {FIELDS.map((field) => (
                <div key={field} className={`rounded px-1.5 py-0.5 ${different.includes(field) ? 'bg-amber-100 font-medium text-amber-950' : 'text-slate-700'}`}>
                  <dt className="inline font-mono text-2xs text-slate-500">{field}: </dt>
                  <dd className="inline [overflow-wrap:anywhere]">{showValue(row.saida[field])}</dd>
                </div>
              ))}
            </dl>
            <button type="button" className={secondaryButton} onClick={() => onResolve(row)}>
              Usar a de {row.especialista}
            </button>
          </div>
        ))}
      </div>

      {draft ? (
        <div className="rounded-md border border-slate-200 bg-white p-3 space-y-3">
          <div className="text-xs font-semibold text-slate-900">Versão C, escrita por mim</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <label key={field} className="block text-xs text-slate-600">
                <span className="font-mono text-2xs">{field}</span>
                <input
                  value={draft[field]}
                  inputMode={isNumber(field) ? 'decimal' : 'text'}
                  placeholder={isNumber(field) ? 'vazio = null' : undefined}
                  onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                  aria-invalid={invalid.includes(field)}
                  className={`mt-1 w-full rounded-md border px-2 py-1.5 text-xs text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    invalid.includes(field) ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryButton} disabled={invalid.length > 0} onClick={saveDraft}>
              Usar a versão C
            </button>
            <button type="button" className={secondaryButton} onClick={() => setDraft(null)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={secondaryButton} onClick={() => setDraft(toDraft(conflict.rows[0].saida))}>
          Escrever a versão C
        </button>
      )}
    </div>
  );
};
