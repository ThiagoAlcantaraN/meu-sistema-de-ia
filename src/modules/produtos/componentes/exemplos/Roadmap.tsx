import React from 'react';
import { NOTA_ROADMAP, ROADMAP } from '../../conteudo/exemplo';
import { FIO, FOCO } from '../base';
import { Nota, Segue } from './partes';

const TRIMESTRES = ['1º tri', '2º tri', '3º tri', '4º tri'];

/** Linha do tempo e tabela em uma coisa só: uma barra por épico, com o motivo ao lado. */
export const Roadmap: React.FC = () => (
  <>
    <div className={`relative overflow-x-auto rounded-md border border-slate-200 ${FOCO}`} tabIndex={0} role="region" aria-label="Roadmap do ano">
      <table className="w-full min-w-[600px] table-fixed text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-600">
          <tr className="border-b border-slate-200">
            <th scope="col" className="w-[27%] px-3 py-2 font-medium">
              Épico
            </th>
            <th scope="col" className="py-2 font-medium">
              <span className="sr-only">Quando</span>
              <span className="grid grid-cols-4" aria-hidden="true">
                {TRIMESTRES.map((t) => (
                  <span key={t} className="border-l border-slate-200 pl-1.5">
                    {t}
                  </span>
                ))}
              </span>
            </th>
            <th scope="col" className="w-[33%] px-3 py-2 font-medium">
              Por que nesta posição
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-slate-800">
          {ROADMAP.map((r) => (
            <tr key={r.epico} className={r.segue ? FIO : ''}>
              <th scope="row" className={`px-3 py-2 align-middle font-medium ${r.segue ? 'font-semibold text-slate-900' : ''}`}>
                {r.epico}
              </th>
              <td className="py-2 align-middle">
                <div
                  className={`mb-1 h-4 rounded ${r.segue ? 'bg-blue-600' : r.folga ? 'border border-dashed border-slate-400 bg-white' : 'bg-slate-400'}`}
                  style={{ marginLeft: `${r.inicio * 25}%`, width: `${(r.fim - r.inicio) * 25}%` }}
                  aria-hidden="true"
                />
                {/* O texto acompanha a barra; na segunda metade do ano, alinha pelo fim dela para caber. */}
                <div
                  className={`text-2xs leading-tight text-slate-600 ${r.inicio >= 2 ? 'text-right' : ''}`}
                  style={r.inicio >= 2 ? { marginRight: `${(4 - r.fim) * 25}%` } : { marginLeft: `${r.inicio * 25}%` }}
                >
                  {r.quando}
                </div>
              </td>
              <td className="px-3 py-2 align-middle">{r.porque}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <Segue />
    <Nota>{NOTA_ROADMAP}</Nota>
  </>
);
