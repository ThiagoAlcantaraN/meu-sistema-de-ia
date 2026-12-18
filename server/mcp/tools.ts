/**
 * A tradução das APIs para um agente de IA: cada tool tem um nome, uma
 * descrição que o modelo lê para decidir quando usá-la, um contrato de entrada
 * em JSON Schema e o código que chama a API e devolve só o que interessa.
 *
 * As mesmas definições servem às duas formas de uso:
 * - dentro do app, mandadas direto ao Claude (routes/mcp.ts, /api/mcp/agent);
 * - publicadas pelo servidor MCP (server.ts, /mcp), para qualquer agente.
 */
import { callPtax, callViaCep, olindaDate, ptaxDayUrl, ptaxLatestUrl } from './apis';

export interface ToolResult {
  /** O que volta para o modelo. */
  data: Record<string, unknown>;
  /** true quando a entrada estava errada ou a API falhou: o modelo pode corrigir e tentar de novo. */
  isError: boolean;
}

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (input: Record<string, unknown>) => Promise<ToolResult>;
}

const fail = (mensagem: string): ToolResult => ({ data: { erro: mensagem }, isError: true });

export const consultarCep: ToolDefinition = {
  name: 'consultar_cep',
  title: 'Consultar CEP',
  description:
    'Busca o endereço de um CEP brasileiro (logradouro, bairro, cidade, UF e região) na base dos Correios, via ViaCEP. ' +
    'Use quando a pessoa informar um CEP ou quando precisar saber a cidade ou a região dela.',
  inputSchema: {
    type: 'object',
    properties: {
      cep: { type: 'string', description: 'CEP com 8 dígitos, com ou sem hífen. Exemplo: 01310-100.' },
    },
    required: ['cep'],
    additionalProperties: false,
  },
  async run(input) {
    // 1. Limpa a entrada: a API só aceita 8 dígitos e devolve uma página HTML para o resto.
    const digits = String(input.cep ?? '').replace(/\D/g, '');
    if (digits.length !== 8) return fail(`CEP inválido: "${input.cep}". Peça um CEP com 8 dígitos.`);

    const call = await callViaCep(digits);
    if (call.status !== 200 || typeof call.body !== 'object' || call.body === null)
      return fail(`O ViaCEP não respondeu como esperado (HTTP ${call.status}).`);

    // 2. CEP que não existe volta com HTTP 200 e {"erro": "true"}: vira um "não encontrado" explícito.
    const body = call.body as Record<string, string>;
    if (body.erro) return { data: { encontrado: false, cep: digits, mensagem: 'CEP não encontrado na base dos Correios.' }, isError: false };

    // 3. Devolve só o que serve à conversa: gia, siafi, ibge e ddd ficam de fora.
    return {
      data: {
        encontrado: true,
        cep: body.cep,
        logradouro: body.logradouro || null,
        bairro: body.bairro || null,
        cidade: body.localidade,
        uf: body.uf,
        estado: body.estado,
        regiao: body.regiao,
      },
      isError: false,
    };
  },
};

export const cotacaoDolar: ToolDefinition = {
  name: 'cotacao_dolar',
  title: 'Cotação do dólar (PTAX)',
  description:
    'Devolve a cotação oficial do dólar em reais (PTAX do Banco Central): taxa de compra, de venda, e a data e hora do boletim. ' +
    'Sem data, traz o boletim mais recente. O Banco Central publica um boletim por dia útil, por volta das 13h.',
  inputSchema: {
    type: 'object',
    properties: {
      data: {
        type: 'string',
        description: 'Dia da cotação no formato AAAA-MM-DD. Omita para a cotação mais recente.',
        pattern: '^\\d{4}-\\d{2}-\\d{2}$',
      },
    },
    additionalProperties: false,
  },
  async run(input) {
    let url: string;
    if (input.data !== undefined && input.data !== '') {
      // 1. A API do Banco Central quer MM-DD-AAAA entre aspas na URL; o agente fala AAAA-MM-DD.
      const m = String(input.data).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return fail(`Data inválida: "${input.data}". Use AAAA-MM-DD.`);
      url = ptaxDayUrl(`${m[2]}-${m[3]}-${m[1]}`);
    } else {
      url = ptaxLatestUrl();
    }

    const call = await callPtax(url);
    const rows = (call.body as { value?: { cotacaoCompra: number; cotacaoVenda: number; dataHoraCotacao: string }[] })?.value;
    if (call.status !== 200 || !Array.isArray(rows)) return fail(`O Banco Central não respondeu como esperado (HTTP ${call.status}).`);

    // 2. Lista vazia quer dizer fim de semana ou feriado: o agente recebe isso escrito, não um [] mudo.
    if (rows.length === 0)
      return {
        data: { disponivel: false, data: input.data, mensagem: 'Sem boletim PTAX nesse dia (fim de semana ou feriado). Tente o dia útil anterior.' },
        isError: false,
      };

    // 3. Horário com fuso explícito e nomes em português.
    const row = rows[0];
    const [day, time] = row.dataHoraCotacao.split(' ');
    return {
      data: {
        disponivel: true,
        data: day,
        horario: `${time.slice(0, 5)} (Brasília)`,
        compra: row.cotacaoCompra,
        venda: row.cotacaoVenda,
        moeda: 'BRL por 1 USD',
        fonte: 'Banco Central do Brasil, PTAX',
      },
      isError: false,
    };
  },
};

export const TOOLS: ToolDefinition[] = [consultarCep, cotacaoDolar];
export const findTool = (name: string) => TOOLS.find((t) => t.name === name);

/** Para a tela: o mesmo "hoje" que a tool usaria, no formato da API. */
export const todayForOlinda = () => olindaDate(new Date());
