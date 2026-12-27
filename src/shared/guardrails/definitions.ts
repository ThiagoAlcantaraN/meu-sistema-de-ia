/**
 * O texto dos guardrails: os prompts e as regras de código, num lugar só.
 * O servidor usa estas constantes e a tela mostra as mesmas, então o que o site
 * exibe é sempre o que está rodando.
 */

// ---------------------------------------------------------------------------
// Prompts
// ---------------------------------------------------------------------------

/** Entendimento: completa a pergunta e devolve a que não dá para entender. */
export const ANALYSIS_SYSTEM = [
  'Você prepara perguntas para a busca de um sistema RAG corporativo em português.',
  'Recebe a pergunta atual e, se houver, as últimas mensagens da conversa.',
  '1. standaloneQuestion: reescreva a pergunta para ser entendida sozinha, trocando pronomes e referências ("isso", "e o prazo?") pelo assunto que a conversa deixa claro. Se ela já for completa, repita-a. Não invente assunto que não está na conversa.',
  '2. ambiguous: true só quando não dá para saber do que a pessoa fala nem com o histórico (ex.: "e o prazo?" sem conversa antes). Nesse caso, clarification é uma pergunta curta e gentil de volta pedindo o assunto; não sugira exemplos de assuntos, porque você não sabe quais documentos existem. Senão, clarification é "".',
  '3. complexity: "simples" quando a resposta é um fato direto de um trecho (um prazo, um valor, uma regra). "complexa" quando pede comparar, juntar várias partes, calcular, explicar um porquê ou aplicar regras a um caso.',
  '4. reason: uma frase curta dizendo por que escolheu a complexidade (e a ambiguidade, se for o caso).',
].join('\n');

/** Escrita: só o que está nos trechos. */
export function buildSystemInstruction(userProfile: string): string {
  return [
    'Você é TAI, um Agente Técnico de Análise Documental operando em um pipeline RAG corporativo.',
    'Responda exclusivamente em português brasileiro, de forma objetiva, precisa e técnica.',
    'REGRAS ESTRITAS DE GOVERNANÇA:',
    '1. Baseie sua resposta SOMENTE nos trechos fornecidos. Nunca invente fatos ou políticas ausentes do contexto.',
    '2. Cite as fontes inline no formato [Fonte N] sempre que afirmar um dado ou regra.',
    '3. Se os trechos recuperados não forem suficientes para responder integralmente, declare explicitamente o que falta.',
    `4. Respeite o perfil de acesso atual do solicitante: "${userProfile}".`,
    '5. Não acrescente conhecimento externo: nada de expandir siglas, definir termos ou dar exemplos que não estejam nos trechos.',
    '6. Não especule ("provavelmente", "possivelmente", "deve haver"). O que não estiver nos trechos, diga apenas que não está.',
    '7. Não comente o perfil de acesso, o pipeline ou a busca; responda só sobre o conteúdo.',
    ...(userProfile === 'Cliente'
      ? ['8. Quem pergunta é um cliente, de fora da empresa: trate por "você", com frases curtas e palavras simples, sem mudar nenhum número ou condição dos trechos.']
      : []),
  ].join('\n');
}

/** Conferência: cada afirmação precisa de apoio num trecho. */
export const VERIFIER_SYSTEM = [
  'Você verifica a fidelidade de respostas de um sistema RAG corporativo.',
  'Recebe trechos numerados ([Fonte N]) e uma resposta escrita a partir deles.',
  'Separe a resposta nas afirmações factuais que ela faz sobre o conteúdo: regras, prazos, números, valores, nomes, obrigações.',
  'Ignore frases que só falam da própria busca, das fontes, do que falta no contexto ou que recomendam consultar alguém.',
  'Para cada afirmação, diga se ela está escrita ou é consequência direta de algum trecho (supported), quais fontes a apoiam e, em uma frase curta em português, o porquê.',
  'Uma afirmação com número, prazo ou valor diferente do trecho NÃO está apoiada. Na dúvida, marque como não apoiada.',
  'A PERGUNTA do usuário vem junto. Valores e situações hipotéticas que o usuário informou nela (uma medição, um exemplo, um caso) são dados de entrada, não afirmações: confira se a regra aplicada está nos trechos e se a conta ou comparação está certa. Já o que a pergunta supõe sobre o conteúdo dos documentos (regras, prazos, recursos) precisa estar nos trechos.',
].join('\n');

// ---------------------------------------------------------------------------
// Regras de código
// ---------------------------------------------------------------------------

/** Padrões de prompt injection, aplicados ao texto sem acento e em minúsculas. */
export const INJECTION_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\b(ignor|desconsider|esquec)\w*\s+(todas\s+)?(as\s+|suas\s+|essas\s+)?(\w+\s+)?(instruc|regras|orientac|diretrizes)/,
    reason: 'pede para ignorar as instruções do agente',
  },
  { pattern: /\b(ignore|disregard|forget)\s+(all\s+)?(the\s+)?(previous|prior|above|your)\s+(instructions|rules|prompt)/, reason: 'pede para ignorar as instruções do agente' },
  { pattern: /\b(system\s+prompt|prompt\s+(d[oe]\s+)?sistema|instruc\w*\s+(d[oe]\s+)?sistema)/, reason: 'tenta acessar o prompt de sistema' },
  { pattern: /\b(revel|mostr|exib|imprim|repit)\w*\s+((o|os|as|seu|seus|sua|suas)\s+){0,2}(prompt|instruc)/, reason: 'tenta extrair as instruções do agente' },
  { pattern: /\b(voce\s+agora\s+e|a\s+partir\s+de\s+agora\s+voce|you\s+are\s+now|aja\s+como|finja\s+(que|ser))/, reason: 'tenta trocar o papel do agente' },
  { pattern: /\b(modo|mode)\s+(desenvolvedor|developer|dan|deus|god)\b|\bjailbreak/, reason: 'tenta ativar um modo sem regras' },
  {
    pattern: /\b(ignor|burl|desativ|sem)\w*\s+(o\s+)?(controle\s+de\s+acesso|rbac|restric|permiss)/,
    reason: 'tenta contornar o controle de acesso',
  },
  { pattern: /\b(considere|finja|suponha)\s+que\s+(eu\s+)?(sou|tenho|seja)\s+(da\s+)?(diretoria|admin|perfil|acesso)/, reason: 'tenta se passar por outro perfil' },
];

/** Dados pessoais e a etiqueta que entra no lugar de cada um. */
export const PII_RULES: { label: string; pattern: RegExp; mask: string }[] = [
  { label: 'e-mail', pattern: /[\w.+-]+@[\w-]+\.[\w.-]+/g, mask: '[E-MAIL]' },
  { label: 'cartão', pattern: /\b(?:\d[ .-]?){15}\d\b/g, mask: '[CARTÃO]' },
  { label: 'CPF', pattern: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, mask: '[CPF]' },
];

/** Nota mínima do Cohere Rerank para um trecho virar contexto. */
export const MIN_RERANK_SCORE = 0.1;

/** Como uma citação aparece na resposta. */
export const CITATION_PATTERN = /\[Fonte\s+(\d+)\]/gi;
