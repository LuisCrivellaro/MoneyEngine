# CHECKPOINT

Primeira coisa a ler para retomar o trabalho técnico. O estado operacional fica no cofre (`00 - Command Center/CHECKPOINT.md`). Continuidade entre IAs: [AI_HANDOFF.md](AI_HANDOFF.md).

## Objetivo atual

Etapa 06: escolher o primeiro produto com evidência real (mineração, análise profunda, finanças, auditoria). Depois, Etapa 07: decisão do Luis sobre o produto e fábrica reutilizável. Fila e próximos passos exatos: [AI_HANDOFF.md](AI_HANDOFF.md) seção 0.

## Etapa atual

**Etapa 06 em andamento (~60%), pausada a pedido do Luis em 2026-12-13.** Prontos: `packages/intel` e `me intel` (régua 0-100, portão de finalista), Fase A (63 oportunidades reais), Fase B (20 consolidadas, 10 para análise profunda), premissas financeiras verificadas, viabilidade técnica das 10 e Fase C de 4 das 10 (`docs/etapa06/`). Falta: Fase C das outras 6, finalistas, finanças, copy, tráfego, auditoria, cofre e relatórios. Etapa 05 segue implementada, com o teste integrado em 12 de 17 etapas (depende do Luis).

## Concluídas

- Etapas 01 a 04 (relatórios `ETAPA_02/03/04_REPORT.md`).
- Etapa 05 ([ETAPA_05_REPORT.md](ETAPA_05_REPORT.md), guia [docs/orchestration.md](docs/orchestration.md)):
  - fila com Em revisão e Pausada, revisão cruzada automática, envelope de 18 campos;
  - autonomia em 3 níveis, canal humano, caminhos protegidos;
  - workflows 01 a 09, `e2e-drill`, Orchestrator inicia workflows;
  - rotinas desligadas, `me tick`, `me central`, `me logs`, `me improve scan`;
  - `packages/commerce` (eventos de pagamento com deduplicação), `finance recommend [--sandbox]`;
  - teste integrado real: 12 etapas executadas por agentes, 5 bugs achados e corrigidos.

## Em andamento

Etapa 06 (ver acima e AI_HANDOFF seção 0). Prompts originais em `docs/prompts/`.

Teste integrado `run_e2e_etapa05` na fila local: a etapa 14 falhou (motivo corrigido no código) e precisa de `tasks requeue` pelo Luis; a etapa 11 e a revisão da etapa 7 aguardam o orçamento do dia seguinte; as etapas 15 a 17 vêm depois.

## Pendências

Do Luis (detalhes na seção 11 do relatório):
1. Reenfileirar a etapa 14 e rodar `me run --executor claude-code` até a fila esvaziar (com orçamento novo do dia).
2. `CLAUDE_CLI_PATH` no `.env`.
3. OpenBot: conferir os 12 agentes, `openbot install --apply`, MCPs, rotina do Orchestrator.
4. Ligar rotinas em `configs/routines.json`.
5. Aprovar a política financeira; decidir integrações com conta ou pagamento.

Técnicas:
- ~~Escrita negada do Copywriter em `products/`~~ Corrigido em 2026-12-13: a causa era a regra `Write(./products/**)`, que o Claude Code nunca casa (ele confere toda gravação contra regras `Edit(caminho)`). Agentes só com `Write` (Copywriter, Creative Producer) ficavam sem permissão de gravar; `claudeAllowedTools` agora gera `Edit(...)`, com teste em `packages/core/test/team.test.ts`.
- ~~Cache explícito de pesquisa~~ Feito: `me research hn|appstore|reviews` com cache local de 24h (`data/research-cache/`, `--fresh`, `--max-age-hours`), mostrando a data da coleta original.
- ~~Tipos de tarefa na matriz de capacidades~~ Feito: `me tools matrix` e a nota do cofre têm a coluna "Tipos de tarefa".
- O dia do teto de IA começa às 00:00 UTC (21h de Brasília), diferente do fuso das rotinas. Ajustar é decisão do Luis.

## Bloqueios

- OpenBot fechado; agentes do app não verificados (o teste rodou pelo executor Claude Code).

## Decisões recentes

D-027 a D-034 em [DECISIONS.md](DECISIONS.md): fila como fonte da verdade (OpenBot executa e agenda), 3 níveis de autonomia, canal humano, caminhos protegidos, Em revisão e Pausada, rotinas idempotentes, Orchestrator abre workflows, eventos de pagamento fora do cofre.

## Testes executados (2026-12-13)

| Teste | Resultado |
|---|---|
| `npm run check` | passou (lint, tipos, build, testes); 184/184 ao pausar a Etapa 06 |
| Teste integrado real (executor Claude Code) | 12 de 17 etapas + 1 revisão; parou no teto diário (US$ 5,07) |
| Falha e recuperação (interrupção, falha de agente, dependência, duplicidade, gasto e publicação não autorizados, limite, memória) | cobertos por testes automatizados |
| OpenBot real | não executado: app fechado |
| AI Brain pessoal | nenhum arquivo alterado |

## Próximos passos

1. Fechar o teste integrado (pendência 1).
2. Etapa 06: primeiro ciclo real a partir da oportunidade "controle financeiro simples para MEI" (indício, 22/30; Market Researcher recomendou validar melhor).
3. Rotina diária do Orchestrator no OpenBot (decisão do Luis).
