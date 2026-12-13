# Integrações externas: o que configurar na Etapa 09

Preparado na Etapa 08 (2026-12-13). **Nenhuma conta foi criada, nenhuma credencial foi pedida e nada foi conectado.**
Tudo abaixo está com status `pending` em `packages/integrations/src/registry.ts`.

Escopo: só o que o **primeiro produto (Calda, b01-confeitaria)** precisa para vender de verdade. O resto aparece no fim, marcado como "não agora".

Como ler os custos:
- **FATO (data)**: lido na página oficial na data indicada.
- **A CONFERIR**: não foi lido. Confirme antes de decidir.

Preço muda; confira de novo no dia de contratar.

## Resumo

| Plataforma | Para quê | Precisa para a Calda? | Custo fixo | Status |
|---|---|---|---|---|
| Hotmart | checkout, pagamento, nota, reembolso | **sim** | sem mensalidade; 9,9% + R$ 2,49 por venda (premissa da Etapa 06) | pending |
| Hospedagem do servidor de vendas | página, webhook, área do cliente | **sim** (decisão abaixo) | R$ 0 no caminho recomendado | pending |
| Domínio próprio | endereço da página e remetente de e-mail | **sim** | A CONFERIR (registro anual) | pending |
| E-mail transacional (Resend) | link de acesso e e-mails de entrega | **sim** | R$ 0 até 3.000/mês | pending |
| Meta Business (pixel/CAPI) | medir conversão de anúncio | só se o Luis aprovar tráfego pago | R$ 0 (o gasto é o anúncio) | pending |
| Analytics externo (PostHog) | funil detalhado | não agora | R$ 0 até 1M eventos/mês | pending |
| Supabase | banco gerenciado | não agora | R$ 0 no plano grátis | pending |

Ordem sugerida: domínio → Hotmart (produto e oferta) → hospedagem → webhook → e-mail → teste real de compra feito pelo Luis → (opcional) Meta.

---

## 1. Hotmart

- **Finalidade:**
  - checkout (Pix, cartão, boleto) e cobrança;
  - nota e repasse;
  - garantia e reembolso;
  - eventos de compra e abandono para o MoneyEngine liberar ou revogar o acesso.
- **Links oficiais:**
  - <https://developers.hotmart.com/docs/pt-BR/>
  - webhook de compra: <https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/>
  - abandono de carrinho: <https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/cart-abandonment-webhook/>
  - autenticação da API: <https://developers.hotmart.com/docs/pt-BR/start/app-auth/> (esta página não foi lida)
- **Conta:** sim, conta de produtor em nome do fornecedor (CPF ou CNPJ, decisão tributária do Luis).
- **Plano:** não há plano; a cobrança é por venda.
- **Custo:**
  - 9,9% + R$ 2,49 por venda, premissa usada desde a Etapa 06 (`HOTMART_FEE` em `packages/sales/src/catalog.ts`);
  - antecipação e saque: A CONFERIR na conta.
- **Credenciais** (nomes, nunca valores; todas no `.env` local ou no gerenciador de senhas):
  - `HOTMART_WEBHOOK_HOTTOK`: obrigatório. É o "hottok" do webhook; o servidor recusa evento com hottok errado (401) e desliga o webhook (503) quando ele não está configurado.
  - `HOTMART_CLIENT_ID` e `HOTMART_CLIENT_SECRET`: opcionais. Servem só para baixar vendas pela API; a conciliação funciona com o relatório exportado (`me sales reconcile --file`).
- **Permissões mínimas:**
  - webhook só com os eventos de pedido e abandono;
  - credencial da API, se criada, só de leitura de vendas.
- **Configuração:**
  1. Cadastrar o produto Calda como produto digital, com preço e garantia decididos pelo Luis (garantia mínima de 7 dias).
  2. Copiar no `products/b01-confeitaria/commerce.json`:
     - `checkout.productUcode`;
     - `checkout.productNumericId`;
     - o código da oferta (`offers[].providerOfferCode`);
     - o link do checkout (`checkout.liveUrl`).
  3. Configurar o webhook (versão 2.0.0) apontando para `https://<domínio>/webhooks/hotmart`, com os eventos:
     - de pedido: PURCHASE_APPROVED, PURCHASE_COMPLETE, PURCHASE_CANCELED, PURCHASE_REFUNDED, PURCHASE_CHARGEBACK, PURCHASE_PROTEST, PURCHASE_EXPIRED, PURCHASE_DELAYED, PURCHASE_BILLET_PRINTED;
     - de abandono: PURCHASE_OUT_OF_SHOPPING_CART.
  4. Guardar o hottok em `HOTMART_WEBHOOK_HOTTOK`.
  5. Mudar `environment` para `producao` e `status` para `published` em `commerce.json` só depois da aprovação do lançamento.
- **Teste:**
  1. Enviar o evento de teste do próprio painel da Hotmart e conferir o 200 e o registro em `me sales status`.
  2. Fazer uma compra real de valor mínimo, pelo Luis, e conferir na sequência:
     - pedido;
     - acesso;
     - licença;
     - e-mail;
     - ledger.
  3. Pedir o reembolso dessa compra e conferir a revogação.
  4. Rodar `me sales reconcile` com o relatório exportado.
- **Dependências:** domínio e hospedagem no ar (o webhook precisa de HTTPS público).
- **Verificações cadastrais possíveis:**
  - documento do titular;
  - dados bancários para saque;
  - análise do produto pela Hotmart antes de liberar vendas.

  O prazo é A CONFERIR.
- **Status:** `pending`. O parser e o motor já foram testados com eventos no formato 2.0.0 (simulados).

## 2. Hospedagem do servidor de vendas (decisão do Luis)

O servidor (`me sales serve`) é Node 24 com SQLite. Ele precisa de HTTPS público para três coisas:
- receber o webhook;
- servir a página;
- servir a área do cliente.

Hoje ele só escuta em 127.0.0.1.

| Opção | Custo | Prós | Contras |
|---|---|---|---|
| **A. Cloudflare Workers + D1** (recomendada) | R$ 0 no plano grátis: Workers 100 mil requisições/dia; D1 5 milhões de leituras/dia, 100 mil escritas/dia, 5 GB. Pago a partir de US$ 5/mês. FATO (2026-12-13) | não depende do PC ligado; HTTPS e domínio inclusos | exige adaptar o acesso ao banco (D1 é assíncrono): trabalho de desenvolvimento na Etapa 09 |
| B. Cloudflare Tunnel a partir do PC | R$ 0 | usa o servidor como está, sem adaptação | vendas param quando o PC desliga; bom só para o teste real de compra |
| C. Servidor virtual pago | A CONFERIR | roda o código como está | gasto mensal e manutenção do servidor |

- **Links oficiais:**
  - <https://developers.cloudflare.com/workers/platform/pricing/>
  - <https://developers.cloudflare.com/d1/platform/pricing/>
- **Conta:** sim (Cloudflare), em nome do fornecedor.
- **Credenciais:** `CLOUDFLARE_API_TOKEN`, com permissões mínimas:
  - Workers Scripts:Edit;
  - D1:Edit;
  - DNS:Edit, só na zona do domínio.

  Nada de token global.
- **Configuração (opção A):**
  1. Domínio na Cloudflare.
  2. Banco D1 criado.
  3. Esquema de `packages/sales/src/store.ts` aplicado.
  4. Segredos como variáveis do Worker:
     - hottok;
     - segredo de 32 bytes do `customerRef`;
     - hash do token de administrador;
     - chave privada de licença.
  5. Deploy só com aprovação.
- **Teste:**
  - `npm run e2e:sales` apontando para o endereço publicado (ambiente de teste);
  - depois, o teste real de compra da seção 1.
- **Dependências:** domínio.
- **Verificações cadastrais:** e-mail da conta e, no plano pago, cartão.
- **Status:** `pending`.

## 3. Domínio próprio

- **Finalidade:**
  - endereço da página e da área do cliente;
  - remetente de e-mail com SPF/DKIM (sem isso o e-mail de acesso cai no spam).
- **Link oficial:** para `.com.br`, <https://registro.br/>. Também dá para registrar pela própria Cloudflare.
- **Conta:** sim.
- **Custo:** A CONFERIR. É um gasto anual e precisa da aprovação do Luis.
- **Credenciais:** nenhuma no MoneyEngine; o DNS fica na Cloudflare.
- **Configuração:**
  - apontar o DNS para a Cloudflare;
  - registros do provedor de e-mail (seção 4).
- **Teste:**
  - `https://<domínio>/` responde com HTTPS válido;
  - teste de entrega do e-mail com SPF e DKIM aprovados.
- **Verificações cadastrais:** CPF ou CNPJ do titular, no `.com.br`.
- **Status:** `pending`. O nome do domínio é decisão do Luis.

## 4. E-mail transacional (Resend, recomendado)

- **Finalidade:** os 14 modelos de `packages/sales/src/emails.ts` saem do outbox, entre eles:
  - link de acesso;
  - acesso liberado;
  - reembolso;
  - recuperação de carrinho, só com consentimento.

  Hoje tudo fica `prepared` e `sendPrepared()` recusa.
- **Links oficiais:** <https://resend.com/pricing> e <https://resend.com/docs>.
- **Conta:** sim.
- **Plano recomendado:** grátis.
- **Custo:**
  - plano grátis: 3.000 e-mails/mês e 100/dia, até 3 domínios;
  - Pro: US$ 20 com 50 mil.

  FATO (2026-12-13).
- **Credenciais:** `EMAIL_PROVIDER_API_KEY`, chave com permissão só de envio ("sending access") e restrita ao domínio.
- **Configuração:**
  1. Verificar o domínio (registros SPF, DKIM e retorno no DNS).
  2. Implementar o envio real no lugar de `sendPrepared()`, com limite diário abaixo de 100.
  3. Configurar o endereço de descadastro.
- **Teste:**
  1. Enviar o login link para um endereço do Luis.
  2. Conferir a entrega, o remetente e o rodapé com os dados do fornecedor.
  3. Conferir que marketing sem consentimento continua bloqueado.
- **Dependências:** domínio.
- **Verificações cadastrais:** verificação do domínio.
- **Status:** `pending`.

## 5. Meta Business (pixel e API de conversões): só com tráfego pago aprovado

- **Finalidade:** informar compras ao Meta para otimizar anúncios. O evento já é montado por `metaPurchaseEvent()`:
  - sem envio;
  - e-mail só em hash, e só com consentimento;
  - `event_id` igual ao do navegador para não contar duas vezes.
- **Links oficiais:** <https://business.facebook.com/> e <https://developers.facebook.com/docs/marketing-api/conversions-api/>.
- **Conta:** sim, gerenciador de negócios e conta de anúncios.
- **Custo:** a ferramenta é gratuita; o gasto é o anúncio, com teto de `configs/finance-policy.json` aprovado pelo Luis.
- **Credenciais:** `META_PIXEL_ID` e `META_CAPI_ACCESS_TOKEN` (token de usuário do sistema, só para o pixel).
- **Permissões mínimas:** o token só envia eventos do pixel. Leitura de anúncios vem depois, separada (`META_ADS_ACCESS_TOKEN`, só leitura).
- **Configuração:**
  1. Criar o pixel.
  2. Colocar na página o banner de consentimento.
  3. Carregar o pixel do navegador só depois do aceite.
  4. Enviar os eventos pelo servidor com o mesmo `event_id`.
- **Teste:**
  - "Testar eventos" no gerenciador;
  - compra de teste aparece uma vez só, sem dado pessoal em claro.
- **Verificações cadastrais:**
  - verificação do negócio;
  - verificação do domínio;
  - possível checagem de identidade do administrador.
- **Status:** `pending`. Não é necessário para lançar a Calda sem anúncio.

## 6. Não agora

- **Analytics externo (PostHog):**
  - plano grátis com 1 milhão de eventos/mês, FATO (2026-12-13), <https://posthog.com/pricing>;
  - o tracking primário do próprio servidor (sem cookie) já mede visita, clique, checkout, compra e reembolso;
  - só vale com volume que justifique.
- **Supabase:**
  - grátis com 500 MB e 50 mil usuários ativos/mês, pausa após 1 semana sem uso, 2 projetos; Pro US$ 25/mês. FATO (2026-12-13), <https://supabase.com/pricing>;
  - o SQLite (ou D1, na opção A) atende o volume inicial; migrar só quando houver motivo medido.
- **Google Ads, TikTok Ads e n8n:** fora do primeiro lançamento.

## Regras que continuam valendo

- Credencial só no `.env` local ou no gerenciador de senhas: nunca no Git, no cofre ou no chat.
- Integração só vira `connected` em `registry.ts` depois do teste com evidência (resultado anotado no `CHECKPOINT.md`).
- Criar conta, gastar, publicar e enviar mensagem a cliente: sempre com aprovação explícita do Luis.
