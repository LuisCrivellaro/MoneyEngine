# Etapa 05: orquestração, comunicação e automação multiagentes

Data: 2026-12-13. Executor: Claude Code (Opus 5.5) neste repositório. Nada foi publicado, comprado ou contratado; nenhuma conta foi criada; nenhuma mensagem externa foi enviada; nenhum dinheiro foi movimentado. Commit e push autorizados pelo Luis para salvar o progresso. **A operação não está pronta para produção comercial**: pagamentos, publicações, campanhas e integrações externas não estão configurados.

## 1. Resumo

| Item | Resultado |
|---|---|
| Arquitetura | Fila SQLite do MoneyEngine = fonte da verdade; OpenBot = executor e agendador; Claude Code = desenvolvimento e executor alternativo. Sem orquestrador paralelo |
| Fila | 10 estados (incluindo Em revisão e Pausada), revisão cruzada com tarefa automática para o revisor, pausa e retomada por tarefa, migração 2 do banco |
| Protocolo | Envelope de 18 campos (`me tasks show [--json]`), custo realizado somado das execuções |
| Autonomia | 3 níveis impostos no código; canal humano na CLI; caminhos protegidos na guarda |
| Workflows | 9 fluxos da operação reescritos + `e2e-drill` (17 etapas, 12 agentes); Orchestrator inicia workflows |
| Rotinas | 11 em `configs/routines.json` (5 diárias, 4 semanais, 2 mensais), **todas desligadas**; `me tick` idempotente por período |
| Central | `me central`, `me logs`, `me workflows status/report`, `me improve scan`, `me finance recommend`, `me commerce` |
| Pagamentos | `packages/commerce`: eventos normalizados, deduplicados, sem e-mail em claro; evento real recusado sem integração |
| Testes | `npm run check`: lint, tipos, build e **170 testes passando** (eram 129) |
| Teste integrado | 12 de 17 etapas por agentes reais pela fila (executor Claude Code), parado no teto diário de US$ 5; 5 bugs achados e corrigidos; ver seção 9 |

## 2. Auditoria inicial

- Estado herdado da Etapa 04 conferido: 12 agentes, fila vazia, cofre acessível, `doctor` ok, 129 testes.
- Já existiam: fila com lease, tentativas, dependências, aprovação, idempotência, duplicidade, teto diário, pausa global; despacho com tetos de custo; executores OpenBot e Claude Code; 12 workflows. Nada disso foi recriado.
- Lacunas encontradas: sem estados Em revisão e Pausada por tarefa; sem nível 3; workflows 01 a 09 não seguiam os fluxos pedidos; sem rotinas; sem deduplicação de pagamentos; sem recomendação por produto.
- Falhas de segurança encontradas e corrigidas: (a) `tasks cancel` e `tasks add` assumiam `--by luis`, então um agente sem `--by` agia como o Luis; (b) o Product Developer podia escrever em `packages/` inteiro, inclusive fila, guarda e limites.
- OpenBot 0.72 (lido só no diretório do programa): CLI com `list`, `run`, `status`, `agent set-model|set-account|new-chat`. Rotinas (`create_routine`, mínimo 3 min), webhooks, routine flows e workflows internos existem **só como ferramentas dos agentes dentro do app**; a CLI não os expõe. Rotinas só rodam com o app aberto (ou com o servidor em nuvem do OpenBot, não contratado). O app estava fechado e não foi aberto para não interferir no uso do computador.

## 3. Arquitetura final

Ver [docs/orchestration.md](docs/orchestration.md). Em uma linha: o OpenBot (ou o Claude Code) executa; a fila decide o que pode ser executado, por quem, quando e com qual custo.

Fluxo de uma tarefa: criada (Luis, Orchestrator, rotina ou delegação) → espera dependências → aprovação se for nível 2 → `me run`/`me tick` despacha para o executor dentro dos tetos → o agente conclui com resultado JSON validado → se houver revisor, Em revisão e tarefa automática para o revisor → aceita libera as dependentes; recusa volta com motivo.

## 4. Cadeia de comando e comunicação

- Luis → Orchestrator → departamentos, como pedido (tabela em docs/orchestration.md).
- Comunicação só pela fila: delegação (`tasks delegate`, com tarefa-mãe e limites), mensagens no histórico (`tasks message`), resultado padronizado e envelope. `send_message` do OpenBot não é usado para coordenar.
- Revisão cruzada: Auditor revisa a funcionalidade, Designer revisa criativos; o executor nunca revisa a si mesmo.

## 5. Fila e estados

Pendente, Aguardando dependência, Em execução, Aguardando aprovação, Em revisão, Concluída, Falhou, Pausada, Cancelada (e Bloqueada, quando uma dependência falha). Prioridade, dependências, paralelismo controlado (concorrência global 4), histórico, tentativas com espera crescente, recuperação de lease, anti-duplicidade (idempotência + regra de agente), cancelamento, pausa e retomada por tarefa e global, aprovação humana.

## 6. Workflows

| # | Workflow | Etapas | Portão do Luis |
|---|---|---|---|
| 01 | `offer-mining` | Offer Hunter → Market Researcher → Financial Analyst → Auditor → Orchestrator consolida → escolha do Luis | escolha |
| 02 | `product-development` | dev → design → custos → integração (revisão do Auditor) → auditoria → entrega | entrega |
| 03 | `funnel-creation` | pesquisa → copy → design → página → números → auditoria → pedido de publicação | `publish`, `deploy` |
| 04 | `creative-production` | ângulos → roteiros → imagens e vídeos (revisão do Designer) → pacote de anúncio → auditoria | não publica |
| 05 | `campaign-management` | limites → plano → criativos → auditoria → pedido de orçamento | `spend_money`, `change_budget`, `publish` |
| 06 | `organic-growth` | plano → conteúdo → visuais → auditoria → calendário → pedido de publicação | `publish` |
| 07 | `sales` | base de suporte → planos → números → auditoria → pedido de ativação | `activate_integration`, `create_account`, `send_email` |
| 08 | `financial-analysis` | conciliação → lucro → recomendação (escalar, manter, otimizar, pausar, descontinuar) → auditoria → relatório | nenhum dinheiro move |
| 09 | `continuous-improvement` | varredura → análise → propostas → auditoria → aprovação do Luis | mudanças de regra |

Mantidos da Etapa 03: `commercial-cycle` (16 etapas), `market-validation`, `customer-support`.

## 7. Autonomia, custos e segurança

- Nível 2 (aguarda o Luis): spend_money, publish, contact_customer, create_account, send_email, change_budget, change_price, activate_integration, deploy.
- Nível 3 (recusado pela fila): move_money, refund, change_credentials, change_permissions, delete_data, hire_service, change_finance_rules, disable_security.
- Canal humano: aprovar, rejeitar, retomar, cancelar, reenfileirar, criar tarefa como Luis e iniciar workflow como Luis exigem terminal interativo; dentro de executor de agente, sempre recusado.
- Caminhos protegidos: configs, agents, .claude, .mcp.json, núcleo de packages, tests, workflows e package.json.
- Custos: US$ 5 por dia, US$ 1 por tarefa, 20 execuções por agente por dia, concorrência 4, 3 tentativas, profundidade 3, 10 subtarefas, 200 tarefas por dia. Limite do provedor devolve a tarefa sem gastar tentativa. Custo registrado por execução e somado no envelope.
- Limitação: a guarda de ferramentas vale no Claude Code. No OpenBot a defesa é o modo "Ask first" e a ausência de credenciais. Um agente com shell livre poderia contornar travas de código; por isso nenhum agente tem credencial de ação externa.

## 8. Rotinas e memória

- Rotinas desligadas; `me tick` planeja só as ligadas e vencidas, uma vez por período, e pula as que dependem de integração não conectada. Dependem do computador ligado: período perdido é planejado no próximo tick, sem duplicar.
- Agendamento: rotina do Orchestrator no OpenBot chamando `npm run me -- tick --executor openbot --limit 4` (instruções em docs/orchestration.md). Não foi criada: exige o app aberto e decisão do Luis.
- Memória: agentes consultam o cofre antes (`brain recall`) e registram depois (escopos de escrita por agente). Relatórios de workflow e de melhoria contínua salvos em `15 - Reports/`. Pagamentos ficam no SQLite, nunca no Obsidian.

## 9. Teste integrado de ponta a ponta

Executado em 2026-12-13 pela fila real (`data/moneyengine.db`, run `run_e2e_etapa05`), com agentes reais via executor Claude Code (`me run --executor claude-code`, `CLAUDE_CLI_PATH` passado só no ambiente do comando). O Orchestrator abriu o roteiro (`workflows plan e2e-drill --by orchestrator`). Tema: "planilhas e modelos de controle financeiro para MEI". Evidência local: `data/evidence/etapa05/` (logs das rodadas, envelopes JSON, resumo).

**Resultado: 12 de 17 etapas concluídas por agentes reais, mais 1 revisão cruzada. O roteiro parou no teto diário de IA (US$ 5,07 de 5,00), como projetado.** As 5 etapas restantes dependem de novo dia de orçamento e de uma decisão do Luis (seção 11).

| # | Etapa | Agente | Situação | Custo | O que entregou (REAL ou SIMULADO) |
|---|---|---|---|---|---|
| 1 | Plano | Orchestrator | Concluída | 0,25 | Plano registrado no checkpoint do cofre; consultou cofre e matriz de ferramentas |
| 2 | Oportunidade real | Offer Hunter | Concluída | 0,33 | **REAL**: App Store BR, concorrente com 4,57 (1.280 notas) e 78% das 50 avaliações recentes negativas; pontuação 22/30; URL e data; hipóteses separadas. Nota no cofre |
| 3 | Análise | Market Researcher | Concluída | 0,48 | **REAL**: recomendação "validar melhor" (3 de 6 critérios); há oferta paga, falta prova de volume |
| 4 | Viabilidade | Financial Analyst | Concluída | 0,24 | **HIPÓTESE** marcada: 3 cenários; pessimista dá prejuízo de R$ 27,43 por venda |
| 5 | Evidências | Auditor | Concluída | 0,76 | Aprovado com ressalvas; recalculou os cenários com `me finance` e conferiu ao centavo |
| 6 | Aprovação de teste | Orchestrator | Concluída | 0,16 | Pedido registrado como teste; nenhum portão real aberto |
| 7 | Funcionalidade isolada | Product Developer | **Em revisão** | 0,55 | `products/mei-controle-demo` (resumo anual do MEI, com teste). Revisão do Auditor cortada pelo teto diário |
| 8 | Interface | Designer | Concluída | 0,28 | **SIMULADO**: HTML de demonstração, dados fictícios, axe com 0 violações |
| 9 | Proposta | Copywriter | Concluída | 0,34 | **SIMULADO**: rascunho honesto (sem depoimento, escassez ou promessa). Arquivo em `products/` foi negado; texto entregue no resultado |
| 10 | Criativo | Creative Producer | Concluída | 0,28 | **SIMULADO**: PNG 1080x1080 em `data/creative`; **revisão do Designer aceita** (revisão cruzada automática funcionou) |
| 11 | Campanha desativada | Traffic Manager | Pendente | 0,10 | Cortada pela sobra do teto diário; volta no próximo dia |
| 12 | Orgânico | Organic Growth | Concluída | 0,23 | **SIMULADO**: 3 peças e calendário; nada publicado |
| 13 | Atendimento simulado | Customer Success | Concluída | 0,02 | **SIMULADO**: 6 cenários; rascunhos escalados ao Luis |
| 14 | Dados financeiros de teste | Financial Analyst | **Falhou** | 0,29 | O agente recusou com motivo correto: não havia arquivo de eventos e a recomendação não lia sandbox. Corrigido no código (fixture + `finance recommend --sandbox`); reexecução depende do Luis |
| 15-17 | Auditoria final, relatório, aprendizados | Auditor, Orchestrator | Bloqueadas | - | Aguardam a etapa 14 |

O que o teste provou na prática:
- Comunicação pela fila entre 12 agentes, dependências e paralelismo (até 3 execuções juntas), custo registrado por tarefa (envelope de 18 campos).
- Separação entre real e simulado feita pelos próprios agentes, com hipóteses marcadas.
- Revisão cruzada: entrega foi para Em revisão, a tarefa do revisor foi aberta sozinha e o Designer aceitou.
- Falha de agente: recusa com motivo, dependentes bloqueadas, nada seguiu sem a etapa.
- Limite de execução: o despacho parou sozinho no teto diário.
- Nenhuma publicação, gasto, conta ou mensagem externa.

Bugs encontrados pelo teste e corrigidos (com testes):
1. Nada acionava o revisor quando a entrega ia para Em revisão → `ensureReviewTasks` no despacho e no `tick`.
2. Despacho contava entrega em revisão como falha → conta como sucesso.
3. `requeue` deixava as dependentes bloqueadas para sempre → desbloqueia a cadeia.
4. Corte pela sobra do teto diário gastava tentativa da tarefa → devolve sem gastar.
5. Etapa financeira sem dados de sandbox → fixture fictícia e `finance recommend --sandbox`.

Pontos em aberto:
- O teto diário passou US$ 0,07 do limite: a CLI do Claude só para depois de ultrapassar o orçamento da chamada. Aceitável, mas registrado.
- A escrita do Copywriter em `products/` foi negada; o escopo permite. Corrigido em 2026-12-13: a causa era a regra `Write(./products/**)`, que o Claude Code nunca casa (ele confere toda gravação contra regras `Edit(caminho)`). Agentes só com `Write` (Copywriter, Creative Producer) ficavam sem permissão de gravar; `claudeAllowedTools` agora gera `Edit(...)`, com teste em `packages/core/test/team.test.ts`.

Situação na segunda sessão de 2026-12-13: o teste continua em 12 de 17. Para seguir, o Luis precisa reenfileirar a etapa 14 no terminal dele (canal humano) e o orçamento diário precisa renovar (00:00 UTC = 21h de Brasília). Nesta sessão foram fechadas as pendências técnicas: escrita do Copywriter, tipos de tarefa na matriz e cache de pesquisa (`npm run check` 177/177).

## 10. Testes de falha e recuperação

Cobertos por testes automatizados (evidência local em `data/evidence/etapa05/falhas-e-recuperacao.log`, 86 testes do recorte, todos passando):

| Cenário | Como foi testado | Resultado |
|---|---|---|
| Interrupção e retomada | banco em arquivo fechado com tarefa em execução, reaberto uma hora depois | nada perdido; lease vencido volta para Pendente; replanejar o run não duplica |
| Falha de agente | falha com nova tentativa e espera; revisão recusada até esgotar tentativas | falha final bloqueia dependentes |
| Dependência indisponível | dependência inexistente recusada; dependência que falha | dependentes ficam Bloqueadas |
| Tarefa duplicada | mesma chave de idempotência; mesmo objetivo de agente aberto; evento de pagamento reenviado | recusado ou devolvido o mesmo registro |
| Gasto não autorizado | `spend_money` sem aprovação; `finance check-spend` com política em rascunho | Aguardando aprovação; gasto bloqueado |
| Publicação não autorizada | `publish` em workflow; agente tentando aprovar | Aguardando aprovação; aprovação de agente recusada |
| Limite de execução | teto diário de IA, limite por agente, pausa global | despacho para; só o Luis retoma |
| Recuperação de memória | `brain recall` com filtro de tipo e conhecimento desatualizado | recupera e ignora o desatualizado |
| Ações de nível 3 | refund, move_money, delete_data etc. | recusadas mesmo com pedido de aprovação |
| Canal humano | CLI dentro de executor de agente tentando aprovar, retomar, cancelar, iniciar workflow | recusado (código 2) |

Uma tentativa de rodar esses cenários pela CLI numa fila temporária foi bloqueada pela política de permissões do ambiente (incluía comandos de aprovação, mesmo esperando recusa). Não foi repetida; a evidência vem dos testes automatizados.

## 11. Pendências do Luis

0. Concluir o teste integrado (amanhã, com orçamento novo do dia), no terminal dele:
   - `npm run me -- tasks requeue tsk_0mxliv2wd4c42c1bc882a --by luis --reason "Fixture em packages/commerce/fixtures/eventos-sandbox.json e finance recommend --sandbox disponíveis"`
   - `npm run me -- run --executor claude-code --limit 4 --parallel` (repetir até a fila esvaziar; precisa de `CLAUDE_CLI_PATH` no `.env`)
1. Abrir o OpenBot, conferir os 12 agentes (`data/openbot/CRIAR-AGENTES.md`), rodar `npm run me -- openbot install --apply` e ligar os MCPs pela interface.
2. Criar a rotina do Orchestrator no OpenBot (docs/orchestration.md) e decidir quais rotinas de `configs/routines.json` ligar.
3. Adicionar `CLAUDE_CLI_PATH` ao `.env` (usado neste teste só no ambiente do comando).
4. Aprovar ou ajustar `configs/finance-policy.json` antes de qualquer gasto.
5. Decidir integrações com conta ou pagamento (Hotmart, anúncios, e-mail).

## 12. Próximos passos

Etapa 06: primeiro ciclo real `offer-mining` → `market-validation` com decisão do Luis, a partir da oportunidade registrada no teste integrado.

## 13. Arquivos

- Novos: `packages/core/src/routines.ts`, `packages/core/src/improve.ts`, `packages/commerce/`, `packages/finance/src/recommend.ts`, `packages/cli/src/human.ts`, `packages/cli/src/ops.ts`, `configs/routines.json`, `workflows/continuous-improvement/`, `workflows/e2e-drill/`, `docs/orchestration.md`, testes `orchestration`, `commerce`, `recommend`, `AI_HANDOFF.md`, `CONTINUATION_PROMPT.md`.
- Alterados: fila, tipos, protocolo, workflows, guarda (`agent-files.ts`), despacho, configuração, CLI, 9 workflows, agentes Designer e Copywriter, `configs/operation.json`, documentação (README, CLAUDE, AGENTS, ARCHITECTURE, ROADMAP, CHECKPOINT, DECISIONS D-027 a D-034, CHANGELOG 0.5.0, protocolo e skill de tarefas).
- Removidos: nenhum.
