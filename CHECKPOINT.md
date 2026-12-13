# CHECKPOINT

Primeira coisa a ler para retomar o trabalho técnico. O estado operacional fica no cofre (`00 - Command Center/CHECKPOINT.md`). Continuidade entre IAs: [AI_HANDOFF.md](AI_HANDOFF.md).

## Objetivo atual

Etapa 08: infraestrutura comercial e automação de vendas ([docs/prompts/ETAPA_08_PROMPT.md](docs/prompts/ETAPA_08_PROMPT.md)), tudo em ambiente de teste. Fila e próximos passos exatos: [AI_HANDOFF.md](AI_HANDOFF.md) seção 0.

## Etapa atual

**Etapa 06 concluída em 2026-12-13** ([ETAPA_06_REPORT.md](ETAPA_06_REPORT.md)): 63 oportunidades, 10 investigadas, finalistas b04 (63), b01 (61) e b05 (60), finanças, funil, validação e auditoria aprovada com ressalvas (corrigidas). Recomendação: b01 como experimento de validação quase sem custo; b04 como segunda opção. **Etapa 07 concluída em 2026-12-13** ([ETAPA_07_REPORT.md](ETAPA_07_REPORT.md)): app Calda funcional, auditoria independente aprovada com ressalvas (0 críticos, 0 altos; 10 achados corrigidos, 1 parcial), E2E 14/14, base de suporte, template de produto com a fábrica. **Não validado comercialmente**; nada publicado nem vendido. **Etapa 08 em andamento.** Etapa 05 segue com o teste integrado em 12 de 17 etapas (depende do Luis).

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

Etapa 08 (infraestrutura comercial). A Calda fica disponível para avaliação: `me products build b01-confeitaria` + `me products serve b01-confeitaria` (guia em [products/b01-confeitaria/HANDOFF.md](products/b01-confeitaria/HANDOFF.md)). Prompts originais em `docs/prompts/`.

Teste integrado `run_e2e_etapa05` na fila local: a etapa 14 falhou (motivo corrigido no código) e precisa de `tasks requeue` pelo Luis; a etapa 11 e a revisão da etapa 7 aguardam o orçamento do dia seguinte; as etapas 15 a 17 vêm depois.

## Pendências

Do Luis:
0. **Avaliar a Calda**, autorizar ou não a fase 0 de validação, responder enquadramento tributário e contador, preencher os PENDENTE de termos e privacidade e decidir o A08 (licença no backup). O Luis pediu para deixar essas decisões para o fim das etapas.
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

D-040 (E2E separado do `npm test`, taxa fixa por pedido, revogação que só cresce), D-038 e D-039 (Calda; app instalado), D-035 a D-037 (intel, execução por subagentes, fábrica local-first) e D-027 a D-034 em [DECISIONS.md](DECISIONS.md): fila como fonte da verdade (OpenBot executa e agenda), 3 níveis de autonomia, canal humano, caminhos protegidos, Em revisão e Pausada, rotinas idempotentes, Orchestrator abre workflows, eventos de pagamento fora do cofre.

## Testes executados (2026-12-13)

| Teste | Resultado |
|---|---|
| `npm run check` | passou (lint, tipos, build, testes); 258/258 em 2026-12-13 |
| `npm run e2e:calda` (Edge sem janela) | 14/14 passos: fluxo completo, backup e restauração, licença adulterada e válida, offline, cancelamento, endereço malformado, desktop |
| axe-core 4.14.1 na Calda (dentro do E2E) | 0 violações WCAG 2.2 AA em 25 verificações (11 telas em claro e escuro, onboarding, termos e privacidade) |
| Auditor independente | aprovado com ressalvas, 0 críticos, 0 altos ([docs/etapa07/auditoria.json](docs/etapa07/auditoria.json)) |
| Validador do cofre | nenhum erro, 1 aviso antigo |
| Teste integrado real (executor Claude Code) | 12 de 17 etapas + 1 revisão; parou no teto diário (US$ 5,07) |
| Falha e recuperação (interrupção, falha de agente, dependência, duplicidade, gasto e publicação não autorizados, limite, memória) | cobertos por testes automatizados |
| OpenBot real | não executado: app fechado |
| AI Brain pessoal | nenhum arquivo alterado |

## Próximos passos

1. Etapa 08 (na fila, em execução).
2. Decisões do Luis (pendência 0), deixadas para o fim a pedido dele.
3. Fechar o teste integrado da Etapa 05 (pendência 1).
