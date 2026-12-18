# Preparação do lançamento da Calda · 18/12/2026

Branch `lancamento/calda` (a partir de `732d8e0`), commit local, **sem push**. Estado: código pronto para hospedar; **AGUARDANDO USUÁRIO** (contas, decisões comerciais, credenciais). Não está pronto para vender.

- CI: o teste `vault.test.ts` que falhava no Linux desde a Etapa 09 já é atendido pelo código atual (componente com `:` recusado). O CI só rodava em `main`; agora roda também em `continuidade/**` e `lancamento/**`. A confirmação no Linux depende do push.
- Novo modo de produção: `me sales serve --env producao`. Exige aprovação, HTTPS e hottok. Também:
  - HSTS;
  - IP do visitante pelo cabeçalho da hospedagem;
  - parada com SIGTERM;
  - envio automático de e-mails;
  - lista `AINDA NÃO VENDE`.
- Licença de produção: `keygen --env producao` (nunca sobrescreve), segredo `LICENSE_PRIVATE_KEY_<APP>`, build `--env producao` com `config.producao.ts`.
- App servido pelo próprio servidor em `/apps/<app>/`; link de acesso absoluto no e-mail; `sales backup` e `sales status` aceitam `--env producao`.
- `Dockerfile`, `.dockerignore`, `deploy/docker-entrypoint.sh`.
- Docs em `docs/lancamento/`: hospedagem, política financeira (proposta) e homologação em 12 passos. Também D-048 e as atualizações de HUMAN_ACTIONS (A8, A12, C2, C4, D1, D2), SETUP_INTEGRATIONS e GO_LIVE_CHECKLIST.
- Testes:
  - `npm run check` **447/447**;
  - e2e vendas **20/20** (capturas da área do cliente atualizadas: botão "Abrir o produto");
  - e2e Calda **14/14**;
  - imagem simulada sem Docker (cópia dos mesmos arquivos), com o ciclo compra → licença de produção → e-mails → reembolso → revogação.
- Não testado: `docker build`, entrypoint em Linux, hospedagem, Hotmart, Resend e compra reais.
- Próximo: passos 1 a 3 de [docs/lancamento/homologacao.md](docs/lancamento/homologacao.md), todos do Luis.

# Etapa 12.2 · 17/12/2026

**Atualização 18/12/2026:** revisão pós-auditoria (`revisao-12-2`, 4/4 pela fila, 3 parciais). Régua oficial confirma B01 = 55/100, "investigar". Novos: `me intel score --data` e `--file -`, entrega parcial visível, Claude Code do app desktop detectado sozinho (C5 resolvido), D-047. `npm run check` 438/438. Pendências: URL do anúncio da Doonly, justificativa da nota de demanda, fontes InfinitePay/Loggi/Nuvemshop, ajustes de texto e licença da voz (titular), decisão A11.

**Atualização (mesmo dia, depois do push de b092380):** A6 corrigido. A restauração e a migração da Calda trocam os dados numa única transação do IndexedDB (`KeyValue.replacePrefix`). `npm run check` 437/437; e2e Calda 14/14; e2e vendas 20/20.

Estado: consolidação local concluída, **NO-GO** para lançamento. Relatório: [ETAPA_12_2_REPORT.md](ETAPA_12_2_REPORT.md). Ações do titular: [HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md).

- Mudou: restauração da Calda (revogação unida, licença válida preservada, erro claro), `me run --run`, canal humano só com fila temporária em teste (A1), cancelamento de tarefa em aprovação só por humano (A2), `me brain merge-base`, `.gitattributes` (LF), workflow `homologacao-12-2`, procedimento de troca de celular, correções de texto da Calda, `docs/etapa12-2/`, D-046.
- Rodada real `run_0mxrt53j0f5081e9d8f1a`: 13/13 pela fila, executor Claude Code headless, US$ 4,84 informados.

## Regressão final (Windows 11, Node 24.15.0, código desta etapa)

| Suíte | Comando | Resultado |
|---|---|---|
| Lint, tipos, testes e build | `npm run check` | **435/435**, 117 suítes |
| Navegador Calda | `ME_E2E_TEMP=1 npm run e2e:calda` | 1ª execução 12/14 (apagar receita e offline), com a máquina carregada por outros testes em paralelo; 2ª e 3ª execuções **14/14**. Classificado como intermitência de tempo, em observação |
| Navegador vendas | `ME_E2E_TEMP=1 npm run e2e:sales` | **20/20**, axe em 28 telas |
| Clone limpo do commit desta etapa | `git clone` + `npm ci` + `npm run setup` + `npm run lint` + `tsc` | todos OK; 0 arquivos em CRLF (antes: lint com 281 erros) |

Depois da regressão só foi removida uma função exportada sem uso em `packages/memory/src/portable.ts`; `tsc` e as suítes de memória e portabilidade (25/25) passaram de novo.

## Próximos passos

1. Titular: HUMAN_ACTIONS A1 (`npm run me -- brain merge-base --apply`), C5, C6 e a prova C7 do OpenBot.
2. Titular: preço, oferta, suporte, garantia, aparelhos, fornecedor e impostos (A3 a A7, B1 a B3).
3. Técnico: refazer `offer.triage` com fonte (M1, M2), reauditar criativos e concorrência.

## Retomada autorizada · 15/12/2026

O titular confirmou a identidade Git e autorizou commit e pull, sem push. A pausa de uso foi suspensa. A única referência remota encontrada foi main em b860809, ancestral dos dois commits locais. Brain verificado com 58 notas e fila calda-12-1 em 13/13. Seguir as correções do [roteiro](docs/prompts/retomada/ETAPA_12_1_CONTINUACAO.md). **NO-GO.**

# Etapa 12.1 · 15/12/2026

Estado: executada localmente, **NO-GO**, sem commit (decisão do titular). Ver [ETAPA_12_1_REPORT.md](ETAPA_12_1_REPORT.md).

- Mudou: `packages/memory/src/portable.ts`, `packages/cli/src/brain-portable.ts` (instalar, verificar, exportar, restaurar a memória), endurecimento do `Vault` contra junções e vínculos, `config.ts` (cofre instalado como padrão, externo tem precedência), diagnóstico do Claude Code (`claude-code.ts`, `probes.ts`), `resources/brain`, novos docs `ENVIRONMENT_SETUP.md`, `HUMAN_ACTIONS_REQUIRED.md`, D-045.
- Testes: `npm run check` 420/420; `ME_E2E_TEMP=1` e2e Calda 14/14 e vendas 20/20; ensaio `calda-12-1` 13/13.
- Próximo: login do Claude CLI pelo titular, corrigir 3 achados médios do Auditor, revisão do diff pelo titular.

## Retomada local · 15/12/2026 (anterior)

Esta seção prevalece sobre os registros históricos abaixo. Base b860809, branch continuidade/homologacao-calda. **NO-GO**. A fila recebida está em docs/prompts/retomada, na ordem 09, 10, 11 e 12. As versões 09 e 10 diferem das usadas na implementação anterior. A etapa 13 exige autorização própria.

Instalação em cópia nova: Node 24, npm ci, npm run me -- status, npm run me -- doctor --strict. Para os testes de navegador, Edge ou MONEYENGINE_BROWSER_PATH e ME_E2E_TEMP=1. Execute npm run check, npm run e2e:calda e npm run e2e:sales. Não sobrescreva data/ de outra instalação. A cópia local não inclui a memória original, as identidades de agentes ou o banco operacional da outra máquina. Restaurar apenas MoneyEngine Brain e definir MONEYENGINE_BRAIN_PATH localmente antes de registrar aprendizados. Nunca importar o cofre pessoal. Ver .env.example e SETUP_INTEGRATIONS.md. Nenhum segredo no Git.

Situação atual: produto Calda em teste. [Checklist de 13 etapas](PRODUCTION_READINESS.md) e [auditoria](ETAPA_12_REPORT.md). 409 testes, 14 passos da Calda e 20 comerciais aprovados localmente. A Etapa 11 tem painel, extrato e projeções em teste. Ver [manual financeiro](ETAPA_11_REPORT.md). A Etapa 12 continua aberta por bloqueios externos. Não ativar rotinas, publicar, gastar ou enviar mensagens.

Retomar a recuperação do cofre e da execução original (01 e 05). Avançar em 09 com cadastro do titular e hospedagem de homologação. Depois validar os materiais em docs/etapa10 e products/b01-confeitaria/marketing/complemento, conciliar dados e repetir 12. [Checklist de lançamento](GO_LIVE_CHECKLIST.md). O CLI de vendas aceita somente teste. O endereço local padrão é http://127.0.0.1:4180/admin/financeiro após npm run me -- sales serve. Gerar acesso administrativo somente no terminal do titular. O relatório de encerramento é npm run me -- sales report --period monthly --json. Manter os dados originais separados, sem copiar os bancos de teste por cima da instalação anterior.

### Histórico anterior

---

# CHECKPOINT

Primeira coisa a ler para retomar o trabalho técnico. O estado operacional fica no cofre (`00 - Command Center/CHECKPOINT.md`). Continuidade entre IAs: [AI_HANDOFF.md](AI_HANDOFF.md).

## Objetivo atual

Etapa 10 concluída tecnicamente, tudo em rascunho ([ETAPA_10_REPORT.md](ETAPA_10_REPORT.md), [docs/marketing.md](docs/marketing.md), D-043): `packages/marketing`, `me marketing`, Command Center > Central de anúncios e materiais reais da Calda (20 criativos, campanha aguardando aprovação). **Nada publicado, nenhum gasto.** Integrações externas continuam sem conexão (Etapa 09). A Etapa 11 não foi iniciada.

## Etapa atual

**Etapa 06 concluída em 2026-12-13** ([ETAPA_06_REPORT.md](ETAPA_06_REPORT.md)): 63 oportunidades, 10 investigadas, finalistas b04 (63), b01 (61) e b05 (60), finanças, funil, validação e auditoria aprovada com ressalvas (corrigidas). Recomendação: b01 como experimento de validação quase sem custo; b04 como segunda opção. **Etapa 07 concluída em 2026-12-13** ([ETAPA_07_REPORT.md](ETAPA_07_REPORT.md)): app Calda funcional, auditoria independente aprovada com ressalvas (0 críticos, 0 altos; 10 achados corrigidos, 1 parcial), E2E 14/14, base de suporte, template de produto com a fábrica. **Não validado comercialmente**; nada publicado nem vendido. **Etapa 08 concluída em 2026-12-13, só em ambiente de teste** ([ETAPA_08_REPORT.md](ETAPA_08_REPORT.md), [docs/sales.md](docs/sales.md)): páginas de vendas, checkout de teste, webhook, pedidos, entregas, área do cliente, e-mails preparados, carrinho com consentimento e descadastro, atendimento, tracking sem cookie, Command Center web; E2E 20/20; auditoria reprovada por 1 achado alto e corrigida com testes. **Não está comercialmente operacional.** **Etapa 09 concluída tecnicamente em 2026-12-14** ([ETAPA_09_REPORT.md](ETAPA_09_REPORT.md), D-042): 17 integrações mapeadas, central com os 8 status, testes 345/345, E2E 20/20; conectados de verdade só cofre e GitHub. **Etapa 10 concluída tecnicamente em 2026-12-14** ([ETAPA_10_REPORT.md](ETAPA_10_REPORT.md), D-043): anúncios e criativos em rascunho, testes 384/384, E2E 20/20 com axe em 28 telas. Etapa 05 segue com o teste integrado em 12 de 17 etapas (depende do Luis).

## Concluídas

- Etapas 01 a 04 (relatórios `ETAPA_02/03/04_REPORT.md`).
- Etapa 05 ([ETAPA_05_REPORT.md](ETAPA_05_REPORT.md), guia [docs/orchestration.md](docs/orchestration.md)):
  - fila com Em revisão e Pausada, revisão cruzada automática, envelope de 18 campos;
  - autonomia em 3 níveis, canal humano, caminhos protegidos;
  - workflows 01 a 09, `e2e-drill`, Orchestrator inicia workflows;
  - rotinas desligadas, `me tick`, `me central`, `me logs`, `me improve scan`;
  - `packages/commerce` (eventos de pagamento com deduplicação), `finance recommend [--sandbox]`;
  - teste integrado real: 12 etapas executadas por agentes, 5 bugs achados e corrigidos.

## Em andamento

Nada em execução. Central de anúncios: `npm run me -- marketing status` ou Command Center > Central de anúncios (`/admin/anuncios`). Central de integrações: `npm run me -- integrations status` ou Command Center > Integrações. Servidor de vendas para avaliação: `npm run me -- sales serve` (http://127.0.0.1:4180, token do painel com `npm run me -- sales admin-token`). A Calda fica disponível para avaliação: `me products build b01-confeitaria` + `me products serve b01-confeitaria` (guia em [products/b01-confeitaria/HANDOFF.md](products/b01-confeitaria/HANDOFF.md)). Prompts originais em `docs/prompts/`.

Teste integrado `run_e2e_etapa05` na fila local: a etapa 14 falhou (motivo corrigido no código) e precisa de `tasks requeue` pelo Luis; a etapa 11 e a revisão da etapa 7 aguardam o orçamento do dia seguinte; as etapas 15 a 17 vêm depois.

## Pendências

Do Luis:
000. **Etapa 10**: decidir preço e checkout, conectar Meta Pixel/CAPI com consentimento, revisar e aprovar os criativos da Calda no painel, aprovar a política financeira antes da Etapa 11; avaliar o concorrente Doonly (pagamento único de R$ 17).
00. **Seguir SETUP_INTEGRATIONS.md**: hospedagem e domínio (seção 3; recomendação Cloudflare Workers + D1) e de onde vem o consentimento de marketing; avaliar o sistema local (roteiro na seção 20 do ETAPA_08_REPORT.md).
0. **Avaliar a Calda**, autorizar ou não a fase 0 de validação, responder enquadramento tributário e contador, preencher os PENDENTE de termos e privacidade e decidir o A08 (licença no backup). O Luis pediu para deixar essas decisões para o fim das etapas.
1. Reenfileirar a etapa 14 e rodar `me run --executor claude-code` até a fila esvaziar (com orçamento novo do dia).
2. `CLAUDE_CLI_PATH` no `.env`.
3. OpenBot: conferir os 12 agentes, `openbot install --apply`, MCPs, rotina do Orchestrator.
4. Ligar rotinas em `configs/routines.json`.
5. Aprovar a política financeira; decidir integrações com conta ou pagamento.

Técnicas:
- Reauditoria independente das correções da Etapa 08; S02, S06, S08 e S10 ficam para a Etapa 09 ([docs/etapa08/auditoria.json](docs/etapa08/auditoria.json)).
- ~~Escrita negada do Copywriter em `products/`~~ Corrigido em 2026-12-13: a causa era a regra `Write(./products/**)`, que o Claude Code nunca casa (ele confere toda gravação contra regras `Edit(caminho)`). Agentes só com `Write` (Copywriter, Creative Producer) ficavam sem permissão de gravar; `claudeAllowedTools` agora gera `Edit(...)`, com teste em `packages/core/test/team.test.ts`.
- ~~Cache explícito de pesquisa~~ Feito: `me research hn|appstore|reviews` com cache local de 24h (`data/research-cache/`, `--fresh`, `--max-age-hours`), mostrando a data da coleta original.
- ~~Tipos de tarefa na matriz de capacidades~~ Feito: `me tools matrix` e a nota do cofre têm a coluna "Tipos de tarefa".
- O dia do teto de IA começa às 00:00 UTC (21h de Brasília), diferente do fuso das rotinas. Ajustar é decisão do Luis.

## Bloqueios

- OpenBot fechado; agentes do app não verificados (o teste rodou pelo executor Claude Code).

## Decisões recentes

D-043 (anúncios e criativos só em rascunho, nota derivada, inteligência assistida, publicação bloqueada no código), D-042 (integrações com status só por teste real), D-041 (vendas: banco transacional próprio, cliente em HMAC, produção só na Etapa 09, descadastro e entrada só no POST, retenção mínima), D-040 (E2E separado do `npm test`, taxa fixa por pedido, revogação que só cresce), D-038 e D-039 (Calda; app instalado), D-035 a D-037 (intel, execução por subagentes, fábrica local-first) e D-027 a D-034 em [DECISIONS.md](DECISIONS.md): fila como fonte da verdade (OpenBot executa e agenda), 3 níveis de autonomia, canal humano, caminhos protegidos, Em revisão e Pausada, rotinas idempotentes, Orchestrator abre workflows, eventos de pagamento fora do cofre.

## Testes executados (2026-12-13 e 2026-12-14)

| Teste | Resultado |
|---|---|
| `npm run check` (2026-12-14) | passou; 384/384 |
| `npm run e2e:sales` (2026-12-14) | 20/20, axe 0 em 28 telas, incluindo as 5 abas da Central de anúncios |
| `me marketing run b01-confeitaria` | 17/17 passos, 20 criativos (80 a 99), campanha em rascunho, custo 0 |
| `npm run check` | passou (lint, tipos, build, testes); 312/312 em 2026-12-13 |
| `npm run e2e:sales` (Edge sem janela) | 20/20 cenários do prompt, axe 0 em 21 telas, depois das correções da auditoria |
| Auditor independente da Etapa 08 | reprovado (1 alto) → corrigido com testes; reauditoria pendente ([docs/etapa08/auditoria.json](docs/etapa08/auditoria.json)) |
| `npm run e2e:calda` (Edge sem janela) | 14/14 passos: fluxo completo, backup e restauração, licença adulterada e válida, offline, cancelamento, endereço malformado, desktop |
| axe-core 4.14.1 na Calda (dentro do E2E) | 0 violações WCAG 2.2 AA em 25 verificações (11 telas em claro e escuro, onboarding, termos e privacidade) |
| Auditor independente | aprovado com ressalvas, 0 críticos, 0 altos ([docs/etapa07/auditoria.json](docs/etapa07/auditoria.json)) |
| Validador do cofre | nenhum erro, 1 aviso antigo |
| Teste integrado real (executor Claude Code) | 12 de 17 etapas + 1 revisão; parou no teto diário (US$ 5,07) |
| Falha e recuperação (interrupção, falha de agente, dependência, duplicidade, gasto e publicação não autorizados, limite, memória) | cobertos por testes automatizados |
| OpenBot real | não executado: app fechado |
| AI Brain pessoal | nenhum arquivo alterado |

## Próximos passos

0. Ações do Luis da Etapa 10 (pendência 000). A Etapa 11 só começa com o prompt dele.
1. Decisões do Luis (pendências 00 e 0), deixadas para o fim a pedido dele.
2. Etapa 09: integrações reais na ordem de INTEGRATION_SETUP.md, com aprovação.
3. Fechar o teste integrado da Etapa 05 (pendência 1).
