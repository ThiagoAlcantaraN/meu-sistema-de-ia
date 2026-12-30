import React, { useState } from 'react';
import { Check, Copy, Link2 } from 'lucide-react';
import { MAX_NAME, toOrigin, visitLink } from '../../shared/telemetry/visitLink';
import { StudyModal } from '../study/StudyModal';

/** Só aparece para mim, logado: gera o link que mando para cada entrevista. */
export const VisitLinkButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-100"
      >
        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
        Gerar link
      </button>
      {open && <VisitLinkDialog onClose={() => setOpen(false)} />}
    </>
  );
};

const VisitLinkDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [name, setName] = useState('');
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const link = toOrigin(name) ? visitLink(window.location.origin, name) : '';

  const copy = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  return (
    <StudyModal title="Gerar link para uma entrevista" labelId="visit-link-title" onClose={onClose} size="sm">
      <form onSubmit={copy} className="space-y-4 text-xs">
        <div>
          <label htmlFor="visit-link-name" className="block font-medium text-slate-700">
            Nome da empresa ou da vaga
          </label>
          <input
            id="visit-link-name"
            data-autofocus
            value={name}
            maxLength={MAX_NAME}
            autoComplete="off"
            placeholder="Ex.: iFood"
            onChange={(e) => {
              setName(e.target.value);
              setCopied(false);
            }}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>
        {link && (
          <div>
            <div className="font-medium text-slate-700">Link para mandar</div>
            <p className="mt-1 select-all rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-2xs text-slate-900 [overflow-wrap:anywhere]">{link}</p>
          </div>
        )}
        <button
          type="submit"
          disabled={!link}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copiado' : 'Copiar link'}
        </button>
        {failed && (
          <p role="alert" className="text-rose-700">
            Não consegui copiar. Selecione o link acima e copie.
          </p>
        )}
        <p className="leading-relaxed text-slate-500">
          Quando alguém abrir este link, a visita aparece na Observabilidade com este nome. Ele fica visível no endereço, então não use o nome de uma pessoa.
        </p>
      </form>
    </StudyModal>
  );
};
