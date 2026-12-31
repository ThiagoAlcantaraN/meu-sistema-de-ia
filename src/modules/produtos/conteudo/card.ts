/**
 * O card da etapa 6. Este texto é a fonte única: a tela lê daqui, e o botão
 * "Copiar card" copia daqui. Mudou aqui, muda nos dois.
 */

export const CAMPOS = [
  { rotulo: 'Tipo', valor: 'User Story' },
  { rotulo: 'Estado', valor: 'Pronto para desenvolver' },
  { rotulo: 'Épico', valor: 'Modernizar a Consulta de contas' },
  { rotulo: 'Sprint', valor: '1' },
  { rotulo: 'Prioridade', valor: '1' },
  { rotulo: 'Depende de', valor: 'H1, Buscar um cliente da minha carteira' },
  { rotulo: 'Etiquetas', valor: 'modernização, leitura, contas' },
];

export const CORPO = `# H2. Consultar saldo e extrato de um cliente

## 1. Contexto
O analista de atendimento consulta saldo e extrato em um sistema VB6 que será
desligado. Esta história leva a consulta para a tela nova, com os mesmos valores.
A tela só lê dados. Nada é alterado.

## 2. História
Como analista de atendimento,
quero ver o saldo e o extrato de um cliente da minha carteira,
para responder a ele durante o atendimento, sem trocar de sistema.

## 3. Quem pode acessar
- Analista de atendimento: vê somente contas da própria carteira.
- Demais perfis: não veem o item no menu, e a API recusa o acesso (HTTP 403).

## 4. Onde fica
- Menu: Contas > Consulta de contas > aba "Saldo e extrato".
- A aba abre depois que o analista escolhe o cliente e a conta (H1).

## 5. Como é hoje e como deve ficar
| Hoje (VB6) | Novo |
|---|---|
| Saldo e extrato em duas janelas | Os dois na mesma aba |
| CPF completo na tela | CPF mascarado: \`***.456.789-**\` |
| Consulta não é registrada | Toda consulta é registrada |
| Regras de saldo e período | Continuam iguais |

Referência no código antigo: tela \`frmConsultaConta\`, função \`CalculaSaldoDisponivel\`.

## 6. Regras
- R1. O analista só consulta contas da própria carteira. A API faz essa
  verificação, mesmo que a tela já esconda as outras contas.
- R2. Saldo disponível = saldo contábil - valores bloqueados.
- R3. O período do extrato tem no máximo 90 dias (data final menos data inicial).
  A data final não pode ser futura, e a inicial não pode ser maior que a final.
- R4. O CPF aparece mascarado no cabeçalho do cliente, que vem da H1. O valor
  completo não é enviado para a tela.
- R5. Toda consulta que chega à API é registrada, inclusive a negada por falta de
  permissão: quem, qual conta, período, data e hora, resultado. O registro não guarda saldo nem CPF.
- R6. O extrato abre com os últimos 30 dias, do mais recente para o mais antigo,
  com 50 lançamentos por página.

## 7. Dados
Consultar saldo: GET /api/contas/{contaId}/saldo
\`\`\`json
{ "contabil": 5000.00, "bloqueado": 800.00, "disponivel": 4200.00 }
\`\`\`

Consultar extrato: GET /api/contas/{contaId}/extrato?inicio=2026-10-01&fim=2026-10-31&pagina=1
\`\`\`json
{
  "total": 3,
  "lancamentos": [
    { "data": "2026-10-20", "descricao": "Transferência enviada", "valor": -1300.00 },
    { "data": "2026-10-10", "descricao": "Pagamento de boleto", "valor": -1200.00 },
    { "data": "2026-10-05", "descricao": "Salário", "valor": 4000.00 }
  ]
}
\`\`\`

Valores em dinheiro usam tipo decimal, nunca ponto flutuante.

## 8. O que a tela mostra em cada situação
- Carregando: indicador no lugar dos valores.
- Sem lançamentos: "Nenhum lançamento neste período." O saldo continua visível.
- Período inválido: a mensagem aparece ao lado do campo, e a consulta não é feita.
- Falha na consulta: "Não foi possível consultar agora. Tente novamente."
  Nunca mostrar zero nem um valor antigo no lugar do saldo.

## 9. Fora do escopo
- Exportar em PDF (H3) e tela da auditoria (H4).
- Movimentar dinheiro ou alterar cadastro.
- Mudar a estrutura da base atual. O único dado novo é o registro da R5.

## 10. Critérios de aceite
Data de teste: 31/10/2026. Conta de teste: 1234-5, da carteira da analista Ana.

CA1. Consulta com sucesso
Dado que Ana está logada e a conta 1234-5 é da carteira dela
Quando ela abre a aba "Saldo e extrato"
Então vê contábil R$ 5.000,00, bloqueado R$ 800,00 e disponível R$ 4.200,00
E vê os 3 lançamentos de 01/10/2026 a 31/10/2026, começando por 20/10
E o CPF aparece mascarado

CA2. Período no limite
Quando Ana consulta de 02/08/2026 a 31/10/2026 (90 dias)
Então o extrato é exibido

CA3. Período acima do limite
Quando Ana consulta de 01/08/2026 a 31/10/2026 (91 dias)
Então vê "O período máximo é de 90 dias." e a consulta não é feita
E o mesmo bloqueio vale para data final futura ou inicial maior que a final

CA4. Conta de outra carteira
Dado que a conta 9999-0 não é da carteira de Ana
Quando ela tenta abrir essa conta pelo endereço da página ou pela API
Então recebe "Conta não encontrada na sua carteira." (HTTP 404)
E nenhum dado da conta é devolvido, e a tentativa fica registrada

CA5. Período sem movimento
Quando Ana consulta de 21/10/2026 a 31/10/2026
Então vê "Nenhum lançamento neste período." e o saldo continua na tela

CA6. Falha na base
Dado que a base de contas não responde
Quando Ana abre a aba
Então vê a mensagem de falha e nenhum valor de saldo

CA7. Registro
Quando Ana faz uma consulta
Então existe um registro com usuário, conta, período, data e hora e resultado
E o registro não contém saldo nem CPF

CA8. Muitos lançamentos
Dado que o período tem 120 lançamentos
Quando Ana abre o extrato
Então vê os 50 mais recentes e consegue ir para as páginas 2 e 3

## 11. Como validar
- Testes automáticos cobrindo CA1 a CA8.
- Comparação: consultar as mesmas 30 contas de homologação no sistema antigo e
  no novo. Saldos e lançamentos iguais, centavo por centavo.
- Tempo: resposta em até 2 segundos em 95% das consultas em homologação.
- Uma analista usa a tela e aprova.

## 12. Orientações para quem vai construir (pessoa ou IA)
- Siga o padrão do projeto: .NET 10 na API, React na tela e as skills da equipe.
- Reaproveite login, menu e componentes que já existem.
- Se uma regra não estiver aqui, pergunte no card. Não deduza.
- Se o código antigo contradisser uma regra, pare e avise antes de seguir.
- Use somente dados fictícios nos testes.
- Ao terminar, diga onde cada critério de aceite foi atendido e testado.`;

export const MODELO_EM_BRANCO = `# [Número]. [Verbo + o que a pessoa consegue fazer]

## 1. Contexto
[O que acontece hoje e por que mudar. Até 4 linhas.]

## 2. História
Como [perfil],
quero [ação],
para [resultado].

## 3. Quem pode acessar
- [Perfil]: [o que vê e o que faz]
- Demais perfis: [o que acontece]

## 4. Onde fica
- Menu: [caminho] > Tela: [nome]

## 5. Como é hoje e como deve ficar
| Hoje | Novo |
|---|---|
| [ ] | [ ] |

## 6. Regras
- R1. [Uma regra por linha, com número e limite]

## 7. Dados
[Campos, formato e exemplo]

## 8. O que a tela mostra em cada situação
- Carregando:
- Vazio:
- Dado inválido:
- Falha:

## 9. Fora do escopo
- [O que não fazer agora]

## 10. Critérios de aceite
CA1. [Nome]
Dado [situação]
Quando [ação]
Então [resultado com valor de exemplo]

## 11. Como validar
- [Testes, comparação e quem aprova]

## 12. Orientações para quem vai construir (pessoa ou IA)
- [Padrões, o que reaproveitar, quando parar e perguntar]`;

/** Por que cada parte existe, pelo número da parte. */
export const PORQUES: Record<number, { pessoa: string; ia: string }> = {
  1: { pessoa: 'Entende o motivo e decide melhor', ia: 'Evita uma solução certa para o problema errado' },
  2: { pessoa: 'Lembra quem ganha com isso', ia: 'Dá o objetivo final' },
  3: { pessoa: 'Deixa clara a permissão', ia: 'Sem isso, ela pode criar uma tela aberta a todos' },
  4: { pessoa: 'Encontra o lugar sem perguntar', ia: 'Altera a tela certa, e não cria outra' },
  5: { pessoa: 'Mostra o que muda e o que não muda', ia: 'Separa regra antiga de melhoria' },
  6: { pessoa: 'Vira conversa com a área', ia: 'Cada número pode ser citado no código e no teste' },
  7: { pessoa: 'Combina tela e API', ia: 'Reduz nome e formato inventado' },
  8: { pessoa: 'Lembra do que dá errado', ia: 'Ela tende a fazer só o caminho feliz' },
  9: { pessoa: 'Protege o prazo', ia: 'Impede que ela construa a mais' },
  10: { pessoa: 'Diz quando acabou', ia: 'Vira teste automático quase direto' },
  11: { pessoa: 'Define quem aprova', ia: 'Mostra que igual ao antigo faz parte do pronto' },
  12: { pessoa: 'Lembra o padrão', ia: 'Diz quando parar e perguntar' },
};
