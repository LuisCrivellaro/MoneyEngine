# **PRODUCT_NAME** (`__PRODUCT_ID__`)

> Criado a partir de `products/_template` com `npm run me -- products new __PRODUCT_ID__ --name "__PRODUCT_NAME__"`.
> Status inicial: `idea`. Nada aqui foi validado, publicado ou vendido.

## Onde fica cada coisa (sem duplicar)

| O quê                                                        | Onde                                                                | Fonte oficial  |
| ------------------------------------------------------------ | ------------------------------------------------------------------- | -------------- |
| Pesquisa, validação, concorrentes                            | MoneyEngine Brain (`02 - Market Intelligence`, `03 - Offer Hunter`) | Obsidian       |
| Identidade, estratégia de marketing, criativos, experimentos | MoneyEngine Brain (`04`–`08`, `13 - Collective Memory`)             | Obsidian       |
| Código do produto                                            | `src/`                                                              | GitHub         |
| Página de vendas (código)                                    | `sales-page/`                                                       | GitHub         |
| Entrega automática e controle de acesso                      | `delivery/`                                                         | GitHub         |
| Documentação técnica                                         | `docs/`                                                             | GitHub         |
| Vendas, reembolsos, custos, lucro                            | Ledger (`data/` hoje, Postgres/Supabase no futuro)                  | Banco de dados |
| Configuração do produto (links para tudo acima)              | `product.json`                                                      | GitHub         |

## Ciclo de vida (`product.json > status`)

`idea` → `validating` → `validated` → `building` → `ready` → `live` → `paused` / `discontinued`

Regras:

- Só sai de `validating` com nota de validação no cofre e decisão do Luis.
- `live` exige aprovação registrada (`approvals.publishApprovalTaskId`) e checkout configurado.
- Marca própria, sem rosto do Luis (`brand.faceless: true`). Sem depoimentos inventados.

## Isolamento

- Código do produto não importa outro produto diretamente; o que é comum vai para `packages/`.
- Cada produto tem seus próprios segredos de ambiente (prefixo `PRODUCT_<ID>_` no `.env`), nunca versionados.
- Falha em um produto (build, webhook, entrega) não pode derrubar os outros: deploy e webhooks separados por produto.

## Ofertas (`commerce.offers`)

Cada item: `{ "code": "...", "kind": "main|order_bump|upsell|downsell|cross_sell|subscription", "priceCents": 0, "currency": "BRL", "status": "draft" }`.
Preços entram só depois da validação.
