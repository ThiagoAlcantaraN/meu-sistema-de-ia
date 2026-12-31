import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { buscarTermos } from '../conteudo/glossario';
import { Cartao } from './base';

export const Glossario: React.FC = () => {
  const [busca, setBusca] = useState('');
  const termos = buscarTermos(busca);
  return (
    <Cartao titulo="Glossário">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar no glossário"
            placeholder="Buscar um termo"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>
        <p role="status" className="text-xs text-slate-600">
          {termos.length === 1 ? '1 termo' : `${termos.length} termos`}
        </p>
      </div>
      {termos.length ? (
        <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm leading-relaxed">
          {termos.map((t) => (
            <div key={t.termo} className="grid gap-x-4 px-4 py-2.5 sm:grid-cols-[200px_1fr]">
              <dt className="font-semibold text-slate-900">{t.termo}</dt>
              <dd className="text-slate-700">{t.texto}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">Nenhum termo com "{busca.trim()}".</p>
      )}
    </Cartao>
  );
};
