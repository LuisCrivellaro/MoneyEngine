# Decisões de arquitetura

Formato: contexto, decisão, motivo, alternativas, consequência. Mais recente primeiro dentro de cada etapa. Decisões operacionais (de negócio) ficam no MoneyEngine Brain, em `13 - Collective Memory/Decisoes`.

## Etapa 02 (2026-12-13)

### D-001. Pacote único com módulos internos, sem monorepo

- **Contexto:** a referência sugeria várias apps e pacotes. Só existe código de fundação, sem produto.
- **Decisão:** um `package.json`; módulos em `packages/<nome>/src`; imports relativos com `.ts`.
- **Motivo:** zero configuração de workspaces, um `npm install`, refatoração simples. Evita apps vazias.
- **Alternativas:** npm workspaces (adiado até um módulo precisar de deploy próprio); pnpm/turborepo (ferramentas extras sem ganho agora).
- **Consequência:** separar um módulo depois é mover a pasta e criar um `package.json`.

### D-002. TypeScript executado direto pelo Node 24, sem dependência de produção

- **Decisão:** Node 24 (remoção nativa de tipos), `tsc` só para typecheck e build de verificação. Dependências só de desenvolvimento: `typescript`, `@types/node`, `@biomejs/biome`.
- **Motivo:** menos superfície de ataque e manutenção; nada para instalar além do Node.
- **Alternativas:** tsx/ts-node (dependência a mais), Bun/Deno (não instalados; menos padrão para as ferramentas).
- **Consequência:** só sintaxe TypeScript "apagável" (`erasableSyntaxOnly`): sem enums e sem parameter properties.

### D-003. SQLite embutido (`node:sqlite`) para fila e ledger locais

- **Decisão:** `data/moneyengine.db` com WAL, `busy_timeout` e transações `BEGIN IMMEDIATE`; migrações por `user_version`.
- **Motivo:** transações reais e concorrência entre processos sem servidor, sem conta e sem custo. SQL portável para Postgres.
- **Alternativas:** JSON em arquivos (sem transações), Supabase já (exige conta: proibido nesta etapa), Redis/BullMQ (servidor e dependências).
- **Consequência:** operação limitada a uma máquina até a migração para Postgres/Supabase (planejada).

### D-004. Obsidian é a memória operacional; Git e banco não duplicam o cofre

- **Decisão:** GitHub = código, configuração e documentação técnica; MoneyEngine Brain = conhecimento operacional; banco = dados transacionais e financeiros.
- **Motivo:** cada informação com um dono; pessoas e agentes leem o cofre em Markdown.
- **Consequência:** tarefas e produtos guardam referências a notas, não cópias.

### D-005. Escrita concorrente no cofre por lock de arquivo + escrita atômica + hash otimista

- **Decisão:** lock `.brain/locks/<sha1(caminho)>.lock` criado com `wx` (abandonado após 30 s), temporário + rename, `expectedHash` opcional, nunca sobrescrever nota existente. O script do cofre adota o mesmo protocolo.
- **Motivo:** funciona entre processos e ferramentas diferentes (CLI, script, agentes) sem servidor.
- **Alternativas:** banco para o cofre (perderia a legibilidade), Obsidian CLI (exige o app aberto), git no cofre (conflitos de merge para agentes).
- **Consequência:** edições manuais no Obsidian não usam o lock; o hash otimista detecta a mudança e a escrita falha em vez de sobrescrever.

### D-006. Fila com aprovação humana e proteções anti-loop no próprio banco

- **Decisão:** status `awaiting_approval` para ações sensíveis e custo estimado > 0 (limite configurável, hoje 0); só aprovadores humanos (`luis`) aprovam, pausam, retomam e reenfileiram. Limites: profundidade de delegação 3, 10 subtarefas por tarefa, 200 tarefas por dia, 3 tentativas (máx. 5), espera 30 s/2 min/10 min, lease 15 min, concorrência global 4.
- **Motivo:** gasto e publicação nunca dependem de um agente; laços de agentes são cortados por construção (dependência só para tarefa existente; subtarefa exige mãe).
- **Consequência:** a operação é mais lenta onde envolve dinheiro, por escolha.

### D-007. Runner sem laço próprio e sem simulação

- **Decisão:** `runOnce` executa um ciclo; só reserva tarefas de agentes com executor real registrado.
- **Motivo:** evita gasto de tokens em laço e "agentes trabalhando" de mentira.
- **Consequência:** a Etapa 03 precisa ligar um executor (Claude Code, OpenBot ou script) e um agendador.

### D-008. Definição dos agentes em JSON versionado, validada por código

- **Decisão:** `agents/<id>/agent.json` como fonte única; perfis no cofre são a visão operacional e apontam para o JSON.
- **Motivo:** validação automática (permissões, delegação, tipos de tarefa) e sem duplicar regras.
- **Alternativa:** subagentes `.claude/agents/*.md` para cada um agora (adiado: prompts completos são da Etapa 03; serão gerados a partir do JSON para não duplicar).

### D-009. Central de comando = CLI por enquanto

- **Decisão:** `me` (packages/cli). Interface web documentada em `apps/command-center/README.md`, sem código.
- **Motivo:** o pedido proíbe painéis decorativos e dados falsos; não há dados reais para mostrar.
- **Consequência:** quando houver dados, a web lê o mesmo banco; stack provável Next.js + Tailwind + shadcn/ui.

### D-010. Hotmart para checkout e área de membros; Cloudflare para páginas e webhooks

- **Decisão (planejada, nada conectado):** Hotmart cobre Pix, cartão, boleto, assinaturas, order bump, upsell, afiliados, reembolso e área de membros. Cloudflare Pages/Workers para páginas de vendas e receptor de webhooks.
- **Motivo:** não construir pagamento nem área de membros; planos gratuitos; mercado brasileiro.
- **Consequência:** dependência de política da Hotmart; contratos neutros (`CheckoutProvider`, `DeliveryProvider`) permitem trocar.

### D-011. Biome para lint/format; `node:test` para testes

- **Motivo:** uma ferramenta para lint e formatação; test runner embutido. Menos dependências.

### D-012. Caminhos pessoais fora do repositório

- **Decisão:** caminhos locais em `.env` (`MONEYENGINE_BRAIN_PATH`, `OPENBOT_CLI_PATH`) e `.claude/settings.local.json`; `.claude/settings.json` usa `$CLAUDE_PROJECT_DIR`. Um teste falha se aparecer caminho de usuário ou segredo em arquivo versionado.
- **Motivo:** pedido explícito; repositório portátil entre máquinas.

### D-013. Avaliadas e adiadas

| Tecnologia                          | Situação         | Motivo                                                                          |
| ----------------------------------- | ---------------- | ------------------------------------------------------------------------------- |
| Next.js, React, Tailwind, shadcn/ui | adiado           | sem interface real nesta etapa; serão usados na central web e páginas de vendas |
| Python                              | não usado        | nenhuma necessidade atual; uv disponível se surgir (ex.: análise de dados)      |
| Supabase/Postgres                   | planejado        | exige conta; migração quando houver vendas ou várias máquinas                   |
| Cloudflare                          | planejado        | exige conta; primeira página de vendas                                          |
| n8n                                 | opcional         | só se uma automação for mais simples nele que em código                         |
| Claude Cowork                       | compatível       | lê o cofre e o repositório; sem configuração específica                         |
| OpenBot                             | adaptador pronto | app fechado no teste; depende de "Local scripts" ligado por agente              |

## Etapa 03 (2026-12-13)

### D-014. Subagentes nativos gerados de uma fonte única

- **Decisão:** cada agente vive em `agents/<id>/agent.json` + `prompt.md`. `me agents sync` gera `.claude/agents/<id>.md` (frontmatter `tools`, `model`, `effort`, `maxTurns`, `skills`, hook `PreToolUse`); `me openbot setup` gera o AGENTS.md do OpenBot. Um teste falha se o gerado estiver desatualizado.
- **Motivo:** regras em um só lugar; Claude Code e OpenBot recebem o mesmo agente.
- **Alternativas recusadas:** Agent Teams (experimental, uma instância completa por colega, custo cresce linearmente, recomendado para 3 a 5 colegas, não para 12 papéis); Agent SDK próprio (duplicaria o que OpenBot e Claude Code já fazem).

### D-015. Fila como registro oficial; OpenBot como executor principal

- **Decisão:** delegação, aprovações, limites e custo ficam na fila do MoneyEngine. O OpenBot executa os agentes, mostra o trabalho, roda rotinas e pede aprovação de comandos no app. `me run --executor openbot|claude-code` faz a ponte. Agentes não delegam pelo `send_message` do OpenBot.
- **Motivo:** o OpenBot não tem teto de custo, idempotência em rotinas nem criação de agentes por API; a fila já garante aprovação, anti-loop e histórico. Assim não há dois orquestradores.
- **Consequência:** os agentes precisam ser criados no app pelo Luis (limitação do OpenBot 0.72).

### D-016. Modelo por agente conforme o custo do erro

- **Decisão:** Haiku no Customer Success; Opus no Product Developer e no Auditor; Sonnet nos demais. Esforço e `maxTurns` por agente.
- **Motivo:** economia sem perder qualidade onde erro custa caro (código e auditoria).

### D-017. Guarda de ferramentas e execução sem modo irrestrito

- **Decisão:** hook `PreToolUse` por subagente (`packages/cli/src/guard.ts`) e, no modo headless, `--allowedTools` derivado da definição com `--permission-prompts none`. Bash só por prefixo liberado, sem encadear; comandos do Luis (aprovar, retomar, reenfileirar), git que altera histórico e instalação de pacotes são negados; escrita só em `repoWrite`.
- **Motivo:** pedido explícito de não habilitar permissões irrestritas; defesa contra instrução vinda de conteúdo externo.

### D-018. Aprovação depois das dependências; pausa de emergência por agentes

- **Decisão:** tarefa que exige aprovação fica `pending` até as dependências terminarem e só então vai para `awaiting_approval`. Orchestrator e Auditor podem pausar a operação; só o Luis retoma.
- **Motivo:** o Luis decide com o resultado em mãos; risco grave pode ser contido sem esperar.

### D-019. Tetos de custo de IA e devolução no limite de uso

- **Decisão:** `configs/operation.json` → `execution`: US$ 1 por tarefa, US$ 5 por dia, 20 execuções por agente por dia. Custo informado pelo executor é registrado por execução; custo não informado aparece como desconhecido. Limite de uso da conta do provedor devolve a tarefa à fila sem gastar tentativa e encerra o ciclo.
- **Motivo:** proteção contra laço e consumo acidental; achado real do teste (conta no limite de 5 horas).

### D-020. Política financeira em rascunho até o Luis aprovar

- **Decisão:** `configs/finance-policy.json` com orçamento diário e mensal, limite de prejuízo, CAC máximo, reserva de caixa e capital de giro, tudo zero e `status: draft`. Rascunho bloqueia qualquer gasto; mesmo aprovada, a checagem só chega a "precisa de aprovação do Luis".
- **Motivo:** nenhum gasto sem decisão explícita; valores dependem de dados que ainda não existem.

### D-021. Ferramentas locais como devDependencies exatas, sem navegador baixado

- **Decisão:** `playwright-core` e `axe-core` com versão exata em devDependencies; o navegador é o Edge do sistema (`channel: msedge`). Semgrep roda via `uvx semgrep@<versão>` com `--metrics off`, sem instalação global. FFmpeg e a voz do Windows já existiam.
- **Motivo:** custo zero, nada de binários extras, versões reprodutíveis; nenhum pacote com script de instalação.

### D-022. Skills de terceiros copiadas com commit fixo; regras do MoneyEngine prevalecem

- **Decisão:** skills de terceiros entram em `.claude/skills/` copiadas de um commit fixo (`configs/vendored-skills.json`), com `SOURCE.md` (origem, licença, linhas removidas). Linhas de parceiros pagos são removidas. Skills com binário, telemetria, hooks ou origem não verificável são rejeitadas. Os alertas do teste de segredos nelas são liberados por exceção exata (`configs/secret-scan-allowlist.json`), nunca por pasta.
- **Motivo:** reaproveitar método de qualidade sem depender de atualização automática nem trazer comportamento escondido.

### D-023. Skill de papel pré-carregada; biblioteca sob demanda

- **Decisão:** cada agente pré-carrega `moneyengine-brain`, `moneyengine-tasks` e uma skill própria de papel. As demais ficam em `skillLibrary` e são carregadas sob demanda (ferramenta `Skill` no Claude Code; pastas `.claude/skills` e `.agents/skills` no OpenBot). O registro de agentes recusa skill inexistente.
- **Motivo:** contexto pequeno e barato; a regra do MoneyEngine sempre presente.

### D-024. MCP só onde precisa; no OpenBot, pela interface

- **Decisão:** `.mcp.json` com Playwright (versão fixa, `--isolated`, Edge headless) e Context7. Só os 6 agentes que navegam ou consultam documentação recebem MCP. No OpenBot o Luis liga os MCPs no app (o app não lê `.mcp.json`). O plugin Obsidian do catálogo foi rejeitado.
- **Motivo:** MCP consome contexto e amplia a superfície de ataque; o plugin Obsidian contornaria o lock e a guarda de segredos do `me brain`.

### D-025. Catálogo de ferramentas com evidência obrigatória

- **Decisão:** `configs/tools.json` é a fonte única das ferramentas (situação, custo, licença, ambientes, agentes, teste). `validateCatalog` recusa "gratuita e funcional" sem teste aprovado com data e evidência. A matriz de capacidades é gerada (`me tools matrix`) e publicada no cofre (`me tools publish`, notas com `gerado: true` que nunca sobrescrevem nota humana). O Orchestrator consulta a matriz antes de delegar.
- **Motivo:** pedido explícito de não marcar ferramenta como funcional sem prova; uma fonte só para código, agentes e cofre.

### D-026. Pasta de rascunho `data/creative` para Designer e Creative Producer

- **Decisão:** `data/creative` (ignorada pelo git) entra no escopo de escrita desses dois agentes, além de `products/`. Os outros seguem só em `products/` e no cofre.
- **Motivo:** achado do teste prático: a skill de criativos mandava salvar roteiros numa pasta que a guarda (corretamente) bloqueava.

## Etapa 05 (2026-12-13)

### D-027. Fila do MoneyEngine como fonte da verdade; OpenBot executa e agenda

- **Decisão:** estado, dependências, aprovações, revisão, custo e histórico ficam só na fila SQLite. O OpenBot executa agentes (`openbot-cli run`) e agenda (rotina do Orchestrator chamando `me tick`); não guarda estado próprio da operação. Routine flows e workflows internos do OpenBot não são usados para coordenar a equipe.
- **Motivo:** o OpenBot não expõe pela CLI as rotinas nem os fluxos (só agentes dentro do app usam essas ferramentas); duas filas gerariam estados divergentes. Pedido explícito de não criar orquestração redundante.

### D-028. Autonomia em 3 níveis imposta pela fila

- **Decisão:** nível 2 = `approval.sensitiveActions` (aguarda o Luis); nível 3 = `approval.restrictedActions` (recusado mesmo com aprovação). A configuração recusa a mesma ação nos dois níveis. `refund` e `delete_data` passaram para o nível 3.
- **Motivo:** o pedido exigia aplicação técnica, não só instrução em prompt.

### D-029. Canal humano obrigatório para agir como Luis

- **Decisão:** aprovar, rejeitar, retomar a operação, cancelar, reenfileirar e criar tarefa como Luis exigem terminal interativo; dentro de executor de agente (`MONEYENGINE_EXECUTOR`) sempre recusado. `tasks cancel` deixou de assumir `--by luis`.
- **Motivo:** achado da revisão: um agente sem `--by` agia como Luis. No OpenBot não há hook de guarda; a CLI precisa se defender sozinha.

### D-030. Caminhos protegidos para todos os agentes

- **Decisão:** `PROTECTED_PATHS` na guarda bloqueia escrita de qualquer agente em configs, agents, .claude, .mcp.json, núcleo de packages, tests, workflows e package.json, mesmo dentro do escopo declarado.
- **Motivo:** o Product Developer tinha escopo em `packages/` inteiro e poderia alterar fila, guarda e limites (agente mudando as próprias permissões).

### D-031. Estados Em revisão e Pausada por tarefa

- **Decisão:** etapa com `reviewer` vai para `in_review` e só libera dependentes quando o revisor (outro agente ou o Luis) aceita; recusa volta com motivo e gasta tentativa. Pausa por tarefa preserva o estado anterior (inclusive aguardando aprovação).
- **Motivo:** fila pedida com Em revisão e Pausada; revisão cruzada (Auditor, Designer) sem o executor aprovar a si mesmo.

### D-032. Rotinas declarativas, desligadas e idempotentes por período

- **Decisão:** `configs/routines.json` com 11 rotinas desligadas; `me tick` planeja cada rotina no máximo uma vez por período (`routine:<id>:<período>`) e pula as que dependem de integração não conectada.
- **Motivo:** nada recorrente sem autorização; computador pode estar desligado (atrasa, não duplica).

### D-033. Orchestrator abre workflows oficiais sem tarefa-mãe

- **Decisão:** `workflows plan --by orchestrator` e `planWorkflow` com exceção explícita na fila só para o Orchestrator. Outros agentes seguem exigindo tarefa-mãe e limite de delegação.
- **Motivo:** o teste integrado começa com o Orchestrator criando a tarefa; workflows são roteiros fixos e idempotentes, ainda sob o teto diário de tarefas.

### D-034. Eventos de pagamento deduplicados fora do cofre

- **Decisão:** pacote `packages/commerce` com tabela própria; dedupe por id e por pedido+tipo; evento real recusado enquanto a integração estiver `pending`; comprador só por hash.
- **Motivo:** pedido de deduplicação de pagamentos e de não usar o Obsidian como banco de pagamentos; LGPD.

### D-035. Inteligência de ofertas em pacote próprio com portão de finalista

- **Decisão:** `packages/intel` guarda a régua 0-100 da Etapa 06 (pesos fixos, justificativa obrigatória por critério, confiança separada) e o portão de finalista: nota ≥ 60, confiança diferente de baixa e pelo menos 3 fontes independentes (domínios distintos, sem contar hipóteses). O registro de oportunidades detecta duplicatas por nome ou concorrente principal, mudanças de preço e itens a reavaliar. CLI `me intel`; workflow `offer-intel` e rotina semanal `offer-intel-weekly`, desligada.
- **Motivo:** o pedido proíbe aprovar nota alta com evidência fraca; a regra precisa ser código testado, não opinião do agente. A comparação de nomes é conservadora (Jaccard sobre radicais): sinônimos entre lotes são consolidados à mão na Fase B e registrados em `docs/etapa06/fase-b.json`.

### D-036. Etapa 06 executada por subagentes do projeto na sessão do Claude Code

- **Decisão:** a mineração e a análise da Etapa 06 rodaram com os agentes do MoneyEngine como subagentes do Claude Code (mesmas permissões e prompts de `agents/`), e não pelo OpenBot nem pelo executor da fila.
- **Motivo:** o OpenBot estava fechado (abri-lo exigiria mouse e teclado do Luis, o que o pedido proíbe) e o teto diário do executor (US$ 5) estava esgotado. Os agentes não gravam no cofre nem na fila; o Orchestrator (esta sessão) consolida, registra e cita a origem de cada dado.

### D-037. Fábrica de produtos local-first em `packages/factory`

- **Decisão:** os produtos começam como PWA local-first (dados no aparelho do cliente, backup cifrado com senha, licença Ed25519 conferida offline) e reaproveitam `packages/factory` (dinheiro, taxas versionadas, armazenamento com migrações, backup, licença, PDF, i18n, PWA), sem framework e sem dependências. O webhook da Hotmart fica em `packages/commerce/src/hotmart.ts`, no formato 2.0.0 conferido na documentação oficial.
- **Motivo:** a viabilidade técnica da Etapa 06 mostrou infraestrutura de R$ 0 nos planos gratuitos e custo marginal zero por cliente, o que protege o lucro em produtos de ticket baixo; sem servidor de dados, cai o risco de LGPD e de vazamento. Muda o padrão Next.js da skill de stack para os MVPs.

### D-038. Primeiro produto: b01 (precificação e ficha técnica para confeitaria e food)

- **Decisão:** o Luis escolheu a b01, a opção recomendada em [PRIMEIRO_PRODUTO.md](PRIMEIRO_PRODUTO.md), em 2026-12-13. O MVP (as funções obrigatórias do PRD) é construído e testado localmente nesta etapa e serve também como demonstração da fase 0 de validação. Nada é publicado, vendido ou anunciado sem nova aprovação: a fase 0 (página, conta Hotmart, rede social, contato com pessoas), o enquadramento tributário e o contador continuam pendentes de resposta do Luis.
- **Motivo:** o pedido da Etapa 07 exige produto funcional, não só protótipo, e a demonstração da fase 0 precisa de algo real para mostrar. Construir localmente custa só tempo de IA e reaproveita a fábrica. O critério de validação continua valendo: escalar ou investir em aquisição só com ≥ 5 pré-vendas pagas. A b04 fica como segunda opção.

### D-039. App instalado: atualização avisada, dado fresco pela rede e conta que fecha

- **Contexto:** no teste no navegador da Calda (2026-12-13) apareceram três defeitos que valem para qualquer produto da fábrica: (1) o service worker respondia do cache até o pedido da lista de licenças canceladas, então reembolso e chargeback nunca chegavam ao app instalado; (2) a versão nova ficava esperando sem aviso, e correção só chegava quando a cliente fechasse o app por completo; (3) o custo por porção arredondava as partes e o total separadamente, e a conta mostrada não fechava (0,33 + 0,84 + 0,13 com total 1,29).
- **Decisão:** (1) pedido com `cache: 'no-store' | 'no-cache' | 'reload'` vai à rede primeiro e só usa o cache sem internet; (2) `registerServiceWorker(path, onUpdate)` avisa "Nova versão pronta" e aplica com um clique, pedindo confirmação se houver edição não salva; (3) o custo por porção é a soma das partes já arredondadas para cima. A licença passou a aceitar só base64url canônico.
- **Motivo:** cancelar acesso no reembolso é obrigação comercial; correção de cálculo precisa chegar a quem já instalou; em app de preço, a conta na tela precisa fechar centavo a centavo e nunca subestimar o custo.
- **Alternativas:** `skipWaiting` automático (troca a versão no meio de uma edição); rede primeiro para tudo (perde o uso offline rápido); total pelo valor exato (conta não fecha na tela).
- **Consequência:** testes do service worker simulado, da soma das partes e do base64 canônico; teste de ponta a ponta no navegador da atualização, do uso offline e do cancelamento.

### D-040. Fechamento da Etapa 07: E2E separado, taxa fixa por pedido, revogação que só cresce

- **Contexto:** a auditoria independente da Calda (2026-12-13, [docs/etapa07/auditoria.json](docs/etapa07/auditoria.json)) e o E2E no navegador acharam: a taxa fixa do canal entrava em cada porção e o orçamento de 50 unidades a cobrava 50 vezes (A03); uma cópia velha da lista de cancelamentos podia desfazer um cancelamento (A07); o painel fixo do editor crescia ao perder o foco e cobria o botão no meio do toque, no celular.
- **Decisão:** (1) o E2E com navegador real roda em `npm run e2e:calda`, fora do `npm test` (precisa do Edge e leva cerca de 1 minuto), e também gera as demos e a auditoria axe; (2) a taxa fixa é por pedido: `orderFeeCents` = taxa fixa ÷ (1 − taxas − imposto − margem), somada uma vez; (3) a lista de cancelamentos no app só cresce (união) e `revoked.json` fica fora do pré-cache; cancelamento por engano se resolve com licença nova; (4) no celular, o total do editor fica numa barra fixa de altura constante e o painel completo vai para o fim do formulário; (5) o template de produto já é um PWA da fábrica e o build recusa manifesto com ícone ausente.
- **Motivo:** preço inflado e cancelamento desfeito são falhas comerciais; toque perdido é falha de uso que teste unitário não pega.
- **Alternativas:** E2E dentro do `npm test` (quebraria o check em máquina sem Edge); ratear a taxa fixa por um "tamanho médio de pedido" (exigiria campo novo e chute); "descancelar" licença (abre porta para cópia velha).
- **Consequência:** testes de domínio, serviço, fábrica e CLI cobrindo cada correção; E2E com 14 passos; nova auditoria antes de qualquer venda.

### D-041. Infraestrutura comercial: banco transacional próprio, referência em HMAC e produção só na Etapa 09

- **Contexto:** a Etapa 08 pediu comércio centralizado para vários produtos e marcas, com pedidos, acessos, e-mails, atendimento, tracking e painel, tudo em ambiente de teste. O cofre não pode guardar cliente nem pagamento, e a auditoria da Etapa 07 (A05) mostrou que referência de cliente em sha256 puro do e-mail é reversível por dicionário.
- **Decisão:** (1) `packages/sales` fica **sobre** `packages/commerce` (reaproveita o parser da Hotmart, o token em tempo constante e a licença) e guarda tudo num banco transacional SQLite próprio por ambiente (`data/sales-<ambiente>.sqlite`, fora do Git), com `environment` em cada linha e lançamentos imutáveis; (2) o e-mail do cliente fica **só** nesse banco (necessário para entrega, link de acesso e suporte); consentimento, carrinho, tracking e relatórios usam `customer_ref` = HMAC-SHA-256 do e-mail com segredo local (`data/keys/sales-secret.bin`), o que fecha o A05; (3) a CLI só aceita o ambiente de teste: produção exige as integrações de `INTEGRATION_SETUP.md` conectadas e aprovadas (Etapa 09); (4) aprovar gasto, publicar e mexer em dinheiro continuam na CLI pelo canal humano; o Command Center web só lê, libera acesso com motivo registrado, reprocessa falhas e anota atendimento; (5) e-mail de marketing só é preparado com consentimento **e** link de descadastro assinado (`/descadastro`, HMAC por referência); o descadastro acontece no POST, nunca no GET; o link de entrada da área do cliente segue a mesma regra; (6) pedido em `protest` (reembolso pedido e ainda não decidido na Hotmart) mantém o acesso: ele só cai com reembolso ou chargeback confirmados; (7) retenção mínima: o corpo de webhook com falha é apagado depois de 30 dias, e o e-mail de quem abandonou o carrinho só é guardado com consentimento de marketing.
- **Motivo:** dado de cliente e de pagamento precisa de banco com transação, idempotência e auditoria, não de nota; HMAC com segredo impede reverter a referência sem o servidor; separar ambientes evita que teste vire número de venda.
- **Alternativas:** Supabase desde já (exige conta e não muda o desenho; fica para quando houver hospedagem); guardar só o hash do e-mail (impede entregar e atender); painel web com aprovações (duplicaria o canal humano sem autenticação forte).
- **Consequência:** a hospedagem escolhida na Etapa 09 precisa de disco persistente ou de migração do SQLite para um banco em servidor (Cloudflare D1 ou Postgres); o segredo de vendas precisa de backup junto com o banco, senão as referências deixam de bater.

### D-042. Integrações: status só com teste real, ativação separada da credencial e financeiro bloqueado no código

- **Contexto:** a Etapa 09 pediu uma central de integrações com 8 status, resiliência e segurança, mas sem conta, credencial, gasto nem publicação. O Luis adiou a decisão de hospedagem.
- **Decisão:**
  1. O status mostrado é **calculado**, nunca digitado: variáveis presentes (só nomes) + último teste real registrado em `integration_checks`. Sem teste, no máximo "Disponível para teste". Credencial removida derruba o status.
  2. Ter credencial não liga nada: o uso em fluxo real (enviar e-mail, enviar conversão, sincronizar) depende de `configs/integrations.json`, que só o Luis muda, e tudo começa desligado.
  3. Operações financeiras (gasto, saldo, campanha, reembolso e cupom pela API) são recusadas no código (`blockFinancial`, `BlockedAdsWriter`), mesmo com credencial.
  4. Um cliente HTTP comum (`http.ts`) concentra tempo limite, nova tentativa só quando repetir é seguro, Retry-After, controle de taxa, disjuntor por integração e `redact`.
  5. Envio de e-mail e de conversões são filas no banco de vendas, com idempotência e espera crescente: a venda nunca espera um provedor.
  6. GA4 recebe só identificadores derivados do pedido. Meta recebe compra só com consentimento de marketing, com e-mail em hash, e o corpo é apagado depois do envio.
  7. Os testes usam um servidor HTTP local que imita as respostas documentadas (lidas nas páginas oficiais em 2026-12-13), nunca o serviço real.
- **Motivo:** evitar qualquer "conectado" sem prova; separar ter credencial de decidir usar; impedir gasto por erro de código ou por agente.
- **Alternativas:** SDKs oficiais (dependência de produção, contra a regra do projeto); status manual no catálogo (é o que permitia declarar conexão sem prova); worker separado para as filas (exige hospedagem, que está adiada).
- **Consequência:** a CLI e o servidor precisam do `.env` carregado no processo; filas automáticas exigem rotina ligada pelo Luis; o `.env.example` vem de `me integrations env-example`, porque a regra de permissão bloqueia a leitura de `.env.*`.

### D-043. Anúncios e criativos: tudo em rascunho, nota derivada, pesquisa assistida e publicação bloqueada no código

- **Contexto:** a Etapa 10 pediu um sistema que pesquise, crie, avalie, varie e organize anúncios, com central no dashboard e teste real na Calda, mas sem publicar, sem gastar e sem métricas inventadas.
- **Decisão:**
  1. Pacote novo `packages/marketing` (depende de toolkit, finance, integrations e shared; `sales` passa a depender dele para a central). Banco próprio `data/marketing.sqlite`, separado do banco de vendas.
  2. Fluxo de 17 passos com estado por passo, retomada, no máximo 3 tentativas por passo, "aguardando_agente" sem gastar tentativa e falha isolada por criativo.
  3. Situação e nota de criativo são **calculadas** (12 critérios e conformidade), nunca digitadas; aprovar exige nota e é recusado para reprovado. Aprovado significa liberado para campanha em rascunho.
  4. Conformidade bloqueia escassez, resultado, depoimento, superlativo sem prova, promessas proibidas do produto e marca de terceiro sem aviso; entende negação honesta. O bloqueio não pode ser desligado na configuração.
  5. Inteligência de concorrentes é **assistida**: links oficiais e registro com paráfrase, data e fonte. Sem raspagem, sem login, sem estimar métrica de concorrente.
  6. Campanhas só como rascunho; orçamento é proposta derivada do CAC máximo; `publishCampaign` sempre falha (`BlockedAdsWriter`, `blockFinancial`). Recomendações de otimização têm `executes: false`.
  7. Produção local e gratuita (Playwright, FFmpeg, voz do Windows); provedor pago fica pendente e o teto de custo por execução é 0 até o Luis aprovar outro.
  8. UGC só como roteiro, para pessoa real com uso real e parceria declarada; nunca vira depoimento.
  9. A central no Command Center serve arquivos só por id do criativo, com o caminho conferido dentro de `products/<p>/marketing`.
- **Motivo:** impedir que algo saia do rascunho por erro de código ou de agente; evitar "aprovado" ou "vencedor" sem prova; respeitar termos das plataformas e direito autoral dos concorrentes.
- **Alternativas:** raspagem da Ad Library (contra os termos; a API oficial exige conta e verificação); IA generativa paga para imagem e vídeo (custo sem aprovação); guardar criativos no cofre (cofre não é banco de mídia); campanha criada pausada na plataforma (já exigiria conta e chave com permissão de escrita).
- **Consequência:** materiais ficam versionados no repositório (`products/<p>/marketing`); publicar e medir de verdade exige Meta Pixel/CAPI, conta de anúncios e a Etapa 11.


### D-044 · 15/12/2026 · Isolamento financeiro e homologação

Os relatórios de vendas em teste usam o livro da própria base. A liquidação usa extratos imutáveis associados aos lançamentos, sem editar o histórico ou misturar o banco operacional real. Chaves temporárias do navegador são geradas em memória, com chave pública em cópia do build. O endpoint de revogação exige roteamento em homologação. Nenhuma alteração da autorização financeira.

### D-045 · 15/12/2026 · Memória portátil única e diagnóstico separado do executor

- **Decisão:** a memória operacional é uma só: a cópia local `data/MoneyEngine Brain` (fora do Git) ou, se configurado, o cofre externo em `MONEYENGINE_BRAIN_PATH`, que tem precedência e nunca é alterado pela instalação. `resources/brain` (versionado) é só a base de instalação; modelos e perfis são gerados por código a partir de `packages/memory` e `agents/`. Transferência entre computadores por pacote `*.me-brain.json` com hash no nome, filtros de conteúdo sensível, inclusão explícita de notas novas ou editadas e restauração só em pasta nova. Junções, atalhos e vínculos físicos são recusados no cofre.
- **Diagnóstico do Claude Code:** `--version` prova instalação, `auth status` (lendo só `loggedIn`) prova identidade, e só uma tarefa concluída pela fila prova invocação. Instalado sem login é falha `auth`.
- **Motivo:** o cofre original não foi encontrado nos locais autorizados; evitar duas fontes de verdade, vazamento de dado pessoal e diagnóstico falso de executor.
- **Alternativas:** versionar o cofre inteiro (risco de dado sensível e conflito); copiar `data/` entre contas (leva bancos e credenciais).
- **Consequência:** colaborador novo roda `npm run setup`; memória antiga não é inventada; notas editadas só viajam com revisão explícita.

### D-046 · 17/12/2026 · Etapa 12.2: restauração que não desfaz revogação, rodada filtrada e LF no Git

- **Restauração da Calda:** `restoreSnapshot` une a lista de revogação do aparelho com a do backup e mantém a licença ativa quando o backup não traz licença. Motivo: o Product Developer provou pela fila que restaurar um backup antigo reativava um código cancelado (mesmo princípio da D-040: revogação só cresce). Testes em `products/b01-confeitaria/test/services.test.ts` reprovam sem a correção.
- **Execução por rodada:** `me run --run <runId>` (e `claim({ runId })`) restringe o despacho a uma rodada de workflow. Motivo: em 17/12 uma tarefa pronta da Etapa 05 entrou num lote filtrado só por agente.
- **Memória:** `me brain merge-base [--apply]` copia ao cofre externo só as notas da base que faltam, sem sobrescrever, com o filtro de dado sensível; `--apply` só no terminal interativo do titular. A escolha da memória oficial e do modo de transporte entre computadores continua com o titular (HUMAN_ACTIONS A1).
- **Git:** `.gitattributes` com `* text=auto eol=lf` e binários marcados. Motivo: um clone limpo no Windows (`core.autocrlf=true`) falhava no lint com 281 erros.
- **Alternativas descartadas:** limite técnico de aparelhos (exige ativação online e é decisão comercial); renomear agentes do OpenBot pelo código (os nomes vivem no app; mudar `openbotName` para nomes genéricos arriscaria colidir com agentes de outros projetos no mesmo OpenBot).

### D-047 · 18/12/2026 · Revisão pós-auditoria: score sem arquivo, parcial visível e Claude desktop detectado

- **`me intel score --data` e `--file -`:** papéis sem escrita no disco, e cuja guarda barra redirecionamento, pontuam pela régua oficial com o JSON entre aspas simples. Motivo: a nota da B01 ficou duas vezes como soma manual.
- **Entrega parcial:** continua liberando as dependentes (comportamento anterior), mas evento, `workflows status` e relatório mostram "parcial". Se deve travar a rodada fica com o titular (HUMAN_ACTIONS A11).
- **Claude Code do app desktop:** sem `CLAUDE_CLI_PATH`, o MoneyEngine usa `~/.local/bin` ou a versão mais nova em `%APPDATA%\Claude\claude-code`. Motivo: o caminho muda a cada atualização do app, e um valor fixo quebrou o executor em 18/12.

### D-048 · 18/12/2026 · Lançamento da Calda num contêiner Node com disco persistente

- **Decisão (proposta técnica; contratar é do Luis):**
  - o servidor de vendas sobe em produção como está: Node 24 e SQLite;
  - um contêiner (`Dockerfile`) com disco persistente em `/data`;
  - recomendação: Railway Hobby (cerca de US$ 5/mês); alternativa Fly.io (região São Paulo). Guia: [docs/lancamento/hospedagem.md](docs/lancamento/hospedagem.md).
- **Modo de produção:** `me sales serve --env producao` só sobe com:
  - `SALES_PRODUCTION_APPROVED=sim`;
  - `SALES_PUBLIC_URL` em HTTPS;
  - `HOTMART_WEBHOOK_HOTTOK`.

  Ao subir, lista o que ainda impede vender (`AINDA NÃO VENDE`).
- **Outras mudanças do modo de produção:**
  - com HTTPS, toda resposta leva HSTS;
  - para com SIGTERM;
  - esvazia a fila de e-mail a cada minuto, só com `email.enabled` e a chave do Resend.
- **IP do visitante atrás do proxy:** vem do cabeçalho que a própria hospedagem grava (`SALES_CLIENT_IP_HEADER`: `x-real-ip` na Railway, `fly-client-ip` na Fly.io), nunca de `x-forwarded-for`. Motivo: sem isso, o limite de tentativas valeria para todos os visitantes juntos, inclusive o webhook. A documentação oficial da Fly.io mostra que o último item do `x-forwarded-for` é o IP do app, então a regra "último item" que cheguei a escrever estava errada e foi trocada antes do commit.
- **Licença de produção:**
  - par próprio (`me products license keygen <slug> --env producao`), criado uma vez e nunca sobrescrito;
  - privada no segredo `LICENSE_PRIVATE_KEY_<APP>` da hospedagem;
  - pública em `src/config.producao.ts`, que o build de produção (`--env producao`) põe no lugar de `config.ts` e recusa com PENDENTE ou com a chave de teste.
- **App no mesmo endereço:** o servidor serve o build em `/apps/<app>/`, onde o `./revoked.json` do app já era atendido dinamicamente. O link de acesso do e-mail passa a ser absoluto.
- **Alternativas descartadas:**
  - Cloudflare Workers + D1: reescrita assíncrona do banco e do uso de arquivos antes da primeira venda;
  - servidor virtual: manutenção de sistema, HTTPS e backup;
  - túnel do PC: vendas param com o PC desligado.
- **Não testado:** `docker build` (não há Docker nesta máquina), o entrypoint em Linux e a hospedagem real. A imagem foi simulada copiando exatamente os mesmos arquivos.
