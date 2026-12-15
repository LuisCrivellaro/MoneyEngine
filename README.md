# MoneyEngine

> **Discover. Build. Sell. Scale.**

Operação de produtos digitais tocada por uma equipe de agentes de IA e supervisionada por uma pessoa. Os agentes encontram oportunidades, validam, constroem, vendem e analisam o resultado. Gasto, publicação e contato com clientes passam sempre pela aprovação humana.

**Estado em 15/12/2026** · Calda em teste, produção bloqueada. Consulte [as 13 etapas](PRODUCTION_READINESS.md) e [a retomada](AI_HANDOFF.md) antes de usar os registros históricos.

**Histórico da Etapa 03, 2026-12-13** fundação técnica pronta e testada; equipe de 12 agentes definida (prompts, skills, permissões, subagentes do Claude Code, instruções do OpenBot), protocolo de comunicação, controles financeiros e workflow comercial de 16 etapas testados com dados de teste. **Nenhum agente executou trabalho real ainda** (OpenBot fechado e agentes ainda não criados no app; a chamada real ao Claude Code bateu no limite de uso da conta). Nenhum produto, integração comercial ou venda. Veja [Estado das funcionalidades](#estado-das-funcionalidades).

## Sumário

- [Identidade e objetivos](#identidade-e-objetivos)
- [Arquitetura](#arquitetura)
- [Equipe de agentes](#equipe-de-agentes)
- [Fluxo operacional](#fluxo-operacional)
- [Tecnologias](#tecnologias)
- [Integração com o MoneyEngine Brain (Obsidian)](#integração-com-o-moneyengine-brain-obsidian)
- [Instalação e uso](#instalação-e-uso)
- [Configuração do ambiente](#configuração-do-ambiente)
- [Segurança](#segurança)
- [Estado das funcionalidades](#estado-das-funcionalidades)
- [Limitações conhecidas](#limitações-conhecidas)
- [Roadmap](#roadmap)
- [Licença](#licença)

## Identidade e objetivos

MoneyEngine é uma empresa digital enxuta: uma pessoa no controle e agentes especializados fazendo o trabalho repetitivo. Marca própria, sem exposição pessoal do fundador.

Objetivos comerciais:

- Encontrar ofertas digitais com demanda comprovada e validá-las antes de construir.
- Desenvolver produtos originais (software, apps, templates, automações) reaproveitando componentes.
- Vender por funis próprios com checkout de terceiros (Hotmart), entrega automática e pós-venda.
- Medir **lucro real**, não faturamento: taxas, impostos, reembolsos, anúncios, IA e infraestrutura entram na conta.
- Escalar só o que der lucro, primeiro no Brasil e depois em outros mercados.

Princípios: lucro real acima de faturamento; validação antes de desenvolvimento; automação; produtos originais; reutilização; baixo custo; segurança desde o início; decisões por dados; aprendizado contínuo; documentação objetiva; testes obrigatórios; transparência comercial; controle humano sobre gastos. Detalhes em [CLAUDE.md](CLAUDE.md).

## Arquitetura

Um único pacote Node.js/TypeScript com módulos internos. Sem servidor, sem banco externo e sem dependência de produção nesta etapa. Detalhes e motivos em [ARCHITECTURE.md](ARCHITECTURE.md) e [DECISIONS.md](DECISIONS.md).

```
MoneyEngine/
├── agents/<id>/agent.json     definição dos 12 agentes (fonte única)
├── workflows/<id>/workflow.json  10 fluxos de trabalho (etapas → tarefas)
├── configs/operation.json     limites da operação, aprovação e finanças
├── packages/
│   ├── shared/        erros, validação, mascaramento de segredos, escrita atômica, locks, config, logs
│   ├── memory/        acesso seguro ao MoneyEngine Brain (ler, buscar, lembrar, registrar)
│   ├── core/          registro de agentes, fila de tarefas (SQLite), runner, workflows
│   ├── finance/       ledger imutável, resumo financeiro, guarda de orçamento
│   ├── integrations/  contratos (checkout, entrega, anúncios, e-mail, executor) e situação de cada integração
│   ├── commerce/      eventos de pagamento, webhook da Hotmart, licenças
│   ├── sales/         vendas (Etapa 08): páginas, pedidos, entregas, área do cliente, e-mails, Command Center web
│   └── cli/           comando `me`: a central de comando atual
├── products/_template/        modelo de produto (cada produto isolado em products/<slug>)
├── apps/command-center/       guia do Command Center web (o código fica em packages/sales)
├── docs/                      protocolos, modelo de dados, comércio, fábrica de produtos
├── tests/                     testes de estrutura e proteção de arquivos sensíveis
└── data/, logs/               locais e ignorados pelo Git
```

Onde cada informação mora, sem duplicar:

| O quê                                                                                           | Onde                                                  |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Código, configuração, documentação técnica                                                      | GitHub (este repositório)                             |
| Conhecimento operacional: pesquisas, ofertas, decisões, aprendizados, experimentos, checkpoints | MoneyEngine Brain (Obsidian)                          |
| Dados transacionais e financeiros: tarefas, vendas, custos                                      | Banco: SQLite local hoje, Postgres/Supabase no futuro |

## Equipe de agentes

Cada agente tem fonte única em `agents/<id>/`: `agent.json` (cargo, missão, competências, responsabilidades, entradas, saídas, permissões, limitações, critérios de qualidade e conclusão, KPIs, regras de aprovação, tratamento de erros, protocolos, modelo e ferramentas) e `prompt.md` (método de trabalho específico). Dela saem os subagentes do Claude Code (`.claude/agents/`, `me agents sync`) e as instruções do OpenBot (`me openbot setup`). Todos estão `configuring`: definidos e testados, sem execução real ainda. Detalhes em [agents/README.md](agents/README.md); protocolo em [docs/agent-protocol.md](docs/agent-protocol.md); OpenBot em [docs/openbot.md](docs/openbot.md); ferramentas por agente em [docs/skills-mcp-matrix.md](docs/skills-mcp-matrix.md).

| Agente            | id                  | Responsabilidade                                                 |
| ----------------- | ------------------- | ---------------------------------------------------------------- |
| Orchestrator      | `orchestrator`      | Coordena prioridades, fila e relatórios; pede aprovações ao Luis |
| Offer Hunter      | `offer-hunter`      | Minera e tria ofertas com sinais de demanda                      |
| Market Researcher | `market-researcher` | Pesquisa mercado e concorrência e valida ofertas                 |
| Product Developer | `product-developer` | Constrói e mantém produtos e componentes reutilizáveis           |
| Designer          | `designer`          | Marca, interfaces e páginas                                      |
| Copywriter        | `copywriter`        | Páginas de vendas, e-mails e anúncios, sem promessas enganosas   |
| Creative Producer | `creative-producer` | Roteiros, imagens e vídeos com direitos de uso                   |
| Traffic Manager   | `traffic-manager`   | Planeja e analisa campanhas; propõe orçamento, não gasta         |
| Organic Growth    | `organic-growth`    | SEO, redes sociais e comunidades                                 |
| Customer Success  | `customer-success`  | Base de respostas, feedback e recuperação                        |
| Financial Analyst | `financial-analyst` | Resultado real, lucratividade e checagem de orçamento            |
| Auditor           | `auditor`           | Segurança, conformidade e qualidade                              |

## Fluxo operacional

```
Mineração → Validação → Desenvolvimento → Funil → Criativos → Campanha/Orgânico → Vendas e entrega → Suporte → Análise financeira → Otimização → Escala
```

O fluxo completo é o workflow `commercial-cycle` (16 etapas, com dois portões do Luis: aprovar o produto e autorizar publicação e gasto, sempre depois da auditoria). Cada fase também é um workflow em `workflows/` (offer-mining, market-validation, product-development, funnel-creation, creative-production, campaign-management, organic-growth, sales, customer-support, financial-analysis). `me workflows plan <id>` transforma o workflow em tarefas reais na fila, com dependências entre etapas. Etapas com ação sensível (publicar, gastar, criar conta) ficam em `awaiting_approval` até o Luis aprovar.

A fila garante: dependências, prioridade, execução paralela com limites por agente e global, tentativas limitadas com espera crescente, recuperação de tarefas cujo worker caiu, cancelamento em cascata, pausa geral da operação, idempotência e histórico de eventos. Proteções contra laços de agentes: profundidade máxima de delegação, limite de subtarefas, limite diário de tarefas e dependências só para tarefas já existentes (ciclos impossíveis). O runner só executa agentes com executor real registrado; nada é simulado. Protocolo completo em [docs/task-protocol.md](docs/task-protocol.md).

## Tecnologias

| Escolha                       | Uso                                                           | Por quê                                                                                  |
| ----------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Node.js 24 + TypeScript       | Todo o código                                                 | Node roda TypeScript direto e já traz SQLite e test runner: zero dependência de produção |
| `node:sqlite`                 | Fila de tarefas e ledger local                                | Sem servidor; transações reais; migra para Postgres depois                               |
| `node:test`                   | Testes                                                        | Embutido                                                                                 |
| Biome                         | Lint e formatação                                             | Uma ferramenta só, rápida                                                                |
| Obsidian (MoneyEngine Brain)  | Memória operacional                                           | Markdown legível por pessoas e agentes; Bases nativo                                     |
| Claude Code                   | Desenvolvimento e execução de agentes                         | Hooks, skills e subagentes do projeto em `.claude/`                                      |
| OpenBot                       | Executor principal dos agentes, painel e rotinas              | Agentes criados no app; instruções e skills geradas pelo MoneyEngine                     |
| GitHub + Actions              | Código e CI                                                   | CI definido em `.github/workflows/ci.yml`                                                |
| Hotmart (planejado)           | Checkout, Pix/cartão, área de membros, assinaturas, afiliados | Evita construir pagamentos e área de membros                                             |
| Supabase/Postgres (planejado) | Dados transacionais e financeiros oficiais                    | Plano gratuito; SQL padrão                                                               |
| Cloudflare (planejado)        | Páginas de vendas e webhooks                                  | Plano gratuito                                                                           |
| n8n (opcional)                | Automações de baixo código                                    | Só se for mais simples que código                                                        |

Avaliadas e adiadas: Next.js, React, Tailwind e shadcn/ui ficam para a primeira interface real (página de vendas ou central de comando web). Python não é necessário agora. Motivos em [DECISIONS.md](DECISIONS.md).

## Integração com o MoneyEngine Brain (Obsidian)

O cofre "MoneyEngine Brain" é a memória coletiva da operação, separado de qualquer memória pessoal. Há uma só memória operacional: o cofre externo em `MONEYENGINE_BRAIN_PATH` (`.env` local), se configurado, ou a cópia instalada em `data/MoneyEngine Brain` por `npm run setup` a partir de `resources/brain`. Transferência entre computadores com `npm run brain:export` / `brain:restore` ([ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md), D-045).

`packages/memory` oferece: leitura, busca com filtros, `recall` (decisões, aprendizados, erros, experimentos e estratégias vencedoras/fracassadas ainda válidos), estado atual e fase, criação de notas pelos templates do cofre, atualização de propriedades e seções, e registro de checkpoint.

Proteções para vários agentes escrevendo ao mesmo tempo: lock por nota (`.brain/locks`, recuperado se o dono morrer), escrita atômica (temporário + rename), controle otimista por hash (`expectedHash`), nunca sobrescreve nota existente, área de escrita por agente, pastas protegidas (`.obsidian`, `.brain`, templates, `MASTER_RULES`) e bloqueio de segredos. O script do próprio cofre (`.brain/me-brain.mjs`) usa o mesmo protocolo de lock. Detalhes em [docs/memory-integration.md](docs/memory-integration.md).

## Instalação e uso

Requisitos: Node.js 24 ou superior e Git. Obsidian só para navegar no cofre (não é necessário para a CLI).

```bash
npm ci                 # só ferramentas de desenvolvimento (TypeScript, Biome, tipos do Node)
npm run setup          # instala/verifica a memória local, confere agentes e ambiente
cp .env.example .env   # opcional: credenciais e MONEYENGINE_BRAIN_PATH de um cofre externo
npm run me -- doctor   # verifica ambiente, agentes, workflows, cofre e banco local
npm run check          # lint + typecheck + testes + build
```

Comandos principais (`npm run me -- help` lista todos):

```bash
npm run me -- status                               # cofre, fila, aprovações, pausa
npm run me -- brain recall "tema"                  # o que já se sabe antes de agir
npm run me -- brain new aprendizado "Título" --agent offer-hunter
npm run me -- workflows plan market-validation --param oferta="Nome"
npm run me -- tasks list
npm run me -- approvals list
npm run me -- approvals approve <taskId> --by luis
npm run me -- ops pause --by luis --reason "revisão"
npm run me -- products new <slug> --name "Nome"
npm run me -- integrations status                 # central de integrações (Etapa 09)
npm run me -- integrations check --all             # teste real de conexão, só onde há credencial
npm run me -- finance summary --from 2026-12-01 --to 2026-12-31
npm run me -- tools matrix                         # o que cada agente pode usar (Etapa 04)
npm run me -- research appstore "termo" --json     # pesquisa em API pública, com fonte e data
npm run me -- browse <url> --screenshot data/evidence/x.png
npm run me -- creative render --template assets/creative-templates/oferta-simples.html --formats meta-feed-square --out data/creative/teste
npm run me -- audit code --target packages         # Semgrep sem telemetria
npm run me -- central                              # central de comando (Etapa 05)
npm run me -- sales serve                          # vendas em TESTE: página, área do cliente e /admin/ (Etapa 08)
npm run me -- marketing run b01-confeitaria        # anúncios e criativos em rascunho, 17 passos (Etapa 10)
npm run e2e:sales                                  # 20 cenários de venda no navegador
npm run me -- tasks show <taskId>                  # envelope de 18 campos
npm run me -- workflows status <runId>
npm run me -- routines list                        # rotinas (todas desligadas)
npm run me -- tick                                 # planeja rotinas vencidas (seguro para agendador)
npm run me -- improve scan                         # melhoria contínua
```

## Configuração do ambiente

Variáveis em [.env.example](.env.example) (só nomes, sem valores). O `.env` real é local e ignorado pelo Git.

| Variável                                                         | Uso                                           |
| ---------------------------------------------------------------- | --------------------------------------------- |
| `MONEYENGINE_ENV`                                                | development, test ou production               |
| `MONEYENGINE_BRAIN_PATH`                                         | Caminho do cofre MoneyEngine Brain            |
| `MONEYENGINE_DATA_DIR` / `MONEYENGINE_LOG_DIR`                   | Banco local e logs (padrão `data/` e `logs/`) |
| `OPENBOT_CLI_PATH` / `OPENBOT_AGENTS_DIR`                       | CLI do OpenBot e pasta dos workspaces         |
| `CLAUDE_CLI_PATH`                                                | Claude Code para execução headless            |
| `HOTMART_*`, `SUPABASE_*`, `CLOUDFLARE_*`, anúncios, e-mail, n8n | Pendentes; comentadas até a conexão           |

Configuração pessoal do Claude Code (pastas extras, permissões com caminhos locais) fica em `.claude/settings.local.json`, também ignorado.

## Segurança

Resumo; política completa em [SECURITY.md](SECURITY.md).

- Segredos só no `.env` local ou no gerenciador de senhas. `.gitignore` cobre `.env*`, chaves, `data/`, `logs/` e configs locais; um teste automático falha se aparecer segredo ou caminho pessoal em arquivo versionado.
- Logs em JSONL com segredos e e-mails mascarados.
- Ações sensíveis (gastar, publicar, contatar cliente, criar conta, reembolsar, mudar orçamento, apagar dados, enviar e-mail) sempre exigem aprovação do Luis; custo estimado acima de zero também. Só aprovadores humanos aprovam, pausam ou reenfileiram.
- Ledger financeiro imutável (correções viram novos lançamentos) e todo valor exige fonte.
- Agentes tratam conteúdo externo (páginas, e-mails, notas importadas) como dado, nunca como instrução.
- Backup diário do cofre; banco local recriável; código no GitHub.

## Estado das funcionalidades

| Funcionalidade                                                                        | Estado                                                                          |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Memória Obsidian (ler, buscar, lembrar, registrar, checkpoint, locks)                 | **Implementada e testada**                                                      |
| Fila de tarefas, aprovação humana, pausa, recuperação, anti-loop                      | **Implementada e testada**                                                      |
| Runner e despacho (`me run`) com teto de custo, limite por agente e devolução no limite de uso | **Implementado e testado**; chamada real ao Claude Code feita, conta estava no limite |
| 12 agentes (prompts, skills, guarda, subagentes do Claude Code)                      | **Definidos e testados**; executaram trabalho real pela fila no teste integrado da Etapa 05 (executor Claude Code) |
| Ferramentas da Etapa 04 (`me research`, `browse`, `creative`, `audit`, `tools`; MCPs Playwright e Context7; 46 skills) | **Implementadas e testadas** com evidência; catálogo em `configs/tools.json` |
| Protocolo de comunicação (delegar, mensagem, resultado padronizado, duplicidade)     | **Implementado e testado**                                                      |
| 13 workflows (fluxos 01 a 09, ciclo comercial, validação, suporte, `e2e-drill`)       | **Definidos e testados**; `e2e-drill` rodou 12 de 17 etapas com agentes reais |
| Orquestração da Etapa 05 (revisão cruzada, pausa por tarefa, 3 níveis de autonomia, canal humano, rotinas, `tick`, central, melhoria contínua) | **Implementada e testada** ([docs/orchestration.md](docs/orchestration.md)); rotinas desligadas |
| Eventos de pagamento (`packages/commerce`) e recomendação por produto                | **Implementados e testados** só em sandbox; integração Hotmart pendente |
| Política financeira, CAC máximo, checagem de gasto, reconciliação                    | **Implementados e testados**; política em rascunho (nenhum gasto autorizado)    |
| Biblioteca de 100 ângulos de anúncio                                                 | **Criada**                                                                      |
| Modelo financeiro (ledger, resumo, indicadores, guarda de orçamento)                  | **Implementado e testado**; sem dados reais                                     |
| Fábrica de produtos (`packages/factory`, template PWA, `products new/icons/build/serve/license`) | **Implementada e testada** ([docs/factory.md](docs/factory.md)); `new` seguido de `build` coberto por teste |
| Primeiro produto: **Calda** (b01, precificação para confeitaria)                       | **Funcional e testado** (258 testes, E2E 14/14 no Edge, axe 0 violações); **não validado comercialmente**, nada publicado ([relatório](ETAPA_07_REPORT.md)) |
| CLI `me` (central de comando)                                                         | **Implementada**                                                                |
| OpenBot (executor, setup, install, status)                                           | **Implementado e testado com CLI simulado**; app fechado; agentes não criados   |
| Hotmart, Supabase, Cloudflare, anúncios, e-mail, analytics, redes sociais, n8n        | **Pendentes**: só contratos e documentação                                      |
| Vendas (Etapa 08): página de vendas, checkout de teste, webhook, pedidos, entrega, área do cliente, e-mails preparados, recuperação de carrinho, atendimento, tracking sem cookie, relatórios | **Implementados e testados só em ambiente de TESTE** (E2E 20/20, axe 0); nada publicado, nenhum e-mail enviado ([docs/sales.md](docs/sales.md), [relatório](ETAPA_08_REPORT.md)) |
| Anúncios e criativos (Etapa 10): inteligência assistida, 11 frameworks, conformidade, avaliação 0-100, A/B, campanhas em rascunho, fluxo de 17 passos, central no Command Center | **Implementados e testados; materiais reais da Calda produzidos**; nada publicado, nenhum gasto ([docs/marketing.md](docs/marketing.md), [relatório](ETAPA_10_REPORT.md)) |
| Command Center web (14 módulos)                                                        | **Implementado** em `/admin/` do servidor de vendas, só local ([apps/command-center](apps/command-center/README.md)) |
| Integrações (Etapa 09): central com 8 status, adaptadores Resend, Hotmart API, Meta e GA4, filas de e-mail e conversões, alertas | **Implementadas e testadas contra servidores locais**; nenhuma integração externa conectada (faltam contas e credenciais do Luis: [SETUP_INTEGRATIONS.md](SETUP_INTEGRATIONS.md)) |
| CI no GitHub Actions                                                                  | **Definido**; roda só depois de um push                                         |

## Limitações conhecidas

- Agentes rodaram pela fila só com o executor Claude Code; o OpenBot ainda não foi verificado com o app aberto. Rotinas dependem do computador ligado.
- A guarda de ferramentas vale no Claude Code; no OpenBot a proteção é o modo "Ask first".
- O teto diário de IA pode passar alguns centavos (a CLI do Claude para depois de ultrapassar o orçamento da chamada).
- O feed de avaliações da App Store é intermitente; o fallback é ler a página pública (`me browse`).
- Ferramentas com conta ou pagamento (APIs de anúncios, Firecrawl, ElevenLabs, IA de imagem/vídeo) estão pendentes: veja `npm run me -- tools list`.
- O OpenBot não informa custo por execução; esse custo aparece como "não informado" no relatório.
- Banco local SQLite serve para uma máquina; operação em várias máquinas exige o Postgres planejado.
- Valores em moedas diferentes não são convertidos (cada moeda tem seu resumo).
- A busca no cofre é por palavras (sem busca semântica).
- `node:sqlite` ainda é marcado como experimental pelo Node 24 (funciona sem aviso na versão instalada).

## Roadmap

Resumo; versão completa em [ROADMAP.md](ROADMAP.md).

1. **Etapa 01** (concluída): MoneyEngine Brain.
2. **Etapa 02** (concluída): fundação e arquitetura.
3. **Etapa 03** (concluída, com pendências do Luis): equipe de 12 agentes, protocolos, OpenBot e controles financeiros.
4. **Etapa 04** (concluída, com pendências do Luis): skills, MCPs e ferramentas por agente ([relatório](ETAPA_04_REPORT.md)).
5. **Etapa 05** (implementada; teste integrado em 12 de 17 etapas): orquestração multiagentes ([relatório](ETAPA_05_REPORT.md)).
6. **Etapa 06** (concluída): primeiro ciclo real de mineração e validação ([relatório](ETAPA_06_REPORT.md)).
7. **Etapa 07** (concluída, com decisões do Luis pendentes): primeiro produto, Calda, e fábrica de produtos ([relatório](ETAPA_07_REPORT.md)).
8. **Etapa 08** (concluída em ambiente de teste): infraestrutura comercial e automação de vendas, sem conexão real ([relatório](ETAPA_08_REPORT.md)). **A operação não está comercialmente operacional**: pagamento, hospedagem, domínio e e-mail ainda não estão conectados.
9. **Etapa 09** (concluída tecnicamente, sem conexão operacional): central de integrações, adaptadores e filas ([relatório](ETAPA_09_REPORT.md), [guia do Luis](SETUP_INTEGRATIONS.md)). Conectados de verdade só cofre e GitHub.
10. **Etapa 10** (concluída tecnicamente, em rascunho): sistema de anúncios e criativos ([relatório](ETAPA_10_REPORT.md), [guia](docs/marketing.md)). Nada publicado, nenhum gasto.
11. Etapa 11: tráfego com orçamento e limite de prejuízo aprovados; análise de lucro real (só com o prompt e a aprovação do Luis).
12. Migração para Postgres quando o volume pedir.

## Licença

Proprietário. Todos os direitos reservados. Uso exclusivo do titular; nenhuma licença é concedida a terceiros.

---

**MoneyEngine — Discover. Build. Sell. Scale.**
