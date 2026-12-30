import type { Case } from '../tipos';

export const CASES: Case[] = [
  {
    id: 'agente-de-credito',
    origem: 'real',
    titulo: 'Agente de IA que ajuda a contratar crédito',
    resumo: 'O associado pedia uma simulação e esperava. Hoje ele conversa com um agente, que entrega o pedido pronto para o analista.',
    etiquetas: ['Descoberta', 'IA', 'Piloto', 'Métricas', 'Resistência à mudança'],
    situacao:
      'Em uma cooperativa de crédito, o associado pedia empréstimo pelo WhatsApp ou pelo portal. O analista atendia várias conversas ao mesmo tempo e consultava a política de crédito e o sistema para montar cada proposta. Demorava, e parte das pessoas desistia.',
    desafio:
      'Atender mais rápido sem errar a taxa, que muda conforme risco, valor, parcelas e garantia. E diminuir o trabalho manual de cadastrar essas taxas a cada nova política.',
    oQueFiz: [
      'Desenhei a solução e convenci os sócios, que no começo duvidavam da ideia.',
      'A primeira versão só respondia dúvidas com base na política de crédito.',
      'Vimos nas conversas que as pessoas queriam simular. O agente passou então a fazer simulações, com a taxa vinda do sistema, e nunca inventada pela IA.',
      'No fim da conversa, ele monta um resumo do pedido para o analista, que decide.',
      'A IA lê a política e preenche as taxas, e uma pessoa confere e aprova antes de valerem.',
      'O piloto foi ligado aos poucos: um dia, depois uma semana, com pausas para ajustar.',
    ],
    resultado:
      'No terceiro mês do piloto, a receita bruta com empréstimos estava 30% maior que antes do agente. Um ano depois, a inadimplência não tinha subido. O cadastro das taxas deixou de ser digitação e virou conferência.',
    comoFoiMedido:
      'Comparação de antes e depois, em uma cooperativa, sem grupo de controle. O agente foi parte importante do resultado, mas não atribuo tudo a ele.',
    decisaoDificil: 'Manter a decisão de crédito com uma pessoa. Era possível automatizar mais, mas o risco de um erro caro não compensava.',
    oQueAprendi: 'A primeira versão resolvia a pergunta que nós imaginávamos. As conversas mostraram a necessidade verdadeira.',
  },
  {
    id: 'projeto-que-virou-produto',
    origem: 'real',
    titulo: 'Do projeto de um cliente a um produto',
    resumo: 'Um ano ao lado de advogadas para desenhar um sistema jurídico, já pensado para atender outros clientes.',
    etiquetas: ['Descoberta', 'Visão de produto', 'Regras de negócio', 'Integrações'],
    situacao:
      'A área jurídica de um cliente do mercado segurador não tinha sistema para controlar processos. Havia perda de dinheiro por deixar de recorrer.',
    desafio: 'Entender um negócio cheio de regras e transformar isso em algo que o time técnico pudesse construir.',
    oQueFiz: [
      'Passei um ano no cliente, levantando regras, desenhando as telas e validando com as advogadas.',
      'Traduzi tudo para o time de desenvolvimento.',
      'Propus à diretoria tratar o trabalho como produto, com parametrizações para servir a outros clientes, e não como um projeto único.',
    ],
    resultado:
      'O sistema passou a guardar o histórico dos processos e a controlar a provisão, que é o valor reservado para o caso de perder a ação. Ele se comunicava com o contábil e o financeiro.',
    decisaoDificil:
      'O que é regra de todos e o que é particularidade de um cliente. A regra comum entra no produto, e a particularidade vira parâmetro.',
    oQueAprendi: 'Ficar perto de quem usa economiza retrabalho. Validar o desenho com as advogadas custa menos do que refazer código.',
  },
  {
    id: 'dois-especialistas',
    origem: 'real',
    titulo: 'Dois especialistas, duas respostas',
    resumo: 'A IA errava, e o motivo não era a tecnologia: as pessoas discordavam entre si.',
    etiquetas: ['IA', 'Conflito', 'Qualidade de dados', 'Stakeholders'],
    situacao:
      'Especialistas liam acordos coletivos de trabalho e lançavam cada cláusula no sistema, como piso salarial e benefícios. Era manual, tomava tempo e tinha erros.',
    desafio: 'Ensinar a IA a fazer esse preenchimento, com o especialista conferindo.',
    oQueFiz: [
      'Começamos com instruções no prompt, que é mais simples. As regras cresceram demais.',
      'Passamos então a treinar um modelo com exemplos já resolvidos (fine-tuning).',
      'O modelo começou a errar. Investigando, descobrimos que dois especialistas preenchiam o mesmo caso de formas diferentes.',
      'Reuni os dois, e eles chegaram a um padrão único.',
      'Expliquei por que valia pagar por um novo treino e refizemos com o padrão novo.',
    ],
    resultado: 'O trabalho do time mudou de digitar para revisar.',
    decisaoDificil: 'Parar e gastar de novo com treino, em vez de tentar corrigir os erros um a um.',
    oQueAprendi: 'Antes do modelo, vem o acordo entre as pessoas.',
  },
  {
    id: 'uma-integracao',
    origem: 'real',
    titulo: 'Uma integração para vários agentes',
    resumo: 'Em vez de ligar cada agente a cada sistema, criamos um padrão único de acesso.',
    etiquetas: ['Plataforma', 'APIs', 'IA', 'Segurança'],
    situacao: 'O associado também perguntava "qual é o meu saldo?". Isso não está em documento, está no sistema. As APIs já existiam.',
    desafio: 'Dar esse acesso ao agente sem criar uma integração nova para cada agente que surgisse.',
    oQueFiz: [
      'Criei nosso primeiro servidor MCP, um padrão que apresenta as APIs como ferramentas que a IA entende: saldo de capital, saldo devedor e simulação. O agente escolhe a ferramenta, e a API confere a permissão.',
    ],
    resultado:
      'A integração foi feita uma vez, e outros agentes podem usar as mesmas ferramentas. A IA não acessa o banco de dados diretamente.',
    decisaoDificil: 'Investir em algo reutilizável antes de ter muitos agentes. Para um agente só, com poucas APIs, eu não usaria.',
    oQueAprendi: 'Plataforma também é produto. O usuário dela é o time que vai construir em cima.',
  },
  {
    id: 'ideia-que-parou',
    origem: 'real',
    titulo: 'A boa ideia que não foi para a frente',
    resumo: 'Pré-aprovar crédito pelo histórico do cliente fazia sentido, mas a conta não fechou.',
    etiquetas: ['Priorização', 'Custo', 'Decisão de não fazer'],
    situacao:
      'Alguns clientes pegavam empréstimo, pagavam e voltavam por um valor maior. Eles pediam em vários bancos ao mesmo tempo e fechavam com quem aprovasse primeiro.',
    desafio: 'Responder antes dos concorrentes sem aumentar o risco.',
    oQueFiz: [
      'Propus juntar o histórico, espalhado em vários bancos de dados, em uma plataforma de análise. Com isso, o agente poderia oferecer um valor pré-aprovado para o perfil de cada cliente.',
    ],
    resultado: 'Não foi implementado. O cliente decidiu não investir na plataforma e no projeto naquele momento.',
    decisaoDificil: 'Aceitar o não. A dor era real, mas o custo era alto para o momento do cliente.',
    oQueAprendi:
      'Hoje eu proporia um teste menor: um grupo pequeno de clientes, com dados extraídos uma única vez, para provar o valor antes de pedir a plataforma.',
  },
];
