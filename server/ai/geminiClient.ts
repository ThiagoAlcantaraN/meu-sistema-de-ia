/**
 * Cliente da API Gemini (SDK oficial @google/genai).
 * Só é criado quando GEMINI_API_KEY está definida; caso contrário fica `null`
 * e o front-end usa o Simulador RAG Local.
 */
import { GoogleGenAI } from '@google/genai';
import { config } from '../config';

export const geminiClient = config.geminiApiKey
  ? new GoogleGenAI({
      apiKey: config.geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;
