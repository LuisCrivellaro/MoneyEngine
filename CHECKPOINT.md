# CHECKPOINT

Primeira coisa a ler para retomar o trabalho técnico. O estado operacional fica no cofre (`00 - Command Center/CHECKPOINT.md`).

## Objetivo atual

Equipe de 12 agentes equipada (Etapa 04) e pronta para o primeiro ciclo real `offer-mining` → `market-validation`.

## Etapa atual

**Etapa 04: ferramentas, skills e MCPs. Concluída em 2026-12-13, com pendências do Luis.** Etapas 02 e 03 estão no commit `82a1be4` (sem push). Nada da Etapa 04 foi commitado.

## Concluídas

- Etapa 01: MoneyEngine Brain.
- Etapa 02: fundação e arquitetura ([ETAPA_02_REPORT.md](ETAPA_02_REPORT.md)).
- Etapa 03: equipe de 12 agentes ([ETAPA_03_REPORT.md](ETAPA_03_REPORT.md)).
- Etapa 04 ([ETAPA_04_REPORT.md](ETAPA_04_REPORT.md)):
  - 11 skills próprias e 32 de terceiros com origem e licença;
  - MCPs Playwright e Context7;
  - `me research/browse/creative/audit/tools` e `finance unit/ads/utm`;
  - catálogo `configs/tools.json` (55 ferramentas) e matriz publicada no cofre;
  - 12 testes práticos com os agentes reais e 7 defeitos corrigidos.

## Em andamento

Nada.

## Pendências

- Luis: revisar a Etapa 04 e autorizar commit/push.
- Luis: abrir o OpenBot e conferir os 12 agentes (em 2026-12-13 apareciam 6), depois `npm run me -- openbot setup` e `openbot install --apply`. Ligar no app os MCPs Context7 (catálogo) e Playwright (STDIO), conforme `data/openbot/CRIAR-AGENTES.md`.
- Luis: `CLAUDE_CLI_PATH` no `.env` para o executor Claude Code.
- Luis: aprovar ou ajustar `configs/finance-policy.json` antes de qualquer gasto.
- Luis: decidir sobre as ferramentas que dependem de conta ou pagamento (`npm run me -- tools list`) e sobre o Gitleaks (instalação global).
- Primeira execução real pela fila (OpenBot ou `me run --executor claude-code`): ainda não comprovada.
- Melhoria: mostrar os tipos de tarefa por agente na matriz de capacidades (achado do Orchestrator).

## Bloqueios

- OpenBot fechado no fim da sessão; agentes do app não verificados.

## Decisões recentes

D-021 a D-026 em [DECISIONS.md](DECISIONS.md):

- ferramentas locais como devDependencies exatas;
- skills de terceiros copiadas com commit fixo e regras do MoneyEngine acima delas;
- skill de papel pré-carregada e biblioteca sob demanda;
- MCP só para quem navega ou consulta documentação; no OpenBot, configurado pela interface;
- catálogo com evidência obrigatória;
- pasta de rascunho `data/creative` para Designer e Creative Producer.

## Testes executados (2026-12-13)

| Teste | Resultado |
|---|---|
| `npm run check` | passou: 129/129, lint, tipos e build |
| MCP Playwright (handshake + `browser_navigate`) e Context7 (`resolve-library-id`) | passaram |
| `me browse`, `research hn/appstore/reviews`, `creative render/narrate/video`, `audit a11y/deps/code`, `tools matrix/publish` | passaram (o feed de avaliações da Apple é intermitente) |
| 12 testes práticos (subagentes reais do Claude Code) | 12 concluídos; defeitos corrigidos ([relatório](ETAPA_04_REPORT.md)) |
| OpenBot real | não executado: app fechado |
| AI Brain pessoal | nenhum arquivo alterado |

## Próximos passos

1. Luis resolve as pendências acima.
2. Primeiro ciclo real: `offer-mining` com o Offer Hunter, partindo do teste da Etapa 04 (planilha de controle financeiro: 24/30, falta confirmar demanda em português), depois `market-validation`.
3. Rotina diária do Orchestrator no OpenBot (decisão do Luis).
