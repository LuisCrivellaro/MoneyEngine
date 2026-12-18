# SETUP_INTEGRATIONS: o que o Luis precisa configurar

Atualizado na Etapa 09 (2026-12-13). Substitui o `INTEGRATION_SETUP.md` da Etapa 08.

**Situação hoje: nenhuma conta foi criada, nenhuma credencial foi pedida ou usada e nenhuma integração externa está conectada.** Todo o código de conexão está pronto e testado contra servidores locais que imitam as respostas documentadas de cada provedor. A conexão real depende das ações marcadas abaixo.

## Como ler este guia

- **Classificação de cada ação:**
  - **OBRIGATÓRIA**: sem ela a Calda não vende;
  - **OPCIONAL**: melhora medição ou operação, mas dá para lançar sem;
  - **FUTURA**: só numa etapa posterior (por exemplo, tráfego pago).
- **Custos:**
  - **FATO (data)**: lido na página oficial na data indicada;
  - **A CONFERIR**: não foi lido. Confira antes de decidir.
- **Local seguro das credenciais:** sempre o arquivo `.env` na raiz do projeto, que é ignorado pelo Git, ou o gerenciador de senhas. Nunca no Git, no cofre Obsidian, no chat ou em `configs/`.
  - Os nomes das variáveis saem do comando `npm run me -- integrations env-example`.
  - Depois de editar o `.env`, reinicie o servidor de vendas.
- **Ativação:** mesmo com credencial, nenhuma integração é usada em fluxo real até o Luis ligá-la em `configs/integrations.json` (`enabled: true`). Desligada, ela só pode ser **testada**.
- **Teste:** `npm run me -- integrations check <id>` ou o botão "Testar conexão" em Command Center > Integrações. O resultado fica registrado e é a única fonte do status mostrado.

## Resumo e ordem recomendada

| # | Ação | Classificação | Custo | Depende de |
|---|---|---|---|---|
| 1 | Decidir hospedagem e domínio (seção 3) | OBRIGATÓRIA | domínio: A CONFERIR (anual); hospedagem: R$ 0 no caminho recomendado | decisão do Luis (adiada em 2026-12-13) |
| 2 | Conta de produtor na Hotmart e cadastro da Calda (seção 1) | OBRIGATÓRIA | sem mensalidade; 9,9% + R$ 2,49 por venda (premissa da Etapa 06) | documentos do titular |
| 3 | Webhook da Hotmart apontando para o servidor público (seção 1) | OBRIGATÓRIA | R$ 0 | 1 e 2 |
| 4 | Conta no Resend e domínio verificado (seção 4) | OBRIGATÓRIA | R$ 0 até 3.000 e-mails/mês, 100/dia, FATO (2026-12-13) | 1 |
| 5 | Ligar `email.enabled` e fazer o teste de compra real de valor mínimo (seção 7) | OBRIGATÓRIA | o valor da compra (reembolsável pela garantia) | 1 a 4 |
| 6 | Credencial da API da Hotmart, primeiro no sandbox (seção 2) | OPCIONAL | R$ 0 | 2 |
| 7 | Propriedade GA4 com Measurement Protocol (seção 5) | OPCIONAL | R$ 0 (GA4 padrão) | 1 |
| 8 | Alerta operacional por e-mail para o Luis (seção 4) | OPCIONAL | R$ 0 (sai da cota do Resend) | 4 |
| 9 | Meta Pixel / API de Conversões (seção 6) | FUTURA (só com tráfego pago aprovado) | R$ 0 (o gasto é o anúncio) | tráfego pago aprovado |
| 10 | Meta Ads leitura, Google Ads, TikTok Ads (seção 8) | FUTURA | R$ 0 para ler; anúncio só com aprovação | tráfego pago aprovado |
| 11 | WhatsApp, Supabase, n8n, redes sociais (seção 9) | FUTURA | ver seção | decisão do Luis |

Custo fixo mínimo para vender: **o domínio** (A CONFERIR). Todo o resto tem plano gratuito suficiente para o primeiro produto.

---

## 1. Hotmart: produto, checkout e webhook (OBRIGATÓRIA)

- **Finalidade:**
  - checkout com Pix, cartão e boleto;
  - cobrança, nota e repasse;
  - garantia e reembolso;
  - eventos de compra, reembolso, cancelamento, chargeback e abandono, para o MoneyEngine liberar ou revogar o acesso.
- **Links oficiais:**
  - <https://developers.hotmart.com/docs/pt-BR/>;
  - webhook de compra: <https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/>;
  - abandono de carrinho: <https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/cart-abandonment-webhook/>.
- **Conta:** de produtor, em nome do fornecedor (CPF ou CNPJ é decisão tributária do Luis).
- **Plano e custo:** não há mensalidade. A taxa por venda é 9,9% + R$ 2,49, premissa usada desde a Etapa 06 (`HOTMART_FEE`). Antecipação e saque: A CONFERIR.
- **Credencial:** `HOTMART_WEBHOOK_HOTTOK`, o "hottok" do webhook, no `.env`.
- **Permissões mínimas:** webhook versão 2.0.0, só com os eventos listados no passo 3.
- **Passo a passo:**
  1. Cadastrar a Calda como produto digital, com preço e garantia decididos pelo Luis (mínimo legal de 7 dias).
  2. Copiar para `products/b01-confeitaria/commerce.json`:
     - `checkout.productUcode`;
     - `checkout.productNumericId`;
     - o código da oferta (`offers[].providerOfferCode`);
     - o link do checkout (`checkout.liveUrl`).
  3. Em Ferramentas > Webhook, cadastrar `https://<domínio>/webhooks/hotmart`, versão 2.0.0, com os eventos:
     - PURCHASE_APPROVED;
     - PURCHASE_COMPLETE;
     - PURCHASE_CANCELED;
     - PURCHASE_REFUNDED;
     - PURCHASE_CHARGEBACK;
     - PURCHASE_PROTEST;
     - PURCHASE_EXPIRED;
     - PURCHASE_DELAYED;
     - PURCHASE_BILLET_PRINTED;
     - PURCHASE_OUT_OF_SHOPPING_CART.
  4. Copiar o hottok para `HOTMART_WEBHOOK_HOTTOK` no `.env` e reiniciar o servidor.
- **Como testar:**
  1. Enviar o "evento de teste" pelo painel da Hotmart. O servidor aceita, e a central registra a evidência sozinha: o primeiro evento suportado, autenticado com o hottok real e processado sem erro vira "Validado em ambiente de testes" (ou "Validado em produção", no ambiente de produção).
  2. Fazer o teste de compra real da seção 7.
- **Como o código se protege:**
  - hottok errado recebe 401;
  - sem hottok configurado, o webhook responde 503;
  - comparação em tempo constante;
  - evento repetido não duplica nada;
  - no ambiente de produção, o token local do simulador não é aceito.
- **Verificações cadastrais possíveis:** documento do titular, dados bancários e análise do produto pela Hotmart (prazo A CONFERIR).

## 2. API da Hotmart: sincronização de vendas (OPCIONAL)

- **Finalidade:** baixar o histórico de vendas e conciliar com os pedidos locais (`me integrations sync-hotmart`). Sem ela, a conciliação continua pelo relatório exportado (`me sales reconcile --file`).
- **Documentação** (FATO, páginas oficiais lidas em 2026-12-13):
  - <https://developers.hotmart.com/docs/pt-BR/start/app-auth/>:
    - token OAuth 2.0 por `POST https://api-sec-vlc.hotmart.com/security/oauth/token?grant_type=client_credentials&client_id=..&client_secret=..`, com o cabeçalho `Authorization: Basic <token Basic>`;
    - só o access token expira (`expires_in` em segundos); o código renova sozinho 5 minutos antes e também depois de um 401.
  - <https://developers.hotmart.com/docs/pt-BR/start/sandbox/>:
    - o sandbox usa `https://sandbox.hotmart.com/`, com dados fictícios;
    - a credencial é separada: na criação, marcar o tipo "sandbox".
  - <https://developers.hotmart.com/docs/pt-BR/start/rate-limit/>:
    - limite de 500 chamadas por minuto;
    - o código fica em 200 por minuto.
- **Credenciais:**
  - `HOTMART_CLIENT_ID`;
  - `HOTMART_CLIENT_SECRET`;
  - `HOTMART_BASIC_TOKEN`;
  - `HOTMART_API_ENV`: `sandbox` (padrão) ou `producao`.
- **Passo a passo:**
  1. Na Hotmart, ir em Ferramentas > Credenciais Developers > Criar Credencial e marcar **sandbox**.
  2. Copiar as três informações para o `.env`, com `HOTMART_API_ENV=sandbox`.
  3. Rodar `npm run me -- integrations check hotmart-api`. O esperado é "Validado em ambiente de testes".
  4. Repetir com uma credencial de produção e `HOTMART_API_ENV=producao`. O esperado é "Conectado".
  5. Ligar `hotmart-api.enabled` em `configs/integrations.json` para usar `sync-hotmart`.
- **Permissões:** o código só lê. Reembolso, cupom e cobrança pela API existem na Hotmart, mas são **bloqueados no código** (`HotmartApi.refund()` sempre recusa).
- **Não confirmado na documentação:** se `transaction_status` aceita vários valores numa chamada. Por isso o código consulta um status por vez.

## 3. Hospedagem e domínio (OBRIGATÓRIA; decisão do Luis, adiada em 2026-12-13)

> **Atualização 18/12/2026 (D-048):** a recomendação mudou para um contêiner Node com disco persistente (Railway Hobby, cerca de US$ 5/mês; alternativa Fly.io), que roda o código atual sem migração. O passo a passo, as variáveis e o que foi testado estão em [docs/lancamento/hospedagem.md](docs/lancamento/hospedagem.md). A tabela abaixo fica como registro da análise de 13/12.

O servidor de vendas (`me sales serve`) é Node 24 com SQLite e hoje só escuta em 127.0.0.1. Ele precisa de HTTPS público para três coisas:
- o webhook;
- a página de vendas;
- a área do cliente.

| Opção | Custo | Prós | Contras |
|---|---|---|---|
| **A. Cloudflare Workers + D1** (recomendada) | R$ 0 no plano grátis: Workers com 100 mil requisições/dia; D1 com 5 milhões de leituras/dia, 100 mil escritas/dia e 5 GB. Pago a partir de US$ 5/mês. FATO (2026-12-13) | não depende do PC ligado; HTTPS e DNS inclusos | exige adaptar o acesso ao banco (D1 é assíncrono): trabalho de desenvolvimento |
| B. Cloudflare Tunnel a partir do PC | R$ 0 | usa o servidor como está | vendas param quando o PC desliga; serve só para o teste real de compra |
| C. Servidor virtual pago | A CONFERIR | roda o código como está | gasto mensal e manutenção |

- **Links:**
  - <https://developers.cloudflare.com/workers/platform/pricing/>;
  - <https://developers.cloudflare.com/d1/platform/pricing/>;
  - domínio `.com.br`: <https://registro.br/>.
- **Contas:**
  - Cloudflare;
  - registro do domínio, com CPF ou CNPJ do titular no `.com.br`.
- **Credenciais:**
  - `SALES_PUBLIC_URL` (ex.: `https://loja.seudominio.com.br`), para o monitor de disponibilidade;
  - `CLOUDFLARE_API_TOKEN`, só para deploy automatizado, com as permissões mínimas Workers Scripts:Edit, D1:Edit e DNS:Edit na zona do domínio. Nunca token global.
- **Como testar:** `npm run me -- integrations check cloudflare`. Ele consulta `GET <SALES_PUBLIC_URL>/saude`, que responde só `{ ok, environment, at }`, sem dado sensível.
  - O mesmo endereço serve para um monitor externo grátis.
  - Escolher esse monitor é decisão do Luis, porque exige conta.
- **Deploy:** só com aprovação do Luis (ação `deploy`, nível 2).

## 4. E-mail transacional: Resend (OBRIGATÓRIA)

- **Finalidade:**
  - os 14 modelos do outbox: link de acesso, compra confirmada, acesso liberado, reembolso, recuperação de carrinho (só com consentimento) e outros;
  - o alerta operacional opcional.
- **Links:**
  - <https://resend.com/docs/api-reference/emails/send-email>;
  - <https://resend.com/pricing>.
- **Plano e custo** (FATO, 2026-12-13):
  - grátis: 3.000 e-mails/mês, 100 por dia;
  - Pro: US$ 20/mês com 50 mil.
- **Credenciais:**
  - `EMAIL_PROVIDER_API_KEY`;
  - `EMAIL_FROM` (ex.: `Calda <acesso@seudominio.com.br>`);
  - opcionais:
    - `EMAIL_TEST_RECIPIENTS`: endereços do Luis, separados por vírgula; no ambiente de teste, só eles recebem;
    - `OPS_ALERT_EMAIL`: destino dos alertas.
- **Permissões mínimas:** chave com permissão **"sending_access"** (só envia; não lê nem apaga), restrita ao domínio.
- **Passo a passo:**
  1. Criar a conta e adicionar o domínio.
  2. Publicar no DNS os registros SPF, DKIM e de retorno que o Resend mostrar, e esperar a verificação.
  3. Criar a chave "sending_access" e preencher o `.env`.
  4. Rodar `npm run me -- integrations check email`. O teste envia uma mensagem só para `delivered@resend.dev`, o endereço de teste do Resend, e o esperado é "Validado em ambiente de testes".
  5. Ligar `email.enabled` em `configs/integrations.json`. Manter `allowMarketing: false` até decidir a origem do consentimento.
  6. Rodar `npm run me -- integrations send-emails`. No ambiente de teste, só os endereços de `EMAIL_TEST_RECIPIENTS` recebem.
  7. Em produção (`me sales serve --env producao`), o servidor esvazia a fila sozinho a cada minuto, só com `email.enabled: true` e `EMAIL_PROVIDER_API_KEY` e `EMAIL_FROM` no painel da hospedagem.
- **Proteções no código:**
  - limite diário de 90 (o teto aceito é 95, abaixo dos 100/dia do plano grátis);
  - `Idempotency-Key` por item do outbox, para não haver mensagem duplicada;
  - falha passageira tenta de novo com espera crescente, até 5 vezes;
  - credencial recusada interrompe a rodada;
  - marketing exige consentimento vigente, link de descadastro e os cabeçalhos `List-Unsubscribe` e `List-Unsubscribe-Post` (RFC 8058).
- **Alertas:** com `ops-alerts.enabled` e `OPS_ALERT_EMAIL`, o comando `me integrations alerts --notify` envia no máximo uma mensagem por dia com o mesmo conjunto de alertas.

## 5. Google Analytics 4: Measurement Protocol (OPCIONAL)

- **Finalidade:** compras e reembolsos medidos pelo servidor, sem cookie no navegador e sem dado pessoal. O `client_id` é derivado do pedido, não da pessoa.
- **Links:**
  - <https://developers.google.com/analytics/devguides/collection/protocol/ga4/sending-events>;
  - validação: <https://developers.google.com/analytics/devguides/collection/protocol/ga4/validating-events>.
- **Custo:** R$ 0. O GA4 padrão é gratuito; limites do plano: A CONFERIR.
- **Credenciais:**
  - `GA4_MEASUREMENT_ID` (formato `G-...`);
  - `GA4_API_SECRET`, criado em Administrador > Fluxos de dados > Measurement Protocol.
- **Como testar:** `npm run me -- integrations check ga4`.
  - O teste usa o servidor de validação `/debug/mp/collect`, que não grava nada.
  - Ele confere o **formato**, não o segredo. O segredo só fica comprovado quando a primeira compra aparece no relatório "Tempo real" do GA4.
- **Uso:**
  1. Ligar `ga4.enabled`.
  2. As compras e reembolsos entram na fila `conversion_jobs` (dentro da transação do pedido).
  3. `npm run me -- integrations conversions` envia a fila.
- **Proteção:** sem nova tentativa automática no envio (o Measurement Protocol não promete deduplicar). A fila tenta de novo só depois de falha confirmada.

## 6. Meta Pixel e API de Conversões (FUTURA: só com tráfego pago aprovado)

- **Finalidade:** informar compras ao Meta para medir e otimizar anúncios.
- **Links:** <https://developers.facebook.com/docs/marketing-api/conversions-api/>. A versão nos exemplos oficiais é v27.0 (FATO, 2026-12-13); `META_GRAPH_VERSION` permite trocar.
- **Custo:** a ferramenta é gratuita. O gasto é o anúncio, com teto de `configs/finance-policy.json` aprovado pelo Luis.
- **Credenciais:**
  - `META_PIXEL_ID`;
  - `META_CAPI_ACCESS_TOKEN`: token de usuário do sistema, só para o pixel;
  - opcional `META_TEST_EVENT_CODE`, usado só no ambiente de teste.
- **Permissões mínimas:** o token só envia eventos do pixel. Nada de gestão de anúncios.
- **Como testar:** `npm run me -- integrations check meta-pixel`. O teste **lê** o pixel e não envia evento.
  - Motivo: segundo a documentação, eventos com `test_event_code` não são descartados e entram no Gerenciador de Eventos.
- **Privacidade:**
  - a compra só vai para o Meta quando a pessoa consentiu com marketing;
  - o e-mail vai só em hash SHA-256;
  - `event_id` é estável por pedido, então o Meta deduplica;
  - depois do envio, o corpo é apagado da fila.
- **Antes de ligar:**
  - banner de consentimento na página;
  - pixel do navegador só depois do aceite;
  - decisão do Luis sobre tráfego pago.

## 7. Teste real de compra (OBRIGATÓRIA, feito pelo Luis)

Depende das seções 1, 3 e 4. É o que transforma "Validado em ambiente de testes" em "Validado em produção".

1. Publicar o servidor (com aprovação) e conferir `me integrations check cloudflare`.
2. O Luis compra a Calda pelo checkout real, pelo menor valor.
3. Conferir na sequência:
   - pedido;
   - acesso;
   - licença;
   - e-mail recebido;
   - ledger;
   - evidência "Validado em produção" na central.
4. Pedir o reembolso pela garantia, no painel da Hotmart (o código nunca reembolsa), e conferir a revogação.
5. Rodar `me integrations sync-hotmart`, se a API estiver ligada, ou `me sales reconcile --file`.

## 8. Anúncios: leitura de métricas (FUTURA)

- **Meta Ads:**
  - credenciais `META_ADS_ACCESS_TOKEN` (permissão `ads_read`, só leitura) e `META_AD_ACCOUNT_ID`;
  - teste com `me integrations check meta-ads`;
  - leitura com `me integrations meta-insights --from --to`.
  - O leitor está pronto e testado.
- **Google Ads:**
  - variáveis previstas: `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_REFRESH_TOKEN` e `GOOGLE_ADS_CUSTOMER_ID`;
  - o token de desenvolvedor passa por aprovação do Google;
  - sem adaptador nesta etapa: só o contrato `AdsReader`.
- **TikTok Ads:**
  - variáveis previstas: `TIKTOK_ADS_ACCESS_TOKEN` e `TIKTOK_ADVERTISER_ID`;
  - sem adaptador nesta etapa.
- **Bloqueio:** criar campanha, ativar, mudar orçamento ou adicionar saldo é **bloqueado no código** (`BlockedAdsWriter`, `blockFinancial`), mesmo com credencial e aprovação.
  - Gasto com anúncio é feito pelo Luis, fora do sistema, dentro da política financeira aprovada.

## 9. Não agora (FUTURA)

- **WhatsApp (Cloud API):**
  - não se aplica à Calda agora: o suporte é por e-mail e pela área do cliente;
  - conversas iniciadas pela empresa são cobradas (valores A CONFERIR) e exigem número dedicado, verificação do negócio e modelos aprovados.
- **Supabase:**
  - grátis com 500 MB, pausa após 1 semana sem uso; Pro custa US$ 25/mês (FATO, 2026-12-13, <https://supabase.com/pricing>);
  - o SQLite (ou o D1) atende o volume inicial.
- **n8n e redes sociais:**
  - a fila de integrações já cobre nova tentativa e agendamento;
  - publicação só com aprovação.
- **OpenBot e Claude Code** (já existentes, sem conta nova):
  - teste com `me integrations check openbot` e `me integrations check claude-code`;
  - o OpenBot precisa do app aberto.

## Regras que continuam valendo

- Credencial só no `.env` ou no gerenciador de senhas. A central e a CLI mostram apenas **nomes** de variáveis, nunca valores.
- Status "Conectado" ou "Validado" só com teste real registrado. Credencial removida derruba o status mesmo com teste antigo positivo.
- Criar conta, gastar, publicar, enviar mensagem a cliente e mover dinheiro: sempre com aprovação explícita do Luis.
- `.env.example`: as regras de permissão do Claude Code bloqueiam a leitura de `.env.*`. Por isso a lista oficial de nomes vem de `npm run me -- integrations env-example`; copie a saída para o `.env.example` (sem valores).
