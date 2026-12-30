/** Link próprio para cada entrevista: o nome vai em ?origem= e volta na lista de visitas. */
const PARAM = 'origem';
export const MAX_NAME = 40;

/** "Banco Itaú" vira "Banco-Itau": só letras, números e hífen, que não quebram num link colado em mensagem. */
export const toOrigin = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .slice(0, MAX_NAME)
    .replace(/^-+|-+$/g, '');

export const visitLink = (site: string, name: string) => `${site}/?${PARAM}=${toOrigin(name)}`;

/** Lido do endereço, que qualquer um pode editar: passa pela mesma limpeza. */
export const originFrom = (search: string) => toOrigin(new URLSearchParams(search).get(PARAM) ?? '') || null;
