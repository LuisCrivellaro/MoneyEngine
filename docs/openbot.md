# OpenBot na operação MoneyEngine

## Papel

| Camada | Responsável |
|---|---|
| Construir e manter a equipe (definições, prompts, skills, testes) | Claude Code neste repositório |
| Registro oficial de tarefas, dependências, aprovações, limites e custo | Fila do MoneyEngine (`packages/core`, SQLite local) |
| Execução dos agentes, painel, chat, rotinas recorrentes e aprovações de comandos no app | **OpenBot** (executor principal) |
| Execução alternativa sem o app aberto | Claude Code headless (`claude -p --agent <id>`) |
| Memória da operação | MoneyEngine Brain (Obsidian), sempre pela CLI `me brain` |

Não há dois orquestradores: o OpenBot executa e mostra; a fila decide o que pode rodar. A ponte é `me run --executor openbot`, que reserva tarefas prontas e envia cada uma ao agente correspondente do OpenBot pela CLI oficial (`openbot-cli run <agente> - --wait --json --id <chave>`).

## Capacidades verificadas (OpenBot 0.72.0, 2026-12-13)

Fontes: CLI instalado (`resources/cli/openbot-cli.mjs`), código do app e documentação do repositório oficial (`docs/automation.md`, `docs/architecture/agents.md`).

| Necessidade | Suporte no OpenBot | Como o MoneyEngine usa |
|---|---|---|
| Criar os 12 agentes | Só pelo app (sem rota de criação na API local) | `me openbot setup` gera instruções e guia; o Luis cria no app |
| Instruções por agente | `AGENTS.md` na raiz do workspace do agente | `me openbot install --apply` copia o AGENTS.md gerado (nunca sobrescreve um feito à mão) |
| Skills | Pasta lida depende do provedor: ChatGPT/Codex e Grok leem `.agents/skills`; Claude lê `.claude/skills`; Gemini lê `.gemini/skills` + `.agents/skills` | a instalação copia as skills do agente (comuns + papel + biblioteca) para `.claude/skills` **e** `.agents/skills`, então funciona com ChatGPT e Claude |
| MCP | Só pela interface: catálogo de plugins ou "Connect to a custom MCP" (STDIO/HTTP), liberado por agente. Não lê `.mcp.json` | o Luis liga context7 (catálogo) e playwright (STDIO) para os agentes da tabela em `CRIAR-AGENTES.md`; sem MCP, os agentes usam `me browse`/`me research` |
| Navegador e Computer Use | Navegador próprio dos agentes e Computer Use por agente | não habilitados pelo MoneyEngine; ligar só com decisão do Luis |
| Execução por script | API local `127.0.0.1` com token, por agente, desligada por padrão ("Local scripts") | `OpenBotExecutor` usa a CLI oficial; o token nunca é lido pelo MoneyEngine |
| Idempotência | `clientMessageId` por 24 h | chave `<tarefa>:<tentativa>` |
| Comunicação entre agentes | `send_message`, canais com dono e delegação | **não usado para delegar**: delegação passa pela fila (limites e aprovações) |
| Recorrência | Rotinas por agenda ou webhook, com `checkScript` que pode evitar o turno do modelo | rotina no agente Orchestrator chamando `npm run me -- run --executor openbot` e `npm run me -- report --save` (ver abaixo) |
| Aprovação humana | Modo "Ask first", aprovações de comando no app | agentes em "Ask first"; ações sensíveis também exigem aprovação na fila |
| Limites de tarefas | `taskLimit` por agente (1 a 4), limite do host | igual a `maxConcurrentTasks` de cada agente |
| Custo e tokens | Não documentado; sem teto de custo por execução | teto do MoneyEngine por tarefa e por dia; custo do OpenBot fica "não informado" (nunca zero) |
| Recuperação de falhas | Entregas com status (`failed`, `interrupted`), filas esperam no limite da conta | lease + tentativas da fila; limite de uso devolve a tarefa sem gastar tentativa |
| Relatórios centralizados | Histórico de conversas | `me report` (fila, aprovações, execuções, custo) salvo em `15 - Reports` |
| Memória | Memórias próprias por agente e canal | não usada como memória da operação; o MoneyEngine Brain é a fonte |

Limitações confirmadas: não há criação de agente por API; rotinas não têm chave de idempotência (uma nova tentativa pode iniciar duas vezes, por isso a fila é quem garante); limite padrão de 30 mensagens por agente por hora na API local; o app precisa estar aberto.

## Passo a passo (manual, pelo Luis)

1. `npm run me -- openbot setup` gera `data/openbot/` (ignorado pelo git) com `CRIAR-AGENTES.md`, um `AGENTS.md` e as skills por agente.
2. No app, crie os 12 agentes com os nomes da tabela de `CRIAR-AGENTES.md` (ex.: "MoneyEngine Offer Hunter"). Modo **Ask first**. Ligue **Local scripts** em cada um.
3. `npm run me -- openbot install` (simulação) e `npm run me -- openbot install --apply`.
3a. MCPs (opcional, recomendado): siga a seção "MCPs no OpenBot" de `CRIAR-AGENTES.md`. Rejeitado: o plugin Obsidian do catálogo (contornaria o lock e a guarda de segredos do `me brain`).
4. `npm run me -- openbot status` confirma os 12.
5. Teste com uma tarefa simples: `npm run me -- tasks add --agent customer-success --type support.answer_kb --title "..." --objective "..."` e `npm run me -- run --executor openbot --agent customer-success`.
6. Rotina recorrente (opcional, decisão do Luis): no agente "MoneyEngine Orchestrator", rotina diária que executa `npm run me -- run --executor openbot --limit 3` e depois `npm run me -- report --save`. Use `checkScript` com `npm run me -- tasks list --status ready --json` para não acordar o modelo quando a fila estiver vazia.

## Contas e termos de uso (decisão do Luis)

Cada agente do OpenBot roda com a conta de provedor escolhida no app (Codex, Claude, Grok e outros). Antes de ligar um agente a uma assinatura pessoal, confirme que o provedor permite o uso dessa assinatura por um aplicativo de terceiros. Se não permitir, use chave de API própria do provedor (com custo, exige aprovação) ou o executor Claude Code oficial (`me run --executor claude-code`). O MoneyEngine não lê, copia nem reutiliza credenciais de nenhuma assinatura.

## Executor Claude Code (alternativo)

`me run --executor claude-code` chama `claude -p --agent <id> --output-format json --permission-prompts none --max-budget-usd <teto> --allowedTools <regras do agente>` na pasta do repositório. Configure `CLAUDE_CLI_PATH` no `.env`. Qualquer ação fora das regras é negada (nada de modo irrestrito). Resultado da verificação real de 2026-12-13: a chamada funcionou e foi interpretada, mas a conta estava no limite de uso de 5 horas; a tarefa voltou à fila sem gastar tentativa. A execução completa de um agente ainda precisa ser comprovada.
