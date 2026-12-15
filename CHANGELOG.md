# Changelog

## 0.10.0 (2026-12-14, não publicado)

Etapa 10: sistema de anúncios e geração automatizada de criativos, tudo em rascunho ([ETAPA_10_REPORT.md](ETAPA_10_REPORT.md), [docs/marketing.md](docs/marketing.md), D-043).

- `packages/marketing`: ficha do produto com fontes, inteligência assistida, 11 frameworks com escolha automática, conformidade, avaliação 0-100, testes A/B, campanhas em rascunho (Meta, Google, TikTok, YouTube), otimização futura, fluxo de 17 passos com retomada, biblioteca com versões (`data/marketing.sqlite`).
- `me marketing` (brief, intel, links, frameworks, providers, run, resume, status, library, score, approve, archive, reject, export, recommend) e `configs/marketing.json`.
- Command Center: 14º módulo, Central de anúncios (visão geral, biblioteca com imagens, vídeos e roteiros, inteligência, campanhas, agentes).
- Templates `assets/creative-templates/marketing`; narração com velocidade ajustável.
- Calda: 5 conceitos, 10 headlines, 10 hooks, 5 copies, 8 estáticos, carrossel, 3 vídeos MP4 com SRT, 3 roteiros UGC, 3 segmentações, 1 campanha, 3 testes A/B, remarketing.
- Agentes especializados (market.ads_intel, copy.ugc, design.creative_direction, audit.creative, ads.strategy, ads.campaign_draft); `me-marketing` no catálogo de ferramentas.
- 384 testes (eram 345); E2E 20/20 com axe em 28 telas.

## 0.9.0 (2026-12-14, não publicado)

Etapa 09: conexão de contas e integrações externas, sem conexão operacional ([ETAPA_09_REPORT.md](ETAPA_09_REPORT.md), [SETUP_INTEGRATIONS.md](SETUP_INTEGRATIONS.md), D-042).

- Central de integrações no Command Center (13º módulo) e `me integrations status|check|env-example|send-emails|conversions|sync-hotmart|meta-insights|alerts`.
- Adaptadores: Resend, Hotmart API (OAuth, sandbox), Meta (CAPI e leitura de anúncios), GA4 (Measurement Protocol).
- `http.ts`: tempo limite, nova tentativa segura, Retry-After, controle de taxa, disjuntor, redact.
- Filas `email_sends` e `conversion_jobs`; `integration_checks`; alertas; `GET /saude`; evidência automática do hottok real.
- `configs/integrations.json` (tudo desligado); bloqueio de operações financeiras.
- O id `analytics` virou `ga4`; `integrations status --probe` virou `integrations check`; `INTEGRATION_SETUP.md` aponta para `SETUP_INTEGRATIONS.md`.
- 345 testes (eram 312); E2E 20/20 com axe em 22 telas.

## 0.8.0 (2026-12-13, não publicado)

Etapa 08: infraestrutura comercial e automação de vendas, só em ambiente de teste ([ETAPA_08_REPORT.md](ETAPA_08_REPORT.md), [docs/sales.md](docs/sales.md), D-041).

- `packages/sales`: catálogo multi-marca (`configs/brands.json`, `products/<slug>/commerce.json`), 11 modelos de funil, gerador de página de vendas com bloqueio de publicação para campos PENDENTE, checkout de teste, webhook da Hotmart, motor de pedidos idempotente com eventos fora de ordem, entregas com tentativas e reprocessamento, área do cliente com link de uso único, 14 modelos de e-mail preparados (envio desligado), recuperação de carrinho (2 mensagens, só com consentimento), atendimento com escalonamento, tracking próprio sem cookie, relatórios e conciliação, backup do banco.
- Descadastro: link assinado em todo e-mail de marketing (`/descadastro`, GET só confirma, POST descadastra, aceita um clique RFC 8058); marketing sem link de descadastro fica bloqueado.
- Command Center web em `/admin/` com 12 módulos, sessão segura, CSRF e log de auditoria.
- CLI `me sales` (check, serve, admin-token, simulate, deliver, reprocess, report, reconcile, support, status, launch, backup); só o ambiente de teste.
- Cliente referenciado por HMAC do e-mail com segredo local (fecha o A05 da Etapa 07).
- Workflow `product-launch` (14 passos); Orchestrator, Customer Success e Financial Analyst ligados ao `me sales`.
- `INTEGRATION_SETUP.md`: o que configurar na Etapa 09, com links oficiais, custos e permissões mínimas; todas as integrações continuam `pending`.
- E2E `npm run e2e:sales`: 20 cenários, axe-core 0 violações em 21 telas.
- Auditoria independente ([docs/etapa08/auditoria.json](docs/etapa08/auditoria.json)): reprovada por 1 achado alto (S01, servidor derrubável por cookie malformado) e corrigida com testes: tratamento final no handler, link de entrada gasto só no POST, retenção de 30 dias para corpo de webhook com falha, e-mail de carrinho só com consentimento, limite no GET do checkout, poda do limitador, destino do backup conferido, e-mail e telefone removidos do texto do ticket, painel de produção sem segredos do outbox.

## 0.7.0 (2026-12-13, não publicado)

Etapa 07: primeiro produto (b01, Calda, escolhida pelo Luis, D-038) e fábrica.

- App Calda (`products/b01-confeitaria`): onboarding, insumos, receitas com ficha técnica, preço por canal com a conta visível, PDF de orçamento e cardápio, custos fixos, backup cifrado, licença, instalação. PWA local-first, testado no navegador (360 px e desktop, offline, atualização, licença e cancelamento) e com axe-core (0 violações WCAG 2.2 AA em 12 telas).
- Comércio: `packages/commerce/src/fulfillment.ts` (compra aprovada → licença assinada; reembolso, chargeback e cancelamento → lista de canceladas), só em ambiente de teste.
- Fábrica: `me products icons`, `me products serve`, `me products license keygen|issue|revoke`, `build.copy` no build, `serve-static.ts`, aviso de versão nova e rede primeiro para pedido sem cache no service worker (D-039), licença só com base64url canônico.
- Correções: `--version` depois de um comando não imprime mais a versão da CLI (engolia `me products build --version`); custo por porção agora é a soma das partes mostradas.
- Política de privacidade e termos de uso PRELIMINARES no app, com os pontos que dependem do Luis marcados como PENDENTE.
- Template de produto (`products/_template`) é um PWA mínimo da fábrica; `me products new` troca os marcadores em todos os arquivos e valida o nome; o build recusa manifesto com ícone ausente.
- E2E no navegador (`npm run e2e:calda`, 14 passos, com axe-core) que grava capturas e vídeo em `products/b01-confeitaria/demo/`.
- Auditoria independente ([ETAPA_07_REPORT.md](ETAPA_07_REPORT.md), D-040): taxa fixa por pedido, revogação que só cresce e fora do pré-cache, teto de PBKDF2 no backup, roteador robusto, nome neutro do marketplace e aviso de não afiliação, "Sem taxa", barra de total no celular, nomes acessíveis iguais ao texto visível.
- Base de suporte da Calda (`products/b01-confeitaria/suporte/`).

## 0.6.0 (2026-12-13, não publicado)

Etapa 06: mineração real de ofertas e inteligência comercial ([ETAPA_06_REPORT.md](ETAPA_06_REPORT.md), [PRIMEIRO_PRODUTO.md](PRIMEIRO_PRODUTO.md)). Início da Etapa 07 (fábrica).

- `packages/intel` e `me intel score|dedupe|diff|review`: régua 0-100, confiança separada, portão de finalista; workflow `offer-intel` e rotina semanal desligada.
- Dados em `docs/etapa06/`: 63 oportunidades (Fase A), 20 qualificadas (Fase B), 10 investigadas (Fase C), 3 finalistas (Fase D), finanças, funil, tráfego e validação, e auditoria independente (aprovada com ressalvas; achados corrigidos, nota da b01 de 64 para 61).
- `packages/factory` (Etapa 07): dinheiro e preço com taxas, tabela de taxas versionada, armazenamento local com migrações, backup cifrado (PBKDF2 + AES-GCM), licença Ed25519 offline, PDF sem dependências, i18n, PWA e build estático (`me products build`).
- `packages/commerce/src/hotmart.ts`: webhook da Hotmart 2.0.0 (formato conferido na documentação oficial), token em tempo constante, e-mail só como hash.

## 0.5.0 (2026-12-13, não publicado)

Etapa 05: orquestração, comunicação e automação multiagentes ([ETAPA_05_REPORT.md](ETAPA_05_REPORT.md), [docs/orchestration.md](docs/orchestration.md)).

- Fila: estados Em revisão e Pausada, revisão cruzada, pausa e retomada por tarefa, ações de nível 3 recusadas, envelope de 18 campos (`me tasks show`).
- Autonomia em 3 níveis, canal humano na CLI e caminhos protegidos na guarda.
- Workflows 01 a 09 reescritos e roteiro `e2e-drill` (17 etapas); Orchestrator inicia workflows.
- Rotinas (`configs/routines.json`, `me routines`, `me tick`), central (`me central`, `me logs`), melhoria contínua (`me improve scan`).
- `packages/commerce` (eventos de pagamento com deduplicação) e `finance recommend`.
- Teste integrado executado por agentes reais (executor Claude Code).
- `me research hn|appstore|reviews` com cache local de 24h (`--fresh`, `--max-age-hours`), que mostra a data da coleta original.
- `me tools matrix` mostra os tipos de tarefa de cada agente.
- Correção: `--allowedTools` gera `Edit(caminho)` também para agentes só com `Write`; a regra `Write(caminho)` nunca casava e o Copywriter não conseguia gravar em `products/`.

## 0.4.0 (2026-12-13, não publicado)

Etapa 04: ferramentas, skills e MCPs ([ETAPA_04_REPORT.md](ETAPA_04_REPORT.md)).

- `packages/toolkit`: navegação segura (Edge, bloqueio de captcha e de rede interna), fontes de pesquisa oficiais, estúdio de criativos (formatos, HTML → PNG, FFmpeg, voz pt-BR, SRT), auditoria (axe-core, npm audit, Semgrep + regra local) e catálogo de ferramentas.
- CLI: `me research`, `me browse`, `me creative`, `me audit`, `me tools`, `me finance unit|ads|utm`.
- `packages/finance/src/metrics.ts`: economia unitária, cenários, payback, métricas de mídia, leitura de conjunto contra o CAC máximo, UTM.
- 11 skills próprias e 32 de terceiros (commit fixo, licença, `SOURCE.md`); `.mcp.json` (Playwright, Context7).
- Agentes: `skillLibrary`, ferramenta `Skill`, `runtime.mcpServers`; OpenBot recebe as skills em `.claude/skills` e `.agents/skills` e um guia de MCPs.
- `configs/tools.json` (55 ferramentas) e notas geradas no cofre (`Vault.writeGeneratedNote`).
- Teste de segredos cobre skills de terceiros com exceções exatas.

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
