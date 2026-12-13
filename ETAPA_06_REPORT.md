# Etapa 06: mineração real de ofertas e inteligência comercial

Concluída em 2026-12-13. Escopo: [docs/prompts/ETAPA_06_PROMPT.md](docs/prompts/ETAPA_06_PROMPT.md). Dados brutos em [docs/etapa06/](docs/etapa06/). Próxima etapa: [PRIMEIRO_PRODUTO.md](PRIMEIRO_PRODUTO.md).

Convenções: **FATO** é o que foi lido numa fonte com link e data; **HIPÓTESE** é suposição ainda não testada; **PREFERÊNCIA** é escolha de quem decide. Estimativa de vendas de concorrente nunca aparece como fato.

## 1. Resumo executivo

- 63 oportunidades reais mineradas (Fase A), 20 qualificadas (Fase B), 10 investigadas a fundo (Fase C), 3 finalistas pelo portão automático (Fase D).
- **Nenhuma oportunidade passou de 64/100 (63 depois da auditoria) e nenhuma tem confiança alta.** A evidência é moderada em todas. Isso é o resultado real da pesquisa, não falta de esforço: várias ideias fortes na Fase A perderam força quando a Fase C achou ferramenta oficial gratuita (ReVar da Receita/B3, Carnê-Leão Web, calculadora da reforma tributária) ou alternativa aberta e grátis (BentoPDF, Stirling-PDF, OFX Fácil).
- Finalistas: **b04** documentos para beleza e saúde (63), **b01** precificação e ficha técnica para confeitaria e food (61, era 64 antes da auditoria) e **b05** kit do prestador (60, só como módulo de b04).
- **Recomendação: b01 primeiro, como experimento de validação quase sem custo, antes de qualquer desenvolvimento completo; b04 como segunda opção, que só anda depois de cotar a revisão jurídica e sanitária.** A disputa é apertada e a b04 tem nota maior. A b01 vai na frente porque testar a hipótese que mais ameaça o produto ("a confeiteira paga ou fica no grátis?") custa perto de zero e responde em 3 semanas, sem dado sensível nem revisão paga. A b04 tem melhor margem e menos concorrência grátis, mas não pode ser vendida antes de uma revisão de custo desconhecido.
- A auditoria enfraqueceu a b01: o iFood dá de graça planilhas de precificação e de ficha técnica, a compra comprovada mais recente é de jan/2025 e a queixa de perda de dados nos concorrentes é antiga. Por isso o critério de validação passou a exigir pré-venda paga (seção 13).
- A fábrica reutilizável (Etapa 07) já começou e não depende da escolha: `packages/factory` e o webhook da Hotmart têm testes automatizados passando em `npm run check` (seção 15).

## 2. Fontes pesquisadas

| Tipo | Fontes usadas | Indisponíveis ou limitadas |
|---|---|---|
| Bibliotecas de anúncios | Meta Ad Library (BR/US, 25+ buscas) | TikTok Creative Center bloqueado; TikTok Commercial Content Library e Google Ads Transparency só buscam por anunciante |
| Marketplaces | Hotmart (17 evidências), Gumroad, AppSumo | Etsy e Creative Fabrica (403); Creative Market não consultado |
| Descoberta | TrustMRR (receita declarada via processador), Hacker News, Product Hunt, GitHub | Indie Hackers e Acquire.com bloqueados ou sem dados |
| Demanda e avaliações | App Store (BR, US, GB, ES, MX, AR, CL, PT), Google Play BR, fóruns (Contábeis), páginas de preço, sites oficiais (gov.br, B3, Receita, Serpro, CRC-SP, Domínio, Alterdata) | Reclame Aqui (403), Google Trends (429), Reddit, G2 e Capterra bloqueados; feed de avaliações da Apple fora do ar; Central de Ajuda do Mercado Livre (403); Bastter (Cloudflare, não contornado) |
| Oficiais de negócio | Hotmart (taxa, FAQ de avaliações, documentação do webhook 2.0.0), Planalto (CDC, LGPD, LC 123), Receita (Simples) | Taxas de Kiwify e Eduzz (404) |

Nenhuma conta foi criada e nenhuma restrição de acesso foi contornada. Uma página de blog de contabilidade trazia instruções dirigidas a agentes de IA; foi tratada como dado e ignorada.

## 3. Quantidade real de oportunidades

| Fase | Meta do pedido | Real | Arquivo |
|---|---|---|---|
| A, descoberta | 50+ | **63** (anúncios 13, Brasil 12, internacional 12, marketplaces 13, startups 13) | `docs/etapa06/fase-a/*.json`, `registro-fase-a.json` |
| B, qualificação | até 20 | **20** qualificadas, 32 descartadas com motivo | `docs/etapa06/fase-b.json` |
| C, investigação | 10 | **10** | `docs/etapa06/fase-c/b01..b10.json` |
| D, seleção | 3 | **3** pelo portão (nota ≥ 60, confiança não baixa, 3 domínios independentes) | `docs/etapa06/fase-d.json` |
| E, recomendação | 1 | **b01**, condicionada à validação | este relatório |

Mercados citados na Fase A (um item pode citar vários): Brasil 41, global 17, EUA 11, Reino Unido 6, México 6, Espanha 5, LatAm 5, Argentina 2, Chile 2, Colômbia 2.

## 4. Ranking das oportunidades qualificadas

Fase B (nota da Fase A, antes da investigação): b03 74, b01 71, b02 70, b05 70, b08 69, b04 68, b09 67, b11 67, b10 66, b14 66, b19 66, b06 65, b07 65, b12 64, b15 63, b16 63, b17 63, b13 62, b18 62, b20 59. As 10 primeiras por potencial e evidência foram para a Fase C; b11 a b20 ficaram como reserva (lista em `fase-b.json`).

Fase C (nota revisada com evidência e contraevidência):

| # | Id | Oportunidade | Nota | Confiança | Portão | Parecer do pesquisador |
|---|---|---|---|---|---|---|
| 1 | b04 | Documentos para beleza e saúde (anamnese, termos) | 63 | média | **finalista** | investigar |
| 2 | b01 | Precificação e ficha técnica para confeitaria e food | 61 (64 antes da auditoria) | média | **finalista** | investigar |
| 3 | b05 | Kit do prestador (orçamento, recibo, contrato, Pix) | 60 | média | **finalista** | descartar como produto isolado |
| 4 | b07 | Avaliação física para personal trainers | 56 | média | investigar | investigar |
| 5 | b02 | Calculadora de preço para marketplaces | 55 | baixa | investigar | investigar |
| 6 | b08 | Kit de PDF no navegador | 55 | baixa | investigar | descartar |
| 7 | b03 | Conversor de extratos PDF → OFX/CSV | 54 | média | investigar | descartar |
| 8 | b06 | IR de renda variável | 54 | média | investigar | investigar |
| 9 | b09 | Livro-caixa e Carnê-Leão para saúde | 51 | baixa | investigar | descartar |
| 10 | b10 | Calculadora da reforma tributária | 46 | média | investigar | descartar |

## 5. Análise aprofundada dos 10

Cada item tem, no JSON da Fase C, descrição, problema, público, cliente ideal, evidências classificadas, concorrentes com preço lido, diferenciais, MVP, dependências, riscos, internacionalização, nota por critério com justificativa e perguntas em aberto. Resumo:

- **b01, precificação para confeitaria (61).** FATO: planilha PreçoFácil a R$ 97 com 146 avaliações de compradores (nota 3,9; a mais recente visível de jan/2025; a versão 5.0 não mostra avaliações); apps pagos (Apreço R$ 39,90/mês, Lucro na Confeitaria R$ 20,90/mês com queixas de dados que não salvam); cerca de 580 anúncios ativos na Meta para "precificação confeitaria", com anunciantes de ferramenta desde out-dez/2026. Contra: calculadora, planilha de precificação e ficha técnica grátis do iFood, 17 apps no Google Play, planilhas a R$ 8,99; as queixas de perda de dados nos apps são de 2021 a 2024. Diferenciação 1/5.
- **b04, documentos para beleza e saúde (63).** FATO: kits e POPs pagos na Hotmart (4,9 com 95 avaliações de compradores), apps por assinatura (myAnamnese v2 R$ 34,90/mês; Ficha Prime até R$ 199,90/ano, com queixas de suporte e uso em vários aparelhos). Contra: dado de saúde é sensível (LGPD art. 11), validade da assinatura simples em aberto (Lei 14.063/2020), revisão jurídica e sanitária paga antes de vender.
- **b05, kit do prestador (60).** FATO: kits pagos com 13 a 19 avaliações e apps de R$ 19,90 a R$ 34,90/mês. Contra: recibo grátis em vários sites, 20+ apps, 9 kits. Recomendação: módulo de b04.
- **b07, avaliação física (56).** Há dor e pagamento, mas mercado saturado e preço de R$ 9,90/mês.
- **b02, marketplaces (55).** Taxas mudaram em 2026, mas calculadoras grátis já mostram a data da conferência das tarifas (Priceva, viniensina); nenhuma compra comprovada lida.
- **b08, PDF no navegador (55).** O Show HN de 791 pontos mostra interesse, não compra; o produto que gerou o interesse hoje cobra assinatura; BentoPDF (AGPL) e Stirling-PDF são grátis e locais.
- **b03, extratos PDF → OFX (54).** Dor real (Domínio não aceita PDF; fóruns com 291 mil e 107 mil acessos), mas o OFX Fácil é grátis para 268 instituições e a receita declarada do concorrente estrangeiro caiu de 73 para 15 assinaturas.
- **b06, IR de renda variável (54).** Planilha com 217 avaliações a R$ 147 e Grana a R$ 239,90/ano, mas o ReVar gratuito (114 mil usuários autorizados, segundo a B3) cobre o mercado à vista e deve ganhar derivativos. MVP de 18 dias e risco de responsabilidade fiscal.
- **b09, Carnê-Leão saúde (51).** O Receita Saúde carrega os recibos no Carnê-Leão Web, que já tem livro-caixa e aplica a tabela de 2026. Sem sinal de compra.
- **b10, reforma tributária (46).** A calculadora oficial da Receita é grátis e cobre o Simples a partir de jan/2027.

## 6. Comparação entre os três finalistas

| Critério | **b01 confeitaria** (recomendada) | b04 beleza e saúde | b05 prestador |
|---|---|---|---|
| Nota / confiança | 61 / média (64 antes da auditoria) | **63 / média** | 60 / média |
| Compra comprovada | planilha PreçoFácil R$ 97, 146 avaliações de compradores (mais recente jan/2025) | kit na Hotmart, 95 avaliações de compradores | kits com 13 a 19 avaliações |
| Concorrência grátis | calculadora, planilha de precificação e ficha técnica do iFood | baixa | recibos grátis em vários sites |
| Diferenciação | 1/5 (fraca) | 3/5 | 2/5 |
| MVP | 7 dias + o que faltar da base da fábrica | 11 dias | 9 dias (ou módulo de b04) |
| Dado sensível | não | **sim** (saúde, LGPD art. 11) | não |
| Revisão paga antes de vender | não | **jurídica e sanitária, não cotada** | jurídica dos contratos, não cotada |
| Preço de teste (HIPÓTESE) | R$ 49 único | R$ 79 único (rever depois da revisão) | R$ 29 como módulo de b04 |
| CAC de equilíbrio no preço de teste | R$ 32,79 | R$ 55,92 (a R$ 79) | R$ 25,08 (a R$ 39 isolado) |
| Tráfego pago | só teste pequeno, depois do orgânico | condicionado à revisão | inviável |
| Parecer do pesquisador | investigar | investigar | descartar como produto isolado |

Preço de b04: o Copywriter sugeriu R$ 79 e o Gestor de Tráfego tinha calculado com R$ 97. A auditoria (A05) pediu um preço-hipótese único: ficou R$ 79, recalculado na CLI (equilíbrio R$ 55,92; R$ 40,12 para 20% de margem). O Analista Financeiro usou R$ 79,90 no cenário intermediário, o que dá o mesmo resultado. O preço final depende do custo da revisão jurídica.

## 7. Projeções financeiras

Fonte: [docs/etapa06/financeiro.json](docs/etapa06/financeiro.json) (Analista Financeiro, 2026-12-13). Contas conferidas na CLI: 30 execuções de `me finance max-cac` e 4 de `me finance unit`. FATO usado: taxa Hotmart 9,9% + R$ 2,49 por venda. Todo o resto é HIPÓTESE: imposto (15,5% pessimista; 6% nos outros), reembolso (10% / 6% / 3%), suporte (minutos × R$ 0,50), CAC (R$ 60 / R$ 35 / R$ 15), vendas (5 / 15 / 40 por mês) e custo fixo (R$ 60 / R$ 40 / R$ 25). Volume e CAC são réguas de comparação, não previsão.

Lucro por venda depois do CAC, em cada cenário:

| Id | Pessimista | Intermediário | Otimista | CAC de equilíbrio (interm.) | Veredito do analista |
|---|---|---|---|---|---|
| b01 | −R$ 41,71 (R$ 39,90) | R$ 12,34 (R$ 67) | R$ 60,18 (R$ 97) | R$ 47,34 | viável sem mídia paga |
| b07 | −R$ 35,25 | R$ 12,34 | R$ 60,18 | R$ 47,34 | viável sem mídia paga |
| b04 | −R$ 37,75 (R$ 49,90) | R$ 20,92 (R$ 79,90) | R$ 69,64 (R$ 109,90) | R$ 55,92 | viável após revisão não cotada |
| b06 | −R$ 13,54 | R$ 69,82 | R$ 173,07 | R$ 104,82 | viável com ressalvas (18 dias, ReVar grátis) |
| b09 | −R$ 46,71 | R$ 9,84 | R$ 58,68 | R$ 44,84 | margem estreita |
| b03 | −R$ 43,26 | R$ 72,88 (4 meses) | R$ 279,00 (8 meses) | R$ 107,88 | depende de retenção não observada |
| b02 | −R$ 56,18 | R$ 13,24 (4 meses) | R$ 155,08 (8 meses) | R$ 48,24 | depende de retenção não observada |
| b08 | −R$ 45,17 | R$ 0,49 | R$ 62,30 | R$ 35,49 | inviável com mídia a R$ 49,90 |
| b05 | −R$ 48,17 | −R$ 1,01 | R$ 38,20 | R$ 33,99 | só sem mídia ou como módulo |
| b10 | −R$ 53,17 | −R$ 11,32 | R$ 28,59 | R$ 23,68 | inviável com mídia |

O que os números dizem, sem exagero:

- **Nenhum produto até R$ 99 paga CAC de R$ 60 no cenário pessimista.** Tráfego pago só se justifica depois de medir o CAC real, e com preço acima de cerca de R$ 51 (CAC R$ 35 e imposto de 6%).
- **Todos fecham sem mídia paga** a partir de poucas vendas por mês (1 a 4 no intermediário), porque infra e IA por venda são R$ 0 (local-first).
- **O enquadramento tributário do Luis muda tudo:** 6% contra 15,5% são 9,5 pontos do preço. Contabilidade (referência R$ 159/mês, Agilize Starter) não está no custo fixo; com ela, o equilíbrio da b01 no intermediário com mídia sobe de 4 para 17 vendas por mês.
- **Não verificados:** prazo de repasse da Hotmart (hipótese 30 dias), taxas de parcelamento, recorrência e venda internacional, taxas de Kiwify e Eduzz.
- **Investimento inicial:** teto de custo de IA (US$ 5/dia em `configs/operation.json`) × dias de desenvolvimento, de US$ 35 (b01, b07) a US$ 90 (b06). É limite superior, não gasto previsto. Revisões jurídica, contábil e sanitária não foram cotadas.

## 8. Evidências comerciais

Classes de sinal (da mais fraca à mais forte): hipótese, interesse presumido, demanda observada, intenção de compra, compra comprovada.

| Id | Compra comprovada | Intenção de compra | Demanda observada | Interesse presumido | Domínios independentes |
|---|---|---|---|---|---|
| b01 | 1 | 1 | 2 | 5 | 7 |
| b04 | 1 | 3 | 2 | 2 | 7 |
| b05 | 2 | 4 | 0 | 2 | 5 |

A compra comprovada vem de avaliações do marketplace da Hotmart. FATO: o FAQ oficial da página de produto diz que as avaliações são de pessoas que compraram ([fonte](https://hotmart.com/pt-br/marketplace/produtos/planilha-precofacil-4-0-para-confeiteiras/D34442437V), 2026-12-13). Isso prova que houve compradores, não quantos: o número de vendas não é público e o produtor pode esconder as avaliações.

## 9. Estratégias de marketing

Fontes: [docs/etapa06/funil-finalistas.json](docs/etapa06/funil-finalistas.json) (Copywriter) e [docs/etapa06/trafego-validacao.json](docs/etapa06/trafego-validacao.json) (Gestor de Tráfego). Tudo é proposta; nada foi publicado.

**b01.**
- **Posicionamento:** preço por canal com a conta certa (dividir por 1 − taxas, não somar), ficha técnica com perda e rendimento, pagamento único e dados no aparelho da cliente.
- **Funil:** produto a R$ 49 único e order bump de R$ 12 (fichas prontas, desmarcado por padrão). Upsell, downsell e assinatura não são recomendados sem dado de retenção.
- **Canais:** primeiro orgânico sem rosto (Reels, TikTok, Shorts com a "conta do iFood"), comunidades de confeiteiras com participação transparente, SEO com calculadora demonstrativa e afiliados da Hotmart.
- **Pago:** Meta Ads só como teste ABO com objetivo Leads. Google Search na fase 2. TikTok e YouTube pagos agora não.
- **Objeções respondidas:** a calculadora grátis do iFood (dizemos que, se só precisa dela, use a grátis), planilha atual, perda de dados, taxas que mudam e expectativa de lucro (sem promessa).

**b04.**
- **Posicionamento:** anamnese, termos e POPs com assinatura no próprio aparelho, sem mensalidade.
- **Bloqueio:** Instagram é o canal natural, mas toda comunicação depende da revisão jurídica e sanitária. Nada de "aprovado pela Anvisa" ou "válido juridicamente" sem parecer.
- **Funil:** R$ 79 a R$ 97 único, com order bump de termos adicionais por procedimento (R$ 19).

**b05.** Não vender isolado. Vira módulo de R$ 29 no checkout de b04 ou cross-sell depois da compra.

Regras comuns: sem depoimento, número de clientes, resultado financeiro ou escassez falsa. Números nos criativos (bolo de R$ 60, taxa de 23%) são exemplos e aparecem rotulados como exemplo. Garantia só a legal de 7 dias, salvo decisão do Luis.

## 10. Produto recomendado

**b01: app local-first de precificação e ficha técnica para confeitaria e food**, vendido como PWA com pagamento único (HIPÓTESE de preço: R$ 49), **começando por um experimento de validação de baixo custo** antes do desenvolvimento completo.

Isto é recomendação, não decisão, e a disputa é apertada: a b04 tem nota maior (63 contra 61). A decisão é do Luis. As alternativas reais são b04 (maior tíquete e margem, depende de revisão paga de custo desconhecido), as duas em paralelo (fase 0 da b01 enquanto se cota a revisão da b04) ou nenhuma das três (voltar às reservas b11 a b20 ou minerar de novo).

## 11. Justificativa da recomendação

1. **A evidência de compra mais forte entre os finalistas.** FATO: 146 avaliações de compradores numa planilha de R$ 97 (a mais recente visível de jan/2025) e apps pagos ativos no nicho. Prova que houve quem pagasse por ferramenta de precificação, não que haja compra recente nem que pagarão pela nossa.
2. **Menor custo e menor risco para testar.** MVP de 7 dias (mais o que faltar da base) com componentes que já existem na fábrica (`money`, `rates`, `store`, `pdf`, `pwa`, `backup`, `license`), infra de R$ 0 por cliente, sem dado sensível e sem revisão jurídica.
3. **Viável sem mídia paga** em todos os cenários menos o pessimista. No preço de teste de R$ 49 o CAC de equilíbrio é de R$ 32,79: cabe num teste pago pequeno só no canto otimista, então o orgânico vem primeiro.
4. **Contra (e por isso o experimento vem antes do produto):** diferenciação 1/5; o iFood dá grátis calculadora, planilha de precificação e ficha técnica; cerca de 580 anúncios ativos no tema; disposição de pagar provada só em planilha e com avaliações antigas; pagamento único num produto cujas taxas precisam de manutenção contínua. Se o teste mostrar que "o grátis basta", o custo do erro fica perto de zero.
5. **Por que não b04 primeiro:** nota, tíquete e CAC de equilíbrio melhores, mas não pode ser vendida sem revisão jurídica e sanitária ainda não cotada, e lida com dado de saúde. É a segunda opção e reaproveita a mesma fábrica.

## 12. Funcionalidades do MVP

Do JSON da Fase C (b01) e da viabilidade técnica:

1. Cadastro de insumos com unidade, preço da embalagem e conversão de unidades.
2. Ficha técnica com rendimento, perda e custo por porção.
3. Custos fixos rateados e mão de obra por hora.
4. Preço por canal (balcão, WhatsApp, iFood, cartão e Pix) com taxa editável, data e fonte, usando a fórmula preço = custo ÷ (1 − taxas − margem). Já existe como `priceFor` em `packages/factory/src/money.ts`.
5. PDF de orçamento ou cardápio com o nome da cliente (`pdf.ts`).
6. Backup por arquivo, criptografado, com lembrete (`backup.ts`), e pedido de instalação na tela inicial (por causa do Safari iOS).
7. Licença de compra verificada no aparelho (`license.ts`) e liberação pelo webhook da Hotmart (`packages/commerce/src/hotmart.ts`).

Fora do MVP: sincronização em nuvem, login, multiusuário, estoque, versão em espanhol (Rappi e Uber Eats não pesquisados).

## 13. Plano de validação

Do plano do Gestor de Tráfego. **Nada disso foi feito; tudo depende do Luis** (conta, página, publicação, contato com pessoas e gasto).

| Fase | O que | Custo | Aprovação se | Abandono se |
|---|---|---|---|---|
| 0, sem gasto (2 a 3 semanas) | demonstração (vídeo de 60 a 90 s ou protótipo), página de lista de espera e pré-venda dizendo "em desenvolvimento, entrega em X", conteúdo sem rosto, comunidades, 5 a 10 entrevistas | R$ 0 em anúncio; domínio e checkout não cotados | ≥ 5 pré-vendas **pagas** e, além disso, ≥ 8 pré-vendas no total ou ≥ 40 cadastros e 5 conversas com intenção de pagar R$ 49 | < 3 pré-vendas e < 20 cadastros, ou objeção dominante "o grátis do iFood basta" |
| 1, paga (10 dias, só se a fase 0 passar) | Meta Ads ABO, objetivo Leads, 2 conjuntos × R$ 15/dia | **teto de R$ 300** | CPA conferido na Hotmart ≤ R$ 32,79 com ≥ 8 vendas | conjunto com R$ 100 sem venda é pausado; campanha pausada com R$ 150 e < 2 vendas, ou CPA > R$ 98 |

Faixa cinza (3 a 4 pré-vendas pagas, ou 20 a 39 cadastros): mais 2 semanas e uma mudança de mensagem; se continuar na faixa, abandona. Pergunta obrigatória nas entrevistas: "por que não a planilha grátis do iFood?".

Antes de publicar qualquer coisa (exigências da auditoria): garantia da pré-venda cobrindo a data de entrega mais 7 dias (CDC art. 49) e política da Hotmart para pré-venda conferida; sem logo do iFood e com aviso "não afiliado ao iFood"; ganchos em terceira pessoa; taxas como exemplo rotulado com fonte e data; política de privacidade e opt-in na lista; prazo de atualização das taxas declarado.

Limiares são hipóteses de teste. 8 vendas são indício, não prova. Reembolso acima de 15% ou reclamação de erro de taxa também encerram o teste. Antes da fase 1 o Luis precisa aprovar `configs/finance-policy.json` (hoje rascunho com tudo zerado) e o rastreamento (pixel, Conversions API, UTM e consentimento LGPD).

## 14. Riscos

| Risco | Produto | Mitigação |
|---|---|---|
| Ninguém troca planilha ou app grátis por PWA | b01 | validação de fase 0 antes do desenvolvimento completo |
| Taxas do iFood e de cartão divergem entre fontes | b01 | taxas editáveis com data e fonte; anúncio não cita número sem conferência |
| Navegador apaga dados (Safari iOS sem instalação) | b01, b04 | pedir instalação, backup por arquivo com lembrete, teste em aparelho real |
| Dado de saúde sensível e validade da assinatura | b04 | só depois de revisão jurídica e sanitária; dado fica no aparelho |
| Preço baixo inviabiliza anúncio | b05, b08, b10 | não usar mídia paga; b05 só como módulo |
| Ferramenta oficial grátis | b06, b09, b10 | não priorizar |
| Tributação desconhecida (6% contra 15,5%) e contabilidade não orçada | todos | Luis confirmar enquadramento antes de fixar preço |
| Prazo de repasse e taxas extras da Hotmart não verificados | todos | ler na conta do Luis quando ele criar (decisão dele) |
| Páginas com instruções a agentes de IA | pesquisa | tratadas como dado; registrado no cofre |
| Estimativas de dias sem calibragem | todos | medir o tempo real do primeiro produto |

## 15. Resultados da auditoria

Auditor independente, [docs/etapa06/auditoria.json](docs/etapa06/auditoria.json), 2026-12-13. **Veredito: aprovado com ressalvas.** Ele releu 12 fontes (Hotmart, App Store, blog do iFood, GitHub) e conferiu na CLI as somas das notas, os pesos e todos os CAC. Nenhum depoimento inventado, escassez falsa, preço riscado falso ou promessa de lucro foi encontrado. Achados: 0 de severidade alta, 8 média, 7 baixa.

| Id | Severidade | Achado (resumo) | Correção pedida |
|---|---|---|---|
| A01 | media | b01 omite que o próprio iFood dá de graça uma planilha de precificação (insumos, custos operacionais, margem e taxa do iFood) e uma planilha de ficha técnica. | Market Researcher: incluir as duas planilhas como concorrentes grátis e rever 'diferenciacao' e 'demanda'. |
| A02 | media | A compra comprovada que sustenta b01 pode ser antiga. | Registrar as datas na evidência e rebaixar a força do sinal ou a nota de 'demanda'. |
| A03 | media | A dor de perder dados se apoia em queixa antiga e possivelmente já corrigida. | Datar as queixas em b01. |
| A04 | media | O ETAPA_06_REPORT.md §1 diz que b01 'é a única com compra comprovada no nicho'. | Trocar por 'a evidência de compra mais forte entre os finalistas (146 avaliações de compradores, a mais recente de jan/2025)'. |
| A05 | media | O Copywriter usa R$ 79 para b04 e o Traffic Manager usa R$ 97 para calcular o CAC. | Orchestrator: fixar um preço-hipótese único para b04 e recalcular com `me finance max-cac`. |
| A06 | media | O critério de aprovação da Fase 0 ('8 pré-vendas OU 40 cadastros e 5 conversas') deixa b01 ser aprovada sem nenhum pagamento. | Exigir um mínimo de pré-vendas pagas, por exemplo 5 ou mais, mesmo no caminho dos cadastros, e definir a ação para a faixa cinza. |
| A07 | media | A pré-venda com entrega futura e 'reembolso em 7 dias' pode deixar a cliente sem tempo de testar. | Na pré-venda, configurar a garantia para cobrir a data de entrega mais 7 dias (ou compromisso de reembolso manual por escrito) e conferir a política da Hotmart para pré-venda antes de publicar. |
| A08 | media | Headlines e criativos da b01 usam o iFood como eixo; sem aviso de não afiliação há risco de sugerir parceria e de reprovação na Meta. | Sem logo nem identidade visual do iFood, aviso 'não afiliado ao iFood' na página e nos criativos, e conferência da política de PI da Meta e da Hotmart antes de publicar. |
| A09 | baixa | O gancho 'Se você soma 23% ao preço do bolo, está perdendo no iFood' afirma algo sobre a situação de quem vê o anúncio. | Reescrever em terceira pessoa ('Somar 23% ao preço dá prejuízo no iFood: veja a conta'). |
| A10 | baixa | O exemplo usa 23% como 'a taxa do iFood', mas a mesma fonte dá 23% mais 3,2% de pagamento online (cerca de 26,2%). | Rotular 'taxa de exemplo' e citar a faixa com fonte e data. |
| A11 | baixa | Todos os CAC conferem com a CLI; só a sensibilidade de imposto da b05 estava errada (R$ 3,62 em vez de R$ 3,71). | Corrigir para R$ 3,71. |
| A12 | baixa | 'MVP em 7 dias' não inclui os cerca de 6 dias da base da fábrica (pwa-shell, local-store, pdf-kit, licença, webhook) que viabilidade-tecnica.json lista à parte. | Informar '7 dias, mais o que faltar da base' e registrar no relatório a saída de `npm run check` que comprova a fábrica. |
| A13 | baixa | pdf-lib é MIT, mas a manutenção não foi confirmada; pdf.js (Apache-2.0) exige manter LICENSE e NOTICE. | Product Developer: fixar versões, conferir as datas de release e incluir os avisos de licença no bundle. |
| A14 | baixa | LGPD da b04 adequada; falta na b01 política de privacidade, base legal da lista e prazo de atualização das taxas no pagamento único. | Política de privacidade e opt-in na lista antes de publicar. |
| A15 | baixa | b04 cita as queixas do Ficha Prime como dor atual, mas elas são de 2023 e 2024. | Datar as queixas. |

O que foi corrigido nesta etapa (sessão principal, 2026-12-13):

- **A01, A02, A03:** b01.json recebeu as planilhas grátis do iFood como concorrentes e contraevidência, as datas das avaliações e das queixas, e notas novas (demanda 13 → 11, diferenciação 2 → 1, total 64 → 61, recalculado com `me intel score`). Os finalistas não mudaram, mas a b04 passou à frente. Copy sem "falha ao salvar".
- **A04:** frase "única com compra comprovada" trocada no resumo.
- **A05:** preço-hipótese único de R$ 79 para b04, CAC recalculado na CLI (R$ 55,92 e R$ 40,12).
- **A06, A07, A08, A09, A10, A14:** critério de aprovação com pré-venda paga, faixa cinza, garantia de pré-venda, aviso de não afiliação, ganchos em terceira pessoa, taxa de exemplo rotulada e privacidade (trafego-validacao.json e funil-finalistas.json, campo `correcoesAuditoria`).
- **A11:** sensibilidade de b05 corrigida para R$ 3,71.
- **A12:** prazo descrito como "7 dias mais o que faltar da base". A fábrica tem testes automatizados (27 de módulos, 2 de build estático e 6 do webhook) que passam em `npm run check`.
- **A15:** queixas do Ficha Prime datadas em b04.json.
- **A13 fica para o desenvolvimento:** fixar versões, conferir datas de release e incluir avisos de licença de pdf-lib e pdf.js. A fábrica atual gera PDF sem dependência, então nenhuma das duas está em uso.

O auditor considerou a recomendação coerente com a evidência, desde que valham as três condições já incorporadas: comparação com as planilhas grátis do iFood, aprovação exigindo pré-venda paga e janela de arrependimento contada a partir da entrega.

## 16. Limitações da pesquisa

- Fontes bloqueadas (seção 2): sem Reddit, G2, Capterra, Google Trends, Reclame Aqui direto, TikTok Creative Center. Parte da demanda internacional ficou sem verificação.
- Nenhum número de vendas de concorrente é público; avaliações são piso desconhecido.
- Nenhuma conversa com cliente, página de espera ou teste pago foi feito (dependem de aprovação do Luis). Toda disposição de pagar pelo nosso produto é HIPÓTESE.
- Taxas de terceiros divergem entre fontes (iFood 3,2% x 3,5%; tarifas de marketplaces) e páginas oficiais devolveram 403 ou 404.
- Enquadramento tributário do Luis desconhecido: os cálculos usam 6% (Simples Anexo III) e 15,5% (Anexo V) como faixa.
- A execução foi por subagentes do Claude Code, não pelo OpenBot (fechado) nem pelo executor da fila (teto diário esgotado), conforme D-036. Três pesquisadores pararam no limite de passos e entregaram o que tinham; as lacunas estão em `openQuestions` de cada JSON.
- Dias de desenvolvimento sem histórico de calibragem.

## 17. Próximos passos

1. **Luis decide o produto:** b01 (recomendada), b04, b05 como módulo de b04, ou nenhuma. Ver [PRIMEIRO_PRODUTO.md](PRIMEIRO_PRODUTO.md).
2. **Luis responde três pontos que mudam a conta:** enquadramento tributário (Anexo III ou V), se há contador a pagar e se aprova a fase 0 da validação (página, conta, publicação e contato com pessoas).
3. Enquanto isso, a fábrica (Etapa 07) segue sem depender da escolha: template de produto que usa `packages/factory`, teste ponta a ponta do build estático, i18n e o fluxo de licença com o webhook da Hotmart.
4. Com a decisão, abrir a tarefa do produto na fila com a nota de validação do cofre como pré-requisito (princípio 2: validação antes de desenvolvimento).
