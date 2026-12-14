# Sistema de vendas (Etapa 08)

**Situação: funciona só em ambiente de TESTE, no seu computador.** Nenhuma conta criada, nada publicado, nenhum e-mail enviado, nenhuma cobrança. Produção depende das integrações de [SETUP_INTEGRATIONS.md](../SETUP_INTEGRATIONS.md) conectadas e aprovadas pelo Luis (código pronto na Etapa 09, [docs/integrations.md](integrations.md)). Código em `packages/sales`; CLI em `packages/cli/src/sales.ts`; decisões em [DECISIONS.md](../DECISIONS.md) (D-041).

## Como rodar

```bash
npm run me -- sales check                 # valida catálogo, páginas e bloqueios para publicar
npm run me -- sales serve                 # servidor em http://127.0.0.1:4180 (só nesta máquina)
npm run me -- sales admin-token           # gera o token do Command Center (o anterior deixa de valer)
npm run me -- sales simulate APPROVED --product b01-confeitaria --email voce@teste.local
npm run e2e:sales                         # 20 cenários no navegador + acessibilidade (axe)
```

Endereços com o servidor ligado: vitrine `/`, página de vendas `/p/<produto>`, área do cliente `/conta`, Command Center `/admin/`.

## Como as peças se ligam

```
Página de vendas ─► Checkout (teste: simulado; produção: Hotmart com off/src/sck)
                          │ webhook com X-HOTMART-HOTTOK
                          ▼
              Validação (token em tempo constante, parser estrito)
                          ▼
     Motor de pedidos (uma transação): cliente, pedido, acesso, entrega na fila,
     lançamentos financeiros imutáveis, e-mails preparados, evento de tracking
                          ▼
   Entregas (licença assinada, arquivo, link)  ·  Área do cliente  ·  Command Center
```

| Módulo | Arquivo | O que faz |
|---|---|---|
| Catálogo | `catalog.ts` | Marcas (`configs/brands.json`) e produtos (`products/<slug>/commerce.json`): ofertas, preços por moeda, garantia, funil. Order bump começa desmarcado. |
| Funis | `funnels.ts` | 11 modelos (direto, demonstração, VSL, quiz, freemium, compra única, assinatura, licença empresarial, pacote, oficina gravada, serviço de implantação) e recomendação pelo tipo de produto. |
| Páginas | `pages.ts`, `assets/` | Página de vendas a partir de `products/<slug>/sales/page.json`. Campos sem dado real aparecem como `PENDENTE` e bloqueiam a publicação (`sales check`). |
| Webhook | `hotmart-sales.ts`, `server.ts` | Converte o evento da Hotmart em `SaleEvent`. Token errado: 401. Corpo inválido: vira falha registrada, sem efeito. |
| Motor | `engine.ts` | Idempotência por provedor + id do evento; eventos fora de ordem (ver abaixo); acesso só com pagamento confirmado pelo webhook ou liberação administrativa registrada. |
| Entregas | `deliveries.ts` | Fila com tentativas. Falha fica visível no painel e é reprocessável (`me sales reprocess`). Reembolso revoga a licença (lista de revogação que só cresce). |
| E-mails | `emails.ts` | 14 modelos. Tudo fica **preparado** no outbox. O envio real (Resend) existe desde a Etapa 09, mas está desligado em `configs/integrations.json` até o Luis ligar (`me integrations send-emails`). |
| Carrinho | `cart.ts` | Recuperação de carrinho com no máximo 2 mensagens (ver abaixo). |
| Atendimento | `support.ts` | Tickets da área do cliente, categoria automática, escalonamento (reembolso, cobrança, dado pessoal) e contexto do pedido para o Customer Success. |
| Relatórios | `reports.ts` | Receita bruta, taxas, reembolsos, chargebacks, líquida; valores em garantia aparecem como "a receber", não como saldo. Conciliação com a lista de vendas da plataforma. |
| Tracking | `tracking.ts`, `assets/sales.js` | Eventos próprios sem cookie (ver abaixo). |
| Painel | `admin.ts` | Command Center com 12 módulos (ver [apps/command-center/README.md](../apps/command-center/README.md)). |

## Regras de pagamento

- **Duplicado:** o mesmo evento nunca é aplicado duas vezes; o mesmo id com conteúdo diferente vira conflito registrado.
- **Fora de ordem:** reembolso e chargeback são finais. Aprovação atrasada não devolve acesso a pedido reembolsado. Pedido nunca volta para "pendente". Entre os demais, vale o evento mais novo.
- **Página de sucesso não libera nada.** Só o webhook autenticado ou uma liberação manual no painel (registrada no log de auditoria com quem fez e por quê).
- **Lançamentos financeiros são imutáveis** (gatilho no SQLite). Correção é um lançamento novo.
- **Teste e produção não se misturam:** toda linha tem `environment`; relatórios filtram por ele.

## Dados pessoais

| Dado | Onde fica | Por quê |
|---|---|---|
| E-mail do cliente | Banco transacional (`data/sales-teste.sqlite`, fora do Git) | Entregar o produto, link de acesso, suporte. Base legal: execução do contrato. |
| Referência do cliente | `customer_ref` = HMAC-SHA-256 do e-mail com segredo local (`data/keys/sales-secret.bin`) | Consentimento, carrinho e relatórios sem e-mail em claro. Resolve o achado A05 da Etapa 07 (sha256 puro é reversível por dicionário). |
| Visitante da página | Só um id aleatório da visita, em hash | Contar visitas e cliques sem identificar ninguém. |
| Cofre (Obsidian) | **Nada de cliente ou pagamento** | Regra do projeto. O cofre recebe só números agregados e aprendizados. |

Backup (`me sales backup`) grava em `data/backups/` (fora do Git) e contém e-mails: não copiar para o cofre nem para nuvem sem decisão do Luis. Termos e política de privacidade ainda têm campos `PENDENTE` (razão social, CNPJ/CPF, contato do encarregado) e precisam de revisão jurídica antes da publicação.

## Consentimento e descadastro

- Mensagens **transacionais** (compra confirmada, acesso, link de entrada, reembolso, suporte) não dependem de consentimento.
- Mensagens de **marketing** (recuperação de carrinho, oferta complementar, novidade do produto) só são preparadas com consentimento de marketing registrado (`consents`, por `customer_ref`). Sem registro, a mensagem fica `blocked_no_consent`: **sem consentimento, nada sai.**
- Todo e-mail de marketing leva link de descadastro (`/descadastro`, com assinatura HMAC). O link abre uma confirmação; o descadastro só acontece no clique do botão (POST), para que leitores de e-mail que abrem links sozinhos não descadastrem ninguém. Depois disso, o consentimento fica negado e os carrinhos abertos da pessoa são encerrados.
- **Pendente (Etapa 09):** de onde vem o consentimento positivo. Hoje nenhum fluxo público o registra, então, na prática, nenhuma mensagem de marketing é preparada para clientes reais. Opções: caixa de opção desmarcada no checkout da Hotmart (conferir na documentação oficial se o webhook a repassa) ou formulário próprio de cadastro. Decisão do Luis.

## Recuperação de carrinho

- Gatilho: evento de carrinho abandonado da Hotmart (`PURCHASE_OUT_OF_SHOPPING_CART`).
- Sequência: 1 h depois (lembrete com os benefícios) e 24 h depois (uma dúvida comum respondida e a garantia). No máximo 2 mensagens, janela de 7 dias.
- Para sozinha quando a pessoa compra, se descadastra, já é cliente do produto, não tem consentimento ou o prazo acaba. Um carrinho aberto por pessoa e produto: abandonar de novo não gera mensagens novas.
- Sem consentimento de marketing, o carrinho fica só com a referência HMAC e o e-mail **não** é guardado. Sem e-mail no evento, também nada.
- `me sales deliver` processa entregas, pedidos de feedback e carrinhos. Tudo fica no outbox; nada é enviado.

## Tracking e pixel

**Fonte primária: eventos próprios** (`tracking_events`), sem cookie, sem `localStorage` e sem dado pessoal:

| Evento | Origem |
|---|---|
| `page_view`, `cta_click` | Navegador (`assets/sales.js`, via `sendBeacon` para `/t`) |
| `checkout_start` | Servidor |
| `purchase`, `refund`, `chargeback`, `checkout_abandoned` | Webhook |

- UTMs (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`) passam por uma lista de caracteres permitidos e seguem para o checkout como `src` e `sck`, que a Hotmart devolve no webhook. Atribuição por UTM mostra a origem declarada do clique; **não prova** que o anúncio causou a venda.
- **Pixel da Meta e Google Analytics: preparados e desligados.** Não há script de terceiro nas páginas. Quando ligados (Etapa 09, com conta do Luis e aprovação):
  - o pixel no navegador só carrega **depois do consentimento** da pessoa (banner de cookies com recusa tão fácil quanto aceite);
  - a compra vai pela Conversions API a partir do servidor (`metaPurchaseEvent`), com o mesmo `event_id` do pixel para a Meta deduplicar;
  - e-mail só vai em hash SHA-256 e só para quem consentiu com marketing; sem consentimento, sem `user_data`;
  - os campos exatos devem ser conferidos na documentação oficial da Meta quando a conta existir.
- Página de teste tem `noindex, nofollow`.

## Segurança

Resumo do que está no código. Resultado da auditoria em [docs/etapa08/auditoria.json](etapa08/auditoria.json).

- Servidor escuta só em `127.0.0.1`. Produção atrás de HTTPS (cookie `Secure` liga sozinho com `https://`).
- **Command Center:** token aleatório gerado pela CLI (guardado só em hash), comparação em tempo constante, sessão em cookie `HttpOnly` + `SameSite=Strict`, token CSRF em todo POST, limite de tentativas de entrada.
- **Área do cliente:** entrada por link de uso único com prazo (token guardado em hash); abrir o link só mostra o botão "Entrar", e o token é gasto no POST (leitores de e-mail que abrem links não gastam o acesso); a mensagem de resposta é a mesma exista ou não o e-mail (sem enumeração); cada cliente só vê os próprios pedidos e acessos.
- **Webhook:** token em tempo constante, limite de tamanho do corpo, limite de requisições, idempotência.
- **Páginas:** HTML escapado por padrão (`html` em `html.ts`), CSP restritiva, cabeçalhos de segurança, arquivos estáticos só de pastas conhecidas.
- **Logs:** método, caminho, status e tempo. Sem e-mail, token ou corpo de requisição.
- **Robustez:** nenhum erro escapa do handler (cookie malformado ou endereço inválido respondem 4xx); arquivos servidos com `pipeline`; limitador de requisições que nunca zera em bloco.
- **Retenção:** corpo de webhook com falha apagado depois de 30 dias (`me sales deliver` e reprocessamento); texto de ticket sem cartão, CPF, e-mail e telefone antes de chegar aos agentes.
- **Painel em produção** esconde link de entrada e código de ativação no outbox.
- Segredos em `data/keys/` (fora do Git, permissão 600). Nenhuma credencial real existe nesta etapa.

## O que falta para produção

O código de conexão está pronto (Etapa 09). Falta: hospedagem e domínio (decisão do Luis; ver [SETUP_INTEGRATIONS.md](../SETUP_INTEGRATIONS.md) seção 3), conta e produto na Hotmart, token real do webhook, provedor de e-mail com domínio verificado (SPF/DKIM), origem do consentimento de marketing, banner de cookies se o pixel for ligado, termos e privacidade revisados, banco em servidor (o SQLite local não serve para hospedagem sem disco persistente) e backup automático fora desta máquina.
