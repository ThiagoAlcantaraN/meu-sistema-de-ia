import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StudyApiError, studyApi, studyToken, type StudyPage } from './studyApi';
import { StudySessionDialog } from './StudySessionDialog';

interface StudyAccess {
  /** Só com a senha certa os ícones de estudo e o menu Estudos aparecem. */
  unlocked: boolean;
  unlock: (password: string) => Promise<void>;
  lock: () => void;
  /** Abre a sessão de estudo de uma página (ou de tudo o que vence hoje). */
  openSession: (page: StudyPage | 'all') => void;
  /** Muda depois de cada nota dada, para a página Estudos recarregar. */
  revision: number;
}

const StudyContext = createContext<StudyAccess | null>(null);

export function useStudy(): StudyAccess {
  const value = useContext(StudyContext);
  if (!value) throw new Error('useStudy precisa estar dentro de <StudyProvider>.');
  return value;
}

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unlocked, setUnlocked] = useState(false);
  const [sessionPage, setSessionPage] = useState<StudyPage | 'all' | null>(null);
  const [revision, setRevision] = useState(0);

  const lock = useCallback(() => {
    studyToken.clear();
    setUnlocked(false);
    setSessionPage(null);
  }, []);

  // Ao abrir o site, um token salvo só vale se o servidor ainda aceitar.
  useEffect(() => {
    if (!studyToken.get()) return;
    studyApi
      .check()
      .then(() => setUnlocked(true))
      .catch((error) => {
        if (error instanceof StudyApiError && error.status === 401) studyToken.clear();
      });
  }, []);

  const unlock = useCallback(async (password: string) => {
    const { token } = await studyApi.login(password);
    studyToken.set(token);
    setUnlocked(true);
  }, []);

  const value = useMemo<StudyAccess>(
    () => ({ unlocked, unlock, lock, openSession: setSessionPage, revision }),
    [unlocked, unlock, lock, revision]
  );

  return (
    <StudyContext.Provider value={value}>
      {children}
      {unlocked && sessionPage && (
        <StudySessionDialog
          page={sessionPage}
          onClose={() => setSessionPage(null)}
          onRated={() => setRevision((r) => r + 1)}
          onExpired={lock}
        />
      )}
    </StudyContext.Provider>
  );
};
