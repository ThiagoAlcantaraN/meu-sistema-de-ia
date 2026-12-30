/**
 * Observabilidade do front-end: Microsoft Clarity (gravações e mapas de calor)
 * e Azure Application Insights (páginas, chamadas à API e erros).
 *
 * Os dois IDs vêm de variáveis VITE_*, gravadas no bundle durante o build.
 * Sem a variável, a ferramenta correspondente nem é carregada.
 */
import type { ApplicationInsights } from '@microsoft/applicationinsights-web';
import type { AppView } from '../types/domain';
import { originFrom } from './visitLink';

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };

declare global {
  interface Window {
    clarity?: ClarityFn;
  }
}

const clarityId = import.meta.env.VITE_CLARITY_PROJECT_ID?.trim() ?? '';
// Um ID fora do formato geraria um script inválido na página: conta como não configurado.
const CLARITY_PROJECT_ID = /^[a-z0-9]+$/i.test(clarityId) ? clarityId : null;
const APPINSIGHTS_CONNECTION_STRING = import.meta.env.VITE_APPINSIGHTS_CONNECTION_STRING?.trim();

/** O que este build tem ligado; a tela Observabilidade mostra. */
export const telemetryStatus = {
  clarityProjectId: CLARITY_PROJECT_ID,
  appInsights: Boolean(APPINSIGHTS_CONNECTION_STRING),
};

/** Área pessoal, protegida por senha: não é uso de visitante e não vai para a telemetria. */
const PRIVATE_VIEWS: AppView[] = ['studies', 'observability', 'lab'];
const PRIVATE_API = ['/api/study', '/api/lab'];

/** Fica no navegador mesmo depois de sair da área de estudo. */
const OWNER_KEY = 'dono-do-site';
const isOwnerBrowser = () => {
  try {
    return localStorage.getItem(OWNER_KEY) === '1';
  } catch {
    return false;
  }
};

const ORIGIN_KEY = 'origem-da-visita';

/**
 * De qual link de entrevista veio este navegador. Fica guardado para uma volta
 * sem o link ainda ser reconhecida. No meu navegador vale só o link aberto agora:
 * testar um link não pode carimbar todas as minhas visitas.
 */
function visitOrigin(): string | null {
  const current = originFrom(window.location.search);
  try {
    if (isOwnerBrowser()) return current;
    if (current) localStorage.setItem(ORIGIN_KEY, current);
    return current ?? localStorage.getItem(ORIGIN_KEY);
  } catch {
    return current;
  }
}

let started = false;
let firstView = true;
let appInsights: Promise<ApplicationInsights | null> = Promise.resolve(null);

/** Liga as ferramentas configuradas. Chamadas repetidas não têm efeito. */
export function initTelemetry(): void {
  if (started) return;
  started = true;
  startClarity();
  if (APPINSIGHTS_CONNECTION_STRING) {
    // Telemetria nunca pode derrubar o site: se falhar, o app segue sem ela.
    appInsights = startAppInsights(APPINSIGHTS_CONNECTION_STRING).catch((error) => {
      console.warn('Application Insights não iniciou:', error);
      return null;
    });
  }
}

/**
 * Registra a tela aberta. O app troca de tela por estado, sem mudar a URL, então
 * o enableAutoRouteTracking (que observa a URL) não percebe a troca sozinho.
 * Se um roteador com URLs entrar no projeto, remova esta chamada para não contar em dobro.
 */
export function trackView(view: AppView): void {
  if (PRIVATE_VIEWS.includes(view)) return;
  window.clarity?.('set', 'tela', view);
  // Só a primeira tela tem tempo de carregamento; nas trocas o SDK repetiria o da
  // primeira, então vai 0 (o mesmo que o SDK envia no rastreio automático de rotas).
  const properties = firstView ? undefined : { duration: 0 };
  firstView = false;
  void appInsights.then((ai) =>
    ai?.trackPageView({ name: view, uri: `${window.location.origin}/#${view}`, properties })
  );
}

/**
 * Marca este navegador como meu, quando entro com a senha. As visitas continuam
 * sendo enviadas, com a marca `dono`: a tela Observabilidade decide se conta, e a
 * marca vale também para as visitas antigas do mesmo navegador.
 */
export function markOwnerBrowser(): void {
  if (isOwnerBrowser()) return;
  try {
    localStorage.setItem(OWNER_KEY, '1');
  } catch {
    return;
  }
  void appInsights.then((ai) => ai?.trackEvent({ name: 'navegador-do-dono' }));
}

function startClarity(): void {
  if (!CLARITY_PROJECT_ID) return;
  if (!window.clarity) {
    // Fila oficial do Clarity: guarda as chamadas até o script carregar.
    const queue: ClarityFn = (...args) => {
      (queue.q ??= []).push(args);
    };
    window.clarity = queue;
  }
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}`;
  document.head.appendChild(script);
}

async function startAppInsights(connectionString: string): Promise<ApplicationInsights> {
  // Import dinâmico: o SDK fica em um arquivo à parte, baixado só quando configurado.
  const { ApplicationInsights } = await import('@microsoft/applicationinsights-web');
  const ai = new ApplicationInsights({
    config: {
      connectionString,
      enableAutoRouteTracking: true,
      enableUnhandledPromiseRejectionTracking: true,
    },
  });
  ai.loadAppInsights();
  ai.addTelemetryInitializer((item) => {
    const { name, target } = (item.baseData ?? {}) as { name?: string; target?: string };
    if (PRIVATE_API.some((path) => `${name} ${target}`.includes(path))) return false;
    if (isOwnerBrowser()) item.data = { ...item.data, dono: 'sim' };
    const origin = visitOrigin();
    if (origin) item.data = { ...item.data, origem: origin };
  });
  return ai;
}
