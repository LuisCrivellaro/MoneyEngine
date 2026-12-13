# AI_HANDOFF: continuidade do MoneyEngine

> Atualizado em 2026-12-13 (fim da terceira sessão, pausa pedida pelo Luis): Etapa 05 implementada (teste integrado 12/17, pendente do Luis); **Etapa 06 em andamento (~60%); Etapa 07 na fila** (ver seção 0, com a lista exata do que falta).
> Este arquivo é a fonte de continuidade para qualquer IA (Claude, ChatGPT, Codex). Leia-o inteiro antes de agir.
> Seção "Estado atual" e "Próximos passos" refletem o último ponto salvo; confira `git log -5` para ver o commit mais recente.

## 0. Fila de tarefas em execução (ler primeiro)

Atualizado em 2026-12-13, fim da sessão: **o Luis pediu para parar por hoje** e deixar tudo pronto para continuar. Ao retomar, siga a fila na ordem, de forma autônoma e contínua (regra do Luis): encerrar só quando tudo estiver concluído e testado, ou quando o consumo de créditos chegar a 90%. Sem acesso ao consumo, faça commits, pushes e atualizações periódicas deste arquivo (autorizados pelo Luis para isso). Não interromper para relatórios intermediários; pedir a intervenção dele só quando indispensável.

**Prompts originais, palavra por palavra:** [docs/prompts/ETAPA_06_PROMPT.md](docs/prompts/ETAPA_06_PROMPT.md) e [docs/prompts/FILA_E_ETAPA_07_PROMPT.md](docs/prompts/FILA_E_ETAPA_07_PROMPT.md). Eles valem acima dos resumos abaixo.

1. **Etapa 06: mineração real de ofertas e inteligência comercial** (EM ANDAMENTO, ~60%).
2. **Etapa 07: validação e desenvolvimento do primeiro produto digital** (NA FILA; começa sozinha ao fim da 06).

### 0.0 Estado exato da Etapa 06 e o que falta

**Pronto (no repositório):**
- `packages/intel` + `me intel score|dedupe|diff|review` + workflow `offer-intel` + rotina `offer-intel-weekly` (desligada) + rubrica 0-100 no Offer Hunter. Docs em [docs/intel.md](docs/intel.md); decisões D-035 e D-036.
- **Fase A:** 63 oportunidades reais em `docs/etapa06/fase-a/*.json`, consolidadas em `docs/etapa06/registro-fase-a.json`.
- **Fase B:** 20 candidatas consolidadas e 32 descartadas com motivo em `docs/etapa06/fase-b.json`; 10 escolhidas para a Fase C (b01-b10).
- **Premissas financeiras verificadas:** `docs/etapa06/premissas-financeiras.json` (Hotmart 9,9% + R$ 2,49 por venda na faixa de até 5 dígitos; Simples Anexo III 6% e Anexo V 15,5%; CDC art. 49).
- **Viabilidade técnica das 10** (Product Developer): `docs/etapa06/viabilidade-tecnica.json`. Tudo local-first, infra R$ 0 nos planos gratuitos, base da fábrica ~6 dias. Ordem técnica: b01, b07, b05, b02, b08, b04, b09, b10, b03, b06.
- **Fase C concluída para 4 das 10** em `docs/etapa06/fase-c/<id>.json`:
  - b04 documentos beleza/saúde: **63, investigar**. O link com assinatura já existe no myAnamnese v2 (R$ 34,90/mês).
  - b05 kit do prestador: **60, descartar como produto isolado** (mercado saturado, recibo grátis); serve como módulo do motor de documentos de b04.
  - b07 avaliação física: **56, investigar**. Há dor e pagamento, mas mercado saturado e preço de R$ 9,90/mês.
  - b10 reforma tributária: **46, descartar**. A calculadora oficial da Receita é grátis e cobre o Simples a partir de jan/2027.
- No cofre: validação e oferta MEI antigas encerradas (não priorizar/rejeitada), com o motivo.

**Falta, na ordem:**
1. **Refazer a Fase C das outras 6.** Os agentes foram parados quando o Luis encerrou a sessão; o trabalho parcial deles se perdeu. Rodar 3 Market Researchers com o mesmo pedido usado antes (cada um devolve um bloco JSON por oportunidade com: id, name, description, problem, audience, icp, markets, evidence[{url,kind,note,capturedAt}], competitors[{name,url,price,currency,period,capturedAt,weaknesses}], differentiators, mvpFeatures, externalDependencies, risks, internationalization, scoreParts, justifications, score, confidence, recommendation, openQuestions):
   - b01 precificação confeitaria/food + b02 precificação marketplaces. Pedir também para confirmar numa fonte oficial do Hotmart se só compradores podem avaliar; isso sustenta as marcações `compra_comprovada` de várias oportunidades.
   - b03 conversor de extratos PDF (há demanda paga no Brasil? quais bancos já exportam OFX?) + b08 kit de PDF no navegador.
   - b06 IR renda variável + b09 Carnê-Leão saúde.
   Os resultados chegam como mensagem do subagente; o JSON pode ser extraído do transcript em `~/.claude/projects/<projeto>/<sessão>/subagents/agent-<id>.jsonl` com um script, para não ter que copiar à mão.
2. Rodar `me intel score` com as 10 notas revisadas e aplicar o portão (finalista: nota ≥ 60, confiança diferente de baixa, 3 fontes independentes). Escolher os **3 finalistas** e gravar `docs/etapa06/fase-d.json`. Até aqui, b01 é a candidata mais forte: compradores no Hotmart, apps pagos com queixa de perda de dados, anúncios ativos há 6+ meses e o MVP técnico mais rápido.
3. **Financial Analyst:** as 10 com cenários pessimista, intermediário e otimista e premissas explícitas, usando `me finance unit` e `max-cac` e as premissas verificadas. Para as 10: preço, ticket, taxas, impostos, infra, IA, suporte, CAC, reserva de reembolso, margem de contribuição, lucro operacional, CAC de equilíbrio, CAC para a margem alvo, ROAS de equilíbrio, capital de giro, ponto de equilíbrio e investimento inicial. Nada de taxa de conversão inventada.
4. **Copywriter e Traffic Manager** para os 3 finalistas: posicionamento, funil preliminar (produto principal, order bump, upsell, downsell, cross-sell, assinatura opcional, página de vendas, demonstração, entrega, recuperação de carrinho, suporte, orgânico, pago, só com benefícios reais), marketing sem rosto, exemplos originais de criativos e plano de validação com e sem anúncios pagos, com limite de prejuízo.
5. **Auditor** independente: questionar a favorita, conferir links, preços, contas, notas e riscos jurídicos e de licença. Corrigir as inconsistências.
6. **Cofre** (MoneyEngine Brain): ofertas (as 10 em `03 - Offer Hunter/Ofertas em Analise`), rejeitadas com motivo, finalistas, concorrentes, hipóteses financeiras (`10 - Financial Intelligence`), mercados (`11 - Global Expansion`), aprendizados e estratégias (`13 - Collective Memory`), sem duplicatas. Usar `me brain new`/`set`; o corpo das notas se preenche por script Node (UTF-8).
7. `ETAPA_06_REPORT.md` (17 seções do prompt) e `PRIMEIRO_PRODUTO.md` (tabela comparando os 3 finalistas, com destaque na recomendada). Atualizar CHECKPOINT, ROADMAP, CHANGELOG. `npm run check`, commit e push.
8. Começar a Etapa 07: o Luis ainda **não** aprovou nenhum produto. Apresentar os 3 finalistas e a recomendação pedindo só essa decisão; enquanto isso, construir a fábrica reutilizável (componentes da viabilidade técnica: pwa-shell, local-store com backup, pdf-kit, money-br, licença, adaptador de webhook Hotmart, i18n, E2E).

**Como os agentes rodam:** subagentes do projeto (`offer-hunter`, `market-researcher`, `financial-analyst` etc.) chamados pelo Claude Code, porque o OpenBot estava fechado e o teto diário do executor da fila (US$ 5) estava esgotado (D-036). Os agentes não gravam no cofre nem na fila; quem consolida e registra é a sessão principal. Chamar o Agent **sem** o parâmetro `run_in_background` (com ele, falhou com erro vazio).

**Cuidados aprendidos nesta sessão:** não gravar URL de exemplo ou placeholder como evidência (aconteceu e foi corrigido); conferir a soma das notas por critério (dois totais vieram errados de um agente); a comparação automática de nomes não pega sinônimos entre lotes, então a consolidação é manual.

### 0.1 Etapa 06 (resumo fiel do pedido)
Minerar ofertas reais (não fictícias) em bibliotecas de anúncios (Meta, TikTok Creative Center, Google Ads Transparency), marketplaces (Hotmart, Gumroad, AppSumo, Etsy, Creative Fabrica, Creative Market), descoberta (Product Hunt, Indie Hackers, HN, GitHub, Acquire) e demanda (Trends, Reddit, G2, Capterra, Reclame Aqui, Google Play, App Store, YouTube, fóruns), BR e exterior (EUA, UK, ES, PT, MX, CO, CL, AR). Fases: A) 50+ ofertas, B) até 20 qualificadas, C) 10 investigadas a fundo, D) 3 finalistas, E) recomendação do primeiro produto. Pontuação 0-100 (demanda 20, margem 20, dev 10, 1ª venda 10, aquisição 10, investimento 10, diferenciação 5, automação 5, escala 5, internacional 5) + confiança separada; 3 evidências independentes por finalista; separar demanda observada, interesse presumido, intenção de compra, compra comprovada e hipótese. Financial Analyst: 10 finalistas com cenários pessimista/intermediário/otimista e premissas explícitas. Funil preliminar dos 3 finalistas; marketing sem rosto; plano de validação (com e sem anúncios pagos, limite de prejuízo). Auditor independente questiona a favorita. Sem contas, gastos, publicações, mensagens comerciais, dados inventados ou cópia. Não desenvolver o produto sem aprovação do Luis.

**Como está sendo executada:** agentes especializados do MoneyEngine acionados diretamente pelo Claude Code (subagentes `offer-hunter`, `market-researcher` etc.), porque o OpenBot está fechado (abrir exigiria usar mouse/teclado do Luis) e o teto diário do executor da fila (US$ 5) estava esgotado até 00:00 UTC. Registrar isso no relatório.

### 0.2 Etapa 07 (resumo fiel do pedido)
Transformar a recomendação da Etapa 06 no primeiro produto funcional, seguro, testado e comercialmente utilizável, e criar uma fábrica reutilizável de produtos em `packages/`/`products/`. Antes de desenvolver: revisar a oportunidade (Auditor busca evidências contrárias) e **verificar se o Luis aprovou expressamente o produto; se não aprovou, apresentar os 3 finalistas e a recomendação pedindo só essa decisão, e enquanto isso preparar a fábrica (atividades independentes)**. Entregas: `PRD.md`; identidade visual (nome, logo, paleta, tipografia, design system, onboarding, responsivo, checar conflito de marca); produto completo (front, back, dados, validação, erros, estados, acessibilidade, segurança, performance, docs; nada decorativo ou fictício; API paga só com chave do cliente ou alternativa local); fábrica reutilizável (identidade, componentes, auth/acesso, banco, config, checkout/webhooks/entrega, docs, testes, analytics, suporte, i18n, deploy, script de novo produto); estrutura comercial (preço, objeções, order bump/upsell só com benefício real); viabilidade com 10/100/1.000/10.000 clientes; preparação para Hotmart/checkout/webhooks/liberação/revogação em ambiente de teste; demos reais (capturas, vídeo) sem rosto/voz do Luis; base de suporte (Customer Success); segurança e termos/privacidade preliminares; auditoria e testes (unit, integração, E2E Playwright, responsivo, a11y, performance, segurança, acesso, build, lint, tipos, dependências, segredos). Relatório `ETAPA_07_REPORT.md` (22 seções), atualizar README, ROADMAP, CHECKPOINT, DECISIONS; produto rodando localmente para avaliação. Sem contas, gastos, publicação; não declarar validado sem vendas reais.

## 1. Projeto

- **O que é:** operação de produtos digitais executada por 12 agentes de IA e supervisionada pelo Luis (CEO). Lema: Discover. Build. Sell. Scale.
- **Repositório:** https://github.com/LuisCrivellaro/MoneyEngine (branch `main`). Clone local na máquina do Luis (pasta do projeto).
- **Memória operacional:** cofre Obsidian **MoneyEngine Brain** (caminho em `MONEYENGINE_BRAIN_PATH` no `.env` local). **Nunca** usar o cofre pessoal "AI Brain" neste projeto (decisão do Luis).
- **Stack:** TypeScript estrito rodando direto no Node 24 (imports `.ts`), testes `node:test`, biome, tsc. Sem dependências de produção. Fila e ledger em SQLite embutido (`data/moneyengine.db`, fora do git).
- **Leitura obrigatória:** `CLAUDE.md` (regras), `README.md`, `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `CHECKPOINT.md`, `ROADMAP.md`, relatórios `ETAPA_02/03/04_REPORT.md` e, ao concluir, `ETAPA_05_REPORT.md`.

## 2. Etapas

| Etapa | Situação |
|---|---|
| 01 Brain (Obsidian) | concluída |
| 02 Fundação (fila, memória, CLI `me`, finanças) | concluída |
| 03 Equipe de 12 agentes, protocolo, OpenBot, executores | concluída |
| 04 Skills, MCPs e ferramentas | concluída (`ETAPA_04_REPORT.md`) |
| **05 Orquestração multiagentes** | **implementada; teste integrado 12/17** (ver seção 7) |
| 06 Mineração real de oportunidades para o 1º produto | próxima |

## 3. Prompt original da tarefa em execução (Etapa 05, resumo fiel)

Missão: transformar Brain + 12 agentes + skills/MCPs numa operação integrada, coordenada e automatizada, maximizando lucro real e reduzindo intervenção do Luis. Requisitos:
1. Recuperar contexto (repositório, docs, relatórios, Brain, agentes, skills, MCPs, OpenBot, integrações). Não reiniciar, não duplicar, corrigir bloqueios.
2. **OpenBot como executor operacional prioritário** (Claude Code = desenvolvimento). Configurar só o que o OpenBot realmente suporta; não inventar APIs; alternativa segura quando não suportar; sem orquestrador redundante.
3. Cadeia de comando: CEO (Luis) → Orchestrator → departamentos (Inteligência comercial: Offer Hunter, Market Researcher; Desenvolvimento: Product Developer, Designer; Marketing: Copywriter, Creative Producer; Aquisição: Traffic Manager, Organic Growth; Operações: Customer Success, Financial Analyst; Qualidade: Auditor).
4. Protocolo de comunicação com 18 campos (ID, solicitante, responsável, produto, objetivo, prioridade, contexto, arquivos, dependências, resultado esperado, critérios, status, histórico, custo estimado, custo realizado, aprovação, bloqueios, próxima ação), formatos validados, pouco consumo de tokens.
5. Fila persistente com estados Pendente, Aguardando dependência, Em execução, Aguardando aprovação, Em revisão, Concluída, Falhou, Pausada, Cancelada; prioridade, dependências, paralelismo controlado, histórico, tentativas, erros, recuperação após interrupção, anti-duplicidade, cancelamento, pausa, retomada, aprovação humana.
6. Workflows 01 a 09: mineração de ofertas; fábrica de produtos; funil de vendas; fábrica de criativos; tráfego pago; crescimento orgânico; vendas e atendimento (anti-duplicidade de pagamentos/eventos, integrações desligadas); inteligência financeira (escalar/manter/otimizar/pausar/descontinuar); melhoria contínua (agentes não mudam as próprias permissões/limites).
7. Memória coletiva no Obsidian com escrita segura; Obsidian não é banco de pagamentos.
8. Rotinas diárias/semanais/mensais configuráveis, sem habilitar nada recorrente sem limites e autorização; documentar dependência de computador ligado.
9. Central de comando simples (iniciar workflows, consultar agentes/tarefas/resultados/bloqueios, aprovar, pausar, cancelar, logs, custos, erros, retomar).
10. Autonomia em 3 níveis (1 autorizado, 2 aprovação, 3 restrito) **aplicada tecnicamente**, não só em prompt.
11. Controle de custos (chamadas, tentativas, execução, concorrência, loops, reuso de pesquisa, contexto seletivo, cache, modelo por complexidade, registro de consumo); agentes acionados por evento.
12. **Teste integrado de 17 passos** (Orchestrator cria tarefa → Offer Hunter acha oportunidade real → Market Researcher → Financial Analyst → Auditor → aprovação de teste → Product Developer funcionalidade isolada → Designer interface → Copywriter proposta → Creative Producer criativo → Traffic Manager campanha desativada → Organic Growth conteúdo → Customer Success atendimento simulado → Financial Analyst dados de teste → Auditor revisa → Orchestrator consolida → aprendizados no Obsidian), separando real de simulado; e testes de interrupção/retomada, falha de agente, dependência indisponível, tarefa duplicada, gasto não autorizado, publicação não autorizada, limite de execução, recuperação de memória.
13. Entregar `ETAPA_05_REPORT.md` e atualizar README, CLAUDE.md, AGENTS.md, ARCHITECTURE.md, ROADMAP.md, CHECKPOINT.md. Não declarar pronto para produção comercial.
14. Regras: não interferir em mouse/teclado; não modificar outros projetos nem o cofre pessoal; sem compras, publicações, contas, gastos. (Commit e push **autorizados** pelo Luis em 2026-12-13, com handoff periódico.)

## 4. Regras inegociáveis (de CLAUDE.md e do Luis)

- Português do Brasil. Separar FATO, HIPÓTESE, PREFERÊNCIA. Sem depoimento/prova falsa.
- Nada de gasto, publicação, conta, mensagem a cliente, movimentação financeira sem aprovação explícita do Luis.
- Nunca ler/gravar `.env`, tokens, chaves. Nunca abrir `AppData\Roaming\OpenBot` (tokens).
- `agents/<id>/agent.json` + `prompt.md` é a fonte única; depois de mudar: `npm run me -- agents sync`. Nunca editar `.claude/agents/*.md` à mão.
- Código novo com teste; `npm run check` deve passar.
- Registrar no MoneyEngine Brain: `npm run me -- brain checkpoint --summary "..."` e notas `me brain new aprendizado|erro ...`.
- Editar arquivos UTF-8 só com ferramentas de edição ou Node (nunca `Set-Content` do PowerShell 5.1: corrompe acentos).

## 5. Arquitetura escolhida para a orquestração (Etapa 05)

- **Fonte da verdade = fila SQLite do MoneyEngine** (`packages/core/src/queue.ts`): estado, dependências, aprovações, revisão, pausa, custo, histórico. Sobrevive a reinício (WAL, leases com recuperação).
- **OpenBot = executor e agendador** (não um segundo orquestrador): `me run/tick --executor openbot` entrega cada tarefa ao agente do app via `openbot-cli run <agente> - --wait --id <chave>`; a rotina do Orchestrator no OpenBot (`openbot.create_routine`, mínimo 3 min) chama `npm run me -- tick`. Verificado no OpenBot 0.72 instalado: CLI `list|run|status|agent set-model|set-account|new-chat`; ferramentas internas de agente `create_routine`, `update_routine`, webhook routines, `connect_routine_agents` (routine flows), `edit_workflow`/`run_workflow`, `send_message`. Rotinas do OpenBot só rodam com o app aberto (ou servidor em nuvem do OpenBot, não configurado).
- **Claude Code** = desenvolvimento + executor alternativo (`--executor claude-code`, precisa de `CLAUDE_CLI_PATH`).
- **Comunicação** = tarefa filha (`me tasks delegate`), mensagem no histórico (`me tasks message`), resultado validado (`parseTaskResult`), envelope de 18 campos (`taskEnvelope`, `me tasks show`).
- **Autonomia técnica:** nível 2 (`approval.sensitiveActions` em `configs/operation.json`) → aprovação; nível 3 (`approval.restrictedActions`: move_money, refund, change_credentials, change_permissions, delete_data, hire_service, change_finance_rules, disable_security) → recusado na fila mesmo com aprovação; `PROTECTED_PATHS` na guarda impede qualquer agente de escrever em configs/, agents/, .claude/, núcleo em packages/, tests/, workflows/, package.json; `requireHuman` (packages/cli/src/human.ts) recusa ações "como Luis" fora de terminal interativo ou dentro de executor de agente.

## 6. Implementado na Etapa 05 (até este ponto)

**Código novo**
- `packages/core/src/types.ts`: estados `in_review` e `paused`, `STATUS_LABELS` (PT), campos `reviewer`, `pausedFrom`.
- `packages/core/src/queue.ts`: migração 2 (colunas `reviewer`, `paused_from`, índice por runId); `review()` (aceita/recusa; executor não revisa a si mesmo); `pauseTask()/resumeTask()`; nível 3 recusado no `submit`; `listByRun()`, `recentEvents()`; `complete()` manda para revisão quando há revisor.
- `packages/core/src/protocol.ts`: `taskEnvelope()` (18 campos, custo realizado somado dos eventos de uso, nunca zero inventado).
- `packages/core/src/workflows.ts`: `reviewer` e `objective` por etapa; `workflowRunStatus()`.
- `packages/core/src/routines.ts`: rotinas (`configs/routines.json`), fuso America/Sao_Paulo, períodos dia/semana ISO/mês, idempotência `routine:<id>:<período>`, pula integração não conectada.
- `packages/core/src/improve.ts`: `scanImprovements()` (falhas, novas tentativas, revisões recusadas, erros recorrentes, tarefas paradas, custo; hipóteses marcadas).
- `packages/core/src/agent-files.ts`: `PROTECTED_PATHS` na guarda.
- `packages/commerce/src/index.ts` (novo pacote): `parseCommerceEvent` (recusa e-mail em claro), `planCommerceEvent` (ações + ledger por tipo), `CommerceEventStore` (dedupe por id e por pedido+tipo; conteúdo divergente = conflito; evento real recusado sem integração), `verifyWebhookToken` (tempo constante).
- `packages/finance/src/recommend.ts`: `recommendProduct()` (escalar/manter/otimizar/pausar/descontinuar; ROAS só informativo).
- `packages/shared/src/config.ts`: `approval.restrictedActions` com validação de sobreposição.
- `packages/cli/src/human.ts` (canal humano) e `packages/cli/src/ops.ts` (comandos novos); `main.ts`/`team.ts` ligados.
- **Comandos novos:** `me tasks show|review|pause|resume`, `me workflows status|report [--save]`, `me central`, `me logs`, `me routines list|due|run`, `me tick [--executor]`, `me improve scan [--save]`, `me commerce events|ingest --sandbox`, `me finance recommend`, `me finance summary` completo.

**Configuração e workflows**
- `configs/operation.json`: nível 2 ampliado (change_price, activate_integration, deploy); nível 3 novo.
- `configs/routines.json`: 11 rotinas (5 diárias, 4 semanais, 2 mensais), **todas desligadas**.
- `workflows/`: offer-mining, product-development, funnel-creation, creative-production, campaign-management, organic-growth, sales, financial-analysis, continuous-improvement reescritos conforme os fluxos 01-09; novo `e2e-drill` (17 etapas, 12 agentes, sem ação sensível). Mantidos: commercial-cycle, market-validation, customer-support.
- Agentes: `design.review` (designer) e `copy.organic` (copywriter); `agents sync` rodado.

**Testes novos:** `packages/core/test/orchestration.test.ts`, `packages/commerce/test/commerce.test.ts`, `packages/finance/test/recommend.test.ts`, blocos "Etapa 05" em `packages/cli/test/cli.test.ts` e em `packages/integrations/test/team.test.ts`.

**Bug encontrado e corrigido:** Product Developer tinha escopo de escrita em `packages/` inteiro e podia alterar guarda, fila e limites → `PROTECTED_PATHS`. `tasks cancel/add` assumiam `--by luis` por padrão → agora exigem `--by` e canal humano.

## 7. Estado ao fim da sessão de 2026-12-13 e pendências (ordem de execução)

**Feito e validado:** tudo da seção 6, mais (achado pelo teste integrado real, cada um com teste):
- `ensureReviewTasks` (queue.ts): entrega "Em revisão" abre a tarefa do agente revisor (idempotente por tentativa), chamada no despacho e no `tick`.
- Despacho conta entrega em revisão como sucesso; corte pela sobra do teto diário devolve a tarefa sem gastar tentativa (dispatch.ts).
- `requeue` desbloqueia a cadeia de dependentes bloqueadas por falha.
- `finance recommend --sandbox` + fixture `packages/commerce/fixtures/eventos-sandbox.json`; eventos guardam o ledger planejado.
- `workflows plan --by orchestrator` (exceção explícita na fila só para `planWorkflow` do Orchestrator).
- Docs: `docs/orchestration.md`, DECISIONS D-027 a D-034, CHANGELOG 0.5.0, README, ROADMAP, ARCHITECTURE, AGENTS, CLAUDE.md, CHECKPOINT.md, protocolo e skill de tarefas, `ETAPA_05_REPORT.md`.
- `npm run check`: **170/170**, lint, tipos e build. Checkpoint e aprendizado registrados no MoneyEngine Brain.

**Segunda sessão de 2026-12-13 (continuação):**
- Escrita negada do Copywriter: causa achada e corrigida (pendência 3 abaixo).
- `me tools matrix` e a nota "Matriz de Capacidades" do cofre mostram os tipos de tarefa de cada agente (`capabilityMatrix(..., taskTypes)`).
- Cache de pesquisa: `packages/toolkit/src/research-cache.ts`, ligado a `me research hn|appstore|reviews`. Validade de 24h em `data/research-cache/` (fora do git), `--fresh` e `--max-age-hours N` (0 = sem cache). Guarda e mostra a data da coleta original; resultado vazio não é guardado.
- `npm run check`: **177/177**.

**Teste integrado (`run_e2e_etapa05`, fila local `data/moneyengine.db`, fora do git):** 12 de 17 etapas concluídas por agentes reais (executor Claude Code), parado no teto diário de US$ 5 (gasto US$ 5,07). Estado: etapa 7 (feature) Em revisão com tarefa do Auditor pendente; etapa 11 (campanha) pendente; etapa 14 (finance-test, `tsk_0mxliv2wd4c42c1bc882a`) Falhou; 15 a 17 bloqueadas. Detalhes e tabela na seção 9 do relatório.

**Pendências, em ordem:**
1. (Luis, terminal dele, dia seguinte) `npm run me -- tasks requeue tsk_0mxliv2wd4c42c1bc882a --by luis --reason "Fixture e finance recommend --sandbox disponíveis"`, depois repetir `npm run me -- run --executor claude-code --limit 4 --parallel` até a fila esvaziar (precisa de `CLAUDE_CLI_PATH`). Uma IA sem terminal interativo **não** consegue fazer o requeue (canal humano) e não deve contornar isso.
2. Depois que as etapas 15 a 17 rodarem: atualizar a seção 9 do relatório com o resultado final, CHECKPOINT.md e este arquivo; commit e push.
3. ~~Escrita negada do Copywriter em `products/`~~ Corrigido em 2026-12-13: a causa era a regra `Write(./products/**)`, que o Claude Code nunca casa (ele confere toda gravação contra regras `Edit(caminho)`). Agentes só com `Write` (Copywriter, Creative Producer) ficavam sem permissão de gravar; `claudeAllowedTools` agora gera `Edit(...)`, com teste em `packages/core/test/team.test.ts`. A comprovação real fica para a próxima execução do Copywriter.
4. ~~Cache explícito de pesquisa em `me research`~~ Feito na segunda sessão de 2026-12-13 (ver acima).
5. Etapa 06: primeiro ciclo real `offer-mining` → `market-validation` (oportunidade MEI, 22/30, "validar melhor").

## 8. Pendências que dependem do Luis

- Abrir o OpenBot, conferir os 12 agentes, `npm run me -- openbot install --apply`, ligar MCPs, criar a rotina do Orchestrator (instruções no relatório da Etapa 05).
- `CLAUDE_CLI_PATH` no `.env` (executor Claude Code).
- Aprovar `configs/finance-policy.json`; ligar rotinas em `configs/routines.json`.
- Contas/integrações (Hotmart, anúncios, e-mail): só com aprovação.

## 9. Ferramentas e tecnologias usadas nesta sessão

Claude Code (Opus 5.5) com Bash/PowerShell, Node 24 + TypeScript, `node:test`, biome, tsc, SQLite (`node:sqlite`), CLI `me`, executor Claude Code (`claude -p --agent`), subagentes dos 12 agentes, MoneyEngine Brain (`me brain`). OpenBot não foi aberto (app fechado; não interferir no computador do Luis).

## 10. Bugs conhecidos e limitações

- Teto diário pode passar alguns centavos (a CLI do Claude para depois de ultrapassar o orçamento da chamada).
- O dia do teto de IA começa às 00:00 UTC (`queue.dayStartIso`), enquanto as rotinas usam o fuso America/Sao_Paulo. Na prática o orçamento renova às 21h de Brasília. Mudar isso é decisão do Luis (limite de gasto).
- Guarda de ferramentas só vale no Claude Code; no OpenBot a defesa é "Ask first" e ausência de credenciais.
- Rotinas dependem do computador ligado; nenhuma ligada.
- Nenhuma integração externa conectada: a operação **não** está pronta para produção comercial.

## 11. Repositório

https://github.com/LuisCrivellaro/MoneyEngine, branch `main`. Último commit: ver `git log -1` (esta versão do arquivo entra no commit "Etapa 05: relatório, documentação e handoff").

## 12. Como validar

```bash
npm run check                 # lint, tipos, testes, build
npm run me -- doctor --strict
npm run me -- central
npm run me -- workflows list
npm run me -- routines list
```
