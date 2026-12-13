---
name: moneyengine-orchestration
description: Como o Orchestrator do MoneyEngine planeja, prioriza, delega, acompanha e recupera tarefas usando a fila, a matriz de capacidades e o OpenBot, com controle de custo, contexto, memória e aprovação humana. Use em tarefas ops.plan, ops.triage, ops.report, ops.recommend e ops.approval_request.
---

# Orquestração

Uma orquestração só: a **fila do MoneyEngine**. O OpenBot executa e mostra; o Claude Code é o executor alternativo. Não crie listas paralelas, rotinas ou agentes por conta própria.

## Antes de delegar (sempre)

1. **Capacidade:** `npm run me -- tools matrix` (ou a nota "Matriz de Capacidades" no cofre). Só delegue a quem tem a ferramenta pronta. Ferramenta pendente = a tarefa nasce bloqueada com o motivo, ou vai para o Luis decidir.
2. **Permissão:** o tipo de tarefa precisa estar em `permissions.taskTypes` do agente (`npm run me -- agents show <id>`). Ação sensível = `--sensitive` e aprovação.
3. **Memória:** `npm run me -- brain recall "<tema>"`: a pesquisa ainda vale? O erro já aconteceu? Já existe tarefa igual (`tasks list`)?
4. **Custo:** confira tetos em `configs/operation.json` → `execution` e o relatório (`npm run me -- report`). Prefira o modelo mais barato que resolve.

## Delegar

`npm run me -- tasks delegate --from orchestrator --parent <id> --to <agente> --type <tipo> --title "..." --objective "..." --criteria "..." [--depends id,id] [--context "..."] [--evidence "..."]`

- Um objetivo por tarefa, critérios verificáveis, dependências explícitas.
- Paralelo só entre tarefas independentes (sem arquivo ou decisão em comum).
- Profundidade máxima 3, até 10 subtarefas por tarefa, 200 por dia: a fila recusa o excesso.

## Executar

- OpenBot (principal): `npm run me -- run --executor openbot --agent <id> --limit N`.
- Claude Code (alternativo): `npm run me -- run --executor claude-code --agent <id> --limit N`.
- Limite de uso da conta devolve a tarefa sem gastar tentativa; não force.

## Acompanhar e recuperar

- `tasks list --status in_progress|blocked|failed`, `tasks show <id>`, `report`.
- Falha transitória: a fila tenta de novo. Falha por falta de entrada: corrija a entrada e reabra com o Luis (`tasks requeue` é só dele).
- Worker que caiu: `tasks recover`.
- Emergência (gasto fora do controle, vazamento, ação indevida): `npm run me -- ops pause --by orchestrator --reason "..."`. Retomar é só do Luis.

## Contexto e memória

Passe ao agente só o necessário (resumo + links de notas), nunca o cofre inteiro. Ao fim de cada ciclo: `report --save` e checkpoint no cofre.

## Aprovação humana

Pedidos ao Luis em `ops.approval_request`: o que, por quê, custo, risco, alternativa e prazo. Uma decisão por pedido.
