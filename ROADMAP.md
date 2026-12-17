# Etapa 12.2 · 17/12/2026

Consolidação local concluída: 12 papéis pela fila real (13/13), troca de celular, correções de licença e de canal humano, financeiro e marketing auditados, portabilidade do Git. **NO-GO.** Próximo: ações humanas ([HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md)) e homologação externa com a Hotmart em modo privado. A Etapa 13 só com aprovação expressa.

# Etapa 12.1 · 15/12/2026

Recuperação operacional executada localmente: memória reconstruída e portátil, 12 papéis exercitados pela fila, regressão 420/420 + 14/14 + 20/20. Status das 13 etapas em [ETAPA_12_1_REPORT.md](ETAPA_12_1_REPORT.md) e [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md). Próximo: ações humanas obrigatórias ([HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md)), nova homologação e só então a Etapa 13, com aprovação expressa.

# Retomada local · 15/12/2026 (anterior)

Esta seção prevalece sobre os registros históricos abaixo. Base b860809, branch continuidade/homologacao-calda. **NO-GO**. A fila recebida está em docs/prompts/retomada, na ordem 09, 10, 11 e 12. As versões 09 e 10 diferem das usadas na implementação anterior. A etapa 13 exige autorização própria.

Instalação em cópia nova: Node 24, npm ci, npm run me -- status, npm run me -- doctor --strict. Para os testes de navegador, Edge ou MONEYENGINE_BROWSER_PATH e ME_E2E_TEMP=1. Execute npm run check, npm run e2e:calda e npm run e2e:sales. Não sobrescreva data/ de outra instalação. A cópia local não inclui a memória original, as identidades de agentes ou o banco operacional da outra máquina. Restaurar apenas MoneyEngine Brain e definir MONEYENGINE_BRAIN_PATH localmente antes de registrar aprendizados. Nunca importar o cofre pessoal. Ver .env.example e SETUP_INTEGRATIONS.md. Nenhum segredo no Git.

Situação atual: produto Calda em teste. [Checklist de 13 etapas](PRODUCTION_READINESS.md) e [auditoria](ETAPA_12_REPORT.md). 409 testes, 14 passos da Calda e 20 comerciais aprovados localmente. A Etapa 11 tem painel, extrato e projeções em teste. Ver [manual financeiro](ETAPA_11_REPORT.md). A Etapa 12 continua aberta por bloqueios externos. Não ativar rotinas, publicar, gastar ou enviar mensagens.

Retomar a recuperação do cofre e da execução original (01 e 05). Avançar em 09 com cadastro do titular e hospedagem de homologação. Depois validar os materiais em docs/etapa10 e products/b01-confeitaria/marketing/complemento, conciliar dados e repetir 12. [Checklist de lançamento](GO_LIVE_CHECKLIST.md). O CLI de vendas aceita somente teste. O endereço local padrão é http://127.0.0.1:4180/admin/financeiro após npm run me -- sales serve. Gerar acesso administrativo somente no terminal do titular. O relatório de encerramento é npm run me -- sales report --period monthly --json. Manter os dados originais separados, sem copiar os bancos de teste por cima da instalação anterior.

### Histórico anterior

---

# Roadmap

Estado em 2026-12-13. Cada etapa só começa com aprovação do Luis. Datas não são prometidas.

## Etapa 01: cérebro da operação (concluída)

Cofre MoneyEngine Brain: estrutura, Command Center, protocolos, 19 templates, 7 Bases, perfis dos 12 agentes, backup diário, integração com Claude Code.

## Etapa 02: fundação e arquitetura (concluída)

- [x] Análise do ambiente e escolha da stack
- [x] Estrutura do repositório e configuração (TypeScript, Biome, testes, CI definido)
- [x] Camada de memória com escrita concorrente segura (e mesmo protocolo no script do cofre)
- [x] Fila de tarefas com aprovação humana, pausa, recuperação, tentativas e anti-loop
- [x] Definição dos 12 agentes e 10 workflows, validadas por código
- [x] Modelo financeiro (ledger imutável, resultado real, guarda de orçamento)
- [x] Contratos de integração e situação de cada uma; adaptador OpenBot
- [x] Template de produto e comando de criação
- [x] CLI `me` como central de comando
- [x] Segurança: segredos, logs mascarados, permissões, teste de vazamento
- [x] Documentação (README, CLAUDE.md, arquitetura, decisões, segurança, protocolos)

Relatório: [ETAPA_02_REPORT.md](ETAPA_02_REPORT.md).

## Etapa 03: equipe especializada (concluída, com pendências do Luis)

- [x] 12 agentes com cargo, missão, prompt próprio, competências, permissões, KPIs, qualidade, erros e aprovação
- [x] Subagentes do Claude Code gerados da fonte única, com guarda de ferramentas (hook)
- [x] Skills do projeto: `moneyengine-tasks` e `moneyengine-compliance`
- [x] Protocolo de comunicação (delegar, mensagem, resultado padronizado, duplicidade) e de memória
- [x] OpenBot como executor principal: setup, install, status e despacho (`me run`)
- [x] Executor Claude Code headless com teto de custo e regras de ferramentas
- [x] Controles de custo: teto por tarefa e por dia, limite por agente, devolução no limite de uso
- [x] Política financeira (rascunho), CAC máximo, checagem de gasto, reconciliação
- [x] Workflow `commercial-cycle` (16 etapas, 2 portões do Luis) testado com dados de teste
- [x] Biblioteca de 100 ângulos de anúncio
- [ ] Criar os 12 agentes no OpenBot e instalar instruções (Luis, pelo app)
- [ ] Primeira execução real de um agente (OpenBot ou Claude Code fora do limite de uso)

Relatório: [ETAPA_03_REPORT.md](ETAPA_03_REPORT.md).

## Etapa 04: ferramentas, skills e MCPs (concluída, com pendências do Luis)

- [x] Auditoria do ambiente, do OpenBot e das fontes oficiais de skills e MCPs
- [x] 11 skills próprias e 32 de terceiros (commit fixo, licença, regras do MoneyEngine acima)
- [x] MCPs Playwright e Context7 testados; guia de MCP no OpenBot
- [x] Pesquisa (`me research`, `me browse`), criativos (`me creative`), auditoria (`me audit`), finanças (`unit`, `ads`, `utm`)
- [x] Catálogo `configs/tools.json` com evidência obrigatória e matriz de capacidades no cofre
- [x] 12 testes práticos com os agentes reais; defeitos corrigidos
- [ ] OpenBot: conferir os 12 agentes, `install --apply`, ligar os MCPs (Luis)
- [ ] Decisões sobre ferramentas com conta ou pagamento (Luis)

Relatório: [ETAPA_04_REPORT.md](ETAPA_04_REPORT.md).

## Etapa 05: orquestração multiagentes (concluída, com pendências do Luis)

Relatório: [ETAPA_05_REPORT.md](ETAPA_05_REPORT.md). Guia: [docs/orchestration.md](docs/orchestration.md).

- [x] Fila com Em revisão e Pausada, revisão cruzada automática, envelope de 18 campos.
- [x] Autonomia em 3 níveis, canal humano, caminhos protegidos.
- [x] Workflows 01 a 09 e roteiro `e2e-drill`; Orchestrator inicia workflows.
- [x] Rotinas desligadas, `me tick`, central, logs, melhoria contínua.
- [x] Eventos de pagamento com deduplicação (sandbox) e recomendação financeira.
- [~] Teste integrado por agentes reais (executor Claude Code): 12 de 17 etapas; resto depende do orçamento do dia e de `requeue` pelo Luis.
- [ ] Rotina do Orchestrator no OpenBot (Luis, com o app aberto).

## Etapa 06: mineração real de ofertas (concluída)

- [x] `packages/intel` e `me intel`: régua 0-100, confiança separada, portão de finalista.
- [x] Fases A a D: 63 oportunidades, 20 qualificadas, 10 investigadas, 3 finalistas (b04 63, b01 61, b05 60).
- [x] Finanças (10 × 3 cenários), funil e validação dos finalistas, auditoria independente com correções.
- [x] Relatório [ETAPA_06_REPORT.md](ETAPA_06_REPORT.md) e decisão pedida em [PRIMEIRO_PRODUTO.md](PRIMEIRO_PRODUTO.md).

## Etapa 07: primeiro produto e fábrica (concluída, com decisões do Luis pendentes)

- [x] Decisão do Luis sobre o produto: b01 (D-038). Fase 0 de validação ainda pendente.
- [x] `packages/factory`: dinheiro, taxas versionadas, armazenamento local, backup cifrado, licença offline, PDF, i18n, PWA, build estático, servidor local, ícones.
- [x] Webhook Hotmart 2.0.0 e `fulfillment.ts` (licença na compra, cancelamento no reembolso), em teste.
- [x] Template de produto com a fábrica, `products new` com teste de `new` seguido de `build`, E2E no navegador (`npm run e2e:calda`) e fluxo de licença em ambiente de teste.
- [x] Calda: PRD, identidade, app, demos reais, base de suporte, termos e privacidade preliminares, auditoria independente com correções, [ETAPA_07_REPORT.md](ETAPA_07_REPORT.md).
- [ ] Validação comercial (≥ 5 pré-vendas), chave de produção, textos revisados: dependem do Luis.

## Etapa 08: infraestrutura comercial e automação de vendas (concluída em ambiente de teste)

[ETAPA_08_REPORT.md](ETAPA_08_REPORT.md), guia [docs/sales.md](docs/sales.md), D-041. `packages/sales`: páginas de vendas, 11 funis, checkout de teste, webhook, motor de pedidos idempotente, entregas, área do cliente, 14 e-mails preparados, recuperação de carrinho com consentimento e descadastro, atendimento, tracking sem cookie, relatórios e Command Center web com 12 módulos. E2E 20/20, axe 0. Nada publicado, nenhuma conta, nenhum e-mail enviado: **não está comercialmente operacional**.

## Etapa 09: conexão de contas e integrações (concluída tecnicamente; conexão real depende do Luis)

[ETAPA_09_REPORT.md](ETAPA_09_REPORT.md), D-042. Central de integrações (Command Center > Integrações e `me integrations`), 8 status derivados de teste real, adaptadores Resend, Hotmart API (sandbox), Meta (CAPI e leitura de anúncios) e GA4, filas de e-mail e conversões com idempotência, nova tentativa e alertas, bloqueio de operações financeiras. Conectados de verdade: cofre e GitHub. O resto depende das contas e credenciais da ordem de [SETUP_INTEGRATIONS.md](SETUP_INTEGRATIONS.md).

## Etapa 10: anúncios e criativos (concluída tecnicamente; tudo em rascunho)

[ETAPA_10_REPORT.md](ETAPA_10_REPORT.md), guia [docs/marketing.md](docs/marketing.md), D-043. `packages/marketing` e `me marketing`: inteligência assistida, 11 frameworks, conformidade, avaliação 0-100, testes A/B, campanhas em rascunho para Meta, Google, TikTok e YouTube, otimização futura sem execução e fluxo de 17 passos com retomada. Command Center > Central de anúncios. Calda: 5 conceitos, 10 headlines, 10 hooks, 5 copies, 8 estáticos, carrossel, 3 vídeos, 3 roteiros UGC, campanha, A/B e remarketing. **Nada publicado, nenhum gasto.** A Etapa 11 (orçamento e escala) depende do prompt e da aprovação do Luis.

## Depois

- Primeiro produto validado: `product-development` e `funnel-creation`.
- Conexão Hotmart, página de vendas (Cloudflare) e receptor de webhooks, com aprovação.
- Orçamento, limite de prejuízo e CAC aprovados; primeira campanha; análise de lucro real.
- Migração da fila e do ledger para Postgres/Supabase quando houver vendas ou várias máquinas.
- Expansão para outros mercados só com produto lucrativo no Brasil.

## Próximas ações

0. Luis seguir [SETUP_INTEGRATIONS.md](SETUP_INTEGRATIONS.md) na ordem: hospedagem e domínio, Hotmart, webhook, Resend, teste real de compra. Avaliar o sistema local (`npm run me -- sales serve`; roteiro na seção 20 do [ETAPA_08_REPORT.md](ETAPA_08_REPORT.md)).
1. Luis avaliar a Calda ([products/b01-confeitaria/HANDOFF.md](products/b01-confeitaria/HANDOFF.md)), autorizar ou não a fase 0 e responder enquadramento tributário e contador.
2. Luis revisar as Etapas 05 e 06 (`ETAPA_05_REPORT.md`, `ETAPA_06_REPORT.md`).
3. Abrir o OpenBot, criar os 12 agentes conforme `data/openbot/CRIAR-AGENTES.md` e rodar `npm run me -- openbot install --apply`.
4. Decidir a conta de provedor de cada agente no OpenBot (ver termos de uso em docs/openbot.md).
5. Adicionar `CLAUDE_CLI_PATH` ao `.env` se quiser o executor Claude Code.
6. Aprovar (ou ajustar) a política financeira antes de qualquer gasto.
7. Decidir sobre cópia do backup do cofre fora do disco.
