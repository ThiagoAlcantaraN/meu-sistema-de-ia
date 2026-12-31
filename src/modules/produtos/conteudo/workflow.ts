import type { EtapaId } from '../tipos';

export const SUBTITULO = 'Do roadmap ao card pronto: um exemplo do começo ao fim.';
export const FICTICIO = 'Banco, pessoas e dados fictícios.';
export const CENARIO =
  'Um banco precisa modernizar sistemas antigos até o fim do ano. Não há documentação, e quem programou já saiu. Só restaram o código e quem usa.';

export const UPSTREAM = 'Tudo o que vem antes do código. Entender, escolher e detalhar o que vale construir.';
export const DOWNSTREAM = 'Construir, testar, liberar e acompanhar.';

/** Toda etapa tem as mesmas partes, e a tela as mostra sempre no mesmo lugar. */
export interface TextoDaEtapa {
  pergunta: string;
  comoFaco: string[];
  comoAIaAjuda: string;
  prontoQuando: string;
}

export const TEXTOS: Record<EtapaId, TextoDaEtapa> = {
  mapear: {
    pergunta: 'O que existe, e o que não pode falhar?',
    comoFaco: [
      'Listo os sistemas e pergunto: qual não pode chegar ao fim do ano sem estar pronto?',
      'Converso com quem usa, em blocos curtos, porque essa pessoa tem o dia dela.',
      'Anoto o que depende do quê.',
    ],
    comoAIaAjuda: 'lê o código antigo e lista telas, tabelas e integrações. Eu confiro.',
    prontoQuando: 'cada sistema tem um dono, um impacto e suas dependências.',
  },
  roadmap: {
    pergunta: 'Em que ordem, e por quê?',
    comoFaco: [
      'Ordeno por impacto, risco e dependência, e não por quem pede mais alto.',
      'Começo por um sistema pequeno, para provar o padrão novo. Depois vem o mais crítico, ainda com folga.',
      'Cada bloco do roadmap vira um épico.',
    ],
    comoAIaAjuda: 'simula ordens diferentes e aponta dependências esquecidas. A decisão é minha, com as áreas.',
    prontoQuando: 'qualquer pessoa consegue dizer por que o primeiro é o primeiro.',
  },
  epico: {
    pergunta: 'Qual resultado este bloco entrega?',
    comoFaco: [
      'Escrevo o problema antes da solução.',
      'Digo o que entra e, principalmente, o que não entra.',
      'Defino como vamos saber que deu certo.',
    ],
    comoAIaAjuda: 'critica o texto e pergunta o que ficou vago.',
    prontoQuando: 'dá para dizer não a um pedido usando o próprio texto do épico.',
  },
  requisitos: {
    pergunta: 'Quais regras existem de verdade?',
    comoFaco: [
      'Junto três fontes: a conversa com quem usa, o sistema em homologação e o código.',
      'Para cada regra, decido: manter, mudar, criar ou descartar.',
      'Se o código diz uma coisa e a pessoa diz outra, eu pergunto antes de escrever.',
    ],
    comoAIaAjuda: 'explica cada trecho do código e aponta onde a regra está. Só vale depois que alguém da área confirma.',
    prontoQuando: 'toda regra tem fonte, decisão e alguém que confirmou.',
  },
  historias: {
    pergunta: 'Qual é o menor pedaço que já ajuda alguém?',
    comoFaco: [
      'Quebro o épico em entregas que uma pessoa consegue usar e testar.',
      'Não quebro em banco, API e tela. Assim, ninguém usa nada até o fim.',
      'Distribuo nas sprints conforme o que o time consegue entregar.',
    ],
    comoAIaAjuda: 'sugere a quebra e procura regra que ficou sem história.',
    prontoQuando: 'toda regra mantida, mudada ou criada aparece em pelo menos uma história.',
  },
  card: {
    pergunta: 'Uma pessoa ou uma IA consegue construir só com isto?',
    comoFaco: [
      'Sigo sempre a mesma ordem: contexto, quem, o quê, por quê, onde, regras e resultado esperado.',
      'Troco adjetivo por exemplo com valor. "Rápido" vira "até 2 segundos".',
      'Escrevo o que acontece quando dá errado e o que fica de fora.',
    ],
    comoAIaAjuda:
      'uma skill com o meu modelo escreve a primeira versão. Depois, peço que ela liste as dúvidas que teria para construir. Cada dúvida é um buraco no card.',
    prontoQuando: 'quem lê não precisa adivinhar nenhuma regra.',
  },
  validar: {
    pergunta: 'O novo faz o mesmo que o antigo, e alguém confirmou?',
    comoFaco: [
      'Comparo o antigo e o novo com os mesmos dados.',
      'Quem usa aprova, e não só quem construiu.',
      'Só desligo o antigo depois de um período em paralelo, com plano de volta.',
    ],
    comoAIaAjuda: 'escreve os testes a partir dos critérios de aceite e aponta diferenças entre os dois sistemas.',
    prontoQuando: 'o sistema antigo está desligado, e ninguém sente falta dele.',
  },
};
