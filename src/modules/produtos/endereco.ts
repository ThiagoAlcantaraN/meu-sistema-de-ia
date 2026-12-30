/**
 * O endereço da página: /produtos?aba=priorizacao. É a única tela com endereço
 * próprio, porque eu mando o link direto de uma aba.
 */
import { ABAS, type AbaId } from './tipos';

export const CAMINHO = '/produtos';

export const ehProdutos = (pathname: string) => pathname.replace(/\/+$/, '') === CAMINHO;

export interface Local {
  aba: AbaId;
  /** O case aberto, quando o link aponta para um. */
  caseId: string | null;
}

/** Uma aba que não existe abre a primeira. */
export function lerLocal(busca: string): Local {
  const params = new URLSearchParams(busca);
  const aba = ABAS.find((a) => a.id === params.get('aba'))?.id ?? ABAS[0].id;
  return { aba, caseId: aba === 'cases' ? params.get('case') : null };
}

/** Troca só o que é desta página: o ?origem= dos links de entrevista continua no endereço. */
export function enderecoDe(busca: string, { aba, caseId }: Local): string {
  const params = new URLSearchParams(busca);
  params.delete('case');
  params.set('aba', aba);
  if (caseId) params.set('case', caseId);
  return `${CAMINHO}?${params}`;
}

/** Ao sair da página, o endereço volta para a raiz, sem a aba. */
export function enderecoFora(busca: string): string {
  const params = new URLSearchParams(busca);
  params.delete('aba');
  params.delete('case');
  const resto = params.toString();
  return resto ? `/?${resto}` : '/';
}
