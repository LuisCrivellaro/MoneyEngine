# Fábrica de produtos

## Criar um produto

```bash
npm run me -- products new <slug> --name "Nome do produto"
```

Copia `products/_template` para `products/<slug>` e preenche id e nome. Status inicial `idea`. O README gerado explica onde fica cada informação.

## Estrutura

```
products/<slug>/
├── product.json   manifesto: status, formato, mercados, marca, links para o cofre, ofertas, checkout, rastreamento, finanças, aprovações
├── src/           código do produto
├── sales-page/    página de vendas
├── delivery/      entrega e controle de acesso
└── docs/          documentação técnica do produto
```

## Ciclo de vida

`idea → validating → validated → building → ready → live → paused | discontinued`

| Passagem     | Exige                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| → validating | oferta registrada no cofre                                                                               |
| → validated  | nota de validação + decisão do Luis (workflow market-validation)                                         |
| → building   | identidade definida (workflow product-development)                                                       |
| → ready      | testes passando + auditoria de qualidade e segurança                                                     |
| → live       | funil aprovado, checkout configurado e tarefa de publicação aprovada (`approvals.publishApprovalTaskId`) |

## Compartilhado x isolado

| Compartilhado (`packages/`)                                      | Isolado por produto                   |
| ---------------------------------------------------------------- | ------------------------------------- |
| validação, segredos, logs, locks                                 | código de domínio                     |
| memória, fila, finanças                                          | segredos (`PRODUCT_<ID>_*` no `.env`) |
| contratos de checkout/entrega/anúncios                           | deploy, domínio, webhooks             |
| componentes reutilizáveis futuros (auth, pagamentos, e-mail, UI) | página de vendas e marca              |

Um produto nunca importa outro. Se dois produtos precisam do mesmo código, ele sobe para `packages/` com testes.

## Regras

- Original: sem copiar código, texto, marca ou criativos de terceiros.
- Marca própria, sem rosto do fundador (`brand.faceless: true`).
- Sem promessa que o produto não cumpre; garantia e reembolso respeitados.
- Preços só depois da validação.
