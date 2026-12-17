/**
 * Cliente da API da Anthropic (SDK oficial @anthropic-ai/sdk).
 * Só é criado quando ANTHROPIC_API_KEY está definida; caso contrário fica `null`
 * e o front-end usa o Simulador RAG Local.
 */
import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config';

export const claudeClient = config.anthropicApiKey ? new Anthropic({ apiKey: config.anthropicApiKey }) : null;
