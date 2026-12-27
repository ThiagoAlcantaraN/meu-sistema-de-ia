import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ACCESS_PROFILES, isChunkAuthorized, RBAC_PERMISSIONS } from '../../../../shared/rbac/accessControl';
import type { AccessProfile } from '../../../../shared/types/domain';
import type { StoredChunk } from '../../api/ragApi';
import { ChunkTable } from './ChunkTable';
import { SqlSnippet } from './SqlSnippet';

/** Quantos chunks a tabela mostra por vez: um documento grande tem mais de mil. */
const PAGE_SIZE = 50;
const ALL = 'Todos';

interface Props {
  documentId: string;
  chunks: StoredChunk[];
  busy: boolean;
  /** Mudar o perfil muda o que todos encontram: só o dono. */
  owner: boolean;
  onSetAccess: (section: string, profile: AccessProfile) => void;
}

/** Os chunks como linhas do banco, com a coluna de permissão e o que cada perfil consegue ver. */
export const StoredChunksSection: React.FC<Props> = ({ documentId, chunks, busy, owner, onSetAccess }) => {
  const [search, setSearch] = useState('');
  const [viewer, setViewer] = useState<AccessProfile | typeof ALL>(ALL);
  const [visible, setVisible] = useState(PAGE_SIZE);
  useEffect(() => setVisible(PAGE_SIZE), [documentId, search, viewer]);

  const allowedFor = (profile: AccessProfile | typeof ALL) =>
    profile === ALL ? chunks : chunks.filter((c) => isChunkAuthorized(profile, c.access_profile));

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allowedFor(viewer).filter((c) => !q || c.content.toLowerCase().includes(q) || c.section_heading.toLowerCase().includes(q));
  }, [chunks, search, viewer]); // eslint-disable-line react-hooks/exhaustive-deps

  const sections = useMemo(() => {
    const map = new Map<string, { profile: AccessProfile; count: number }>();
    for (const c of chunks) {
      const known = map.get(c.section_heading);
      if (known) known.count++;
      else map.set(c.section_heading, { profile: c.access_profile, count: 1 });
    }
    return [...map];
  }, [chunks]);
  const sameProfile = new Set(chunks.map((c) => c.access_profile)).size === 1;

  const filter =
    viewer === ALL ? '' : `\n   AND access_profile = ANY(ARRAY[${RBAC_PERMISSIONS[viewer].map((p) => `'${p}'`).join(', ')}])   -- o que ${viewer} pode ver`;
  const sql = `SELECT chunk_index, content, embedding, access_profile
  FROM rag.chunks
 WHERE document_id = '${documentId}'${filter}
 ORDER BY chunk_index;`;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Chunks gravados ({chunks.length})</h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-600">
              Gravo a permissão na mesma linha do texto e do embedding. Na hora da busca, filtro por ela no SQL antes de procurar: o que o
              perfil não pode ver nem chega ao modelo. Escolha um perfil para ver o que ele encontra.
            </p>
          </div>
          <div className="relative w-full shrink-0 sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              aria-label="Filtrar texto ou seção"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar texto ou seção..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Quem está vendo">
          {([ALL, ...ACCESS_PROFILES] as const).map((profile) => (
            <button
              key={profile}
              type="button"
              aria-pressed={viewer === profile}
              onClick={() => setViewer(profile)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                viewer === profile
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
              }`}
            >
              {profile}
              <span className="font-mono tabular-nums">{allowedFor(profile).length}</span>
            </button>
          ))}
        </div>
        {sameProfile && chunks.length > 0 && (
          <p className="text-[11px] text-slate-600">
            {chunks[0].access_profile === 'Cliente'
              ? 'Os números estão iguais porque o documento inteiro está liberado para o Cliente.'
              : `Todos os trechos deste documento estão como ${chunks[0].access_profile}.`}
          </p>
        )}
        <p className="text-[11px] text-slate-600">
          <strong className="font-medium text-slate-800">Cliente</strong> é a pessoa de fora, que conversa com o agente: só vê o que eu libero
          para ela. <strong className="font-medium text-slate-800">Público Interno</strong> é qualquer pessoa que trabalha na empresa.
          {chunks.length > 0 && allowedFor('Cliente').length === 0 && ' Neste documento, ainda não liberei nenhuma seção para o Cliente.'}
        </p>
        {owner && (
          <details className="rounded-lg border border-slate-200 bg-white">
            <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-blue-800">Definir quem vê cada seção</summary>
            <p className="px-3 text-[11px] text-slate-600">
              Vale na hora, para todos os chunks da seção, e continua valendo se eu reindexar. Não gera embedding de novo.
            </p>
            <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto border-t border-slate-100">
              {sections.map(([section, { profile, count }]) => (
                <li key={section} className="flex flex-col gap-1.5 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <span className="min-w-0 text-slate-800">
                    {section} <span className="text-slate-500">({count === 1 ? '1 chunk' : `${count} chunks`})</span>
                  </span>
                  <select
                    aria-label={`Quem vê a seção ${section}`}
                    value={profile}
                    disabled={busy}
                    onChange={(e) => onSetAccess(section, e.target.value as AccessProfile)}
                    className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-50"
                  >
                    {ACCESS_PROFILES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <div className="space-y-3 p-4">
        {shown.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-600">
            {search.trim() ? 'Nenhum chunk com esse texto.' : `${viewer} não pode ver nenhum trecho deste documento.`}
          </p>
        ) : (
          <div className="max-h-[640px] overflow-y-auto">
            <ChunkTable chunks={shown.slice(0, visible)} caption="Chunks gravados em rag.chunks" showAccess />
          </div>
        )}
        {shown.length > visible && (
          <button
            type="button"
            onClick={() => setVisible((n) => n + PAGE_SIZE)}
            className="w-full rounded-md p-2 text-xs font-medium text-blue-700 hover:bg-slate-50"
          >
            Mostrar mais (vendo {visible} de {shown.length})
          </button>
        )}
        <SqlSnippet title="Ver esta tabela direto no banco" sql={sql} />
      </div>
    </section>
  );
};
