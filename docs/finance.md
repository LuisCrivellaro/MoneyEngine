# Modelo financeiro

Implementação: `packages/finance`. Regra central: **faturamento não é lucro**.

## Estrutura de resultado (por período e por moeda)

```
Receita bruta (vendas aprovadas)
− Taxas da plataforma (Hotmart, gateway, afiliados)
− Impostos sobre a venda
− Reembolsos
− Chargebacks
= Receita líquida
− Anúncios
− Custos de IA (APIs, tokens)
− Atendimento
− Outros custos variáveis
= Margem de contribuição   (e % sobre a receita líquida)
− Infraestrutura (hospedagem, domínios, ferramentas)
− Outros custos fixos
= Lucro operacional
```

**Fluxo de caixa:** entradas e saídas pela data de liquidação (`settledOn`), separado da competência (`occurredOn`). Vendas no cartão parcelado e prazos de repasse da plataforma aparecem aqui.

**Capital de giro:** ativo circulante − passivo circulante (`workingCapital`), calculado quando houver saldos reais.

**Indicadores:** ROAS (receita / anúncios), CAC (custo de aquisição / novos clientes), LTV observado (margem acumulada / clientes). Sem dado, o indicador é `null`, nunca zero inventado.

## Regras

- Centavos inteiros; moedas não se misturam (cada moeda tem seu resumo).
- Todo lançamento tem `source` (export, relatório da plataforma). Sem fonte, não entra.
- Lançamentos são imutáveis; correção é um novo lançamento com nota.
- Projeções ficam no cofre marcadas como hipótese, nunca no ledger.

## Controles de gasto

| Controle                     | Onde                                                                               | Padrão                      |
| ---------------------------- | ---------------------------------------------------------------------------------- | --------------------------- |
| Orçamento diário de anúncios | `configs/operation.json > finance.defaultDailyAdBudgetCents` e decisão por produto | 0 (nenhum gasto autorizado) |
| Limite de prejuízo           | `defaultMaxLossCents`                                                              | 0 (não definido = bloqueia) |
| CAC máximo                   | `defaultMaxCacCents`                                                               | 0 (não definido = bloqueia) |
| Aprovação                    | tarefa com `spend_money`/`change_budget`                                           | sempre exige o Luis         |

`evaluateSpend(política, proposta)` devolve `blocked` (com motivos) ou `needs_approval`. Nunca devolve "aprovado": a aprovação é sempre humana, pela fila.

## Fluxo de aprovação financeira

1. Traffic Manager propõe orçamento (`ads.propose_budget`).
2. Financial Analyst checa contra margem de contribuição e limites (`finance.budget_check`).
3. Orchestrator abre tarefa com `spend_money` → `awaiting_approval`.
4. Luis aprova ou rejeita (`approvals approve|reject --by luis`).
5. Só então um adaptador `AdsWriter.applyApprovedBudget` (futuro) aplica, citando a tarefa aprovada.
6. Ao atingir o limite de prejuízo, a recomendação é pausar; a pausa também é registrada.

## Relatórios

`npm run me -- finance summary --from AAAA-MM-DD --to AAAA-MM-DD [--currency BRL]`. Sem lançamentos, a resposta é "sem dados disponíveis". Relatórios fechados vão para o cofre (`relatorio-financeiro`, `lucratividade`) com link para a fonte.

## Política financeira e controles (Etapa 03)

`configs/finance-policy.json` guarda orçamento diário e mensal de anúncios, limite de prejuízo, CAC máximo, reserva de caixa e capital de giro mínimo. Começa como **rascunho** (tudo zero): nenhum gasto passa. Só vale com `status: "approved"`, `approvedBy: "luis"` e data, e a decisão vai para DECISIONS.md e o cofre.

| Comando | O que faz |
|---|---|
| `me finance policy show` | Mostra a política e se está aprovada |
| `me finance max-cac --price ... --platform-fee-bps ... --tax-bps ... --refund-bps ... --infra ... --support ... --ai ... --margin-bps ...` | CAC máximo e CAC de equilíbrio a partir de preço, taxas, impostos, reembolsos, custos por venda e margem desejada |
| `me finance check-spend --amount ... [--spent-today] [--spent-month] [--profit] [--cac] [--cash]` | Confere um gasto contra a política; o melhor resultado é "precisa de aprovação do Luis" |
| `me finance reconcile --from ... --to ... --external-file export.json` | Compara o ledger com o export da plataforma por id, valor, categoria e moeda |

Regras: gasto com caixa desconhecido é bloqueado; gasto que invade a reserva de caixa ou o capital de giro é bloqueado; divergência na reconciliação bloqueia recomendação de escala do período.
