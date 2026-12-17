# Revisão financeira independente · Calda · 17/12/2026

Convenção: **FATO** = lido em fonte oficial com data; **HIPÓTESE** = premissa não confirmada. Nenhum valor abaixo é venda observada. Orçamento de mídia executável: **R$ 0** até aprovação expressa.

## Premissas

| Item | Valor | Status |
|---|---|---|
| Taxa Hotmart | 9,9% + R$ 2,49 por venda aprovada | FATO, página oficial [Taxa Hotmart](https://hotmart.com/pt-br/taxa-hotmart) e [Central de Ajuda](https://help.hotmart.com/pt-br/article/208298448/quais-sao-as-taxas-cobradas-pela-hotmart-), lidas em 17/12/2026 |
| Taxa em venda reembolsada | Hotmart informa que não cobra taxa de venda reembolsada ou negada | FATO (mesma fonte). O modelo abaixo cobra a taxa também sobre a reserva de reembolso, então **superestima o custo** (conservador) |
| Prazo de recebimento | Opção de 2 dias (90% antecipado, 10% retido por 30 dias) só para usuários selecionados | FATO ([artigo](https://help.hotmart.com/pt-br/article/18580989492877)); prazo padrão da conta: **confirmar na conta** |
| Imposto sobre a venda | 6% ou 15,5% | HIPÓTESE (contador) |
| Reserva de reembolso | 7% do preço | HIPÓTESE |
| Suporte | R$ 2,50 por venda | HIPÓTESE |
| IA e infraestrutura por venda | R$ 0 | HIPÓTESE (app roda no aparelho; servidor só licença e entrega) |
| Custos fixos mensais | R$ 46 / 85 / 235 (até 10 / 100 / 1.000 vendas) | HIPÓTESE herdada da Etapa 11 ([cenarios.md](../etapa12/cenarios.md)) |
| CAC pago de referência | R$ 35 | HIPÓTESE (nenhum CAC real medido) |

## Comparação dos quatro preços

Contribuição por venda = preço − taxa Hotmart − imposto − reserva de reembolso − suporte. **Não é lucro da empresa**: o lucro só aparece depois de mídia e custos fixos. ROAS arredondado para cima, como o motor do projeto.

| Preço | Imposto | Deduções (taxa+imposto+reserva) | Contribuição antes de mídia | CAC de equilíbrio | CAC máx. (margem 20%) | ROAS de equilíbrio | ROAS p/ margem 20% | Contribuição com CAC R$ 35 | Vendas p/ fixos R$ 46 / 85 / 235 (orgânico) | Vendas p/ recuperar R$ 100 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| R$ 29,00 | 6% | R$ 9,13 | R$ 17,37 | R$ 17,37 | R$ 11,57 | 1,67 | 2,51 | −R$ 17,63 | 3 / 5 / 14 | 6 |
| R$ 29,00 | 15,5% | R$ 11,89 | R$ 14,61 | R$ 14,61 | R$ 8,81 | 1,99 | 3,30 | −R$ 20,39 | 4 / 6 / 17 | 7 |
| R$ 39,00 | 6% | R$ 11,42 | R$ 25,08 | R$ 25,08 | R$ 17,28 | 1,56 | 2,26 | −R$ 9,92 | 2 / 4 / 10 | 4 |
| R$ 39,00 | 15,5% | R$ 15,13 | R$ 21,37 | R$ 21,37 | R$ 13,57 | 1,83 | 2,88 | −R$ 13,63 | 3 / 4 / 11 | 5 |
| R$ 49,00 | 6% | R$ 13,71 | R$ 32,79 | R$ 32,79 | R$ 22,99 | 1,50 | 2,14 | −R$ 2,21 | 2 / 3 / 8 | 4 |
| R$ 49,00 | 15,5% | R$ 18,37 | R$ 28,13 | R$ 28,13 | R$ 18,33 | 1,75 | 2,68 | −R$ 6,87 | 2 / 4 / 9 | 4 |
| R$ 97,00 | 6% | R$ 24,70 | R$ 69,80 | R$ 69,80 | R$ 50,40 | 1,39 | 1,93 | R$ 34,80 | 1 / 2 / 4 | 2 |
| R$ 97,00 | 15,5% | R$ 33,92 | R$ 60,58 | R$ 60,58 | R$ 41,18 | 1,61 | 2,36 | R$ 25,58 | 1 / 2 / 4 | 2 |

Reprodução: `npm run me -- finance max-cac --price 4900 --platform-fee-bps 990 --platform-fixed 249 --tax-bps 600 --refund-bps 700` (deduções R$ 13,71) e o mesmo com `--support 250 --margin-bps 2000`. Conferência manual (R$ 49, 6%): taxa 485 + 249 = 734; imposto 294; reserva 343; deduções 1.371; menos suporte 250 → 3.279 centavos. Tabela recalculada por script próprio e conferida contra a tarefa do Financial Analyst (tsk_0mxrt53jla542de16df54): valores iguais; o agente arredondou o ROAS ao mais próximo (ex.: 1,49 em vez de 1,50), achado baixo.

## Leitura

- **Aquisição orgânica (CAC ≈ 0):** qualquer dos quatro preços cobre os fixos hipotéticos com poucas vendas (2 a 17 por mês). O risco é de demanda, não de margem.
- **Aquisição paga com CAC de R$ 35:** R$ 29, R$ 39 e R$ 49 **perdem dinheiro por venda** (−R$ 2,21 a −R$ 20,39). Só R$ 97 fica positivo. Com R$ 49, o CAC precisa ficar abaixo de R$ 32,79 para empatar e de R$ 22,99 para margem de 20%.
- **R$ 29** praticamente inviabiliza mídia paga (CAC máximo de R$ 8,81 a R$ 11,57).
- **R$ 97** tem a melhor margem matemática, mas compete com Doce no Preço (R$ 39, pagamento único), Doonly (R$ 17) e planilhas grátis (ver tarefa do Market Researcher). Margem não prova aceitação.
- **Capital de giro:** a taxa é retida na fonte; mídia é paga antes do repasse. Com R$ 0 de mídia, o giro necessário é só o dos fixos. Prazo padrão de repasse a confirmar.

## Recomendação (não altera o preço comercial)

Preço inicial de teste: **R$ 49, pagamento único**, só com aquisição orgânica, medindo intenção antes de qualquer mídia. Em paralelo, nas entrevistas e na lista de espera, testar a reação a **R$ 39** e a **R$ 97** (este só se vier com algo a mais que justifique). Critério para pensar em mídia: CAC orgânico ou de teste medido abaixo de R$ 22,99 com pelo menos 30 conversões. A decisão do preço é do titular.

## Para confirmar com a contabilidade

1. Enquadramento (MEI, Simples Nacional Anexo III ou V, Lucro Presumido) e a alíquota efetiva sobre a venda de software/licença digital.
2. Se o imposto incide sobre o valor bruto ou sobre o líquido repassado pela Hotmart, e como a Hotmart emite nota da sua comissão.
3. Tratamento fiscal de reembolso e chargeback (estorno do imposto já recolhido).
4. Necessidade de nota fiscal por venda e quem emite.
5. Retenções e prazo de recebimento efetivo na conta.
6. Custo mensal da contabilidade (a referência de R$ 159 da Etapa 06 não foi cotada).
