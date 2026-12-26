import React, { useMemo, useRef, useState } from 'react';
import { Braces, Check, ClipboardPaste, Database, FileText, FileUp, Hash, Sparkles, Trash2 } from 'lucide-react';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import { useConfirm } from '../../../../shared/components/ConfirmDialog';
import { MarkdownRenderer } from '../../../../shared/components/MarkdownRenderer';
import type { AccessProfile } from '../../../../shared/types/domain';
import { QuotaNote } from './useQuota';
import { ragApi, type Quota, type DocumentDetail, type DocumentSummary, type SourceType, type StoredChunk, type UploadPayload } from '../../api/ragApi';
import { stripRbacCommentsForDisplay } from '../../engine/chunkingEngine';
import type { ParseFormat } from '../../engine/documentParser';
import { TableParseSection } from './TableParseSection';

/** Parâmetros de chunking usados na primeira indexação (ajustáveis depois, no Chunking). */
const DEFAULT_CHUNK_SIZE = 650;
const DEFAULT_CHUNK_OVERLAP = 100;

interface IngestStageProps {
  ready: boolean;
  busy: boolean;
  documents: DocumentSummary[];
  activeId: string | null;
  detail: { document: DocumentDetail; chunks: StoredChunk[] } | null;
  parseFormat: ParseFormat;
  onChangeParseFormat: (format: ParseFormat) => void;
  onSelectDocument: (docId: string) => void;
  /** Vários de uma vez entram na fila na ordem recebida. */
  onUpload: (payloads: UploadPayload[]) => void;
  onIndexSamples: () => void;
  onRemove: (id: string) => void;
  onToggleActive: (id: string, active: boolean) => void;
  /** Quanto quem está vendo ainda pode analisar; sem login, não mexe no que já está no banco. */
  quota: Quota | null;
}

/** Por que escolher cada formato de saída do parse. */
const PARSE_OPTIONS: Record<
  ParseFormat,
  { label: string; Icon: typeof Hash; summary: string; reasons: string[]; bestFor: string; tradeOff: string }
> = {
  markdown: {
    label: 'Markdown',
    Icon: Hash,
    summary: 'Texto com estrutura leve: títulos, listas e tabelas continuam legíveis para pessoas e para o modelo.',
    reasons: [
      'Preserva a hierarquia do documento (#, ##, ###), que vira a fronteira natural dos chunks.',
      'É o formato que os LLMs mais viram no treino: o modelo entende títulos, listas e tabelas sem instrução extra.',
      'Gasta poucos tokens com marcação, então sobra mais espaço de contexto para o conteúdo.',
      'Dá para ler e revisar direto, o que facilita auditar o que foi indexado e citado.',
    ],
    bestFor: 'Documentos narrativos: políticas, manuais, contratos, relatórios e páginas de wiki.',
    tradeOff: 'Metadados ficam misturados ao texto (como os comentários de RBAC) e precisam ser extraídos depois.',
  },
  json: {
    label: 'JSON',
    Icon: Braces,
    summary: 'Cada seção vira um objeto com campos explícitos: título, perfil de acesso, conteúdo e tamanho.',
    reasons: [
      'Separa conteúdo de metadados: perfil de acesso, origem e ordem ficam em campos próprios, prontos para filtro.',
      'Pode ser validado por schema, então um parse quebrado é pego antes de chegar ao índice.',
      'Encaixa direto em APIs, filas e bancos vetoriais, que esperam metadados estruturados ao lado do texto.',
      'Mantém registros e tabelas campo a campo, sem perder a relação entre coluna e valor.',
    ],
    bestFor: 'Dados estruturados: CSV, planilhas, formulários, tickets e exportações de sistemas.',
    tradeOff: 'Chaves, aspas e escapes custam tokens e deixam o texto menos natural para o modelo ler.',
  },
};

function formatFromFileName(name: string): SourceType {
  const ext = name.split('.').pop()?.toLowerCase() ?? 'txt';
  if (ext === 'md' || ext === 'markdown') return 'md';
  if (ext === 'csv' || ext === 'json' || ext === 'pdf') return ext;
  return 'txt';
}

/** Lê um arquivo de texto em UTF-8 ou, se não for, no padrão antigo do Windows (comum em .txt e .csv do Excel). */
async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Até onde a tela mostra o parse: um documento de 300 páginas travaria o navegador. A indexação usa o texto todo. */
const PREVIEW_CHARS = 40_000;
const preview = (text: string) => (text.length > PREVIEW_CHARS ? text.slice(0, text.lastIndexOf('\n', PREVIEW_CHARS)) : text);

const EXAMPLE_TEXT =
  `1. Objetivo da Integração MCP\n` +
  `O conector MCP de faturamento permite que o Agente consulte faturas em aberto sem expor credenciais de banco de dados ao prompt do usuário.\n\n` +
  `<!-- rbac: Engenharia -->\n` +
  `2. Limites de Taxa e Cache Semântico\n` +
  `O gateway aplica rate limit de 120 requisições/minuto por tenant e armazena respostas idempotentes por 300 segundos em Redis.\n\n` +
  `<!-- rbac: Jurídico & Compliance -->\n` +
  `3. Cláusula de Retenção Fiscal\n` +
  `Notas fiscais e registros de conciliação devem permanecer imutáveis em storage WORM pelo prazo mínimo de 5 anos.`;

/**
 * Etapa 1 da pipeline: receber o documento (arquivo, texto colado ou exemplo)
 * e fazer o parse para Markdown ou JSON.
 */
export const IngestStage: React.FC<IngestStageProps> = ({
  ready,
  busy,
  documents,
  activeId,
  detail,
  parseFormat,
  onChangeParseFormat,
  onSelectDocument,
  onUpload,
  onIndexSamples,
  onRemove,
  onToggleActive,
  quota,
}) => {
  const confirm = useConfirm();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteFormat, setPasteFormat] = useState<SourceType>('txt');
  const [pasteContent, setPasteContent] = useState('');
  const [uploadProfile, setUploadProfile] = useState<AccessProfile>('Público Interno');
  const [error, setError] = useState<string | null>(null);
  const [extractingPdf, setExtractingPdf] = useState<string | null>(null);
  const [markdownView, setMarkdownView] = useState<'rendered' | 'source'>('rendered');

  const doc = detail?.document ?? null;
  const parsedJson = useMemo(() => (doc ? JSON.stringify(doc.parsed_json, null, 2) : ''), [doc]);
  const displayMarkdown = useMemo(() => (doc ? stripRbacCommentsForDisplay(doc.parsed_markdown) : ''), [doc]);
  const output = parseFormat === 'json' ? parsedJson : (doc?.parsed_markdown ?? '');
  const truncated = output.length > PREVIEW_CHARS;
  const disabled = !ready || busy || extractingPdf !== null;
  const canAnalyze = quota?.document.allowed ?? false;
  const isOwner = quota?.owner ?? false;
  const ownerOnly = isOwner ? undefined : 'Só com o login do dono do site';
  const activeCount = documents.filter((d) => d.active).length;
  // Maior versão de cada nome de arquivo: as outras aparecem como "anterior".
  const latestVersion = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      const key = d.file_name.toLowerCase();
      map.set(key, Math.max(map.get(key) ?? 0, d.version));
    }
    return map;
  }, [documents]);

  const send = (payloads: Omit<UploadPayload, 'defaultProfile' | 'chunkSize' | 'chunkOverlap'>[]) =>
    onUpload(payloads.map((p) => ({ ...p, defaultProfile: uploadProfile, chunkSize: DEFAULT_CHUNK_SIZE, chunkOverlap: DEFAULT_CHUNK_OVERLAP })));

  /** O texto do arquivo; o PDF é extraído no servidor. */
  const readFile = async (file: File): Promise<string> => {
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
      return readText(file).catch(() => {
        throw new Error('não foi possível ler o arquivo como texto.');
      });
    }
    setExtractingPdf(file.name);
    try {
      return (await ragApi.extractPdf(file)).text;
    } finally {
      setExtractingPdf(null);
    }
  };

  const handleFilePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (files.length === 0) return;
    setError(null);
    const left = quota?.document.left ?? 0;
    if (files.length > left) {
      setError(`Você escolheu ${files.length} arquivos e ainda pode enviar ${left}.`);
      return;
    }
    const ready: Parameters<typeof send>[0] = [];
    const problems: string[] = [];
    for (const file of files) {
      try {
        const rawContent = await readFile(file);
        if (!rawContent.trim()) throw new Error('o arquivo está vazio.');
        ready.push({ title: file.name.replace(/\.[^.]+$/, ''), fileName: file.name, sourceType: formatFromFileName(file.name), rawContent });
      } catch (err) {
        problems.push(`${file.name}: ${(err as Error).message}`);
      }
    }
    // Com problema em algum, a tela fica aqui para mostrar qual; nenhum é enviado pela metade.
    if (problems.length > 0) setError(problems.join(' '));
    else send(ready);
  };

  const handlePasteSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!pasteContent.trim()) {
      setError('Cole o conteúdo do documento antes de enviar.');
      return;
    }
    const title = pasteTitle.trim() || 'Documento colado';
    const ext = pasteFormat;
    send([{
      title,
      fileName: `${title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'documento'}.${ext}`,
      sourceType: pasteFormat,
      rawContent: pasteContent,
    }]);
    setShowPaste(false);
    setPasteTitle('');
    setPasteContent('');
    setError(null);
  };

  return (
    <div className="space-y-5">
      {/* 1.1 Receber o documento */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold text-blue-700">1.1</p>
            <h2 className="text-sm font-semibold text-slate-900">Receber o documento</h2>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-slate-500">
              O ponto de partida da pipeline. Envie um arquivo (.pdf, .md, .txt, .csv, .json) ou cole um texto: no servidor, faço
              o parse, divido em chunks, gero os embeddings e gravo tudo no Postgres. Se enviar vários, cada um espera a vez na
              fila. Usei marcações como{' '}
              <code className="font-mono text-[11px] text-slate-700">&lt;!-- rbac: Engenharia --&gt;</code> para definir quem
              pode ler cada trecho.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || !canAnalyze}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <FileUp className="h-3.5 w-3.5" />
              Enviar arquivos
            </button>
            <button
              type="button"
              onClick={() => setShowPaste((prev) => !prev)}
              aria-expanded={showPaste}
              disabled={disabled || !canAnalyze}
              className="disabled:opacity-40 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Colar texto
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.markdown,.csv,.json,.pdf,application/pdf"
              onChange={handleFilePick}
              className="hidden"
            />
          </div>
        </header>

        <div className="mt-2">
          <QuotaNote state={quota?.document} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <label htmlFor="upload-profile" className="text-slate-600">
            Perfil de acesso padrão dos trechos sem marcação:
          </label>
          <select
            id="upload-profile"
            value={uploadProfile}
            onChange={(e) => setUploadProfile(e.target.value as AccessProfile)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {ACCESS_PROFILES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        {showPaste && (
          <form onSubmit={handlePasteSubmit} className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="paste-title" className="mb-1 block text-xs font-medium text-slate-700">
                  Título
                </label>
                <input
                  id="paste-title"
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder="Ex.: Manual técnico de integração"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="paste-format" className="mb-1 block text-xs font-medium text-slate-700">
                  Formato do texto
                </label>
                <select
                  id="paste-format"
                  value={pasteFormat}
                  onChange={(e) => setPasteFormat(e.target.value as SourceType)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="txt">Texto (.txt)</option>
                  <option value="md">Markdown (.md)</option>
                  <option value="csv">Tabela (.csv)</option>
                  <option value="json">JSON (.json)</option>
                </select>
              </div>
            </div>
            <textarea
              aria-label="Conteúdo do documento"
              rows={6}
              value={pasteContent}
              onChange={(e) => setPasteContent(e.target.value)}
              placeholder="Cole aqui o texto, Markdown, CSV ou JSON..."
              className="w-full rounded-md border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setPasteTitle('Relatório de Auditoria: Integração MCP & Billing');
                  setPasteFormat('txt');
                  setPasteContent(EXAMPLE_TEXT);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Preencher com um exemplo
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPaste(false)}
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={disabled} className="disabled:opacity-40 rounded-md bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800">
                  Enviar documento
                </button>
              </div>
            </div>
          </form>
        )}

        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-amber-800">
          Este site é aberto: quem entrar vê, consulta e pode remover o que for enviado aqui. Não envie documento confidencial
          nem com dados pessoais.
        </p>

        {extractingPdf && (
          <p className="mt-3 text-xs text-slate-600">Extraindo o texto de {extractingPdf}…</p>
        )}
        {error && <p className="mt-3 text-xs font-medium text-red-600">{error}</p>}

        {/* Documentos gravados no banco */}
        <div className="mt-4 border-t border-slate-100 pt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Database className="h-3.5 w-3.5" />
              Documentos no banco (rag.documents)
            </h3>
            {ready && !documents.some((d) => d.is_sample) && (
              <button
                type="button"
                onClick={onIndexSamples}
                disabled={disabled || !canAnalyze}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-900 disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Indexar os documentos de exemplo
              </button>
            )}
          </div>
          <p className="mb-3 max-w-3xl text-[11px] leading-relaxed text-slate-500">
            Marque em <strong className="font-medium text-slate-700">Consultar</strong> os documentos que o chat, a busca em
            todos e os Evals usam. Tratei o envio de um arquivo com nome repetido como uma{' '}
            <strong className="font-medium text-slate-700">nova versão</strong>: ela entra na consulta e a anterior sai, mas
            continua no banco para comparar ou voltar. Clique numa linha para ver o parse e os chunks dela.
          </p>
          {documents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-500">
              {ready
                ? 'Nenhum documento indexado ainda. Envie um arquivo ou indexe os exemplos. Sem documentos, o agente responde que não há o que consultar.'
                : 'Sem conexão com o banco.'}
            </p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="w-20 px-3 py-2 font-semibold">Consultar</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Documento</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Versão</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">Chunks</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">Tamanho</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Enviado em</th>
                      <th scope="col" className="w-16 px-3 py-2 text-right font-semibold">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {documents.map((d) => {
                      const selected = d.id === activeId;
                      const isLatest = d.version === latestVersion.get(d.file_name.toLowerCase());
                      return (
                        <tr
                          key={d.id}
                          onClick={() => onSelectDocument(d.id)}
                          aria-selected={selected}
                          className={`cursor-pointer transition-colors ${
                            selected ? 'bg-blue-50/70' : d.active ? 'hover:bg-slate-50' : 'text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                            <label className="inline-flex cursor-pointer items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={d.active}
                                disabled={disabled || !isOwner}
                                title={ownerOnly}
                                onChange={(e) => onToggleActive(d.id, e.target.checked)}
                                aria-label={`Usar ${d.title} v${d.version} na consulta`}
                                className="h-3.5 w-3.5 accent-blue-600"
                              />
                              <span className={`text-[10px] font-medium ${d.active ? 'text-emerald-700' : 'text-slate-400'}`}>
                                {d.active ? 'Sim' : 'Não'}
                              </span>
                            </label>
                          </td>
                          <td className="max-w-[320px] px-3 py-2">
                            <span className="flex items-center gap-2">
                              <FileText className={`h-4 w-4 shrink-0 ${selected ? 'text-blue-600' : 'text-slate-400'}`} />
                              <span className="min-w-0">
                                <span className="block truncate font-medium text-slate-900">{d.title}</span>
                                <span className="block truncate font-mono text-[10px] text-slate-500">
                                  {d.file_name}
                                  {d.is_sample ? ' · exemplo' : ''}
                                </span>
                              </span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <span className="font-mono text-[11px] text-slate-800">v{d.version}</span>
                            <span
                              className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                isLatest ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {isLatest ? 'atual' : 'anterior'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{d.chunk_count}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">
                            {(d.size_bytes / 1024).toFixed(1)} KB
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                            {new Date(d.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                          </td>
                          <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await confirm({
                                  title: `Excluir “${d.title}” (v${d.version})?`,
                                  message: `O documento e os ${d.chunk_count} chunks dele saem do banco, junto com os embeddings. Não dá para desfazer.`,
                                  confirmLabel: 'Excluir documento',
                                  danger: true,
                                });
                                if (ok) onRemove(d.id);
                              }}
                              disabled={disabled || !isOwner}
                              aria-label={`Excluir ${d.title} v${d.version}`}
                              title={ownerOnly ?? 'Excluir do banco'}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p
                className={`mt-2 text-[11px] ${activeCount === 0 ? 'font-medium text-amber-700' : 'text-slate-500'}`}
                role={activeCount === 0 ? 'alert' : undefined}
              >
                {activeCount === 0
                  ? 'Nenhum documento marcado: o agente vai responder que não existem documentos para consultar.'
                  : `${activeCount} de ${documents.length} documento(s) marcado(s) para consulta.`}
              </p>
            </>
          )}
        </div>
      </section>

      {/* 1.2 Parse */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <header>
          <p className="font-mono text-[11px] font-semibold text-blue-700">1.2</p>
          <h2 className="text-sm font-semibold text-slate-900">Parse do documento</h2>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-500">
            Antes de dividir em chunks, converto o documento bruto num formato limpo e previsível. Gravo as duas saídas no
            servidor; escolha qual ver:
          </p>
        </header>

        <div role="radiogroup" aria-label="Formato de saída do parse" className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {(Object.keys(PARSE_OPTIONS) as ParseFormat[]).map((format) => {
            const option = PARSE_OPTIONS[format];
            const selected = parseFormat === format;
            return (
              <button
                key={format}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChangeParseFormat(format)}
                className={`rounded-xl border p-4 text-left transition-all ${
                  selected ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-200' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                        selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <option.Icon className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-semibold text-slate-900">{option.label}</span>
                  </span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${
                      selected ? 'border-blue-600' : 'border-slate-300'
                    }`}
                    aria-hidden="true"
                  >
                    {selected && <span className="h-2 w-2 rounded-full bg-blue-600" />}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">{option.summary}</p>
                <p className="mt-3 text-[11px] font-semibold text-slate-800">O que pesou na escolha</p>
                <ul className="mt-1 space-y-1">
                  {option.reasons.map((reason) => (
                    <li key={reason} className="flex gap-1.5 text-[11px] leading-relaxed text-slate-600">
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
                      {reason}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] leading-relaxed text-slate-600">
                  <span className="font-semibold text-slate-800">Melhor para: </span>
                  {option.bestFor}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  <span className="font-semibold text-slate-700">Custo: </span>
                  {option.tradeOff}
                </p>
              </button>
            );
          })}
        </div>

        {/* Resultado do parse */}
        <div className="mt-5 overflow-hidden rounded-lg border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-slate-900">
                Resultado do parse em {PARSE_OPTIONS[parseFormat].label}
              </h3>
              <p className="truncate font-mono text-[10px] text-slate-500">
                {doc ? `${doc.file_name} → ${output.length.toLocaleString('pt-BR')} caracteres · gravado em rag.documents.${parseFormat === 'json' ? 'parsed_json' : 'parsed_markdown'}` : 'Nenhum documento selecionado'}
              </p>
            </div>
            {parseFormat === 'markdown' && (
              <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
                {(['rendered', 'source'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setMarkdownView(mode)}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                      markdownView === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode === 'rendered' ? 'Renderizado' : 'Fonte .md'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="max-h-[520px] overflow-y-auto p-4">
            {!doc ? (
              <p className="text-center text-[11px] text-slate-500">Selecione ou envie um documento para ver o parse.</p>
            ) : parseFormat === 'markdown' && markdownView === 'rendered' ? (
              <MarkdownRenderer markdown={preview(displayMarkdown)} />
            ) : (
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-700">{preview(output)}</pre>
            )}
            {truncated && (
              <p className="mt-4 border-t border-slate-200 pt-3 text-center text-[11px] text-slate-500">
                A tela mostra só o começo. O documento inteiro foi indexado.
              </p>
            )}
          </div>
        </div>
      </section>

      <TableParseSection document={doc} />
    </div>
  );
};
