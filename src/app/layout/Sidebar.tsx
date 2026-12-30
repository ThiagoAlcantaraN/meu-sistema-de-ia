import React from 'react';
import {
  Activity,
  BookOpen,
  CheckSquare,
  Cpu,
  Database,
  FlaskConical,
  Home,
  Layers,
  Network,
  Package,
  GraduationCap,
  Sparkles,
} from 'lucide-react';
import { useStudy } from '../../modules/study/StudyAccess';
import { ProfileAvatar } from '../../modules/profile/ProfileAvatar';
import { ACCESS_PROFILES } from '../../shared/rbac/accessControl';
import type { AccessProfile, AppView, DocumentRecord } from '../../shared/types/domain';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  activeDocument: DocumentRecord;
  chunkCount: number;
  /** As respostas vêm do banco, e não do documento de exemplo aberto na tela. */
  usesDatabase: boolean;
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
  /** O servidor liberou o laboratório para esta conta. */
  showLab: boolean;
}

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'home',
    label: 'Home',
    description: 'Visão geral e módulos',
    icon: Home,
  },
  {
    id: 'readme',
    label: 'Readme',
    description: 'Documentação e roteiro',
    icon: BookOpen,
  },
  {
    id: 'architecture',
    label: 'Arquitetura/SpecDrive',
    description: 'Decisões, stack e SpecDrive',
    icon: Layers,
  },
  {
    id: 'tasks',
    label: 'Gestão de tarefas',
    description: 'Roadmap e Kanban',
    icon: CheckSquare,
  },
  {
    id: 'produtos',
    label: 'Produtos',
    description: 'Cases e métodos',
    icon: Package,
  },
  {
    id: 'rag',
    label: 'RAG',
    description: 'Pipeline, Markdown e chat',
    icon: Database,
  },
  {
    id: 'mcp',
    label: 'MCP',
    description: 'Ferramentas e contratos',
    icon: Network,
  },
  {
    id: 'fine-tuning',
    label: 'Fine-tuning',
    description: 'Dataset e especialização',
    icon: Cpu,
  },
  {
    id: 'skills',
    label: 'Skills',
    description: 'Habilidades do Claude Code',
    icon: Sparkles,
  },
];

/** Só existem no menu com a área privada desbloqueada. */
const PRIVATE_NAV_ITEMS: typeof NAV_ITEMS = [
  { id: 'studies', label: 'Estudos', description: 'Score e desempenho', icon: GraduationCap },
  { id: 'observability', label: 'Observabilidade', description: 'Visitas, erros e tempos', icon: Activity },
];
const LAB_NAV_ITEM: (typeof NAV_ITEMS)[number] = { id: 'lab', label: 'Filas e Cache', description: 'Laboratório de carga', icon: FlaskConical };

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  activeDocument,
  usesDatabase,
  chunkCount,
  userProfile,
  onChangeUserProfile,
  showLab,
}) => {
  const { unlocked } = useStudy();
  const items = unlocked ? [...NAV_ITEMS, ...PRIVATE_NAV_ITEMS, ...(showLab ? [LAB_NAV_ITEM] : [])] : NAV_ITEMS;
  return (
    <aside className="w-full lg:w-[264px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col justify-between">
      <div>
        {/* Marca principal do sistema */}
        <div className="px-5 py-4 border-b border-slate-200">
          <button
            type="button"
            onClick={() => onSelectView('home')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap hover:text-blue-700 transition-colors"
          >
            Meu sistema de IA
          </button>
        </div>

        {/* Atalho "Quem sou eu" com a foto de perfil */}
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={() => onSelectView('profile')}
            aria-current={activeView === 'profile' ? 'page' : undefined}
            className={`group flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              activeView === 'profile'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-slate-50 hover:border-slate-400 hover:bg-white'
            }`}
          >
            <ProfileAvatar size="sm" className="ring-blue-100 group-hover:ring-blue-200" />
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-snug">Quem sou eu</div>
              <div
                className={`truncate text-2xs leading-tight ${
                  activeView === 'profile' ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                Histórico profissional
              </div>
            </div>
          </button>
        </div>

        {/* Navegação principal */}
        <nav aria-label="Navegação principal" className="p-3 space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isActive ? 'text-slate-200' : 'text-slate-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-snug truncate">
                    {item.label}
                  </div>
                  <div
                    className={`text-2xs leading-tight mt-0.5 truncate ${
                      isActive ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Contexto ativo da sessão de demonstração */}
      <div className="border-t border-slate-200 p-4 space-y-4 bg-slate-50/70">
        <div>
          <label
            htmlFor="sidebar-rbac-select"
            className="block text-xs font-medium text-slate-600 mb-1.5"
          >
            Perfil RBAC ativo
          </label>
          <select
            id="sidebar-rbac-select"
            value={userProfile}
            onChange={(e) => onChangeUserProfile(e.target.value as AccessProfile)}
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {ACCESS_PROFILES.map((profile) => (
              <option key={profile} value={profile}>
                {profile}
              </option>
            ))}
          </select>
        </div>

        {!usesDatabase && (
        <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 space-y-1">
          <div className="font-medium text-slate-800 truncate" title={activeDocument.title}>
            {activeDocument.title}
          </div>
          <div className="flex items-center gap-1.5 font-mono tabular-nums text-2xs text-slate-500">
            <span>{activeDocument.sourceType.toUpperCase()}</span>
            <span aria-hidden="true">·</span>
            <span>{chunkCount} chunks</span>
          </div>
        </div>
        )}
      </div>
    </aside>
  );
};
