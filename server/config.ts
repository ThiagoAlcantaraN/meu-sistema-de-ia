/**
 * Configuração do servidor lida das variáveis de ambiente.
 * Segredos (como GEMINI_API_KEY) só existem aqui no backend: nunca vão para o navegador.
 */
import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 3000,
  isProduction: process.env.NODE_ENV === 'production',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: 'gemini-4-hydrogen',
} as const;
