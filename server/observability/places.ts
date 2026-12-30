/** O Application Insights escreve os estados em inglês e sem acento: aqui eles viram a sigla. */
const UF_BY_NAME: Record<string, string> = {
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF', 'federal district': 'DF',
  'espirito santo': 'ES', goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG', para: 'PA',
  paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS',
  rondonia: 'RO', roraima: 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};

/** A sigla do estado, ou null fora do Brasil e quando o nome não é reconhecido. */
export function ufOf(country: string, state: string): string | null {
  if (country !== 'Brazil') return null;
  const name = state.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/^state of /, '');
  return UF_BY_NAME[name] ?? null;
}
