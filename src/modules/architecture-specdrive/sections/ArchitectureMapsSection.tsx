import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Map, Pause, Play } from 'lucide-react';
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
      'Tudo o que existe e quem fala com quem. Cada cor é um fluxo: navegador, RAG, tools e MCP, deploy e observabilidade.',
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
    caption: 'Uma pergunta no chat, orquestrada por um grafo do LangGraph: análise no Haiku, cache semântico, busca híbrida, rerank, resposta no Haiku ou no Opus, verificação e o rastro no Application Insights.',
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

/** Tempo de cada mapa no carrossel. */
const SLIDE_MS = 5000;

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Mapas de arquitetura gerados por script com a Skill arch-maps, num carrossel:
 * troca de mapa a cada 5 segundos, com a barra da aba ativa mostrando o tempo.
 * Para com o mouse em cima, com o foco do teclado dentro ou no botão de pausa.
 */
export const ArchitectureMapsSection: React.FC = () => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const active = MAPS[index];
  const running = !paused && !hovering && !focused;

  // No celular as abas ficam numa linha que rola: mantém a aba ativa visível sem mexer na página.
  const tablistRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = tablistRef.current;
    const tab = list?.children[index] as HTMLElement | undefined;
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const tabBox = tab.getBoundingClientRect();
    const listBox = list.getBoundingClientRect();
    if (tabBox.left >= listBox.left && tabBox.right <= listBox.right) return;
    list.scrollBy({ left: tabBox.left - listBox.left - 8, behavior: 'smooth' });
  }, [index]);

  const next = () => setIndex((i) => (i + 1) % MAPS.length);
  const previous = () => setIndex((i) => (i - 1 + MAPS.length) % MAPS.length);

  return (
    <section className="space-y-3">
      <style>{'@keyframes mapSlideProgress{from{transform:scaleX(0)}to{transform:scaleX(1)}}'}</style>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 className="text-sm font-semibold text-slate-900">01. Mapas de arquitetura</h2>
        <span className="text-xs text-slate-500">Desenhei por script e conferi imagem por imagem</span>
      </div>

      <div
        className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
        aria-roledescription="carrossel"
        aria-label="Mapas de arquitetura"
        // Pausa com o mouse em cima ou com o foco do teclado dentro; um toque no celular não pausa.
        onPointerEnter={(e) => e.pointerType === 'mouse' && setHovering(true)}
        onPointerLeave={() => setHovering(false)}
        onFocus={(e) => e.target.matches(':focus-visible') && setFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
        }}
      >
        <div className="flex items-start gap-2">
          <div
            ref={tablistRef}
            className="-mb-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible"
            role="tablist"
            aria-label="Mapas de arquitetura"
          >
            {MAPS.map((m, i) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                onClick={() => setIndex(i)}
                className={`relative shrink-0 overflow-hidden whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  i === index
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {m.label}
                {i === index && (
                  <span
                    key={`${index}-progress`}
                    aria-hidden="true"
                    onAnimationEnd={next}
                    className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-sky-400"
                    style={{
                      animation: `mapSlideProgress ${SLIDE_MS}ms linear forwards`,
                      animationPlayState: running ? 'running' : 'paused',
                    }}
                  />
                )}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={previous}
              aria-label="Mapa anterior"
              className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Retomar a troca automática' : 'Pausar a troca automática'}
              title={paused ? 'Retomar' : 'Pausar'}
              className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Próximo mapa"
              className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <p className="min-h-[2.5rem] text-xs leading-relaxed text-slate-600 sm:min-h-0" aria-live={running ? 'off' : 'polite'}>
          {active.caption}
        </p>

        {/* Todos os mapas ficam empilhados; só o ativo aparece, com um fade entre eles. */}
        <a
          href={active.image}
          target="_blank"
          rel="noreferrer"
          className="relative block aspect-video overflow-hidden rounded-md border border-slate-200 bg-white"
          title="Abrir em tamanho real"
        >
          {MAPS.map((m, i) => (
            <img
              key={m.id}
              src={m.image}
              alt={i === index ? `${m.label}: ${m.caption}` : ''}
              aria-hidden={i !== index}
              className={`absolute inset-0 h-full w-full object-contain transition-all duration-700 ease-out motion-reduce:transition-none ${
                i === index ? 'scale-100 opacity-100' : 'scale-[0.98] opacity-0'
              }`}
            />
          ))}
        </a>

        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {MAPS.map((m, i) => (
            <span
              key={m.id}
              className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-5 bg-slate-900' : 'w-1.5 bg-slate-300'}`}
            />
          ))}
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-1.5">
            <Map className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
              Fiz com a Skill <span className="font-medium text-slate-700">arch-maps</span> (Yudi Ganeko, licença
              MIT): o script é a fonte e o PNG sai dele. Quando o sistema muda, atualizo o script e gero as
              imagens de novo.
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
