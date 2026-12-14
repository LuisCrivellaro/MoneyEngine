# Integrações externas: guia técnico (Etapa 09)

Configuração pelo Luis (contas, credenciais, ordem): [SETUP_INTEGRATIONS.md](../SETUP_INTEGRATIONS.md). Este documento explica o código.

## Peças

| Peça | Arquivo | O que faz |
|---|---|---|
| Catálogo | `packages/integrations/src/registry.ts` | 17 integrações com finalidade, necessidade, variáveis, permissões, dependências, documentação, forma de teste e reconexão. `deriveConnection` calcula os 8 status. |
| Cliente HTTP | `packages/integrations/src/http.ts` | tempo limite; até 3 novas tentativas só em falha transitória e só quando repetir é seguro; Retry-After (teto 30 s); controle de taxa local; disjuntor; `redact` em URL, log e erro. |
| Adaptadores | `packages/integrations/src/adapters/` | Resend (envio com Idempotency-Key); Hotmart API (OAuth com renovação, sandbox, histórico paginado); Meta (pixel, API de Conversões, insights); GA4 (Measurement Protocol e validação). |
| Teste de conexão | `packages/integrations/src/probes.ts` | `runProbe(id)`: chamada real ao provedor com as credenciais do ambiente. Sem credencial, não chama nada. |
| Ativação e trava | `packages/integrations/src/settings.ts` + `configs/integrations.json` | tudo desligado por padrão; `BlockedAdsWriter` e `blockFinancial` recusam gasto, saldo, reembolso e cupom. |
| Central (vendas) | `packages/sales/src/integrations.ts` | registro de testes (`integration_checks`); envio do outbox (`email_sends`); fila de conversões (`conversion_jobs`); alertas; notificação operacional. |
| Conversões | `packages/sales/src/conversions.ts` | enfileira GA4/Meta dentro da transação do pedido. |
| Tela | `packages/sales/src/admin.ts` (`/admin/integracoes`) | um cartão por integração com os 11 campos pedidos e o botão "Testar conexão". |
| CLI | `packages/cli/src/integrations.ts` | `me integrations status, check, env-example, send-emails, conversions, sync-hotmart, meta-insights, alerts`. |

## Status (regra única)

`deriveConnection(info, variáveis presentes, último teste)`:

1. Nenhuma variável obrigatória definida: **Não conectado**. Só parte delas: **Configuração pendente**.
2. Integração sem adaptador nesta etapa: no máximo **Configuração pendente**.
3. Variáveis completas e nenhum teste: **Disponível para teste**.
4. O último teste define o resto:
   - **Conectado**: autenticou na conta real;
   - **Validado em ambiente de testes**: sandbox, endereço de teste ou servidor de validação;
   - **Validado em produção**: webhook real no ambiente de produção;
   - **Autenticação expirada**: 401 ou 403;
   - **Erro de conexão**: qualquer outra falha.

Credencial removida derruba o status mesmo com teste antigo positivo. Teste com mais de 7 dias ganha o aviso "teste com mais de 7 dias". O campo `status` do catálogo continua sendo o registro histórico com evidência.

## Resiliência

- **Uma integração não derruba as outras:**
  - o disjuntor é por cliente;
  - a fila de conversões para só a plataforma com problema;
  - a venda nunca espera e-mail nem conversão (os dois são filas).
- **Sem duplicidade:**
  - e-mail: `Idempotency-Key: outbox-<id>` no Resend (validade de 24 h) e `email_sends` por item;
  - conversões: `dedupe_key` único por plataforma, tipo e pedido; no Meta, `event_id` estável;
  - webhook: idempotência da Etapa 08.
- **Novas tentativas:** espera de 2, 4, 8 até 60 minutos; até 5 tentativas; depois o item vira `dead` e gera alerta.
- **Parada imediata:** credencial recusada, configuração inválida, disjuntor aberto ou limite do provedor interrompem a rodada.
- **Renovação de token:** Hotmart renova 5 minutos antes do vencimento e de novo após um 401 (uma vez). O Resend usa chave fixa. Para o Meta, a documentação recomenda token de usuário do sistema.
- **Custo:** limite diário de e-mail (máximo 95, abaixo dos 100/dia do plano grátis); controle de taxa local abaixo do limite de cada provedor; nenhuma chamada sem credencial.
- **Disponibilidade:** `GET /saude` responde `{ ok, environment, at }` e `me integrations check cloudflare` consulta o endereço público.
- **Alertas:** credencial recusada, último teste com falha, integração ativada sem teste positivo, e-mails ou conversões descartados e webhooks com falha aberta. Eles aparecem no Dashboard, na central e em `me integrations alerts`. Com `--notify` e `ops-alerts` ativado, há no máximo um e-mail por dia por conjunto de alertas.

## Segurança

- Credenciais só em variáveis de ambiente. A central e a CLI mostram **nomes** (definida ou ausente), nunca valores (teste automatizado).
- Webhook da Hotmart:
  - hottok em tempo constante;
  - em produção, o token local do simulador não vale;
  - o primeiro evento com o hottok real vira evidência na central (no máximo 1 registro por hora).
- Logs e detalhes de teste passam por `redact`:
  - valores das credenciais;
  - `Bearer`/`Basic`;
  - `access_token=`, `api_secret=`, `client_secret=`;
  - chaves conhecidas e e-mails.
- O teste de conexão no painel exige sessão de administrador, CSRF, mesma origem e limite de 10 por minuto.
- Dados pessoais nas plataformas:
  - GA4 recebe `client_id` derivado do pedido;
  - Meta só recebe com consentimento, e-mail em hash;
  - o corpo da conversão é apagado depois do envio.
- Operações financeiras: bloqueadas no código, independentemente de credencial ou aprovação.

## Testes

- `packages/integrations/test/connectors.test.ts` (21): servidor HTTP local que imita as respostas documentadas. Cobre:
  - retry, Retry-After, disjuntor, tempo esgotado, controle de taxa, 401 e redact;
  - os 8 status;
  - ativação e bloqueio financeiro;
  - os 4 adaptadores;
  - `runProbe` com e sem credencial.
- `packages/sales/test/integrations.test.ts` (12):
  - outbox: desligado, lista de teste, idempotência, limite, falhas e marketing;
  - conversões: enfileiramento, consentimento, trabalhador e Meta aguardando;
  - alertas e notificação;
  - servidor: `/saude`, hottok real e tela sem valores.
- E2E de vendas: o módulo Integrações entrou na verificação de acessibilidade (axe em 22 telas).

## Fonte da verdade

Catálogo: `INTEGRATIONS` em `packages/integrations/src/registry.ts` (`npm run me -- integrations status`). Espelho operacional no cofre: `14 - Operations/Integracoes`. A tabela de estados da Etapa 04 foi substituída pela central (Command Center > Integrações).

## OpenBot

Interface real verificada no CLI instalado (`resources/cli/openbot-cli.mjs` dentro da pasta do app):

- `list [--json]`, `run <agente> <tarefa|-> [--wait] [--timeout 30m] [--id <chave>] [--json]`, `status <agente> <deliveryId>`.
- Códigos de saída: 0 concluído, 1 falhou/recusou, 2 uso incorreto, 3 aguarda uma pessoa, 4 tempo esgotado (o trabalho continua), 5 OpenBot inacessível ou agente não encontrado.
- Só agentes com "Local scripts" ligado aparecem.

`OpenBotExecutor` envia a tarefa por stdin (não aparece na lista de processos), usa `--id` para idempotência e mapeia os códigos para `done | failed | needs_person | timed_out | unreachable`. Teste com CLI simulado que imita essa interface: aprovado. Teste com o app real: o OpenBot estava fechado (código 5).

Os agentes que já existem no OpenBot desta máquina pertencem a outros projetos e não são usados.

## Regras para conectar qualquer integração

1. Aprovação do Luis (cria conta? custa? publica?).
2. Credencial só no `.env` local ou no gerenciador de senhas.
3. Adaptador implementando o contrato, com testes que não chamam o serviço real (servidor local que imita a resposta documentada).
4. Teste em sandbox ou ambiente de teste quando houver (`me integrations check <id>`).
5. Ativação em `configs/integrations.json` só pelo Luis.
6. Atualizar o catálogo, este documento, SETUP_INTEGRATIONS.md e a nota no cofre.
