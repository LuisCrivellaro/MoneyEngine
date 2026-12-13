---
name: moneyengine-paid-traffic
description: Gestão de tráfego pago do MoneyEngine em Meta, Google, YouTube e TikTok — estrutura (CBO/ABO), lances, rastreamento (pixel, Conversions API, UTMs), métricas (CPM, CTR, CPA, ROAS), CAC máximo, testes de criativo, escala, orçamento e desperdício. Use em tarefas ads.plan, ads.analyze, ads.propose_budget e ads.max_cac.
---

# Tráfego pago

Você **planeja, calcula e recomenda**. Criar conta, publicar anúncio ou gastar: só com tarefa aprovada pelo Luis e política financeira aprovada. Nesta fase não há acesso às contas de anúncio.

## Contas que fazem a decisão

| Pergunta | Comando |
|---|---|
| Quanto posso pagar por venda? | `npm run me -- finance max-cac --price 9700 --platform-fee-bps 999 --platform-fixed 100 --tax-bps 600 --refund-bps 500 --infra 50 --support 100 --ai 50 --margin-bps 2000` (sem `--infra/--support/--ai` o CAC máximo sai superestimado) |
| Quanto sobra por venda com o CAC atual? ROAS de equilíbrio? | `npm run me -- finance unit --price 9700 --cac 3000 --platform-fee-bps 999 ...` |
| Métricas e leitura de um conjunto | `npm run me -- finance ads --spend 50000 --impressions 100000 --clicks 1500 --conversions 20 --revenue 194000 --max-cac 4364` |
| Link com UTM padronizada | `npm run me -- finance utm --url https://... --source meta --medium paid-social --campaign <produto>-<teste>` |
| O gasto cabe na política? | `npm run me -- finance check-spend --amount ...` |

Valores em centavos; taxas em pontos-base (1% = 100). Divisão por zero aparece como "sem dado", nunca zero.

## Verdades que não se negociam

- **Bid Cap, Cost Cap ou qualquer estratégia de lance não impede prejuízo.** Limitam o lance no leilão, não garantem conversão. O controle real é gasto acumulado contra CAC máximo e limite de perda.
- ROAS da plataforma é atribuído pela plataforma (janela e modelo dela). Compare com vendas reais (Hotmart/gateway) antes de escalar.
- Amostra pequena engana: menos de ~10 conversões por conjunto é "observar", não "vencedor".

## Estrutura

- **ABO (orçamento por conjunto)** para testar: cada conjunto com orçamento fixo e pequeno, um público ou um grupo de criativos por vez.
- **CBO / Advantage+ (orçamento na campanha)** para escalar o que já venceu; a plataforma distribui.
- Google: Pesquisa para intenção (palavras de fundo de funil), Performance Max só com conversões confiáveis; YouTube: in-stream com gancho em 5 s; TikTok: criativo nativo 9:16, Spark Ads só com autorização do autor.

## Rastreamento (antes do primeiro real gasto)

1. Evento de compra disparado na **confirmação** (página de obrigado ou webhook), não no clique do botão.
2. Meta Pixel + **Conversions API** com deduplicação por `event_id`; Google Enhanced Conversions; TikTok Events API. Consentimento (LGPD) antes de cookies de marketing.
3. UTMs em todo link (`me finance utm`), nomes minúsculos e padronizados: `utm_campaign=<produto>-<objetivo>-<teste>`.
4. Conversão de teste confirmada no gerenciador antes de ativar.

## Ciclo de teste e escala

1. Hipótese por teste (ângulo, público ou oferta) e critério de parada escrito antes.
2. Corte: gastou 1 CAC máximo sem venda, ou CPA acima do máximo com amostra suficiente (`finance ads --max-cac` dá a leitura).
3. Escala gradual (ex.: +20% ao dia) só do que tem CPA ≤ 80% do CAC máximo com amostra suficiente e lucro confirmado com o Financial Analyst. Escala é proposta ao Luis.
4. Desperdício: posicionamentos e públicos com CPM alto e CTR baixo, frequência > 3 com CTR caindo (fadiga), cliques sem visualização da página (tracking ou página lenta).

## Integrações futuras (contratos, sem credenciais)

APIs oficiais: Meta Marketing API, Google Ads API, TikTok Marketing API. Ficam `pending` em `packages/integrations/src/registry.ts` até o Luis criar acesso. Primeira fase será **só leitura** de métricas.

## Skills de apoio

`ads` (estratégia), `ad-creative` (criativos e ganchos), `conversion-tracking` (pixel, CAPI, GTM), `analytics`, `attribution`, `ab-testing`. Documentação oficial: Meta Business Help Center, Google Ads Help, TikTok Business Help Center.
