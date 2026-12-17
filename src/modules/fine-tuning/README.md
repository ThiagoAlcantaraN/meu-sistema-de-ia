# Fine-tuning

**O que demonstra:** quando e como fazer ajuste supervisionado (SFT/LoRA). Mostra a curadoria do dataset em formato chat/JSONL, a sanitização de dados pessoais (PII) antes do treino, os hiperparâmetros (épocas, rank LoRA) e a comparação entre a saída do modelo base e a saída esperada depois do ajuste.

| Arquivo | Papel |
| --- | --- |
| `FineTuningModuleView.tsx` | Tela com dataset, hiperparâmetros e comparativo base × ajustado. |
| `fineTuningSamples.ts` | Amostras ilustrativas de treino/validação. |

**Real vs. simulado:** **simulado.** Nenhum job de treinamento é disparado; o foco é a estratégia e os controles.
