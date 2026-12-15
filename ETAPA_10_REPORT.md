# Reavaliação da Etapa 10 em 15/12/2026

**Parcial no escopo recebido agora. Divulgação bloqueada.** O relatório histórico abaixo usou outro prompt. A contagem original foi conferida em arquivos versionados. A [coleção complementar](products/b01-confeitaria/marketing/complemento/README.md) soma quatro artes, dois carrosséis e três vídeos aos originais. Total de 12 PNG avulsos (inclui adaptações), três carrosséis e seis MP4 curtos. FFprobe confirmou 1080 × 1920 e 15 s para V4–V6. Foi conferida a composição das telas. A versão de teste é visível nas capturas. Não veicular antes de conferir a versão final do app e revisar recortes em cada posicionamento. A biblioteca complementar é manual e ainda não passou pelo fluxo de aprovação do painel.

O [calendário de 30 dias](docs/etapa10/calendario.md) traz 20 novas combinações de título e texto nos primeiros vinte dias. Os cinco novos ângulos são redução do peso do pacote, gás compartilhado, embalagem para presente, data da taxa e troca de aparelho. Demonstrações em tela de cadastro inicial, insumos, ficha técnica, rendimento e preços estão distribuídas pelas peças e pelo vídeo original do produto. Não há cinco gravações independentes de uso. Adiar VSL longa até validar interesse em uma oferta simples. O OpenBot e o cofre não estavam disponíveis. Nenhum agente operacional foi invocado.

## Mercado e oferta

Em 15/12/2026, [ConfeitariaApp](https://confeitariaapp.com.br/) já apresentava custos e gestão de encomendas. [Receitório](https://apps.apple.com/br/app/receit%C3%B3rio/id6765686050) anuncia ficha por porção, gestão e opção de compra única. São descrições comerciais dos fornecedores. Não houve compra, checagem de desempenho ou nova confirmação de preços e anúncios ativos. Ver observações anteriores em intel.json. O teste recomendado é demonstrar o cálculo por canal com a fórmula aberta para quem vende no balcão e por entrega. A pessoa que busca estoque ou emissão fiscal deve ser avisada dos limites antes de comprar. Preço único de R$ 49 permanece hipótese. Sem bônus pagos, venda adicional ou oferta complementar até validar o produto e o suporte.

## Plano de teste e acompanhamento

O [guia da Meta](https://secure.facebook.com/business/ads/review-policy-guidelines?locale=pt_BR) inclui criativo, público e destino na análise. Revisar também a página e o checkout antes de enviar. A consulta integral ao centro de transparência ficou pendente. Não presumir aprovação. A campanha em library.json continua local. Objetivo de vendas, evento Purchase somente após pagamento aprovado, deduplicado pelo mesmo ID no navegador e servidor. Usar feed 4:5 e vídeos verticais em Reels e Stories. Iniciar apenas com aprovação por conjunto (ABO) para controlar a exposição de cada público frio. Adiar remarketing até haver consentimento e volume. Evitar redistribuição automática entre conjuntos durante a comparação.

Orçamento executável de R$ 0. A proposta antiga usa CAC de R$ 32,79 e teto total de R$ 786,96. O arredondamento diário de R$ 112,43 por sete dias excede o total em R$ 0,05. Correção de 15/12 no gerador e no rascunho local. O limite diário passou a R$ 112,42 e a soma fica dois centavos abaixo do teto teórico. Esse cenário é histórico e não está aprovado. Recalcular o teto pelo menor valor entre a política autorizada e a margem disponível depois de todos os custos. Sem margem positiva, sem teste. Interromper para revisão ao consumir um CAC sem compra ou três CACs com custo por aquisição acima do limite. Aguardar atribuição e conciliação antes de concluir. Nunca escalar automaticamente.

Comparar o título atual da página com “Quanto cobrar pela mesma receita no balcão e no delivery?” mantendo preço, CTA e condições iguais. Separar utm_source, utm_medium, utm_campaign e utm_content por peça e versão. Medir impressões, CPM, CTR, CPC, visitas, inícios de checkout, compras aprovadas e novos clientes. Comparar CPA por compra e CAC por cliente novo. Seguir receita, ROAS, margem, lucro e reembolsos por coorte. Sem dados suficientes, manter resultado inconclusivo.

Antes da publicação, verificar fornecedor, garantia, preço idêntico em anúncio, página e checkout, tempo no celular, consentimento, entrega e link de suporte. Responder dúvidas somente quando solicitadas. Para carrinho autorizado, um lembrete após 24 h, excluindo compra, recusa e descadastro. Para pagamento pendente, informar situação sem sugerir nova cobrança. Compra encerra recuperação e inicia instruções de acesso e backup. Para inativos com consentimento, oferecer ajuda após sete dias e feedback opcional no dia 28. Sem resposta, encerrar. Nenhum disparo habilitado aqui.

---

# Etapa 10: sistema de anúncios e geração automatizada de criativos

Data: 2026-12-14. Prompt original: [docs/prompts/ETAPA_10_PROMPT.md](docs/prompts/ETAPA_10_PROMPT.md). Guia: [docs/marketing.md](docs/marketing.md). Decisão: D-043.

## Resumo

**Concluída tecnicamente, em rascunho.** O sistema pesquisa (de forma assistida), escreve, produz, avalia, varia e organiza criativos e campanhas, e deixa tudo esperando o Luis no Command Center. **Nenhum anúncio publicado, nenhum gasto, nenhuma conta criada.** A publicação é bloqueada em código até a Etapa 11.

Percentual: **implementado 100% do escopo técnico; operacional 0% em anúncio real** (depende de Meta Pixel/CAPI, conta de anúncios, política financeira, preço decidido e checkout real).

## O que foi entregue

| Item do prompt | Situação | Onde |
|---|---|---|
| 1. Análise do projeto | feito; reaproveitados toolkit (formatos, render, vídeo, voz, SRT), finance (max-cac, UTM, leitura de conjunto), integrations (bloqueio financeiro), agentes e workflow 04 | - |
| 2. Inteligência de mercado | implementado e testado; **assistido** (links oficiais + registro com paráfrase, data e fonte) | `intel.ts`, `me marketing intel|links` |
| 3. Agentes especializados | 6 agentes existentes especializados (sem duplicar) | `agents/*` (ver abaixo) |
| 4. Motor de criativos | implementado e operacional local | `producer.ts`, `pipeline.ts` |
| 5. Biblioteca de ferramentas | implementada, com custo, limite, qualidade, licença e situação | `providers.ts`, `configs/tools.json` (me-marketing) |
| 6. Frameworks de copy (11) | implementado; escolha automática por encaixe | `frameworks.ts` |
| 7. Variações A/B | implementado; uma variável por teste, limites | `variations.ts` |
| 8. Avaliação 0-100 | implementada; 12 critérios, nota mínima 70, 3 tentativas | `scoring.ts`, `configs/marketing.json` |
| 9. Central no dashboard | implementada e testada (axe 0) | Command Center > Central de anúncios |
| 10. Campanhas Meta/Google/TikTok | implementado em rascunho; publicação bloqueada | `campaigns.ts` |
| 11. Otimização futura | implementado; nada executa | `optimization.ts`, `me marketing recommend` |
| 12. Fluxo de 17 passos | implementado e operacional local | `pipeline.ts`, `me marketing run|resume|status` |
| 13. Teste com a Calda | executado de verdade | `products/b01-confeitaria/marketing/` |
| 14. Testes | ver tabela | - |

### Agentes

| Papel do prompt | Agente | Tipo de tarefa novo |
|---|---|---|
| Pesquisa de anúncios | market-researcher | `market.ads_intel` |
| Estrategista | traffic-manager | `ads.strategy` |
| Copywriter | copywriter | `copy.ugc` (já tinha `copy.ad`, `copy.ab_test`) |
| Direção criativa | designer | `design.creative_direction` |
| Produção criativa | creative-producer | (seção nova no prompt) |
| Qualidade | auditor + avaliação automática | `audit.creative` |
| Gestor de campanhas | traffic-manager | `ads.campaign_draft` |
| Analista de performance | traffic-manager (`ads.analyze`) + financial-analyst | - |

Nesta etapa o conteúdo da Calda foi escrito pela sessão principal do Claude Code nesses papéis, e a origem de cada criativo diz isso. Não houve execução de agente pela fila para este conteúdo.

## Materiais produzidos para a Calda

Tudo em `products/b01-confeitaria/marketing/` (arquivos, `library.json`) e no banco local.

| Pedido | Produzido |
|---|---|
| 5 conceitos | 5 (taxa se divide; preço por canal; quanto custa uma fatia; a planilha grátis resolve?; sem conta e pagamento único) |
| 10 headlines | 10 |
| 10 hooks | 10 |
| 5 copies completas | 5 (PAS, demonstração, FAB, quebra de objeção, resposta direta) |
| 5 criativos estáticos | 5 conceitos em 8 PNG (feed 4:5, stories 9:16, quadrado), 3 com telas reais do app |
| Carrossel (extra) | 5 lâminas 1080x1350 |
| 3 roteiros de vídeo | 3 roteiros + 3 MP4 1080x1920 renderizados (25 s, 32 s, 30 s) com legenda SRT e voz sintética identificada |
| 3 roteiros UGC | 3, **não renderizados** (exigem pessoa real, uso real e parceria declarada) |
| 3 propostas de segmentação | 3 (confeitaria amplo, delivery, remarketing), todas marcadas como hipótese |
| 1 campanha completa | Meta, objetivo Vendas, 3 conjuntos, 8 anúncios, UTMs completas, eventos, aguardando aprovação; orçamento PROPOSTO R$ 786,96 em 7 dias (8 anúncios × 3 vendas × CAC máximo de R$ 32,79), não aprovado |
| 1 plano A/B | 3 testes (ângulo, formato, argumento), 6 variações, regra de decisão e de parada |
| 1 estratégia de remarketing | 3 públicos (visitantes, checkout iniciado, 50% do vídeo), exclusões e limite de frequência |

Avaliação: 20 criativos, todos acima da nota mínima (80 a 99) depois das correções. Na primeira execução 3 foram reprovados por falso positivo da conformidade (negação honesta lida como promessa); a regra foi corrigida, não o texto. Os PNG e quadros foram conferidos visualmente; a primeira versão saiu com o tema escuro do app e foi corrigida para o tema principal.

Inteligência: 10 concorrentes (7 da Etapa 06 + 3 novos vistos na Meta Ad Library em 2026-12-14: Doonly com pagamento único de R$ 17, Academia Excel com preço por canal a R$ 67, Ficha Técnica PRO), 7 anúncios observados em paráfrase, 3 sinais de demanda. **Achado relevante para o Luis:** "pagamento único" e "preço por canal" não são exclusivos da Calda; há concorrente mais barato com pagamento único.

## Testes

| Teste | Resultado |
|---|---|
| Unitários do pacote marketing (conformidade, frameworks, avaliação, A/B, campanhas, otimização, ficha, inteligência, persistência) | PASS (29) |
| Fluxo de 17 passos com ferramentas falsas (completo, falha isolada, aguardar agente e retomar, limite de tentativas, teto de custo) | PASS (6) |
| Central de anúncios no servidor (login, 5 abas, arquivo por id, Range, download, travessia, CSRF, aprovação exige avaliação, edição gera versão reavaliada, redirecionamento aberto) | PASS (4) |
| Prevenção de publicação (`publishCampaign` sempre falha) | PASS |
| `npm run check` (lint, tipos, 384 testes, build) | PASS 384/384 (eram 345) |
| `npm run e2e:sales` (Edge sem janela) | PASS 20/20, axe 0 em 28 telas (14 módulos + 5 abas da central), vídeo da biblioteca carrega no player |
| Execução real `me marketing run b01-confeitaria` | PASS: 17/17 passos, 20 criativos, 0 reprovados, custo 0 |
| Verificação visual no navegador (central, imagens, vídeos, inteligência) | PASS |
| `npm run e2e:calda` | SKIP (app da Calda não mudou) |
| Publicação real, gasto, conta de anúncios | SKIP por regra da etapa |
| Agentes pela fila/OpenBot | SKIP (conteúdo feito pela sessão principal; registrado na origem) |

## Custos

- Incorridos: **R$ 0** em ferramentas (tudo local). Custo de IA desta sessão não é medido por criativo.
- Futuros possíveis (só com aprovação): anúncios (orçamento proposto R$ 786,96 para o primeiro teste, depois de preço e checkout decididos), IA de imagem/vídeo, criadora UGC, Canva Pro.

## Dependências externas e ações do Luis

1. Decidir o preço (R$ 49 é hipótese) e conectar o checkout real.
2. Conectar Meta Pixel e API de Conversões (SETUP_INTEGRATIONS.md, seção 6) e o banner de consentimento; sem isso, remarketing e otimização por compra não funcionam.
3. Revisar e aprovar os criativos no Command Center > Central de anúncios (aprovar = liberado para rascunho, não publica).
4. Aprovar a política financeira (Etapa 11) antes de qualquer gasto.
5. Avaliar o achado competitivo (Doonly R$ 17 pagamento único).

## Pendências técnicas

- Narração com duração por cena (hoje cada quadro tem a mesma duração; vídeos ficaram 25 a 32 s contra 20 a 22 s planejados).
- Conteúdo pela fila de agentes (`market.ads_intel`, `copy.ugc` etc.) ainda não exercitado com executor real.
- Leitura de métricas reais (`MetaAdsReader`) ligada ao `recommend` quando houver conta.

## Prontidão para a Etapa 11

Pronto do lado técnico: campanhas em rascunho, UTMs, testes, regras de otimização e bloqueio financeiro. **A Etapa 11 não foi iniciada** e depende do prompt do Luis e das ações acima.
