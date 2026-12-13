# Etapa 03: construção da equipe de agentes

Data: 2026-12-13. Executada pelo Claude Code (Opus) em modo autônomo, sem gastos, contas, publicações, commits ou pushes.

**Resumo honesto:** a equipe de 12 agentes está definida, gerada, protegida e testada com dados de teste, e o OpenBot está preparado para ser o executor principal. **A equipe ainda não está operacional:** nenhum agente executou trabalho real. Faltam dois passos que não dependem de código: criar os agentes no app do OpenBot (a API dele não cria agentes) e rodar o executor fora do limite de uso da conta (o teste real do Claude Code bateu no limite de 5 horas).

## 1. Agentes criados

| Agente | Cargo | Modelo / esforço | Tipos de tarefa | Delega para |
|---|---|---|---|---|
| orchestrator | Diretor de Operações | sonnet / medium | ops.plan, ops.triage, ops.report, ops.recommend, ops.approval_request | todos os 11 |
| offer-hunter | Especialista em Mineração de Ofertas | sonnet / medium | offer.mine, offer.triage | definido em `agent.json` |
| market-researcher | Especialista em Inteligência e Validação Comercial | sonnet / high | market.research, offer.validate, competitor.analyze, market.pricing | idem |
| product-developer | Engenheiro de Produtos Digitais | opus / high | product.build, product.component, product.maintain, product.integration | idem |
| designer | Diretor de Design e Experiência do Usuário | sonnet / medium | design.ui, design.brand, design.sales_page, design.dashboard | idem |
| copywriter | Especialista em Comunicação Comercial e Conversão | sonnet / medium | copy.sales_page, copy.email, copy.ad, copy.vsl, copy.ab_test | idem |
| creative-producer | Especialista em Produção de Criativos | sonnet / medium | creative.image, creative.video, creative.script, creative.library | idem |
| traffic-manager | Gestor de Aquisição Paga | sonnet / high | ads.plan, ads.analyze, ads.propose_budget, ads.max_cac | idem |
| organic-growth | Especialista em Crescimento Orgânico | sonnet / medium | organic.plan, organic.content, organic.seo, organic.calendar | idem |
| customer-success | Especialista em Atendimento e Retenção | haiku / low | support.answer_kb, support.feedback, support.recovery_plan, support.bug_report, support.refund_request | idem |
| financial-analyst | Diretor Financeiro | sonnet / high | finance.report, finance.profitability, finance.budget_check, finance.reconcile, finance.viability | idem |
| auditor | Diretor de Qualidade, Segurança e Conformidade | opus / high | audit.security, audit.compliance, audit.quality, audit.data, audit.delivery | idem |

Cada agente tem: nome, ID, cargo, missão, system prompt próprio, competências, responsabilidades, entradas, saídas padronizadas, ferramentas permitidas, permissões, limitações, skills, critérios de qualidade, KPIs, protocolo de comunicação, protocolo de consulta ao Obsidian, regras de aprovação humana, tratamento de erros e critérios de conclusão. Status: `configuring`.

## 2. Arquivos de configuração

| Arquivo | Conteúdo |
|---|---|
| `agents/<id>/agent.json` | definição (fonte única), ampliada com `role`, `competencies`, `skills`, `qualityCriteria`, `errorHandling`, `approvalRules`, `runtime` |
| `agents/<id>/prompt.md` | system prompt específico (método de trabalho) |
| `.claude/agents/<id>.md` | subagente do Claude Code, **gerado** por `me agents sync` |
| `.claude/skills/moneyengine-tasks/`, `moneyengine-compliance/` | skills novas do projeto |
| `configs/operation.json` | novo bloco `execution` (tetos de custo de IA) e `approval.emergencyPausers` |
| `configs/finance-policy.json` | política financeira em rascunho |
| `workflows/commercial-cycle/workflow.json` | ciclo comercial de 16 etapas |
| `agents/creative-producer/angle-library.json` | 100 ângulos de anúncio |
| `data/openbot/` (local, ignorado) | AGENTS.md e skills por agente + guia `CRIAR-AGENTES.md` |

## 3. Prompts

Doze prompts distintos (o teste exige que nenhum se repita e que cada um tenha pelo menos 400 caracteres e cite o próprio agente). Cada um traz método passo a passo do papel: funil 50 → 10 → 3 do Offer Hunter; critérios mínimos de validação e as quatro recomendações do Market Researcher; cálculo de CAC máximo antes de qualquer plano no Traffic Manager; formato de achado e status final do Auditor; e assim por diante. O arquivo gerado junta o prompt às seções comuns (permissões, KPIs, protocolos), sem duplicar regras à mão.

## 4. Arquitetura

```
Luis (CEO) ── aprova/rejeita, pausa/retoma ──┐
                                              ▼
agents/<id>/ (fonte única) ──sync──► .claude/agents (Claude Code) ──┐
            └──── openbot setup ──► AGENTS.md + skills (OpenBot) ───┤
                                                                     ▼
Fila do MoneyEngine (SQLite): tarefas, dependências, aprovações, limites, custo, histórico
            │  me run --executor openbot | claude-code  (dispatchOnce)
            ▼
OpenBot (executor principal, painel, rotinas)  |  Claude Code headless (alternativo)
            │  o agente conclui pela CLI: me tasks complete
            ▼
MoneyEngine Brain (Obsidian) via me brain (lock + escrita atômica)
```

Decisões D-014 a D-020 em [DECISIONS.md](DECISIONS.md). Agent Teams avaliado e não usado (experimental, custo por colega, indicado para 3 a 5); Agent SDK próprio não usado (duplicaria OpenBot e Claude Code). Uma só orquestração: a fila.

## 5. Ferramentas

| Ferramenta | Quem usa |
|---|---|
| Read, Grep, Glob | todos |
| Bash (só prefixos liberados) | todos; `npm run me -- ...` para todos, mais `npm`, `node`, git de leitura no Product Developer, `npm test`/`npm run` no Auditor |
| Edit/Write (só no escopo) | Product Developer, Designer; Write para Copywriter, Creative Producer, Organic Growth |
| WebSearch, WebFetch | Offer Hunter, Market Researcher, Traffic Manager, Organic Growth; WebFetch também em Product Developer, Designer e Auditor |
| Agent (delegação nativa) | ninguém: delegação só pela fila |

## 6. Permissões

- Hook `PreToolUse` por subagente (`packages/cli/src/guard.ts`): nega Bash fora dos prefixos, encadeamento (`&&`, `;`, `|`, `>`, `$(...)`), comandos do Luis (aprovar, rejeitar, retomar, reenfileirar, `--by luis`), git que altera histórico, instalar ou publicar pacotes, leitura de `.env`, envio de dados com curl e escrita fora de `repoWrite`. Erro interno nega.
- Headless: `--allowedTools` derivado da definição + `--permission-prompts none`. Nada de `bypassPermissions` ou equivalente (teste garante).
- Fila: só o Luis aprova, rejeita, retoma e reenfileira; Orchestrator e Auditor podem pausar em emergência.
- Cofre: áreas de escrita por agente (já existiam), sempre pela CLI.

## 7. Integração Obsidian

Protocolo completo em [docs/agent-protocol.md](docs/agent-protocol.md#protocolo-de-memória-moneyengine-brain): consulta antes de agir (`brain recall`/`search`), aprendizados, estratégias, decisões, pesquisas com validade, resultados, prevenção de duplicidade, recuperação de contexto, transferência (handoff), compartilhamento e escrita simultânea segura (lock + atômica + hash). Nunca o cofre inteiro; nunca segredos. Os 12 perfis em `01 - Agents/` foram atualizados para `em-configuracao`, com seção técnica apontando para a fonte no repositório.

## 8. Protocolos

Mensagem padrão com os 14 campos pedidos (ID, origem, destino, produto, objetivo, contexto, evidências, arquivos, restrições, resultado esperado, critérios, status, bloqueios, próxima ação), mapeados para a fila e para os comandos `tasks delegate`, `tasks message`, `tasks complete`, `tasks fail`, `tasks next --claim`. Resultado padronizado obrigatório. Regras: dependências claras, sem duplicidade, sem ciclo (profundidade 3, 10 subtarefas, 200 por dia, `parentId` obrigatório), paralelo só independente, limites de tentativas, tempo e custo.

## 9. Workflows

`commercial-cycle` segue os 16 passos pedidos: Offer Hunter → Market Researcher → Financial Analyst (viabilidade) → Orchestrator consolida → **Luis aprova o produto** → Product Developer e Designer (em paralelo) → Copywriter → Creative Producer → Traffic Manager e Organic Growth (em paralelo) → Auditor → **Luis autoriza publicação e gasto** → Customer Success → Financial Analyst (resultados) → Orchestrator (melhorias e escala). Os pedidos de aprovação só aparecem quando as dependências terminam. Os 10 workflows por fase da Etapa 02 continuam. Vários produtos usam a mesma equipe: cada execução leva `--product` e `--param`, sem time duplicado.

## 10. Testes

| Teste pedido | Como foi feito | Resultado |
|---|---|---|
| Carregamento dos 12 agentes | `AgentRegistry.load`, `me agents list`, `me agents sync --check` | passou |
| Invocação individual | real: `me run --executor claude-code --agent customer-success` | **bloqueada**: conta no limite de uso de 5 horas (resposta real recebida e tratada) |
| Delegação | `tasks delegate` com permissão, sem permissão e duplicada | passou |
| Comunicação entre agentes | `tasks message`, histórico, resultado padronizado | passou |
| Leitura e escrita na memória | notas criadas no cofre de teste e no ciclo E2E; cofre real atualizado pela API com lock | passou |
| Recuperação de contexto | `tasks show` com histórico; `brain context` | passou |
| Permissões | guarda: 12 agentes negam aprovar/retomar; encadeamento, git push, npm install, `.env` e escrita fora do escopo negados | passou |
| Falhas | agente sem resultado registrado → nova tentativa; "aguardando pessoa" → falha sem nova tentativa; limite de uso → devolvida sem gastar tentativa | passou (último também com o Claude Code real) |
| Duplicidade | delegação repetida recusada; workflow idempotente | passou |
| Limites de gasto | política em rascunho bloqueia; diário, mensal, prejuízo, CAC, reserva e caixa desconhecido bloqueiam; teto de IA por dia e por agente interrompe o despacho | passou |
| Checkpoints | relatório salvo no cofre (`report --save`), checkpoint do cofre | passou |
| Restrição a outros projetos | guarda nega escrita fora do repositório; OpenBot ignora agentes de outros projetos; AI Brain sem nenhum arquivo alterado | passou |
| Workflow de ponta a ponta | `commercial-cycle` pela CLI com dados marcados TESTE: 16 etapas, ordem correta, 2 portões do Luis, agente impedido de aprovar, nota criada | passou (**simulado**: o teste faz o papel dos agentes; nenhum executor real) |
| Suíte completa | `npm run check` | ver seção 11 |

## 11. Resultados

- `npm run check`: lint, typecheck, **101 testes em 34 suítes, 0 falhas** (eram 62 na Etapa 02), build e execução do build (`0.3.0`).
- Cofre: `me-brain.mjs validar` sem erros.
- OpenBot real: app fechado (`openbot status` → indisponível, código 5). Setup gerado (49 arquivos em `data/openbot/`).
- Claude Code real: chamada feita, saída JSON interpretada, limite de uso detectado e tarefa devolvida sem gastar tentativa. Custo informado: US$ 0.

## 12. Problemas

1. A API do OpenBot não cria agentes.
2. A conta do Claude estava no limite de 5 horas durante o teste real.
3. A primeira versão do despacho gastava uma tentativa a cada recusa por limite de uso.
4. Um script de edição corrompeu `agent-files.ts` (substituição com `$` e crase).
5. A regra gerada para Bash perdia o espaço (`Bash(npm run me --*)`).
6. O pedido de aprovação aparecia antes das dependências terminarem (Luis decidiria sem o resultado).
7. Testes antigos de fila conflitaram com a prevenção de duplicidade e com a pausa de emergência.
8. O cofre de teste não tinha o template de relatório diário.

## 13. Correções

1. Setup em dois passos: `me openbot setup` gera tudo; o Luis cria no app; `me openbot install --apply` instala (sem sobrescrever instruções feitas à mão).
2. e 3. Novo status `rate_limited` e `TaskQueue.release`: tarefa volta à fila em 1 hora sem gastar tentativa e o ciclo para; confirmado com a resposta real.
4. Linha restaurada; scripts passaram a usar `split().join()` (registrado no cofre como erro resolvido).
5. Regra corrigida para `Bash(npm run me -- *)`, com teste.
6. Aprovação agora fica `pending` até as dependências terminarem e então vira `awaiting_approval`.
7. Testes ajustados ao novo comportamento (títulos distintos; agente sem permissão de pausa).
8. Template adicionado ao cofre de teste.

## 14. Limitações

- Nenhuma execução real de agente comprovada ainda.
- O OpenBot não informa custo por execução: aparece como "não informado".
- `--max-turns` não aparece na ajuda do Claude Code 2.1.345; o limite de turnos vem do `maxTurns` do subagente e o teto de custo (`--max-budget-usd`) é a trava principal.
- Subagentes novos só aparecem numa sessão nova do Claude Code (ou via `/agents`).
- Hooks de subagente rodam só em pasta confiável; no modo headless a proteção é `--allowedTools` + `--permission-prompts none`.
- Ferramentas de pesquisa e criação são as nativas (WebSearch, WebFetch); as especializadas ficam para a Etapa 04.

## 15. Dependências

Node 24, Claude Code 2.1.345 (para execução headless), OpenBot 0.72 aberto com "Local scripts" ligado por agente (para execução pelo OpenBot), MoneyEngine Brain acessível. Nenhuma dependência nova de produção ou de desenvolvimento.

## 16. Matriz de Skills/MCPs

Completa em [docs/skills-mcp-matrix.md](docs/skills-mcp-matrix.md). Resumo da prioridade alta para a Etapa 04: rotina diária do Orchestrator no OpenBot; uma ferramenta de busca/raspagem com plano gratuito para o Offer Hunter; skill de frontend e biblioteca de componentes para o Designer; um gerador de imagem com plano gratuito para o Creative Producer; Cloudflare/Supabase quando houver produto aprovado. Nada instalado nesta etapa.

## 17. Pendências (do Luis)

1. Revisar as Etapas 02 e 03 e autorizar commit/push.
2. Abrir o OpenBot, criar os 12 agentes conforme `data/openbot/CRIAR-AGENTES.md` (modo "Ask first", "Local scripts" ligado) e rodar `npm run me -- openbot install --apply`.
3. Escolher a conta de provedor de cada agente no OpenBot, conferindo se os termos permitem uso por aplicativo de terceiros.
4. Adicionar `CLAUDE_CLI_PATH` ao `.env` para usar o executor Claude Code.
5. Aprovar ou ajustar a política financeira antes de qualquer gasto.
6. Decidir backup do cofre fora do disco (vem da Etapa 01).

## 18. Próximas etapas

1. Primeira execução real de um agente simples (Customer Success) pelo OpenBot e pelo Claude Code.
2. Etapa 04: ferramentas de prioridade alta da matriz e rotina diária do Orchestrator.
3. Primeiro ciclo real: `offer-mining` → `market-validation`, com decisão do Luis registrada.
