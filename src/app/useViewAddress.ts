import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { CAMINHO, ehProdutos, enderecoFora } from '../modules/produtos/endereco';
import type { AppView } from '../shared/types/domain';

/** Produtos abre pelo endereço; as outras telas continuam todas na raiz. */
export const initialView = (): AppView => (ehProdutos(window.location.pathname) ? 'produtos' : 'home');

/**
 * Mantém o endereço junto da tela. Entre as outras telas nada muda no histórico:
 * só se anota qual estava aberta, para o Voltar sair de Produtos para o lugar certo.
 */
export function useViewAddress(view: AppView, setView: Dispatch<SetStateAction<AppView>>) {
  useEffect(() => {
    const here = ehProdutos(window.location.pathname);
    if (view === 'produtos') {
      if (!here) window.history.pushState(null, '', `${CAMINHO}${window.location.search}`);
    } else if (here) window.history.pushState({ view }, '', enderecoFora(window.location.search));
    else window.history.replaceState({ view }, '');
  }, [view]);

  useEffect(() => {
    const onPop = (event: PopStateEvent) =>
      setView(ehProdutos(window.location.pathname) ? 'produtos' : ((event.state as { view?: AppView } | null)?.view ?? 'home'));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [setView]);
}
