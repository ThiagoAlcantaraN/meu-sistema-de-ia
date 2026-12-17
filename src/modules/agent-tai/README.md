# Agente TAI (coruja assistente)

**O que demonstra:** um agente conversacional disponível em toda a aplicação. Ele identifica a intenção do usuário (subir documento, fazer pergunta ou navegar entre módulos) e dispara o fluxo correspondente. Exemplo: *"Quero subir meu documento de regras de XPTO"* inicia a ingestão guiada no RAG.

| Arquivo | Papel |
| --- | --- |
| `OwlAssistant.tsx` | A coruja flutuante e a conversa em balão: arrastar, abrir/fechar, mensagens, fontes, anexos e atalhos. |
| `CorujaTai.tsx` | O desenho da coruja em SVG, com olhos que piscam e bico que abre quando ela fala. |
| `homeWorkflowEngine.ts` | Detecção de intenção, montagem do documento guiado e recibo do pipeline. |

**Visual:** o mesmo da assistente Zetsu, que criei no sistema GSI-Flow: uma coruja que flutua no canto inferior direito, pisca e pode ser arrastada para qualquer lugar da tela (a posição fica salva no navegador). Clicar abre a conversa num balão que sai da coruja.

**Real vs. simulado:** a detecção de intenção é por regras (regex). As perguntas usam o mesmo pipeline RAG, com o Claude real quando a chave está configurada.
