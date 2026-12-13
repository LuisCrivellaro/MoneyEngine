# Infraestrutura comercial (preparação)

**Situação: nada conectado.** Sem contas, sem credenciais, sem pagamentos, sem publicação. Este documento define contratos e o desenho para a etapa de conexão, que só começa com aprovação do Luis. Contratos em `packages/integrations/src/contracts.ts`; situação em `registry.ts` (`me integrations status`).

## Desenho

```
Visitante ─► Página de vendas (Cloudflare Pages, products/<slug>/sales-page)
                 │  UTMs + pixel/analytics (sem dado pessoal)
                 ▼
           Checkout Hotmart (Pix, cartão, boleto; order bump; assinatura)
                 │  webhook assinado
                 ▼
      Receptor de webhooks (Cloudflare Worker) ─► verifica token/assinatura ─► CommerceEvent normalizado
                 │                                                             │
                 ▼                                                             ▼
   Entrega automática / controle de acesso (DeliveryProvider)          Ledger financeiro + tarefas
   (área de membros Hotmart ou entrega própria)                        (Customer Success, Financial Analyst)
```

## Componentes

| Componente                        | Solução prevista                                                                     | Contrato                                      | Estado                   |
| --------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------- | ------------------------ |
| Página de vendas                  | Estática por produto, Cloudflare Pages                                               | `products/<slug>/sales-page`                  | pendente                 |
| Checkout                          | Hotmart                                                                              | `CheckoutProvider`                            | pendente                 |
| Pix e cartão                      | Hotmart                                                                              | —                                             | pendente                 |
| Webhooks                          | Worker com verificação de `hottok`/assinatura, idempotente por `providerEventId`     | `CheckoutProvider.verifyWebhook/parseWebhook` | pendente                 |
| Entrega automática                | Liberação no evento `purchase.approved`                                              | `DeliveryProvider.grantAccess`                | pendente                 |
| Controle de acesso                | Revogação em reembolso, chargeback, cancelamento                                     | `DeliveryProvider.revokeAccess`               | pendente                 |
| Área de membros                   | Hotmart Club (inicial)                                                               | `DeliveryProvider`                            | pendente                 |
| Recuperação de carrinho           | Evento `cart.abandoned` → plano do Customer Success; envio só com opt-in e aprovação | `EmailSender`                                 | pendente                 |
| Order bumps, upsells, cross-sells | Ofertas em `product.json > commerce.offers` (`kind`)                                 | `CommerceEvent.isOrderBump/isUpsell`          | pendente                 |
| Assinaturas                       | Hotmart (eventos `subscription.*`)                                                   | `CommerceEventType`                           | pendente                 |
| Reembolsos                        | Pela Hotmart; ação nossa (`refund`) exige aprovação                                  | `purchase.refunded`                           | pendente                 |
| Suporte                           | Base de respostas do Customer Success; canal a definir                               | —                                             | pendente                 |
| Rastreamento de conversões        | UTMs + eventos de compra; pixels de anúncio                                          | `AdsReader`                                   | pendente                 |
| Relatórios financeiros            | Ledger alimentado pelos eventos + exports                                            | `packages/finance`                            | modelo pronto, sem dados |

## Regras

- Webhook sem verificação válida não produz efeito nenhum.
- Todo evento é idempotente (o mesmo `providerEventId` processado duas vezes não duplica venda nem acesso).
- Comprador identificado por `buyerRef` (sha256 do e-mail normalizado); e-mail só na plataforma e no provedor de e-mail.
- Preço, promessa e garantia na página iguais aos do checkout. Sem escassez falsa, sem depoimentos inventados.
- Publicar página, ativar checkout, criar produto na Hotmart: tarefas com `publish`/`create_account`, aprovadas pelo Luis.

## Para conectar (etapa futura, com aprovação)

1. Luis cria a conta/produto na Hotmart e guarda as credenciais no gerenciador de senhas e no `.env` local.
2. Implementar `HotmartCheckout` e `HotmartDelivery` com testes usando payloads de exemplo da documentação oficial.
3. Worker de webhook em ambiente de teste; só depois produção.
4. Atualizar `INTEGRATIONS` e a nota `Integracao - Hotmart` no cofre.
