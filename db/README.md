# Banco de dados

PostgreSQL 18 com **pgvector**, no servidor compartilhado `postgres-infra-compartilhada`
(Azure Database for PostgreSQL Flexible Server). Este sistema tem um banco próprio,
`meu_sistema_ia`, e um usuário próprio, `meu_sistema_ia_app`, sem acesso aos bancos dos outros sistemas.

| Pasta | Papel |
| --- | --- |
| `setup/` | Script único rodado pelo admin: cria o usuário do app e ativa as extensões. |
| `migrations/` | Schema versionado. O servidor aplica as migrações pendentes ao subir (tabela `app.schema_migrations`). |

**Conexão:** o servidor lê `DATABASE_URL` (ver `.env.example`). Em produção ela fica nas
variáveis de ambiente do App Service, nunca no repositório.
