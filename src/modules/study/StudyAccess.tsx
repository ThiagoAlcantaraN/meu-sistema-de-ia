import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { markOwnerBrowser } from '../../shared/telemetry/telemetry';
import { StudyApiError, studyApi, studyToken, type StudyTrack } from './studyApi';
import { PlacementDialog } from './PlacementDialog';
import { StudySessionDialog } from './StudySessionDialog';

interface StudyAccess {
  /** Só com a senha certa os ícones de estudo e o menu Estudos aparecem. */
  unlocked: boolean;
  unlock: (password: string) => Promise<void>;
  lock: () => void;
  /** Abre a sessão de estudo de uma página (ou de tudo o que vence hoje). */
  openSession: (track: StudyTrack) => void;
  /** Abre o teste de nivelamento. */
  openPlacement: () => void;
  /** Muda depois de cada resposta que conta, para a página Estudos recarregar. */
  revision: number;
  bump: () => void;
}

const StudyContext = createContext<StudyAccess | null>(null);

export function useStudy(): StudyAccess {
  const value = useContext(StudyContext);
  if (!value) throw new Error('useStudy precisa estar dentro de <StudyProvider>.');
  return value;
}

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unlocked, setUnlocked] = useState(false);
  const [sessionPage, setSessionPage] = useState<StudyTrack | null>(null);
  const [placementOpen, setPlacementOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const bump = useCallback(() => setRevision((r) => r + 1), []);

  const lock = useCallback(() => {
    studyToken.clear();
    setUnlocked(false);
    setSessionPage(null);
    setPlacementOpen(false);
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

  // Só eu tenho a senha: quem entrou com ela está num navegador meu.
  useEffect(() => {
    if (unlocked) markOwnerBrowser();
  }, [unlocked]);

  const value = useMemo<StudyAccess>(
    () => ({ unlocked, unlock, lock, openSession: setSessionPage, openPlacement: () => setPlacementOpen(true), revision, bump }),
    [unlocked, unlock, lock, revision, bump]
  );

  return (
    <StudyContext.Provider value={value}>
      {children}
      {unlocked && sessionPage && (
        <StudySessionDialog
          page={sessionPage}
          onClose={() => setSessionPage(null)}
          onRated={bump}
          onExpired={lock}
        />
      )}
      {unlocked && placementOpen && <PlacementDialog onClose={() => setPlacementOpen(false)} onFinished={bump} onExpired={lock} />}
    </StudyContext.Provider>
  );
};
