import React from 'react';
import { lerCard } from '../../card';
import { CORPO } from '../../conteudo/card';
import { EPICO, HISTORIA } from '../../conteudo/exemplo';
import { Lista, Parte } from '../base';
import { Segue } from './partes';

/** "Como, quero, para" vem do card da etapa 6, para as duas etapas dizerem o mesmo. */
const FRASE = lerCard(CORPO).partes[1].trechos.flatMap((t) => (t.tipo === 'paragrafo' ? t.linhas : []));

/** Uma história escrita: curta o bastante para conversar. O detalhe entra na etapa 6. */
export const Historias: React.FC = () => (
  <>
    <article className="overflow-hidden rounded-md border border-slate-200 text-sm">
      <header className="border-l-4 border-blue-600 bg-blue-50 px-4 py-2.5">
        <p className="text-2xs font-medium text-blue-800">História do épico "{EPICO.titulo}"</p>
        <h4 className="text-base font-semibold text-slate-900">
          {HISTORIA.numero}. {HISTORIA.titulo}
        </h4>
      </header>
      <div className="space-y-4 p-4">
        <p className="space-y-1 text-base leading-relaxed text-slate-900">
          {FRASE.map((linha) => {
            const [inicio, ...resto] = linha.split(' ');
            return (
              <span key={linha} className="block">
                <strong className="font-semibold text-blue-800">{inicio}</strong> {resto.join(' ')}
              </span>
            );
          })}
        </p>
        <Parte titulo="Como sei que está pronta">
          <Lista itens={HISTORIA.criterios} />
        </Parte>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 border-t border-slate-200 pt-3">
          {HISTORIA.campos.map((c) => (
            <div key={c.rotulo}>
              <dt className="text-2xs text-slate-500">{c.rotulo}</dt>
              <dd className="text-xs font-medium text-slate-900">{c.valor}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
    <Segue />
  </>
);
