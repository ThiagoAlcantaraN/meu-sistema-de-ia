# Produtos

Como eu saio de um roadmap e chego a um card pronto para desenvolver, com um único exemplo do começo ao fim. É só front-end: não usa banco, API nem LLM.

- **Trocar um texto:** edite `conteudo/`. As telas em `abas/` e `componentes/` só exibem. As explicações das etapas estão em `workflow.ts`, e o exemplo que atravessa todas, em `exemplo.ts`.
- **O card da etapa 6:** `conteudo/card.ts` é a fonte única. `card.ts` lê esse Markdown para a tela e monta o texto dos botões de copiar.
- **Selo:** `real` é só para os cases; o resto é `didatico`.
- **Link direto:** `/produtos?aba=workflow&etapa=roadmap`, `/produtos?aba=upstream` ou `/produtos?aba=cases&case=agente-de-credito`. Os nomes estão em `tipos.ts`. Uma aba que não existe mais abre o workflow.
- **Contas:** RICE e teste A/B ficam em `calculos.ts`, com teste em `tests/unit/`.
- **Endereço:** `endereco.ts` lê e monta a URL; `src/app/useViewAddress.ts` liga a página ao resto do app.
