## Retomada de 15/12/2026 · conexão real pendente

O estado histórico abaixo é da outra instalação. Nesta cópia o diagnóstico das 17 integrações retornou 15 não conectadas, GitHub disponível para teste e social com configuração pendente. O conector GitHub confirmou a main em b860809. Não houve publicação ou envio. [Guia de configuração](SETUP_INTEGRATIONS.md) e [parecer](PRODUCTION_READINESS.md).

| Plataforma | Ação do titular e acesso mínimo | Validação seguinte |
|---|---|---|
| [Hotmart](https://app.hotmart.com/) | Confirmar se o formato da Calda é elegível antes do cadastro. O próprio titular faz identificação, dados fiscais e bancários, define fornecedor, garantia, suporte e oferta privada. | Associar identificador e checkout. Usar o [webhook de compra](https://developers.hotmart.com/docs/es/2.0.0/webhook/purchase-webhook/) e [autenticação por cabeçalho](https://developers.hotmart.com/docs/pt-BR/tutorials/use-webhook-for-subscriptions/). Evento suportado deve ser processado antes de contar como evidência. |
| [Cloudflare](https://dash.cloudflare.com/) | Definir domínio de homologação e autorizar apenas a zona ou projeto escolhido. | Validar DNS, certificado, rollback e endpoint persistente. Hospedar somente arquivos estáticos não executa o servidor Node com SQLite. |
| [Resend](https://resend.com/domains) | Autorizar domínio e remetente de teste, selecionar destinatário próprio. | Verificar SPF, DKIM, DMARC e entrega de um e-mail solicitado. Nada enviado. |
| [Meta](https://business.facebook.com/) | Identificar conta empresarial e conjunto de dados. Somente leitura de métricas quando autorizada. | Validar consentimento, eventos de teste e deduplicação. Nenhuma campanha criada na plataforma. |
| [OpenBot e Claude Code](docs/openbot.md) | Conferir executáveis e identidades próprias antes de ligar os 12 papéis. | openbot status, teste de trabalho sem gasto, revisão de permissões e retomada da fila. |

Sem projeto Supabase definido. Manter SQLite local até decidir hospedagem. Não há motivo demonstrado para n8n, WhatsApp ou coleta adicional. Custos e limites do guia anterior são referências históricas. Tarifas atuais da conta, enquadramento do software, limites e saldos dependem de confirmação. O teste local não usa saldo. Nunca enviar credenciais pelo chat. Não existe provisão de serviço em produção nesta retomada.

# ETAPA 09: Conexão de contas e integrações externas (relatório)

Data: 2026-12-13 a 2026-12-14. Prompt original: [docs/prompts/ETAPA_09_PROMPT.md](docs/prompts/ETAPA_09_PROMPT.md). Decisão de arquitetura: D-042. Guia do Luis: [SETUP_INTEGRATIONS.md](SETUP_INTEGRATIONS.md). Guia técnico: [docs/integrations.md](docs/integrations.md).

## 1. Conclusão técnica × conexão operacional

| | Situação |
|---|---|
| **Conclusão técnica** | **~90%**. Mapeamento, infraestrutura, central, segurança, testes e documentação estão prontos. Os 10% restantes: adaptadores de Google Ads e TikTok Ads (futuros), adaptação do banco para a hospedagem escolhida e o banner de consentimento antes de qualquer pixel no navegador. Os três dependem de decisões do Luis. |
| **Conexão operacional real** | **Cofre (MoneyEngine Brain) e GitHub**, testados agora com resultado registrado. Nenhuma integração externa de venda, e-mail, rastreamento ou anúncio está conectada: não existe conta nem credencial. A central mostra isso como "Não conectado". |

**A operação continua sem poder vender.** Faltam, na ordem: hospedagem e domínio, conta Hotmart, webhook, Resend e o teste real de compra (SETUP_INTEGRATIONS.md).

## 2. Estado encontrado (análise inicial)

- **Etapa 08:**
  - vendas completas em ambiente de teste: página, checkout de teste, webhook Hotmart com hottok, pedidos idempotentes, entrega, área do cliente, 14 e-mails preparados no outbox, carrinho com consentimento, tracking sem cookie e Command Center com 12 módulos;
  - envio de e-mail desligado; nenhuma conta.
- **Integrações existentes:**
  - contratos em `packages/integrations/src/contracts.ts`;
  - catálogo com 15 entradas, quase todas `pending`;
  - executores OpenBot e Claude Code;
  - Obsidian conectado.
- **Produto:** Calda (b01), funcional e não validada comercialmente. Modelo: venda pela Hotmart com entrega própria (D-041).
- **Hospedagem:** adiada pelo Luis ("Decido depois", 2026-12-13).

## 3. Integrações mapeadas (17)

| Integração | Categoria | Necessidade | Implementação | Status hoje |
|---|---|---|---|---|
| Hotmart webhook | vendas | obrigatória | Etapa 08 + evidência automática do hottok real | Não conectado |
| Hotmart API | vendas | opcional | **nova**: OAuth com renovação, sandbox, histórico paginado, conciliação | Não conectado |
| Hospedagem/domínio | infraestrutura | obrigatória | **novo**: `/saude` e monitor do endereço público | Não conectado (decisão adiada) |
| E-mail (Resend) | comunicação | obrigatória | **novo**: envio real pelo outbox, idempotente e com limite diário | Não conectado |
| GA4 (Measurement Protocol) | rastreamento | opcional | **novo**: fila de compras e reembolsos sem dado pessoal | Não conectado |
| Meta Pixel / CAPI | rastreamento | opcional | **novo**: só com consentimento, e-mail em hash | Não conectado |
| Meta Ads (leitura) | anúncios | futura | **novo**: conta e insights diários | Não conectado |
| Google Ads, TikTok Ads | anúncios | futura | contrato `AdsReader`; gasto bloqueado | Não conectado |
| WhatsApp | comunicação | futura | sem adaptador (não se aplica agora) | Não conectado |
| Obsidian | IA/automação | obrigatória | já existia | **Conectado** (teste em 2026-12-14) |
| GitHub | infraestrutura | obrigatória | teste `git ls-remote` | **Conectado** (teste em 2026-12-14) |
| OpenBot | IA/automação | opcional | já existia | Erro de conexão (app fechado) |
| Claude Code | IA/automação | obrigatória | já existia | Não conectado (`CLAUDE_CLI_PATH` ausente no `.env`) |
| Supabase, n8n, redes sociais | futuras | futura | sem adaptador | Não conectado / Configuração pendente |

## 4. Central de integrações

- **Onde está:** Command Center > **Integrações** (13º módulo) e `npm run me -- integrations status`.
- **O que cada cartão mostra:**
  - nome e finalidade;
  - status (os 8 pedidos) e autenticação;
  - última sincronização e último teste;
  - uso em fluxo real;
  - variáveis exigidas: só o nome e se está definida;
  - permissões e dependências;
  - erros;
  - como testar e como reconectar;
  - botão "Testar conexão".
- **Regra do status:**
  - sai das variáveis presentes e do **último teste real registrado** (`integration_checks`);
  - sem teste, no máximo "Disponível para teste";
  - credencial removida derruba o status.
- **Captura:** `docs/etapa08/e2e/08-integracoes.png` (gerada pelo E2E).

## 5. Automação e resiliência

| Pedido | Implementação |
|---|---|
| Renovação de token | Hotmart: 5 min antes de vencer e de novo após um 401 |
| Tratamento de erro | `IntegrationError` com tipo: config, auth, rate_limited, timeout, network, server, client, circuit_open, blocked |
| Retry com limite seguro | até 3; só GET, chave de idempotência ou chamada marcada como segura; filas com espera de 2 a 60 min e até 5 tentativas |
| Rate limit | local por integração (Resend 5/s, Hotmart 200/min, Meta 60/min); respeita `Retry-After` (até 30 s) |
| Filas | `email_sends` e `conversion_jobs` no banco de vendas |
| Webhook autenticado | hottok em tempo constante; em produção, só o token real |
| Logs | `onLog` com `redact`; auditoria de testes e alertas |
| Alertas | Dashboard, central, `me integrations alerts [--notify]` (1 e-mail por dia por conjunto) |
| Sem duplicidade | `Idempotency-Key` no Resend; `dedupe_key` único nas conversões; `event_id` estável no Meta; idempotência do webhook |
| Disponibilidade | `GET /saude`; `me integrations check cloudflare` |
| Recuperação | itens com nova tentativa; `dead` vira alerta; disjuntor volta sozinho após 5 min |
| Custo | limite diário de e-mail (até 95, abaixo do plano grátis); nenhuma chamada sem credencial |
| Bloqueio financeiro | `blockFinancial` e `BlockedAdsWriter`: gasto, saldo, campanha, reembolso e cupom pela API são recusados no código |
| Falha isolada | disjuntor por integração; a venda não espera e-mail nem conversão |

## 6. Segurança

- Credenciais só em variáveis de ambiente.
  - A tela e a CLI mostram nomes, nunca valores; isso tem teste.
  - Nenhuma credencial foi criada, lida ou gravada.
- `redact` mascara:
  - valores de credencial;
  - Bearer e Basic;
  - `access_token=`, `api_secret=`, `client_secret=`;
  - chaves `re_` e `EAA`;
  - e-mails.
- Teste de conexão pelo painel: sessão, CSRF, mesma origem e 10 por minuto.
- Dados pessoais:
  - GA4 sem dado pessoal;
  - Meta só com consentimento e hash;
  - corpo da conversão apagado depois do envio;
  - a Hotmart API não guarda nome nem e-mail do comprador.
- Permissões mínimas por integração estão na central e no SETUP_INTEGRATIONS.md.
- **`.env.example` não foi atualizado:** as regras de permissão do Claude Code neste projeto proíbem ler `.env.*`, e não contornei a regra. A lista de nomes sai de `npm run me -- integrations env-example`, para o Luis copiar.

## 7. Testes (PASS, FAIL, SKIP)

| Área | Resultado | Evidência |
|---|---|---|
| Build, lint, typecheck | PASS | `npm run check`: biome, tsc e build |
| Suíte completa | PASS | 345/345 (eram 312) |
| Cliente HTTP: retry, Retry-After, disjuntor, tempo, taxa, redact | PASS | `connectors.test.ts` |
| Autenticação Hotmart (token, cache, renovação após 401) | PASS (servidor local) | `connectors.test.ts` |
| Comunicação com APIs (Resend, Meta, GA4, Hotmart) | PASS (servidor local que imita a resposta documentada) | `connectors.test.ts` |
| Webhook com hottok real, token errado, produção sem token local | PASS | `integrations.test.ts` |
| Checkout de teste, pagamento simulado, entrega | PASS | E2E de vendas 20/20 (passos 4 a 8) |
| Registro de conversões (fila, consentimento, sem duplicar, reembolso) | PASS | `integrations.test.ts` |
| Envio de e-mail (desligado, lista de teste, idempotência, limite, marketing) | PASS | `integrations.test.ts` |
| Tratamento de falhas (nova tentativa, parada por credencial, descarte, alerta) | PASS | `integrations.test.ts` |
| Duplicidade | PASS | webhook repetido; `dedupe_key`; outbox não reenviado |
| Segurança da central (valor nunca aparece, CSRF) | PASS | `integrations.test.ts` |
| Acessibilidade da central | PASS | axe em 22 telas no E2E |
| Teste real: Obsidian, GitHub | PASS | `me integrations check --all` em 2026-12-14 |
| Teste real: OpenBot | FAIL | app fechado (comportamento esperado; não abri o app) |
| Teste real: Hotmart API, Resend, GA4, Meta Pixel, Meta Ads, hospedagem | SKIP | sem conta e sem credencial (depende do Luis) |
| Teste real: Claude Code | SKIP | `CLAUDE_CLI_PATH` ausente no `.env` |
| Webhook real da Hotmart, compra real, reembolso real | SKIP | depende de conta, hospedagem e decisão do Luis |

## 8. O que depende do Luis (na ordem)

Detalhes, links, custos e testes em [SETUP_INTEGRATIONS.md](SETUP_INTEGRATIONS.md).

1. **OBRIGATÓRIA:** decidir hospedagem e domínio.
2. **OBRIGATÓRIA:** conta de produtor na Hotmart e cadastro da Calda.
3. **OBRIGATÓRIA:** webhook com hottok.
4. **OBRIGATÓRIA:** Resend com domínio verificado e ligar o envio.
5. **OBRIGATÓRIA:** teste real de compra e reembolso.
6. **OPCIONAL:** credencial da Hotmart API (sandbox primeiro).
7. **OPCIONAL:** GA4.
8. **OPCIONAL:** alerta por e-mail.
9. **FUTURA:** Meta Pixel/CAPI, leitura de anúncios (Meta, Google, TikTok), WhatsApp, Supabase.
10. Também: copiar a saída de `me integrations env-example` para o `.env.example`; definir `CLAUDE_CLI_PATH` se quiser o executor Claude Code.

## 9. Custos

- **Obrigatório:**
  - domínio, A CONFERIR;
  - taxa por venda da Hotmart (9,9% + R$ 2,49, premissa da Etapa 06).
- **R$ 0 no plano grátis** (FATO, 2026-12-13):
  - Resend: 3.000 e-mails/mês, 100/dia;
  - Cloudflare Workers + D1;
  - GA4 padrão.
- **Opcional ou futuro:**
  - Resend Pro, US$ 20/mês;
  - Workers pago, US$ 5/mês;
  - Supabase Pro, US$ 25/mês;
  - WhatsApp por conversa (A CONFERIR);
  - anúncios, só com política financeira aprovada.

Nada foi contratado nem gasto nesta etapa.

## 10. Proibições respeitadas

- Nenhum anúncio, gasto, saldo, conta criada, cobrança real, publicação ou lançamento.
- Nenhuma mudança no modelo de negócio, nenhuma funcionalidade removida.
- A Etapa 10 não foi iniciada.
- O id antigo `analytics` do catálogo virou `ga4`, com a mesma finalidade e mais detalhe. A opção `--probe` de `integrations status` foi trocada pelo comando `integrations check`.

## 11. Pendências técnicas

- Adaptar o acesso ao banco para a hospedagem escolhida (D1 é assíncrono) e o deploy, depois da decisão do Luis.
- Banner de consentimento e pixel do navegador, antes de ligar o Meta Pixel.
- Origem do consentimento de marketing (pendente desde a Etapa 08).
- Adaptadores de Google Ads e TikTok Ads, quando houver tráfego pago aprovado.
- Rotinas automáticas para `send-emails`, `conversions` e `alerts --notify` (`configs/routines.json`, ligadas só pelo Luis).
- Reauditoria independente das correções da Etapa 08 e da central nova.

## 12. GitHub

Commits na branch `main` com push confirmado (ver seção final do AI_HANDOFF.md). Nenhum segredo, `.env` ou banco de vendas foi versionado: a varredura de segredos roda no `npm run check`.

## 13. Preparação para a Etapa 10

O sistema está pronto **tecnicamente** para avançar. **Operacionalmente**, ele depende das ações obrigatórias 1 a 5 da seção 8. A Etapa 10 não foi iniciada e espera a ordem do Luis.
