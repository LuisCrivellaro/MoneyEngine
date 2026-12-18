# Proposta de política financeira e comercial · lançamento orgânico da Calda

18/12/2026. **Proposta para o Luis aprovar ou ajustar.** `configs/finance-policy.json` continua em rascunho (nenhum gasto autorizado) até a aprovação.

Base: [revisão financeira da 12.2](../etapa12-2/financeiro.md) e [viabilidade da Calda](../../products/b01-confeitaria/financeiro.md). Convenção:
- **FATO**: lido em fonte oficial, com data;
- **HIPÓTESE**: premissa ainda não confirmada;
- **PROPOSTA**: valor sugerido, que o Luis decide.

## 1. Preço e oferta

| Item | Valor | Status |
|---|---|---|
| Preço | R$ 49, pagamento único, acesso vitalício ao app | PROPOSTA (recomendação da 12.2; testar R$ 39 e R$ 97 em conversa, não na página) |
| Garantia | 7 dias contados do acesso (CDC art. 49), reembolso pela Hotmart sem pergunta | mínimo legal; prazo maior é decisão do Luis |
| Pré-venda | Não fazer: vender só quando o app estiver entregue | PROPOSTA (elimina o PENDENTE "prazo da pré-venda") |
| Cupom e parcelamento | Nenhum no lançamento | PROPOSTA |

## 2. Taxas e custos por venda (R$ 49)

| Item | Valor | Status |
|---|---|---|
| Taxa Hotmart | 9,9% + R$ 2,49 = R$ 7,34 | FATO (página oficial, 17/12/2026) |
| Imposto | 6% (R$ 2,94) ou 15,5% (R$ 7,60) | HIPÓTESE: enquadramento é com o contador |
| Reserva de reembolso | 7% (R$ 3,43) | HIPÓTESE |
| Suporte | R$ 2,50 | HIPÓTESE |
| IA e servidor por venda | R$ 0 (app roda no aparelho) | HIPÓTESE |
| **Contribuição por venda** | **R$ 32,79** (6%) ou **R$ 28,13** (15,5%) | cálculo reproduzível (`me finance max-cac`) |

## 3. Custos fixos do lançamento

| Item | Mensal | Status |
|---|---|---|
| Hospedagem (Railway Hobby, US$ 5) | cerca de R$ 31 (câmbio R$ 6,00 + IOF 3,5%) | preço FATO (página oficial, 18/12/2026); câmbio e IOF HIPÓTESE |
| Domínio `.com.br` (R$ 40/ano) | R$ 3,33 | A CONFERIR no registro.br |
| E-mail (Resend grátis: 3.000/mês, 100/dia) | R$ 0 | FATO (13/12/2026) |
| Hotmart | R$ 0 fixo | FATO |
| Contabilidade | não cotado (referência antiga de R$ 159, sem cotação) | A CONFERIR |
| **Total sem contador** | **cerca de R$ 35/mês** | |

Equilíbrio no orgânico: 35 ÷ 32,79 dá **2 vendas por mês** (ou 2 a 15,5%). Com contador a R$ 159, passam a ser 6 vendas por mês.

## 4. Limites propostos para `configs/finance-policy.json`

| Campo | Proposta | Por quê |
|---|---|---|
| `dailyAdBudgetCents` / `monthlyAdBudgetCents` | **0** | Lançamento orgânico. Anúncio só com nova decisão |
| `maxCacCents` | **2299** (R$ 22,99) | Só vale quando houver anúncio aprovado: CAC que deixa margem de 20% a R$ 49 com 6%. Acima de R$ 32,79, cada venda dá prejuízo |
| `maxLossCents` | **20000** (R$ 200) | Prejuízo total autorizado antes de reavaliar: cerca de 5 meses de fixos sem nenhuma venda |
| `cashReserveCents` | **10000** (R$ 100) | Reserva para reembolso e chargeback: cobre 2 reembolsos de R$ 49 mais folga. Revisar quando passar de 20 vendas/mês (sugestão: 10% do bruto dos últimos 30 dias) |
| `minWorkingCapitalCents` | **11000** (R$ 110) | 3 meses de fixos sem contar com repasse (prazo padrão de repasse da Hotmart a confirmar na conta) |

**Orçamento inicial pedido: R$ 70** (domínio R$ 40 + 1º mês de hospedagem cerca de R$ 31). Com folga para 3 meses: cerca de R$ 135. Nenhum anúncio.

Para aprovar, o Luis troca no arquivo os valores pelos acima (ou pelos dele) e preenche `status: "approved"`, `approvedBy: "luis"` e `approvedOn`. Depois, registro em DECISIONS.md.

## 5. Regras de parada

- Prejuízo acumulado (fixos + reembolsos − contribuição) chega a R$ 200: parar e reavaliar com dados.
- Reembolsos acima de 15% das vendas em 30 dias (com pelo menos 10 vendas): pausar a venda e investigar promessa, entrega ou público.
- Qualquer chargeback: revisar o caso. Mais de 1% das vendas: pausar.
- Nenhuma venda em 60 dias de divulgação orgânica: decisão do Luis entre ajustar a oferta e encerrar. Só a hospedagem continua custando; o domínio é anual.

## 6. Para confirmar com o contador (sem isso o imposto é hipótese)

1. Enquadramento (MEI, Simples Anexo III ou V, Presumido) para licença de software vendida pela Hotmart.
2. Base do imposto: bruto ou líquido repassado.
3. Tratamento de reembolso e chargeback.
4. Nota fiscal por venda: quem emite.
5. Prazo de recebimento efetivo e retenções.
6. Honorário mensal.
