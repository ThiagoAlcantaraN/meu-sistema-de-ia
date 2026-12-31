import React from 'react';
import { EPICO } from '../../conteudo/exemplo';
import { Segue } from './partes';

const maiuscula = (texto: string) => texto[0].toUpperCase() + texto.slice(1);

const Item: React.FC<{ rotulo: string; texto: string; cor?: string; lado?: boolean }> = ({ rotulo, texto, cor = 'text-slate-500', lado }) => (
  <div className={`min-w-0 ${lado ? 'sm:grid sm:grid-cols-[130px_1fr] sm:gap-3' : ''}`}>
    <dt className={`text-xs font-semibold leading-relaxed ${cor}`}>{rotulo}</dt>
    <dd className="leading-relaxed text-slate-800">{maiuscula(texto)}</dd>
  </div>
);

export const Epico: React.FC = () => (
  <>
    <article className="overflow-hidden rounded-md border border-slate-200 text-sm">
      <h4 className="border-l-4 border-blue-600 bg-blue-50 px-4 py-2.5 font-semibold text-slate-900">
        <span className="block text-2xs font-medium text-blue-800">Épico 1</span>
        <span className="text-base">{EPICO.titulo}</span>
      </h4>
      <dl className="space-y-3 p-4">
        {EPICO.antes.map((i) => (
          <Item key={i.rotulo} {...i} lado />
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2">
            <Item rotulo="Entra" texto={EPICO.entra} cor="text-emerald-800" />
          </div>
          <div className="rounded-md border border-rose-200 bg-rose-50/60 px-3 py-2">
            <Item rotulo="Não entra" texto={EPICO.naoEntra} cor="text-rose-800" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {EPICO.depois.map((i) => (
            <Item key={i.rotulo} {...i} />
          ))}
        </div>
      </dl>
    </article>
    <Segue />
  </>
);
