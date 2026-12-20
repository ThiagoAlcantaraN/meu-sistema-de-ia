/**
 * Escolha do modelo que confere a fidelidade: mede quantos erros plantados cada
 * modelo pega e quantas respostas certas ele reprova à toa, com o prompt e a
 * chamada de produção (runVerifier).
 *
 * Os casos estão em scripts/verifier-cases.json: respostas escritas sobre os
 * documentos de exemplo, certas ou com um erro (número trocado, regra inventada,
 * premissa falsa na pergunta). Não grava nada no banco.
 *
 * Medido em 19/12/2026, com 69 casos e a pergunta no prompt:
 *   Haiku 5.5 médio (3 repetições): 129/129 erros, 1/78 alarme falso, US$ 0,0005 e 1,3 s por resposta
 *   Opus 5.5 baixo (1 repetição):     43/43 erros, 1/26 alarme falso, US$ 0,0145 e 2,4 s por resposta
 *
 * Rodar: npx tsx scripts/calibrate-verifier.ts [modelo] [esforço] [quantos casos]
 * Custo aproximado com os 69 casos: US$ 0,03 no Haiku e US$ 1,00 no Opus.
 */
import fs from 'fs';
import path from 'path';
import { claudeCost } from '../server/ai/pricing';
import { VERIFIER_MODEL, runVerifier, type VerifySource } from '../server/rag/guardrails';
import { SAMPLE_DOCUMENTS } from '../src/modules/rag/data/sampleDocuments';

interface VerifierCase {
  id: string;
  /** Seções que viram os trechos: P2 = 2ª seção do primeiro documento, G = segundo, S = a tabela. */
  sources: string[];
  question: string;
  answer: string;
  /** O tipo do erro plantado; null quando a resposta está certa. */
  error: string | null;
}

/** Chamadas ao mesmo tempo: acima disso, a conta esbarra no limite da API. */
const CONCURRENCY = 5;

function sampleSections(): Record<string, VerifySource> {
  const sections: Record<string, VerifySource> = {};
  const [policy, gateway, table] = SAMPLE_DOCUMENTS;
  for (const [prefix, doc] of [['P', policy], ['G', gateway]] as const) {
    const parts = doc.rawContent.replace(/<!--.*?-->\r?\n/g, '').split(/\r?\n(?=## )/).slice(1);
    parts.forEach((part, i) => {
      const [heading, ...body] = part.trim().split(/\r?\n/);
      sections[`${prefix}${i + 1}`] = { documentTitle: doc.title, sectionHeading: heading.replace('## ', ''), content: body.join('\n').trim() };
    });
  }
  const rows = table.rawContent.trim().split(/\r?\n/).map((row) => `| ${row.split(',').join(' | ')} |`);
  sections.S = { documentTitle: table.title, sectionHeading: 'Tabela', content: rows.join('\n') };
  return sections;
}

const [model = VERIFIER_MODEL, effort = 'medium', limit] = process.argv.slice(2);
const all: VerifierCase[] = JSON.parse(fs.readFileSync(path.resolve('scripts/verifier-cases.json'), 'utf8'));
const cases = all.slice(0, Number(limit) || undefined);
const sections = sampleSections();

const results: { id: string; error: string | null; flagged: boolean | null; ms: number; usd: number }[] = [];
const queue = [...cases];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const started = performance.now();
      const sources = c.sources.map((key) => sections[key]);
      const run = await runVerifier(model, effort as 'low' | 'medium' | 'high', { question: c.question, answer: c.answer, sources });
      results.push({
        id: c.id,
        error: c.error,
        flagged: run.claims && run.claims.some((claim) => !claim.supported),
        ms: performance.now() - started,
        usd: claudeCost(run.model, { inputTokens: run.usage.input_tokens, outputTokens: run.usage.output_tokens }),
      });
    }
  })
);

const measured = results.filter((r) => r.flagged !== null);
const wrong = measured.filter((r) => r.error);
const right = measured.filter((r) => !r.error);
const list = (rows: typeof results) => rows.map((r) => r.id).join(', ') || 'nenhum';
const times = measured.map((r) => r.ms).sort((a, b) => a - b);
console.log(`${model} (${effort}), ${measured.length} de ${cases.length} casos medidos`);
console.log(`Erros pegos:    ${wrong.filter((r) => r.flagged).length} de ${wrong.length} (escaparam: ${list(wrong.filter((r) => !r.flagged))})`);
console.log(`Alarmes falsos: ${right.filter((r) => r.flagged).length} de ${right.length} (${list(right.filter((r) => r.flagged))})`);
console.log(`Custo: US$ ${(measured.reduce((sum, r) => sum + r.usd, 0) / measured.length).toFixed(5)} por resposta`);
console.log(`Tempo: ${Math.round(times[Math.floor(times.length / 2)])} ms na mediana`);
