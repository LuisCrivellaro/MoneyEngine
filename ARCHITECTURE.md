# Arquitetura

Estado: Etapa 10 (anúncios e criativos em rascunho; integrações implementadas, nenhuma externa conectada). Base da Etapa 02, com acréscimos por etapa abaixo. Decisões e alternativas descartadas em [DECISIONS.md](DECISIONS.md).

## Visão em camadas

```
          Luis (aprovações, pausa, decisões)
                     │
            CLI `me` (packages/cli)  ←── Command Center web (/admin/ do servidor de vendas)
                     │
   ┌─────────────────┼──────────────────────────────┐
   │ core            │ memory          finance      │ integrations
   │ agentes         │ MoneyEngine     ledger       │ contratos + situação
   │ fila (SQLite)   │ Brain           resumo       │ OpenBot (executor)
   │ runner          │ (Obsidian)      orçamento    │ Hotmart, Supabase... (pendentes)
   │ workflows       │                              │
   └─────────────────┴──────────────────────────────┘
                     │
                  shared: erros, validação, segredos, escrita atômica, locks, config, logs
```

Regra de dependência: `shared` não depende de ninguém; `memory`, `finance` e `core` dependem só de `shared`; `integrations` depende de `shared` e dos tipos de `finance`; `sales` depende de `commerce`, `factory`, `finance`, `integrations` e `shared`; `cli` junta tudo. Produtos (`products/<slug>`) podem usar `packages/`, nunca outro produto.

## Pacote único, módulos internos

Um `package.json` só (`moneyengine`, privado). Os módulos ficam em `packages/<nome>/src` e se importam por caminho relativo com extensão `.ts`. O Node 24 executa TypeScript direto (remoção de tipos), então não há etapa de build para rodar; `npm run build` gera `dist/` só para verificar a compilação e para uso futuro em deploy. Quando algum módulo precisar de versão ou deploy próprio, ele vira workspace npm sem mudar o código.

## Dados: onde cada coisa mora

| Dado                                                                                                       | Fonte oficial                        | Hoje                               | Futuro                        |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------- | ----------------------------- |
| Código, configs, docs técnicas, definições de agentes e workflows                                          | Git                                  | este repositório                   | igual                         |
| Conhecimento operacional (pesquisas, ofertas, decisões, aprendizados, experimentos, checkpoints, handoffs) | MoneyEngine Brain                    | Markdown no cofre                  | igual                         |
| Tarefas, eventos, aprovações, estado da operação                                                           | Banco                                | `data/moneyengine.db` (SQLite)     | Postgres/Supabase             |
| Lançamentos financeiros                                                                                    | Banco                                | mesma base SQLite, tabela imutável | Postgres/Supabase             |
| Segredos                                                                                                   | `.env` local / gerenciador de senhas | —                                  | secrets do provedor de deploy |

Nada é duplicado: uma tarefa pode apontar para notas do cofre (`inputs`), um produto aponta para notas e tarefas (`product.json`), mas cada informação tem um único dono. Modelo de dados em [docs/data-model.md](docs/data-model.md).

## Memória (packages/memory)

`Vault` lê e escreve o cofre direto no sistema de arquivos (não precisa do Obsidian aberto). Escrita segura para vários agentes: lock por nota com arquivo `wx` em `.brain/locks/` (lock abandonado é tomado depois de 30 s), escrita atômica por temporário + rename, verificação otimista por hash, área de escrita por agente e bloqueio de segredos. O script do cofre (`.brain/me-brain.mjs`) segue o mesmo protocolo, então os dois convivem. Detalhes em [docs/memory-integration.md](docs/memory-integration.md).

Portabilidade (Etapa 12.1, D-045): `portable.ts` gera os modelos por código, valida, empacota (`*.me-brain.json` com hash no nome) e instala só em pasta nova com marca `.brain/portable.json`; `packages/cli/src/brain-portable.ts` deriva os perfis de `agents/` e expõe `me brain install|verify|export|restore`. `Vault.resolve` recusa junções, atalhos, vínculos físicos e componentes inválidos. `loadConfig` usa o cofre externo configurado ou, na falta dele, a cópia instalada em `data/`.

## Orquestração (packages/core)

- **AgentRegistry**: carrega e valida `agents/*/agent.json`; cada tipo de tarefa tem um único agente dono; delegação só entre agentes declarados.
- **TaskQueue** (SQLite, WAL, `BEGIN IMMEDIATE`): estados `awaiting_approval → pending → ready → running → succeeded | failed | cancelled | blocked`. Dependências, prioridade, idempotência, aprovação, lease com recuperação, tentativas com espera crescente, cancelamento e bloqueio em cascata, pausa global e histórico de eventos com segredos mascarados.
- **runOnce**: um ciclo do runner. Recupera leases vencidos, respeita pausa, reserva tarefas só de agentes com executor registrado, executa em paralelo com tempo limite. Não existe laço infinito: quem chama (CLI, agendador, n8n) decide a frequência.
- **Workflows**: `workflows/*/workflow.json` validados (agente e tipo compatíveis, dependências só para etapas anteriores, parâmetros declarados) e convertidos em tarefas por `planWorkflow`, de forma idempotente.

- **Etapa 05**: estados `in_review` e `paused`, revisão cruzada (`review`), autonomia em 3 níveis, rotinas (`routines.ts` + `me tick`), melhoria contínua (`improve.ts`), envelope de 18 campos (`taskEnvelope`). Eventos de pagamento em `packages/commerce`. Guia: [docs/orchestration.md](docs/orchestration.md).

Protocolo completo em [docs/task-protocol.md](docs/task-protocol.md).

## Finanças (packages/finance)

Valores em centavos inteiros. Ledger imutável com fonte obrigatória. `summarize` separa receita bruta, deduções (taxas, impostos, reembolsos, chargebacks), receita líquida, custos variáveis (anúncios, IA, suporte), margem de contribuição, custos fixos, lucro operacional e fluxo de caixa (por data de liquidação). `evaluateSpend` nunca aprova sozinho: no máximo devolve "precisa de aprovação". Detalhes em [docs/finance.md](docs/finance.md).

## Integrações (packages/integrations)

Contratos para checkout, entrega/área de membros, anúncios (leitura e escrita aprovada), e-mail e executor de agentes. `INTEGRATIONS` registra a situação real de cada uma; as não conectadas lançam `NotConnectedError` em vez de fingir sucesso. O executor OpenBot usa a CLI oficial do app (tarefa via stdin, códigos de saída mapeados). Comércio em [docs/commerce.md](docs/commerce.md); integrações em [docs/integrations.md](docs/integrations.md).

Etapa 09 (D-042): cliente HTTP comum (`http.ts`: tempo limite, nova tentativa só quando repetir é seguro, Retry-After, controle de taxa, disjuntor por integração, log sem segredo); adaptadores Resend, Hotmart API, Meta e GA4; `probes.ts` faz o teste real de conexão; `settings.ts` + `configs/integrations.json` decidem o que entra em fluxo real (tudo desligado) e bloqueiam operações financeiras. O status mostrado sai de `deriveConnection` (variáveis presentes + último teste registrado em `integration_checks`). Em `packages/sales`, e-mails e conversões são filas (`email_sends`, `conversion_jobs`): a venda nunca espera um provedor externo.

## Marketing (packages/marketing, Etapa 10)

Anúncios e criativos em rascunho (D-043). Depende de `toolkit` (formatos, render HTML→PNG, vídeo, voz, SRT), `finance` (CAC máximo, UTM, leitura de conjunto), `integrations` (bloqueio financeiro) e `shared`; `sales` depende dele para a Central de anúncios. Módulos: `brief` (ficha com fontes), `intel` (inteligência assistida), `frameworks`, `compliance`, `scoring` (0-100), `variations` (A/B), `campaigns` (rascunho; publicar sempre falha), `optimization` (recomendações sem execução), `providers` (ferramentas criativas), `producer` (render), `pipeline` (17 passos com retomada) e `store` (`data/marketing.sqlite`). Guia: [docs/marketing.md](docs/marketing.md).

## Vendas (packages/sales, Etapa 08)

Camada comercial sobre `packages/commerce`: catálogo multi-marca, páginas de vendas, motor de pedidos idempotente (eventos fora de ordem, reembolso e chargeback finais), entregas com tentativas, área do cliente com link de uso único, e-mails preparados (envio desligado), recuperação de carrinho com consentimento, atendimento, tracking sem cookie, relatórios e o Command Center web. Banco transacional SQLite próprio por ambiente (`data/sales-<ambiente>.sqlite`), fora do Git e fora do cofre; cliente referenciado por HMAC do e-mail (D-041). Servidor HTTP do próprio Node, só em `127.0.0.1` nesta etapa. Guia: [docs/sales.md](docs/sales.md).

## Produtos (products/)

`products/_template` define o modelo: `product.json` (ciclo de vida, marca, links para o cofre, ofertas, checkout, rastreamento, aprovações), `src/`, `sales-page/`, `delivery/`, `docs/`. `me products new` copia o modelo. Isolamento: segredos, deploy e webhooks por produto. Detalhes em [docs/product-factory.md](docs/product-factory.md).

## Execução de agentes

Hoje: nenhum executor registrado, então nenhuma tarefa é executada. Opções preparadas: sessões do Claude Code usando a CLI e a skill do cofre; OpenBot via `OpenBotExecutor`; scripts determinísticos para tarefas sem IA. A Etapa 03 escolhe e liga o primeiro executor.

## Segurança

Ver [SECURITY.md](SECURITY.md).
