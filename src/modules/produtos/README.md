# Produtos

Vitrine do meu trabalho em gestão de produtos: cases, métodos e duas calculadoras. É só front-end: não usa banco, API nem LLM.

- **Trocar um texto:** edite o arquivo da aba em `conteudo/`. As telas em `abas/` só exibem.
- **Selo:** todo exemplo tem `origem`. `real` é só para os cases; o resto é `didatico`.
- **Link direto:** `/produtos?aba=priorizacao`, ou `/produtos?aba=cases&case=agente-de-credito`. Os nomes das abas estão em `tipos.ts`.
- **Contas:** RICE, teste A/B e funil ficam em `calculos.ts`, com teste em `tests/unit/`.
- **Endereço:** `endereco.ts` lê e monta a URL; `src/app/useViewAddress.ts` liga a página ao resto do app.
