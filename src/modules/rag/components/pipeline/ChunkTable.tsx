import React from 'react';
import type { StoredChunk } from '../../api/ragApi';

const label = (chunk: { chunk_index: number }) => `#${String(chunk.chunk_index + 1).padStart(2, '0')}`;

/** Os primeiros números do vetor, como na coluna embedding, e quantos faltam. */
const vectorPreview = (chunk: StoredChunk) =>
  `[${chunk.embedding_preview.map((n) => n.toFixed(4)).join(', ')}, … mais ${chunk.dimensions - chunk.embedding_preview.length}]`;

const Head: React.FC<{ name: string; type: string; className?: string }> = ({ name, type, className = '' }) => (
  <th scope="col" className={`px-3 py-2 text-left align-bottom ${className}`}>
    <span className="block font-mono text-[11px] font-semibold text-slate-900">{name}</span>
    <span className="block font-mono text-[10px] font-normal text-slate-500">{type}</span>
  </th>
);

/** As linhas de rag.chunks como estão no banco: o texto, o embedding dele e, se pedido, quem pode ver. */
export const ChunkTable: React.FC<{ chunks: StoredChunk[]; caption: string; showAccess?: boolean }> = ({ chunks, caption, showAccess }) => (
  <div className="overflow-x-auto rounded-lg border border-slate-200">
    <table className="w-full min-w-[640px] table-fixed border-collapse text-[11px] leading-relaxed">
      <caption className="sr-only">{caption}</caption>
      <thead className="border-b border-slate-200 bg-slate-100">
        <tr>
          <Head name="chunk_index" type="integer" className="w-28" />
          <Head name="content" type="text" />
          <Head name="embedding" type={`vector(${chunks[0]?.dimensions ?? 1024})`} className="w-44" />
          {showAccess && <Head name="access_profile" type="text" className="w-36" />}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200 bg-white">
        {chunks.map((chunk) => (
          <tr key={chunk.id} className="align-top">
            <th scope="row" className="px-3 py-2.5 text-left font-normal">
              {/* No banco o índice começa em 0; na tela, o primeiro chunk é o #01. */}
              <span className="block font-mono font-semibold tabular-nums text-slate-900">{chunk.chunk_index}</span>
              <span className="block text-[10px] text-slate-500">
                chunk {label(chunk)}
                {chunk.overlap_chars > 0 && ' – Overlap'}
              </span>
            </th>
            <td className="px-3 py-2.5">
              <div className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-slate-700">
                {chunk.overlap_chars > 0 && (
                  <mark className="rounded-xs bg-amber-100 px-0.5 text-amber-900">{chunk.content.slice(0, chunk.overlap_chars)}</mark>
                )}
                {chunk.content.slice(chunk.overlap_chars)}
              </div>
            </td>
            <td className="break-words px-3 py-2.5 font-mono text-[10px] text-slate-600">{vectorPreview(chunk)}</td>
            {showAccess && <td className="px-3 py-2.5 font-medium text-blue-800">{chunk.access_profile}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
