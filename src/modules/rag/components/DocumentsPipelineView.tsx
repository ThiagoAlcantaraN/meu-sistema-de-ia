import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileUp,
  Search,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { ACCESS_PROFILES } from '../../../shared/rbac/accessControl';
import { stripRbacCommentsForDisplay } from '../engine/chunkingEngine';
import type {
  AccessProfile,
  DocumentChunk,
  DocumentRecord,
  DocumentSourceType,
  PipelineConfig,
} from '../../../shared/types/domain';
import { MarkdownRenderer } from '../../../shared/components/MarkdownRenderer';

interface DocumentsPipelineViewProps {
  documents: DocumentRecord[];
  activeDocument: DocumentRecord;
  chunks: DocumentChunk[];
  pipelineConfig: PipelineConfig;
  onSelectDocument: (docId: string) => void;
  onUpdateConfig: (next: PipelineConfig) => void;
  onUploadDocument: (input: {
    title: string;
    fileName: string;
    sourceType: DocumentSourceType;
    rawContent: string;
    defaultProfile: AccessProfile;
  }) => void;
}

export const DocumentsPipelineView: React.FC<DocumentsPipelineViewProps> = ({
  documents,
  activeDocument,
  chunks,
  pipelineConfig,
  onSelectDocument,
  onUpdateConfig,
  onUploadDocument,
}) => {
  const [markdownMode, setMarkdownMode] = useState<'rendered' | 'source'>('rendered');
  const [chunkSearch, setChunkSearch] = useState('');
  const [profileFilter, setProfileFilter] = useState<AccessProfile | 'Todos'>('Todos');
  const [expandedMetadataId, setExpandedMetadataId] = useState<string | null>(null);
  const [showUploadPanel, setShowUploadPanel] = useState(false);

  // Estado do formulário de ingestão/upload
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadFormat, setUploadFormat] = useState<DocumentSourceType>('txt');
  const [uploadContent, setUploadContent] = useState('');
  const [uploadDefaultProfile, setUploadDefaultProfile] =
    useState<AccessProfile>('Público Interno');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const displayMarkdown = useMemo(
    () => stripRbacCommentsForDisplay(activeDocument.markdownContent),
    [activeDocument.markdownContent]
  );

  const filteredChunks = useMemo(() => {
    const q = chunkSearch.trim().toLowerCase();
    return chunks.filter((chunk) => {
      const matchesProfile =
        profileFilter === 'Todos' || chunk.metadata.accessProfile === profileFilter;
      if (!matchesProfile) return false;
      if (!q) return true;
      return (
        chunk.content.toLowerCase().includes(q) ||
        chunk.metadata.sectionHeading.toLowerCase().includes(q) ||
        chunk.id.toLowerCase().includes(q)
      );
    });
  }, [chunks, chunkSearch, profileFilter]);

  const chunkMetrics = useMemo(() => {
    if (chunks.length === 0) {
      return { avgChars: 0, avgTokens: 0, totalOverlap: 0 };
    }
    const sumChars = chunks.reduce((acc, c) => acc + c.sizeChars, 0);
    const sumTokens = chunks.reduce((acc, c) => acc + c.metadata.estimatedTokens, 0);
    const sumOverlap = chunks.reduce((acc, c) => acc + c.metadata.overlapChars, 0);
    return {
      avgChars: Math.round(sumChars / chunks.length),
      avgTokens: Math.round(sumTokens / chunks.length),
      totalOverlap: sumOverlap,
    };
  }, [chunks]);

  const handleLocalFilePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';
    const mappedFormat: DocumentSourceType =
      ext === 'md' || ext === 'markdown'
        ? 'md'
        : ext === 'csv'
          ? 'csv'
          : ext === 'json'
            ? 'json'
            : ext === 'pdf'
              ? 'pdf-simulado'
              : 'txt';

    try {
      const text = await file.text();
      setUploadFileName(file.name);
      setUploadTitle(file.name.replace(/\.[^.]+$/, ''));
      setUploadFormat(mappedFormat);
      setUploadContent(text);
      setUploadError(null);
    } catch {
      setUploadError('Não foi possível ler o arquivo selecionado como texto.');
    }
  };

  const handleLoadSimulatedSample = () => {
    setUploadTitle('Relatório de Auditoria: Integração MCP & Billing');
    setUploadFileName('auditoria-mcp-billing.txt');
    setUploadFormat('txt');
    setUploadContent(
      `1. Objetivo da Integração MCP\n` +
        `O conector MCP de faturamento permite que o Agente consulte faturas em aberto sem expor credenciais de banco de dados ao prompt do usuário.\n\n` +
        `<!-- rbac: Engenharia -->\n` +
        `2. Limites de Taxa e Cache Semântico\n` +
        `O gateway aplica rate limit de 120 requisições/minuto por tenant e armazena respostas idempotentes por 300 segundos em Redis.\n\n` +
        `<!-- rbac: Jurídico & Compliance -->\n` +
        `3. Cláusula de Retenção Fiscal\n` +
        `Notas fiscais e registros de conciliação devem permanecer imutáveis em storage WORM pelo prazo mínimo de 5 anos.`
    );
    setUploadError(null);
  };

  const handleSubmitUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadContent.trim()) {
      setUploadError('Insira o conteúdo do documento ou selecione um arquivo antes de processar.');
      return;
    }

    const finalTitle = uploadTitle.trim() || 'Documento Carregado';
    const finalFileName =
      uploadFileName.trim() ||
      `${finalTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${uploadFormat === 'pdf-simulado' ? 'txt' : uploadFormat}`;

    onUploadDocument({
      title: finalTitle,
      fileName: finalFileName,
      sourceType: uploadFormat,
      rawContent: uploadContent,
      defaultProfile: uploadDefaultProfile,
    });

    setShowUploadPanel(false);
    setUploadTitle('');
    setUploadFileName('');
    setUploadContent('');
    setUploadError(null);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho da visão: breadcrumb + seleção de documento + botão de ingestão */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 mb-1">
            Workspace / Documentos & Pipeline RAG
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Ingestão, Markdown e Inspeção de Chunks
          </h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowUploadPanel((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            {showUploadPanel ? 'Fechar Ingestão' : 'Ingerir Documento'}
          </button>
        </div>
      </div>

      {/* Painel expansível de Upload / Simulação de Ingestão */}
      {showUploadPanel && (
        <form
          onSubmit={handleSubmitUpload}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Nova Ingestão no Pipeline RAG
              </h2>
              <p className="text-xs text-slate-500">
                Envie um arquivo local (.md, .txt, .csv, .json) ou cole texto técnico para conversão automática em Markdown e segmentação.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileUp className="h-3.5 w-3.5" />
                Selecionar Arquivo
              </button>
              <button
                type="button"
                onClick={handleLoadSimulatedSample}
                className="rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                Preencher Exemplo
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.markdown,.csv,.json"
                onChange={handleLocalFilePick}
                className="hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título do Documento
              </label>
              <input
                type="text"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Ex.: Manual Técnico de Integração"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Formato de Origem
              </label>
              <select
                value={uploadFormat}
                onChange={(e) => setUploadFormat(e.target.value as DocumentSourceType)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="txt">Texto Bruto (.txt)</option>
                <option value="md">Markdown (.md)</option>
                <option value="csv">Tabela (.csv)</option>
                <option value="json">Estruturado (.json)</option>
                <option value="pdf-simulado">PDF Extraído (Simulado)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Perfil RBAC Padrão
              </label>
              <select
                value={uploadDefaultProfile}
                onChange={(e) => setUploadDefaultProfile(e.target.value as AccessProfile)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {ACCESS_PROFILES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Conteúdo Bruto (suporta marcações opcionais <code className="font-mono">&lt;!-- rbac: Engenharia --&gt;</code>)
            </label>
            <textarea
              rows={5}
              value={uploadContent}
              onChange={(e) => setUploadContent(e.target.value)}
              placeholder="Cole aqui o texto, Markdown, CSV ou JSON para executar o pipeline..."
              className="w-full rounded-md border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {uploadError && (
            <p className="text-xs font-medium text-red-600">{uploadError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowUploadPanel(false)}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
            >
              Executar Ingestão e Chunking
            </button>
          </div>
        </form>
      )}

      {/* Barra de seleção de documento + parâmetros de pipeline */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {documents.map((doc) => {
              const selected = doc.id === activeDocument.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onSelectDocument(doc.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {doc.fileName}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
            <span>{chunks.length} chunks</span>
            <span aria-hidden="true">·</span>
            <span>média {chunkMetrics.avgChars} chars</span>
            <span aria-hidden="true">·</span>
            <span>~{chunkMetrics.avgTokens} tokens/chunk</span>
          </div>
        </div>

        {/* Controles ao vivo de Chunk Size, Overlap e Perfil Padrão */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 md:grid-cols-3">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                Tamanho do Chunk
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {pipelineConfig.chunkSize} chars
              </span>
            </div>
            <input
              type="range"
              min={300}
              max={1200}
              step={50}
              value={pipelineConfig.chunkSize}
              onChange={(e) =>
                onUpdateConfig({
                  ...pipelineConfig,
                  chunkSize: Number(e.target.value),
                })
              }
              className="w-full accent-slate-900 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Overlap (Sobreposição)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {pipelineConfig.chunkOverlap} chars
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={250}
              step={25}
              value={pipelineConfig.chunkOverlap}
              onChange={(e) =>
                onUpdateConfig({
                  ...pipelineConfig,
                  chunkOverlap: Number(e.target.value),
                })
              }
              className="w-full accent-slate-900 cursor-pointer"
            />
          </div>

          <div>
            <label
              htmlFor="pipeline-default-profile"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Classificação RBAC Padrão (fallback)
            </label>
            <select
              id="pipeline-default-profile"
              value={pipelineConfig.defaultAccessProfile}
              onChange={(e) =>
                onUpdateConfig({
                  ...pipelineConfig,
                  defaultAccessProfile: e.target.value as AccessProfile,
                })
              }
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {ACCESS_PROFILES.map((profile) => (
                <option key={profile} value={profile}>
                  {profile}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Área principal dividida: Markdown normalizado (esquerda) + Chunks gerados (direita) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Coluna 1: Documento convertido em Markdown */}
        <section className="xl:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-slate-50/70">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Documento em Markdown
              </h2>
              <p className="text-xs text-slate-500 font-mono truncate">
                {activeDocument.fileName} · {(activeDocument.sizeBytes / 1024).toFixed(1)} KB
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setMarkdownMode('rendered')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  markdownMode === 'rendered'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Renderizado
              </button>
              <button
                type="button"
                onClick={() => setMarkdownMode('source')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  markdownMode === 'source'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Fonte .md
              </button>
            </div>
          </div>

          <div className="p-5 max-h-[680px] overflow-y-auto">
            {markdownMode === 'rendered' ? (
              <MarkdownRenderer markdown={displayMarkdown} />
            ) : (
              <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700">
                {activeDocument.markdownContent}
              </pre>
            )}
          </div>
        </section>

        {/* Coluna 2: Inspeção de Chunks gerados */}
        <section className="xl:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 bg-slate-50/70 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Chunks Indexados ({filteredChunks.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Segmentação por seção em Markdown com rastreamento de overlap e perfil RBAC.
                </p>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={chunkSearch}
                  onChange={(e) => setChunkSearch(e.target.value)}
                  placeholder="Filtrar texto ou seção..."
                  className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Filtro segmentado por perfil RBAC */}
            <div className="flex flex-wrap items-center gap-1">
              {(['Todos', ...ACCESS_PROFILES] as const).map((profile) => {
                const active = profileFilter === profile;
                return (
                  <button
                    key={profile}
                    type="button"
                    onClick={() => setProfileFilter(profile)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {profile}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-slate-200 max-h-[640px] overflow-y-auto">
            {filteredChunks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Nenhum chunk encontrado para os filtros aplicados.
              </div>
            ) : (
              filteredChunks.map((chunk) => {
                const isMetaOpen = expandedMetadataId === chunk.id;
                const coreText = chunk.overlapPrefix
                  ? chunk.content.slice(chunk.overlapPrefix.length).trimStart()
                  : chunk.content;

                return (
                  <article key={chunk.id} className="p-4 space-y-2.5 hover:bg-slate-50/50 transition-colors">
                    {/* Metadados sem pílulas — texto limpo com separadores tipográficos */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-600">
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          #{String(chunk.index + 1).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-800">
                          {chunk.metadata.sectionHeading}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-blue-700">
                          {chunk.metadata.accessProfile}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500">
                        <span>{chunk.sizeChars} chars</span>
                        <span aria-hidden="true">·</span>
                        <span>~{chunk.metadata.estimatedTokens} tok</span>
                        <span aria-hidden="true">·</span>
                        <span>overlap {chunk.metadata.overlapChars}</span>
                      </div>
                    </div>

                    {/* Conteúdo do chunk destacando visualmente o trecho herdado por overlap */}
                    <div className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap font-sans">
                      {chunk.overlapPrefix && (
                        <span
                          title="Trecho herdado por overlap do chunk anterior"
                          className="bg-amber-50 text-amber-900 px-1 py-0.5 rounded-xs border-b border-amber-200 mr-1"
                        >
                          {chunk.overlapPrefix}
                        </span>
                      )}
                      <span>{coreText}</span>
                    </div>

                    {/* Botão discreto para inspecionar JSON completo de metadados */}
                    <div className="pt-1 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMetadataId(isMetaOpen ? null : chunk.id)
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                      >
                        {isMetaOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        Metadados e limites do índice
                      </button>

                      {chunk.overlapPrefix && (
                        <span className="text-[11px] text-amber-700">
                          Destaque em âmbar: overlap herdado
                        </span>
                      )}
                    </div>

                    {isMetaOpen && (
                      <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700">
                        {JSON.stringify(
                          {
                            chunkId: chunk.id,
                            index: chunk.index,
                            ...chunk.metadata,
                          },
                          null,
                          2
                        )}
                      </pre>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
