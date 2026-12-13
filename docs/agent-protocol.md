# Protocolo dos agentes: comunicação e memória

Complementa [task-protocol.md](task-protocol.md) (fila, estados, limites). Implementação: `packages/core/src/protocol.ts`, `queue.ts` e os comandos `me tasks ...`. Skill que os agentes carregam: `.claude/skills/moneyengine-tasks/SKILL.md`.

## Princípio

A fila do MoneyEngine é o **único registro oficial** de trabalho. Delegar é criar tarefa filha; atualizar é registrar mensagem no histórico da tarefa; entregar é concluir com o resultado padronizado. Nada de listas paralelas, mensagens soltas entre agentes ou delegação pelo `send_message` do OpenBot, porque esses caminhos não passam por limites, aprovações e controle de custo.

## Mensagem padrão

| Campo do protocolo | Onde fica | Comando |
|---|---|---|
| ID da tarefa | `tasks.id` | todos |
| Agente de origem | `createdBy` (delegação) ou `from` (mensagem) | `--from` |
| Agente de destino | `agent` (delegação) ou `to` (mensagem) | `--to` |
| Produto | `productId` | `--product` |
| Objetivo | `inputs.objective` | `--objective` |
| Contexto | `inputs.context` | `--context` |
| Evidências | `inputs.evidence[]` / mensagem `evidence[]` | `--evidence` (repetível) |
| Arquivos | `inputs.files[]` | `--files` (repetível) |
| Restrições | `inputs.constraints[]` | `--constraints` (repetível) |
| Resultado esperado | `expectedResult` | `--expected` |
| Critérios de aceitação | `acceptanceCriteria[]` | `--criteria` (repetível, mínimo 1) |
| Status | estado da tarefa + `status` da mensagem (`in_progress`, `blocked`, `needs_approval`, `done`, `partial`) | `tasks message --status` |
| Bloqueios | mensagem `blockers[]` / resultado `blockers[]` | `--blockers` |
| Próxima ação | mensagem `nextAction` / resultado `nextAction` | `--next` |

Delegar:

```bash
npm run me -- tasks delegate --from orchestrator --parent tsk_X --to market-researcher --type offer.validate \
  --title "Validar oferta Y" --objective "Decidir se Y merece virar produto" \
  --criteria "Tabela de critérios com evidência" --constraints "Sem gasto" --product y
```

Atualizar ou avisar bloqueio:

```bash
npm run me -- tasks message tsk_Z --from market-researcher --to orchestrator --status blocked \
  --next "aguardar acesso à fonte" --blockers "fonte exige login"
```

## Resultado padronizado (obrigatório na conclusão)

```json
{
  "summary": "o que foi feito (obrigatório)",
  "status": "done | partial",
  "outputs": ["notas e arquivos criados"],
  "evidence": ["fontes com data"],
  "hypotheses": ["o que não foi comprovado"],
  "nextAction": "próximo passo recomendado",
  "blockers": []
}
```

`me tasks complete <id> --worker <w> --result '<json>'` recusa resultado sem `summary` ou com status inválido.

## Regras de coordenação

| Regra | Como é garantida |
|---|---|
| Dependências claras | `dependsOn`; workflows só aceitam dependência de etapa anterior (sem ciclo) |
| Sem duplicidade | tarefa criada por agente com mesmo agente, tipo, título e produto ainda aberta é recusada; workflows usam chave de idempotência |
| Sem ciclo infinito | profundidade máxima 3, até 10 subtarefas por tarefa, 200 tarefas por dia, tarefa de agente sempre com `parentId` |
| Delegação só a quem pode | `permissions.canDelegateTo`; ninguém além do Orchestrator delega amplamente |
| Paralelo só independente | só ficam `ready` juntas as tarefas sem dependência entre si; `me run --parallel` divide o teto de custo entre elas |
| Limite de tentativas | 3 por padrão, com espera crescente; limite de uso do provedor devolve a tarefa sem gastar tentativa |
| Limite de tempo | `handlerTimeoutSeconds` (600 s) por execução |
| Limite de recursos | `configs/operation.json` → `execution`: US$ 1 por tarefa, US$ 5 por dia, 20 execuções por agente por dia |
| Aprovação humana | ações sensíveis e portões de workflow ficam `awaiting_approval` **depois** que as dependências terminam; só o Luis aprova |
| Parada de emergência | Orchestrator e Auditor podem pausar (`ops pause`); só o Luis retoma |
| Revisão cruzada | etapa com `reviewer` fica "Em revisão" ao concluir; só o revisor ou o Luis aceita (`tasks review <id> --by <revisor> --accept\|--reject --note`); o executor nunca revisa a si mesmo |
| Pausa por tarefa | `tasks pause <id> --by <ator> --reason` (Luis, Orchestrator, Auditor ou criador); `tasks resume` (Luis, Orchestrator ou criador) |
| Níveis de autonomia | nível 2 aguarda aprovação; nível 3 é recusado pela fila ([orchestration.md](orchestration.md)) |
| Envelope de 18 campos | `tasks show <id> [--json]` |

## Protocolo de memória (MoneyEngine Brain)

| Situação | O que fazer |
|---|---|
| Consulta | `me brain recall "<tema>"` antes de pesquisar ou criar; `me brain search "<termos>" --type <tipo>` para achar notas. Ler só o necessário; nunca o cofre inteiro |
| Aprendizado | `me brain new aprendizado "Título" --agent <id>`, com evidência `indicio` ou `comprovado` |
| Estratégia vencedora | nota em `13 - Collective Memory/Estrategias Vencedoras` só com resultado real e fonte |
| Decisão | `me brain new decisao "Título"`; status `proposta` até o Luis decidir |
| Pesquisa | `me brain new pesquisa "Título"`, com `valida_ate`; pesquisa vencida é refeita, não reaproveitada |
| Resultado | no resultado da tarefa (fila) e, se relevante, em nota do tipo certo (validação, auditoria, relatório) |
| Duplicidade | procurar antes de criar; a CLI recusa nota com o mesmo nome |
| Recuperação de contexto | `me brain context` (estado e fase) + `me tasks show <id>` (histórico da tarefa) |
| Transferência | `me brain new handoff "Título"` quando o trabalho muda de agente fora da fila |
| Compartilhamento | notas linkadas (`[[...]]`) na pasta do dono; outros agentes leem, só o dono escreve na sua área |
| Escrita simultânea | lock por arquivo + escrita atômica + checagem de hash (`expectedHash`); nunca sobrescreve nota existente |
| Segurança | a CLI recusa segredos; nada de senhas, tokens, chaves, dados de clientes ou caminhos pessoais |
