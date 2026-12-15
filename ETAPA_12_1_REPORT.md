# Etapa 12.1 · Recuperação operacional e consolidação · 15/12/2026

Pedido integral: [docs/prompts/retomada/ETAPA_12_1.md](docs/prompts/retomada/ETAPA_12_1.md). Branch `continuidade/homologacao-calda`, sobre `b860809`, preservando `91e809e` e `1678301`. **Parecer: NO-GO para produção.** Nada foi publicado, gasto, contratado ou enviado. Sem push, merge ou commit nesta sessão, por decisão do titular. A Etapa 13 não foi iniciada.

Convenção: **FATO** = verificado nesta sessão com comando ou fonte datada; **HIPÓTESE** = não validado; **TESTE** = dado sintético ou fictício.

## 1. Estado real das 13 etapas

| Etapa | Status | Evidência desta sessão | Pendência / próxima ação |
|---|---|---|---|
| 01 · MoneyEngine Brain | Funcional em ambiente de teste | Cofre original não localizado nos locais autorizados. Reconstrução em `resources/brain` (26 notas) + 19 modelos + 12 perfis + índice gerados por código; instalação local com 58 notas; `brain verify` OK; 10 testes de portabilidade | Titular decide se a memória reconstruída vira oficial ou indica o cofre original (D-045) |
| 02 · Fundação | Concluída e verificada | `npm run check`: lint, tipos, 420/420 testes, build 0.4.0; Node 24.22.1 | — |
| 03 · Equipe | Funcional em ambiente de teste | 12 definições sincronizadas (`agents sync --check`); 12 papéis executaram tarefas reais na fila do ensaio (seção 3) | Executor headless `claude -p` sem login; OpenBot ausente |
| 04 · Ferramentas | Parcialmente concluída | 46 skills com `SKILL.md`; terceiros com `SOURCE.md`; FFmpeg 9.0.2, Edge, uvx, MCP Playwright e Context7 usados de fato pelos agentes | `gh` ausente nesta máquina (catálogo o marca pronto); Lighthouse, Gitleaks pendentes |
| 05 · Orquestração | Funcional em ambiente de teste | Run `calda-12-1` 13/13 pela fila isolada com dependências, mensagens e resultados padronizados; fila recusou mensagem a partir de tarefa alheia (PERMISSION_DENIED) | Execução agendada (`me tick`/OpenBot) não testada |
| 06 · Mineração | Parcialmente concluída | Dossiê da Etapa 06 recuperado; Offer Hunter e Market Researcher reconfirmaram fontes em 15/12 e acharam concorrente novo | Diferenciação continua 1/5; validação por pré-venda pendente |
| 07 · Calda | Funcional em ambiente de teste | e2e 14/14 (axe 0 violações); testes de domínio 16/16 e serviços 8/8 reexecutados pelo Product Developer | Revogação depende de abrir online; `SUPPORT_EMAIL` vazio |
| 08 · Vendas | Funcional em ambiente de teste | e2e 20/20, axe em 28 telas, reembolso, revogação e bloqueios | Sem cobrança ou entrega externa |
| 09 · Integrações | Aguardando integração externa | `integrations status`: só Obsidian e GitHub disponíveis; Claude Code instalado sem login | Ações humanas 1–7 |
| 10 · Marketing | Aguardando aprovação humana | 6 MP4 1080×1920 decodificados sem erro; 12 artes e 3 carrosséis com dimensões medidas; calendário de 30 dias | Revisão no painel e aprovação ativo a ativo |
| 11 · Finanças | Aguardando aprovação humana | 18 cenários recalculados e coerentes; `check-spend` BLOQUEADO (política em rascunho) | Política financeira e contador |
| 12 · Homologação | Bloqueada | Local aprovado; externos ausentes | Ações humanas obrigatórias |
| 13 · Produção | Não iniciada | — | Exige homologação externa e aprovação expressa |

## 2. Memória coletiva

- **Recuperado:** nada do cofre original (não encontrado; nenhum cofre pessoal consultado).
- **Reconstruído:** Command Center, contexto, regras, roadmap, checkpoint, agentes, inteligência de mercado, mineração, fábrica, funis, criativos, tráfego, orgânico, atendimento, finanças, expansão, biblioteca de ferramentas, memória coletiva (decisões, aprendizados, erros, experimentos), operações, relatórios, modelos, inbox, mídia e arquivo histórico — só com fatos do Git.
- **Indisponível:** histórico operacional, aprendizados e tarefas da máquina original.
- **Portabilidade:** `npm run setup`, `brain:install|validate|export|restore` (ver [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md)). Correções nesta sessão: notas da base editadas localmente não saem sem `--include` explícito.
- **Testado** (`packages/cli/test/brain-portable.test.ts`, 10 testes): instalação repetida sem sobrescrita, exportar/restaurar em pasta nova, inclusão explícita, 7 tipos de dado sensível sintético bloqueados, caminhos não portáteis, regra alterada, pacote corrompido/renomeado/ilegível, limites de tamanho e quantidade, marca de instalação ausente ou adulterada, junção da pasta de dados, junção do cofre, vínculo físico, precedência do cofre externo, bloqueio para executor e instalação concorrente com resto de instalação interrompida.

## 3. Agentes e ensaio operacional

Fila isolada `data/homologacao-12-1`, run `calda-12-1`, 13/13 concluídas. Nada publicado; custo de API R$ 0.

| # | Papel | Como foi invocado | Entrega verificável |
|---|---|---|---|
| 1 | Orchestrator | Subagente genérico do Claude Code com a definição do papel | Plano, recorte e bloqueios |
| 2 | Offer Hunter | idem | 4 fontes datadas; concorrente Precifica (R$ 9,90) |
| 3 | Market Researcher | idem | Taxa Hotmart reconfirmada na Central de Ajuda (9,9% + R$ 2,49 acima de R$ 10) |
| 4 | Financial Analyst | **Tipo nativo `.claude/agents`** | Contribuição R$ 38,72 (6%) / R$ 34,06 (15,5%); 18 cenários coerentes; gasto bloqueado |
| 5 | Product Developer | nativo | `channelPrices` e ficha técnica demonstráveis; 24 testes do produto |
| 6 | Designer | nativo | `peca.html`, axe 0 violações |
| 7 | Copywriter | nativo | Copy com limitações explícitas |
| 8 | Creative Producer | nativo | PNG 1080×1350 medido; conferido visualmente |
| 9 | Traffic Manager | nativo | Simulação CPA R$ 25 > teto R$ 22,99 → cortar |
| 10 | Organic Growth | nativo | Dias 10, 13, 22, 23 do calendário; condição de aprendizagem |
| 11 | Customer Success | nativo | Caso de troca de aparelho com citações de código |
| 12 | Auditor | nativo | Aprovado com ressalvas: 0 crítico, 0 alto, 3 médios, 4 baixos |
| 13 | Orchestrator | nativo | Consolidação e nota no Brain |

Limites honestos: não houve invocação por `claude -p` (sem login) nem por OpenBot (não instalado). Os subagentes nativos rodaram dentro desta sessão do Claude Code (plano já contratado). A nota de aprendizado foi preenchida editando o arquivo via `node -e`, porque `brain new` não aceita corpo — desvio do prefixo do ensaio, dentro do cofre gerenciado.

**Achados médios a corrigir na próxima rodada:** fórmula da peça e da copy sem imposto (o produto inclui); sensibilidade de preço R$ 29/39/97 não feita; rascunho de atendimento não salvo. Lacunas reais de suporte: `SUPPORT_EMAIL` vazio, "formulário de suporte" inexistente, divergência entre modo demonstração e somente leitura após revogação, limite de aparelhos indefinido.

## 4. Skills, MCPs, plugins e licenças

46 diretórios de skills (14 próprias + terceiros com `SOURCE.md` e commit fixo em `configs/vendored-skills.json`). MCPs do projeto (`.mcp.json`): Playwright 0.0.87 (usado pelo Market Researcher e pelo Designer; bloqueia `file://`) e Context7 (carregado). Ferramentas locais testadas: FFmpeg, Edge, `me finance`, `me creative render`, `me audit a11y`. `gh` ausente. Nenhuma ferramenta paga instalada.

## 5. OpenBot

Não instalado neste computador. `npm run me -- openbot setup` (sem `--apply`) gerou em `data/openbot/` a configuração dos 12 papéis e o roteiro `CRIAR-AGENTES.md` (modo **Ask first**). `openbot status` exige `OPENBOT_CLI_PATH`. Dependência registrada em [HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md). Subagentes do Claude Code **não** são integração com OpenBot.

## 6. Testes (suítes separadas, sem sobreposição)

| Suíte | Histórico | Nesta sessão |
|---|---|---|
| `npm test` (unitários/integração, `node:test`) | 409 | **420/420** (+10 portabilidade, +1 diagnóstico de login) |
| `npm run e2e:calda` (navegador, arquivo fora do glob do `npm test`) | 14 | **14/14** com `ME_E2E_TEMP=1` |
| `npm run e2e:sales` (navegador) | 20 | **20/20**, axe em 28 telas |

Correção feita: o diagnóstico do Claude Code tratava `--version` como login. Uma fixture de teste com valor parecido com chave foi corrigida para não acionar o detector de segredos do próprio repositório (o detector estava certo).

## 7. Produto Calda

Aplicação local de ficha técnica, custo e preço por canal para confeitaria por encomenda. Aprovação **técnica**; **nenhuma venda real**. Preço R$ 49 pagamento único é HIPÓTESE. Concorrência: iFood grátis (calculadora e planilha), Precifica Premium R$ 9,90, planilhas de R$ 8,99 a R$ 97, apps de R$ 9,90 a R$ 24,90/mês. Recomendação (não substitui o produto): validar com pré-venda e CAC orgânico antes de qualquer mídia; considerar a sensibilidade de preço pedida pelo Auditor.

## 8. Materiais preservados (FATO: decodificados e medidos)

6 MP4 1080×1920 h264 (v1–v3 com AAC, 25–32 s; v4–v6 com 15 s, sem áudio), 0 erros de decodificação. 12 artes (e1–e5 em 8 arquivos, e6–e9) em 1080×1350, 1080×1920 ou 1080×1080. 3 carrosséis (k1 com 5 quadros, k2 e k3 com 3). Calendário de 30 dias. Páginas, entrega, revogação e painel cobertos pelos e2e. Nada foi reconstruído.

## 9. Finanças

Taxa Hotmart (FATO, 15/12): 9,9% + R$ 2,49. Imposto, reembolso, CAC e volume: HIPÓTESE. CAC máximo para margem de 20%: R$ 14,36 / R$ 22,99 / R$ 26,45 (pessimista/intermediário/otimista). Gasto real: R$ 0; política em rascunho bloqueia qualquer gasto.

## 10. Integrações

Matriz e ações em [HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md). Status ao vivo: `npm run me -- integrations status`.

## 11. Versionamento

Alterações locais não commitadas (por decisão do titular nesta sessão). Commits preservados: `91e809e`, `1678301`. Revisar o diff antes de qualquer commit; não versionar `data/`, `.env`, bancos nem pacotes `*.me-brain.json` (todos ignorados).

## 12. Próximo passo exato

1. Titular: `claude auth login` no próprio terminal e decisão sobre a memória (ações 1 e 2).
2. Corrigir os 3 achados médios do Auditor pela fila.
3. Titular revisa o diff e decide commit e publicação da branch.
