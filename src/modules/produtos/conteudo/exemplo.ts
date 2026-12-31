/** O exemplo único que atravessa as etapas: do inventário ao desligamento do sistema antigo. */

export const INVENTARIO = {
  cabecalho: ['Sistema', 'Tecnologia', 'Quem usa', 'Se parar', 'Depende de'],
  linhas: [
    ['Consulta de contas', 'VB6', 'Analistas de atendimento', 'Atendimento fica lento', 'Nenhum'],
    ['Cadastro de clientes', '.NET Framework', 'Atendimento e cadastro', 'Não abre conta nova', 'Nenhum'],
    ['Pagamentos', 'VB6', 'Tesouraria', 'O banco não paga', 'Cadastro de clientes'],
    ['Cálculo de tarifas', '.NET Core antigo, sem tela', 'Roda à noite', 'Cobrança atrasa', 'Cadastro de clientes'],
  ],
  segue: 'Consulta de contas',
};

/** inicio e fim em trimestres: 0 é janeiro, e 4 é o fim de dezembro. */
export const ROADMAP = [
  { epico: '1. Consulta de contas', quando: '1º trimestre', inicio: 0, fim: 1, porque: 'Só faz leitura. Risco baixo para provar o padrão', segue: true },
  { epico: '2. Cadastro de clientes', quando: '2º trimestre', inicio: 1, fim: 2, porque: 'Pagamentos e Tarifas dependem dele' },
  { epico: '3. Pagamentos', quando: '3º trimestre', inicio: 2, fim: 3, porque: 'O mais crítico. Fica longe do prazo final' },
  { epico: '4. Cálculo de tarifas', quando: 'Início do 4º trimestre', inicio: 3, fim: 3.5, porque: 'Sem tela, menor impacto' },
  { epico: 'Folga e desligamentos', quando: 'Fim do 4º trimestre', inicio: 3.5, fim: 4, porque: 'Atraso acontece. O plano já conta com isso', folga: true },
];
export const NOTA_ROADMAP = 'O roadmap é revisto todo mês. Se algo entra, mostro o que sai.';

export const EPICO = {
  titulo: 'Modernizar a Consulta de contas',
  antes: [
    {
      rotulo: 'Problema',
      texto: 'Os analistas consultam saldo e extrato em um sistema VB6, preso a um servidor antigo, caro de manter e difícil de proteger.',
    },
    {
      rotulo: 'Resultado esperado',
      texto: 'os analistas fazem o mesmo trabalho na tela nova, com os mesmos valores, e o sistema antigo é desligado.',
    },
    { rotulo: 'Quem usa', texto: 'analistas de atendimento. Auditoria consulta os registros.' },
  ],
  entra: 'buscar cliente, ver saldo e extrato, exportar em PDF, registrar as consultas.',
  naoEntra: 'movimentar dinheiro, alterar cadastro, migrar dados. A tela nova lê a mesma base.',
  depois: [
    { rotulo: 'Sucesso', texto: 'nenhuma diferença de valor entre o antigo e o novo durante um fechamento de mês completo.' },
    { rotulo: 'Maior risco', texto: 'regra escondida no código que ninguém lembra.' },
  ],
};

export const REGRAS = {
  cabecalho: ['Nº', 'Regra', 'Fonte', 'Decisão'],
  linhas: [
    ['R1', 'O analista só vê contas da própria carteira', 'Código e usuário', 'Manter'],
    ['R2', 'Saldo disponível = saldo contábil menos valores bloqueados', 'Código e usuário', 'Manter'],
    ['R3', 'O extrato mostra no máximo 90 dias por consulta', 'Código', 'Manter'],
    ['R4', 'O CPF aparece completo na tela', 'Homologação', 'Mudar: mostrar mascarado'],
    ['R5', 'Toda consulta fica registrada', 'Não existia', 'Criar, a pedido da auditoria'],
    ['R6', 'O extrato abre com os últimos 30 dias, do mais recente para o mais antigo, 50 por página', 'Homologação e código', 'Manter'],
    ['R7', 'Botão de imprimir em formulário contínuo', 'Código', 'Descartar: ninguém usa'],
  ],
  seguem: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'],
  descartadas: ['R7'],
};
export const NAO_FUNCIONAL = 'Requisito não funcional: a consulta responde em até 2 segundos em 95% das vezes.';

/** A versão curta. Os critérios resumem os do card completo, com os mesmos valores. */
export const HISTORIA = {
  numero: 'H2',
  titulo: 'Consultar saldo e extrato',
  criterios: [
    'A analista Ana abre a conta 1234-5 e vê o saldo disponível de R$ 4.200,00 e os lançamentos dos últimos 30 dias.',
    'Se ela pede mais de 90 dias, vê "O período máximo é de 90 dias."',
    'Se a conta é de outra carteira, nenhum dado aparece.',
    'Toda consulta fica registrada.',
  ],
  campos: [
    { rotulo: 'Regras', valor: 'R1 a R6' },
    { rotulo: 'Depende de', valor: 'H1, Buscar um cliente da minha carteira' },
    { rotulo: 'Sprint', valor: '1' },
  ],
};

export const DEGRAUS = [
  { titulo: 'Testes', texto: 'os critérios CA1 a CA8 passam.' },
  { titulo: 'Revisão', texto: 'o desenvolvedor revisa o código, inclusive o escrito por IA.' },
  { titulo: 'Comparação', texto: '30 contas, valores iguais, centavo por centavo.' },
  { titulo: 'Homologação', texto: 'uma analista usa a tela e aprova.' },
  {
    titulo: 'Paralelo',
    texto: 'um grupo pequeno usa o novo durante um fechamento de mês. Sem diferença, todos migram, e o antigo é desligado.',
  },
];
export const NOTA_VALIDAR =
  'Se aparecer diferença, a pergunta é: erro novo ou erro antigo que ninguém tinha visto? A área decide.';
