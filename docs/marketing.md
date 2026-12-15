# Sistema de anúncios e criativos (Etapa 10)

Pacote `packages/marketing`, comando `me marketing` e Command Center > Central de anúncios. Ele gera, avalia e organiza criativos e campanhas **em rascunho**. Nada aqui publica anúncio, cria campanha na plataforma ou gasta dinheiro: isso é bloqueado em código (`BlockedAdsWriter`, `blockFinancial`) e depende da Etapa 11 e da política financeira aprovada pelo Luis. Decisão: D-043.

## Como usar

```bash
npm run me -- marketing brief b01-confeitaria          # ficha: fatos, hipóteses, promessas proibidas, bloqueios
npm run me -- marketing intel b01-confeitaria          # concorrentes, anúncios observados, oportunidades, ressalvas
npm run me -- marketing links "precificação confeitaria"   # links de pesquisa assistida
npm run me -- marketing frameworks b01-confeitaria --stage frio --kind reel
npm run me -- marketing providers                      # ferramentas criativas, custo e situação
npm run me -- marketing run b01-confeitaria            # fluxo completo (17 passos), retomável
npm run me -- marketing resume <execução>              # retoma do passo que parou
npm run me -- marketing status [<execução>]
npm run me -- marketing library b01-confeitaria [--status em_avaliacao]
npm run me -- marketing score <criativo>               # reavalia e mostra o motivo de cada critério
npm run me -- marketing approve|archive|reject <criativo> --note "motivo"
npm run me -- marketing export b01-confeitaria         # products/<p>/marketing/library.json
npm run me -- marketing recommend --file metricas.json --max-cac 3279
```

Painel: `npm run me -- sales serve` e abra `http://127.0.0.1:4180/admin/anuncios` (token com `npm run me -- sales admin-token`).

## Arquivos por produto

| Arquivo | Quem escreve | Conteúdo |
|---|---|---|
| `products/<p>/marketing/brief.json` | pesquisa + Luis | Situação do preço, ICP, dores, desejos e diferenciais **com fonte e data**, promessas proibidas, avisos obrigatórios. O resto da ficha vem de `commerce.json`, `sales/page.json`, `product.json` e `design/tokens.css` (tema principal). |
| `products/<p>/marketing/intel.json` | market-researcher | Concorrentes (preço, cobrança, URL, data), anúncios observados (gancho em **paráfrase**, formato, ângulo, ativo desde, fonte), sinais de demanda, buscas feitas. |
| `products/<p>/marketing/content.json` | copywriter, designer, traffic-manager | Conceitos, headlines, hooks, copies, estáticos (template + variáveis + tela real), carrossel, roteiros de vídeo e UGC, segmentações, testes A/B, campanha, remarketing. |
| `products/<p>/marketing/assets/` | fluxo | PNG, MP4, SRT, quadros e roteiros em Markdown gerados. |
| `products/<p>/marketing/library.json` | fluxo | Retrato versionado da biblioteca (nota, critérios, origem, custo, campanha, testes). Gerado: fica fora do formatador. |
| `data/marketing.sqlite` | fluxo e painel | Execuções, passos, criativos e versões, testes, campanhas, eventos. Fora do Git. |
| `configs/marketing.json` | Luis | Nota mínima, tentativas, teto de custo (0), limites de variações e regras de otimização. |

## Fluxo de 17 passos

identificar o produto → informações comerciais → pesquisar o mercado → analisar concorrentes → público-alvo → estratégia → canais → copies → conceitos → gerar materiais → avaliar → corrigir → variações → campanhas → rastreamento → testes → disponibilizar para aprovação.

- Cada passo grava o resultado (`run_steps` e `kv`) e pode ser retomado; passo concluído não é refeito.
- No máximo 3 tentativas por passo; depois, a execução fica "falhou" esperando intervenção (sem laço).
- Falta de insumo de agente (sem `intel.json`, sem conceitos) vira "aguardando_agente" com tarefa na fila, sem gastar tentativa.
- Falha de um criativo é isolada: fica no registro de eventos e o resto segue (vídeo que não renderiza vira roteiro). Teste A/B que depende de criativo reprovado ou ausente fica fora com aviso.
- Teto de custo por execução vem de `configs/marketing.json` (0 sem aprovação); qualquer custo acima é recusado.

## Frameworks de copy

AIDA, PAS, BAB, FAB, Storytelling, Problema-Solução, Antes-Depois, Resposta direta, Demonstração, Quebra de objeção e Comparação. A escolha é automática por estágio (frio, morno, quente), formato e plataforma, no máximo 2 por peça. Framework que exige prova que o produto não tem fica fora com o motivo: storytelling sem história real, antes-depois e resultado sem cliente real, demonstração sem telas, comparação sem concorrente registrado.

## Conformidade

`checkCompliance` bloqueia: escassez artificial, resultado inventado, promessa enganosa, superlativo sem prova, depoimento (inclusive citação atribuída), atributo pessoal, marcador pendente, promessas proibidas do produto e marca de terceiro sem o aviso obrigatório. Negação honesta ("não sincroniza", "sem depoimento") não é promessa; "não perca: últimas vagas" continua sendo escassez. O bloqueio não pode ser desligado na configuração.

## Avaliação (0 a 100)

12 critérios com peso: impacto visual (8), legibilidade com contraste WCAG (10), clareza da oferta (10), gancho (10), público (8), coerência com a ficha (10), retenção (8), originalidade contra textos de concorrentes registrados (8), CTA (8), conformidade (10), formato (5) e marca (5). Abaixo da nota mínima: corrigir (correção automática só para aviso faltando) ou reprovar. **A nota é heurística de qualidade e conformidade, não previsão de vendas.**

## Testes A/B

Um teste muda uma variável (headline, hook, CTA, imagem, vídeo, argumento, oferta, estilo, formato, público ou ângulo), tem hipótese, até 4 braços e no máximo 3 testes por campanha. Cada variação guarda id, produto, plataforma, hipótese, objetivo, público, data, versão, situação, criativo de origem, custo e métricas (nulas até haver dado real). `evaluateAbTest` usa teste de duas proporções (z 1,96) e responde "sem_dados" abaixo da amostra mínima.

## Campanhas (rascunho)

Estrutura, conjuntos, segmentação com hipótese, posicionamentos, evento de otimização, URLs com as 5 UTMs, eventos de conversão com a situação real da integração, remarketing e bloqueios. O orçamento é só proposta: anúncios × 3 vendas × CAC máximo, em 7 dias. `publishCampaign` sempre falha.

## Otimização (futura)

`perfMetrics` calcula CPM, CPC, CTR, CPA, CAC, ROAS, taxa de conversão, frequência, margem, lucro líquido e custo por criativo; `aggregate` agrupa por plataforma, produto, público ou criativo. `recommend` sugere aguardar dados, fadiga (frequência e queda de CTR), desempenho insuficiente, nova variação, corte, manter, candidato a escala (só com a Etapa 11) e redistribuição. Toda recomendação tem `executes: false`; números exigem fonte.

## Ferramentas criativas

| Ferramenta | Situação | Custo |
|---|---|---|
| HTML + Playwright (Edge instalado) | funcional local | 0 |
| FFmpeg 9.0.2 | funcional local | 0 |
| Voz do Windows (Microsoft Maria, SAPI) | funcional local, identificada como sintética | 0 |
| Legendas SRT locais | funcional local | 0 |
| Remotion | gratuito, não instalado | 0 (licença da empresa conferir) |
| IA de imagem e vídeo | depende de pagamento | pago, sem aprovação |
| Figma / Canva | depende de conta | freemium |
| Criadora UGC | depende de pagamento e contrato | pago |
| ImageMagick/Pillow | rejeitado (Playwright já cobre) | - |

Detalhes, limites e licença: `me marketing providers` e `packages/marketing/src/providers.ts`.

## Inteligência de mercado

Assistida: o sistema gera os links oficiais (Meta Ad Library, Google Ads Transparency, Google Trends, TikTok Creative Center); a pessoa ou o agente abre, observa e registra paráfrase, data e fonte. Sem raspagem, sem login, sem contornar bloqueio. Métrica de concorrente nunca é estimada; longevidade de anúncio é sinal de interesse, não de lucro.
