import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type {
  AccessProfile,
  ChatMessage,
  ConnectorMode,
  DocumentChunk,
  DocumentRecord,
  DocumentSourceType,
  PipelineConfig,
} from '../../shared/types/domain';
import { AgentChatView } from './components/AgentChatView';
import { RagPipelineView } from './components/RagPipelineView';

interface RagModuleViewProps {
  documents: DocumentRecord[];
  activeDocument: DocumentRecord;
  chunks: DocumentChunk[];
  pipelineConfig: PipelineConfig;
  userProfile: AccessProfile;
  connectorMode: ConnectorMode;
  geminiConfigured: boolean;
  messages: ChatMessage[];
  isChatLoading: boolean;
  onBackHome: () => void;
  onSelectDocument: (docId: string) => void;
  onUpdateConfig: (next: PipelineConfig) => void;
  onUploadDocument: (input: {
    title: string;
    fileName: string;
    sourceType: DocumentSourceType;
    rawContent: string;
    defaultProfile: AccessProfile;
  }) => void;
  onChangeUserProfile: (profile: AccessProfile) => void;
  onChangeConnectorMode: (mode: ConnectorMode) => void;
  onSendMessage: (question: string) => Promise<void>;
  onClearChat: () => void;
}

/**
 * Tela dedicada ao tema RAG, consolidando toda a pipeline de ingestão/Markdown/chunks
 * e o chat analítico fundamentado com fontes citadas.
 */
export const RagModuleView: React.FC<RagModuleViewProps> = ({
  documents,
  activeDocument,
  chunks,
  pipelineConfig,
  userProfile,
  connectorMode,
  geminiConfigured,
  messages,
  isChatLoading,
  onBackHome,
  onSelectDocument,
  onUpdateConfig,
  onUploadDocument,
  onChangeUserProfile,
  onChangeConnectorMode,
  onSendMessage,
  onClearChat,
}) => {
  const [activeTab, setActiveTab] = useState<'pipeline' | 'chat'>('pipeline');

  return (
    <div className="space-y-5">
      {/* Navegação contextual do módulo RAG */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="h-3 w-3" />
            Home
          </button>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-slate-800">RAG</span>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('pipeline')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'pipeline'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pipeline de RAG
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'chat'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Chat RAG com Fontes
          </button>
        </div>
      </div>

      {activeTab === 'pipeline' ? (
        <RagPipelineView
          documents={documents}
          activeDocument={activeDocument}
          chunks={chunks}
          pipelineConfig={pipelineConfig}
          userProfile={userProfile}
          onChangeUserProfile={onChangeUserProfile}
          onSelectDocument={onSelectDocument}
          onUpdateConfig={onUpdateConfig}
          onUploadDocument={onUploadDocument}
        />
      ) : (
        <AgentChatView
          activeDocument={activeDocument}
          chunks={chunks}
          userProfile={userProfile}
          onChangeUserProfile={onChangeUserProfile}
          connectorMode={connectorMode}
          onChangeConnectorMode={onChangeConnectorMode}
          geminiConfigured={geminiConfigured}
          messages={messages}
          isLoading={isChatLoading}
          onSendMessage={onSendMessage}
          onClearChat={onClearChat}
        />
      )}
    </div>
  );
};
