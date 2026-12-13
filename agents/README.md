# Agentes

Fonte única de cada agente: `agents/<id>/agent.json` (definição) + `agents/<id>/prompt.md` (system prompt específico). Validação em `packages/core/src/agents.ts`.

Gerados a partir dela (não edite à mão):

| Arquivo | Comando | Uso |
|---|---|---|
| `.claude/agents/<id>.md` | `npm run me -- agents sync` (o teste falha se estiver desatualizado) | subagente nativo do Claude Code |
| `data/openbot/<id>/AGENTS.md` + skills | `npm run me -- openbot setup` | instruções do agente no OpenBot |

## Campos do `agent.json`

| Campo | Conteúdo |
|---|---|
| `id`, `name`, `role`, `status` | Identificação e cargo |
| `objective` | Missão |
| `competencies`, `responsibilities` | Competências e responsabilidades |
| `inputs`, `outputs` | Entradas e saídas padronizadas |
| `tools` | Ferramentas atuais e futuras (descrição) |
| `dependencies` | Agentes dos quais depende |
| `permissions` | `vaultWrite`, `repoWrite`, `taskTypes` (cada tipo tem um só dono), `canDelegateTo`, `maxConcurrentTasks`, `humanApprovalRequiredFor` (sempre com `spend_money`) |
| `limitations`, `completionCriteria` | O que não faz; quando terminou |
| `communication` | De quem recebe, para quem envia, protocolo |
| `memoryRules` | Uso do MoneyEngine Brain |
| `kpis` | Indicadores (metas `null` até haver dados) |
| `skills` | Skills do projeto pré-carregadas |
| `qualityCriteria`, `errorHandling`, `approvalRules` | Qualidade, tratamento de erros, aprovação humana |
| `runtime` | `model` (haiku/sonnet/opus), `effort`, `maxTurns`, `tools` do Claude Code, prefixos `bash` liberados, `openbotName` |

## A equipe

| Agente | Cargo | Modelo |
|---|---|---|
| orchestrator | Diretor de Operações | sonnet |
| offer-hunter | Especialista em Mineração de Ofertas | sonnet |
| market-researcher | Especialista em Inteligência e Validação Comercial | sonnet |
| product-developer | Engenheiro de Produtos Digitais | opus |
| designer | Diretor de Design e Experiência do Usuário | sonnet |
| copywriter | Especialista em Comunicação Comercial e Conversão | sonnet |
| creative-producer | Especialista em Produção de Criativos | sonnet |
| traffic-manager | Gestor de Aquisição Paga | sonnet |
| organic-growth | Especialista em Crescimento Orgânico | sonnet |
| customer-success | Especialista em Atendimento e Retenção | haiku |
| financial-analyst | Diretor Financeiro | sonnet |
| auditor | Diretor de Qualidade, Segurança e Conformidade | opus |

Opus só onde erro custa caro (código e auditoria); Haiku no atendimento, que é repetitivo e baseado em respostas registradas.

## Guarda

Cada subagente tem um hook `PreToolUse` (`packages/cli/src/guard.ts`) que nega Bash fora dos prefixos liberados, encadeamento de comandos, comandos reservados ao Luis (aprovar, retomar, reenfileirar, git que altera histórico, instalar ou publicar pacotes) e escrita fora de `repoWrite`. No modo headless, as mesmas regras viram `--allowedTools` com `--permission-prompts none`.

## Usar

- No Claude Code: "use o subagente offer-hunter para ..." ou `@agent-offer-hunter` (subagentes novos aparecem depois de reiniciar a sessão ou em `/agents`).
- Pela fila: `npm run me -- tasks add ...` e `npm run me -- run --executor openbot|claude-code`.
- Ângulos de anúncio: `agents/creative-producer/angle-library.json` (100 ângulos, 10 categorias).
