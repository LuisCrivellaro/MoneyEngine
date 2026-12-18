# Lançamento da Calda · 18/12/2026 (prevalece sobre o resto)

Branch `lancamento/calda`, commit local sem push.
- Produção do servidor de vendas pronta no código (D-048).
- Guias em `docs/lancamento/`:
  - `hospedagem.md`: Railway ou Fly.io, Dockerfile e variáveis;
  - `politica-financeira.md`: proposta;
  - `homologacao.md`: prontidão e 12 passos.
- O próximo movimento é do Luis: decisões comerciais, contas, chave de licença de produção e aprovação da política.
- Não ligar `SALES_PRODUCTION_APPROVED`, `email.enabled` nem checkout real sem autorização expressa.

# Etapa 12.2 · 17/12/2026 (Claude Code, máquina do titular)

Esta seção prevalece sobre as abaixo. Relatório: [ETAPA_12_2_REPORT.md](ETAPA_12_2_REPORT.md). Pedido: [ETAPA_12_2.md](docs/prompts/retomada/ETAPA_12_2.md). **NO-GO.**

- Máquina: tem o cofre original (`MONEYENGINE_BRAIN_PATH`), Claude Code 2.1.347 **logado** (fora do PATH: passe `CLAUDE_CLI_PATH`), OpenBot instalado (9 agentes com nome fora do padrão), `gh` logado.
- Feito: rodada `homologacao-12-2` 13/13 pela fila real; troca de celular; correções de restauração da Calda (D-046), `--run`, canal humano (A1), cancelamento protegido (A2), `brain merge-base`, `.gitattributes`; documentos em `docs/etapa12-2/`.
- 18/12: revisão pós-auditoria feita (ver CHECKPOINT e AUDIT_REPORT). Claude Code achado sozinho; não precisa de `CLAUDE_CLI_PATH`.
- Pendente técnico: URL do anúncio da Doonly e justificativa da nota de demanda (Offer Hunter), fontes InfinitePay/Loggi/Nuvemshop (Market Researcher); restos de M1/M2 (refazer `offer.triage` com fonte), reauditar inventário de criativos e concorrência, prova do OpenBot.
- Pendente humano: [HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md). Commits locais sem coautoria de IA; push só com autorização.
- A fila real tem 6 tarefas abertas do teste da Etapa 05, de 13/12 (1 pronta do Auditor, 1 em revisão, 3 bloqueadas, 1 falha): triar com o titular, não executar em lote. Use sempre `me run --run <runId>`.

## Retomada autorizada · 15/12/2026

O titular confirmou a identidade Git e autorizou commit e pull, sem push. A pausa de uso foi suspensa. A única referência remota encontrada foi main em b860809, ancestral dos dois commits locais. Brain verificado com 58 notas e fila calda-12-1 em 13/13. Seguir as correções do [roteiro](docs/prompts/retomada/ETAPA_12_1_CONTINUACAO.md). **NO-GO.**

# Etapa 12.1 executada localmente · 15/12/2026 (sessão Claude Code)

Esta seção prevalece sobre todas as abaixo. Relatório: [ETAPA_12_1_REPORT.md](ETAPA_12_1_REPORT.md). Ações do titular: [HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md). Instalação: [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md). **NO-GO.**

- Feito: portabilidade testada (10 testes) e endurecida (nota editada só sai com `--include`); diagnóstico do Claude Code separa instalação, login e invocação; OpenBot preparado sem `--apply`; ensaio `calda-12-1` 13/13 pela fila isolada (1–3 por subagente genérico com a definição do papel, 4–13 pelo tipo nativo `.claude/agents`); aprendizado registrado no Brain local; `npm run check` 420/420; e2e Calda 14/14 e vendas 20/20; mídias decodificadas e medidas.
- **Não commitado, por instrução do titular nesta sessão: não fazer commit, push nem pull sem nova ordem dele.** Ao commitar no futuro, o titular pediu que não haja linha de coautoria do Claude, e a identidade Git desta máquina precisa ser confirmada com ele.
- Pendente técnico: 3 achados médios do Auditor (fórmula da peça/copy sem imposto, sensibilidade R$ 29/39/97, rascunho de suporte não salvo). `gh` ausente.
- Pendente humano: login do Claude CLI, decisão sobre a memória, preço/termos, Hotmart, hospedagem, domínio, e-mail, contabilidade, OpenBot.

## Registro do início da 12.1 (Codex)

Esta seção era a vigente antes da sessão acima. A branch de trabalho é `continuidade/homologacao-calda`. Preservar `91e809e` e `1678301`, sobre a base `b860809`. **NO-GO.** A autorização é local para a Etapa 12.1, sem push, merge, gasto, publicação ou Etapa 13. O pedido integral está em [ETAPA_12_1.md](docs/prompts/retomada/ETAPA_12_1.md).

- Não localizamos o cofre original entre os materiais autorizados. Reconstrução parcial a partir do Git em `resources/brain` mais modelos e perfis gerados. `npm run setup` instalou 58 notas na pasta ignorada `data/MoneyEngine Brain` e confirmou 12 definições sincronizadas, 15 workflows de catálogo, acesso ao SQLite e Node 24.22.1. O caminho configurado explicitamente tem prioridade. Nunca sobrescrever nem importar cofre pessoal.
- `npm run typecheck`, `brain recall "Calda"` e `node packages/cli/test/e2e/ensaio.ts status` funcionaram. A fila do ensaio estava vazia. Seu roteiro foi preparado, sem comprovação de execução dos agentes. Claude Code 2.1.314 foi detectado no perfil local sem login. OpenBot não localizado. Não confundir definição, acesso, login e execução.
- Próximo trabalho em ordem de segurança. Testar a transferência e o isolamento usando dados temporários, corrigir o diagnóstico de autenticação do Claude Code e rever os escopos de escrita. Validar ferramentas, preparar o OpenBot sem ativá-lo e executar o ensaio pela fila com os papéis reais. Auditar a Calda, a mineração, as mídias, os cenários, as integrações e as 13 etapas. Repetir regressão, atualizar a documentação requerida, revisar o diff inclusive novos arquivos e só então concluir o commit local.
- Os resultados 409, 14 e 20 pertencem à revisão anterior. Não os apresentar como validação deste trabalho. Manter separadas as suítes. Há material de implementação ainda em revisão na árvore local. Usar esta cópia de trabalho, pois o GitHub e o ZIP anterior não contêm esta etapa completa.

## Registro anterior a 12.1

# Retomada local · 15/12/2026

Esta seção prevalece sobre os registros históricos abaixo. Base b860809, branch continuidade/homologacao-calda. **NO-GO**. A fila recebida está em docs/prompts/retomada, na ordem 09, 10, 11 e 12. As versões 09 e 10 diferem das usadas na implementação anterior. A etapa 13 exige autorização própria.

Instalação em cópia nova: Node 24, npm ci, npm run me -- status, npm run me -- doctor --strict. Para os testes de navegador, Edge ou MONEYENGINE_BROWSER_PATH e ME_E2E_TEMP=1. Execute npm run check, npm run e2e:calda e npm run e2e:sales. Não sobrescreva data/ de outra instalação. A cópia local não inclui a memória original, as identidades de agentes ou o banco operacional da outra máquina. Restaurar apenas MoneyEngine Brain e definir MONEYENGINE_BRAIN_PATH localmente antes de registrar aprendizados. Nunca importar o cofre pessoal. Ver .env.example e SETUP_INTEGRATIONS.md. Nenhum segredo no Git.

Situação atual: produto Calda em teste. [Checklist de 13 etapas](PRODUCTION_READINESS.md) e [auditoria](ETAPA_12_REPORT.md). 409 testes, 14 passos da Calda e 20 comerciais aprovados localmente. A Etapa 11 tem painel, extrato e projeções em teste. Ver [manual financeiro](ETAPA_11_REPORT.md). A Etapa 12 continua aberta por bloqueios externos. Não ativar rotinas, publicar, gastar ou enviar mensagens.

Retomar a recuperação do cofre e da execução original (01 e 05). Avançar em 09 com cadastro do titular e hospedagem de homologação. Depois validar os materiais em docs/etapa10 e products/b01-confeitaria/marketing/complemento, conciliar dados e repetir 12. [Checklist de lançamento](GO_LIVE_CHECKLIST.md). O CLI de vendas aceita somente teste. O endereço local padrão é http://127.0.0.1:4180/admin/financeiro após npm run me -- sales serve. Gerar acesso administrativo somente no terminal do titular. O relatório de encerramento é npm run me -- sales report --period monthly --json. Manter os dados originais separados, sem copiar os bancos de teste por cima da instalação anterior.

### Histórico anterior

---

# AI_HANDOFF (atualizado em 2026-12-14, oitava sessão)

## Etapa 10 (anúncios e criativos): CONCLUÍDA TECNICAMENTE, tudo em rascunho
Prompt palavra por palavra: docs/prompts/ETAPA_10_PROMPT.md. Relatório: ETAPA_10_REPORT.md. Guia: docs/marketing.md. Decisão: D-043.

### Feito
- packages/marketing:
  - brief.ts (ficha com fontes; usa o tema principal do tokens.css);
  - intel.ts (inteligência assistida, oportunidades, ressalvas);
  - frameworks.ts (11, escolha por encaixe);
  - compliance.ts (entende negação honesta);
  - scoring.ts (0-100, 12 critérios, originalidade por parte do texto);
  - variations.ts (A/B, z-test, sem vencedor sem amostra);
  - campaigns.ts (rascunho; publishCampaign sempre falha);
  - optimization.ts (executes: false);
  - providers.ts e producer.ts (render local);
  - pipeline.ts (17 passos, retomada, falha isolada, teto de custo);
  - store.ts (data/marketing.sqlite, versões).
- CLI `me marketing` (packages/cli/src/marketing.ts); configs/marketing.json.
- Command Center > Central de anúncios (packages/sales/src/admin-ads.ts, 14º módulo): rota de arquivo por id com Range, ações com CSRF.
- Calda: products/b01-confeitaria/marketing/ (brief, intel, content, assets, library.json): 20 criativos, nota de 80 a 99, campanha em rascunho aguardando o Luis.
- Agentes especializados + agents sync; workflow creative-production aponta para `me marketing run`; me-marketing em configs/tools.json.
- Testes: npm run check 384/384; npm run e2e:sales 20/20, axe em 28 telas.

### Pendente
1. Luis: preço (hipótese), checkout real, Meta Pixel/CAPI e consentimento, revisar e aprovar criativos no painel, política financeira.
2. Achado competitivo para o Luis: Doonly anuncia app com pagamento único de R$ 17 (Meta Ad Library, 2026-12-14).
3. Técnico: duração da narração por cena; exercitar market.ads_intel e copy.ugc pela fila com executor real; ligar MetaAdsReader ao recommend quando houver conta.
4. **Etapa 11 não iniciada**: só com o prompt do Luis.
5. Servidor de vendas: a sessão anterior encerra o que abriu; para avaliar, `npm run me -- sales serve` e `/admin/anuncios`.


## Etapa 09 (conexão de contas e integrações): CONCLUÍDA TECNICAMENTE, sem conexão operacional
Prompt palavra por palavra: docs/prompts/ETAPA_09_PROMPT.md. Relatório: ETAPA_09_REPORT.md. Guia do Luis: SETUP_INTEGRATIONS.md. Guia técnico: docs/integrations.md. Decisão: D-042.

### Feito
- packages/integrations:
  - http.ts: retry seguro, Retry-After, taxa, disjuntor, redact;
  - adaptadores Resend, Hotmart API (OAuth, sandbox), Meta (CAPI e insights), GA4;
  - probes.ts: teste real de conexão;
  - settings.ts + configs/integrations.json: tudo desligado; bloqueio financeiro;
  - registry.ts com 17 integrações e deriveConnection (8 status).
- packages/sales:
  - tabelas integration_checks, email_sends e conversion_jobs;
  - integrations.ts: outbox real, fila de conversões, alertas, notifyOps;
  - conversions.ts;
  - GET /saude;
  - evidência do hottok real;
  - Command Center > Integrações (13º módulo).
- CLI: me integrations status|check|env-example|send-emails|conversions|sync-hotmart|meta-insights|alerts.
- Testes:
  - npm run check 345/345;
  - npm run e2e:sales 20/20 (axe em 22 telas);
  - me integrations check --all: Obsidian e GitHub PASSOU; OpenBot FALHOU (app fechado); o resto não testado por falta de credencial.
- Servidor de vendas reiniciado com o código novo (aba de terminal "servidor de vendas", 127.0.0.1:4180).

### Conectado de verdade
Só o cofre e o GitHub. Nenhuma conta foi criada e nenhuma credencial foi usada.

### Pendente
1. Luis seguir SETUP_INTEGRATIONS.md na ordem:
   - OBRIGATÓRIAS: hospedagem e domínio; Hotmart; webhook; Resend; teste real de compra;
   - OPCIONAIS: Hotmart API; GA4; alertas;
   - FUTURAS: Meta, anúncios, WhatsApp.
2. .env.example: a regra de permissão proíbe ler .env.*. O Luis copia a saída de `npm run me -- integrations env-example`.
3. Depois da hospedagem decidida: adaptar o banco (D1 é assíncrono), deploy com aprovação, banner de consentimento antes de pixel no navegador.
4. Rotinas para send-emails, conversions e alerts --notify (ligar só com o Luis).
5. Reauditoria independente (Etapa 08 + central nova).
6. Pendências antigas do Luis (CHECKPOINT): fase 0, tributação, termos, Etapa 05.
7. **Etapa 10 não iniciada**: só com ordem do Luis.

---

# AI_HANDOFF: continuidade do MoneyEngine

> Atualizado em 2026-12-13 (sexta sessão): **Etapas 06, 07 e 08 concluídas (08 só em ambiente de teste)**; estado mais recente no topo deste arquivo.
> Este arquivo é a fonte de continuidade para qualquer IA (Claude, ChatGPT, Codex). Leia-o inteiro antes de agir.
> Seção "Estado atual" e "Próximos passos" refletem o último ponto salvo; confira `git log -5` para ver o commit mais recente.

## 0. Fila de tarefas em execução (ler primeiro)

Atualizado em 2026-12-13, quarta sessão. Regra do Luis: seguir a fila de forma autônoma e contínua; encerrar só quando tudo estiver concluído e testado, ou quando o consumo de créditos chegar a 90%. Sem acesso ao consumo, fazer commits, pushes e atualizações periódicas deste arquivo. Pedir a intervenção dele só quando indispensável.

**Prompts originais, palavra por palavra:** [docs/prompts/ETAPA_06_PROMPT.md](docs/prompts/ETAPA_06_PROMPT.md), [docs/prompts/FILA_E_ETAPA_07_PROMPT.md](docs/prompts/FILA_E_ETAPA_07_PROMPT.md) e [docs/prompts/ETAPA_08_PROMPT.md](docs/prompts/ETAPA_08_PROMPT.md). Eles valem acima dos resumos abaixo.

1. **Etapa 06: mineração real de ofertas e inteligência comercial: CONCLUÍDA** ([ETAPA_06_REPORT.md](ETAPA_06_REPORT.md)).
2. **Etapa 07: primeiro produto digital: CONCLUÍDA** ([ETAPA_07_REPORT.md](ETAPA_07_REPORT.md)). Calda (b01) funcional, 258 testes, E2E 14/14, auditoria aprovada com ressalvas; estado em [products/b01-confeitaria/HANDOFF.md](products/b01-confeitaria/HANDOFF.md). Não validada comercialmente; nada publicado.
3. **Etapa 08: infraestrutura comercial e automação de vendas: EM ANDAMENTO** (prompt em `docs/prompts/ETAPA_08_PROMPT.md`; tudo em ambiente de teste, sem conta, cobrança, e-mail real nem publicação). Fila e regra do Luis: execução contínua; sem acesso ao consumo de créditos, commits e atualizações periódicas deste arquivo; decisões que dependem do Luis ficam para o fim (pedido dele em 2026-12-13).

### 0.0 Estado exato

**Etapa 06 (pronta, dados em `docs/etapa06/`):**
- Fase A 63 oportunidades, Fase B 20, Fase C 10 (`fase-c/b01..b10.json`), Fase D 3 finalistas (`fase-d.json`): **b04 63, b01 61, b05 60** (b01 era 64 e caiu na auditoria).
- `financeiro.json` (10 × 3 cenários, Analista Financeiro), `funil-finalistas.json` (Copywriter), `trafego-validacao.json` (Gestor de Tráfego), `auditoria.json` (Auditor: aprovado com ressalvas, 15 achados, todos corrigidos menos A13, que é de licenças no desenvolvimento).
- Recomendação: **b01 como experimento de validação quase sem custo; b04 como segunda opção (depende de revisão jurídica e sanitária não cotada)**. Critério da fase 0: ≥ 5 pré-vendas pagas e, além disso, ≥ 8 pré-vendas ou ≥ 40 cadastros e 5 conversas.
- Cofre: 10 ofertas, 10 concorrentes, mercado, relatório financeiro, auditoria, decisão pendente (status `proposta`) e 6 aprendizados. Validador: nenhum erro.

**Etapa 07 (concluída):** fábrica (`packages/factory`, template PWA, `products new/icons/build/serve/license`), Calda em `products/b01-confeitaria` (app, demos, suporte, termos preliminares), E2E `npm run e2e:calda`, auditoria em `docs/etapa07/auditoria.json`, decisões D-038 a D-040. `npm run check`: 258/258.

**Etapa 08, na ordem do prompt:** comércio centralizado para vários produtos e marcas; fábrica de páginas de vendas e funis; Hotmart preparada (sem conexão); pagamentos seguros (idempotência, fora de ordem, reconciliação); entrega automática e área de membros; ofertas complementares, e-mails e recuperação de carrinho; atendimento, tracking e Command Center; workflow de lançamento, finanças, idiomas; segurança; `INTEGRATION_SETUP.md`; 20 E2E; `ETAPA_08_REPORT.md` (22 seções); README, ARCHITECTURE, ROADMAP, CHECKPOINT, DECISIONS. Incluir A05 da auditoria (HMAC no buyerRef).

**Para o fim (decisões do Luis):** ver CHECKPOINT, pendência 0.

**Como os agentes rodam:** subagentes do projeto chamados pelo Claude Code (D-036). Eles rodam em segundo plano; o JSON de cada um se extrai do transcript em `~/.claude/projects/<projeto>/<sessão>/subagents/agent-<id>.jsonl`. Pesquisadores que batem no limite de 40 passos entregam o que têm se receberem uma mensagem pedindo a entrega. Os agentes não gravam no cofre nem na fila; quem consolida e registra é a sessão principal.

**Cuidados aprendidos:** não gravar URL de exemplo como evidência; conferir a soma das notas; datar cada avaliação e queixa usada como evidência; ao achar ferramenta grátis de um concorrente grande, abrir a seção inteira de materiais grátis dele; status das notas do cofre seguem o validador (`node .brain/me-brain.mjs validar` dentro do cofre); `me intel score --file` só aceita arquivo dentro do repositório (use `data/tmp/`, ignorado).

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
| 06 Mineração real de oportunidades para o 1º produto | concluída (`ETAPA_06_REPORT.md`) |
| **07 Primeiro produto e fábrica** | **em andamento; produto aguarda decisão do Luis** |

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
