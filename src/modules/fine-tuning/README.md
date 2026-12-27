# Fine-tuning

**O que demonstra:** quando ajustar um modelo e o que os exemplos mudam na resposta. O caso é ler uma cláusula de acordo coletivo e devolver um JSON com seis campos.

**Real vs. simulado:** não existe treinamento. O simulador põe os exemplos de treino no prompt (few-shot), e os pesos do modelo não mudam. As respostas, os acertos, os tokens, o custo e o tempo da comparação são de chamadas reais ao `claude-haiku-5-5`. Épocas, LoRA e os três exemplos do topo da tela são ilustrativos.

| Arquivo | Papel |
| --- | --- |
| `FineTuningModuleView.tsx` | A tela. |
| `fineTuningSamples.ts` | Exemplos fixos do topo. |
| `engine/dataset.ts` | Validação do `.jsonl`, CPF mascarado e contradições. A tela e o servidor usam o mesmo código. |
| `engine/prompt.ts` | A instrução e as mensagens do antes e do depois. |
| `engine/scoring.ts` | Acerto campo por campo, por comparação direta. |
| `components/` | Os blocos do simulador. |
| `data/exemplo.jsonl` | Exemplo pronto, com dados fictícios e uma contradição proposital. |
| `data/lastRound.json` | A última rodada real salva, usada no modo demonstração. |

No servidor: `server/routes/fineTuning.ts` (login da área de estudo) e `server/fineTuning/compare.ts`. Nada é gravado no banco, então o custo daqui não entra no painel de custos do RAG.

**Trocar a rodada da demonstração:** rode a comparação, clique em "Baixar rodada" e ponha o arquivo em `data/lastRound.json`.

**Limites:** 50 linhas, 200 KB, 5 linhas de teste e 400 tokens por resposta. Com tão poucos testes, o resultado mostra o efeito dos exemplos, mas não mede a qualidade em produção.
