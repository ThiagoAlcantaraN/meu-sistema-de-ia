import React from 'react';

/** Legenda do fio do exemplo. */
export const Segue: React.FC = () => (
  <p className="mt-2 flex items-center gap-2 text-2xs text-slate-600">
    <span className="h-3 w-1 rounded-sm bg-blue-600" aria-hidden="true" />
    Segue para a próxima etapa
  </p>
);

export const Nota: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700">{children}</p>
);
