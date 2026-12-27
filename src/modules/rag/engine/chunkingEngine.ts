import type {
  AccessProfile,
  DocumentChunk,
  DocumentSourceType,
  PipelineConfig,
} from '../../../shared/types/domain';
import { MAX_CHUNK_CHARS } from './chunkSize';
import { rowSentence, splitTables, type MarkdownBlock, type MarkdownTable } from './markdownTables';

/**
 * Converte formatos heterogêneos (CSV, JSON, texto bruto, Markdown)
 * em Markdown estruturado e limpo para o estágio de chunking.
 */
export function normalizeToMarkdown(
  rawContent: string,
  title: string,
  sourceType: DocumentSourceType
): string {
  const trimmed = rawContent.trim();
  if (!trimmed) {
    return `# ${title}\n\n(Documento vazio)`;
  }

  if (sourceType === 'csv') {
    return convertCsvToMarkdown(trimmed, title);
  }

  if (sourceType === 'json') {
    return convertJsonToMarkdown(trimmed, title);
  }

  // Para txt, pdf-simulado ou md: garante um H1 inicial se ainda não existir
  const hasHeading = /^#\s+/m.test(trimmed);
  if (hasHeading && sourceType !== 'pdf') {
    return trimmed;
  }

  return [`# ${title}`, '', ...promoteHeadings(trimmed.split(/\r?\n/).map((l) => l.trim()))]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

type HeadingKind = { level: 2 | 3; kind: string; bare?: boolean };

const isUpperCase = (line: string) => /[A-ZÀ-Ý]{4}/.test(line) && line === line.toUpperCase();

/** Reconhece uma linha que parece título em texto puro: normas, contratos e manuais. */
function headingOf(line: string): HeadingKind | null {
  if (line.startsWith('|')) return null;
  // Título é curto e não termina como frase; "1. Abra o app." é item de lista.
  if (line.length >= 90 || /[.,;:]$/.test(line)) return null;
  // CAPÍTULO II · TÍTULO I · ANEXO A (e, um nível abaixo, SEÇÃO III)
  const division = line.match(/^(T[ÍI]TULO|CAP[ÍI]TULO|ANEXO|PARTE|LIVRO|SUBSE[ÇC][ÃA]O|SE[ÇC][ÃA]O)\s+([IVXLCDM]+|\d+|[A-Z]|[ÚU]NIC[OA])\b(.*)$/i);
  if (division) return { level: /^(SUB)?SE/i.test(division[1]) ? 3 : 2, kind: division[1].toLowerCase(), bare: !division[3].trim() };
  // 3. Prazos · 3.2 Prazos de resposta
  const numbered = line.match(/^(\d{1,2}(?:\.\d{1,2})*)\.?\s+[A-ZÀ-Ý]/);
  if (numbered) {
    const depth = numbered[1].split('.').length;
    return { level: depth === 1 ? 2 : 3, kind: `numerado-${depth}` };
  }
  // DISPOSIÇÕES GERAIS
  if (isUpperCase(line) && line.split(' ').length <= 8) return { level: 2, kind: 'maiúsculas' };
  return null;
}

/**
 * Marca os títulos com ## e ###. Duas linhas seguidas do mesmo tipo são uma lista
 * ou uma tabela, não títulos: viram texto, porque um título sem corpo não vai
 * para nenhum chunk e o conteúdo se perderia.
 */
function promoteHeadings(lines: string[]): string[] {
  const filled = lines.map((line, i) => ({ line, i })).filter(({ line }) => line);
  const kinds = filled.map(({ line }) => headingOf(line));
  const out = [...lines];
  for (let n = 0; n < filled.length; n++) {
    const kind = kinds[n];
    if (!kind) continue;
    const { line, i } = filled[n];
    const next = filled[n + 1];
    // "CAPÍTULO II" costuma trazer o nome na linha de baixo: os dois formam um título só.
    if (kind.bare && next && !next.line.startsWith('|') && (kinds[n + 1]?.kind === 'maiúsculas' || (!kinds[n + 1] && next.line.length < 60 && !/[.,;:]$/.test(next.line)))) {
      out[i] = `${'#'.repeat(kind.level)} ${line} · ${next.line}`;
      out[next.i] = '';
      n++;
      continue;
    }
    if (kind.kind === kinds[n + 1]?.kind || kind.kind === kinds[n - 1]?.kind || !next) continue;
    out[i] = `${'#'.repeat(kind.level)} ${line}`;
  }
  return out;
}

/** Títulos que a conversão de CSV e JSON cria: agrupam, mas não dizem nada sobre o conteúdo. */
const ROWS_HEADING = 'Registros Detalhados por Linha';
const JSON_HEADING = 'Estrutura JSON Normalizada';

function convertCsvToMarkdown(csvText: string, title: string): string {
  const rows = csvText
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);

  if (rows.length === 0) return `# ${title}`;

  const splitRow = (row: string) =>
    row.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));

  const headers = splitRow(rows[0]);
  const bodyRows = rows.slice(1).map(splitRow);

  const perfilIdx = headers.findIndex((h) => /perfil|rbac|acesso/i.test(h));
  const mdLines: string[] = [`# ${title}`, ''];
  if (perfilIdx < 0) {
    mdLines.push('## Tabela Estruturada (Convertida de CSV)', '', `| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`);
    for (const cols of bodyRows) mdLines.push(`| ${headers.map((_, idx) => (cols[idx] ?? '').replace(/\|/g, '/')).join(' | ')} |`);
    return mdLines.join('\n');
  }

  // Cada linha tem o seu perfil de acesso: vira uma seção própria, para nenhuma aparecer a quem não pode ver.
  mdLines.push(`## ${ROWS_HEADING}`);
  for (const cols of bodyRows) {
    // Perfil que não reconheço fica com o mais restrito.
    mdLines.push('', `<!-- rbac: ${normalizeProfileTag(cols[perfilIdx]) ?? 'Diretoria & Segurança'} -->`);
    const itemTitle = cols[0] || 'Registro';
    mdLines.push(`### ${itemTitle}`);
    headers.forEach((h, idx) => {
      if (cols[idx]) {
        mdLines.push(`- **${h}**: ${cols[idx]}`);
      }
    });
  }

  return mdLines.join('\n');
}

function convertJsonToMarkdown(jsonText: string, title: string): string {
  try {
    const parsed = JSON.parse(jsonText);
    const lines: string[] = [`# ${title}`, '', `## ${JSON_HEADING}`, ''];

    const renderValue = (val: unknown, depth = 0): void => {
      if (Array.isArray(val)) {
        val.forEach((item, index) => {
          if (typeof item === 'object' && item !== null) {
            lines.push(`${'  '.repeat(depth)}- **Item ${index + 1}**`);
            renderValue(item, depth + 1);
          } else {
            lines.push(`${'  '.repeat(depth)}- ${String(item)}`);
          }
        });
      } else if (typeof val === 'object' && val !== null) {
        for (const [k, v] of Object.entries(val)) {
          if (typeof v === 'object' && v !== null) {
            lines.push(`${depth === 0 ? '### ' : `${'  '.repeat(depth)}- **`}${k}${depth === 0 ? '' : '**'}`);
            renderValue(v, depth + 1);
          } else {
            lines.push(`${'  '.repeat(depth)}- **${k}**: ${String(v)}`);
          }
        }
      } else {
        lines.push(String(val));
      }
    };

    renderValue(parsed);
    return lines.join('\n');
  } catch {
    return `# ${title}\n\n\`\`\`json\n${jsonText}\n\`\`\``;
  }
}

function normalizeProfileTag(raw?: string): AccessProfile | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.includes('diretoria') || lower.includes('segurança') || lower.includes('seguranca')) {
    return 'Diretoria & Segurança';
  }
  if (lower.includes('jurídico') || lower.includes('juridico') || lower.includes('compliance')) {
    return 'Jurídico & Compliance';
  }
  if (lower.includes('engenharia')) {
    return 'Engenharia';
  }
  if (lower.includes('público') || lower.includes('publico')) {
    return 'Público Interno';
  }
  if (/^clientes?$/.test(lower.trim())) return 'Cliente';
  return null;
}

export interface MarkdownSection {
  heading: string;
  accessProfile: AccessProfile;
  body: string;
  /** O perfil veio de uma marcação; sem ela, a seção segue o perfil padrão do documento. */
  marked: boolean;
  /** Linha do Markdown em que a seção começa. */
  startLine: number;
}

/** Marcação que devolve as próximas seções ao perfil padrão do documento. */
const DEFAULT_MARK = 'padrão';

/**
 * Quebra o Markdown em seções lógicas respeitando marcações <!-- rbac: ... -->
 * e cabeçalhos (## / ###). Usado pelo chunking e pelo parse para JSON.
 */
export function splitMarkdownIntoSections(
  markdown: string,
  defaultProfile: AccessProfile
): MarkdownSection[] {
  const lines = markdown.split(/\r?\n/);
  const sections: MarkdownSection[] = [];

  let currentHeading = 'Introdução';
  let parentHeading = '';
  let currentProfile: AccessProfile = defaultProfile;
  let marked = false;
  let startLine = 0;
  let buffer: string[] = [];

  const flush = () => {
    const cleanText = buffer.join('\n').trim();
    // Uma seção que só tem o título (como o H1 do documento) não vira chunk.
    const hasBody = cleanText.split(/\r?\n/).some((l) => l.trim() && !/^#{1,3}\s/.test(l));
    if (cleanText && hasBody) {
      sections.push({
        heading: currentHeading,
        accessProfile: currentProfile,
        body: cleanText,
        marked,
        startLine,
      });
    }
    buffer = [];
  };

  for (const [index, line] of lines.entries()) {
    const rbacMatch = line.match(/<!--\s*rbac:\s*(.+?)\s*-->/i);
    if (rbacMatch) {
      const isDefault = rbacMatch[1].toLowerCase() === DEFAULT_MARK;
      const detected = isDefault ? defaultProfile : normalizeProfileTag(rbacMatch[1]);
      if (detected) {
        // Se já houver conteúdo acumulado no buffer, fecha a seção anterior antes de trocar o perfil
        if (buffer.some((b) => b.trim().length > 0)) {
          flush();
        }
        currentProfile = detected;
        marked = !isDefault;
      }
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      if (buffer.some((b) => b.trim().length > 0)) {
        flush();
      }
      const heading = headingMatch[2].trim();
      const level = headingMatch[1].length;
      if (level <= 2) parentHeading = level === 2 && heading !== ROWS_HEADING && heading !== JSON_HEADING ? heading : '';
      // A subseção leva o nome da seção: "Seção I" sozinha não diz de que capítulo é.
      currentHeading = level === 3 && parentHeading ? `${parentHeading} › ${heading}` : heading;
      if (buffer.length === 0) startLine = index;
      buffer.push(line);
      continue;
    }

    if (buffer.length === 0) startLine = index;
    buffer.push(line);
  }

  flush();
  return sections;
}

/**
 * Muda quem vê uma seção. A escolha fica no próprio Markdown, como marcação:
 * assim ela continua valendo quando o documento é reindexado.
 */
export function setSectionProfile(markdown: string, heading: string, profile: AccessProfile, defaultProfile: AccessProfile): string {
  const marks = new Map<number, string>();
  let previous = DEFAULT_MARK;
  for (const section of splitMarkdownIntoSections(markdown, defaultProfile)) {
    const own = section.marked ? section.accessProfile : DEFAULT_MARK;
    const mark = section.heading !== heading ? own : profile === defaultProfile ? DEFAULT_MARK : profile;
    if (mark !== previous) marks.set(section.startLine, mark);
    previous = mark;
  }
  return markdown
    .split(/\r?\n/)
    .flatMap((line, i) => {
      const kept = /<!--\s*rbac:\s*.+?\s*-->/i.test(line) ? [] : [line];
      return marks.has(i) ? [`<!-- rbac: ${marks.get(i)} -->`, ...kept] : kept;
    })
    .join('\n');
}

type PushChunk = (content: string, overlapPrefix: string, start: number, end: number) => void;

/** Texto corrido: janelas que terminam num limite natural e repetem o fim da anterior. */
function slideText(text: string, offset: number, safeSize: number, safeOverlap: number, push: PushChunk) {
  let localStart = 0;
  let previousTail = '';

  while (localStart < text.length) {
    const rawEnd = Math.min(text.length, localStart + safeSize);
    let adjustedEnd = rawEnd;

    // Ajusta o corte para o último limite natural de parágrafo, ponto final ou espaço
    if (rawEnd < text.length) {
      const windowSlice = text.slice(localStart, rawEnd);
      const minBreak = Math.floor(safeSize * 0.6);
      const newlineBreak = windowSlice.lastIndexOf('\n');
      const periodBreak = windowSlice.lastIndexOf('. ');
      const spaceBreak = windowSlice.lastIndexOf(' ');

      if (newlineBreak >= minBreak) {
        adjustedEnd = localStart + newlineBreak + 1;
      } else if (periodBreak >= minBreak) {
        adjustedEnd = localStart + periodBreak + 1;
      } else if (spaceBreak >= minBreak) {
        adjustedEnd = localStart + spaceBreak;
      }
    }

    const coreSegment = text.slice(localStart, adjustedEnd).trim();
    if (!coreSegment) {
      localStart = adjustedEnd + 1;
      continue;
    }

    // Constrói overlap real apenas a partir do 2º chunk da seção para não duplicar cabeçalhos vazios
    push(previousTail ? `${previousTail}\n${coreSegment}` : coreSegment, previousTail, offset + localStart, offset + adjustedEnd);
    if (adjustedEnd >= text.length) break;

    // Calcula cauda do chunk atual para servir de overlap do próximo chunk
    if (safeOverlap > 0) {
      const tailCandidate = coreSegment.slice(-safeOverlap);
      const firstSpace = tailCandidate.indexOf(' ');
      previousTail =
        firstSpace > 0 && firstSpace < tailCandidate.length - 12
          ? tailCandidate.slice(firstSpace + 1).trim()
          : tailCandidate.trim();
    } else {
      previousTail = '';
    }

    localStart = adjustedEnd;
  }
}

/**
 * Seção com tabela. Cada linha é escrita com o nome das colunas e nunca é
 * cortada: um valor não se separa da regra a que pertence. Se tudo couber num
 * chunk só, fica junto; senão, as linhas são agrupadas até o tamanho do chunk.
 * Não há overlap entre linhas, porque cada uma já se explica sozinha.
 */
function chunkWithTables(blocks: MarkdownBlock[], length: number, safeSize: number, safeOverlap: number, push: PushChunk) {
  const sentences = ({ columns, rows }: MarkdownTable) => rows.map((row) => `- ${rowSentence(columns, row)}`);
  const label = (from: number, to: number, total: number) =>
    from === 1 && to === total
      ? `Tabela (${total} ${total === 1 ? 'linha' : 'linhas'}):`
      : `Tabela (${from === to ? `linha ${from}` : `linhas ${from} a ${to}`} de ${total}):`;

  const whole = blocks
    .map((block) =>
      block.kind === 'text' ? block.text.trim() : [label(1, block.table.rows.length, block.table.rows.length), ...sentences(block.table)].join('\n')
    )
    .join('\n');
  if (whole.length <= safeSize) return push(whole, '', 0, length);

  /** Um título sem corpo não vira chunk: vai no começo da tabela logo abaixo. */
  let heading = '';
  let headingStart = 0;
  for (const block of blocks) {
    if (block.kind === 'text') {
      const onlyHeading = block.text.split('\n').every((line) => !line.trim() || /^#{1,3}\s/.test(line));
      if (onlyHeading) [heading, headingStart] = [block.text.trim(), block.start];
      else slideText(block.text, block.start, safeSize, safeOverlap, push);
      continue;
    }
    const rows = sentences(block.table);
    const span = (block.end - block.start) / Math.max(1, rows.length);
    for (let from = 0; from < rows.length; ) {
      const prefix = from === 0 && heading ? `${heading}\n` : '';
      let to = from + 1;
      let size = prefix.length + 40 + rows[from].length;
      while (to < rows.length && size + rows[to].length + 1 <= safeSize) size += rows[to++].length + 1;
      const start = from === 0 && heading ? headingStart : Math.round(block.start + span * from);
      push(`${prefix}${label(from + 1, to, rows.length)}\n${rows.slice(from, to).join('\n')}`, '', start, Math.round(block.start + span * to));
      from = to;
    }
    heading = '';
  }
}

/**
 * Executa o chunking deslizante sobre as seções em Markdown, preservando:
 * - Quebra natural próxima a limites de sentença/espaço
 * - Overlap real extraído do chunk anterior dentro da mesma seção (ou fronteira contínua)
 * - Tabelas: cada linha inteira, com o nome das colunas (chunkWithTables)
 * - Cálculo exato de posições (charStart, charEnd) e tokens estimados
 */
export function generateChunks(
  documentId: string,
  documentTitle: string,
  markdown: string,
  sourceFormat: DocumentSourceType,
  ingestedAt: string,
  config: PipelineConfig
): DocumentChunk[] {
  const safeSize = Math.max(220, Math.min(MAX_CHUNK_CHARS, config.chunkSize));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeSize * 0.45), config.chunkOverlap));

  const sections = splitMarkdownIntoSections(markdown, config.defaultAccessProfile);
  const chunks: DocumentChunk[] = [];
  let globalCursor = 0;

  for (const section of sections) {
    const push = (content: string, overlapPrefix: string, start: number, end: number) => {
      const chunkIndex = chunks.length;
      chunks.push({
        id: `${documentId}-chunk-${String(chunkIndex + 1).padStart(2, '0')}`,
        index: chunkIndex,
        content,
        overlapPrefix,
        sizeChars: content.length,
        metadata: {
          documentId,
          documentTitle,
          sectionHeading: section.heading,
          accessProfile: section.accessProfile,
          charStart: globalCursor + start,
          charEnd: globalCursor + end,
          estimatedTokens: Math.max(1, Math.ceil(content.length / 4)),
          overlapChars: overlapPrefix.length,
          sourceFormat,
          ingestedAt,
        },
      });
    };

    const blocks = splitTables(section.body);
    if (!blocks.some((block) => block.kind === 'table')) {
      slideText(section.body, 0, safeSize, safeOverlap, push);
    } else {
      chunkWithTables(blocks, section.body.length, safeSize, safeOverlap, push);
    }
    globalCursor += section.body.length + 2;
  }

  return chunks;
}

/**
 * Remove comentários internos <!-- rbac: ... --> para exibição limpa na visualização Markdown.
 */
export function stripRbacCommentsForDisplay(markdown: string): string {
  return markdown.replace(/<!--\s*rbac:\s*.+?\s*-->\r?\n?/gi, '');
}
