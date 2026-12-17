# Etapa 12.2 · Consolidação operacional e homologação local · 17/12/2026

Pedido integral: [docs/prompts/retomada/ETAPA_12_2.md](docs/prompts/retomada/ETAPA_12_2.md). Branch `continuidade/homologacao-calda`. Máquina: a do titular, com o cofre original (chamada aqui de **máquina B**; a das Etapas 11 a 12.1 é a **máquina A**). Convenção: **FATO** = verificado nesta sessão; **HIPÓTESE** = não validado; **TESTE** = dado sintético.

## 1. Resumo executivo

- **Nível A (pronto tecnicamente em ambiente local): atingido, com ressalvas.** Código, produto e fila funcionam nesta máquina; 13 tarefas reais rodaram pela fila com os 12 papéis; testes atuais aprovados; nenhum achado crítico aberto. Ressalvas: o OpenBot não executou nenhuma tarefa, e a memória oficial depende de uma decisão do titular.
- **Nível B (lançamento controlado): não atingido.** Faltam todas as integrações externas, preço e termos aprovados, contador e aprovação dos materiais.
- **Nível C (operação validada): não atingido.** Zero clientes e zero vendas.
- **Parecer: NO-GO para lançamento.** Nada foi publicado, gasto, contratado ou enviado.

## 2. Tarefas recuperadas

| O que o prompt citava | Achado | Evidência |
|---|---|---|
| Branch `continuidade/homologacao-calda` e commit `947c781` | No início da sessão não existiam neste computador nem no GitHub. Depois o titular publicou a branch: `91e809e`, `1678301`, `947c781`, `79f7fc8` sobre `b860809` | `git ls-remote origin`; `git log main..HEAD` |
| "Alterações não commitadas" | Já estavam no commit `79f7fc8` (feito na máquina A) | `git show --stat 79f7fc8` |
| Fila persistente e a revisão de 5 tarefas (3 concluídas, troca de celular interrompida, Auditor dependente) | **Não transferível**: ficava em `data/homologacao-12-1` da máquina A (`data/` não é versionado). Os artefatos das 3 tarefas concluídas também não vieram | `ls data/`; plano do Orchestrator (tsk_0mxrt53j2676495d40c67) |
| Como foi retomado | As 5 tarefas foram refeitas pela fila real desta máquina, dentro da rodada `homologacao-12-2`: troca de celular (Customer Success + Product Developer), fórmula com imposto (Designer + Copywriter), sensibilidade de preço (Financial Analyst) e a auditoria | [docs/etapa12-2/agentes.md](docs/etapa12-2/agentes.md) |

Para não haver dois agentes na mesma tarefa, a fila reserva cada uma com lease (`claim`), e nenhuma tarefa antiga da máquina A existe aqui. Uma tarefa pronta da Etapa 05 entrou num lote filtrado só por agente (sem gasto); foi corrigido com `--run` (seção 19).

## 3. Tarefas concluídas nesta etapa

1. Troca de celular: procedimento ([troca-de-celular.md](products/b01-confeitaria/suporte/troca-de-celular.md)) e 5 testes do comportamento técnico.
2. Falha de licenciamento corrigida (restauração reativava código cancelado), com 3 testes que reprovam sem a correção.
3. Rodada de 13 tarefas pela fila real com os 12 papéis, executor Claude Code headless.
4. Auditoria pela fila (Auditor) e auditoria de código separada (subagente Auditor): ver [AUDIT_REPORT.md](AUDIT_REPORT.md).
5. Revisão financeira independente com os 4 preços ([financeiro.md](docs/etapa12-2/financeiro.md)).
6. Auditoria dos materiais com medição real ([marketing.md](docs/etapa12-2/marketing.md)).
7. Validação comercial documental e experimento sem mídia paga ([validacao-comercial.md](docs/etapa12-2/validacao-comercial.md)).
8. Portabilidade: `.gitattributes` (clone limpo falhava no lint), `me brain merge-base`, teste de clone limpo.
9. Lista única de ações humanas ([HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md)).

## 4. Estado real das 13 etapas

| Etapa | Estado em 17/12/2026 | Evidência nesta máquina |
|---|---|---|
| 01 · Brain | Funcional; aguarda decisão | Cofre original acessível (127 notas, até a Etapa 10); 19 notas reconstruídas a copiar (A1) |
| 02 · Fundação | Concluída | `npm run check` aprovado (seção 17) |
| 03 · Equipe | Funcional | 12 papéis, 13 tarefas reais pela fila |
| 04 · Ferramentas | Parcial | Catálogo × capacidade real divergem em 4 pontos ([agentes.md](docs/etapa12-2/agentes.md)) |
| 05 · Orquestração | Funcional | Fila, dependências, leases, tetos de custo, bloqueio de ação em nome do Luis; agendamento (`me tick`/rotinas) desligado |
| 06 · Mineração | Parcial | Retriagem B01: 61 → 57, recomendação "investigar" |
| 07 · Calda | Funcional em teste | e2e 14/14; serviços 16/16 |
| 08 · Vendas | Funcional em teste | e2e 20/20 |
| 09 · Integrações | Aguardando externos | Só Obsidian e GitHub conectados |
| 10 · Marketing | Aguardando aprovação | 6 MP4 e 23 PNG medidos |
| 11 · Finanças | Aguardando aprovação | 4 preços × 2 impostos conferidos por script independente |
| 12 · Homologação | Local feita; externa bloqueada | Esta etapa |
| 13 · Produção | Não iniciada | Exige aprovação expressa |

## 5. MoneyEngine Brain

- **Recuperado:** o cofre original existe nesta máquina (`MONEYENGINE_BRAIN_PATH`), com 127 notas e histórico até a Etapa 10. Na máquina A ele estava indisponível.
- **Reconstruído:** 26 notas em `resources/brain` (Git); 19 não existem no original.
- **Indisponível:** a nota de aprendizado do ensaio da 12.1 e a fila da máquina A (ficaram no `data/` de lá).
- **Fonte única proposta:** o cofre original, completado pelas 19 notas (`me brain merge-base --apply`, só no terminal do titular; a cópia automática foi bloqueada pela proteção do Claude Code). D-045 já dá precedência ao cofre externo.
- **Testado:** consulta (`brain recall`), registro pelos agentes (notas criadas, mas só com metadados: limite de ferramenta), portabilidade (13 testes, incluindo `merge-base`), escrita concorrente e filtro de dado sensível (testes da 12.1 reexecutados). **Não testado:** abrir o cofre num segundo computador (depende da decisão A1).

## 6. Evidências dos 12 agentes

Tabela completa em [docs/etapa12-2/agentes.md](docs/etapa12-2/agentes.md). Resumo: todos os 12 executaram tarefas reais da rodada `run_0mxrt53j0f5081e9d8f1a` como **agentes nativos invocados pelo executor da fila** (`claude -p --agent <id>`), com uso registrado. 4 terminaram como parciais por limite de ferramenta, não por falha.

## 7. Skills e ferramentas

46 skills catalogadas (12.1). Nesta rodada, as diferenças entre catálogo e capacidade real foram: `ffprobe` bloqueado para o Creative Producer; corpo de nota no cofre não gravado por 3 papéis; `me intel score` não executado pelo Offer Hunter; papéis sem escrita no repositório. Essenciais para o lançamento, e funcionando: `me finance`, `me sales`, `me products`, `me marketing`, Edge/Playwright, FFmpeg (pela sessão), WebSearch. `gh` está instalado e autenticado nesta máquina, mas não é necessário: o Git atende.

## 8. Executor operacional comprovado

**Claude Code headless pela fila** (`me run --executor claude-code`): 13/13 tarefas, US$ 4,84 informados contra o teto diário de US$ 5 (estimativa do Claude Code; conta Pro, sem chave de API). Reserva com lease, tetos por tarefa e por dia, limite de execuções por agente, recuperação de lease vencido e bloqueio de ação em nome do Luis foram exercitados ou estão cobertos por testes.

## 9. OpenBot

Instalado nesta máquina e acessível durante a verificação: `openbot status` encontrou 3 dos 12 agentes (os outros 9 existem com nomes sem o prefixo "MoneyEngine "). `openbot install --apply` instalou instruções e skills nos 3. Todos usam o provedor Codex, logado com ChatGPT. Quando a execução foi disparada, o app tinha sido fechado pela janela (log: `main_window_closed`, `requested`); o executor recusou sem executar nada. **Nenhuma tarefa foi executada pelo OpenBot.** Falta: renomear os 9 agentes, deixar o app aberto e rodar a prova (HUMAN_ACTIONS C6 e C7).

## 10. Calda

Fórmulas conferidas de forma independente: preço = custo ÷ (1 − taxa − imposto − margem), arredondado para cima (60 ÷ 0,77 = R$ 77,93; o `comercial.md` dizia R$ 77,92, corrigido). Licença: Ed25519 offline, **sem limite técnico de aparelhos**; revogação só chega com internet. Restauração corrigida. Testes: serviços 16/16, e2e 14/14 (backup, restauração, licença adulterada e válida, offline, cancelamento, axe 0). Sem mudança comercial no produto.

## 11. Validação comercial

Só documental (9 fontes datadas de 17/12/2026) e um plano de experimento de 21 dias sem mídia paga, com 10 perguntas de entrevista. **Nenhuma intenção de compra medida.** Concorrente direto de pagamento único mais barato encontrado: Doce no Preço (R$ 39 à vista). Anuais: Lucro na Confeitaria (R$ 199,90) e Gestão Viver (R$ 99,90). [validacao-comercial.md](docs/etapa12-2/validacao-comercial.md)

## 12 e 13. Preço e projeções

Ver [financeiro.md](docs/etapa12-2/financeiro.md). Com R$ 49 e imposto de 6%: contribuição de R$ 32,79 por venda antes de mídia; CAC de equilíbrio R$ 32,79; CAC máximo para margem de 20% R$ 22,99; ROAS de equilíbrio 1,50. Com CAC de R$ 35, R$ 29, R$ 39 e R$ 49 perdem dinheiro por venda paga. Recomendação de teste: R$ 49 com aquisição só orgânica, medindo a reação a R$ 39 e R$ 97. A taxa Hotmart foi reconfirmada na página oficial em 17/12.

## 14. Materiais publicitários

6 vídeos (1080×1920) e 23 imagens medidos; nenhum valor errado nas peças. Há 2 ajustes de texto da fórmula aguardando aprovação; o exemplo do bolo de R$ 30 não existe nas peças versionadas. Pendente: licença comercial da voz do Windows. [marketing.md](docs/etapa12-2/marketing.md)

## 15 e 16. Integrações

Disponíveis: Obsidian, GitHub, Claude Code (login ativo; falta `CLAUDE_CLI_PATH` no `.env`). OpenBot instalado e não provado. Pendentes e indispensáveis: Hotmart, hospedagem HTTPS, domínio, e-mail transacional. Não solicitados: Supabase, n8n, R2, WhatsApp, GA4 e anúncios. Ciclo comercial: os 15 passos do prompt estão cobertos localmente pelo e2e de vendas (20/20: página, checkout de teste, webhook autenticado, pedido, licença, e-mail preparado, acesso, ledger, suporte, duplicado, falha de entrega, reprocessamento, reembolso, revogação, dashboard, logs, acesso não autorizado). **Dependem de conexão externa:** pagamento real, webhook real da Hotmart, envio de e-mail, entrega por HTTPS e revogação num aparelho real.

## 17. Testes realizados (máquina B, Node 24.15.0, Windows 11)

| Suíte | Comando | Versão do código | Resultado |
|---|---|---|---|
| Base antes das mudanças | `npm run check` | `79f7fc8` + `.gitattributes` | 422/422; lint, tipos e build OK |
| Navegador Calda | `ME_E2E_TEMP=1 npm run e2e:calda` | idem | 14/14, axe 0 |
| Navegador vendas | `ME_E2E_TEMP=1 npm run e2e:sales` | idem | 20/20, axe 0 em 28 telas |
| Clone limpo sem `.gitattributes` | `git clone` + `npm ci` + `npm run setup` + `npm run lint` | `79f7fc8` | setup OK; **lint falhou com 281 erros (CRLF)** → corrigido |
| Final: tudo | `npm run check` | código desta etapa | **435/435**, 117 suítes; lint, tipos e build OK |
| Final: Calda | `ME_E2E_TEMP=1 npm run e2e:calda` | idem | 12/14 na 1ª execução, com a máquina carregada por outros testes; **14/14** na 2ª e na 3ª (intermitência de tempo, em observação) |
| Final: vendas | `ME_E2E_TEMP=1 npm run e2e:sales` | idem | **20/20**, axe em 28 telas |
| Clone limpo com `.gitattributes` | ver [CHECKPOINT.md](CHECKPOINT.md) | depois dos commits | registrado no checkpoint |

As suítes não se somam: o `npm test` não inclui os e2e.

## 18 a 20. Auditoria, problemas corrigidos e restantes

Duas auditorias separadas: Auditor pela fila (0 crítico, 0 alto) e Auditor de código (1 alto, 5 médios, 2 baixos). Corrigidos e testados: A1 (canal humano contornável por variável de ambiente, **alto**), A2 (agente cancelava tarefa em aprovação), A3 (backup trocava licença válida por cancelada), M3 (backup desfazia cancelamento), A7, B2 e B4. A6 (restauração sem transação única) também foi corrigido depois do primeiro push. Restam: M1 e M2 (fontes do Offer Hunter), decisões A4 e M4 do titular. A8 não procede. Detalhes em [AUDIT_REPORT.md](AUDIT_REPORT.md).

## 21. Commits locais

Ver [CHECKPOINT.md](CHECKPOINT.md) (hashes, arquivos, comando de publicação).

## 22. Ações humanas

[HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md): 10 decisões, 6 de contabilidade, 8 de contas (C5 a C7 são rápidas: `CLAUDE_CLI_PATH`, renomear 9 agentes no OpenBot e deixar o app aberto para a prova) e 6 autorizações.

## 23 e 24. Prontidão e parecer

Nível A atingido com ressalvas (OpenBot não provado, memória oficial pendente). **NO-GO** para lançamento: nenhuma integração externa e nenhuma decisão comercial aprovada.

## 25. Próximo passo exato

1. Titular: A1 (`npm run me -- brain merge-base --apply`), C5 e C6, abrir o OpenBot e pedir a prova C7.
2. Titular: A3 a A7 e B1 a B3 (preço, oferta, suporte, garantia, aparelhos, fornecedor, impostos).
3. Depois: C1 a C4 e a homologação externa do ciclo com o checkout da Hotmart em modo privado.

## Resumo para os proprietários

- **O que está pronto:** a Calda e o sistema de vendas funcionam em teste nesta máquina. Os 12 agentes trabalharam de verdade pela fila, e duas auditorias independentes não deixaram nenhum problema crítico ou alto em aberto. Os testes passam.
- **O que foi corrigido:** uma falha que reativava licença cancelada ao restaurar backup; uma brecha que permitia a um agente se passar pelo Luis numa situação específica; quebras de linha que impediam o projeto de passar nos testes depois de baixado do GitHub no Windows.
- **O que falta e só vocês podem fazer:** decidir preço, oferta, suporte e garantia; falar com o contador; criar e conectar Hotmart, hospedagem, domínio e e-mail; autorizar a cópia da memória; renomear 9 agentes no OpenBot. Lista completa, em ordem: [HUMAN_ACTIONS_REQUIRED.md](HUMAN_ACTIONS_REQUIRED.md).
- **Parecer:** NO-GO para vender hoje. Não houve gasto, publicação, contato com clientes nem push.
