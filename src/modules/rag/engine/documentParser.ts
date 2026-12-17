import type { AccessProfile, DocumentRecord } from '../../../shared/types/domain';
import { splitMarkdownIntoSections, stripRbacCommentsForDisplay } from './chunkingEngine';

/** Formato de saída do parse do documento. */
export type ParseFormat = 'markdown' | 'json';

export interface ParsedJsonSection {
  ordem: number;
  titulo: string;
  perfilAcesso: AccessProfile;
  conteudo: string;
  caracteres: number;
}

export interface ParsedJsonDocument {
  documento: {
    id: string;
    titulo: string;
    arquivo: string;
    formatoOrigem: string;
    tamanhoBytes: number;
    recebidoEm: string;
  };
  secoes: ParsedJsonSection[];
}

/**
 * Parse do documento para JSON: as mesmas seções que o Markdown define (títulos
 * e marcações de RBAC), mas com conteúdo e metadados em campos separados.
 */
export type ParseSource = Pick<DocumentRecord, 'id' | 'title' | 'fileName' | 'sourceType' | 'sizeBytes' | 'uploadedAt' | 'markdownContent'>;

export function parseDocumentToJson(doc: ParseSource, defaultProfile: AccessProfile): ParsedJsonDocument {
  const sections = splitMarkdownIntoSections(doc.markdownContent, defaultProfile);
  return {
    documento: {
      id: doc.id,
      titulo: doc.title,
      arquivo: doc.fileName,
      formatoOrigem: doc.sourceType,
      tamanhoBytes: doc.sizeBytes,
      recebidoEm: doc.uploadedAt,
    },
    secoes: sections
      // O corpo da seção começa com a própria linha de título; no JSON ela vira o campo "titulo".
      .map((section) => ({ section, conteudo: section.body.replace(/^#{1,3}\s+.+(\r?\n)?/, '').trim() }))
      // Um título sem texto embaixo (como o H1 do documento) não vira seção.
      .filter(({ conteudo }) => conteudo.length > 0)
      .map(({ section, conteudo }, index) => ({
        ordem: index + 1,
        titulo: section.heading,
        perfilAcesso: section.accessProfile,
        conteudo,
        caracteres: conteudo.length,
      })),
  };
}

/** Markdown pronto para exibir (sem as marcações internas de RBAC). */
export const markdownForDisplay = (doc: DocumentRecord) => stripRbacCommentsForDisplay(doc.markdownContent);
