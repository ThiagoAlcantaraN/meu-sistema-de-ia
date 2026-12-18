import React, { useState } from 'react';
import { GraduationCap, Loader2, LogOut } from 'lucide-react';
import type { AppView } from '../../shared/types/domain';
import { useStudy } from './StudyAccess';
import { StudyModal } from './StudyModal';
import { PAGE_LABELS, STUDY_PAGE_OF } from './studyApi';

/**
 * Canto superior direito de cada tela.
 * Bloqueado: só a Home mostra um ícone discreto, que pede a senha.
 * Desbloqueado: cada tela com cards mostra "Estudar" e todas mostram "Sair".
 */
export const StudyToolbar: React.FC<{ activeView: AppView }> = ({ activeView }) => {
  const { unlocked, lock, openSession } = useStudy();
  const [askPassword, setAskPassword] = useState(false);
  const page = STUDY_PAGE_OF[activeView];

  if (!unlocked) {
    if (activeView !== 'home') return null;
    return (
      <>
        <button
          type="button"
          onClick={() => setAskPassword(true)}
          aria-label="Área de estudo"
          className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-slate-100 hover:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <GraduationCap className="h-4 w-4" />
        </button>
        {askPassword && <UnlockDialog onClose={() => setAskPassword(false)} />}
      </>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      {page && (
        <button
          type="button"
          onClick={() => openSession(page)}
          title={`Estudar os temas de ${PAGE_LABELS[page]}`}
          className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <GraduationCap className="h-4 w-4" />
          Estudar
        </button>
      )}
      <button
        type="button"
        onClick={lock}
        title="Esconder a área de estudo"
        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <LogOut className="h-3.5 w-3.5" />
        Sair
      </button>
    </div>
  );
};

const UnlockDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { unlock } = useStudy();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await unlock(password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
      setBusy(false);
    }
  };

  return (
    <StudyModal title="Área de estudo" labelId="study-unlock-title" onClose={onClose} size="sm">
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="study-password" className="block text-xs font-medium text-slate-700">
          Senha
        </label>
        <input
          id="study-password"
          data-autofocus
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
        />
        {error && (
          <p role="alert" className="text-xs font-medium text-rose-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={!password || busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Entrar
        </button>
      </form>
    </StudyModal>
  );
};
