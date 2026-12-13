# Changelog

## 0.3.0 (2026-12-13, não publicado)

Etapa 03: equipe de agentes.

- 12 agentes com cargo, missão, competências, prompt próprio (`agents/<id>/prompt.md`), skills, critérios de qualidade, tratamento de erros, regras de aprovação e `runtime` (modelo, esforço, turnos, ferramentas, prefixos de Bash, nome no OpenBot).
- `.claude/agents/` gerado (`me agents sync`) com hook de guarda (`packages/cli/src/guard.ts`).
- Skills `moneyengine-tasks` e `moneyengine-compliance`.
- Protocolo de comunicação (`packages/core/src/protocol.ts`): delegação, mensagens, resultado padronizado; prevenção de tarefa duplicada; aprovação só depois das dependências; pausa de emergência por Orchestrator e Auditor; registro de custo por execução; devolução sem tentativa.
- Executores: `ClaudeCodeExecutor` (headless, teto de custo, regras de ferramentas), `dispatchOnce` (`me run`), OpenBot `setup`/`install`/`status`.
- Finanças: política (rascunho), CAC máximo, checagem de gasto com reserva de caixa e capital de giro, reconciliação.
- Workflow `commercial-cycle` (16 etapas) e biblioteca de 100 ângulos de anúncio.
- `me report` consolidado; `configs/operation.json` com tetos de execução.
- Documentação: `docs/agent-protocol.md`, `docs/openbot.md`, `docs/skills-mcp-matrix.md`, `ETAPA_03_REPORT.md`.

## 0.2.0 (2026-12-13, não publicado)

Etapa 02: fundação e arquitetura.

- Pacote TypeScript único executado direto pelo Node 24; Biome; `node:test`; CI definido.
- `packages/shared`: erros, validação, mascaramento de segredos, escrita atômica, locks, configuração, logs.
- `packages/memory`: acesso seguro ao MoneyEngine Brain (ler, buscar, recall, criar, atualizar, checkpoint).
- `packages/core`: registro de agentes, fila SQLite com aprovação humana, pausa, recuperação e anti-loop; runner; workflows.
- `packages/finance`: ledger imutável, resultado real, indicadores, guarda de orçamento.
- `packages/integrations`: contratos, situação das integrações, adaptador OpenBot.
- `packages/cli`: comando `me`.
- 12 agentes (`agents/`), 10 workflows (`workflows/`), template de produto (`products/_template`).
- `.claude/settings.json` sem caminhos pessoais (pessoais em `settings.local.json`); skill do cofre atualizada.
- Documentação: README, CLAUDE.md, AGENTS.md, ARCHITECTURE.md, DECISIONS.md, SECURITY.md, ROADMAP.md, CHECKPOINT.md, `docs/`.

## 0.1.0 (2026-12-13)

Etapa 01: MoneyEngine Brain integrado ao Claude Code (commit `da6c8a8`).
