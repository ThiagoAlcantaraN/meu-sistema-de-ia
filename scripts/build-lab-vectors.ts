/**
 * Gera server/lab/vectors.json: um vetor por pergunta de teste do laboratório.
 *
 * Usa um modelo aberto e gratuito, rodando neste computador; só roda de novo se
 * as perguntas de server/lab/dataset.ts mudarem. A simulação apenas lê o arquivo.
 * A biblioteca do modelo ocupa uns 300 MB, então fica fora do package.json:
 *
 *   npm install --prefix <pasta-temporaria> --ignore-scripts @huggingface/transformers
 *   npx tsx scripts/build-lab-vectors.ts <pasta-temporaria>
 *
 * O modelo (135 MB) é baixado do Hugging Face na primeira vez, para a mesma pasta.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { TOPICS, UNIQUE } from '../server/lab/dataset';

const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const tools = process.argv[2];
if (!tools) throw new Error('Diga a pasta onde instalou @huggingface/transformers.');

const library = createRequire(path.resolve(tools, 'package.json')).resolve('@huggingface/transformers');
const { env, pipeline } = await import(pathToFileURL(library).href);
env.cacheDir = path.resolve(tools, 'modelos');

const embed = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
const texts = [...TOPICS.flatMap((t) => t.phrasings), ...UNIQUE.map((q) => q.text)];
const vectors: Record<string, string> = {};
let dimensions = 0;
for (let i = 0; i < texts.length; i += 32) {
  const batch = texts.slice(i, i + 32);
  const rows: number[][] = (await embed(batch, { pooling: 'mean', normalize: true })).tolist();
  rows.forEach((row, j) => {
    dimensions = row.length;
    // Um byte por número: a perda no cosseno fica na terceira casa, e o arquivo cai para um quarto.
    const scale = 127 / Math.max(...row.map(Math.abs));
    vectors[batch[j]] = Buffer.from(Int8Array.from(row, (v) => Math.round(v * scale)).buffer).toString('base64');
  });
}
fs.writeFileSync(path.resolve('server/lab/vectors.json'), `${JSON.stringify({ model: MODEL, dimensions, vectors }, null, 1)}\n`);
console.log(`${texts.length} vetores de ${dimensions} números.`);
