import React, { useState } from 'react';
import { Check, Copy, Database } from 'lucide-react';

/** Consulta SQL pronta para colar no psql ou no DBeaver e ver o mesmo dado direto no banco. */
export const SqlSnippet: React.FC<{ title: string; sql: string }> = ({ title, sql }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* sem permissão de área de transferência: o texto continua visível para copiar à mão */
    }
  };
  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
      <div className="flex items-center justify-between gap-2 border-b border-slate-700 px-3 py-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-200">
          <Database className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {title}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[10px] leading-relaxed text-slate-100">{sql}</pre>
    </div>
  );
};
