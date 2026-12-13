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
| Testes | `npm run check`: lint, tipos, build e 166 testes passando (eram 129) |
| Teste integrado | executado por agentes reais pela fila (executor Claude Code); ver seção 9 |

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

RESULTADO_E2E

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
