import React from 'react';
import { EPICO, HISTORIAS } from '../../conteudo/exemplo';
import { FIO } from '../base';
import { Segue } from './partes';

export const Historias: React.FC = () => (
  <>
    <div className="text-sm">
      <div className="rounded-md bg-slate-900 px-4 py-2.5 text-white">
        <span className="block text-2xs text-slate-300">Épico 1</span>
        <span className="font-semibold">{EPICO.titulo}</span>
      </div>
      <ul className="ml-4 border-l-2 border-slate-300">
        {HISTORIAS.map((h) => (
          <li key={h.numero} className="relative pl-5 pt-2.5">
            <span className="absolute left-0 top-8 h-0.5 w-5 bg-slate-300" aria-hidden="true" />
            <div
              className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border px-3 py-2.5 ${h.segue ? `border-blue-300 ${FIO}` : 'border-slate-200 bg-white'}`}
            >
              <span className="font-mono text-xs font-semibold text-slate-500">{h.numero}</span>
              <span className={`min-w-0 flex-1 basis-48 text-slate-900 ${h.segue ? 'font-semibold' : ''}`}>{h.historia}</span>
              <span className="flex flex-wrap gap-1">
                <span className="sr-only">Regras: </span>
                {h.regras.split(', ').map((r) => (
                  <span key={r} className="rounded border border-slate-300 bg-white px-1.5 text-2xs text-slate-700">
                    {r}
                  </span>
                ))}
              </span>
              <span className="w-16 text-right text-2xs text-slate-600">Sprint {h.sprint}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
    <Segue />
  </>
);
