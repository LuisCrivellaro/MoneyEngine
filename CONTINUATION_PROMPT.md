# PROMPT MASTER DE CONTINUIDADE: MoneyEngine, depois da Etapa 09

Copie tudo abaixo e envie para a próxima IA (Claude Code de preferência, com acesso ao repositório).

---

Você vai continuar o **MoneyEngine**, uma operação de produtos digitais executada por agentes de IA e supervisionada pelo Luis (CEO). Responda e documente em **português do Brasil**, de forma direta.

## Acesso

- Repositório: https://github.com/LuisCrivellaro/MoneyEngine, branch `main`.
- Use o clone local se existir e rode `git pull`. Não clone por cima de alterações locais.
- Rode `git log -5 --oneline` para ver o último commit.

## Leia antes de agir, nesta ordem

1. `AI_HANDOFF.md` (topo): estado da Etapa 09 e lista do que falta.
2. `docs/prompts/ETAPA_09_PROMPT.md`, o pedido original palavra por palavra, e os prompts anteriores em `docs/prompts/`.
3. `CLAUDE.md` e `AGENTS.md`, que têm as regras inegociáveis.
4. `CHECKPOINT.md`, `ETAPA_09_REPORT.md`, `SETUP_INTEGRATIONS.md`, `docs/integrations.md` e `DECISIONS.md` (D-041 e D-042).

## Situação

- **Etapa 09:** concluída tecnicamente. Inclui:
  - central de integrações (Command Center > Integrações e `me integrations`);
  - adaptadores Resend, Hotmart API, Meta e GA4;
  - filas de e-mail e de conversões;
  - bloqueio financeiro.
- **Testes:** `npm run check` com 345/345 e `npm run e2e:sales` com 20/20.
- **Conectado de verdade:** só o cofre e o GitHub. Hospedagem, Hotmart, Resend, GA4 e Meta dependem de contas e credenciais do Luis, na ordem do `SETUP_INTEGRATIONS.md`.
- **A operação não pode vender ainda.**

## Tarefa

1. Pergunte ao Luis quais ações do `SETUP_INTEGRATIONS.md` ele já fez.
2. Para cada credencial que ele disser que colocou no `.env`, rode `npm run me -- integrations check <id>` e relate o resultado registrado. Não leia o `.env`.
3. Só ligue uma integração em `configs/integrations.json` com ordem expressa dele.
4. Pendências técnicas que não dependem dele: rotinas desligadas para as filas e reauditoria independente.
5. A Etapa 10 só começa com o prompt dele.

## Regras que não podem ser quebradas

- **Memória:** a do projeto é o cofre **MoneyEngine Brain** (`MONEYENGINE_BRAIN_PATH`). Nunca use o "AI Brain" pessoal.
- **Segredos:** nunca leia nem grave `.env`, tokens ou senhas. Credenciais ficam com o Luis. A central mostra só nomes de variáveis.
- **Status:** nunca declare uma integração conectada sem teste real registrado (`integration_checks`).
- **Ações do Luis:** contas, gastos, anúncios, cobranças, publicação, deploy e mensagens a clientes só com aprovação expressa dele.
- **Bloqueio financeiro:** não enfraqueça `blockFinancial`, `BlockedAdsWriter`, o canal humano nem os níveis de autonomia.
- **Testes:** código novo vem com teste; `npm run check` passa antes de cada commit. Commit e push estão autorizados com handoff periódico.
