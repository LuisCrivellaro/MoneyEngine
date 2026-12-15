# Etapa 11 · Inteligência financeira da Calda
15/12/2026 · Homologação local parcial · Sem autorização de gasto

## Decisão

Manter mídia executável em **R$ 0**. No cenário intermediário simulado, o CAC de R$ 35 supera a contribuição de R$ 32,79 antes da mídia. Cada venda adicional consome R$ 2,21 antes dos custos fixos. Dez vendas dariam R$ 490 brutos e prejuízo operacional de R$ 68,10. Nenhum valor representa vendas observadas.

## Dados e painel

O Command Center local em /admin/financeiro separa os ambientes e filtra período e moeda (BRL, USD, EUR). Mostra competência, entradas e saídas liquidadas, recebíveis atuais, ticket, custo variável por pedido, alertas, evolução e classificação por resultado atribuído. Grupos por produto, marca, campanha, oferta, canal, país e criativo dependem de informação registrada. Custos sem grupo ficam apenas no consolidado. A origem declarada não prova causalidade. O livro da operação real foi retirado do servidor de teste para não contaminar as duas bases.

O SQLite de vendas registra receitas, taxas, estornos, chargebacks e custos. A tabela statement_matches documenta liquidação, origem e atribuição sem editar lançamentos antigos. Hospedagem, domínio e ferramentas usam infrastructure com fonte distinta. Entrega variável usa variable_other. Suporte, publicidade e IA possuem categorias próprias. O valor da taxa do webhook pode ser estimado. Diferença de valor requer revisão humana e continua pendente até conciliação, sem substituir o histórico.

### Como reproduzir

Execute na raiz com Node 24. Os testes usam dados fictícios. O importador abaixo só aceita teste e grava o lote completo ou nada.

```text
npm run me -- sales scenarios
npm run me -- sales report --period daily --json
npm run me -- sales report --period weekly --currency BRL --json
npm run me -- sales report --period monthly --json
npm run me -- sales report --from 2026-12-01 --to 2026-12-31 --position data/posicao.json --json
npm run me -- sales statement --file data/extrato-teste.json
npm run me -- sales reconcile --file data/pedidos-teste.json
```

Exemplo de extrato simulado, em centavos. Só importe numa base de testes. Use identificador estável para impedir duplicação. Para liquidar uma venda, repita o identificador, categoria, moeda, produto, data de competência e valor exatos do livro, com a data de liquidação. Receitas sem pedido são recusadas. Liquide taxas e estornos separadamente. Um extrato que traga apenas o repasse líquido precisa de decomposição antes da importação.

```json
[{"id":"cost:exemplo01","category":"ad_spend","occurredOn":"2026-12-10","settledOn":"2026-12-11","amountCents":1000,"currency":"BRL","productId":"b01-confeitaria","source":"simulado","campaign":"ensaio","channel":"meta","creative":"e6","country":"BR"}]
```

Posição hipotética de fechamento. Usar saldo liquidado já confirmado, compromissos e reserva sem duplicá-los. A data deve coincidir com o fim do período. Sem posição, o fechamento adicional fica nulo.

```json
{"asOf":"2026-12-31","currency":"BRL","source":"simulado","settledBalance":1000,"obligations":400,"operatingReserve":500,"currentAssets":5000,"currentLiabilities":2000,"profitTax":50,"financialExpense":10}
```

Para ai_cost, o objeto ai aceita model, agent, workflow, billing (api ou subscription), calls, tokens, estimateCents e result (identificador do resultado). amountCents é o custo lançado. Não somar estimativa e fatura. Tokens desconhecidos ficam nulos. A fila mantém o custo informado pelo executor separado. A importação não lê automaticamente faturas ou assinaturas.

## Cálculos

Receita líquida deduz taxas, tributos sobre venda, estornos e chargebacks. A contribuição deduz variáveis, incluindo mídia e IA. Subtrair fixos dá o operacional. Subtrair apenas imposto sobre lucro e despesas financeiras ainda não incluídos dá o líquido estimado. O caixa usa settledOn. Capital de giro é ativo circulante menos passivo circulante. Caixa livre desconta compromissos e reserva do saldo confirmado. Câmbio manual em milionésimos por unidade, sem conversão automática. Validar data, fonte, tributos e tratamento de reembolsos com contador.

Ticket e custo variável unitário dividem os respectivos totais por pedidos pagos. CAC usa novos clientes pagos identificados. A função ltvObserved usa contribuição acumulada por cliente e não é divulgada sem histórico. Reserva de reembolso é hipótese para planejamento. Não descontá-la novamente do resultado observado. Margem operacional e contribuição por venda precisam contemplar custo de entrega e IA quando existirem.

[As 18 projeções](docs/etapa12/cenarios.md) usam preço hipotético de R$ 49, taxa histórica de 9,9% mais R$ 2,49, sem tarifa adicional de IA ou infraestrutura por pedido. Confirmar o contrato antes de usar. Fixos de R$ 46, 85, 235 e 1.285 para até 10, 100, 1.000 e 10.000 vendas. Giro simulado cobre os desembolsos da coorte antes do primeiro repasse, excluindo a taxa retida.

| Cenário | Tributo / estorno | Suporte / CAC assumido | CAC de equilíbrio / meta | ROAS de equilíbrio / meta |
|---|---|---|---|---|
| Pessimista | 15,5% / 10% | R$ 5 / R$ 60 | R$ 24,16 / 14,36 | 2,03 / 3,42 |
| Intermediário | 6% / 7% | R$ 2,50 / R$ 35 | R$ 32,79 / 22,99 | 1,50 / 2,14 |
| Otimista | 6% / 3% | R$ 1 / R$ 15 | R$ 36,25 / 26,45 | 1,36 / 1,86 |

CAC de equilíbrio unitário é a margem antes de mídia. Para a meta, reservar 20% do preço antes dos fixos. ROAS de referência divide preço pelo CAC correspondente e arredonda para cima. O ponto de equilíbrio da operação ainda exige cobrir fixos.

## Risco, rotinas e aprovações

configs/finance-policy.json continua draft. draftLimits e reviewSpend em packages/finance/src/planning.ts acrescentam tetos semanal, por campanha e produto, IA, perda diária, margem, reserva e conciliação. Limites monetários iniciais zero. A função é consultiva e não substitui os bloqueios de publicação. A política operacional de execução de modelos é separada. Sem escrita na Meta, pausa automática remota ou movimentação de dinheiro. finance recommend só considera expansão com novos clientes, margem, resultado, amostra, limite de CAC, --reconciled e --attribution-closed. As duas opções são declarações do operador, não provas externas.

Alternativas de simulação sobre o menor valor entre lucro líquido positivo e caixa livre positivo, na ordem mídia, novos produtos, reserva, infraestrutura, proprietários. Conservadora 10/15/55/10/10%. Crescimento 30/20/30/10/10%. Ambas configuráveis e sem execução. Aguardar validação tributária e autorização do titular.

Relatórios em dias fechados de São Paulo. Semanas de segunda a domingo. O workflow financial-analysis prevê revisão por auditor. As rotinas permanecem desligadas. Não houve execução pelo Financial Analyst, Orchestrator, Traffic Manager ou Discord. Validação local em planning.test.ts, closing.test.ts, recommend.test.ts, statement.test.ts e no fluxo comercial. [Parecer](ETAPA_12_REPORT.md).
