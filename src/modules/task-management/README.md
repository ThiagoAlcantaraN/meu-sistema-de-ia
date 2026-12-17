# Gestão de tarefas: Kanban SpecDrive

**O que demonstra:** a gestão de produto por trás do sistema. É o backlog **real** deste projeto, organizado como um PO organizaria: releases → épicos → features → histórias de usuário, com critérios de aceite, prioridade MoSCoW e estimativa em story points. Cada história mostra o que foi feito por mim (produto e decisões) e o que foi feito pela IA (implementação assistida), com o commit que a entregou.

| Arquivo | Papel |
| --- | --- |
| `TaskManagementView.tsx` | Página: indicadores, divisão de trabalho, abas e filtro por épico. |
| `components/KanbanBoard.tsx` | Colunas Backlog, A fazer, Em andamento e Concluído. |
| `components/StoryCard.tsx` | Cartão da história: épico, feature, prioridade, pontos e evidências. |
| `components/StoryDetailModal.tsx` | Detalhe: Como/Quero/Para, critérios de aceite, divisão Eu × IA e links das entregas. |
| `components/RoadmapView.tsx` | Roadmap por release com o progresso de cada épico. |
| `components/BacklogTreeView.tsx` | Visão hierárquica Épico → Feature → História. |

**De onde vêm os dados:** [`src/shared/specdrive/backlog.ts`](../../shared/specdrive/backlog.ts). O modelo fica em `types.ts` e os indicadores em `metrics.ts`, na mesma pasta. Eles ficam em `shared` porque a tela de Arquitetura também usa o backlog.

**Como evolui:** cada nova mudança no sistema entra primeiro como história nesse arquivo e vai para Concluído com o link do commit quando é publicada.
