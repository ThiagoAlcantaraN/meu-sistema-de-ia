/**
 * As APIs da tela de MCP: o que cada uma é, o que atrapalha um agente na
 * resposta crua e o adaptador que a tool roda (resumo de server/mcp/tools.ts).
 * A definição da tool e as respostas vêm do servidor, ao vivo.
 */

export type ApiId = 'cep' | 'dolar';

export interface McpApi {
  id: ApiId;
  name: string;
  provider: string;
  docsUrl: string;
  summary: string;
  toolName: string;
  request: string;
  rawInput: { label: string; placeholder: string; initial: string; hint: string };
  /** O que, na resposta crua, atrapalharia um agente. */
  gotchas: string[];
  adapter: string;
  question: string;
  sampleArguments: Record<string, unknown>;
}

export const MCP_APIS: McpApi[] = [
  {
    id: 'cep',
    name: 'Consulta de CEP',
    provider: 'ViaCEP',
    docsUrl: 'https://viacep.com.br',
    summary: 'Endereço de um CEP pela base dos Correios. Gratuita, sem chave.',
    toolName: 'consultar_cep',
    request: 'GET https://viacep.com.br/ws/{cep}/json/',
    rawInput: {
      label: 'CEP',
      placeholder: '01310100',
      initial: '01310100',
      hint: 'Teste também 99999999 (não existe) e 123 (formato errado).',
    },
    gotchas: [
      'CEP que não existe volta HTTP 200 com {"erro": "true"}: parece sucesso.',
      'CEP mal digitado volta uma página HTML de erro 400, não JSON.',
      'Vêm campos que não servem à conversa: ibge, gia, siafi, ddd.',
      'Nada na API diz ao modelo para que ela serve nem o que é um CEP válido.',
    ],
    adapter: `async run({ cep }) {
  // 1. Só 8 dígitos: o resto a API responde com uma página HTML
  const digits = String(cep).replace(/\\D/g, '');
  if (digits.length !== 8) return erro('CEP inválido. Peça 8 dígitos.');

  const body = await getJson(\`https://viacep.com.br/ws/\${digits}/json/\`);

  // 2. HTTP 200 com {"erro": "true"} vira um "não encontrado" explícito
  if (body.erro) return { encontrado: false, mensagem: 'CEP não encontrado.' };

  // 3. Só o que serve à conversa
  return {
    encontrado: true, cep: body.cep, logradouro: body.logradouro,
    bairro: body.bairro, cidade: body.localidade, uf: body.uf, regiao: body.regiao,
  };
}`,
    question: 'Meu CEP é 01310-100. Em que bairro eu moro?',
    sampleArguments: { cep: '01310-100' },
  },
  {
    id: 'dolar',
    name: 'Cotação do dólar',
    provider: 'Banco Central do Brasil (PTAX)',
    docsUrl: 'https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios',
    summary: 'Cotação oficial do dólar, um boletim por dia útil. Gratuita, sem chave.',
    toolName: 'cotacao_dolar',
    request: "GET https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarDia(dataCotacao=@dataCotacao)?@dataCotacao='MM-DD-AAAA'&$format=json",
    rawInput: {
      label: 'Data (MM-DD-AAAA)',
      placeholder: '12-16-2026',
      initial: '',
      hint: 'Vazio pede os últimos 10 dias e fica com o boletim mais recente. Teste um sábado para ver a lista vazia.',
    },
    gotchas: [
      'A data vai no formato americano MM-DD-AAAA, entre aspas, dentro de uma URL OData.',
      'Fim de semana e feriado voltam {"value": []}: uma lista vazia, sem explicação.',
      'Para "a cotação de hoje" é preciso pedir um período e ordenar: o boletim só sai por volta das 13h.',
      'O horário vem sem fuso: "2026-12-17 13:10:25.413193".',
    ],
    adapter: `async run({ data }) {
  // 1. O agente fala AAAA-MM-DD; a API quer MM-DD-AAAA entre aspas na URL
  const url = data
    ? ptaxDia(\`\${mes}-\${dia}-\${ano}\`)
    : ptaxUltimosDezDias();           // "hoje" = boletim mais recente
  const { value } = await getJson(url);

  // 2. Lista vazia vira uma frase que o modelo entende
  if (value.length === 0)
    return { disponivel: false, mensagem: 'Sem boletim nesse dia (fim de semana ou feriado).' };

  // 3. Nomes em português e horário com fuso
  const [dia, hora] = value[0].dataHoraCotacao.split(' ');
  return {
    disponivel: true, data: dia, horario: \`\${hora.slice(0, 5)} (Brasília)\`,
    compra: value[0].cotacaoCompra, venda: value[0].cotacaoVenda,
  };
}`,
    question: 'Quanto está o dólar hoje? Quanto dá US$ 250 em reais?',
    sampleArguments: {},
  },
];
