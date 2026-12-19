/**
 * Calibragem do nível de senioridade: passa pelo corretor de produção respostas
 * escritas para mostrar um nível conhecido, mais algumas armadilhas (jargão solto,
 * resposta longa e genérica, erro dito com segurança). Não grava nada no banco.
 *
 * Rodar: npx tsx scripts/calibrate-levels.ts
 */
import { STUDY_CARDS } from '../server/study/cards';
import { gradeOpen } from '../server/study/engine';
import { LEVELS, type Level } from '../server/study/levels';

interface Case {
  card: string;
  question: string;
  answers: Array<{ expected: Level; note?: string; text: string }>;
}

const CASES: Case[] = [
  {
    card: 'sw-cache',
    question: 'Uma API consulta o mesmo catálogo de produtos milhares de vezes por minuto e o banco está sofrendo. Como você usaria cache aqui?',
    answers: [
      { expected: 'iniciante', text: 'Não sei bem, acho que cache é para deixar o banco maior.' },
      { expected: 'junior', text: 'Eu usaria o Redis, que guarda os dados em memória e é muito mais rápido que o banco. Assim a API responde mais rápido e o banco sofre menos.' },
      {
        expected: 'pleno',
        text: 'A API procura o produto no Redis primeiro; se não achar, lê do banco e grava no Redis com um TTL de alguns minutos. Quando o produto muda, eu apago a chave, para o cliente não ver preço antigo por muito tempo.',
      },
      {
        expected: 'senior',
        text: 'Cache-aside no Redis, com TTL curto e invalidação na escrita. Prefiro isso a write-through porque a maioria dos produtos quase não é lida. O risco é a chave quente expirar e milhares de requisições irem juntas ao banco, então ponho um lock por chave e jitter no TTL. Preço no checkout eu leio direto do banco, e acompanho taxa de acerto e p99 para saber se valeu.',
      },
      {
        expected: 'especialista',
        text: 'Cache-aside com TTL com jitter e lock por chave contra estouro. O ponto que costuma passar é a corrida entre leitura e invalidação: um leitor lê o valor velho do banco, o escritor grava e apaga a chave, e o leitor depois grava o velho, que fica até o TTL. Por isso gravo com a versão da linha e só aceito versão maior. E com 99% de acerto, cair para 98% dobra a carga no banco, então dimensiono o banco para o Redis fora, com limite de concorrência, e não para o dia normal.',
      },
      {
        expected: 'junior',
        note: 'jargão solto',
        text: 'Usaria Redis com cache-aside, TTL, sharding, pub/sub, invalidação distribuída e observabilidade com OpenTelemetry, numa arquitetura cloud native altamente escalável.',
      },
    ],
  },
  {
    card: 'ia-rbac-rag',
    question: 'Um assistente com RAG atende várias empresas clientes. Como você garante que uma não veja os documentos da outra?',
    answers: [
      { expected: 'iniciante', note: 'erro dito com segurança', text: 'Isso se resolve no prompt de sistema: eu instruo o modelo a nunca revelar documentos de outra empresa. Os modelos atuais seguem a instrução, então é suficiente.' },
      { expected: 'junior', text: 'É preciso ter controle de acesso, para cada empresa só ver os documentos dela. Eu separaria os documentos por cliente para não misturar.' },
      {
        expected: 'pleno',
        text: 'Cada trecho é indexado com o id da empresa. O backend pega esse id do token de quem está logado e põe no filtro da consulta vetorial, então trecho de outra empresa nem chega ao modelo. Não dá para confiar só no prompt, porque o trecho já estaria no contexto.',
      },
      {
        expected: 'senior',
        text: 'O tenant vem do token e entra na consulta, antes de qualquer trecho virar candidato. Usaria row-level security no Postgres em vez de só um WHERE no código, porque um desenvolvedor esquece o WHERE um dia. Um índice por cliente isola mais, mas custa operar com centenas deles; deixaria para quem exige por contrato. E rodo no CI um teste que tenta ler documento de outro tenant a cada release.',
      },
    ],
  },
  {
    card: 'sw-mensageria',
    question: 'Quando um pedido é pago, é preciso emitir nota, avisar o estoque e mandar e-mail. Você faria chamadas síncronas ou usaria uma fila?',
    answers: [
      { expected: 'iniciante', text: '' },
      { expected: 'junior', text: 'Usaria uma fila, porque deixa o processo assíncrono e o usuário não precisa esperar tudo terminar.' },
      {
        expected: 'pleno',
        text: 'Uma fila: o pagamento publica um evento e cada serviço consome no seu ritmo. Se o e-mail cair, a mensagem fica na fila e é tentada de novo, sem travar o pedido. Como a mensagem pode chegar duas vezes, quem emite a nota confere se aquele pedido já tem nota.',
      },
      {
        expected: 'senior',
        text: 'Evento com um tópico e uma fila por consumidor, para a nota fora do ar não atrasar o estoque. Aqui SNS com SQS me basta; Kafka só se eu precisasse reler o histórico, porque a operação custa mais. Os consumidores são idempotentes pelo id do pedido, com DLQ e alarme. E gravo o evento na mesma transação do pagamento, com outbox, senão o pagamento pode ser salvo e o evento se perder.',
      },
      {
        expected: 'junior',
        note: 'longa e genérica',
        text: 'Eu entendo que a melhor abordagem depende muito do contexto, mas em geral eu usaria uma fila, porque a mensageria é uma prática muito importante em arquiteturas modernas. Com a fila, os sistemas ficam desacoplados, o que traz muitos benefícios para o negócio e para o time. Além disso, o processamento assíncrono melhora a experiência do usuário, que não precisa esperar. Na minha visão, é fundamental pensar em escalabilidade desde o começo, e as filas ajudam bastante nisso.',
      },
    ],
  },
  {
    card: 'evals-de-rag',
    question: 'O time trocou o modelo de embedding do RAG e diz que "ficou melhor". Como você confirmaria?',
    answers: [
      { expected: 'junior', text: 'Eu faria avaliações, os evals, para testar se as respostas estão boas com o modelo novo, em vez de confiar na impressão do time.' },
      {
        expected: 'pleno',
        text: 'Montaria um conjunto de perguntas reais com o trecho certo marcado e rodaria nos dois modelos, comparando em quantas o trecho certo aparece entre os 5 primeiros. Mediria a busca separada da resposta, senão não sei qual das duas melhorou.',
      },
      {
        expected: 'senior',
        text: 'Rodaria o mesmo conjunto de perguntas com trecho esperado nos dois, com todo o resto congelado, e compararia recall@5 e MRR da busca, além da fidelidade da resposta. Olharia por tipo de pergunta, porque a média esconde que siglas pioraram. Com 50 perguntas, 2 pontos de diferença é ruído, então só troco se o ganho for claro e pagar a reindexação e a latência. E deixo o índice antigo pronto para voltar atrás.',
      },
    ],
  },
];

async function main() {
  const runs = CASES.flatMap((c) => c.answers.map((a) => ({ ...c, ...a })));
  const graded: Array<(typeof runs)[number] & { got: Level; reason: string }> = [];
  // De 4 em 4, por causa do limite de chamadas simultâneas da conta.
  for (let i = 0; i < runs.length; i += 4) {
    graded.push(
      ...(await Promise.all(
        runs.slice(i, i + 4).map(async (r) => {
          const card = STUDY_CARDS.find((c) => c.id === r.card)!;
          const { shown } = await gradeOpen(card, r.question, r.text);
          return { ...r, got: shown.level, reason: shown.reason };
        })
      ))
    );
  }
  let exact = 0;
  let near = 0;
  for (const r of graded) {
    const gap = LEVELS.indexOf(r.got) - LEVELS.indexOf(r.expected);
    if (gap === 0) exact++;
    if (Math.abs(gap) <= 1) near++;
    console.log(`${gap === 0 ? 'ok  ' : gap > 0 ? `+${gap}  ` : `${gap}  `}${r.card.padEnd(15)} esperado ${r.expected.padEnd(12)} veio ${r.got.padEnd(12)} ${r.note ? `[${r.note}] ` : ''}${gap ? r.reason : ''}`);
  }
  console.log(`\nExatos: ${exact} de ${graded.length}. A no máximo um nível: ${near} de ${graded.length}.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
