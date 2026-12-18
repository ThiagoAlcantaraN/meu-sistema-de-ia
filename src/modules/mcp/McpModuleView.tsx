import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Layers,
  Lightbulb,
  Loader2,
  MapPin,
  Play,
  Plug,
  Repeat,
  Search,
  Server,
  ShieldCheck,
  Shuffle,
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { MCP_APIS, type ApiId, type McpApi } from './mcpCatalog';
import { mcpApi, type AgentStep, type ClaudeTool, type RawCall } from './mcpApi';

interface McpModuleViewProps {
  onBackHome: () => void;
}

const API_ICONS: Record<ApiId, React.ElementType> = { cep: MapPin, dolar: Globe };
const json = (value: unknown) => JSON.stringify(value, null, 2);

// ---------------------------------------------------------------------------
// Peças
// ---------------------------------------------------------------------------

const CodeBlock: React.FC<{ title: string; code: string; meta?: string }> = ({ title, code, meta }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* sem permissão: o texto continua visível para copiar à mão */
    }
  };
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
      <div className="flex items-center justify-between gap-2 border-b border-slate-700 px-3 py-1.5">
        <span className="min-w-0 truncate text-[11px] font-medium text-slate-200">{title}</span>
        <span className="flex shrink-0 items-center gap-2">
          {meta && <span className="font-mono text-[10px] text-slate-400">{meta}</span>}
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </span>
      </div>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-[10px] leading-relaxed text-slate-100">{code}</pre>
    </div>
  );
};

const Step: React.FC<{ n: number; icon: React.ElementType; title: string; lead: React.ReactNode; children: React.ReactNode }> = ({
  n,
  icon: Icon,
  title,
  lead,
  children,
}) => (
  <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby={`mcp-step-${n}`}>
    <div className="flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-xs font-semibold text-white">
        {n}
      </span>
      <div className="min-w-0">
        <h2 id={`mcp-step-${n}`} className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />
          {title}
        </h2>
        <div className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600">{lead}</div>
      </div>
    </div>
    <div className="mt-4 space-y-4">{children}</div>
  </section>
);

const RunButton: React.FC<{ busy: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }> = ({
  busy,
  onClick,
  children,
  disabled,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={busy || disabled}
    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
  >
    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
    {children}
  </button>
);

const ErrorText: React.FC<{ text: string | null }> = ({ text }) =>
  text ? <p className="text-[11px] text-rose-700">{text}</p> : null;

// ---------------------------------------------------------------------------
// 1. A API pura
// ---------------------------------------------------------------------------

const RawStep: React.FC<{ api: McpApi }> = ({ api }) => {
  const [value, setValue] = useState(api.rawInput.initial);
  const [call, setCall] = useState<RawCall | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setCall(await mcpApi.raw(api.id, value));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Step
      n={1}
      icon={Globe}
      title="A API pura"
      lead={
        <>
          Comecei pela API do jeito que o {api.provider} entrega: uma URL que devolve JSON, feita para um programador ler a
          documentação e escrever o código. Um modelo de linguagem não chama URL nenhuma sozinho.
        </>
      }
    >
      <p className="break-all rounded-md bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200">{api.request}</p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_3fr]">
        <div className="min-w-0 space-y-3">
          <div>
            <label htmlFor={`raw-${api.id}`} className="text-[11px] font-medium text-slate-700">
              {api.rawInput.label}
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id={`raw-${api.id}`}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && run()}
                placeholder={api.rawInput.placeholder}
                className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs focus:border-slate-500 focus:outline-none"
              />
              <RunButton busy={busy} onClick={run}>
                Chamar a API
              </RunButton>
            </div>
            <p className="mt-1 text-[10px] text-slate-500">{api.rawInput.hint}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-700">O que encontrei nessa resposta que atrapalha um agente</p>
            <ul className="mt-1 space-y-1">
              {api.gotchas.map((g) => (
                <li key={g} className="flex gap-1.5 text-[11px] leading-relaxed text-slate-600">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                  {g}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <ErrorText text={error} />
          {call ? (
            <CodeBlock
              title={`HTTP ${call.status} · ${call.contentType.split(';')[0] || 'sem tipo'}`}
              meta={`${call.ms} ms`}
              code={typeof call.body === 'string' ? call.body : json(call.body)}
            />
          ) : (
            <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-[11px] text-slate-500">
              Chame a API para ver a resposta crua, ao vivo.
            </p>
          )}
        </div>
      </div>
    </Step>
  );
};

// ---------------------------------------------------------------------------
// 2. A tradução para o agente (tool)
// ---------------------------------------------------------------------------

const StepLine: React.FC<{ icon: React.ElementType; who: string; tone: string; children: React.ReactNode }> = ({
  icon: Icon,
  who,
  tone,
  children,
}) => (
  <li className="flex gap-2.5">
    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
    </span>
    <div className="min-w-0 flex-1">
      <p className="text-[11px] font-semibold text-slate-800">{who}</p>
      <div className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{children}</div>
    </div>
  </li>
);

const Payload: React.FC<{ value: unknown }> = ({ value }) => (
  <pre className="mt-1 whitespace-pre-wrap break-words rounded-md bg-slate-50 p-2 font-mono text-[10px] text-slate-700 ring-1 ring-slate-200">{json(value)}</pre>
);

const ToolStep: React.FC<{ api: McpApi; tool: ClaudeTool | null; claudeConfigured: boolean }> = ({ api, tool, claudeConfigured }) => {
  const [question, setQuestion] = useState(api.question);
  const [result, setResult] = useState<{ steps: AgentStep[]; model: string; usage: { input: number; output: number } } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await mcpApi.agent(api.toolName, question));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Step
      n={2}
      icon={Wrench}
      title="A tradução para o agente: uma tool"
      lead={
        <>
          Aqui o modelo não chama a API. Entrego a ele uma <strong className="font-semibold text-slate-800">definição</strong> da
          ferramenta e, quando precisa dela, ele responde com um pedido estruturado (<code className="font-mono">tool_use</code>)
          com os argumentos. Quem chama a API é o código do app, num <strong className="font-semibold text-slate-800">adaptador</strong>{' '}
          que montei para limpar a entrada e a resposta. Definição + adaptador = a tradução.
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <p className="text-[11px] font-medium text-slate-700">a) A definição: o que o modelo lê</p>
          <p className="text-[10px] leading-relaxed text-slate-500">
            Mando no campo <code className="font-mono">tools</code> de cada chamada à API do Claude. Escrevi a{' '}
            <code className="font-mono">description</code> para o modelo decidir quando usar a tool; o{' '}
            <code className="font-mono">input_schema</code> (JSON Schema) diz que argumentos mandar.
          </p>
          {tool ? (
            <CodeBlock title="Definição enviada ao Claude (ao vivo)" code={json(tool)} />
          ) : (
            <p className="text-[11px] text-slate-500">Carregando a definição…</p>
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-[11px] font-medium text-slate-700">b) O adaptador: o código que roda no app</p>
          <p className="text-[10px] leading-relaxed text-slate-500">
            Nele resolvi o que atrapalhava na etapa 1. Versão resumida; o código inteiro está em{' '}
            <code className="font-mono">server/mcp/tools.ts</code>.
          </p>
          <CodeBlock title={`${api.toolName}.run()`} code={api.adapter} />
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 p-4">
        <p className="text-[11px] font-medium text-slate-700">c) Funcionando: uma conversa com o Claude usando só essa tool</p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            aria-label="Mensagem para o Claude"
            value={question}
            maxLength={300}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && run()}
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-slate-500 focus:outline-none"
          />
          <RunButton busy={busy} onClick={run} disabled={!claudeConfigured || !question.trim()}>
            Perguntar ao Claude
          </RunButton>
        </div>
        {!claudeConfigured && <p className="mt-1 text-[10px] text-amber-700">ANTHROPIC_API_KEY não configurada no servidor.</p>}
        <ErrorText text={error} />
        {result && (
          <ol className="mt-4 space-y-3">
            <StepLine icon={User} who="Pessoa" tone="bg-slate-100 text-slate-700">
              “{question}”
            </StepLine>
            {result.steps.map((step, i) =>
              step.kind === 'tool_use' ? (
                <StepLine key={i} icon={Bot} who="Claude pede a tool (tool_use)" tone="bg-violet-100 text-violet-700">
                  Não responde ainda: devolve o nome <code className="font-mono">{step.name}</code> e os argumentos que tirou da
                  frase.
                  <Payload value={step.input} />
                </StepLine>
              ) : step.kind === 'tool_result' ? (
                <StepLine key={i} icon={Wrench} who={`O app roda o adaptador e devolve (tool_result) · ${step.ms} ms`} tone="bg-amber-100 text-amber-700">
                  Chamou a API, limpou a resposta e mandou isto de volta ao Claude{step.isError ? ', marcado como erro' : ''}:
                  <Payload value={step.content} />
                </StepLine>
              ) : (
                <StepLine key={i} icon={Bot} who="Claude responde" tone="bg-blue-100 text-blue-700">
                  <span className="text-xs text-slate-900">{step.text.replace(/\*\*/g, '')}</span>
                </StepLine>
              )
            )}
            <li className="pl-8 text-[10px] text-slate-400">
              {result.model} · {result.usage.input} tokens de entrada, {result.usage.output} de saída, somando as chamadas
            </li>
          </ol>
        )}
      </div>

      <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
        Até aqui, essa tradução vive <strong className="font-semibold">dentro deste app</strong>. Outro agente (outro sistema, o Claude
        Desktop, o Cursor, o agente de um parceiro) não enxerga nada disso: para usar a mesma API, teria que copiar a definição e o
        adaptador para dentro dele, e manter as cópias iguais.
      </p>
    </Step>
  );
};

// ---------------------------------------------------------------------------
// 3. O servidor MCP
// ---------------------------------------------------------------------------

type Exchange = { request: Record<string, unknown>; status: number; ms: number; response: unknown };

const McpStep: React.FC<{ api: McpApi }> = ({ api }) => {
  const [list, setList] = useState<Exchange | null>(null);
  const [call, setCall] = useState<Exchange | null>(null);
  const [busy, setBusy] = useState<'list' | 'call' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endpoint = `${window.location.origin}/mcp`;
  const command = `claude mcp add --transport http meu-sistema-de-ia ${endpoint}`;

  const send = async (which: 'list' | 'call') => {
    const request =
      which === 'list'
        ? { jsonrpc: '2.0', id: 1, method: 'tools/list' }
        : { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: api.toolName, arguments: api.sampleArguments } };
    setBusy(which);
    setError(null);
    try {
      const res = await mcpApi.rpc(request);
      const exchange = { request, status: res.status, ms: res.ms, response: res.body };
      if (which === 'list') setList(exchange);
      else setCall(exchange);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const ExchangeView: React.FC<{ value: Exchange | null; empty: string }> = ({ value, empty }) =>
    value ? (
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <CodeBlock title="O agente manda" code={json(value.request)} meta="POST /mcp" />
        <CodeBlock title="O servidor MCP responde" code={json(value.response)} meta={`HTTP ${value.status} · ${value.ms} ms`} />
      </div>
    ) : (
      <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">{empty}</p>
    );

  return (
    <Step
      n={3}
      icon={Server}
      title="O servidor MCP: a tradução publicada para qualquer agente"
      lead={
        <>
          Coloquei a mesma definição e o mesmo adaptador da etapa 2 atrás de um servidor que fala o{' '}
          <strong className="font-semibold text-slate-800">Model Context Protocol</strong>, no endereço{' '}
          <code className="break-all font-mono text-slate-800">{endpoint}</code>. O protocolo é JSON-RPC 2.0 por HTTP: o agente
          pergunta o que existe (<code className="font-mono">tools/list</code>) e pede para rodar (
          <code className="font-mono">tools/call</code>). Quem conecta não escreve tradução nenhuma.
        </>
      }
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <RunButton busy={busy === 'list'} onClick={() => send('list')}>
            tools/list
          </RunButton>
          <span className="text-[11px] text-slate-500">
            O catálogo: é por ele que um agente descobre as tools. O schema se chama{' '}
            <code className="font-mono">inputSchema</code> aqui e <code className="font-mono">input_schema</code> na API do Claude:
            o cliente MCP de cada agente converte para o formato do seu modelo.
          </span>
        </div>
        <ExchangeView value={list} empty="Peça o catálogo ao servidor MCP, ao vivo." />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <RunButton busy={busy === 'call'} onClick={() => send('call')}>
            tools/call · {api.toolName}
          </RunButton>
          <span className="text-[11px] text-slate-500">
            O agente pede para rodar a tool; o servidor roda o adaptador e devolve o resultado em{' '}
            <code className="font-mono">content</code> (texto para o modelo) e <code className="font-mono">structuredContent</code>{' '}
            (JSON).
          </span>
        </div>
        <ExchangeView value={call} empty="Rode a tool pelo protocolo, ao vivo." />
      </div>
      <ErrorText text={error} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
            <Plug className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Como outro agente conecta
          </p>
          <CodeBlock title="Claude Code (terminal)" code={command} />
          <p className="text-[10px] leading-relaxed text-slate-500">
            No Claude (site ou app), em Conectores, adicionando um conector personalizado com a URL{' '}
            <code className="break-all font-mono">{endpoint}</code>. Qualquer outro cliente MCP usa a mesma URL.
          </p>
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-[11px] font-medium text-slate-700">Sem MCP × com MCP</p>
          <div className="grid grid-cols-2 gap-2 text-[11px] leading-relaxed">
            <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
              <p className="font-semibold text-slate-800">Tool dentro do app</p>
              <p className="mt-1 text-slate-600">Cada agente tem a sua cópia da tradução. 3 agentes × 2 APIs = 6 traduções para manter.</p>
            </div>
            <div className="rounded-lg bg-emerald-50 p-3 ring-1 ring-emerald-200">
              <p className="font-semibold text-emerald-900">Servidor MCP</p>
              <p className="mt-1 text-emerald-900/80">
                Uma tradução por API, num lugar só. Mudou a API? Corrige no servidor e todos os agentes recebem.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Step>
  );
};

// ---------------------------------------------------------------------------
// Por que MCP
// ---------------------------------------------------------------------------

/** here: o que nesta tela mostra a razão; null quando a demonstração não cobre. */
const REASONS: { icon: React.ElementType; title: string; text: string; here: string | null }[] = [
  {
    icon: Repeat,
    title: 'Uma tradução, vários agentes',
    text: 'Sem MCP, cada agente tem a sua cópia da tradução de cada API: 3 agentes × 2 APIs = 6 integrações (M × N). Com MCP, são 3 clientes + 2 servidores (M + N).',
    here: 'Etapa 3: a tool da etapa 2, publicada em /mcp.',
  },
  {
    icon: Search,
    title: 'Descoberta',
    text: 'O agente pergunta ao servidor o que existe. Uma tool nova no servidor aparece para todos os agentes conectados, sem mudar nada neles.',
    here: 'O botão tools/list da etapa 3.',
  },
  {
    icon: KeyRound,
    title: 'Credenciais isoladas',
    text: 'A chave da API fica no servidor MCP. Nem o agente nem o modelo a veem: eles só pedem a tool e recebem o resultado.',
    here: 'Não aparece: ViaCEP e PTAX não usam chave. Numa API com chave, ela ficaria só em server/mcp.',
  },
  {
    icon: Users,
    title: 'Dono e manutenção',
    text: 'Quem conhece a API (o time do sistema) mantém o servidor. Quem faz o agente só conecta. Mudou a API? Corrige num lugar e todos recebem.',
    here: null,
  },
  {
    icon: ShieldCheck,
    title: 'Controle num ponto só',
    text: 'Permissão por usuário (o MCP prevê login por OAuth), limite de uso, auditoria de cada chamada e marcação de "só leitura" ficam no servidor, não espalhados em cada agente.',
    here: 'Limite de 300 chamadas por hora por IP e as tools marcadas como só leitura (readOnlyHint). Sem login nem auditoria aqui.',
  },
  {
    icon: Shuffle,
    title: 'Independência de fornecedor',
    text: 'O mesmo servidor serve Claude, ChatGPT, Cursor ou um agente próprio. Trocar de modelo não obriga a refazer as integrações.',
    here: 'O comando de conexão da etapa 3 vale para qualquer cliente MCP.',
  },
  {
    icon: Layers,
    title: 'Mais que ferramentas',
    text: 'Além de tools (ações), o protocolo publica resources (dados para ler, como documentos) e prompts (instruções prontas que o usuário escolhe).',
    here: 'Não aparece: este servidor publica só tools.',
  },
];

const WhyMcp: React.FC = () => (
  <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="why-mcp">
    <h2 id="why-mcp" className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
      <Lightbulb className="h-4 w-4 text-slate-500" aria-hidden="true" />
      Por que escolhi MCP, além de reaproveitar a tradução
    </h2>
    <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600">
      O modelo nunca chama a API: quem chama é o código, no app (etapa 2) ou no servidor MCP (etapa 3). O MCP padroniza onde
      esse código mora e como os agentes chegam até ele. Em cada razão abaixo indico se mostrei isso nesta tela.
    </p>
    <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {REASONS.map(({ icon: Icon, title, text, here }) => (
        <li key={title} className="flex flex-col rounded-lg border border-slate-200 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Icon className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            {title}
          </p>
          <p className="mt-1 flex-1 text-[11px] leading-relaxed text-slate-600">{text}</p>
          <p className={`mt-2 border-t border-slate-100 pt-2 text-[10px] leading-relaxed ${here ? 'text-slate-500' : 'text-slate-400'}`}>
            <span className="font-medium">Nesta tela:</span> {here ?? 'é uma razão de organização, não aparece numa demonstração.'}
          </p>
        </li>
      ))}
      <li className="flex flex-col rounded-lg border border-amber-200 bg-amber-50/60 p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
          <CircleAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Quando não vale a pena
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-amber-900/80">
          Com um agente só, uma API só, ou num protótipo, eu ficaria com a tool dentro do app (etapa 2). O MCP acrescenta um servidor
          para manter, um salto de rede a mais e um ponto a proteger. E conectar um servidor MCP de terceiros é confiar nele: o que
          as tools devolvem entra no contexto do modelo e pode trazer instruções maliciosas (prompt injection).
        </p>
      </li>
    </ul>
  </section>
);

// ---------------------------------------------------------------------------
// Tela
// ---------------------------------------------------------------------------

export const McpModuleView: React.FC<McpModuleViewProps> = ({ onBackHome }) => {
  const [apiId, setApiId] = useState<ApiId>('cep');
  const [tools, setTools] = useState<ClaudeTool[]>([]);
  const [claudeConfigured, setClaudeConfigured] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const api = MCP_APIS.find((a) => a.id === apiId) ?? MCP_APIS[0];

  useEffect(() => {
    mcpApi
      .tools()
      .then((r) => {
        setTools(r.claudeTools);
        setClaudeConfigured(r.claudeConfigured);
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
          <button type="button" onClick={onBackHome} className="inline-flex items-center gap-1 transition-colors hover:text-slate-900">
            <ArrowLeft className="h-3 w-3" />
            Home
          </button>
          <span aria-hidden="true">/</span>
          <span>MCP</span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">MCP: de uma API a uma ferramenta para qualquer agente</h1>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600">
          Peguei duas APIs públicas de verdade e montei cada uma em três camadas: a API pura, a tradução que deixa um agente usá-la (uma tool) e o
          servidor MCP que publica essa tradução para qualquer agente. Tudo abaixo roda ao vivo.
        </p>
        <ErrorText text={loadError} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="APIs" className="lg:sticky lg:top-28 lg:self-start">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">APIs</p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {MCP_APIS.map((a) => {
              const Icon = API_ICONS[a.id];
              const active = a.id === apiId;
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setApiId(a.id)}
                    aria-current={active ? 'true' : undefined}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {a.name}
                    </span>
                    <span className={`mt-0.5 block text-[11px] ${active ? 'text-slate-300' : 'text-slate-500'}`}>{a.provider}</span>
                    <span className={`mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      <Wrench className="h-3 w-3" aria-hidden="true" />
                      {a.toolName}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <a
            href={api.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1 text-[11px] text-blue-700 hover:underline"
          >
            Documentação do {api.provider.split(' (')[0]} <ExternalLink className="h-3 w-3" />
          </a>
          <div className="mt-4 hidden items-center gap-1 text-[10px] text-slate-400 lg:flex">
            API pura <ArrowRight className="h-3 w-3" /> tool <ArrowRight className="h-3 w-3" /> servidor MCP
          </div>
        </nav>

        <div className="min-w-0 space-y-5" key={api.id}>
          <p className="text-xs text-slate-600">
            <strong className="font-semibold text-slate-900">{api.name}</strong> · {api.summary}
          </p>
          <RawStep api={api} />
          <ToolStep api={api} tool={tools.find((t) => t.name === api.toolName) ?? null} claudeConfigured={claudeConfigured} />
          <McpStep api={api} />
        </div>
      </div>

      <WhyMcp />
    </div>
  );
};
