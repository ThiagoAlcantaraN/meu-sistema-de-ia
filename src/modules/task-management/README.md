# Gestão de tarefas: Roadmap e Kanban SpecDrive

**O que demonstra:** a gestão de produto por trás do sistema. É o backlog **real** deste projeto, organizado como um PO organizaria: releases → épicos → features → histórias de usuário, com critérios de aceite, prioridade MoSCoW e estimativa em story points. Cada história mostra o que foi feito por mim (produto e decisões) e o que foi feito pela IA (implementação assistida), com o commit que a entregou.

| Arquivo | Papel |
| --- | --- |
| `TaskManagementView.tsx` | Página: indicadores, divisão de trabalho, abas e filtro por épico. |
| `components/KanbanBoard.tsx` | Colunas Backlog, A fazer, Em andamento e Concluído, com arrastar e soltar entre elas. |
| `components/StoryCard.tsx` | Cartão da história: épico, feature, prioridade, pontos, evidências e cor da priorização. |
| `components/PrioritizeControl.tsx` | Botão **Priorizar** do cartão, com o menu Receita / Redução de despesa / Engajamento. |
| `components/StoryDetailModal.tsx` | Detalhe: Como/Quero/Para, critérios de aceite, divisão Eu × IA e links das entregas. |
| `components/RoadmapView.tsx` | Primeira aba. Roadmap por release em linha do tempo: objetivo, progresso dos épicos e um mini-Kanban com as histórias da release em cada fase. Cada release pode ser recolhida e reordenada (alça ou setas); ordem e estado recolhido ficam salvos no navegador. |
| `components/useStoryDrag.ts` | Arrastar e soltar histórias entre colunas, usado pelo Kanban e pelo mini-Kanban do Roadmap. |
| `components/BacklogTreeView.tsx` | Visão hierárquica Épico → Feature → História. |

**Priorização por objetivo de negócio:** cada cartão pode ser priorizado como **#Receita** (fundo verde), **#ReduçãoDespesa** (fundo azul) ou **#Engajamento** (fundo laranja). Os exemplos vêm do campo `businessDriver` no backlog; mudanças feitas na tela valem para a sessão e voltam aos exemplos ao recarregar.

**Mover cartões:** os cartões podem ser arrastados entre as colunas (HTML5 drag and drop). No detalhe da história há também **Mover para**, que funciona no celular e pelo teclado. Indicadores e roadmap acompanham a movimentação, e **Restaurar quadro original** desfaz tudo.

**De onde vêm os dados:** [`src/shared/specdrive/backlog.ts`](../../shared/specdrive/backlog.ts). O modelo fica em `types.ts` e os indicadores em `metrics.ts`, na mesma pasta. Eles ficam em `shared` porque a tela de Arquitetura também usa o backlog.

**Como evolui:** cada nova mudança no sistema entra primeiro como história nesse arquivo e vai para Concluído com o link do commit quando é publicada.
