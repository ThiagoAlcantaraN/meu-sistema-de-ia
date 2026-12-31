/**
 * O endereço da página: /produtos?aba=workflow&etapa=roadmap. É a única tela com
 * endereço próprio, porque eu mando o link direto de uma aba, etapa ou case.
 */
import { ABAS, ETAPAS, type AbaId, type EtapaId } from './tipos';

export const CAMINHO = '/produtos';

export const ehProdutos = (pathname: string) => pathname.replace(/\/+$/, '') === CAMINHO;

export interface Local {
  aba: AbaId;
  /** A etapa aberta, na aba do workflow. */
  etapa?: EtapaId;
  /** O case aberto, quando o link aponta para um. */
  caseId?: string | null;
}

/** Aba ou etapa que não existe abre a primeira. Vale também para as abas antigas. */
export function lerLocal(busca: string): Local {
  const params = new URLSearchParams(busca);
  const aba = ABAS.find((a) => a.id === params.get('aba'))?.id ?? ABAS[0].id;
  if (aba === 'workflow') return { aba, etapa: ETAPAS.find((e) => e.id === params.get('etapa'))?.id ?? ETAPAS[0].id };
  return aba === 'cases' ? { aba, caseId: params.get('case') } : { aba };
}

const DESTA_PAGINA = ['aba', 'etapa', 'case'];

/** Troca só o que é desta página: o ?origem= dos links de entrevista continua no endereço. */
export function enderecoDe(busca: string, { aba, etapa, caseId }: Local): string {
  const params = new URLSearchParams(busca);
  DESTA_PAGINA.forEach((nome) => params.delete(nome));
  params.set('aba', aba);
  if (aba === 'workflow') params.set('etapa', etapa ?? ETAPAS[0].id);
  if (aba === 'cases' && caseId) params.set('case', caseId);
  return `${CAMINHO}?${params}`;
}

/** Ao sair da página, o endereço volta para a raiz, sem a aba. */
export function enderecoFora(busca: string): string {
  const params = new URLSearchParams(busca);
  DESTA_PAGINA.forEach((nome) => params.delete(nome));
  const resto = params.toString();
  return resto ? `/?${resto}` : '/';
}
