# Auditoria · 17/12/2026 (Etapa 12.2)

**Parecer: nenhum achado crítico; o único alto foi corrigido e testado. NO-GO para lançamento** por dependências externas e decisões comerciais, não por defeito de código conhecido.

Duas auditorias independentes, separadas da implementação:

1. **Auditor pela fila** (tsk_0mxrt53ke64a646ab4923, executor Claude Code headless, agente nativo `auditor`): revisou as entregas dos agentes da rodada `run_0mxrt53j0f5081e9d8f1a`. Resultado: **APROVADO COM RESSALVAS**, 0 crítico, 0 alto, 4 médios, 5 baixos; 4 contas refeitas à mão conferem. Cobertura: 8 de 10 entregas. Ficaram sem auditoria o inventário de criativos e a concorrência, por causa do teto de US$ 1 por tarefa.
2. **Auditor de código** (subagente `auditor`, somente leitura, fora da fila): licenciamento, aprovações, gastos e publicação, webhooks. Resultado: 1 alto, 5 médios, 2 baixos. Áreas **não verificadas** por limite de turnos: credenciais e dados pessoais no diff, e `.gitattributes` e binários. Essas duas foram conferidas depois pela sessão (fim deste documento).

## Achados e tratamento

| # | Gravidade | Origem | Achado | Tratamento | Teste |
|---|---|---|---|---|---|
| A1 | **Alta** | Código | Canal humano contornável: `NODE_TEST_CONTEXT` com qualquer valor liberava agir como Luis (`packages/cli/src/human.ts`); agentes do OpenBot não recebem `MONEYENGINE_EXECUTOR` | **Corrigido.** A exceção de teste só vale com `MONEYENGINE_ENV=test` **e** pasta de dados dentro da pasta temporária do sistema. Forjar as variáveis só alcança uma fila descartável. | `cli.test.ts` (4 casos novos de recusa) |
| A2 | Média | Código | Qualquer agente cancelava tarefa que aguardava aprovação do Luis (`queue.ts` `cancel`) | **Corrigido.** Cancelar tarefa em `awaiting_approval` exige aprovador humano. | `queue.test.ts` |
| A3 | Média | Código | A restauração trocava uma licença válida do aparelho pela licença antiga (cancelada) do backup | **Corrigido.** Se a licença do backup não vale e a do aparelho vale, fica a do aparelho. | `services.test.ts`: reprova sem a correção |
| M3 | Média | Fila | Restaurar backup antigo desfazia cancelamento (achado do Product Developer) | **Corrigido.** União da lista de revogação na restauração (D-046). | `services.test.ts`: 2 testes reprovam sem a correção |
| A7 | Baixa | Código | Licença malformada no backup gerava `TypeError` genérico | **Corrigido.** Erro claro antes de apagar qualquer dado. | `services.test.ts` |
| B2 | Baixa | Fila | R$ 77,92 no texto × 7.793 centavos no código | **Corrigido** no `comercial.md` (arredondamento para cima). | `domain.test.ts` |
| B4 | Baixa | Fila | Procedimento de troca de celular só no JSON do resultado | **Corrigido:** gravado em `products/b01-confeitaria/suporte/troca-de-celular.md`. | — |
| A4 / M3 | Média | Ambos | Código cancelado continua aceito sem internet até o app conferir online, sem prazo máximo | **Decisão do titular** (HUMAN_ACTIONS A7). É inerente à licença offline. | Comportamento atual coberto por teste |
| A5 | Média | Código | `packages/sales/test/integrations.test.ts` falhou 1 vez em 2 execuções completas | **Não reproduzido:** 5/5 isolado e 433/433 em duas execuções completas. Fica em observação. | — |
| A6 | Média | Código | `LocalStore.replaceAll` apagava e regravava chave por chave, sem transação única | **Corrigido.** `KeyValue.replacePrefix` faz a troca numa única transação do IndexedDB (tudo ou nada); vale para restauração e migração. | `factory.test.ts` (reprova sem a correção); e2e Calda 14/14 |
| A1b | Média | Código | A guarda dos papéis compara texto do comando e pode ser driblada com aspas (`--by l"uis"`) | **Mitigado** pelo A1: mesmo driblando a guarda, a CLI recusa sem terminal interativo. No OpenBot, manter "Ask first". | `cli.test.ts` |
| M1, M2 | Média | Fila | Offer Hunter: 580 anúncios e Precifica sem fonte e data; CAC de R$ 32,79 sem cenário de imposto | **Aberto** (refazer `offer.triage` com `me intel score`). O Market Researcher achou a página do Precifica na App Store. | — |
| M4 | Média | Fila | Metas do experimento orgânico são suposições | **Decisão do titular** (HUMAN_ACTIONS A10). | — |
| A8 | Baixa (hipótese) | Código | Token de teste aceito junto com o real | **Não procede:** a CLI só configura o token de teste quando o ambiente é `teste` (`packages/cli/src/sales.ts:220`). | — |
| B1, B3, B5 | Baixa | Fila | Plano pediu artefato inexistente; rótulo de unidade; nota sem caminho | Registrados; sem impacto em produto. | — |

## Verificado sem achado

- **Gastos e publicação:** `publishCampaign` sempre recusa; `checkSpend` nunca autoriza, no máximo pede aprovação; política financeira em rascunho e zerada; `configs/` é caminho protegido.
- **Webhooks:** sem token devolve 503; token inválido devolve 401; limite de taxa; comparação em tempo constante; duplicidade, ordem, reembolso antes da entrega e chargeback cobertos por teste.
- **Licença:** assinatura Ed25519 reconferida a cada leitura; token forjado ou restaurado não ativa nada.
- **Credenciais e dados pessoais (sessão):** varredura do diff da etapa por e-mail, CPF, token e caminho pessoal. Nenhuma ocorrência fora de exemplos sintéticos de teste.
- **`.gitattributes` (sessão):** clone limpo sem o arquivo falhou no lint com 281 erros. Com ele, LF garantido e binários (`png`, `mp4`, `sqlite` etc.) marcados.

## Fora do alcance

Ambiente publicado, provedores externos, resistência dos modelos a instruções maliciosas em produção, validação jurídica e fiscal. A auditoria da 15/12 (máquina A) continua valendo para pedidos, entrega e conciliação: ver o histórico do Git deste arquivo.
