# Protocolo de tarefas e orquestração

Implementação: `packages/core` (`queue.ts`, `runner.ts`, `workflows.ts`, `agents.ts`). Limites: `configs/operation.json`.

## Campos de uma tarefa

| Campo                                              | Significado                                                                                        |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `id`                                               | Identificador único (`tsk_…`, ordenável por tempo)                                                 |
| `productId`                                        | Produto (`products/<slug>`) ou vazio                                                               |
| `agent`, `type`                                    | Agente responsável e tipo (`area.acao`); o tipo precisa estar em `permissions.taskTypes` do agente |
| `title`, `priority`                                | Título e prioridade (`low`, `normal`, `high`, `urgent`)                                            |
| `status`                                           | Ver ciclo de vida                                                                                  |
| `dependsOn`                                        | Tarefas que precisam terminar com sucesso antes                                                    |
| `inputs`                                           | Entradas (até 64 KB; prefira referências a notas e arquivos)                                       |
| `expectedResult`, `acceptanceCriteria`             | Resultado esperado e critérios de aceitação                                                        |
| `result`                                           | Resultado obtido (mascarado contra segredos)                                                       |
| `sensitiveActions`, `approval`, `approvalReason`   | Ações sensíveis, estado da aprovação e motivo                                                      |
| `estimatedCostCents`, `currency`                   | Custo estimado (qualquer valor acima do limite exige aprovação)                                    |
| `attempts`, `maxAttempts`, `lastError`, `runAfter` | Tentativas, limite, último erro, próxima tentativa                                                 |
| `parentId`, `depth`, `createdBy`                   | Delegação: tarefa-mãe, profundidade, quem criou                                                    |
| `idempotencyKey`                                   | Chave que impede duplicar a mesma tarefa                                                           |
| `leaseOwner`, `leaseExpiresAt`                     | Worker que está executando e até quando                                                            |
| `createdAt`, `updatedAt`                           | Datas (UTC, ISO 8601)                                                                              |
| Histórico                                          | Tabela `task_events`: cada mudança com data, ator e mensagem                                       |

## Ciclo de vida

```
     (ação sensível, custo ou portão; só depois das deps)   aprovada
  submit ─────────► awaiting_approval ───────────────────┐
     │                    │ rejeitada → blocked          ▼
     ├─ deps abertas ──► pending ── deps ok ──────────► ready ──claim──► running
     │                                                    ▲                │
     └─ deps ok ─────────────────────────────────────────┘                ├─ complete ─► succeeded ─► libera dependentes
                                                          ▲                ├─ fail (há tentativas) ─► ready (com espera)
                                                          └────────────────┤
                                                                           └─ fail (acabou) ─► failed ─► dependentes blocked
  cancel (qualquer não terminal) ─► cancelled ─► dependentes blocked
  requeue (só Luis, de failed) ─► ready/pending com tentativas zeradas
```

## Mecanismos

| Mecanismo               | Como funciona                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| Fila                    | Tabela `tasks`; ordem por prioridade e data                                                 |
| Delegação               | Agente cria subtarefa com `parentId`, só para agentes em `canDelegateTo`                    |
| Execução paralela       | `claim` reserva várias tarefas; limite global e por agente (`maxConcurrentTasks`)           |
| Dependências            | `task_deps`; dependência só para tarefa existente, então não há ciclo                       |
| Reexecução segura       | Lease: só o worker dono conclui; idempotência por chave; resultado gravado em transação     |
| Limite de tentativas    | `maxAttempts` (padrão 3, teto 5) com espera 30 s, 2 min, 10 min                             |
| Recuperação após falhas | `recoverExpiredLeases` devolve à fila tarefas de workers que pararam (conta como tentativa) |
| Logs                    | `task_events` no banco + JSONL em `logs/`, com segredos mascarados                          |
| Cancelamento            | `cancel` com motivo; dependentes ficam `blocked`                                            |
| Pausa                   | `ops pause` (Luis, ou Orchestrator e Auditor em emergência); `ops resume` só o Luis; pausado, nada é reservado |
| Aprovação humana        | `approvals list/approve/reject --by luis`; o pedido só aparece quando as dependências terminam |
| Devolução sem tentativa | `release`: limite de uso do provedor devolve a tarefa à fila (1 h de espera) sem gastar tentativa |
| Custo de execução       | evento `usage` por execução (executor, custo informado, turnos, duração); tetos em `configs/operation.json` → `execution` |

## Anti-loop e economia de tokens

- Profundidade máxima de delegação (3), máximo de subtarefas por tarefa (10) e de tarefas por dia (200).
- Agente não cria tarefa solta: precisa de `parentId`.
- Runner sem laço interno: cada `runOnce` é um ciclo; quem agenda decide a frequência.
- Tempo limite por tarefa (600 s) com cancelamento por `AbortSignal`.
- Só agentes com executor real são reservados; tarefas sem executor esperam na fila.
- Erro marcado como não-retentável (`NonRetryableError`) falha direto, sem gastar tentativas.

## Workflows

`workflows/<id>/workflow.json`: `id`, `name`, `description`, `params`, `steps[]` (`key`, `agent`, `type`, `title` com `{{param}}`, `dependsOn` para etapas anteriores, `expectedResult`, `acceptanceCriteria`, `sensitiveActions`, `priority`). `me workflows plan <id> --param k=v [--run <id>]` cria as tarefas; repetir com o mesmo `--run` não duplica.

## Comunicação entre agentes

1. Trabalho é pedido por tarefa (com critérios de aceitação), nunca por mensagem solta.
2. Contexto e resultado ficam no cofre; a tarefa guarda a referência.
3. Transferência de responsabilidade: nota `handoff` no cofre + subtarefa para o agente destino.
4. Pedido ao Luis: tarefa com ação sensível (fica em `awaiting_approval`).

Protocolo completo de mensagens, resultado padronizado e memória: [agent-protocol.md](agent-protocol.md). Despacho para executores reais (OpenBot, Claude Code): `me run` e [openbot.md](openbot.md).
