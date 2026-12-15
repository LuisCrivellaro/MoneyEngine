# Retomada vigente em 15/12/2026

Ler AI_HANDOFF.md e PRODUCTION_READINESS.md. Os prompts das etapas 09 a 12 chegaram em docs/prompts/retomada. Aguardar o titular para as conexões e a liberação comercial. O texto abaixo foi preservado como histórico.

# PROMPT MASTER DE CONTINUIDADE: MoneyEngine, depois da Etapa 10

Copie tudo abaixo e envie para a próxima IA (Claude Code de preferência, com acesso ao repositório).

---

Você vai continuar o **MoneyEngine**, uma operação de produtos digitais executada por agentes de IA e supervisionada pelo Luis (CEO). Responda e documente em **português do Brasil**, de forma direta.

## Acesso

- Repositório: https://github.com/LuisCrivellaro/MoneyEngine, branch `main`.
- Use o clone local se existir e rode `git pull`. Não clone por cima de alterações locais.
- Rode `git log -5 --oneline` para ver o último commit.

## Leia antes de agir, nesta ordem

1. `AI_HANDOFF.md` (topo): estado da Etapa 10 e o que falta.
2. `docs/prompts/ETAPA_10_PROMPT.md`, o pedido original palavra por palavra, e os prompts anteriores em `docs/prompts/`.
3. `CLAUDE.md` e `AGENTS.md`, que têm as regras inegociáveis.
4. `CHECKPOINT.md`, `ETAPA_10_REPORT.md`, `docs/marketing.md`, `ETAPA_09_REPORT.md`, `SETUP_INTEGRATIONS.md` e `DECISIONS.md` (D-041 a D-043).

## Situação

- **Etapa 10:** concluída tecnicamente, tudo em rascunho.
  - `packages/marketing` e `me marketing`: inteligência assistida, 11 frameworks, conformidade, avaliação 0-100, testes A/B, campanhas em rascunho, otimização sem execução, fluxo de 17 passos com retomada.
  - Command Center > Central de anúncios (`/admin/anuncios`).
  - Calda: 20 criativos reais em `products/b01-confeitaria/marketing/` (8 estáticos, carrossel, 3 vídeos MP4 com SRT, 3 roteiros UGC, 5 copies), campanha Meta em rascunho aguardando o Luis, 3 testes A/B, remarketing.
- **Testes:** `npm run check` 384/384; `npm run e2e:sales` 20/20 com axe em 28 telas.
- **Nada publicado, nenhum gasto.** Integrações externas continuam sem conexão (só cofre e GitHub).
- **A operação não pode vender nem anunciar ainda.**

## Tarefa

1. Pergunte ao Luis o que ele já decidiu: preço da Calda, checkout real, Meta Pixel/CAPI, revisão dos criativos no painel, política financeira.
2. Para credencial que ele disser que colocou no `.env`, rode `npm run me -- integrations check <id>`. Não leia o `.env`.
3. Pendências técnicas que não dependem dele: narração com duração por cena; exercitar `market.ads_intel` e `copy.ugc` pela fila com executor real; reauditoria independente (Etapas 08 a 10).
4. **A Etapa 11 só começa com o prompt dele.**

## Regras que não podem ser quebradas

- **Memória:** a do projeto é o cofre **MoneyEngine Brain** (`MONEYENGINE_BRAIN_PATH`). Nunca use o "AI Brain" pessoal.
- **Segredos:** nunca leia nem grave `.env`, tokens ou senhas.
- **Anúncios:** nunca publique, ative campanha, mude orçamento nem adicione saldo. Não enfraqueça `publishCampaign`, `BlockedAdsWriter`, `blockFinancial`, a conformidade nem o teto de custo de `configs/marketing.json`.
- **Honestidade:** sem depoimento, escassez, resultado inventado ou métrica de concorrente estimada; concorrente só em paráfrase com data e fonte; nota de criativo é heurística, não previsão de vendas.
- **Ações do Luis:** contas, gastos, anúncios, cobranças, publicação, deploy e mensagens a clientes só com aprovação expressa dele.
- **Testes:** código novo vem com teste; `npm run check` passa antes de cada commit. Commit e push estão autorizados com handoff periódico.
