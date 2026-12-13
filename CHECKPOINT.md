# CHECKPOINT

Primeira coisa a ler para retomar o trabalho técnico. O estado operacional fica no cofre (`00 - Command Center/CHECKPOINT.md`).

## Objetivo atual

Equipe de 12 agentes pronta para a primeira execução real (OpenBot como executor principal).

## Etapa atual

**Etapa 03: construção da equipe de agentes. Concluída em 2026-12-13, com pendências do Luis.** Nada commitado das Etapas 02 e 03 (último commit: `da6c8a8`, Etapa 01; `main` local 1 commit à frente do GitHub, sem push).

## Concluídas

- Etapa 01: MoneyEngine Brain.
- Etapa 02: fundação e arquitetura ([ETAPA_02_REPORT.md](ETAPA_02_REPORT.md)).
- Etapa 03: 12 agentes com prompts, skills, permissões e guarda; subagentes do Claude Code gerados; protocolo de comunicação e memória; OpenBot (setup, install, status, despacho); executor Claude Code headless; tetos de custo; política financeira, CAC máximo, checagem de gasto, reconciliação; workflow `commercial-cycle`; 100 ângulos de anúncio ([ETAPA_03_REPORT.md](ETAPA_03_REPORT.md)).

## Em andamento

Nada.

## Pendências

- Luis: revisar as Etapas 02 e 03 e autorizar commit/push.
- Luis: criar os 12 agentes no OpenBot (`data/openbot/CRIAR-AGENTES.md`) e rodar `npm run me -- openbot install --apply`.
- Luis: escolher a conta de provedor de cada agente no OpenBot conferindo os termos de uso.
- Luis: adicionar `CLAUDE_CLI_PATH` ao `.env` para o executor Claude Code.
- Luis: aprovar ou ajustar `configs/finance-policy.json` antes de qualquer gasto.
- Primeira execução real de um agente (nenhuma comprovada ainda).
- CI só roda depois de um push. Backup do cofre fora do disco (Etapa 01).

## Bloqueios

- OpenBot fechado e agentes não criados no app (criação só pela interface).
- Conta do Claude no limite de uso de 5 horas durante o teste real (reinicia às 4h, horário de São Paulo).

## Decisões recentes

D-014 a D-020 em [DECISIONS.md](DECISIONS.md): fonte única com subagentes gerados; fila como registro oficial e OpenBot como executor; modelo por custo do erro; guarda de ferramentas sem modo irrestrito; aprovação depois das dependências e pausa de emergência; tetos de custo de IA e devolução no limite de uso; política financeira em rascunho.

## Arquivos modificados nesta etapa

- Novos: `agents/<id>/prompt.md` (12), `agents/creative-producer/angle-library.json`, `.claude/agents/*.md` (12, gerados), `.claude/skills/moneyengine-tasks/`, `.claude/skills/moneyengine-compliance/`, `configs/finance-policy.json`, `workflows/commercial-cycle/`, `packages/core/src/agent-files.ts`, `packages/core/src/protocol.ts`, `packages/finance/src/policy.ts`, `packages/integrations/src/claude-code.ts`, `dispatch.ts`, `openbot-setup.ts`, `packages/cli/src/team.ts`, `guard.ts`, testes (`core/test/team.test.ts`, `finance/test/policy.test.ts`, `integrations/test/team.test.ts`), `docs/agent-protocol.md`, `docs/openbot.md`, `docs/skills-mcp-matrix.md`, `ETAPA_03_REPORT.md`.
- Alterados: `agents/<id>/agent.json` (12), `packages/core/src/{agents,queue,workflows,index}.ts`, `packages/shared/src/config.ts`, `packages/integrations/src/{contracts,openbot,registry,index}.ts`, `packages/cli/src/main.ts`, `packages/finance/src/index.ts`, `configs/operation.json`, `package.json` (0.3.0), testes existentes, `README.md`, `CLAUDE.md`, `AGENTS.md`, `ROADMAP.md`, `DECISIONS.md`, `CHANGELOG.md`, `agents/README.md`, `docs/task-protocol.md`, `docs/finance.md`, `.env.example` (só nomes).
- Locais (ignorados): `data/openbot/` (instruções geradas para o OpenBot).
- Cofre: 12 perfis em `01 - Agents/`, `ROADMAP.md`, `MASTER_CONTEXT.md`, `CHECKPOINT.md`, 4 notas novas em `13 - Collective Memory`.

## Testes executados (2026-12-13)

| Teste | Resultado |
|---|---|
| `npm run check` | passou: 101 de 101 testes, 34 suítes, lint, tipos, build |
| Ciclo comercial de 16 etapas pela CLI (dados de TESTE, sem executor real) | passou |
| Guarda de ferramentas (hook real com evento simulado) | passou |
| Executor Claude Code real | chamada feita; conta no limite de uso; tarefa devolvida sem gastar tentativa |
| OpenBot real | não executado: app fechado |
| Validação do cofre | passou (72 notas, 0 erros) |
| AI Brain pessoal | nenhum arquivo alterado |

## Próximos passos

1. Luis resolve as pendências acima (OpenBot e conta).
2. Primeira execução real: `npm run me -- tasks add --agent customer-success --type support.answer_kb --title "..." --objective "..."` e `npm run me -- run --executor openbot --agent customer-success`.
3. Etapa 04: ferramentas de prioridade alta ([docs/skills-mcp-matrix.md](docs/skills-mcp-matrix.md)), rotina diária do Orchestrator e primeiro ciclo `offer-mining` → `market-validation`.
