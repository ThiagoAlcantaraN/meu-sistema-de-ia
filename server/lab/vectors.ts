/**
 * Os vetores prontos das perguntas de teste (scripts/build-lab-vectors.ts).
 * Lidos do disco só quando o laboratório precisa: em produção, nunca.
 */
import fs from 'node:fs';
import path from 'node:path';

interface VectorFile {
  model: string;
  dimensions: number;
  vectors: Record<string, string>;
}

let file: VectorFile | null = null;
const cache = new Map<string, Float32Array>();

/** Vetor de tamanho 1, ou null se a pergunta não é da massa de teste. */
export function vectorOf(text: string): Float32Array | null {
  file ??= JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'server/lab/vectors.json'), 'utf8')) as VectorFile;
  const known = cache.get(text);
  if (known) return known;
  const encoded = Object.hasOwn(file.vectors, text) ? file.vectors[text] : null;
  if (!encoded) return null;
  const bytes = Buffer.from(encoded, 'base64');
  const values = new Float32Array(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length));
  const norm = Math.hypot(...values);
  const vector = values.map((v) => v / norm);
  cache.set(text, vector);
  return vector;
}

/** Cosseno entre vetores de tamanho 1: o produto escalar basta. */
export function similarity(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
