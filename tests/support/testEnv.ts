/**
 * Ambiente dos testes. Precisa rodar antes de server/config.ts ser lido: o
 * dotenv não troca variável que já existe, então o .env de verdade (com as
 * chaves e o banco de produção) nunca chega aos testes.
 */
import { installFakeApis } from './fakeApis';

export function setTestEnv(databaseUrl: string) {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
    ANTHROPIC_API_KEY: 'chave-falsa-de-teste',
    COHERE_API_KEY: 'chave-falsa-de-teste',
    COHERE_RERANK_MODEL: '',
    APPLICATIONINSIGHTS_CONNECTION_STRING: '',
    APPINSIGHTS_APP_ID: '',
    // Com senha, os testes entram como o dono quando precisam (tests/support/owner.ts).
    STUDY_PASSWORD: 'senha-dos-testes',
    STUDY_ACCOUNT_ID: 'conta-de-teste',
    LAB_ENABLED: 'true',
    LAB_ALLOWED_ACCOUNT: 'conta-de-teste',
    QUEUE_RETRY_MS: '10',
    // Laboratório em ritmo de teste: milissegundos no lugar de segundos.
    LAB_LLM_MIN_MS: '2',
    LAB_LLM_MAX_MS: '6',
    LAB_RETRY_BASE_MS: '5',
    LAB_SPREAD_MS: '400',
  });
  installFakeApis();
}
