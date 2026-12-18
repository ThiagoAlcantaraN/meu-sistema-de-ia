import React from 'react';
import { ArrowDown, ArrowRight, Cloud, GitBranch, Globe, Server, Sparkles } from 'lucide-react';

const MODULES = ['Home', 'Agente TAI', 'Readme', 'Arquitetura', 'Tarefas', 'RAG', 'MCP', 'Fine-tuning'];

const Box: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  path?: string;
  children?: React.ReactNode;
  tone?: 'default' | 'dark';
}> = ({ icon: Icon, title, subtitle, path, children, tone = 'default' }) => (
  <div
    className={`flex-1 rounded-lg border p-3.5 ${
      tone === 'dark' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
    }`}
  >
    <div className="flex items-center gap-2">
      <Icon className={`h-4 w-4 ${tone === 'dark' ? 'text-slate-300' : 'text-slate-500'}`} />
      <span className="text-xs font-semibold">{title}</span>
    </div>
    <p className={`mt-1 text-[11px] leading-snug ${tone === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
      {subtitle}
    </p>
    {path && (
      <code
        className={`mt-2 inline-block rounded px-1.5 py-0.5 font-mono text-[10px] ${
          tone === 'dark' ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-600'
        }`}
      >
        {path}
      </code>
    )}
    {children}
  </div>
);

const Arrow: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex shrink-0 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] text-slate-500">
    <ArrowRight className="hidden h-4 w-4 lg:block" />
    <ArrowDown className="h-4 w-4 lg:hidden" />
    <span className="font-mono">{label}</span>
  </div>
);

/** Diagrama de componentes: do navegador ao modelo e do GitHub à Azure. */
export const SystemOverviewSection: React.FC = () => (
  <section className="space-y-3">
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
      <h2 className="text-sm font-semibold text-slate-900">03. Visão geral dos componentes</h2>
      <span className="text-xs text-slate-500">Uma aplicação, um deploy, módulos bem separados</span>
    </div>

    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Em execução</div>
      <div className="flex flex-col items-stretch lg:flex-row">
        <Box icon={Globe} title="Navegador (SPA React)" subtitle="Interface com um módulo por tela" path="src/modules/*">
          <div className="mt-2 flex flex-wrap gap-1">
            {MODULES.map((m) => (
              <span key={m} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                {m}
              </span>
            ))}
          </div>
        </Box>
        <Arrow label="HTTPS /api" />
        <Box
          icon={Server}
          title="Monólito modular (Express)"
          subtitle="Entrega a interface e a API; guarda a chave do modelo"
          path="server/"
          tone="dark"
        />
        <Arrow label="SDK" />
        <Box icon={Sparkles} title="Claude (Anthropic)" subtitle="Geração com base só nos trechos autorizados" path="server/ai/" />
      </div>

      <div className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Entrega contínua</div>
      <div className="flex flex-col items-stretch lg:flex-row">
        <Box icon={GitBranch} title="GitHub" subtitle="Push na main dispara o pipeline" path=".github/workflows/" />
        <Arrow label="CI: tsc + build" />
        <Box icon={GitBranch} title="GitHub Actions" subtitle="Valida, empacota e testa /api/health" />
        <Arrow label="OIDC" />
        <Box icon={Cloud} title="Azure App Service" subtitle="Linux, Node 24 LTS, plano gratuito F1" path="scripts/azure-setup.sh" />
      </div>
    </div>
  </section>
);
