/**
 * Trilhas do guia de entrevista: as perguntas que caem em processos de
 * engenharia de IA e de software, uma por card, com o gabarito em 3 ou 4
 * pontos (mesmas regras dos cards das telas). O id é estável; não renomeie.
 */
import type { StudyCard } from './cards';

export type GuideTrack = 'guia-ia' | 'guia-sw' | 'guia-python';

export const GUIDE_TOPICS: Record<GuideTrack, string> = {
  'guia-ia': 'Engenharia de IA',
  'guia-sw': 'Engenharia de software',
  'guia-python': 'Python para IA em produção',
};

const card = (page: GuideTrack, id: string, title: string, points: string[], source = ''): StudyCard => ({
  id,
  page,
  topic: GUIDE_TOPICS[page],
  title,
  points,
  source,
});

export const GUIDE_CARDS: StudyCard[] = [
  // ── Engenharia de IA · RAG e recuperação ──────────────────────────────
  card('guia-ia', 'ia-contexto-rag-finetuning', 'Contexto, RAG ou fine-tuning para conhecimento novo', [
    'Conhecimento pequeno e estável cabe direto no prompt (com prompt caching): é o mais simples e o mais fácil de atualizar.',
    'Conhecimento grande, privado ou que muda toda semana vai para RAG: atualizar é reindexar o documento, e a resposta cita a fonte.',
    'Fine-tuning ajusta comportamento, formato e estilo; para fatos é a escolha errada, porque cada mudança exige novo treino, não há fonte citável e versões antigas e novas se misturam.',
    'Regra prática: fato que muda vai para RAG ou tool; jeito de fazer vai para prompt com exemplos, e fine-tuning só se isso não bastar.',
  ], 'https://docs.claude.com/en/docs/about-claude/use-case-guides/overview'),
  card('guia-ia', 'ia-contexto-longo-vs-rag', 'Janela de contexto gigante não substitui RAG', [
    'Custo e latência crescem com cada token enviado, em toda chamada; o RAG manda só os trechos relevantes.',
    'Em contextos muito longos a atenção se dilui: informação no meio do texto é usada pior (lost in the middle).',
    'O RAG permite controle de acesso por trecho, citação da fonte e atualização sem reprocessar tudo.',
    'Contexto longo serve para analisar um documento inteiro de uma vez, ou com cache quando o mesmo corpus se repete.',
  ], 'https://arxiv.org/abs/2307.03172'),
  card('guia-ia', 'ia-pipeline-rag', 'Pipeline de ingestão e busca do RAG', [
    'Ingestão: saneamento (versão oficial, sem duplicados), extração para texto, chunking em fronteiras naturais com overlap, metadados (tenant, versão, vigência) e embeddings.',
    'Busca: híbrida (palavras e vetores, unidas por RRF) para recall; depois o reranker reordena os primeiros candidatos por precisão.',
    'Geração: só os melhores trechos vão ao prompt, com instrução de citar e de dizer "não sei" sem apoio nos trechos.',
    'Cada etapa é medida separadamente com evals (recall da busca, fidelidade da resposta), senão não se sabe onde está o erro.',
  ], 'https://www.anthropic.com/news/contextual-retrieval'),
  card('guia-ia', 'ia-versionamento-rag', 'Versionamento e vigência de regras no RAG', [
    'Cada trecho guarda versão e vigência (válido de/até); o documento substituído é marcado como revogado, não apagado.',
    'A busca filtra a vigência na própria consulta: por padrão, só a versão vigente na data de referência.',
    'Se a pergunta cita uma data ou um contrato antigo, a data de referência muda (o contrato de março usa a regra de março).',
    'Sem como saber a data, o agente pergunta em vez de escolher; os evals incluem perguntas sobre regras revogadas.',
  ]),
  card('guia-ia', 'ia-rbac-rag', 'Controle de acesso e multi-tenant no RAG', [
    'Tenant e papel vêm do token autenticado no backend, nunca do texto da pergunta.',
    'O filtro de tenant e permissão entra na consulta ao banco vetorial (WHERE ou row-level security), antes de qualquer trecho virar candidato.',
    'Resolver só no prompt falha: o trecho já está no contexto, e um prompt injection consegue extraí-lo.',
    'Testes automatizados tentam ler dado de outro tenant a cada release.',
  ], 'https://www.postgresql.org/docs/current/ddl-rowsecurity.html'),
  card('guia-ia', 'ia-embeddings-banco-vetorial', 'Escolha do modelo de embedding e do banco vetorial', [
    'O embedding se escolhe pela qualidade no idioma e no domínio, medida no seu eval de recuperação, além de dimensão, custo e onde os dados podem ir.',
    'Trocar de modelo de embedding exige reindexar tudo: vetores de modelos diferentes não se comparam.',
    'pgvector fica no Postgres que já existe, com transação, joins com dados do negócio e filtro de permissão na mesma consulta; com HNSW atende bem milhões de vetores.',
    'Banco dedicado (Qdrant, Pinecone, Weaviate) vale com volume muito grande ou recursos específicos, ao custo de mais um sistema e de sincronizar dados.',
  ], 'https://github.com/pgvector/pgvector'),
  card('guia-ia', 'ia-sql-e-rag', 'Dados estruturados (SQL) junto com documentos (RAG)', [
    'Um roteador (classificador ou tool calling) decide pela intenção: dado do cliente ou número vai para consulta estruturada; regra ou explicação vai para a busca; às vezes as duas.',
    'Para dados estruturados, tools com consultas prontas e parametrizadas (API determinística) são mais seguras que Text-to-SQL livre.',
    'Text-to-SQL, se usado, roda com usuário só-leitura, views limitadas, schema no prompt, validação da query e limite de linhas e tempo.',
    'O resultado volta como dado para o modelo explicar, sem ele recalcular.',
  ]),
  card('guia-ia', 'ia-graphrag', 'GraphRAG e grafos de conhecimento', [
    'Representa entidades e relações (pessoa, empresa, contrato) num grafo, além dos trechos de texto.',
    'Resolve perguntas de várias etapas de relação ("clientes ligados ao sócio X com dívida") e resumos globais do corpus, onde a similaridade falha.',
    'Custo: extrair entidades e relações com LLM na ingestão é caro e erra, e o grafo precisa ser mantido a cada mudança.',
    'Só vale quando as perguntas dependem de relações; para achar trechos, o RAG híbrido basta.',
  ], 'https://microsoft.github.io/graphrag/'),

  // ── Engenharia de IA · Agentes e orquestração ─────────────────────────
  card('guia-ia', 'ia-n8n-vs-codigo', 'n8n (low-code) ou orquestração em código (LangGraph)', [
    'n8n é bom para automações lineares e integrações rápidas (gatilho, APIs, aviso), que até o time de negócio mantém.',
    'Código (Python ou TypeScript com LangGraph) vale para fluxos críticos: estado complexo, ramificações, retomada, testes, versionamento no Git e revisão.',
    'Low-code fica difícil de testar, versionar e observar quando o fluxo cresce, e o custo da plataforma escala por execução.',
    'Combinação comum: o n8n dispara e integra; o agente crítico é um serviço em código que ele chama.',
  ], 'https://langchain-ai.github.io/langgraph/'),
  card('guia-ia', 'ia-agentes-especialistas', 'Agentes especialistas em vez de um agente monolítico', [
    'Muitas tools num agente só aumentam o erro na escolha da tool, o consumo de contexto e o conflito entre instruções.',
    'Agentes especialistas têm prompt, tools e permissões próprios, e cada um é testável sozinho.',
    'Um supervisor classifica a intenção e passa ao especialista; no LangGraph, isso é uma aresta condicional entre nós.',
    'O custo é mais chamadas e latência: dividir só quando um agente único começa a errar.',
  ], 'https://www.anthropic.com/engineering/building-effective-agents'),
  card('guia-ia', 'ia-hitl', 'Human-in-the-loop', [
    'O agente prepara o trabalho (ex.: dossiê de crédito com dados e recomendação) e uma pessoa aprova, ajusta ou rejeita a decisão de risco.',
    'No LangGraph, interrupt pausa o grafo e o checkpointer salva o estado; o fluxo retoma no mesmo ponto com a decisão humana, mesmo dias depois.',
    'Ações irreversíveis ou reguladas (conceder crédito, pagar, publicar) sempre passam pelo humano.',
    'A decisão humana fica registrada e vira dado para avaliar e melhorar o agente.',
  ], 'https://langchain-ai.github.io/langgraph/concepts/human_in_the_loop/'),
  card('guia-ia', 'ia-memoria', 'Memória de curto e de longo prazo em agentes', [
    'Curto prazo é o estado da conversa atual (mensagens e resultados de tools), guardado por thread.',
    'Longo prazo são fatos que valem entre conversas (preferências, dados do cliente), guardados num banco e buscados quando relevantes.',
    'Resumir o histórico antigo controla o tamanho do contexto, mas perde detalhes.',
    'Misturar as duas é arriscado: fato temporário vira permanente ou a memória de um usuário vaza para outro; a longa precisa de escopo por usuário e regra do que guardar.',
  ], 'https://langchain-ai.github.io/langgraph/concepts/memory/'),
  card('guia-ia', 'ia-calculo-deterministico', 'Cálculos e regras exatas fora do LLM', [
    'O LLM prevê texto, não calcula: erra contas, arredondamentos e juros compostos de um jeito plausível.',
    'Padrão: o LLM interpreta o pedido e extrai os parâmetros, uma função ou API determinística calcula (simulação, tabela Price) e o LLM explica o resultado.',
    'Regras numéricas (taxa por faixa) ficam em tabela versionada ou motor de regras, não no texto do prompt.',
    'O cálculo fica testável e auditável, e o valor mostrado ao cliente vem da função.',
  ]),
  card('guia-ia', 'ia-saida-estruturada', 'Saída estruturada com contrato rígido', [
    'Pedir "responda só em JSON" falha em produção: texto extra, campo faltando, tipo errado.',
    'Saída estruturada da API (JSON schema) ou tool calling com strict restringe a geração ao schema.',
    'No código, validar com Pydantic ou Zod e tratar a falha com nova tentativa ou caminho de erro.',
    'O schema garante a forma, não o conteúdo: as regras de negócio ainda são validadas.',
  ], 'https://docs.claude.com/en/docs/build-with-claude/structured-outputs'),
  card('guia-ia', 'ia-mcp-vs-api', 'MCP ou chamada direta de API', [
    'Com tool calling direto, cada aplicação define e mantém sua própria integração com a API.',
    'O MCP põe a integração num servidor que qualquer agente compatível descobre e usa: vale quando vários agentes usam os mesmos sistemas legados.',
    'Segurança: o servidor MCP autentica quem chama (OAuth), expõe só as operações necessárias com menor privilégio e registra cada chamada.',
    'Servidores de terceiros podem trazer prompt injection nas descrições e nos resultados; ações destrutivas pedem confirmação.',
  ], 'https://modelcontextprotocol.io/'),
  card('guia-ia', 'ia-auditoria-autonomia', 'Auditoria, rollback e limites de autonomia de agentes', [
    'Cada ação registra quem pediu, qual agente, entrada, saída e horário, numa trilha de auditoria que não se edita.',
    'Menor privilégio: credenciais só com o que a tarefa precisa, e sandbox para executar código.',
    'Ações reversíveis por desenho (pull request em vez de push na main, soft delete, transação) e limite de passos, tempo e custo por execução.',
    'Ações irreversíveis exigem aprovação humana.',
  ]),
  card('guia-ia', 'ia-case-end-to-end', 'Arquitetura de agente corporativo em escala', [
    'Os canais (WhatsApp, portal) entram por um gateway com autenticação, rate limit e fila para absorver picos.',
    'O orquestrador chama tools para as APIs legadas e o RAG com filtro de permissão; cálculos são determinísticos e decisões de risco vão para human-in-the-loop.',
    'O serviço é stateless e escala na horizontal, com estado em banco e cache; roteamento de modelos e cotas controlam o custo por tenant.',
    'Observabilidade com trace por conversa, log de auditoria e evals contínuos.',
  ]),

  // ── Engenharia de IA · Modelos, avaliação e operação ──────────────────
  card('guia-ia', 'ia-escolha-modelo', 'Escolha de modelo e benchmark antes de trocar', [
    'Critérios: qualidade na sua tarefa, custo no volume real, latência (até o primeiro token e total), janela de contexto, requisitos de dados e região.',
    'Benchmark público é ponto de partida; a decisão vem do seu eval, com os mesmos casos reais rodando em cada candidato.',
    'Comparar custo por tarefa concluída, não por token, e medir a variação entre execuções.',
    'A troca em produção é gradual: shadow ou A/B com uma fração do tráfego, olhando as métricas.',
  ]),
  card('guia-ia', 'ia-harness', 'Harness de avaliação e harness de agente', [
    'Evaluation harness é a estrutura que roda o eval: dataset fixo, execução contra o sistema real, avaliadores (código ou LLM-juiz) e relatório comparável entre versões.',
    'Agent harness é o que envolve o modelo: o loop, as tools, a memória, a gestão de contexto, os guardrails e a sandbox.',
    'O mesmo modelo rende muito diferente conforme o harness: boas tools e contexto bem gerido pesam mais que ajustar o prompt.',
    'Por isso uma mudança no harness também passa pelo eval.',
  ], 'https://www.anthropic.com/engineering/building-effective-agents'),
  card('guia-ia', 'ia-evals-producao', 'Evals e monitoramento de degradação', [
    'Offline: um golden set (casos fixos com resposta esperada) roda a cada mudança de prompt, modelo ou documento, e a mudança só sobe se não piorar.',
    'No RAG: recall da busca (o trecho certo veio?), fidelidade (a resposta se apoia nos trechos?) e correção da resposta.',
    'Online: taxa de "não sei", feedback do usuário, escalonamento para humano, latência, custo e amostras avaliadas por LLM-juiz.',
    'Os casos que falham em produção entram no golden set.',
  ], 'https://docs.claude.com/en/docs/test-and-evaluate/develop-tests'),
  card('guia-ia', 'ia-latencia', 'Latência e percepção de velocidade', [
    'Agentes encadeiam várias chamadas de modelo e de tools, e cada uma soma segundos.',
    'Percepção: streaming dos tokens e mostrar o progresso de cada etapa.',
    'Tempo real: paralelizar chamadas independentes, modelo menor nas etapas simples, cache e menos contexto enviado.',
    'Medir o tempo até o primeiro token e o tempo de cada etapa para saber onde cortar.',
  ]),
  card('guia-ia', 'ia-resiliencia', 'Resiliência e fallbacks', [
    'Timeout em toda chamada externa e retentativa com backoff exponencial e jitter só para erros transitórios (429, 5xx).',
    'Fallback de modelo ou provedor quando o principal cai, e circuit breaker para parar de insistir num serviço fora do ar.',
    'Se a busca falha, o agente diz que não conseguiu consultar: nunca responde sem os dados.',
    'Operações com efeito colateral precisam de idempotência para a retentativa não duplicar.',
  ]),
  card('guia-ia', 'ia-seguranca-pii', 'Prompt injection, dados sensíveis e abuso de custo', [
    'Prompt injection vem do usuário ou de documentos e resultados de tools; mitiga-se separando instruções de dados, com classificador de entrada, tools de menor privilégio e confirmação de ações.',
    'Dados sensíveis (CPF, conta) são mascarados antes de ir ao modelo e aos logs, e a saída também é filtrada.',
    'Contra abuso de custo: autenticação, rate limit, cota de tokens por usuário e tenant e limite de tamanho da entrada.',
    'LGPD: base legal, minimização, retenção definida e provedor que não usa os dados para treino.',
  ], 'https://owasp.org/www-project-top-10-for-large-language-model-applications/'),
  card('guia-ia', 'ia-finops', 'FinOps de IA e roteamento por complexidade', [
    'Medir custo por chamada, por tenant e por funcionalidade (tokens de entrada, saída e cache).',
    'Um classificador barato roteia: tarefa simples para o modelo pequeno, complexa para o grande.',
    'Prompt caching para prefixos repetidos; cache semântico para perguntas equivalentes, com cuidado com dados por usuário e validade.',
    'Cotas e alertas de orçamento por tenant, e processamento em lote (batch) para o que não é tempo real.',
  ], 'https://docs.claude.com/en/docs/build-with-claude/prompt-caching'),
  card('guia-ia', 'ia-rollout', 'Rollout gradual e controle de demanda', [
    'Lançar por etapas: grupo piloto, depois porcentagens crescentes, com feature flag para desligar rápido.',
    'Rate limit e cota por usuário e tenant, e fila para absorver picos sem estourar o limite do provedor.',
    'Painéis de custo, latência, erros e qualidade com alertas desde o primeiro dia.',
    'O critério de avanço é definido antes: só amplia se as métricas ficarem dentro do esperado.',
  ]),
  card('guia-ia', 'ia-poc-vs-producao', 'POC ou produção', [
    'A POC prova valor rápido: um caso, dados de exemplo, prompt no código, sem pensar em escala.',
    'Produção exige autenticação e permissões, evals no CI, prompts versionados, observabilidade, tratamento de falhas, custo controlado e dados protegidos.',
    'Também exige operação: alertas, plano de rollback e um dono do sistema.',
    'O erro comum é promover a POC direto para produção sem essas camadas.',
  ]),
  card('guia-ia', 'ia-cloud-vs-local', 'API gerenciada ou modelo próprio (self-hosted)', [
    'API gerenciada (Bedrock, Azure, Vertex, API do provedor): os melhores modelos, sem infraestrutura, pago por token, com os dados sob contrato.',
    'Modelo aberto em infraestrutura própria (vLLM, Ollama): controle total dos dados e custo fixo de GPU, que só compensa com volume alto e constante.',
    'O custo escondido do self-hosted é GPU, escala, atualização de modelo e um time para operar.',
    'Decisão comum: API gerenciada na região certa e, se exigido, modelo próprio só para os dados que não podem sair.',
  ]),

  // ── Engenharia de IA · ML, deep learning e MLOps ──────────────────────
  card('guia-ia', 'ia-ml-dl-llm', 'ML clássico, deep learning e LLMs', [
    'ML clássico (regressão, árvores, gradient boosting) aprende a partir de features definidas, com pouco dado, e é explicável.',
    'Deep learning usa redes neurais profundas que aprendem as features sozinhas; brilha em imagem, áudio e texto, mas pede mais dado e computação.',
    'LLM é um modelo de deep learning (transformer) pré-treinado em muito texto e usado por prompt.',
    'Problemas tabulares, como risco de crédito, costumam ir melhor com gradient boosting (XGBoost, LightGBM): mais preciso, barato e explicável, o que pesa em regulação.',
  ]),
  card('guia-ia', 'ia-pytorch', 'PyTorch', [
    'Biblioteca de deep learning em Python baseada em tensores, arrays que rodam em GPU.',
    'O autograd calcula os gradientes a partir das operações, o que permite treinar a rede por retropropagação.',
    'É a base do Hugging Face Transformers e do PEFT: no fine-tuning, carrega o modelo, aplica o adaptador LoRA e roda o laço de treino na GPU.',
    'Em produção, a inferência costuma ir para servidores otimizados como o vLLM.',
  ], 'https://pytorch.org/tutorials/beginner/basics/intro.html'),
  card('guia-ia', 'ia-mlops-llmops', 'MLOps clássico e LLMOps', [
    'MLOps cuida do ciclo de modelos que você treina: dados, treino, registro de experimentos (MLflow), deploy e drift.',
    'LLMOps foca no que muda sem treinar: prompts, modelo do provedor, documentos do RAG e tools, tudo versionado.',
    'Pipelines (Airflow) orquestram reingestão e avaliações; o eval faz o papel da métrica de validação.',
    'Drift em LLM aparece como mudança nas perguntas dos usuários ou na qualidade das respostas, vista em amostras avaliadas.',
  ]),
  card('guia-ia', 'ia-peft-serving', 'PEFT (LoRA e QLoRA), quantização e serving', [
    'Fine-tuning com PEFT vale para formato, estilo ou tarefa estreita repetida em volume, quando prompt e RAG não bastam, ou para trocar por um modelo menor e mais barato.',
    'LoRA treina adaptadores pequenos; QLoRA faz o mesmo sobre o modelo quantizado em 4 bits, cabendo em menos GPU.',
    'Quantização reduz memória e custo de inferência com pouca perda; destilação treina um modelo menor para imitar um maior.',
    'Serving: o vLLM serve com batching contínuo e carrega vários adaptadores LoRA sobre a mesma base.',
  ], 'https://huggingface.co/docs/peft/index'),
  card('guia-ia', 'ia-metricas-ml', 'Validação e métricas de ML clássico', [
    'Separar treino, validação e teste (ou validação cruzada); com dados no tempo, dividir por data para não vazar o futuro.',
    'Precisão: dos que o modelo marcou positivo, quantos eram; recall: dos positivos reais, quantos achou; F1 equilibra as duas.',
    'ROC-AUC mede a separação das classes em todos os limiares; com classes desbalanceadas (fraude), PR-AUC e recall dizem mais que acurácia.',
    'O limiar de decisão se escolhe pelo custo de cada tipo de erro no negócio.',
  ], 'https://scikit-learn.org/stable/modules/model_evaluation.html'),
  card('guia-ia', 'ia-comunicacao-tradeoffs', 'Explicar decisões técnicas e trade-offs', [
    'Começar pela recomendação e pelo impacto no negócio; o porquê vem depois.',
    'Mostrar 2 ou 3 opções com custo, risco, prazo e o que se perde em cada uma.',
    'Usar números (custo por mês, latência, taxa de acerto) e uma analogia simples, sem jargão.',
    'Dizer o que faria a decisão mudar e como o resultado vai ser medido.',
  ]),

  // ── Engenharia de software ────────────────────────────────────────────
  card('guia-sw', 'sw-protocolos', 'REST, SOAP, GraphQL e gRPC', [
    'REST: recursos via HTTP e JSON, simples e universal; o padrão para APIs públicas.',
    'SOAP: XML com contrato rígido (WSDL) e padrões de segurança; comum em legados, bancos e governo.',
    'GraphQL: o cliente pede exatamente os campos que quer num endpoint só; bom para telas variadas, mais difícil de cachear e limitar.',
    'gRPC: contrato em Protobuf, binário sobre HTTP/2 com streaming; rápido para comunicação interna entre serviços.',
  ]),
  card('guia-sw', 'sw-mensageria', 'Fila ou chamada síncrona; RabbitMQ, SQS ou Kafka', [
    'Fila quando quem chama não precisa da resposta na hora: absorve picos, desacopla a disponibilidade e permite reprocessar falhas.',
    'RabbitMQ (e o SQS, a fila gerenciada da AWS) entrega cada mensagem a um consumidor e a remove após a confirmação; bom para tarefas.',
    'Kafka é um log distribuído: as mensagens ficam guardadas, vários grupos de consumidores leem no seu ritmo e dá para reprocessar o histórico; bom para eventos em alto volume.',
    'Nos três, o consumidor precisa ser idempotente, porque a entrega é "ao menos uma vez".',
  ]),
  card('guia-sw', 'sw-monolito-microsservicos', 'Monólito, monólito modular e microsserviços', [
    'Monólito: um deploy só, simples de desenvolver e operar; o risco é o acoplamento crescer sem fronteiras.',
    'Monólito modular: um deploy com módulos de fronteiras claras; costuma ser o melhor começo.',
    'Microsserviços dão deploy e escala independentes por serviço e time, ao custo de rede, consistência eventual, observabilidade distribuída e operação.',
    'Migrar cedo demais cria um monólito distribuído: separa-se um serviço quando há motivo concreto (escala, time ou ritmo de deploy diferentes).',
  ], 'https://martinfowler.com/bliki/MonolithFirst.html'),
  card('guia-sw', 'sw-auth', 'OAuth2, JWT e RBAC/ABAC', [
    'Autenticação diz quem é; autorização diz o que pode.',
    'OAuth2/OIDC delega o login a um provedor de identidade que emite tokens; o JWT é um token assinado com claims (usuário, tenant, papéis) e expiração curta.',
    'RBAC autoriza por papel; ABAC por atributos (tenant, valor, horário), mais fino.',
    'Em multi-tenant, o tenant vem do token, toda consulta filtra por ele (ou row-level security) e testes tentam o acesso cruzado.',
  ], 'https://oauth.net/2/'),
  card('guia-sw', 'sw-cloud-deploy', 'Deploy de IA na nuvem: Azure e AWS', [
    'Modelos gerenciados: Azure OpenAI/AI Foundry e Amazon Bedrock; treino e endpoints próprios: Azure ML e SageMaker.',
    'Aplicação em containers: App Service, Container Apps ou AKS na Azure; ECS/Fargate ou EKS na AWS; funções: Azure Functions e Lambda.',
    'Infraestrutura como código (Terraform, Bicep, CloudFormation) e CI/CD (GitHub Actions) com build, testes, evals e deploy.',
    'Segredos no Key Vault ou no Secrets Manager, e identidade gerenciada ou OIDC em vez de chaves fixas.',
  ]),
  card('guia-sw', 'sw-escalabilidade', 'Escalabilidade vertical e horizontal', [
    'Vertical é uma máquina maior: simples, mas tem teto e é ponto único de falha.',
    'Horizontal são mais instâncias atrás de um balanceador: escala quase sem teto e tolera falhas.',
    'Para escalar na horizontal a aplicação precisa ser stateless: sessão e estado em banco, cache (Redis) ou token, não na memória da instância.',
    'Também exige que tarefas agendadas e consumidores não rodem duplicados em cada instância.',
  ]),
  card('guia-sw', 'sw-cache', 'Cache com Redis', [
    'Cache guarda resultados caros ou muito lidos para responder rápido e aliviar o banco.',
    'Cache-aside: lê do cache; se não houver, busca no banco e grava com expiração (TTL).',
    'Riscos: dado desatualizado, invalidação errada e a avalanche no banco quando uma chave popular expira (cache stampede).',
    'Não se cacheia o que precisa ser exato, como saldo, e dado por usuário leva o usuário na chave.',
  ], 'https://redis.io/docs/latest/develop/use/client-side-caching/'),
  card('guia-sw', 'sw-sql-nosql', 'SQL ou NoSQL', [
    'Relacional (PostgreSQL): esquema, joins e transações ACID; o padrão para dados de negócio que exigem consistência.',
    'Documento (MongoDB): JSON flexível, bom para dados que variam e são lidos inteiros.',
    'Chave-valor (Redis, DynamoDB): acesso por chave muito rápido e escalável, com consultas limitadas; grafo (Neo4j) para relações em várias etapas.',
    'O Postgres cobre muita coisa com JSONB e pgvector antes de precisar de outro banco.',
  ]),
  card('guia-sw', 'sw-postgres-performance', 'Performance no PostgreSQL', [
    'EXPLAIN ANALYZE mostra o plano real; varredura sequencial numa tabela grande indica índice faltando.',
    'Índices certos (B-tree, compostos na ordem do filtro, GIN para texto e JSONB) aceleram a leitura e custam na escrita.',
    'N+1 é fazer uma consulta por item num laço; resolve-se com join ou uma consulta em lote.',
    'Particionar por data ajuda tabelas enormes, e um pool de conexões evita esgotar o banco.',
  ], 'https://www.postgresql.org/docs/current/using-explain.html'),
  card('guia-sw', 'sw-acid-idempotencia', 'ACID, isolamento e idempotência', [
    'ACID: atomicidade (tudo ou nada), consistência, isolamento e durabilidade de uma transação.',
    'Os níveis de isolamento (read committed, repeatable read, serializable) trocam proteção contra leituras inconsistentes por desempenho.',
    'Idempotência: repetir a operação dá o mesmo resultado; uma chave de idempotência gravada com restrição de unicidade faz a segunda chegada ser ignorada.',
    'É o que evita a cobrança duplicada quando o cliente repete a requisição ou a fila entrega de novo.',
  ]),
  card('guia-sw', 'sw-observabilidade', 'Observabilidade em produção', [
    'Logs estruturados (JSON) com um id de correlação para seguir cada requisição.',
    'Métricas de taxa de requisições, erros e latência (p95, p99), além da saturação de recursos.',
    'Tracing distribuído (OpenTelemetry) mostra o tempo de cada etapa entre serviços; em IA, também cada chamada de modelo e de tool.',
    'Health checks e alertas sobre os sintomas que o usuário sente.',
  ], 'https://opentelemetry.io/docs/concepts/observability-primer/'),
  card('guia-sw', 'sw-webhook-polling', 'API, webhook e polling', [
    'API é o contrato pelo qual um sistema expõe operações e dados para outro chamar.',
    'Polling: o cliente pergunta de tempos em tempos se há novidade; simples, mas gasta chamadas e atrasa.',
    'Webhook: o sistema de origem chama uma URL sua quando o evento acontece (push); quase imediato e sem desperdício.',
    'O webhook exige endpoint público, verificação de assinatura, resposta rápida com processamento em fila e idempotência, porque pode chegar repetido.',
  ]),
  card('guia-sw', 'sw-serverless', 'Funções serverless (AWS Lambda, Azure Functions)', [
    'Código executado sob demanda por eventos (HTTP, fila, arquivo, agenda), sem gerenciar servidor.',
    'Escala sozinho e cobra por execução e tempo; bom para carga irregular.',
    'Limites: tempo máximo de execução, partida a frio (cold start) e estado só fora da função.',
    'Bom para webhooks, processamento de arquivos e integrações; ruim para processos longos e conexões persistentes.',
  ], 'https://docs.aws.amazon.com/lambda/latest/dg/welcome.html'),
  card('guia-sw', 'sw-containers', 'Docker e Kubernetes', [
    'Docker empacota a aplicação com as dependências numa imagem que roda igual em qualquer lugar.',
    'Kubernetes orquestra containers: réplicas, reinício quando falham, escala automática, deploy gradual e descoberta de serviços.',
    'Na nuvem há o Kubernetes gerenciado (EKS, AKS) e opções mais simples (ECS/Fargate, Container Apps) quando ele todo não é necessário.',
  ], 'https://kubernetes.io/docs/concepts/overview/'),
  card('guia-sw', 'sw-eventos', 'Arquitetura orientada a eventos', [
    'Serviços publicam eventos sobre fatos que aconteceram ("pedido criado") e outros reagem, sem chamada direta.',
    'Desacopla os serviços e permite novos consumidores sem mudar o produtor.',
    'O custo é consistência eventual, depuração mais difícil e a necessidade de idempotência e de cuidar da ordem.',
    'Padrão outbox: gravar o evento na mesma transação do dado e publicar depois, para não perder nem duplicar.',
  ], 'https://microservices.io/patterns/data/transactional-outbox.html'),

  // ── Python para IA em produção ────────────────────────────────────────
  card('guia-python', 'py-asyncio', 'asyncio para chamadas de IA', [
    'async/await deixa um processo esperar muitas chamadas de rede ao mesmo tempo sem bloquear.',
    'asyncio.gather dispara chamadas independentes em paralelo (modelos, embeddings, APIs).',
    'asyncio.Semaphore limita quantas rodam juntas, para não estourar o rate limit do provedor.',
    'Uma chamada bloqueante (requests, time.sleep) dentro do código async trava o loop inteiro.',
  ], 'https://docs.python.org/3/library/asyncio.html'),
  card('guia-python', 'py-io-cpu', 'I/O-bound e CPU-bound', [
    'I/O-bound espera rede ou disco (chamar LLM, banco): asyncio ou threads resolvem.',
    'CPU-bound usa o processador (parsing de PDF, chunking pesado, cálculo): por causa do GIL, threads não paralelizam, então se usam processos (ProcessPoolExecutor) ou workers.',
    'Numa API, o trabalho pesado sai da requisição e vai para uma fila com workers.',
  ], 'https://docs.python.org/3/library/concurrent.futures.html'),
  card('guia-python', 'py-pydantic', 'Pydantic e tipagem', [
    'Pydantic valida dados em tempo de execução a partir de classes com type hints (BaseModel).',
    'No FastAPI, define a entrada e a saída da API; com LLMs, valida a saída estruturada.',
    'pydantic-settings lê configuração e segredos das variáveis de ambiente, com validação.',
    'mypy ou pyright conferem os tipos antes de rodar.',
  ], 'https://docs.pydantic.dev/latest/'),
  card('guia-python', 'py-generators-streaming', 'Generators, streaming de tokens e context managers', [
    'Um generator (yield) produz valores sob demanda, sem montar tudo na memória.',
    'Um async generator repassa os tokens do LLM conforme chegam, por SSE, até o front-end.',
    'Context managers (with e async with) garantem fechar conexões de banco e clientes HTTP mesmo com erro.',
  ], 'https://fastapi.tiangolo.com/advanced/custom-response/#streamingresponse'),
  card('guia-python', 'py-retries', 'Retentativas com backoff (tenacity)', [
    'tenacity reexecuta uma função com backoff exponencial e jitter.',
    'Só se retentam erros transitórios (429, 503, timeout), nunca erro de validação.',
    'Respeitar o retry-after e limitar tentativas e tempo total.',
  ], 'https://tenacity.readthedocs.io/'),
  card('guia-python', 'py-testes', 'Testes de agentes com pytest', [
    'pytest com pytest-asyncio testa código assíncrono.',
    'Mocks (unittest.mock, monkeypatch) trocam o cliente do LLM para testar o fluxo sem gastar tokens a cada commit.',
    'Testes unitários cobrem a lógica determinística; evals cobrem a qualidade do modelo.',
    'uv ou Poetry gerenciam as dependências, e o ruff faz lint e formatação.',
  ], 'https://docs.pytest.org/'),
];
