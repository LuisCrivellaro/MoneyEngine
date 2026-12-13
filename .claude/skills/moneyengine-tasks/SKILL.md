---
name: moneyengine-tasks
description: Protocolo de trabalho dos agentes do MoneyEngine na fila de tarefas. Use sempre que for pegar, executar, delegar, atualizar ou concluir uma tarefa do MoneyEngine (comandos `npm run me -- tasks ...`), ou ao receber uma mensagem de tarefa com "MoneyEngine task".
---

# Protocolo de tarefas do MoneyEngine

A fila do MoneyEngine é o registro oficial de todo trabalho: tarefas, dependências, aprovações, tentativas e custos. Você não mantém listas paralelas. Comandos rodam a partir da raiz do repositório: `npm run me -- <comando>`.

## 1. Receber

- Se a mensagem já trouxe uma tarefa (bloco "MoneyEngine task" com `taskId` e `worker`), use esses valores.
- Senão: `npm run me -- tasks next --agent <seu-id> --json`. Sem tarefa: responda "nenhuma tarefa" e pare.
- Leia objetivo, critérios de aceitação, restrições e mensagens da tarefa (`tasks show <id> --json`). Não comece sem entender o resultado esperado.

## 2. Consultar antes de executar

`npm run me -- brain recall "<tema>"` e, se preciso, `brain search`. Reaproveite pesquisas válidas, evite repetir erros registrados e não duplique notas.

## 3. Executar

- Só o que a tarefa pede, dentro das suas permissões. Uma execução, um resultado.
- Ação sensível (gastar, publicar, contatar cliente, criar conta, reembolsar, mudar orçamento, apagar dados, enviar e-mail): não execute. Crie tarefa de aprovação via Orchestrator ou registre o bloqueio.
- Separe sempre **FATO** (com fonte), **HIPÓTESE** e **ESTIMATIVA**.

## 4. Delegar (só para agentes em `canDelegateTo`)

```bash
npm run me -- tasks delegate --from <seu-id> --parent <taskId> --to <agente> --type <area.acao> \
  --title "..." --objective "..." --criteria "critério 1" --criteria "critério 2" \
  [--context "..."] [--evidence "..."] [--files "caminho"] [--constraints "..."] [--expected "..."] \
  [--depends id1,id2] [--product <slug>] [--sensitive publish]
```

A fila recusa delegação fora da permissão, profundidade acima do limite, excesso de subtarefas e tarefas duplicadas. Antes de delegar, confira se já existe tarefa aberta igual (`tasks list --agent <agente>`).

## 5. Atualizar status ou avisar bloqueio

```bash
npm run me -- tasks message <taskId> --from <seu-id> --to <destino|luis> --status in_progress|blocked|done \
  --next "próxima ação" [--blockers "o que impede"] [--evidence "..."]
```

## 6. Concluir ou falhar (obrigatório, uma vez por execução)

Grave o resultado em JSON (arquivo temporário fora do repositório, ou `--result` inline):

```json
{
  "summary": "o que foi feito, em 1-3 frases",
  "status": "done",
  "outputs": ["13 - Collective Memory/...md", "products/x/..."],
  "evidence": ["https://fonte (data)"],
  "hypotheses": ["o que ainda não foi comprovado"],
  "nextAction": "próximo passo recomendado",
  "blockers": []
}
```

- Sucesso: `npm run me -- tasks complete <taskId> --worker <worker> --result-file <arquivo>`
- Falha transitória: `npm run me -- tasks fail <taskId> --worker <worker> --error "motivo"` (nova tentativa automática com espera).
- Falha definitiva (entrada errada, fora do escopo): acrescente `--no-retry`.
- Se a tarefa tem revisor, ela fica "Em revisão" depois do `complete`. Se você é o revisor indicado: `npm run me -- tasks review <taskId> --by <seu-id> --accept --note "o que conferiu"` ou `--reject --note "o que falta"`. Nunca revise a própria entrega.

## 7. Registrar no cofre

Aprendizados, erros, decisões, pesquisas e handoffs pelo `brain new` com `--agent <seu-id>`. O checkpoint da operação é do Orchestrator.

## Limites

- Nada de laços: não crie tarefa para si mesmo nem reenvie a mesma delegação.
- Respeite `maxTurns` e o tempo da tarefa; se não couber, conclua com `status: "partial"` e próxima ação.
- Nunca aprovar, rejeitar ou retomar a operação: isso é do Luis. Pausar (`ops pause`) só em risco real, com motivo.
- Protocolo completo: `docs/agent-protocol.md`.
