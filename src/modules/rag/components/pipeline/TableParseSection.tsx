import React, { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import type { DocumentDetail } from '../../api/ragApi';
import { splitTables } from '../../engine/markdownTables';
import { StageSection } from './StageSection';

const BEFORE = `Regra 2 — Garantia Única 1 bem elegível (veículo, imóvel ou aplicação)
1,79% a.m. 60 meses`;
const AFTER = `- Modalidade: Regra 2 — Garantia Única; Garantia exigida: 1 bem elegível (veículo, imóvel ou aplicação); Taxa base: 1,79% a.m.; Prazo máximo: 60 meses`;

const STEPS = [
  {
    title: '1. Encontro as células',
    text: 'Leio as bordas e os fundos coloridos desenhados na página. São eles que me dizem onde cada linha e cada coluna começam e terminam.',
  },
  {
    title: '2. Devolvo cada texto à sua célula',
    text: 'Uso a posição do texto. Se a célula quebrou em duas linhas, eu junto de novo. Se ela é mesclada, repito o valor em todas as linhas que ela cobre.',
  },
  {
    title: '3. Sigo a tabela na outra página',
    text: 'Quando ela continua na página seguinte, junto as partes e tiro o cabeçalho repetido.',
  },
  {
    title: '4. Não corto linha no chunking',
    text: 'Escrevo cada linha com o nome das colunas e mantenho a linha inteira no mesmo chunk. Assim a taxa nunca se separa da regra dela.',
  },
];

/** 1.3 O que faço quando o documento tem tabela, e o que encontrei no documento aberto. */
export const TableParseSection: React.FC<{ document: DocumentDetail | null }> = ({ document }) => {
  const tables = useMemo(
    () => splitTables(document?.parsed_markdown ?? '').flatMap((block) => (block.kind === 'table' ? [block.table] : [])),
    [document]
  );
  const rows = tables.reduce((sum, table) => sum + table.rows.length, 0);

  return (
    <StageSection
      step="1.3"
      title="E quando o documento tem tabela?"
      description="Tabela em PDF é uma dor conhecida de quem trabalha com RAG. O PDF não guarda uma tabela: guarda textos soltos, cada um numa posição da página. Se eu lesse só o texto, as colunas se perderiam, e a taxa de uma regra poderia parar na linha de outra."
      aside={
        <a
          href="https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main/server/rag/pdfTables.ts"
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900"
        >
          server/rag/pdfTables.ts <ExternalLink className="h-3 w-3" />
        </a>
      }
    >
      <p className="max-w-3xl text-xs leading-relaxed text-slate-700">
        Escolher entre Markdown e JSON não resolve isso: se a coluna já se perdeu na leitura, os dois só guardam o erro num
        formato diferente. Por isso eu resolvo antes, no parse, e levo o mesmo cuidado para o chunking:
      </p>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((step) => (
          <li key={step.title} className="rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-900">{step.title}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{step.text}</p>
          </li>
        ))}
      </ol>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <figure className="min-w-0">
          <figcaption className="mb-1 text-[11px] font-medium text-slate-700">Como a leitura simples do PDF me entregava uma linha</figcaption>
          <pre className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600">{BEFORE}</pre>
        </figure>
        <figure className="min-w-0">
          <figcaption className="mb-1 text-[11px] font-medium text-slate-700">Como a mesma linha chega ao chunk agora</figcaption>
          <pre className="whitespace-pre-wrap break-words rounded-lg bg-emerald-50 p-3 font-mono text-[11px] leading-relaxed text-slate-800">{AFTER}</pre>
        </figure>
      </div>

      {document && (
        <p className="mt-3 text-xs text-slate-700">
          {tables.length > 0 ? (
            <>
              Em <strong className="font-semibold text-slate-900">{document.title}</strong>, encontrei {tables.length}{' '}
              {tables.length === 1 ? 'tabela' : 'tabelas'}, com {rows} {rows === 1 ? 'linha' : 'linhas'} no total. Dá para conferir no resultado
              do parse, logo acima.
            </>
          ) : (
            <>
              Em <strong className="font-semibold text-slate-900">{document.title}</strong>, não encontrei nenhuma tabela.
            </>
          )}
        </p>
      )}
      <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-600">
        <strong className="font-semibold text-slate-800">Até onde vai:</strong> preciso que a tabela tenha alguma linha ou fundo desenhado, e PDF
        escaneado fica de fora. Nesses casos, eu usaria um serviço que lê o layout da página, como o Azure Document Intelligence. E, se o
        número entra num cálculo, prefiro buscar o dado num banco ou numa API a confiar no texto encontrado.
      </p>
    </StageSection>
  );
};
