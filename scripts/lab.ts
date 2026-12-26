/**
 * O site com o Laboratório de Filas e Cache ligado, só neste computador.
 *
 * Sobe sem banco e sem as chaves da Cohere, da Anthropic e do Azure: o .env
 * aponta para o banco de produção, e o servidor aplicaria migrações nele ao
 * subir. Variável já definida, mesmo vazia, não é trocada pelo dotenv.
 *
 * Rodar: npm run lab     Desligar: Ctrl+C (tudo do laboratório está na memória e some)
 */
Object.assign(process.env, {
  DATABASE_URL: '',
  ANTHROPIC_API_KEY: '',
  COHERE_API_KEY: '',
  APPLICATIONINSIGHTS_CONNECTION_STRING: '',
  APPINSIGHTS_APP_ID: '',
  // Não pode herdar "production": aí o servidor entregaria o dist/ em vez do código atual.
  NODE_ENV: 'development',
  LAB_ENABLED: 'true',
});

const { config } = await import('../server/config');
if (config.databaseUrl || config.anthropicApiKey || config.cohereApiKey) {
  throw new Error('O laboratório não sobe com banco ou chaves de API no ambiente.');
}
if (!config.studyPassword || !config.studyAccountId || !config.labAllowedAccount) {
  console.warn('Defina STUDY_PASSWORD, STUDY_ACCOUNT_ID e LAB_ALLOWED_ACCOUNT no .env para conseguir entrar no laboratório.');
}
await import('../server/index');
console.log(`Laboratório ligado, sem banco e sem chaves de API: http://localhost:${config.port}`);
