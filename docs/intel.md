# Inteligência de ofertas (`packages/intel`, `me intel`)

Régua e registro da mineração de oportunidades (Etapa 06). Decisão em [DECISIONS.md](../DECISIONS.md) D-035.

## Régua 0-100

| Critério | Peso | Critério | Peso |
|---|---|---|---|
| demanda e evidências | 20 | baixo investimento | 10 |
| margem | 20 | diferenciação | 5 |
| velocidade de desenvolvimento | 10 | automação | 5 |
| primeira venda | 10 | escalabilidade | 5 |
| aquisição | 10 | potencial internacional | 5 |

Cada critério exige nota inteira dentro do peso e uma justificativa. A confiança (`baixa`, `media`, `alta`) é separada da nota.

Classes de sinal, da mais fraca à mais forte: `hipotese`, `interesse_presumido`, `demanda_observada`, `intencao_de_compra`, `compra_comprovada`.

**Portão:** abaixo de 40 → `rejeitar`. Finalista exige nota ≥ 60, confiança diferente de `baixa` e 3 fontes independentes (domínios distintos, hipóteses não contam). O resto fica em `investigar`, com o motivo.

## Comandos

```bash
npm run me -- intel score --file itens.json        # [{id, score:{parts, justifications, confidence}, evidence}]
npm run me -- intel dedupe [--file registro.json]  # prováveis duplicatas
npm run me -- intel diff --prev antigo.json [--next novo.json]
npm run me -- intel review --prev antigo.json [--next novo.json] [--max-age-days 30] [--price-alert-bps 1000]
```

O registro padrão fica em `data/intel/registry.json` (fora do git). Arquivos são lidos só dentro do repositório ou da pasta de dados.

## Mineração recorrente

Workflow `offer-intel` (descobrir → atualizar preços → auditar → relatório) e rotina `offer-intel-weekly` em `configs/routines.json`, **desligada**. Para ligar, o Luis define frequência e limite e ativa a rotina; os custos seguem o teto de `configs/operation.json`.

## Dados da Etapa 06

`docs/etapa06/fase-a/*.json` (lotes por fonte), `registro-fase-a.json` (consolidado), `fase-b.json` (grupos e escolhidas para análise profunda), `fase-c/<id>.json` (análise profunda das 10), `fase-d.json` (ranking e finalistas), `financeiro.json` (cenários das 10), `funil-finalistas.json` (Copywriter), `trafego-validacao.json` (aquisição e validação), `auditoria.json` (Auditor).
