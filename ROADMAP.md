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

## Etapa 04: ferramentas e primeiro ciclo real

1. Instalar as ferramentas de prioridade alta da [matriz](docs/skills-mcp-matrix.md), com aprovação para o que tiver custo.
2. Rotina diária do Orchestrator no OpenBot.
3. Primeiro ciclo real: `offer-mining` → `market-validation` com decisão do Luis registrada.

## Depois

- Primeiro produto validado: `product-development` e `funnel-creation`.
- Conexão Hotmart, página de vendas (Cloudflare) e receptor de webhooks, com aprovação.
- Orçamento, limite de prejuízo e CAC aprovados; primeira campanha; análise de lucro real.
- Migração da fila e do ledger para Postgres/Supabase quando houver vendas ou várias máquinas.
- Central de comando web quando houver dados reais.
- Expansão para outros mercados só com produto lucrativo no Brasil.

## Próximas ações

1. Luis revisar as Etapas 02 e 03 e autorizar commit/push.
2. Abrir o OpenBot, criar os 12 agentes conforme `data/openbot/CRIAR-AGENTES.md` e rodar `npm run me -- openbot install --apply`.
3. Decidir a conta de provedor de cada agente no OpenBot (ver termos de uso em docs/openbot.md).
4. Adicionar `CLAUDE_CLI_PATH` ao `.env` se quiser o executor Claude Code.
5. Aprovar (ou ajustar) a política financeira antes de qualquer gasto.
6. Decidir sobre cópia do backup do cofre fora do disco.
