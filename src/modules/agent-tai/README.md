# Agente TAI (robô flutuante)

**O que demonstra:** um agente conversacional disponível em toda a aplicação. Ele identifica a intenção do usuário (subir documento, fazer pergunta ou navegar entre módulos) e dispara o fluxo correspondente. Exemplo: *"Quero subir meu documento de regras de XPTO"* inicia a ingestão guiada no RAG.

| Arquivo | Papel |
| --- | --- |
| `FloatingRobotChat.tsx` | Botão e janela de conversa no estilo mensageiro. |
| `homeWorkflowEngine.ts` | Detecção de intenção, montagem do documento guiado e recibo do pipeline. |

**Real vs. simulado:** a detecção de intenção é por regras (regex). As perguntas usam o mesmo pipeline RAG, com Gemini real quando a chave está configurada.
