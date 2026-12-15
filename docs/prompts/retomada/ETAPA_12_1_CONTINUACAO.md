Continue a Etapa 12.1 do MoneyEngine nesta mesma máquina. Fale em português brasileiro. O trabalho foi executado localmente por uma sessão do Claude Code e NÃO foi commitado. Não reinicie nem deduza o estado pelo GitHub.

Pasta local do repositório MoneyEngine.

Branch: continuidade/homologacao-calda. Preserve os commits 91e809e e 1678301 (sobre b860809), todas as alterações sem commit e os arquivos novos. Não faça reset, clean, checkout destrutivo nem stash.

## Regras desta continuação

- **Não faça commit, push, pull nem merge.** O titular decide isso depois, pessoalmente.
- Quando o titular autorizar um commit no futuro: nenhuma linha de coautoria de IA e confirmar com ele a identidade Git, porque esta máquina está configurada como uma identidade local, que não é a conta dona do repositório. O titular não quer aparecer como colaborador.
- Não inicie a Etapa 13. Não gaste, contrate, publique, crie contas, envie mensagens externas nem altere serviços externos. Não exponha credenciais nem leia `.env`. Nenhum outro repositório ou cofre pessoal. Não use permissões irrestritas. Não aprove nada em nome do titular.
- A operação continua em NO-GO.

## Leia antes de escrever

1. `git status -sb`, `git log -3 --oneline`, `git diff --stat` e `git ls-files --others --exclude-standard`.
2. AI_HANDOFF.md (a primeira seção prevalece), ETAPA_12_1_REPORT.md, HUMAN_ACTIONS_REQUIRED.md, ENVIRONMENT_SETUP.md, CLAUDE.md, AGENTS.md e DECISIONS.md (D-045).
3. Rode `npm.cmd run me -- status`, `npm.cmd run brain:validate` e `node packages/cli/test/e2e/ensaio.ts workflows status calda-12-1`. O run deve aparecer com 13/13.

## Estado recebido do Claude Code

- Portabilidade da memória: `packages/memory/src/portable.ts` e `packages/cli/src/brain-portable.ts`, com 10 testes em `packages/cli/test/brain-portable.test.ts`. Uma nota da base editada localmente só é exportada com `--include` explícito.
- Diagnóstico do Claude Code (`packages/integrations/src/claude-code.ts` e `probes.ts`): o sistema separa instalado (`--version`), login (só o campo `loggedIn` de `auth status`) e invocação, que só a fila comprova. Neste computador o Claude Code está instalado, sem login.
- Ensaio `calda-12-1` com 13/13 tarefas na fila isolada `data/homologacao-12-1`. As tarefas 1 a 3 rodaram por subagente genérico com a definição do papel; as 4 a 13, pelo tipo nativo `.claude/agents`. Não houve execução por `claude -p` nem pelo OpenBot. A nota de aprendizado está no Brain local.
- Testes desta sessão: `npm run check` 420/420; e2e da Calda 14/14 e de vendas 20/20, ambos com `ME_E2E_TEMP=1`.
- Documentos atualizados: AI_HANDOFF, CLAUDE, AGENTS, README, ARCHITECTURE, ROADMAP, CHECKPOINT, DECISIONS (D-045), PRODUCTION_READINESS e GO_LIVE_CHECKLIST. Documentos novos: ETAPA_12_1_REPORT, HUMAN_ACTIONS_REQUIRED e ENVIRONMENT_SETUP.

## O que falta, em ordem

1. **Corrigir os 3 achados médios do Auditor pela fila do ensaio**, sempre com o prefixo `node packages/cli/test/e2e/ensaio.ts`. Crie tarefas novas pelo Orchestrator, com `tasks delegate`, sem reabrir as concluídas.
   - Designer e Copywriter: a fórmula exibida na peça e no texto de venda (`data/creative/ensaio-12-1/`) deve incluir o imposto, como faz `channelPrices` em `products/b01-confeitaria/src/calc.ts` (linha 142). Gere arquivos novos, preserve os originais, renderize o PNG 1080×1350 e confira as dimensões com ffprobe.
   - Financial Analyst: sensibilidade de preço em R$ 29, R$ 39 e R$ 97, com `npm run me -- finance unit` e `finance max-cac`, usando a taxa Hotmart de 9,9% + R$ 2,49 e impostos de 6% e de 15,5%.
   - Customer Success: salvar o rascunho de atendimento do caso "troquei de celular" em `data/creative/ensaio-12-1/suporte.md`, sem dados pessoais e citando arquivo e linha.
   - O Auditor revisa as três correções. Não marque como invocação o que foi só simulação.
2. **Lacunas de suporte (sem decidir pelo titular):** documente no ETAPA_12_1_REPORT e na base de suporte, como decisão pendente do titular:
   - `SUPPORT_EMAIL` vazio (`products/b01-confeitaria/src/config.ts`, linha 9);
   - o guia do cliente cita um "formulário de suporte" que não existe;
   - divergência sobre o estado após a revogação: a base diz modo demonstração, `comercial.md` diz somente leitura;
   - limite de aparelhos indefinido.
   Corrija só textos que estejam factualmente errados em relação ao código.
3. **Pequenos ajustes técnicos, com teste:**
   - Avalie se `me brain new` deveria aceitar corpo, por exemplo com `--body-file`, respeitando os escopos de escrita e o bloqueio de segredos. O Orchestrator precisou editar a nota direto.
   - Avalie se o catálogo `configs/tools.json` deveria indicar que o `gh` depende da máquina. Não marque nada como pronto sem evidência.
   - Não altere testes só para passarem.
4. **Regressão:** `npm.cmd run check`; depois `npm.cmd run e2e:calda` e `npm.cmd run e2e:sales`, com `ME_E2E_TEMP=1` definido só no processo. Reporte cada suíte separadamente.
5. **Documentação:** atualize ETAPA_12_1_REPORT, CHECKPOINT e a primeira seção do AI_HANDOFF com o que mudou, os testes e o que continua bloqueado. Revise o diff e cada arquivo novo para excluir segredos, dados pessoais, bancos e caminhos particulares. Nada de `data/`, `.env`, `*.sqlite` ou `*.me-brain.json` no versionamento.
6. **Pare e avise o titular.** Liste o que foi feito, os testes, as pendências e as ações humanas de HUMAN_ACTIONS_REQUIRED.md:
   - login do Claude CLI;
   - decisão sobre a memória;
   - preço e termos;
   - Hotmart, hospedagem, domínio e e-mail;
   - contabilidade;
   - OpenBot.
   Não faça commit.

Se chegar a 5% de uso disponível, pare, salve o progresso no CHECKPOINT e no AI_HANDOFF e escreva um prompt de retomada atualizado em docs/prompts/retomada/.
