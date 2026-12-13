# Modelo de dados

Hoje: SQLite em `data/moneyengine.db` (ignorado pelo Git), criado e migrado automaticamente (`PRAGMA user_version`). Futuro: as mesmas tabelas em Postgres/Supabase, com `TEXT` de datas virando `timestamptz` e JSON virando `jsonb`.

## Operação (packages/core)

| Tabela            | Colunas principais                                                                                                                                                                                                                                                                                                                                                                               | Observação                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| `tasks`           | id, product_id, agent, type, title, priority, priority_rank, status, inputs (JSON), expected_result, acceptance_criteria (JSON), result (JSON), sensitive_actions (JSON), approval, approval_reason, estimated_cost_cents, currency, attempts, max_attempts, last_error, parent_id, depth, created_by, idempotency_key (única), lease_owner, lease_expires_at, run_after, created_at, updated_at | Uma linha por tarefa                |
| `task_deps`       | task_id, depends_on                                                                                                                                                                                                                                                                                                                                                                              | Chave composta; FK para `tasks`     |
| `task_events`     | id, task_id, at, kind, actor, message, data (JSON)                                                                                                                                                                                                                                                                                                                                               | Histórico só de inserção, mascarado |
| `approvals`       | id, task_id, reason, requested_at, decision, decided_by, decided_at, note                                                                                                                                                                                                                                                                                                                        | Uma por pedido                      |
| `operation_state` | key, value (JSON), updated_at                                                                                                                                                                                                                                                                                                                                                                    | Ex.: `paused`                       |

## Finanças (packages/finance)

| Tabela           | Colunas                                                                                                                          | Observação                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `ledger_entries` | id, occurred_on (competência), settled_on (caixa), category, amount_cents (≥ 0), currency, product_id, source, note, recorded_at | Gatilhos impedem UPDATE e DELETE |

Categorias: `gross_revenue`; deduções `platform_fee`, `tax`, `refund`, `chargeback`; variáveis `ad_spend`, `ai_cost`, `support`, `variable_other`; fixas `infrastructure`, `fixed_other`.

## Planejado para a conexão comercial

| Tabela             | Uso                                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------- |
| `commerce_events`  | Eventos normalizados de webhook (`CommerceEvent`), únicos por `provider + provider_event_id` (idempotência) |
| `orders`           | Pedido, oferta (principal, bump, upsell), status, valores                                                   |
| `access_grants`    | Acesso concedido/revogado por produto e `buyer_ref` (hash do e-mail)                                        |
| `ad_metrics_daily` | Métricas importadas das plataformas de anúncio                                                              |
| `budgets`          | Orçamento diário, limite de prejuízo e CAC máximo aprovados, com referência à tarefa de aprovação           |

Dados pessoais de compradores ficam na plataforma de checkout; aqui só referência por hash.
