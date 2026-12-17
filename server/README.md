# Backend (Express)

Servidor Node/Express que entrega a aplicação e guarda a integração com o modelo de IA. **A chave da API só existe aqui**: o navegador nunca a recebe.

| Arquivo | Papel |
| --- | --- |
| `index.ts` | Inicialização: rotas `/api`, Vite em desenvolvimento, `dist/` em produção. |
| `config.ts` | Leitura das variáveis de ambiente (`PORT`, `NODE_ENV`, `GEMINI_API_KEY`). |
| `routes/health.ts` | `GET /api/health`: status e se o Gemini está configurado (usado pelo smoke test do deploy). |
| `routes/agentChat.ts` | `POST /api/agent/chat`: recebe pergunta e chunks autorizados e devolve a resposta fundamentada. |
| `ai/geminiClient.ts` | Cliente do SDK `@google/genai`, criado só se houver chave. |
| `ai/ragPrompt.ts` | Instrução de sistema (governança e citações) e montagem do prompt com o contexto recuperado. |

Em produção, o `npm run build` empacota esta pasta em `server.js` com o esbuild, e o Azure App Service roda `npm start`.
