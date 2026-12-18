import React, { useState } from 'react';
import { ExternalLink, Map } from 'lucide-react';
import lld from '../../../../docs/architecture/v1.png';
import flowDocument from '../../../../docs/architecture/flows/1-documento.png';
import flowQuestion from '../../../../docs/architecture/flows/2-pergunta.png';
import flowMcp from '../../../../docs/architecture/flows/3-mcp.png';
import flowDeploy from '../../../../docs/architecture/flows/4-deploy.png';
import hld from '../../../../docs/assets/hld-light.png';

const REPO = 'https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main';

type MapEntry = { id: string; label: string; image: string; caption: string; script: string };

const MAPS: MapEntry[] = [
  {
    id: 'hld',
    label: 'Visão rápida',
    image: hld,
    caption: 'A primeira olhada: quem usa o sistema, o app Node e os serviços com que ele fala.',
    script: 'docs/assets/build.py',
  },
  {
    id: 'lld',
    label: 'Mapa completo',
    image: lld,
    caption:
      'Tudo o que existe e quem fala com quem. Cada cor é um fluxo: navegador, RAG, tools e MCP, deploy.',
    script: 'docs/architecture/draw.py',
  },
  {
    id: 'documento',
    label: 'Fluxo 1 · Documento',
    image: flowDocument,
    caption: 'Do upload aos vetores gravados no PostgreSQL, numa transação só.',
    script: 'docs/architecture/draw_flows.py',
  },
  {
    id: 'pergunta',
    label: 'Fluxo 2 · Pergunta',
    image: flowQuestion,
    caption: 'Uma pergunta no chat, orquestrada por um grafo do LangGraph: análise no Haiku, busca híbrida, rerank, resposta no Haiku ou no Opus e verificação.',
    script: 'docs/architecture/draw_flows.py',
  },
  {
    id: 'mcp',
    label: 'Fluxo 3 · MCP',
    image: flowMcp,
    caption: 'Um agente de fora descobre as tools pelo /mcp e o servidor chama o ViaCEP ou o Banco Central.',
    script: 'docs/architecture/draw_flows.py',
  },
  {
    id: 'deploy',
    label: 'Fluxo 4 · Deploy',
    image: flowDeploy,
    caption: 'Do git push ao app no ar: build, login OIDC sem senha, migrações e o teste de saúde.',
    script: 'docs/architecture/draw_flows.py',
  },
];

/** Mapas de arquitetura gerados por script com a Skill arch-maps. */
export const ArchitectureMapsSection: React.FC = () => {
  const [activeId, setActiveId] = useState(MAPS[0].id);
  const active = MAPS.find((m) => m.id === activeId) ?? MAPS[0];

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 className="text-sm font-semibold text-slate-900">03. Mapas de arquitetura</h2>
        <span className="text-xs text-slate-500">Desenhados por script, conferidos imagem por imagem</span>
      </div>

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Mapas de arquitetura">
          {MAPS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={m.id === active.id}
              onClick={() => setActiveId(m.id)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                m.id === active.id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <p className="text-xs leading-relaxed text-slate-600">{active.caption}</p>

        <a
          href={active.image}
          target="_blank"
          rel="noreferrer"
          className="block overflow-hidden rounded-md border border-slate-200 bg-[#FAF9F7]"
          title="Abrir em tamanho real"
        >
          <img src={active.image} alt={`${active.label}: ${active.caption}`} className="block h-auto w-full" />
        </a>

        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-1.5">
            <Map className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
              Feitos com a Skill <span className="font-medium text-slate-700">arch-maps</span> (Yudi Ganeko, licença
              MIT): o script é a fonte e o PNG é gerado dele. Quando o sistema muda, muda o script e as imagens
              saem de novo.
            </span>
          </span>
          <span className="flex shrink-0 gap-3">
            <a href={active.image} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-slate-900">
              Tamanho real <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={`${REPO}/${active.script}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-slate-900"
            >
              Ver o script <ExternalLink className="h-3 w-3" />
            </a>
          </span>
        </div>
      </div>
    </section>
  );
};
