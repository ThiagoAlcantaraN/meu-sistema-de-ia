/**
 * Cards de estudo, um conceito por card (regras do CARDS.md da Skill
 * spaced-repetition): os pontos são o gabarito, 3 ou 4 fatos verificáveis que
 * dizem o que é, por que existe e o custo ou limite principal.
 *
 * Ficam no servidor: o navegador só vê as perguntas geradas a partir deles.
 * O id é estável (o progresso no banco aponta para ele); não renomeie.
 */

import { GUIDE_CARDS, GUIDE_TOPICS, type GuideTrack } from './guideCards';

type ScreenPage = 'home' | 'readme' | 'architecture' | 'tasks' | 'rag' | 'mcp' | 'fine-tuning' | 'skills';
/** Trilhas fixas: as telas do site e as do guia de entrevista. As do mentor ('vaga:<id>', 'entrevistas') vêm do banco. */
export type StudyPage = ScreenPage | GuideTrack;

export interface StudyCard {
  id: string;
  /** A trilha do card: uma StudyPage ou uma trilha criada pelo mentor. */
  page: string;
  topic: string;
  title: string;
  points: string[];
  source: string;
  /** Só nos cards do mentor; a área dos fixos está em levels.ts. */
  area?: string | null;
}

export const PAGE_TOPICS: Record<StudyPage, string> = {
  home: 'Fundamentos de IA generativa',
  readme: 'Engenharia de prompts e de contexto',
  architecture: 'Arquitetura e deploy',
  tasks: 'Produto e método ágil',
  rag: 'RAG',
  mcp: 'Agentes, tools e MCP',
  'fine-tuning': 'Fine-tuning',
  skills: 'Claude Code e Skills',
  ...GUIDE_TOPICS,
};

/** Subtítulo de cada trilha fixa na tabela de desempenho. */
export const PAGE_LABELS: Record<StudyPage, string> = {
  home: 'Tela Home',
  readme: 'Tela Readme',
  architecture: 'Tela Arquitetura',
  tasks: 'Tela Gestão de tarefas',
  rag: 'Tela RAG',
  mcp: 'Tela MCP',
  'fine-tuning': 'Tela Fine-tuning',
  skills: 'Tela Skills',
  'guia-ia': 'Guia de entrevista',
  'guia-sw': 'Guia de entrevista',
  'guia-python': 'Guia de entrevista',
};

const card = (page: ScreenPage, id: string, title: string, points: string[], source: string): StudyCard => ({
  id,
  page,
  topic: PAGE_TOPICS[page],
  title,
  points,
  source,
});

const SCREEN_CARDS: StudyCard[] = [
  // ── Home · Fundamentos ────────────────────────────────────────────────
  card('home', 'tokens-janela-de-contexto', 'Tokens e janela de contexto', [
    'O modelo lê e gera texto em tokens, pedaços de palavra; custo e limites são contados em tokens, não em caracteres.',
    'A janela de contexto é o total de tokens que cabe numa chamada: instruções, histórico, documentos e a resposta.',
    'Contexto grande não é de graça: aumenta custo e latência, e informação relevante no meio de muito texto pode ser menos usada.',
  ], 'https://docs.claude.com/en/docs/build-with-claude/context-windows'),
  card('home', 'embeddings', 'Embeddings', [
    'Um embedding é um vetor de números que representa o significado de um texto.',
    'Textos com significado parecido ficam próximos no espaço vetorial, medidos por similaridade de cosseno.',
    'Permitem buscar por significado mesmo sem as mesmas palavras, mas erram em termos exatos como siglas, códigos e números.',
    'O modelo de embedding da pergunta tem que ser o mesmo dos documentos, senão os vetores não são comparáveis.',
  ], 'https://docs.cohere.com/docs/embeddings'),
  card('home', 'alucinacao-e-grounding', 'Alucinação e aterramento (grounding)', [
    'Alucinação é o modelo afirmar com confiança algo que não está nos dados nem é verdade.',
    'Acontece porque o modelo gera o texto mais provável, não consulta fatos por conta própria.',
    'Aterrar a resposta em trechos recuperados, pedir citação e permitir dizer "não sei" reduzem o problema.',
    'Verificar a resposta contra as fontes depois de gerada pega o que ainda escapou.',
  ], 'https://docs.claude.com/en/docs/test-and-evaluate/strengthen-guardrails/reduce-hallucinations'),
  card('home', 'rag-vs-fine-tuning-vs-tools', 'RAG, fine-tuning ou tools: quando usar cada um', [
    'RAG traz conhecimento que muda ou é privado para dentro do prompt na hora da pergunta, com fonte citável.',
    'Fine-tuning ajusta comportamento, formato e estilo nos pesos; é ruim para fatos que mudam.',
    'Tools (e MCP) dão ao modelo acesso a dados ao vivo e a ações em sistemas externos.',
    'Na prática se combinam: o fine-tuning cuida da forma e o RAG ou as tools cuidam do fato.',
  ], 'https://docs.claude.com/en/docs/about-claude/use-case-guides/overview'),

  // ── Readme · Prompt e contexto ────────────────────────────────────────
  card('readme', 'system-prompt', 'Prompt de sistema', [
    'O prompt de sistema define papel, regras e formato que valem para a conversa inteira.',
    'Instruções claras e o porquê delas funcionam melhor que regras soltas em maiúsculas.',
    'Exemplos (few-shot) mostram o formato esperado melhor que uma descrição longa.',
  ], 'https://docs.claude.com/en/docs/build-with-claude/prompt-engineering/overview'),
  card('readme', 'saida-estruturada', 'Saída estruturada (JSON schema)', [
    'Com saída estruturada, a resposta do modelo segue um JSON schema que o código consegue ler sem parse frágil.',
    'A API restringe a geração ao schema, então campos obrigatórios e tipos vêm sempre certos.',
    'O schema não garante que o conteúdo esteja correto, só a forma; ainda é preciso validar o significado.',
  ], 'https://docs.claude.com/en/docs/build-with-claude/structured-outputs'),
  card('readme', 'prompt-caching', 'Prompt caching', [
    'O cache reaproveita um prefixo do prompt já processado (instruções, documentos) entre chamadas.',
    'A leitura do cache custa uma fração do preço normal de entrada e reduz a latência.',
    'É por prefixo exato: qualquer mudança antes do ponto de cache, como uma data no prompt de sistema, invalida tudo depois.',
  ], 'https://docs.claude.com/en/docs/build-with-claude/prompt-caching'),
  card('readme', 'cache-semantico', 'Cache semântico', [
    'Guarda respostas prontas e as reaproveita quando outra pergunta pede a mesma coisa, pulando busca e geração; prompt caching só barateia a entrada, e o modelo ainda gera a resposta.',
    'Acha perguntas parecidas pelo embedding, mas similaridade alta não garante que sejam a mesma: p99 e p95 ficam quase iguais no espaço vetorial.',
    'O maior risco é o falso positivo; por isso um modelo pequeno confirma antes de entregar.',
    'A chave precisa levar o perfil de acesso e a versão dos documentos, senão vaza dado ou devolve resposta velha.',
  ], 'https://redis.io/docs/latest/develop/ai/redisvl/user_guide/llmcache/'),
  card('readme', 'llm-como-juiz', 'LLM como juiz (avaliação)', [
    'Um segundo modelo avalia a resposta do primeiro contra um critério escrito, como fidelidade às fontes.',
    'Permite medir qualidade em escala onde não há resposta exata para comparar.',
    'O juiz também erra: precisa de critério claro, de um rótulo simples e de ser conferido contra notas humanas.',
  ], 'https://docs.claude.com/en/docs/test-and-evaluate/develop-tests'),

  // ── Arquitetura ──────────────────────────────────────────────────────
  card('architecture', 'monolito-modular', 'Monólito modular', [
    'Uma única aplicação implantável, com o código dividido em módulos de fronteiras claras.',
    'Evita o custo operacional de microsserviços (rede, deploy, observabilidade) enquanto o time e a carga são pequenos.',
    'As fronteiras dependem de disciplina, não de isolamento físico; um módulo pode virar serviço quando precisar escalar sozinho.',
  ], 'https://martinfowler.com/bliki/MonolithFirst.html'),
  card('architecture', 'adr', 'ADR (Architecture Decision Record)', [
    'Um ADR registra uma decisão de arquitetura: contexto, decisão, consequências e alternativas.',
    'Serve para quem chega depois entender o porquê, não só o quê.',
    'É curto e imutável: uma decisão nova substitui a antiga em vez de editá-la.',
  ], 'https://adr.github.io/'),
  card('architecture', 'oidc-deploy', 'Deploy sem segredo com OIDC', [
    'No OIDC, o GitHub Actions troca um token de identidade de curta duração por um token de acesso na nuvem.',
    'Não há senha nem chave de longa duração guardada no repositório.',
    'A nuvem confia só no repositório e na branch configurados na credencial federada.',
  ], 'https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/about-security-hardening-with-openid-connect'),
  card('architecture', 'chaves-no-backend', 'Chaves de IA só no backend', [
    'Chave de API no front-end fica exposta a qualquer visitante no código do navegador.',
    'O servidor guarda a chave em variável de ambiente e é o único que chama a API do modelo.',
    'O servidor também aplica limite de requisições por IP, porque cada chamada custa dinheiro.',
  ], 'https://docs.claude.com/en/api/overview'),

  // ── Gestão de tarefas ────────────────────────────────────────────────
  card('tasks', 'historia-e-criterios', 'História de usuário e critérios de aceite', [
    'A história descreve uma necessidade no formato "Como <quem>, quero <o quê>, para <por quê>".',
    'Critérios de aceite são condições verificáveis que dizem quando a história está pronta.',
    'Uma boa história é pequena e independente o bastante para ser entregue e testada sozinha.',
  ], 'https://www.atlassian.com/agile/project-management/user-stories'),
  card('tasks', 'moscow', 'Priorização MoSCoW', [
    'MoSCoW classifica requisitos em Must, Should, Could e Won\'t (desta vez).',
    'Must é o mínimo sem o qual a entrega não faz sentido; o resto cabe conforme o tempo.',
    'O Won\'t explícito evita que o escopo cresça sem ninguém decidir.',
  ], 'https://www.agilebusiness.org/dsdm-project-framework/moscow-prioririsation.html'),
  card('tasks', 'definicao-de-pronto', 'Definição de pronto', [
    'É a lista de condições que toda entrega precisa cumprir, como teste, revisão e deploy.',
    'Vale para todas as histórias, enquanto os critérios de aceite são de cada uma.',
    'Evita o "pronto, mas falta testar" e dá um padrão de qualidade combinado.',
  ], 'https://scrumguides.org/scrum-guide.html'),

  // ── RAG ──────────────────────────────────────────────────────────────
  card('rag', 'chunking', 'Chunking', [
    'Chunking divide o documento em trechos menores, que são a unidade que a busca encontra e que vai para o prompt.',
    'Chunk grande demais dilui o assunto e gasta contexto; pequeno demais perde o sentido.',
    'Cortar em fronteiras naturais (seção, parágrafo, frase) preserva o significado.',
  ], 'https://www.anthropic.com/news/contextual-retrieval'),
  card('rag', 'overlap', 'Overlap entre chunks', [
    'Overlap faz cada chunk começar repetindo o fim do anterior.',
    'Uma frase cortada na fronteira aparece inteira em pelo menos um dos dois chunks.',
    'O custo é armazenar e processar texto repetido; o usual é 10% a 20% do tamanho do chunk.',
  ], 'https://www.anthropic.com/news/contextual-retrieval'),
  card('rag', 'full-text-search', 'Busca por palavras (full-text)', [
    'Ranqueia trechos pelos termos da pergunta, com radical das palavras e pesos por frequência e proximidade.',
    'É forte em termos exatos: siglas, códigos, nomes e números.',
    'Não entende sinônimos nem paráfrases, por isso combina bem com a busca vetorial.',
  ], 'https://www.postgresql.org/docs/current/textsearch-intro.html'),
  card('rag', 'busca-vetorial-hnsw', 'Busca vetorial e índice HNSW', [
    'A busca vetorial compara o embedding da pergunta com o de cada trecho, por distância de cosseno.',
    'HNSW é um índice de vizinhos aproximados em grafo de camadas que evita comparar com todos os vetores.',
    'É aproximado: troca um pouco de recall por velocidade, ajustável por parâmetros como ef_search.',
  ], 'https://github.com/pgvector/pgvector'),
  card('rag', 'busca-hibrida-rrf', 'Busca híbrida e RRF', [
    'A busca híbrida roda a busca por palavras e a vetorial e junta os resultados.',
    'As notas das duas estão em escalas diferentes, então o RRF usa só a posição: cada trecho soma 1/(k + posição) em cada lista.',
    'Quem aparece bem nas duas listas sobe; k (em geral 60) suaviza o peso dos primeiros lugares.',
  ], 'https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf'),
  card('rag', 'reranking-cross-encoder', 'Reranking com cross-encoder', [
    'O reranker lê a pergunta e cada candidato juntos e dá uma nota de relevância.',
    'É mais preciso que comparar vetores calculados separadamente, mas mais lento.',
    'Por isso roda só sobre os primeiros candidatos da busca, não sobre a base inteira.',
  ], 'https://docs.cohere.com/docs/rerank-overview'),
  card('rag', 'rbac-no-retrieval', 'Controle de acesso na recuperação', [
    'O filtro de permissão entra na própria consulta de busca, antes de qualquer trecho virar candidato.',
    'Assim um trecho sem permissão nunca chega ao prompt, e o modelo não tem como vazá-lo.',
    'Filtrar depois de gerar a resposta é tarde: o conteúdo já passou pelo modelo.',
  ], 'https://github.com/pgvector/pgvector'),
  card('rag', 'guardrails-de-entrada', 'Guardrails de entrada', [
    'Verificações que rodam antes da busca, como detectar prompt injection e mascarar dados pessoais.',
    'Prompt injection é texto que tenta trocar as instruções do sistema, vindo do usuário ou de um documento.',
    'Bloquear cedo economiza chamadas e evita que dado sensível chegue ao modelo ou aos logs.',
  ], 'https://docs.claude.com/en/docs/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks'),
  card('rag', 'verificacao-de-fidelidade', 'Verificação de fidelidade (faithfulness)', [
    'Depois de gerada, a resposta é separada em afirmações e cada uma é conferida contra os trechos usados.',
    'Afirmação sem apoio nos trechos é sinal de alucinação e pode bloquear a resposta.',
    'Custa uma chamada a mais, mas pega o erro antes de chegar ao usuário.',
  ], 'https://docs.claude.com/en/docs/test-and-evaluate/strengthen-guardrails/reduce-hallucinations'),
  card('rag', 'evals-de-rag', 'Evals de RAG', [
    'Um conjunto fixo de perguntas com o trecho que as responde roda contra a pipeline real.',
    'Mede se a busca acha o trecho certo (recall) e se a resposta está certa e fiel.',
    'Rodar a cada mudança de parâmetro ou documento mostra regressões antes de publicar.',
  ], 'https://docs.claude.com/en/docs/test-and-evaluate/develop-tests'),
  card('rag', 'observabilidade-de-rag', 'Observabilidade de RAG em produção', [
    'Evals respondem "ficou bom antes de publicar?", com perguntas conhecidas; observabilidade responde "o que aconteceu com as perguntas reais?".',
    'São três níveis: indicadores (p95, custo, fidelidade, falhas) avisam que algo piorou, o trace mostra em que etapa e o conteúdo da pergunta explica o porquê.',
    'Qualidade também é sinal de produção: uma resposta pode voltar com status 200, rápida e errada. Por isso se mede fidelidade e se coleta o voto do usuário.',
    'Use p50 e p95 em vez da média, sempre com o tamanho da amostra; conte as falhas separadas da latência.',
    'O ciclo fecha quando a pergunta que deu errado vira caso dos Evals.',
  ], 'https://last9.io/blog/rag-pipeline-observability/'),
  card('rag', 'opentelemetry-genai', 'Tracing com OpenTelemetry em aplicações de IA', [
    'Um trace é a pergunta inteira; cada span é uma etapa com início, duração, pai e atributos, o que permite desenhar a cascata.',
    'O OpenTelemetry separa a instrumentação do destino: dá para trocar Application Insights por Langfuse ou Datadog sem reescrever as medições.',
    'As convenções gen_ai.* padronizam operação, modelo e tokens; ainda estão em desenvolvimento, então os nomes podem mudar.',
    'Texto de pergunta e resposta não deve ir por padrão para a telemetria: pode conter dado pessoal.',
    'O envio é em lote e em segundo plano; com muito volume, entra a amostragem, guardando sempre os erros.',
  ], 'https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-spans/'),
  card('rag', 'roteamento-langgraph', 'Desambiguação e roteamento de modelo com LangGraph', [
    'Antes da busca, um modelo pequeno reescreve a pergunta com o histórico e diz se ela é ambígua; ambígua volta como pergunta ao usuário.',
    'O mesmo passo classifica a complexidade: pergunta simples vai para o modelo pequeno, complexa para o grande.',
    'Roteamento reduz custo e latência; o que reduz alucinação é desambiguar e repetir com o modelo grande quando a verificação reprova.',
    'O LangGraph modela isso como grafo de estado, com as decisões em arestas condicionais em vez de ifs espalhados.',
  ], 'https://langchain-ai.github.io/langgraphjs/'),

  // ── MCP ──────────────────────────────────────────────────────────────
  card('mcp', 'tool-use', 'Tool use (function calling)', [
    'O modelo não executa nada: recebe a definição da tool e responde com um pedido estruturado para usá-la.',
    'O código da aplicação executa a chamada e devolve o resultado ao modelo, que continua a resposta.',
    'A definição tem nome, descrição e um JSON schema da entrada.',
  ], 'https://docs.claude.com/en/docs/agents-and-tools/tool-use/overview'),
  card('mcp', 'mcp-arquitetura', 'MCP: o que é e como funciona', [
    'O Model Context Protocol padroniza como um agente descobre e chama tools, recursos e prompts de servidores externos.',
    'Usa cliente e servidor falando JSON-RPC; o agente pede o catálogo (tools/list) e depois chama (tools/call).',
    'Uma integração escrita uma vez serve qualquer agente compatível, em vez de uma por aplicação.',
  ], 'https://modelcontextprotocol.io/'),
  card('mcp', 'descricao-de-tool', 'Descrição e schema de uma tool', [
    'A descrição é o que o modelo lê para decidir quando usar a tool; ela importa tanto quanto o código.',
    'Deve dizer o que a tool faz, quando usar, quando não usar e o formato da entrada.',
    'Um adaptador limpa a entrada e a resposta da API para o modelo não receber ruído.',
  ], 'https://docs.claude.com/en/docs/agents-and-tools/tool-use/implement-tool-use'),
  card('mcp', 'mcp-vs-tool-no-app', 'MCP ou tool dentro do app', [
    'Com um agente e uma API, a tool dentro do próprio app é mais simples.',
    'O MCP vale quando vários agentes ou aplicações precisam da mesma integração.',
    'O custo do MCP é um servidor a mais para publicar, proteger e manter.',
  ], 'https://modelcontextprotocol.io/'),

  // ── Fine-tuning ──────────────────────────────────────────────────────
  card('fine-tuning', 'quando-fazer-fine-tuning', 'Quando fazer fine-tuning', [
    'Fine-tuning continua o treino de um modelo com exemplos do seu caso para ajustar formato, tom ou tarefa.',
    'Vale quando prompt e exemplos não bastam para um comportamento consistente, ou para reduzir instruções em cada chamada.',
    'Não é bom para ensinar fatos que mudam: atualizar exige treinar de novo, e o modelo pode inventar com segurança.',
  ], 'https://platform.openai.com/docs/guides/fine-tuning'),
  card('fine-tuning', 'lora', 'LoRA (Low-Rank Adaptation)', [
    'LoRA congela os pesos originais e treina matrizes pequenas de baixo posto somadas a algumas camadas.',
    'Treina uma fração mínima dos parâmetros, com muito menos memória e custo.',
    'O adaptador é pequeno e pode ser trocado sobre o mesmo modelo base.',
  ], 'https://arxiv.org/abs/2106.09685'),
  card('fine-tuning', 'dataset-de-fine-tuning', 'Preparação do dataset', [
    'O dataset são pares de entrada e saída esperada no formato de conversa do modelo.',
    'Qualidade e consistência valem mais que quantidade: exemplos contraditórios ensinam o erro.',
    'Dados pessoais e sensíveis precisam ser removidos antes, porque o modelo pode memorizá-los.',
    'Uma parte fica separada para validação, para medir o resultado em exemplos não vistos.',
  ], 'https://platform.openai.com/docs/guides/fine-tuning'),
  card('fine-tuning', 'overfitting-esquecimento', 'Overfitting e esquecimento catastrófico', [
    'Overfitting é decorar o dataset de treino e piorar em exemplos novos; aparece quando a perda de validação sobe.',
    'Esquecimento catastrófico é perder capacidades gerais ao treinar demais numa tarefa estreita.',
    'Menos épocas, taxa de aprendizado baixa e métodos como LoRA reduzem os dois.',
  ], 'https://arxiv.org/abs/2106.09685'),

  // ── Skills ───────────────────────────────────────────────────────────
  card('skills', 'agent-skills', 'Agent Skills', [
    'Uma Skill é uma pasta com um SKILL.md (instruções) e, se precisar, scripts e referências.',
    'O agente lê só o nome e a descrição de cada Skill e abre o resto quando a tarefa pede (carregamento progressivo).',
    'Assim dá para ter muitas Skills instaladas gastando pouco contexto.',
  ], 'https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview'),
  card('skills', 'skill-vs-mcp', 'Skill, MCP ou prompt', [
    'Prompt é instrução de uma conversa; Skill é conhecimento e procedimento reutilizável que o agente carrega sob demanda.',
    'MCP dá acesso a sistemas e dados externos; Skill ensina como fazer uma tarefa, e pode usar tools e MCP.',
    'Um script dentro da Skill executa passos determinísticos melhor do que o modelo gerando código a cada vez.',
  ], 'https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview'),
];

export const STUDY_CARDS: StudyCard[] = [...SCREEN_CARDS, ...GUIDE_CARDS];
