# Primeiro produto: b01 escolhida pelo Luis

Data: 2026-12-13. Base: [ETAPA_06_REPORT.md](ETAPA_06_REPORT.md) e [docs/etapa06/](docs/etapa06/). **Decisão do Luis (2026-12-13): b01, a opção recomendada** (D-038). Continuam pendentes: aprovação da fase 0 (página, conta, publicação, contato com pessoas), enquadramento tributário e contador. O texto abaixo é o que foi apresentado para a decisão.

## A decisão

| | **b01 confeitaria e food** ⭐ recomendada | b04 beleza e saúde | b05 prestador autônomo |
|---|---|---|---|
| O que é | app (PWA) de precificação por canal e ficha técnica | anamnese, termos e POPs com assinatura no aparelho | orçamento, recibo, contrato e Pix |
| Nota da pesquisa (após auditoria) | 61 (média; era 64) | **63** (média) | 60 (média) |
| Prova de que o público paga | planilha de R$ 97 com 146 avaliações de compradores (Hotmart; a mais recente de jan/2025) | kit com 95 avaliações de compradores (Hotmart) | kits com 13 a 19 avaliações |
| Principal concorrente grátis | calculadora, planilha de precificação e ficha técnica grátis do iFood | quase nenhum | recibos grátis em vários sites |
| Diferenciação | fraca (1/5) | média (3/5) | fraca (2/5) |
| Tempo do MVP (estimado) | **7 dias** + o que faltar da base | 11 dias | 9 dias, ou módulo de b04 |
| Dado sensível | não | sim (saúde, LGPD) | não |
| Precisa de revisão paga antes de vender | **não** | jurídica e sanitária (não cotada) | jurídica dos contratos (não cotada) |
| Preço de teste (hipótese) | R$ 49 único | R$ 79 único | R$ 29 como módulo de b04 |
| Lucro por venda no cenário intermediário, com CAC de R$ 35 | R$ 12,34 (a R$ 67) | R$ 20,92 (a R$ 79,90) | −R$ 1,01 (a R$ 49,90) |
| Anúncio pago | só teste pequeno, depois do orgânico | só depois da revisão | inviável |
| Primeiro passo | validação sem gasto (2 a 3 semanas) | cotar a revisão jurídica | não lançar isolado |

Os lucros vêm de cenários com hipóteses (imposto de 6%, reembolso de 6%, CAC de R$ 35). Não são previsão. Detalhes em [docs/etapa06/financeiro.json](docs/etapa06/financeiro.json).

## Por que b01, mesmo com nota menor que a b04

- A disputa é apertada. A auditoria baixou a b01 de 64 para 61 porque o iFood dá grátis planilhas de precificação e ficha técnica e porque a compra comprovada é antiga. A b04 ficou com a maior nota.
- A b01 vai na frente porque é o teste mais barato da hipótese que mais ameaça o produto ("a confeiteira paga ou fica no grátis?"): MVP de 7 dias, sem dado sensível, sem revisão paga e com infra de R$ 0 por cliente.
- A fábrica já tem as peças que ela usa: preço por canal (`priceFor`), tabela de taxas datada, armazenamento local, backup criptografado, PDF, PWA, licença e webhook da Hotmart.
- **Ponto fraco declarado:** mercado saturado e diferenciação fraca. Por isso a recomendação é **validar antes de construir tudo**, e a validação só aprova com pré-venda **paga**: se a resposta for "o grátis do iFood basta", o custo do erro fica perto de zero.
- **A b04 continua viva:** se o Luis preferir, dá para cotar a revisão jurídica e sanitária dela em paralelo à fase 0 da b01. Quem passar primeiro vira o produto.

## O que o Luis precisa responder

1. **Produto:** b01, b04, as duas em paralelo (fase 0 da b01 e cotação da revisão da b04), b05 como módulo de b04, ou nenhum.
2. **Validação sem gasto (fase 0)?** Ela exige ações que só o Luis aprova: página de lista de espera e pré-venda, conta de checkout (Hotmart), perfil em rede social e publicação, contato com confeiteiras (comunidades e 5 a 10 entrevistas).
3. **Dados que mudam a conta:** enquadramento tributário (Simples Anexo III, 6%, ou Anexo V, 15,5%) e se há contador a pagar (referência de mercado R$ 159/mês).
4. **Tráfego pago (fase 1), só se a fase 0 passar:** aprovar `configs/finance-policy.json` com teto de R$ 300 em 10 dias. Hoje a política é rascunho com tudo zerado.

## O que acontece depois da resposta

- **Com b01 aprovada:** nota de validação no cofre, tarefa na fila e, com a fase 0 aprovada, demonstração (protótipo ou vídeo) e página de pré-venda prontas para o Luis revisar antes de publicar. O MVP completo só depois do critério de aprovação da fase 0 (≥ 5 pré-vendas pagas e, além disso, ≥ 8 pré-vendas ou ≥ 40 cadastros e 5 conversas com intenção de pagar).
- **Com b04:** cotar a revisão jurídica e sanitária antes de qualquer outra coisa.
- **Com nenhuma:** reavaliar as reservas b11 a b20 de [docs/etapa06/fase-b.json](docs/etapa06/fase-b.json) ou rodar nova mineração.

Enquanto a resposta não vem, a fábrica reutilizável ([docs/factory.md](docs/factory.md)) continua sendo construída, porque serve a qualquer um dos três.
