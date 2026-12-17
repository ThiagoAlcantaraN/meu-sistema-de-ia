import type {
  AccessProfile,
  DocumentChunk,
  DocumentSourceType,
  PipelineConfig,
} from '../../../shared/types/domain';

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
  if (hasHeading) {
    return trimmed;
  }

  // Estrutura parágrafos simples de texto bruto em seções legíveis
  const lines = trimmed.split(/\r?\n/);
  const normalizedLines: string[] = [`# ${title}`, ''];
  for (const line of lines) {
    const clean = line.trim();
    if (!clean) {
      normalizedLines.push('');
      continue;
    }
    // Promove linhas curtas em caixa alta ou numeradas como subtítulos
    if (/^(\d+\.)\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(clean) && clean.length < 90) {
      normalizedLines.push(`## ${clean}`);
    } else {
      normalizedLines.push(clean);
    }
  }
  return normalizedLines.join('\n').replace(/\n{3,}/g, '\n\n');
}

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

  const mdLines: string[] = [
    `# ${title}`,
    '',
    '<!-- rbac: Público Interno -->',
    '## Tabela Estruturada (Convertida de CSV)',
    '',
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
  ];

  for (const cols of bodyRows) {
    const padded = headers.map((_, idx) => cols[idx] ?? '');
    mdLines.push(`| ${padded.join(' | ')} |`);
  }

  // Também gera blocos semânticos por linha para melhorar precisão do chunking e RBAC por linha
  mdLines.push('', '## Registros Detalhados por Linha');
  for (const cols of bodyRows) {
    const perfilIdx = headers.findIndex((h) => /perfil|rbac|acesso/i.test(h));
    const perfil = perfilIdx >= 0 ? normalizeProfileTag(cols[perfilIdx]) : null;
    if (perfil) {
      mdLines.push('', `<!-- rbac: ${perfil} -->`);
    }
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
    const lines: string[] = [`# ${title}`, '', '## Estrutura JSON Normalizada', ''];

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
  return null;
}

export interface MarkdownSection {
  heading: string;
  accessProfile: AccessProfile;
  body: string;
}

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
  let currentProfile: AccessProfile = defaultProfile;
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
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const rbacMatch = line.match(/<!--\s*rbac:\s*(.+?)\s*-->/i);
    if (rbacMatch) {
      const detected = normalizeProfileTag(rbacMatch[1]);
      if (detected) {
        // Se já houver conteúdo acumulado no buffer, fecha a seção anterior antes de trocar o perfil
        if (buffer.some((b) => b.trim().length > 0)) {
          flush();
        }
        currentProfile = detected;
      }
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      if (buffer.some((b) => b.trim().length > 0)) {
        flush();
      }
      currentHeading = headingMatch[2].trim();
      buffer.push(line);
      continue;
    }

    buffer.push(line);
  }

  flush();
  return sections;
}

/**
 * Executa o chunking deslizante sobre as seções em Markdown, preservando:
 * - Quebra natural próxima a limites de sentença/espaço
 * - Overlap real extraído do chunk anterior dentro da mesma seção (ou fronteira contínua)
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
  const safeSize = Math.max(220, Math.min(2000, config.chunkSize));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeSize * 0.45), config.chunkOverlap));

  const sections = splitMarkdownIntoSections(markdown, config.defaultAccessProfile);
  const chunks: DocumentChunk[] = [];
  let globalCursor = 0;

  for (const section of sections) {
    const text = section.body;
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
      const overlapPrefix = previousTail;
      const fullContent = overlapPrefix
        ? `${overlapPrefix}\n${coreSegment}`
        : coreSegment;

      const chunkIndex = chunks.length;
      const charStart = globalCursor + localStart;
      const charEnd = globalCursor + adjustedEnd;

      chunks.push({
        id: `${documentId}-chunk-${String(chunkIndex + 1).padStart(2, '0')}`,
        index: chunkIndex,
        content: fullContent,
        overlapPrefix,
        sizeChars: fullContent.length,
        metadata: {
          documentId,
          documentTitle,
          sectionHeading: section.heading,
          accessProfile: section.accessProfile,
          charStart,
          charEnd,
          estimatedTokens: Math.max(1, Math.ceil(fullContent.length / 4)),
          overlapChars: overlapPrefix.length,
          sourceFormat,
          ingestedAt,
        },
      });

      if (adjustedEnd >= text.length) {
        break;
      }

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

    globalCursor += text.length + 2;
  }

  return chunks;
}

/**
 * Remove comentários internos <!-- rbac: ... --> para exibição limpa na visualização Markdown.
 */
export function stripRbacCommentsForDisplay(markdown: string): string {
  return markdown.replace(/<!--\s*rbac:\s*.+?\s*-->\r?\n?/gi, '');
}
