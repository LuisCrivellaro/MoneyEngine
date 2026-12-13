# Etapa 08: infraestrutura comercial e automação de vendas

Data: 2026-12-13. Estado: **infraestrutura comercial funcional em ambiente de TESTE, no computador do Luis.** Nada foi publicado, nenhuma conta foi criada, nenhum e-mail foi enviado e nenhuma cobrança aconteceu. Pagamento, hospedagem, domínio e e-mail **não estão conectados**, então o MoneyEngine **não está comercialmente operacional**. Prompt original: [docs/prompts/ETAPA_08_PROMPT.md](docs/prompts/ETAPA_08_PROMPT.md). Guia técnico: [docs/sales.md](docs/sales.md). Decisão de arquitetura: D-041 em [DECISIONS.md](DECISIONS.md).

FATO = medido, testado ou lido em fonte com data. HIPÓTESE = não testado.

## 1. Arquitetura comercial implementada

Pacote `packages/sales`, sobre `packages/commerce` (parser da Hotmart, token em tempo constante, licença) e `packages/finance`:

```
Página de vendas ─► Checkout (teste: simulado; produção: Hotmart, com off/src/sck)
                          │ webhook X-HOTMART-HOTTOK
                          ▼
     Motor de pedidos (uma transação): cliente, pedido, acesso, entrega na fila,
     lançamentos imutáveis, e-mails preparados, evento de tracking
                          ▼
   Entregas · Área do cliente · Command Center · Relatórios e conciliação
```

- **Multi-marca e multi-produto:** marcas em `configs/brands.json`; cada produto declara ofertas, preços por moeda, garantia, funil e entrega em `products/<slug>/commerce.json`. Hoje: 1 marca (Calda) e 1 produto (b01-confeitaria, R$ 49, pagamento único, licença vitalícia).
- **Banco transacional** SQLite por ambiente (`data/sales-teste.sqlite`, fora do Git e do cofre), com `environment` em cada linha, lançamentos imutáveis (gatilho) e log de auditoria.
- **Cliente pseudonimizado:** `customer_ref` = HMAC-SHA-256 do e-mail com segredo local. Fecha o achado A05 da Etapa 07.
- **Servidor HTTP** do próprio Node, sem dependência de produção, só em `127.0.0.1`.
- **CLI** `me sales`: `check`, `serve`, `admin-token`, `simulate`, `deliver`, `reprocess`, `report`, `reconcile`, `support`, `status`, `launch`, `backup`.
- **Só o ambiente de teste existe:** a CLI recusa `--env producao` até a Etapa 09.

## 2. Páginas de vendas desenvolvidas

- Gerador de página a partir de `products/<slug>/sales/page.json` (`pages.ts`): título, subtítulo, problema, benefícios, demonstração com capturas e vídeo reais do app, oferta, garantia, perguntas frequentes, termos e privacidade, botão fixo no celular.
- Página da Calda em `products/b01-confeitaria/sales/page.json`, com capturas e vídeo gravados pelo E2E da Etapa 07 (sem rosto nem voz).
- Campo sem dado real (razão social, CNPJ/CPF, e-mail de suporte, prazo da pré-venda) aparece como `PENDENTE` e **bloqueia a publicação**: `me sales check` lista os bloqueios.
- Página de teste com `noindex, nofollow` e faixa "ambiente de teste".
- Sem contador falso, selo inventado ou depoimento: não há venda real para mostrar.

## 3. Templates de funis

11 modelos em `funnels.ts`: direto, demonstração + página, VSL + página, quiz, freemium, compra única, assinatura, licença empresarial, pacote, oficina gravada e serviço de implantação. Cada um define etapas, o que precisa existir antes (ex.: vídeo, versão grátis) e quando usar. `recommendFunnel` sugere o modelo pelo tipo de produto; a Calda usa **demonstração + página** (tem app real para mostrar e preço baixo).

## 4. Estrutura de checkout

- **Teste:** `/checkout/<produto>` mostra um checkout simulado claramente marcado; o "pagamento" gera um evento no formato do webhook 2.0.0 da Hotmart e passa pelo mesmo caminho de produção (token, parser, motor).
- **Produção (preparado, desligado):** redireciona para o link da Hotmart com o código da oferta (`off`) e a origem (`src` = utm_source, `sck` = utm_campaign), que a Hotmart devolve no webhook.
- **Webhook:** token em tempo constante, limite de corpo (256 KB) e de requisições, eventos inválidos viram falha registrada e reprocessável.
- **Regras de pagamento:** idempotência por provedor + id; mesmo id com conteúdo diferente vira conflito; reembolso e chargeback são finais; aprovação atrasada não devolve acesso a pedido reembolsado; página de sucesso não libera nada.
- **Taxa:** 9,9% + R$ 2,49 por venda (premissa da Etapa 06, a conferir no contrato da Hotmart). Na Calda: R$ 7,34 de taxa sobre R$ 49,00 (FATO, medido no E2E).

## 5. Sistema de entrega

`deliveries.ts`: fila de entregas com tentativas e falhas visíveis. Três tipos: **licença** assinada (Ed25519, conferida offline pelo app), **arquivo** (download só para quem comprou, sem travessia de pasta) e **link/guia**. Reembolso e chargeback revogam o acesso e colocam a licença na lista de revogação (que só cresce, D-040). Falha de entrega fica aberta no painel e é reprocessável (`me sales reprocess` ou botão no Command Center). Liberação manual existe, exige motivo e fica no log de auditoria.

## 6. Área de membros

`/conta`, centralizada para todas as marcas:
- entrada por link de uso único que vale 15 minutos (token guardado só em hash), sem senha; abrir o link mostra um botão "Entrar" e o token só é gasto no clique (antivírus e prévias de e-mail não gastam o acesso);
- resposta igual exista ou não a compra (não revela quem é cliente);
- cada cliente vê só os próprios produtos: código de licença, guia do produto, downloads, estado do acesso;
- formulário de suporte ligado ao pedido;
- sessão em cookie `HttpOnly` + `SameSite=Strict`, CSRF em todo POST.

## 7. Ofertas complementares

O catálogo aceita order bump, upsell, downsell e cross-sell (`kind` da oferta), com benefício e condições obrigatórios. Order bump começa **desmarcado** (o catálogo recusa outro jeito). A oferta "complementar" por e-mail é marketing: só com consentimento. **A Calda não tem oferta complementar:** não há benefício real a oferecer agora, e inventar um seria contra a regra de transparência comercial.

## 8. Automação de e-mails

14 modelos em `emails.ts`: compra confirmada, acesso liberado, instruções de uso, boas-vindas, link de entrada, pagamento pendente, pagamento recusado, recuperação de carrinho, novidade do produto, suporte recebido, reembolso confirmado, acesso cancelado, oferta complementar e pedido de feedback. Tudo fica **preparado** no outbox (com deduplicação); o envio está desligado (`sendPrepared` lança erro) até haver provedor aprovado. Rodapé com fornecedor e suporte (PENDENTE até o Luis preencher). Marketing só com consentimento e com link de descadastro assinado; sem link, a mensagem fica bloqueada.

## 9. Atendimento

`support.ts`: tickets abertos pela área do cliente, categoria automática (pré-venda, acesso, bug, reembolso, melhoria, cobrança, outro), escalonamento para o Luis em reembolso, cobrança e menção a Procon, advogado, processo, LGPD ou dados pessoais; número de cartão e CPF são removidos do texto antes de gravar; sugestão de resposta pela base de conhecimento do produto. O Customer Success usa `me sales support` e `me sales support context <ticket>` (mostra só o que o cliente comprou e o estado do acesso, sem e-mail).

## 10. Recuperação de carrinhos

`cart.ts`: evento de abandono da Hotmart abre um carrinho por pessoa e produto. No máximo 2 mensagens (1 h: lembrete com benefícios; 24 h: uma dúvida comum respondida e a garantia), janela de 7 dias. Para sozinha na compra, no descadastro, se a pessoa já é cliente, sem consentimento ou no prazo. Sem consentimento de marketing, o e-mail de quem abandonou **não** é guardado (só a referência HMAC). Como ainda não existe fluxo público que registre consentimento (decisão do Luis), hoje nenhuma mensagem de recuperação seria preparada para pessoas reais. As mensagens ficam no outbox (`me sales deliver`).

## 11. Tracking

Fonte primária: eventos próprios, **sem cookie, sem armazenamento no navegador e sem dado pessoal** (`page_view`, `cta_click`, `checkout_start`, `purchase`, `refund`, `chargeback`, `checkout_abandoned`), deduplicados por id. UTMs filtradas por lista de caracteres e repassadas ao checkout. Pixel da Meta e Google Analytics: **preparados e desligados** (sem script de terceiro nas páginas); quando ligados, pixel só depois do consentimento, compra pela Conversions API com o mesmo `event_id`, e-mail só em hash e só com consentimento. Atribuição por UTM mostra a origem declarada, não prova causa.

## 12. Command Center

Web, em `/admin/` do servidor de vendas, com 12 módulos: dashboard, produtos, vendas, clientes, marketing, e-mails, atendimento, entregas e falhas, financeiro, agentes, configurações e auditoria ([apps/command-center/README.md](apps/command-center/README.md)). Entrada por token gerado na CLI (guardado em hash), sessão segura, CSRF, limite de tentativas. Mostra "sem dados" quando não há dados; nenhum número inventado. Aprovar gasto, publicar e mexer em dinheiro **não** estão no painel: continuam na CLI, pelo canal humano.

## 13. Integração com agentes

- **Orchestrator:** `me sales status --json` (pedidos, acessos, falhas, tickets escalados, e-mails preparados); falha aberta vira tarefa para o Product Developer; workflow `product-launch` e `me sales launch <slug>`.
- **Customer Success:** `me sales support` e `support context`.
- **Financial Analyst:** `me sales report` (por produto, oferta e campanha; a receber separado do disponível) e `me sales reconcile`.
- **Workflow `product-launch`** (14 passos, de "decisão do Luis no cofre" a "acompanhar e registrar aprendizado"); passos de publicar, gastar ou ligar integração pedem aprovação.
- Rotina `daily-sales` atualizada (continua desligada, como todas).
- `agents sync` rodado depois de mudar os prompts.
- OpenBot: os comandos são CLI comum, então o OpenBot os aciona quando os agentes estiverem criados no app (pendência do Luis desde a Etapa 05). Não testado no OpenBot.

## 14. Integração com Obsidian

O MoneyEngine Brain recebe conhecimento operacional: checkpoint da etapa, aprendizados, decisões e números agregados. **Não** recebe cliente, e-mail, pedido ou pagamento: isso fica só no banco transacional (regra do prompt e D-041). O backup do banco avisa que não pode ir para o cofre. O workflow de lançamento exige a nota de validação e a decisão do Luis no cofre antes de começar.

## 15. Resultados dos testes

| Teste | Resultado (FATO, 2026-12-13) |
|---|---|
| `npm run check` (lint, tipos, testes, build) | **312/312**, lint, tipos e build ok (depois das correções da auditoria) |
| Testes do pacote de vendas (unitários e integração) | 54/54 (8 novos de regressão da auditoria e do descadastro) |
| `npm run e2e:sales` (Edge sem janela, banco e chaves temporários) | **20/20 cenários** do prompt, rodado de novo depois das correções |
| axe-core (WCAG 2.2 AA) dentro do E2E | **0 violações** em 21 telas (página de vendas clara e escura, checkout, área do cliente, 12 módulos do painel) |
| Erros de JavaScript no navegador durante o E2E | 0 |

Os 20 cenários: acesso à página; navegação mobile e desktop; seleção do produto; checkout de teste com UTM; evento simulado; validação; criação do pedido; liberação de acesso (licença válida); e-mails preparados (nenhum enviado); acesso ao produto; registro financeiro (R$ 49,00 bruto, R$ 7,34 de taxa); atendimento; duplicado (nem pedido, nem lançamento, nem e-mail duplicam); falha na entrega; recuperação pelo Command Center; reembolso; acesso encerrado e licença revogada; dashboard atualizado; logs sem e-mail nem token; bloqueio de acesso não autorizado (admin, CSRF, origem, download, travessia, webhook). Resultado em [docs/etapa08/e2e/e2e-resultado.json](docs/etapa08/e2e/e2e-resultado.json).

## 16. Auditoria de segurança

Auditor independente (subagente `auditor`, só leitura), escopo `packages/sales` e CLI `me sales`. Resultado completo em [docs/etapa08/auditoria.json](docs/etapa08/auditoria.json).

- **Veredito original: reprovado**, por 1 achado alto (S01). 0 críticos, 3 médios, 5 baixos, 5 informativos.
- **Depois das correções: aprovado com ressalvas** na avaliação da sessão principal, com teste de regressão para cada correção. **Reauditoria independente pendente** antes da Etapa 09.
- Pontos fortes confirmados pelo auditor: webhook em tempo constante e idempotente, regras de eventos fora de ordem, revogação no reembolso e chargeback, sessão e token do painel, CSRF e origem, link de uso único, isolamento entre clientes, sem travessia de pasta, HTML escapado com CSP restritiva, SQL parametrizado, logs sem dado pessoal, tracking sem cookie, bind em 127.0.0.1.

| Achado | Gravidade | Situação |
|---|---|---|
| S01 cookie com `%` ou endereço `//` derrubava o servidor | alta | corrigido |
| S02 link de entrada e código de ativação em claro no outbox | média | parcial: painel esconde fora do teste; guardar sem o segredo fica para a Etapa 09 |
| S03 corpo do webhook com dados do comprador guardado sem prazo | média | corrigido (30 dias) |
| S04 e-mail de carrinho abandonado guardado sem consentimento | média | corrigido |
| S05 link de entrada gasto por GET | baixa | corrigido |
| S06 limitador zerava ao encher; IP atrás de proxy | baixa | parcial: poda corrigida; IP real na Etapa 09 |
| S07 GET do checkout sem limite e UTM sem validação | baixa | corrigido |
| S08 backup em claro, destino sem checagem | baixa | parcial: destino conferido; cifra e rotação na Etapa 09 |
| S09 stream de arquivo sem tratamento de erro | baixa | corrigido |
| S10 a S14 (HSTS, segredos no Windows, texto do ticket para agentes, tempo de resposta, status `protest`) | info | S12 corrigido; demais documentados em SECURITY.md e D-041 |

## 17. Problemas corrigidos

Nesta sessão (depois da auditoria):
1. **Servidor derrubável sem login (S01):** handler com tratamento final, URL inválida responde 400, cookie malformado ignorado.
2. **Descadastro inexistente:** o e-mail de marketing tinha só o texto "[link de descadastro]" e não existia rota. Agora há link assinado (HMAC), `/descadastro` com confirmação (GET não muda nada; POST e um clique RFC 8058 descadastram), consentimento negado, carrinhos encerrados e marketing já preparado cancelado. Marketing sem link de descadastro fica bloqueado.
3. **Link de entrada gasto por leitores de e-mail (S05):** GET mostra botão, POST consome, consumo atômico.
4. **Dados pessoais sem necessidade (S03, S04, S12):** retenção de 30 dias para corpo de webhook com falha; e-mail de carrinho só com consentimento; e-mail e telefone removidos do texto do ticket; prompt do Customer Success trata texto do cliente como dado.
5. **Painel mostrava segredos do outbox (S02, parcial)**, limitador que zerava (S06), checkout sem limite (S07), destino do backup (S08), stream sem erro tratado (S09).
6. CLI: `backup` faltava na mensagem de uso.

## 18. Custos previstos

| Item | Custo | Situação |
|---|---|---|
| Hotmart | sem mensalidade; 9,9% + R$ 2,49 por venda (premissa; conferir no contrato) | pendente |
| Hospedagem (Cloudflare Workers + D1, recomendada) | R$ 0 no plano grátis (FATO, preços lidos em 2026-12-13) | decisão do Luis |
| Domínio | A CONFERIR (registro anual) | decisão do Luis |
| E-mail (Resend) | R$ 0 até 3.000 e-mails/mês | pendente |
| Meta (pixel/CAPI) | R$ 0; o gasto é o anúncio, só com orçamento aprovado | não agora |
| Custo marginal por cliente (Calda) | perto de R$ 0: o app roda no aparelho do cliente | HIPÓTESE até haver uso real |
| IA desta etapa | não medido por tarefa: o trabalho rodou em sessões do Claude Code, fora da fila | sem número confiável |

Por venda da Calda (R$ 49): R$ 7,34 de taxa da plataforma, sobra R$ 41,66 antes de imposto (regime tributário pendente de decisão do Luis e do contador).

## 19. Integrações pendentes

Todas `pending` em `packages/integrations/src/registry.ts`. Passo a passo, links oficiais, credenciais e permissões mínimas em [INTEGRATION_SETUP.md](INTEGRATION_SETUP.md):

1. Domínio próprio.
2. Hotmart: conta, produto, oferta e webhook com token real.
3. Hospedagem do servidor de vendas: **decisão do Luis**. Recomendação: Cloudflare Workers + D1 (R$ 0), que exige adaptar o acesso ao banco (D1 é assíncrono).
4. E-mail transacional (Resend), com domínio verificado.
5. Teste real de compra feito pelo Luis.
6. Meta (pixel e Conversions API): só se o Luis aprovar tráfego pago.
7. PostHog e Supabase: não agora.

Nenhuma integração será declarada funcional sem teste efetivo depois da conexão.

## 20. Instruções de execução

```bash
npm run me -- sales check                  # catálogo, páginas e bloqueios para publicar
npm run me -- sales serve                  # http://127.0.0.1:4180 (só nesta máquina)
npm run me -- sales admin-token            # token do Command Center (aparece uma vez)
npm run me -- sales simulate APPROVED --product b01-confeitaria --email voce@teste.local
npm run me -- sales deliver                # entregas, feedback e carrinhos (nada é enviado)
npm run me -- sales report --json          # relatório financeiro do mês
npm run me -- sales backup                 # cópia do banco em data/backups (contém e-mails)
npm run e2e:sales                          # 20 cenários no navegador
```

Roteiro de avaliação: abra `http://127.0.0.1:4180/`, entre na página da Calda, clique em comprar, conclua o checkout de teste, abra o Command Center (`/admin/`, com o token) e veja a venda, o e-mail preparado (com o link de entrada) e o financeiro. Use o link de entrada para abrir a área do cliente. Depois rode `simulate REFUNDED` com o mesmo e-mail e a mesma transação e veja o acesso cair.

## 21. Capturas de tela reais

Geradas pelo E2E no Edge, com dados de teste (pasta [docs/etapa08/e2e/](docs/etapa08/e2e/)):

| Tela | Arquivo |
|---|---|
| Página de vendas no celular | [01-pagina-celular.png](docs/etapa08/e2e/01-pagina-celular.png) |
| Página de vendas no desktop | [02-pagina-desktop.png](docs/etapa08/e2e/02-pagina-desktop.png) |
| Checkout de teste | [03-checkout-teste.png](docs/etapa08/e2e/03-checkout-teste.png) |
| Área do cliente | [04-area-do-cliente.png](docs/etapa08/e2e/04-area-do-cliente.png) |
| Entregas e falhas | [05-entregas-e-falhas.png](docs/etapa08/e2e/05-entregas-e-falhas.png) |
| Dashboard | [06-dashboard.png](docs/etapa08/e2e/06-dashboard.png) |
| Financeiro | [07-financeiro.png](docs/etapa08/e2e/07-financeiro.png) |

## 22. Próximos passos

Decisões do Luis (deixadas para o fim, a pedido dele):
1. Hospedagem do servidor de vendas e domínio ([INTEGRATION_SETUP.md](INTEGRATION_SETUP.md), seção 2).
2. Fase 0 de validação da Calda (página, conta na Hotmart, contato com pessoas).
3. Regime tributário e contador.
4. Dados do fornecedor (razão social, CNPJ/CPF, e-mail de suporte) e os PENDENTE de termos e privacidade; revisão jurídica antes de publicar.
5. Data e garantia da pré-venda; aparelhos por licença.
6. De onde vem o consentimento de marketing (caixa no checkout ou formulário próprio).
7. A08 (licença no backup), critério de parada (A14), teto diário de IA e itens pendentes da Etapa 05.

Etapa 09 (depois das decisões): conectar domínio, Hotmart, hospedagem e e-mail; adaptar o banco à hospedagem escolhida; backup automático fora desta máquina; teste real de compra pelo Luis; só então declarar alguma integração funcional.
