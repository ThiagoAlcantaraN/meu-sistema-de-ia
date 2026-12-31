import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Origem } from '../tipos';

export const FOCO = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';
export const BOTAO = `inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 ${FOCO}`;

export const Selo: React.FC<{ origem: Origem }> = ({ origem }) => (
  <span
    data-origem={origem}
    className={`inline-block shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-2xs font-medium ${
      origem === 'real' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-600'
    }`}
  >
    {origem === 'real' ? 'Case real' : 'Exemplo didático'}
  </span>
);

/** Parte da página que fica sempre à vista. */
export const Bloco: React.FC<{ titulo: string; lado?: string; children: React.ReactNode }> = ({ titulo, lado, children }) => (
  <section className="min-w-0 space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
      {lado && <span className="text-xs text-slate-600">{lado}</span>}
    </div>
    {children}
  </section>
);

interface CartaoProps {
  titulo: string;
  /** A linha à vista com o cartão fechado. */
  linha?: string;
  origem?: Origem;
  aberto?: boolean;
  onAlternar?: () => void;
  children: React.ReactNode;
}

/** Cartão que abre com clique, Enter ou espaço. Sem `aberto`, ele mesmo guarda o estado. */
export const Cartao: React.FC<CartaoProps> = ({ titulo, linha, origem, aberto, onAlternar, children }) => {
  const id = useId();
  const [proprio, setProprio] = useState(false);
  const visivel = aberto ?? proprio;
  return (
    <article className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
      <h3>
        <button
          type="button"
          aria-expanded={visivel}
          aria-controls={id}
          onClick={onAlternar ?? (() => setProprio((v) => !v))}
          className="flex w-full scroll-mt-4 items-start gap-3 p-4 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
        >
          <span className="min-w-0 flex-1 space-y-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-semibold text-slate-900">{titulo}</span>
              {origem && <Selo origem={origem} />}
            </span>
            {linha && <span className="block text-sm font-normal leading-relaxed text-slate-600">{linha}</span>}
          </span>
          <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform ${visivel ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </h3>
      <div id={id} hidden={!visivel} className="space-y-4 border-t border-slate-200 p-4">
        {visivel && children}
      </div>
    </article>
  );
};

export const Parte: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <div className="min-w-0">
    <h4 className="mb-1 text-xs font-semibold text-slate-500">{titulo}</h4>
    <div className="text-sm leading-relaxed text-slate-800">{children}</div>
  </div>
);

export const Lista: React.FC<{ itens: string[] }> = ({ itens }) => (
  <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-800">
    {itens.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

/** O fio do exemplo: marca o que segue para a próxima etapa. */
export const FIO = 'bg-blue-50 shadow-[inset_3px_0_0_#2563eb]';

interface TabelaProps {
  rotulo: string;
  cabecalho: string[];
  linhas: string[][];
  /** Linhas em destaque, pela primeira célula. */
  destaques?: string[];
  /** Linhas que ficaram para trás, pela primeira célula. */
  apagadas?: string[];
  larguraMinima?: string;
}

/** Tabela larga rola aqui dentro, e nunca a página. */
export const Tabela: React.FC<TabelaProps> = ({ rotulo, cabecalho, linhas, destaques = [], apagadas = [], larguraMinima = 'min-w-[440px]' }) => (
  <div className={`relative overflow-x-auto rounded-md border border-slate-200 ${FOCO}`} tabIndex={0} role="region" aria-label={rotulo}>
    <table className={`w-full text-left text-sm ${larguraMinima}`}>
      <thead className="bg-slate-50">
        <tr className="border-b border-slate-200 text-xs text-slate-600">
          {cabecalho.map((celula) => (
            <th key={celula} scope="col" className="px-3 py-2 font-medium">
              {celula}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 text-slate-800">
        {linhas.map((linha) => (
          <tr key={linha[0]} className={destaques.includes(linha[0]) ? FIO : apagadas.includes(linha[0]) ? 'text-slate-500' : ''}>
            {linha.map((celula, i) => (
              <td key={cabecalho[i]} className={`px-3 py-2 align-top ${i ? '' : 'font-semibold'}`}>
                {celula}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
