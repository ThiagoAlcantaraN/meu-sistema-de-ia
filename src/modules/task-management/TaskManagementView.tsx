import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import { ACCESS_PROFILES } from '../../shared/rbac/accessControl';
import type {
  AccessProfile,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../../shared/types/domain';

interface TaskManagementViewProps {
  tasks: TaskItem[];
  userProfile: AccessProfile;
  onAddTask: (input: {
    title: string;
    description: string;
    pillar: TaskItem['pillar'];
    ownerProfile: AccessProfile;
    priority: TaskPriority;
    dueDate: string;
  }) => void;
  onChangeTaskStatus: (taskId: string, nextStatus: TaskStatus) => void;
  onBackHome: () => void;
}

const STATUS_OPTIONS: Array<TaskStatus | 'Todas'> = [
  'Todas',
  'Pendente',
  'Em andamento',
  'Concluída',
];

const PILLARS: Array<TaskItem['pillar']> = [
  'Arquitetura/SpecDrive',
  'RAG',
  'MCP',
  'Fine-tuning',
];

export const TaskManagementView: React.FC<TaskManagementViewProps> = ({
  tasks,
  userProfile,
  onAddTask,
  onChangeTaskStatus,
  onBackHome,
}) => {
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'Todas'>('Todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Estado do formulário inline de nova tarefa
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pillar, setPillar] = useState<TaskItem['pillar']>('Arquitetura/SpecDrive');
  const [ownerProfile, setOwnerProfile] = useState<AccessProfile>(userProfile);
  const [priority, setPriority] = useState<TaskPriority>('Média');
  const [dueDate, setDueDate] = useState('2026-12-28');
  const [formError, setFormError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const pending = tasks.filter((t) => t.status === 'Pendente').length;
    const inProgress = tasks.filter((t) => t.status === 'Em andamento').length;
    const completed = tasks.filter((t) => t.status === 'Concluída').length;
    const automated = tasks.filter((t) => t.agentAutomated).length;
    return { total: tasks.length, pending, inProgress, completed, automated };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesStatus =
        statusFilter === 'Todas' || task.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        task.description.toLowerCase().includes(q) ||
        task.id.toLowerCase().includes(q) ||
        task.specRef.toLowerCase().includes(q) ||
        task.pillar.toLowerCase().includes(q)
      );
    });
  }, [tasks, statusFilter, searchTerm]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Informe um título claro para a tarefa.');
      return;
    }

    onAddTask({
      title: title.trim(),
      description:
        description.trim() ||
        'Tarefa cadastrada via painel operacional com rastreabilidade SpecDrive.',
      pillar,
      ownerProfile,
      priority,
      dueDate,
    });

    setTitle('');
    setDescription('');
    setFormError(null);
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
              Home
            </button>
            <span aria-hidden="true">/</span>
            <span>Gestão de tarefas</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Gestão de Tarefas — Backlog SpecDrive e Execução Assistida
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          {showCreateForm ? 'Fechar Formulário' : 'Nova Tarefa'}
        </button>
      </div>

      {/* Formulário inline de criação */}
      {showCreateForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Cadastrar Tarefa no Backlog
            </h2>
            <p className="text-xs text-slate-500">
              Vincule a atividade a um pilar do sistema e ao perfil RBAC responsável.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título da Tarefa
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Validar cobertura de overlap em documentos PDF"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Módulo / Pilar
              </label>
              <select
                value={pillar}
                onChange={(e) =>
                  setPillar(e.target.value as TaskItem['pillar'])
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {PILLARS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Perfil Responsável (RBAC)
              </label>
              <select
                value={ownerProfile}
                onChange={(e) => setOwnerProfile(e.target.value as AccessProfile)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {ACCESS_PROFILES.map((profile) => (
                  <option key={profile} value={profile}>
                    {profile}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prioridade
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Alta">Alta</option>
                <option value="Média">Média</option>
                <option value="Baixa">Baixa</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prazo Alvo
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Critério Técnico / Descrição
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva o critério de aceite ou regra de negócio associada..."
              className="w-full rounded-md border border-slate-300 p-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-600">{formError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
            >
              Adicionar Tarefa
            </button>
          </div>
        </form>
      )}

      {/* Faixa de métricas e filtros */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-600">
            <span>{metrics.total} tarefas</span>
            <span aria-hidden="true">·</span>
            <span>{metrics.pending} pendentes</span>
            <span aria-hidden="true">·</span>
            <span>{metrics.inProgress} em andamento</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700">{metrics.completed} concluídas</span>
            <span aria-hidden="true">·</span>
            <span>{metrics.automated} assistidas por Agente</span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por título, SPEC ou pilar..."
              className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-t border-slate-200 pt-3">
          {STATUS_OPTIONS.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>
      </section>

      {/* Tabela / Lista de Tarefas */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhuma tarefa encontrada para o filtro selecionado.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredTasks.map((task) => {
              const priorityColor =
                task.priority === 'Alta'
                  ? 'text-red-700'
                  : task.priority === 'Média'
                    ? 'text-amber-700'
                    : 'text-slate-600';

              return (
                <article
                  key={task.id}
                  className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between hover:bg-slate-50/60 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {task.id}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {task.specRef}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-medium text-blue-700">
                        {task.pillar}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className={`font-medium ${priorityColor}`}>
                        Prioridade {task.priority}
                      </span>
                    </div>

                    <h2 className="text-sm font-semibold text-slate-900">
                      {task.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {task.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums pt-0.5">
                      <span>Responsável: {task.ownerProfile}</span>
                      <span aria-hidden="true">·</span>
                      <span>Prazo: {task.dueDate}</span>
                      {task.agentAutomated && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-sans font-medium">
                            Assistida pelo Agente
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label htmlFor={`task-status-${task.id}`} className="sr-only">
                      Status da tarefa {task.id}
                    </label>
                    <select
                      id={`task-status-${task.id}`}
                      value={task.status}
                      onChange={(e) =>
                        onChangeTaskStatus(task.id, e.target.value as TaskStatus)
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="Pendente">Pendente</option>
                      <option value="Em andamento">Em andamento</option>
                      <option value="Concluída">Concluída</option>
                    </select>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
