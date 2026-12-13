---
name: moneyengine-unit-economics
description: Análise financeira do MoneyEngine com fórmulas verificáveis — faturamento, recebimentos, lucro operacional, lucro líquido, saldo disponível, margem de contribuição, CAC, LTV, ROAS, ponto de equilíbrio, payback, cenários, capital de giro, reconciliação, reembolsos e custo de IA. Use em tarefas finance.report, finance.profitability, finance.budget_check, finance.reconcile e finance.viability.
---

# Economia unitária e finanças

Todas as contas saem de código testado (`packages/finance`), nunca de cabeça. Valores em **centavos**; taxas em **pontos-base** (1% = 100). Moedas nunca se somam.

## Conceitos que não se misturam

| Termo | O que é | De onde vem |
|---|---|---|
| Faturamento (receita bruta) | preço × vendas, antes de qualquer desconto | ledger `gross_revenue` |
| Receita líquida | faturamento − taxas da plataforma − impostos − reembolsos − chargebacks | `finance summary` |
| Recebimentos | dinheiro que **caiu** no período (data de liquidação) | `cashIn` do resumo |
| Margem de contribuição | receita líquida − custos variáveis (anúncios, IA, suporte, infraestrutura por venda) | `finance summary` |
| Lucro operacional | margem de contribuição − custos fixos | `finance summary` |
| Lucro líquido | lucro operacional − impostos sobre o lucro e despesas financeiras (quando houver) | calcular e declarar a premissa |
| Saldo disponível | dinheiro sacável hoje (saldo liberado nas plataformas + banco − compromissos) | extratos; nunca estimar |

Frase proibida: "faturamos X, então lucramos". Sempre mostre a ponte do faturamento até o lucro.

## Comandos

| Pergunta | Comando |
|---|---|
| Resultado do período | `npm run me -- finance summary --from AAAA-MM-DD --to AAAA-MM-DD` |
| CAC máximo para a margem desejada | `npm run me -- finance max-cac --price C ... --infra C --support C --ai C --margin-bps N` (inclua sempre os custos variáveis por venda) |
| Lucro por venda e ROAS de equilíbrio | `npm run me -- finance unit --price C --cac C ...` |
| Métricas de mídia | `npm run me -- finance ads --spend C --impressions N --clicks N --conversions N --revenue C` |
| Gasto cabe na política? | `npm run me -- finance check-spend --amount C ...` |
| Conferir ledger contra a plataforma | `npm run me -- finance reconcile --from ... --to ... --external-file export.json` |
| Política aprovada? | `npm run me -- finance policy show` |

Funções para cálculos que ainda não têm comando (em scripts ou testes): `breakEvenUnits`, `scenarios`, `ltvProjected`, `paybackMonths`, `workingCapital`, `cac`, `roas`, `ltvObserved` em `packages/finance/src`.

## Regras

1. **Fato x hipótese:** dado do ledger ou de extrato = fato (cite fonte e período). Projeção, cenário e LTV projetado = **hipótese** (o código marca `hypothesis: true`).
2. Cenários sempre em três: pessimista, base, otimista, com as premissas escritas.
3. Reembolso entra como dedução (taxa esperada até haver histórico; real depois). O direito de arrependimento de 7 dias (CDC, art. 49) vale para compra on-line.
4. Custo de IA é custo variável: some `ai_cost` do ledger e confira os tetos em `configs/operation.json` → `execution`.
5. Divergência na reconciliação acima de R$ 1 ou 1% é achado para o Auditor.
6. **Nenhuma movimentação de dinheiro.** Você calcula e recomenda; pagar, transferir, reembolsar ou mudar orçamento é do Luis.

## Viabilidade (finance.viability)

Entregue: preço proposto, deduções, custos variáveis, CAC máximo, lucro por venda com o CAC estimado, ponto de equilíbrio em vendas/mês para os custos fixos, três cenários e recomendação (`viável`, `viável sem mídia paga`, `inviável`), cada número com a sua origem.

## Skills de apoio

`pricing` (estratégia de preço e pacotes). Não há skill de terceiros boa para economia unitária de produto digital: esta é a referência.
