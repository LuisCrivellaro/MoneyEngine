# Central de comando (web): planejada

**Não há código aqui de propósito.** Hoje a central de comando é a CLI (`npm run me -- …`, em `packages/cli`). Uma interface web só faz sentido quando houver dados reais para mostrar; antes disso seria painel decorativo.

## O que a CLI já cobre

| Necessidade                    | Comando                                                     |
| ------------------------------ | ----------------------------------------------------------- |
| Estado geral                   | `status`                                                    |
| Aprovações pendentes e decisão | `approvals list`, `approvals approve/reject <id> --by luis` |
| Fila                           | `tasks list/show/cancel/requeue/recover`                    |
| Pausar tudo                    | `ops pause --by luis --reason "…"` / `ops resume --by luis` |
| Planejar trabalho              | `workflows plan <id>`                                       |
| Agentes e integrações          | `agents list/show`, `integrations status --probe`           |
| Resultado financeiro           | `finance summary`                                           |
| Memória                        | `brain context/search/recall/read/new/set/checkpoint`       |

## Quando construir a web

Gatilho: primeiro produto com vendas reais **ou** mais de um executor de agentes rodando em paralelo.

Escopo inicial (só leitura do mesmo banco, mais aprovar/rejeitar e pausar):

1. Aprovações pendentes com contexto e botão aprovar/rejeitar.
2. Fila por status e agente; tarefas com erro.
3. Resultado financeiro do período (bruto, líquido, margem, lucro) por produto, com "sem dados" quando não houver.
4. Alertas abertos do cofre.

Stack provável: Next.js + React + Tailwind + shadcn/ui, rodando localmente (sem exposição à internet) até haver autenticação. Nenhum número exibido sem fonte no banco.
