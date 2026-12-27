import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { StoredChunk } from '../../api/ragApi';
import { SqlSnippet } from './SqlSnippet';

const label = (chunk: { chunk_index: number }) => `#${String(chunk.chunk_index + 1).padStart(2, '0')}`;

/** O chunk leva linhas de uma tabela? (o rótulo é escrito pelo chunkingEngine) */
const hasTable = (chunk: StoredChunk) => /(^|\n)Tabela \((\d+ linhas?|linhas? \d.*)\):\n- /.test(chunk.content);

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

const Repeated: React.FC<{ children: string }> = ({ children }) => (
  <mark className="rounded-xs bg-amber-100 px-0.5 text-amber-900">{children}</mark>
);

/** Por que o próximo chunk não repete o fim deste. */
function noOverlapReason(chunk: StoredChunk, next: StoredChunk | null, chunkOverlap: number): string {
  if (!next) return 'Este é o último chunk do documento.';
  if (chunkOverlap === 0) return 'O overlap está em zero.';
  if (next.section_heading !== chunk.section_heading)
    return `O chunk ${label(next)} já é de outra seção, “${next.section_heading}”. Só repito texto dentro da mesma seção.`;
  if (hasTable(chunk) || hasTable(next)) return 'Aqui tem tabela, e nela cada linha já se explica sozinha.';
  return `O chunk ${label(next)} começa num trecho novo.`;
}

/**
 * Mostra o chunk que a pessoa escolher, o seguinte logo abaixo (com o overlap em âmbar) e, com os
 * números reais de rag.chunks, como o corte foi feito.
 */
export const ChunkWalkthrough: React.FC<{ documentId: string; chunks: StoredChunk[]; chunkSize: number; chunkOverlap: number; position: number; onPosition: (n: number) => void }> = ({
  documentId,
  chunks,
  chunkSize,
  chunkOverlap,
  position,
  onPosition,
}) => {
  const [typed, setTyped] = useState('1');
  const show = onPosition;
  useEffect(() => setTyped(String(position)), [position]);

  const total = chunks.length;
  const chunk = chunks[Math.min(position, total) - 1] ?? null;
  const next = chunk ? (chunks[chunks.indexOf(chunk) + 1] ?? null) : null;
  const overlapped = next && next.overlap_chars > 0 ? next : null;

  // O fim do chunk (onde está o trecho repetido no seguinte) já aparece visível.
  const box = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = overlapped ? box.current.scrollHeight : 0;
  }, [chunk, overlapped]);

  if (!chunk) return null;

  const valid = /^\d+$/.test(typed) && Number(typed) >= 1 && Number(typed) <= total;
  const current = Math.min(position, total);
  const table = hasTable(chunk);
  const span = chunk.char_end - chunk.char_start;
  const endsSection = !next || next.section_heading !== chunk.section_heading;
  const shared = overlapped ? overlapped.content.slice(0, overlapped.overlap_chars) : '';
  const sharedStart = overlapped ? chunk.content.lastIndexOf(shared) : -1;
  const end = sharedStart >= 0 ? sharedStart : chunk.content.length;
  const inherited = Math.min(chunk.overlap_chars, end);
  const withOverlap = chunks.filter((c) => c.overlap_chars > 0);

  const sql = `SELECT chunk_index + 1 AS chunk, section_heading,
       char_start, char_end, length(content) AS chars,
       token_estimate, overlap_chars, content
  FROM rag.chunks
 WHERE document_id = '${documentId}'
 ORDER BY chunk_index;`;

  const arrow = 'rounded-md border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40';

  return (
    <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
          <label htmlFor="chunk-number" className="font-semibold text-slate-900">
            Ver o chunk
          </label>
          <button type="button" aria-label="Chunk anterior" disabled={current === 1} onClick={() => show(current - 1)} className={arrow}>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <input
            id="chunk-number"
            type="text"
            inputMode="numeric"
            value={typed}
            aria-invalid={!valid}
            aria-describedby={valid ? undefined : 'chunk-number-error'}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const value = e.target.value.trim();
              setTyped(value);
              if (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= total) show(Number(value));
            }}
            onBlur={() => setTyped(String(current))}
            className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <button type="button" aria-label="Próximo chunk" disabled={current === total} onClick={() => show(current + 1)} className={arrow}>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <span>de {total}</span>
          {!valid && (
            <span id="chunk-number-error" role="alert" className="text-red-700">
              Digite um número de 1 a {total}.
            </span>
          )}
        </div>
        {withOverlap.length > 0 && !overlapped && (
          <p className="mt-2 text-[11px] text-slate-600">
            Para ver um overlap neste documento,{' '}
            <button
              type="button"
              onClick={() => show(withOverlap[0].chunk_index)}
              className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900"
            >
              abra o chunk {withOverlap[0].chunk_index}
            </button>
          </p>
        )}
      </div>

      <div className="space-y-3">
        <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="mb-1.5 font-mono text-[11px] font-semibold text-slate-700">
            Chunk {label(chunk)} · {chunk.content.length} chars · ~{chunk.token_estimate} tokens
          </p>
          <p ref={box} className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words text-[11px] leading-relaxed text-slate-700">
            {inherited > 0 && <Repeated>{chunk.content.slice(0, inherited)}</Repeated>}
            {chunk.content.slice(inherited, end)}
            {end < chunk.content.length && <Repeated>{chunk.content.slice(end)}</Repeated>}
          </p>
        </div>
        {next && (
          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-mono text-[11px] font-semibold text-slate-700">
              Chunk {label(next)}
              {overlapped && ' – Overlap'} · {next.content.length} chars · ~{next.token_estimate} tokens
            </p>
            <p className="mb-1.5 mt-0.5 text-[11px] text-slate-600">
              {overlapped ? (
                <>
                  Em <Repeated>âmbar</Repeated>, os {overlapped.overlap_chars} caracteres que ele repete do fim do {label(chunk)}.
                </>
              ) : (
                <>Sem overlap. {noOverlapReason(chunk, next, chunkOverlap)}</>
              )}
            </p>
            <p className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words text-[11px] leading-relaxed text-slate-700">
              {shared && <Repeated>{shared}</Repeated>}
              {next.content.slice(shared.length)}
            </p>
          </div>
        )}
      </div>

      <p className="text-xs font-semibold text-slate-900">Passo a passo do recorte {label(chunk)}</p>
      <ol className="space-y-3">
        <Step n={1} title={`Janela de ${chunkSize} caracteres`}>
          Começo na seção “{chunk.section_heading}”, na posição {chunk.char_start} do documento, e tenho até {chunkSize} caracteres
          (o tamanho do chunk configurado).
          {chunk.overlap_chars > 0 && ` Este chunk já traz ${chunk.overlap_chars} caracteres do anterior, em âmbar no começo.`}
        </Step>
        {table ? (
          <Step n={2} title="Corte entre linhas da tabela">
            Coloco quantas linhas inteiras couberem na janela, cada uma com o nome das colunas. Se a próxima não cabe inteira, ela vai para
            o chunk seguinte.
          </Step>
        ) : endsSection ? (
          <Step n={2} title={`Corte no fim da seção: ${span} caracteres`}>
            A seção acabou antes do limite, então o chunk termina com ela, na posição {chunk.char_end}. Não misturo duas seções no mesmo
            chunk.
          </Step>
        ) : next && hasTable(next) ? (
          <Step n={2} title={`Corte antes da tabela: ${span} caracteres`}>
            Logo depois deste texto começa uma tabela, e ela vai nos próprios chunks.
          </Step>
        ) : (
          <Step n={2} title={`Corte num limite natural: ${span} caracteres`}>
            {span < chunkSize
              ? `Para não partir uma frase ao meio, recuo até o último fim de parágrafo, de frase ou de palavra antes do limite. O corte ficou na posição ${chunk.char_end}.`
              : `Não havia um fim de frase perto do limite, então cortei na posição ${chunk.char_end}.`}
          </Step>
        )}
        {overlapped ? (
          <Step n={3} title={`Overlap: ${overlapped.overlap_chars} caracteres repetidos`}>
            O chunk {label(overlapped)} não começa do zero: ele repete o fim do {label(chunk)} (em âmbar), a partir de uma palavra inteira.
            Se a ideia foi cortada na fronteira, ela aparece completa em pelo menos um dos dois.
          </Step>
        ) : (
          <Step n={3} title="Sem overlap com o próximo">{noOverlapReason(chunk, next, chunkOverlap)}</Step>
        )}
        {overlapped ? (
          <Step n={4} title={`Resultado: ${overlapped.content.length} caracteres ≈ ${overlapped.token_estimate} tokens`}>
            {label(overlapped)} = {overlapped.overlap_chars} caracteres repetidos + {overlapped.content.length - overlapped.overlap_chars}{' '}
            caracteres novos, até a posição {overlapped.char_end}. Gravo cada chunk como uma linha em rag.chunks, com o seu próprio embedding.
          </Step>
        ) : (
          <Step n={4} title={`Resultado: ${chunk.content.length} caracteres ≈ ${chunk.token_estimate} tokens`}>
            Gravo o {label(chunk)} como uma linha em rag.chunks, com o seu próprio embedding.
          </Step>
        )}
      </ol>

      <SqlSnippet title="Ver estes chunks direto no banco (tabela rag.chunks)" sql={sql} />
    </div>
  );
};
