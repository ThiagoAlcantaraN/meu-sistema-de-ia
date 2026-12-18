import React, { useEffect, useRef } from 'react';
import type { StoredChunk } from '../../api/ragApi';
import { SqlSnippet } from './SqlSnippet';

const label = (chunk: { chunk_index: number }) => `#${String(chunk.chunk_index + 1).padStart(2, '0')}`;

const Step: React.FC<{ n: number; title: string; children: React.ReactNode }> = ({ n, title, children }) => (
  <li className="flex gap-3">
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[11px] font-semibold text-white">
      {n}
    </span>
    <div className="min-w-0 text-[11px] leading-relaxed text-slate-600">
      <p className="text-xs font-semibold text-slate-900">{title}</p>
      {children}
    </div>
  </li>
);

/**
 * Conta, com os números reais de rag.chunks, como o primeiro par de chunks com
 * overlap foi recortado: janela, corte no limite natural, overlap e resultado.
 */
export const FirstCutWalkthrough: React.FC<{ documentId: string; chunks: StoredChunk[]; chunkSize: number }> = ({
  documentId,
  chunks,
  chunkSize,
}) => {
  // O fim do primeiro chunk (onde está o trecho repetido) começa visível.
  const firstBox = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (firstBox.current) firstBox.current.scrollTop = firstBox.current.scrollHeight;
  }, [chunks]);
  const index = chunks.findIndex((c, i) => i > 0 && c.overlap_chars > 0);
  const first = index > 0 ? chunks[index - 1] : chunks[0];
  const second = index > 0 ? chunks[index] : null;
  if (!first) return null;

  const span = first.char_end - first.char_start;
  const cutEarly = span < chunkSize;
  const shared = second ? second.content.slice(0, second.overlap_chars) : '';
  const sharedStart = second ? first.content.lastIndexOf(shared) : -1;
  const fresh = second ? second.content.length - second.overlap_chars : 0;

  const sql = `SELECT chunk_index + 1 AS chunk, section_heading,
       char_start, char_end, length(content) AS chars,
       token_estimate, overlap_chars, content
  FROM rag.chunks
 WHERE document_id = '${documentId}'
 ORDER BY chunk_index;`;

  return (
    <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
      <p className="text-xs font-semibold text-slate-900">
        Passo a passo do {first.chunk_index === 0 ? 'primeiro recorte' : `recorte ${label(first)}`} deste documento
      </p>

      <ol className="space-y-3">
        <Step n={1} title={`Janela de ${chunkSize} caracteres`}>
          O algoritmo que implementei começa na seção “{first.section_heading}”, na posição {first.char_start} do documento, e olha os
          próximos {chunkSize} caracteres (o tamanho do chunk configurado).
        </Step>
        <Step n={2} title={`Corte num limite natural: ${span} caracteres ≈ ${Math.ceil(span / 4)} tokens`}>
          {cutEarly ? (
            <>
              Para não partir uma frase ao meio, fiz o corte recuar até o último fim de parágrafo, de frase ou de palavra
              antes do limite. O chunk {label(first)} ficou com as posições {first.char_start} a {first.char_end}: {span}{' '}
              caracteres, cerca de {Math.ceil(span / 4)} tokens (a conta usada é 1 token ≈ 4 caracteres).
            </>
          ) : (
            <>
              O texto chegou ao limite sem um fim de frase perto, então o corte ficou em {span} caracteres (posições{' '}
              {first.char_start} a {first.char_end}), cerca de {Math.ceil(span / 4)} tokens.
            </>
          )}
          {first.overlap_chars > 0 && ` Ele mesmo já começa com ${first.overlap_chars} caracteres herdados do chunk anterior.`}
        </Step>
        {second ? (
          <>
            <Step n={3} title={`Overlap: ${second.overlap_chars} caracteres repetidos`}>
              O chunk {label(second)} não começa do zero: ele repete o fim do {label(first)} (em âmbar), a partir de uma
              palavra inteira. Se a ideia foi cortada na fronteira, ela aparece completa em pelo menos um dos dois.
            </Step>
            <Step n={4} title={`Resultado: ${second.content.length} caracteres ≈ ${second.token_estimate} tokens`}>
              {label(second)} = {second.overlap_chars} caracteres herdados + {fresh} caracteres novos, até o próximo corte
              (posição {second.char_end}). Gravo cada chunk como uma linha em rag.chunks, com o seu próprio embedding.
            </Step>
          </>
        ) : (
          <Step n={3} title="Sem overlap neste documento">
            Nenhum chunk herdou texto do anterior: o overlap está em zero ou as seções são curtas e cabem num chunk só
            (limitei o overlap à mesma seção).
          </Step>
        )}
      </ol>

      <div className={`grid grid-cols-1 gap-3 ${second ? 'lg:grid-cols-2' : ''}`}>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="mb-1.5 font-mono text-[11px] font-semibold text-slate-700">
            Chunk {label(first)} · {first.content.length} chars · ~{first.token_estimate} tokens
          </p>
          <p ref={firstBox} className="max-h-56 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700">
            {second && sharedStart >= 0 ? (
              <>
                {first.content.slice(0, sharedStart)}
                <mark className="rounded-xs bg-amber-100 px-0.5 text-amber-900">{first.content.slice(sharedStart)}</mark>
              </>
            ) : (
              first.content
            )}
          </p>
        </div>
        {second && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="mb-1.5 font-mono text-[11px] font-semibold text-slate-700">
              Chunk {label(second)} · {second.content.length} chars · ~{second.token_estimate} tokens
            </p>
            <p className="max-h-56 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700">
              <mark className="rounded-xs bg-amber-100 px-0.5 text-amber-900">{shared}</mark>
              {second.content.slice(shared.length)}
            </p>
          </div>
        )}
      </div>

      <SqlSnippet title="Ver estes chunks direto no banco (tabela rag.chunks)" sql={sql} />
    </div>
  );
};
