# Orquestração multiagentes (Etapa 05)

Como os 12 agentes trabalham juntos, quem manda em quê e o que roda sozinho. Decisões em [DECISIONS.md](../DECISIONS.md) (D-027 a D-034).

## Cadeia de comando

```
Luis (CEO) ── decide, aprova, define limites
   └── Orchestrator ── abre workflows, prioriza, consolida, pede aprovação (não aprova)
        ├── Inteligência comercial: Offer Hunter, Market Researcher
        ├── Desenvolvimento: Product Developer, Designer
        ├── Marketing: Copywriter, Creative Producer
        ├── Aquisição: Traffic Manager, Organic Growth
        ├── Operações: Customer Success, Financial Analyst
        └── Qualidade e conformidade: Auditor (revisa e pode pausar a operação)
```

## Quem faz o quê

| Peça | Papel | Onde |
|---|---|---|
| Fila SQLite do MoneyEngine | **Fonte da verdade**: estado, dependências, aprovação, revisão, pausa, custo, histórico | `packages/core/src/queue.ts`, `data/moneyengine.db` |
| OpenBot | Executor dos agentes e agendador (rotina do Orchestrator chama `me tick`) | `docs/openbot.md` |
| Claude Code | Desenvolvimento e executor alternativo (`--executor claude-code`) | `packages/integrations/src/claude-code.ts` |
| MoneyEngine Brain | Memória: pesquisas, decisões, aprendizados, relatórios. Nunca guarda pagamento | `packages/memory` |

Não existe um segundo orquestrador: `me tick` e `me run` reaproveitam o mesmo despacho (`dispatchOnce`) com os mesmos tetos.

## Protocolo de tarefa (18 campos)

`npm run me -- tasks show <id>` (ou `--json`) mostra o envelope: ID, solicitante, responsável, produto, objetivo, prioridade, contexto, arquivos, dependências, resultado esperado, critérios, status, histórico, custo estimado, custo realizado (soma das execuções; nunca zero inventado), aprovação, bloqueios e próxima ação. Detalhes de mensagens e resultado em [agent-protocol.md](agent-protocol.md).

## Estados

| Estado | Nome | Sai por |
|---|---|---|
| `ready` | Pendente | reserva de um agente |
| `pending` | Aguardando dependência | dependência concluída |
| `running` | Em execução | conclusão, falha ou lease vencido |
| `awaiting_approval` | Aguardando aprovação | Luis aprova ou rejeita |
| `in_review` | Em revisão | revisor aceita (libera dependentes) ou recusa (volta com motivo) |
| `succeeded` | Concluída | final |
| `failed` | Falhou | final; bloqueia dependentes |
| `paused` | Pausada | `tasks resume` (Luis, Orchestrator ou criador) |
| `cancelled` | Cancelada | final |
| `blocked` | Bloqueada | dependência falhou ou foi cancelada |

## Autonomia em 3 níveis (aplicada no código)

| Nível | O quê | Como é imposto |
|---|---|---|
| 1. Autorizado | pesquisar, analisar, rascunhos, código local, testes, documentação, aprendizados | escopos de escrita por agente (`permissions.repoWrite`/`vaultWrite`) e guarda de ferramentas |
| 2. Aprovação | publicar, gastar, mudar orçamento ou preço público, contatar cliente, enviar e-mail, criar conta, ativar integração, deploy | `approval.sensitiveActions` em `configs/operation.json`: a tarefa nasce `awaiting_approval`; só o Luis aprova, e só pelo terminal dele |
| 3. Restrito | movimentar dinheiro, reembolso, credenciais, permissões, apagar dados, contratar serviço, regras financeiras, desativar segurança | `approval.restrictedActions`: a fila recusa a tarefa mesmo com aprovação; é trabalho do Luis, fora da operação dos agentes |

Travas adicionais:
- **Canal humano** (`packages/cli/src/human.ts`): aprovar, rejeitar, retomar a operação, cancelar, reenfileirar ou criar tarefa "como Luis" exige terminal interativo; dentro de um executor de agente (`MONEYENGINE_EXECUTOR`) é sempre recusado.
- **Caminhos protegidos** (`PROTECTED_PATHS` em `packages/core/src/agent-files.ts`): nenhum agente escreve em `configs/`, `agents/`, `.claude/`, `.mcp.json`, núcleo de `packages/`, `tests/`, `workflows/` ou `package.json`. Agentes não alteram as próprias permissões, limites ou regras financeiras.
- **Revisão**: o executor nunca revisa a própria entrega.
- Limitação conhecida: a guarda de ferramentas vale no Claude Code. No OpenBot a proteção é o modo "Ask first" (cada comando é aprovado na interface) e a ausência de credenciais de ações externas.

## Custos

Tetos em `configs/operation.json` → `execution`: US$ 5 por dia, US$ 1 por tarefa, 20 execuções por agente por dia, concorrência global 4, tentativas máximas por tarefa, profundidade de delegação 3, 10 subtarefas por tarefa, 200 tarefas por dia. Quando o provedor bate no limite de uso, a tarefa volta para a fila sem gastar tentativa. Agentes são acionados por evento (tarefa pronta), não ficam ligados. Contexto seletivo: cada agente lê só o que a tarefa e a skill dele pedem; pesquisas ficam no cofre e `me brain recall` evita repetir.

## Workflows

`npm run me -- workflows list`. Os nove fluxos da operação: `offer-mining`, `product-development`, `funnel-creation`, `creative-production`, `campaign-management`, `organic-growth`, `sales`, `financial-analysis`, `continuous-improvement`. Toda etapa que publica, gasta ou ativa integração é do Orchestrator e aguarda o Luis. `offer-intel` é a mineração recorrente da Etapa 06 (rotina semanal desligada; ver [intel.md](intel.md)). `e2e-drill` é o roteiro do teste integrado (17 etapas, sem ação sensível).

Quem inicia: o Luis (`workflows plan <id> --param ...`) ou o Orchestrator (`--by orchestrator`). Acompanhamento: `workflows status <run>` e `workflows report <run> --save`.

## Rotinas

`configs/routines.json` (fuso America/Sao_Paulo): 5 diárias, 4 semanais, 2 mensais. **Todas nascem desligadas.** Ligar é decisão do Luis (editar `enabled`).

- `me routines list` mostra horário, estado e motivo; `me routines due` mostra o que venceria agora.
- `me tick` (sem terminal, seguro para agendador): recupera leases vencidos, planeja as rotinas ligadas e vencidas (uma vez por período: `routine:<id>:<período>`), pula rotina que depende de integração não conectada e, com `--executor`, despacha até `--limit` tarefas. Grava `data/logs/ticks/`.
- **Depende do computador ligado.** Não há servidor: se a máquina estiver desligada, o período é planejado no próximo `tick` (atrasado, nunca duplicado).

### Agendar no OpenBot (manual, pelo Luis)

O OpenBot 0.72 tem rotinas de agente (`create_routine`, intervalo mínimo de 3 minutos, só com o app aberto, a menos que se contrate o servidor em nuvem dele). Para usar:

1. Abrir o OpenBot com o agente `MoneyEngine Orchestrator` em "Ask first" e "Local scripts" ligado.
2. Pedir ao Orchestrator, no chat do app: "Crie uma rotina a cada 30 minutos, das 8h às 22h, fuso America/Sao_Paulo, que rode `npm run me -- tick --executor openbot --limit 4` na pasta do MoneyEngine e me avise só se houver falha ou aprovação pendente".
3. Conferir a rotina criada na interface. O app pedirá aprovação para o comando (Ask first).

Alternativa sem OpenBot: Agendador de Tarefas do Windows chamando `npm run me -- tick --executor claude-code --limit 4` (não configurado; depende de `CLAUDE_CLI_PATH`).

## Central de comando

| Comando | Para quê |
|---|---|
| `me central` | operação, fila por estado, decisões do Luis, falhas, em execução, custo do dia, rotinas, últimos eventos |
| `me tasks show|review|pause|resume|cancel` | uma tarefa |
| `me approvals list|approve|reject` | aprovações (terminal do Luis) |
| `me ops pause|resume` | pausa de emergência (Orchestrator e Auditor pausam; só o Luis retoma) |
| `me logs [--limit N]` | eventos recentes |
| `me improve scan [--save]` | melhoria contínua: erros recorrentes, retrabalho, custo, tarefas paradas |
| `me finance summary|recommend` | lucro real e recomendação por produto (escalar, manter, otimizar, pausar, descontinuar) |
| `me commerce events|ingest --sandbox` | eventos de pagamento (só sandbox enquanto não houver integração) |

## Eventos de pagamento

`packages/commerce`: evento normalizado (sem e-mail em claro), deduplicado por id e por pedido+tipo; conteúdo divergente com o mesmo id é conflito. Evento real é recusado enquanto a integração estiver `pending`. Cada evento gera lançamentos no ledger e ações (liberar ou revogar acesso, e-mail que exige aprovação, tarefa de suporte, aviso ao Luis em chargeback). O Obsidian não guarda pagamentos.
