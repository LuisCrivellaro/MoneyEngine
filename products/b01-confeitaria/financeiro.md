# Calda (b01): viabilidade financeira

Analista Financeiro, 2026-12-13. Dados completos e comandos da CLI: [financeiro.json](financeiro.json). FATO: taxa Hotmart 9,9% + R$ 2,49 por venda; faixas do Simples (6% e 15,5%). Todo o resto é HIPÓTESE (CAC, reembolso, suporte, volume, câmbio).

## Por venda a R$ 49

| Cenário | Imposto | Reembolso | CAC | Contribuição | Lucro com anúncio | CAC de equilíbrio | CAC p/ 20% |
|---|---|---|---|---|---|---|---|
| Pessimista | 15,5% | 10% | R$ 60 | R$ 24,16 | −R$ 35,84 | R$ 24,16 | R$ 14,36 |
| Intermediário | 6% | 7% | R$ 35 | R$ 32,79 | −R$ 2,21 | R$ 32,79 | R$ 22,99 |
| Otimista | 6% | 3% | R$ 15 | R$ 36,25 | R$ 21,25 | R$ 36,25 | R$ 26,45 |

Sensibilidade no intermediário: R$ 39 dá contribuição de R$ 25,08; R$ 69 dá R$ 48,21 e é o único preço em que um CAC de R$ 35 dá lucro (R$ 13,21; margem de 19,1%). ROAS de equilíbrio a R$ 49: 1,49 (intermediário).

## Investimento e retorno

- Investimento-base de cerca de R$ 430, que é um **teto estimado**, não gasto medido. A conta é o teto de IA de US$ 5/dia × (7 dias do produto + 6 da fábrica), com câmbio hipotético de R$ 6,00, mais R$ 40 de domínio.
- Sem anúncio, recupera em cerca de 14 vendas a R$ 49, ou 9 a R$ 69.
- As 5 a 8 pré-vendas da validação cobrem de 38% a 61% desse valor: a validação prova interesse, não retorno.

## Escala (R$ 49, intermediário, sem anúncio)

| Clientes acumulados | Contribuição acumulada | Rotina mensal (caixa + tempo) | Horas/mês | O que muda |
|---|---|---|---|---|
| 10 | R$ 327,90 | R$ 46 | 1 | ainda não paga o investimento |
| 100 | R$ 3.279 | R$ 85 | 3,3 | prazo de atualização das taxas precisa estar declarado |
| 1.000 | R$ 32.790 | R$ 235 | 7,3 | suporte pesa para uma pessoa; atenção ao limite de faturamento (MEI não verificado) |
| 10.000 | R$ 327.900 | R$ 1.285 | 41 | pessoa dedicada, contador, faixa do Simples acima de 6%, Worker pago |

Pagamento único cobre a manutenção enquanto o suporte ficar abaixo de cerca de 1,8 minuto por cliente-mês, considerando uma promessa de 36 meses. Uma atualização anual paga e opcional (R$ 19 a R$ 29) só faz diferença a partir de centenas ou milhares de clientes, e não foi assumida adesão nenhuma.

## Veredito do analista

Viável sem anúncio pago. Com anúncio é deficitária a R$ 49 e a R$ 39, nos cenários pessimista e intermediário. **Não escalar nem anunciar a R$ 49.** Validar no orgânico com pré-venda. Anúncio só com a política financeira aprovada pelo Luis e o CPA real conferido abaixo de R$ 32,79. O preço de R$ 69 fica como teste A/B, se o Luis decidir.
