import { useEffect, useMemo, useState } from 'react';
import { ArchitectureGovernanceView } from '../modules/architecture-specdrive/ArchitectureGovernanceView';
import { FineTuningModuleView } from '../modules/fine-tuning/FineTuningModuleView';
import { FloatingRobotChat } from '../modules/agent-tai/FloatingRobotChat';
import { HomeView } from '../modules/home/HomeView';
import { McpModuleView } from '../modules/mcp/McpModuleView';
import { RagModuleView } from '../modules/rag/RagModuleView';
import { ReadmeModuleView } from '../modules/readme/ReadmeModuleView';
import { Sidebar } from './layout/Sidebar';
import { TaskManagementView } from '../modules/task-management/TaskManagementView';
import { SAMPLE_DOCUMENTS } from '../modules/rag/data/sampleDocuments';
import { FINE_TUNING_SAMPLES } from '../modules/fine-tuning/fineTuningSamples';
import { INITIAL_TASKS } from '../modules/task-management/initialTasks';
import { MCP_TOOLS } from '../modules/mcp/mcpTools';
import { fetchServerHealth, queryAgentConnector } from '../modules/rag/engine/agentConnector';
import { generateChunks, normalizeToMarkdown } from '../modules/rag/engine/chunkingEngine';
import { buildSimulatedDocumentFromTopic, detectHomeIntent, formatPipelineReceipt } from '../modules/agent-tai/homeWorkflowEngine';
import { retrieveRelevantChunks } from '../modules/rag/engine/retrievalEngine';
import type {
  AccessProfile,
  AgentVisualState,
  AppView,
  AuditLogEntry,
  ChatMessage,
  ConnectorMode,
  DocumentRecord,
  DocumentSourceType,
  HomeConversationItem,
  PipelineConfig,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../shared/types/domain';

const INITIAL_DOCUMENTS: DocumentRecord[] = SAMPLE_DOCUMENTS.map((doc) => ({
  ...doc,
  markdownContent: normalizeToMarkdown(doc.rawContent, doc.title, doc.sourceType),
}));

const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  chunkSize: 650,
  chunkOverlap: 100,
  defaultAccessProfile: 'Público Interno',
  topK: 4,
};

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [documents, setDocuments] = useState<DocumentRecord[]>(INITIAL_DOCUMENTS);
  const [activeDocumentId, setActiveDocumentId] = useState<string>(
    INITIAL_DOCUMENTS[0].id
  );
  const [pipelineConfig, setPipelineConfig] = useState<PipelineConfig>(
    DEFAULT_PIPELINE_CONFIG
  );
  const [userProfile, setUserProfile] = useState<AccessProfile>('Engenharia');

  // Estado visual do robô flutuante e histórico da conversa estilo WhatsApp
  const [isRobotChatOpen, setIsRobotChatOpen] = useState<boolean>(false);
  const [agentVisualState, setAgentVisualState] =
    useState<AgentVisualState>('idle');
  const [homeItems, setHomeItems] = useState<HomeConversationItem[]>([]);

  // Backlog de tarefas do módulo Gestão de tarefas
  const [tasks, setTasks] = useState<TaskItem[]>(INITIAL_TASKS);

  // Conector de IA e diagnóstico do servidor
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [connectorMode, setConnectorMode] = useState<ConnectorMode>('local-rag');

  // Histórico do chat técnico dedicado dentro do módulo RAG
  const [messagesByDoc, setMessagesByDoc] = useState<Record<string, ChatMessage[]>>(
    {}
  );
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);

  // Trilha de auditoria da sessão atual
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([
    {
      id: 'audit-init',
      timestamp: new Date().toISOString(),
      action: 'INGESTAO',
      documentTitle: INITIAL_DOCUMENTS[0].title,
      userProfile: 'Engenharia',
      details: `Repositório inicial carregado com ${INITIAL_DOCUMENTS.length} documentos homologados.`,
    },
  ]);

  useEffect(() => {
    let active = true;
    fetchServerHealth().then((health) => {
      if (!active) return;
      setGeminiConfigured(health.geminiConfigured);
      if (health.geminiConfigured) {
        setConnectorMode('gemini-api');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const activeDocument = useMemo(
    () => documents.find((d) => d.id === activeDocumentId) ?? documents[0],
    [documents, activeDocumentId]
  );

  // Recalcula os chunks sempre que o documento ativo ou parâmetros do pipeline mudam
  const activeChunks = useMemo(
    () =>
      generateChunks(
        activeDocument.id,
        activeDocument.title,
        activeDocument.markdownContent,
        activeDocument.sourceType,
        activeDocument.uploadedAt,
        pipelineConfig
      ),
    [activeDocument, pipelineConfig]
  );

  const appendAuditLog = (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => {
    setAuditLogs((prev) => [
      {
        ...entry,
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleUpdateConfig = (nextConfig: PipelineConfig) => {
    setPipelineConfig(nextConfig);
    appendAuditLog({
      action: 'CHUNKING',
      documentTitle: activeDocument.title,
      userProfile,
      details: `Parâmetros ajustados: chunkSize=${nextConfig.chunkSize} chars, overlap=${nextConfig.chunkOverlap} chars, fallback=${nextConfig.defaultAccessProfile}.`,
    });
  };

  const handleUploadDocument = (input: {
    title: string;
    fileName: string;
    sourceType: DocumentSourceType;
    rawContent: string;
    defaultProfile: AccessProfile;
  }) => {
    const newId = `doc-custom-${Date.now()}`;
    const normalizedMd = normalizeToMarkdown(
      input.rawContent,
      input.title,
      input.sourceType
    );

    const newDoc: DocumentRecord = {
      id: newId,
      title: input.title,
      fileName: input.fileName,
      sourceType: input.sourceType,
      sizeBytes: new Blob([input.rawContent]).size,
      uploadedAt: new Date().toISOString(),
      rawContent: input.rawContent,
      markdownContent: normalizedMd,
      suggestedQuestions: [
        `Faça um resumo técnico dos principais pontos de "${input.title}".`,
        'Quais regras ou limites operacionais aparecem neste documento?',
      ],
    };

    setPipelineConfig((prev) => ({
      ...prev,
      defaultAccessProfile: input.defaultProfile,
    }));
    setDocuments((prev) => [newDoc, ...prev]);
    setActiveDocumentId(newId);

    appendAuditLog({
      action: 'INGESTAO',
      documentTitle: newDoc.title,
      userProfile: input.defaultProfile,
      details: `Documento "${newDoc.fileName}" (${input.sourceType.toUpperCase()}) convertido para Markdown e indexado.`,
    });
  };

  const activeMessages = messagesByDoc[activeDocument.id] ?? [];

  const handleSendMessage = async (question: string) => {
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
      userProfile,
    };

    const currentHistory = activeMessages.map((m) => ({
      role: m.role,
      text: m.content,
    }));

    setMessagesByDoc((prev) => ({
      ...prev,
      [activeDocument.id]: [...(prev[activeDocument.id] ?? []), userMsg],
    }));

    setIsChatLoading(true);

    const { authorizedSources, blockedByRbacCount } = retrieveRelevantChunks(
      question,
      activeChunks,
      userProfile,
      pipelineConfig.topK
    );

    if (blockedByRbacCount > 0) {
      appendAuditLog({
        action: 'BLOQUEIO_RBAC',
        documentTitle: activeDocument.title,
        userProfile,
        details: `${blockedByRbacCount} chunk(s) com correspondência semântica foram bloqueados antes da geração para o perfil ${userProfile}.`,
      });
    }

    try {
      const response = await queryAgentConnector({
        question,
        documentTitle: activeDocument.title,
        userProfile,
        sources: authorizedSources,
        blockedByRbacCount,
        history: currentHistory,
        connectorMode,
      });

      const assistantMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: response.answer,
        timestamp: new Date().toISOString(),
        userProfile,
        connectorUsed: response.connectorUsed,
        modelLabel: response.modelLabel,
        sources: authorizedSources,
        blockedByRbacCount,
      };

      setMessagesByDoc((prev) => ({
        ...prev,
        [activeDocument.id]: [...(prev[activeDocument.id] ?? []), assistantMsg],
      }));

      appendAuditLog({
        action: 'CONSULTA_AGENTE',
        documentTitle: activeDocument.title,
        userProfile,
        connector: response.connectorUsed,
        details: `Consulta respondida via ${response.modelLabel} com ${authorizedSources.length} chunk(s) citados.`,
      });
    } catch (error) {
      const errMsg =
        error instanceof Error
          ? error.message
          : 'Erro inesperado ao consultar o agente.';

      const assistantErrorMsg: ChatMessage = {
        id: `msg-err-${Date.now()}`,
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
        userProfile,
        connectorUsed: connectorMode,
        modelLabel: 'API Gemini',
        sources: authorizedSources,
        blockedByRbacCount,
        error: errMsg,
      };

      setMessagesByDoc((prev) => ({
        ...prev,
        [activeDocument.id]: [...(prev[activeDocument.id] ?? []), assistantErrorMsg],
      }));
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessagesByDoc((prev) => ({
      ...prev,
      [activeDocument.id]: [],
    }));
  };

  /**
   * Orquestração conversacional do robô flutuante:
   * - Detecta intenção de ingestão natural (ex.: "Quero subir meu documento de regras de XPTO")
   * - Executa conversão para Markdown, chunking e registro no estado ativo
   * - Ou realiza consulta RAG fundamentada sobre o documento ativo
   */
  const handleRobotPrompt = async (message: string) => {
    const userItem: HomeConversationItem = {
      id: `home-u-${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: new Date().toISOString(),
      userProfile,
    };

    setHomeItems((prev) => [...prev, userItem]);
    setAgentVisualState('processing');

    const parsed = detectHomeIntent(message);

    if (parsed.intent === 'upload') {
      await new Promise((resolve) => setTimeout(resolve, 420));

      const topic = parsed.extractedTopic || 'Regras Operacionais';
      const generated = buildSimulatedDocumentFromTopic(
        topic,
        pipelineConfig.defaultAccessProfile
      );
      const newDocId = `doc-home-${Date.now()}`;
      const uploadedAt = new Date().toISOString();

      const newDoc: DocumentRecord = {
        id: newDocId,
        title: generated.title,
        fileName: generated.fileName,
        sourceType: generated.sourceType,
        sizeBytes: new Blob([generated.rawContent]).size,
        uploadedAt,
        rawContent: generated.rawContent,
        markdownContent: generated.markdownContent,
        suggestedQuestions: generated.suggestedQuestions,
      };

      const generatedChunks = generateChunks(
        newDoc.id,
        newDoc.title,
        newDoc.markdownContent,
        newDoc.sourceType,
        newDoc.uploadedAt,
        pipelineConfig
      );

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocumentId(newDocId);

      appendAuditLog({
        action: 'INGESTAO',
        documentTitle: newDoc.title,
        userProfile,
        details: `Ingestão guiada pelo robô ("${newDoc.fileName}"): ${generatedChunks.length} chunks com overlap de ${pipelineConfig.chunkOverlap} chars.`,
      });

      const receiptItem: HomeConversationItem = {
        id: `home-a-${Date.now()}`,
        role: 'assistant',
        content: formatPipelineReceipt(
          newDoc,
          generatedChunks.length,
          pipelineConfig
        ),
        timestamp: new Date().toISOString(),
        userProfile,
        shortcuts: [
          { label: 'Abrir módulo RAG', targetView: 'rag' },
          { label: 'Ver Arquitetura/SpecDrive', targetView: 'architecture' },
        ],
        followUpQuestions: generated.suggestedQuestions,
      };

      setHomeItems((prev) => [...prev, receiptItem]);
      setAgentVisualState('completed');
      return;
    }

    if (parsed.intent === 'navigate' && parsed.targetView) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      const labelMap: Record<
        'readme' | 'architecture' | 'tasks' | 'rag' | 'mcp' | 'fine-tuning',
        string
      > = {
        readme: 'Readme',
        architecture: 'Arquitetura/SpecDrive',
        tasks: 'Gestão de tarefas',
        rag: 'RAG',
        mcp: 'MCP',
        'fine-tuning': 'Fine-tuning',
      };
      const targetLabel = labelMap[parsed.targetView];

      const navItem: HomeConversationItem = {
        id: `home-a-${Date.now()}`,
        role: 'assistant',
        content: `Você pode abrir diretamente o módulo **${targetLabel}** pelo botão abaixo ou pelas caixinhas da tela inicial.`,
        timestamp: new Date().toISOString(),
        userProfile,
        shortcuts: [
          { label: `Ir para ${targetLabel}`, targetView: parsed.targetView },
        ],
      };

      setHomeItems((prev) => [...prev, navItem]);
      setAgentVisualState('completed');
      return;
    }

    // Pergunta analítica sobre o documento ativo via RAG + conector selecionado
    const { authorizedSources, blockedByRbacCount } = retrieveRelevantChunks(
      message,
      activeChunks,
      userProfile,
      pipelineConfig.topK
    );

    if (blockedByRbacCount > 0) {
      appendAuditLog({
        action: 'BLOQUEIO_RBAC',
        documentTitle: activeDocument.title,
        userProfile,
        details: `${blockedByRbacCount} trecho(s) bloqueado(s) no chat do robô para o perfil ${userProfile}.`,
      });
    }

    try {
      const historyForModel = homeItems.slice(-6).map((item) => ({
        role: item.role,
        text: item.content,
      }));

      const response = await queryAgentConnector({
        question: message,
        documentTitle: activeDocument.title,
        userProfile,
        sources: authorizedSources,
        blockedByRbacCount,
        history: historyForModel,
        connectorMode,
      });

      const answerItem: HomeConversationItem = {
        id: `home-a-${Date.now()}`,
        role: 'assistant',
        content: response.answer,
        timestamp: new Date().toISOString(),
        userProfile,
        sources: authorizedSources,
        blockedByRbacCount,
        shortcuts: [{ label: 'Inspecionar Pipeline RAG', targetView: 'rag' }],
      };

      setHomeItems((prev) => [...prev, answerItem]);
      setAgentVisualState('completed');

      appendAuditLog({
        action: 'CONSULTA_AGENTE',
        documentTitle: activeDocument.title,
        userProfile,
        connector: response.connectorUsed,
        details: `Consulta via robô (${response.modelLabel}) com ${authorizedSources.length} chunk(s) citados.`,
      });
    } catch (error) {
      const errMsg =
        error instanceof Error
          ? error.message
          : 'Erro inesperado ao consultar o agente.';

      const errorItem: HomeConversationItem = {
        id: `home-err-${Date.now()}`,
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
        userProfile,
        sources: authorizedSources,
        blockedByRbacCount,
        error: errMsg,
      };

      setHomeItems((prev) => [...prev, errorItem]);
      setAgentVisualState('idle');
    }
  };

  const handleRobotAttachFile = async (input: {
    title: string;
    fileName: string;
    sourceType: DocumentSourceType;
    rawContent: string;
  }) => {
    const userItem: HomeConversationItem = {
      id: `home-u-${Date.now()}`,
      role: 'user',
      content: `Arquivo anexado: ${input.fileName}`,
      timestamp: new Date().toISOString(),
      userProfile,
    };

    setHomeItems((prev) => [...prev, userItem]);
    setAgentVisualState('processing');

    await new Promise((resolve) => setTimeout(resolve, 350));

    const newId = `doc-file-${Date.now()}`;
    const uploadedAt = new Date().toISOString();
    const markdownContent = normalizeToMarkdown(
      input.rawContent,
      input.title,
      input.sourceType
    );

    const newDoc: DocumentRecord = {
      id: newId,
      title: input.title,
      fileName: input.fileName,
      sourceType: input.sourceType,
      sizeBytes: new Blob([input.rawContent]).size,
      uploadedAt,
      rawContent: input.rawContent,
      markdownContent,
      suggestedQuestions: [
        `Resuma os principais pontos do arquivo "${input.fileName}".`,
        'Quais regras, limites ou responsabilidades constam neste documento?',
      ],
    };

    const generatedChunks = generateChunks(
      newDoc.id,
      newDoc.title,
      newDoc.markdownContent,
      newDoc.sourceType,
      newDoc.uploadedAt,
      pipelineConfig
    );

    setDocuments((prev) => [newDoc, ...prev]);
    setActiveDocumentId(newId);

    appendAuditLog({
      action: 'INGESTAO',
      documentTitle: newDoc.title,
      userProfile,
      details: `Arquivo "${newDoc.fileName}" anexado pelo robô e segmentado em ${generatedChunks.length} chunks.`,
    });

    const receiptItem: HomeConversationItem = {
      id: `home-a-${Date.now()}`,
      role: 'assistant',
      content: formatPipelineReceipt(
        newDoc,
        generatedChunks.length,
        pipelineConfig
      ),
      timestamp: new Date().toISOString(),
      userProfile,
      shortcuts: [{ label: 'Abrir módulo RAG', targetView: 'rag' }],
      followUpQuestions: newDoc.suggestedQuestions,
    };

    setHomeItems((prev) => [...prev, receiptItem]);
    setAgentVisualState('completed');
  };

  const handleResetRobotChat = () => {
    setHomeItems([]);
    setAgentVisualState('idle');
  };

  const handleAddTask = (input: {
    title: string;
    description: string;
    pillar: TaskItem['pillar'];
    ownerProfile: AccessProfile;
    priority: TaskPriority;
    dueDate: string;
  }) => {
    const nextNumber = 100 + tasks.length + 1;
    const newTask: TaskItem = {
      id: `TASK-${nextNumber}`,
      title: input.title,
      description: input.description,
      pillar: input.pillar,
      ownerProfile: input.ownerProfile,
      priority: input.priority,
      status: 'Pendente',
      dueDate: input.dueDate,
      specRef: `SPEC-CUSTOM-${nextNumber}`,
      agentAutomated: false,
    };
    setTasks((prev) => [newTask, ...prev]);
  };

  const handleChangeTaskStatus = (taskId: string, nextStatus: TaskStatus) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId ? { ...task, status: nextStatus } : task
      )
    );
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        activeDocument={activeDocument}
        chunkCount={activeChunks.length}
        userProfile={userProfile}
        onChangeUserProfile={setUserProfile}
      />

      <main className="flex-1 min-w-0 px-6 pt-24 pb-10 lg:px-8 lg:pt-28 lg:pb-10">
        <div className="mx-auto max-w-[1280px]">
          {activeView === 'home' && (
            <HomeView
              documentCount={documents.length}
              chunkCount={activeChunks.length}
              mcpToolCount={MCP_TOOLS.length}
              fineTuningSampleCount={FINE_TUNING_SAMPLES.length}
              auditEventCount={auditLogs.length}
              taskCount={tasks.length}
              userProfile={userProfile}
              onSelectModule={setActiveView}
              onOpenAgentChat={() => setIsRobotChatOpen(true)}
            />
          )}

          {activeView === 'readme' && (
            <ReadmeModuleView
              onBackHome={() => setActiveView('home')}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'rag' && (
            <RagModuleView
              documents={documents}
              activeDocument={activeDocument}
              chunks={activeChunks}
              pipelineConfig={pipelineConfig}
              userProfile={userProfile}
              connectorMode={connectorMode}
              geminiConfigured={geminiConfigured}
              messages={activeMessages}
              isChatLoading={isChatLoading}
              onBackHome={() => setActiveView('home')}
              onSelectDocument={setActiveDocumentId}
              onUpdateConfig={handleUpdateConfig}
              onUploadDocument={handleUploadDocument}
              onChangeUserProfile={setUserProfile}
              onChangeConnectorMode={setConnectorMode}
              onSendMessage={handleSendMessage}
              onClearChat={handleClearChat}
            />
          )}

          {activeView === 'mcp' && (
            <McpModuleView
              userProfile={userProfile}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'fine-tuning' && (
            <FineTuningModuleView onBackHome={() => setActiveView('home')} />
          )}

          {activeView === 'architecture' && (
            <ArchitectureGovernanceView
              activeProfile={userProfile}
              auditLogs={auditLogs}
              onBackHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'tasks' && (
            <TaskManagementView
              tasks={tasks}
              userProfile={userProfile}
              onAddTask={handleAddTask}
              onChangeTaskStatus={handleChangeTaskStatus}
              onBackHome={() => setActiveView('home')}
            />
          )}
        </div>
      </main>

      {/* Botão flutuante com robô e janela conversacional estilo WhatsApp */}
      <FloatingRobotChat
        isOpen={isRobotChatOpen}
        onToggleOpen={() => setIsRobotChatOpen((prev) => !prev)}
        agentState={agentVisualState}
        activeDocument={activeDocument}
        chunkCount={activeChunks.length}
        userProfile={userProfile}
        connectorMode={connectorMode}
        onChangeConnectorMode={setConnectorMode}
        geminiConfigured={geminiConfigured}
        items={homeItems}
        onSendPrompt={handleRobotPrompt}
        onAttachFile={handleRobotAttachFile}
        onNavigate={(view) => {
          setActiveView(view);
        }}
        onResetConversation={handleResetRobotChat}
      />
    </div>
  );
}
