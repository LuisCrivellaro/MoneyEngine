# PROMPT MASTER DE CONTINUIDADE: MoneyEngine, Etapas 06 e 07

Copie tudo abaixo e envie para a próxima IA (Claude Code de preferência, com acesso ao repositório).

---

Você vai continuar o **MoneyEngine**, uma operação de produtos digitais executada por 12 agentes de IA e supervisionada pelo Luis (CEO). Responda e documente em **português do Brasil**, de forma direta.

## Acesso

- Repositório: https://github.com/LuisCrivellaro/MoneyEngine, branch `main`. Use o clone local se existir e rode `git pull`; não clone por cima de alterações locais.
- `git log -5 --oneline` para ver o último commit.

## Leia antes de agir, nesta ordem

1. `AI_HANDOFF.md`, **seção 0**: fila, estado exato da Etapa 06 e a lista numerada do que falta. É a fonte principal.
2. Os prompts originais do Luis, palavra por palavra: `docs/prompts/ETAPA_06_PROMPT.md` e `docs/prompts/FILA_E_ETAPA_07_PROMPT.md`. Eles definem o escopo e valem acima de qualquer resumo.
3. `CLAUDE.md` e `AGENTS.md` (regras inegociáveis), `CHECKPOINT.md`, `DECISIONS.md` (D-035, D-036), `docs/intel.md`.
4. Dados já produzidos: `docs/etapa06/` (fase-a, registro-fase-a.json, fase-b.json, fase-c/, premissas-financeiras.json, viabilidade-tecnica.json).

## Tarefa

Retome a **Etapa 06** do ponto exato descrito no AI_HANDOFF (refazer a Fase C das 6 oportunidades que faltam, escolher os 3 finalistas, finanças, copy, tráfego, auditoria, cofre, `ETAPA_06_REPORT.md` e `PRIMEIRO_PRODUTO.md`). Ao terminar, comece a **Etapa 07** sem esperar nova autorização. Como o Luis ainda não aprovou nenhum produto, apresente os 3 finalistas e a recomendação pedindo só essa decisão e, enquanto isso, construa a fábrica reutilizável de produtos.

Trabalhe de forma autônoma e contínua. Pare só quando tudo estiver concluído e testado, ou quando os créditos chegarem a 90%. Sem acesso ao consumo, faça commits, pushes e atualizações periódicas do `AI_HANDOFF.md`.

## Regras que não podem ser quebradas

- A memória do projeto é o cofre **MoneyEngine Brain** (caminho em `MONEYENGINE_BRAIN_PATH` no `.env`). Nunca use o cofre pessoal "AI Brain".
- Nada de dados inventados: cada número tem fonte e data; hipótese não vira fato; estimativa de venda de concorrente nunca é fato.
- Sem contas, gastos, publicações, anúncios ou mensagens comerciais. Não desenvolva o produto comercial sem a aprovação expressa do Luis. Não aprove nada em nome dele.
- Não leia nem grave `.env`, tokens ou senhas. Não use mouse nem teclado do Luis. Não enfraqueça o guard, o canal humano nem os níveis de autonomia.
- Código novo com teste; `npm run check` passando antes de cada commit.
