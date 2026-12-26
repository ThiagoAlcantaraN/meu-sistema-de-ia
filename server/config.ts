/**
 * Configuração do servidor lida das variáveis de ambiente.
 * Segredos (ANTHROPIC_API_KEY, COHERE_API_KEY e DATABASE_URL) só existem aqui no backend: nunca vão para o navegador.
 */
import 'dotenv/config';

const isProduction = process.env.NODE_ENV === 'production';

export const config = {
  port: Number(process.env.PORT) || 3000,
  isProduction,
  anthropicApiKey: process.env.ANTHROPIC_API_KEY?.trim() || '',
  claudeModel: 'claude-opus-5-5',
  cohereApiKey: process.env.COHERE_API_KEY?.trim() || '',
  cohereRerankModel: process.env.COHERE_RERANK_MODEL?.trim() || 'rerank-v3.5',
  // Precisa casar com a coluna vector(1024) de rag.chunks.
  cohereEmbedModel: 'embed-v4.0',
  embeddingDimensions: 1024,
  databaseUrl: process.env.DATABASE_URL?.trim() || '',
  // Application ID do Application Insights (identificador, não é senha): a tela Observabilidade lê dele.
  appInsightsAppId: process.env.APPINSIGHTS_APP_ID?.trim() || '',
  // Para onde vão os traces da pipeline de RAG; sem ela, o rastro fica só no banco.
  appInsightsConnectionString: process.env.APPLICATIONINSIGHTS_CONNECTION_STRING?.trim() || '',
  // Senha da área de estudo: só no ambiente, nunca no código.
  studyPassword: process.env.STUDY_PASSWORD ?? '',
  // Quem é o dono da senha acima. Vai assinado no token; vazio, o token sai como sempre saiu.
  studyAccountId: process.env.STUDY_ACCOUNT_ID?.trim() || '',
  // Laboratório de Filas e Cache: só com LAB_ENABLED=true, e só para a conta de LAB_ALLOWED_ACCOUNT.
  labEnabled: process.env.LAB_ENABLED === 'true',
  // Espera antes da 2ª tentativa de um documento na fila; a 3ª espera quatro vezes mais.
  queueRetryMs: Number(process.env.QUEUE_RETRY_MS) || 2000,
  labAllowedAccount: process.env.LAB_ALLOWED_ACCOUNT?.trim() || '',
} as const;
