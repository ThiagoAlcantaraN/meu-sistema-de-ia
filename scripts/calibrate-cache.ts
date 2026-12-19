/**
 * Calibragem do cache semântico: mede, com o embedding e o juiz de produção, a
 * similaridade de perguntas que pedem a mesma coisa e de perguntas "quase iguais"
 * (um detalhe muda a resposta). Não grava nada no banco.
 *
 * Rodar: npx tsx scripts/calibrate-cache.ts
 */
import { embedTexts } from '../server/ai/cohere';
import { CACHE_MIN_SIMILARITY, judgeSameQuestion } from '../server/rag/answerCache';

const SAME: [string, string][] = [
  ['Qual o tamanho alvo de um chunk?', 'Qual deve ser o tamanho de cada chunk?'],
  ['Qual o tamanho recomendado para cada pedaço de texto na indexação?', 'Que tamanho de chunk devo usar ao indexar?'],
  ['Por quanto tempo precisamos guardar o histórico de conversas com o agente?', 'Qual o prazo de retenção das conversas com o agente?'],
  ['A cada quantos dias as chaves KMS do banco vetorial são rotacionadas?', 'De quanto em quanto tempo as chaves que protegem o banco vetorial são trocadas?'],
  ['Qual a meta de latência p99 da autorização no Gateway Pix?', 'Em quantos milissegundos, no p99, o Gateway Pix precisa autorizar?'],
  ['Por quanto tempo a Idempotency-Key fica guardada?', 'Qual o tempo de vida da chave de idempotência?'],
  ['Qual valor de transação exige assinatura HSM da Diretoria Financeira?', 'A partir de que valor uma transferência precisa da assinatura da Diretoria Financeira?'],
  ['Quanto tempo um valor contestado fica retido quando há pedido de devolução?', 'Num pedido de devolução, por quantas horas o dinheiro contestado fica bloqueado?'],
  ['Quem responde pelo banco vetorial?', 'Quem é o responsável pelo banco vetorial?'],
  ['Qual o prazo para pedir reembolso?', 'Até quando posso solicitar o reembolso?'],
];

const DIFFERENT: [string, string][] = [
  ['Qual o prazo de férias para CLT?', 'Qual o prazo de férias para PJ?'],
  ['Qual o tamanho mínimo de um chunk?', 'Qual o tamanho máximo de um chunk?'],
  ['Qual a meta de latência p99 da autorização no Gateway Pix?', 'Qual a meta de latência p95 da autorização no Gateway Pix?'],
  ['Qual o limite do Pix durante o dia?', 'Qual o limite do Pix durante a noite?'],
  ['O que posso enviar para o modelo externo?', 'O que não posso enviar para o modelo externo?'],
  ['Quem aprova transferências acima de R$ 50 mil?', 'Quem aprova transferências acima de R$ 500 mil?'],
  ['A cada quantos dias as chaves KMS do banco vetorial são rotacionadas?', 'Quem rotaciona as chaves KMS do banco vetorial?'],
  ['Qual o tamanho alvo de um chunk?', 'Qual o overlap alvo de um chunk?'],
  ['Por quanto tempo a Idempotency-Key fica guardada?', 'Por que a Idempotency-Key fica guardada?'],
  ['Qual a política de retenção de 2025?', 'Qual a política de retenção de 2026?'],
];

const cosine = (a: number[], b: number[]) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
  return dot / Math.sqrt(na * nb);
};

async function measure(pairs: [string, string][], same: boolean) {
  const vectors = await embedTexts(pairs.flat(), 'search_query');
  return Promise.all(
    pairs.map(async ([a, b], i) => {
      const similarity = cosine(vectors[i * 2], vectors[i * 2 + 1]);
      const { index, reason } = await judgeSameQuestion(b, [a]);
      return { a, b, same, similarity, judged: index === 0, reason };
    })
  );
}

const rows = [...(await measure(SAME, true)), ...(await measure(DIFFERENT, false))].sort((x, y) => y.similarity - x.similarity);
for (const r of rows) {
  const ok = r.judged === r.same ? 'ok  ' : 'ERRO';
  console.log(`${r.similarity.toFixed(3)} ${r.same ? 'igual    ' : 'diferente'} juiz:${r.judged ? 'sim' : 'não'} ${ok} ${r.a} | ${r.b} (${r.reason})`);
}
const sims = (same: boolean) => rows.filter((r) => r.same === same).map((r) => r.similarity);
console.log(`\niguais:     ${Math.min(...sims(true)).toFixed(3)} a ${Math.max(...sims(true)).toFixed(3)}`);
console.log(`diferentes: ${Math.min(...sims(false)).toFixed(3)} a ${Math.max(...sims(false)).toFixed(3)}`);
console.log(`corte em uso: ${CACHE_MIN_SIMILARITY} · juiz acertou ${rows.filter((r) => r.judged === r.same).length} de ${rows.length}`);
process.exit(0);
