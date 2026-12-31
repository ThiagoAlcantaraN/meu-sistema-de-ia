import React from 'react';
import { DEGRAUS, NOTA_VALIDAR } from '../../conteudo/exemplo';
import { Nota } from './partes';

const ALTURAS = ['lg:min-h-32', 'lg:min-h-40', 'lg:min-h-48', 'lg:min-h-56', 'lg:min-h-64'];
const maiuscula = (texto: string) => texto[0].toUpperCase() + texto.slice(1);

export const Escada: React.FC = () => (
  <>
    <ol className="grid gap-2 lg:grid-cols-5 lg:items-end">
      {DEGRAUS.map((d, i) => {
        const ultimo = i === DEGRAUS.length - 1;
        return (
          <li key={d.titulo} className={`rounded-md border p-3 text-sm ${ALTURAS[i]} ${ultimo ? 'border-emerald-300 bg-emerald-50' : 'border-blue-200 bg-blue-50'}`}>
            <span className={`block text-2xs font-semibold ${ultimo ? 'text-emerald-800' : 'text-blue-800'}`}>{i + 1}</span>
            <strong className="block font-semibold text-slate-900">{d.titulo}</strong>
            <span className="leading-snug text-slate-700">{maiuscula(d.texto)}</span>
          </li>
        );
      })}
    </ol>
    <Nota>{NOTA_VALIDAR}</Nota>
  </>
);
