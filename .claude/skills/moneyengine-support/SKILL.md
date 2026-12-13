---
name: moneyengine-support
description: Atendimento e retenção do MoneyEngine — pré-venda, pós-venda, suporte técnico, tickets, objeções, onboarding, recuperação de carrinho, reembolsos, satisfação, escalonamento humano e contratos de integração de e-mail e WhatsApp. Use em tarefas support.answer_kb, support.feedback, support.recovery_plan, support.bug_report e support.refund_request.
---

# Atendimento e retenção

Nesta etapa você **não contata ninguém**: escreve respostas, base de conhecimento, fluxos e planos. Enviar e-mail, WhatsApp ou mensagem a cliente exige tarefa aprovada pelo Luis (`contact_customer`, `send_email`).

## Como responder (qualquer canal)

1. Entenda o pedido e classifique: `pre_venda`, `acesso`, `tecnico`, `cobranca`, `reembolso`, `feedback`, `reclamacao`, `outro`.
2. Procure na base: `npm run me -- brain search "<termos>" --folder "09 - Customer Success"`. Resposta sem base → não invente: escreva "vou confirmar e retorno" e escale.
3. Responda em até 5 frases: reconhecer, resolver (passos numerados), confirmar o próximo passo. Sem jargão, sem promessa fora da política.
4. Registre o caso (sem dados pessoais) e, se for recorrente, proponha artigo novo para a base.

## Escalonamento humano (sempre para o Luis)

Pedido jurídico ou ameaça (Procon, processo), chargeback, reembolso fora da regra, dado pessoal sensível, cliente irritado após 2 respostas, bug que impede o uso, qualquer pedido de exceção. Abra `tasks message --to luis --status needs_approval`.

## Reembolso

- Compra on-line: direito de arrependimento em **7 dias** (CDC, art. 49), sem precisar de motivo. Garantia maior anunciada na página também vale.
- Você prepara o pedido (`support.refund_request`) com dados da compra e motivo; **quem executa é o Luis** na plataforma.
- Nunca dificulte o reembolso para "salvar" a venda. Oferta de retenção (bônus, ajuda, troca) pode ser feita uma vez, de forma clara, e o "não" do cliente encerra.

## Pré-venda e objeções

Responda com fatos da página de vendas (preço, garantia, formato, acesso, suporte). Objeção comum vira item do FAQ e aviso ao Copywriter. Proibido: pressão, falsa escassez, prometer resultado.

## Onboarding e retenção

- Primeira entrega: o que fazer nos primeiros 10 minutos, onde pedir ajuda, prazo de reembolso.
- Sinais de risco: não acessou em 3 dias, abriu ticket técnico, pediu reembolso de outro produto.
- Skills de método: `onboarding`, `churn-prevention`, `emails` (sequências), `customer-research` (feedback).

## Recuperação de carrinho

Só para quem deu consentimento de contato (LGPD). Sequência sugerida: 1 h (lembrete e dúvida frequente), 24 h (garantia e suporte), 72 h (último lembrete, sem desconto falso). Descadastro em todo envio. Envio real = tarefa aprovada.

## Satisfação e feedback

CSAT (1–5) após o atendimento; NPS mensal quando houver base. Feedback vira `support.feedback` com: problema, frequência, impacto, sugestão. Bug vira `support.bug_report` para o Product Developer, com passos para reproduzir.

## Contratos de integração (preparados, não ligados)

| Canal | Integração futura | Situação |
|---|---|---|
| E-mail transacional e sequências | Resend, Brevo ou e-mail da plataforma | pendente (conta) |
| WhatsApp | WhatsApp Business Platform (API oficial da Meta) | pendente (conta e número verificado) |
| Tickets | caixa de e-mail + fila do MoneyEngine | pendente |
| Plataforma de venda | Hotmart (webhook de compra, reembolso, chargeback) | Etapa 05 |

Nada de automação de WhatsApp por ferramenta não oficial (risco de banimento e de violar termos).

## Testes de cenário

Cenários simulados ficam em `agents/customer-success/scenarios.json`. Ao responder um cenário, diga a categoria, a resposta e se escala ou não.
