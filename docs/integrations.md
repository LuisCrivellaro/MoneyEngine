# Integrações

Fonte da verdade: `INTEGRATIONS` em `packages/integrations/src/registry.ts` (`npm run me -- integrations status [--probe]`). Espelho operacional no cofre: `14 - Operations/Integracoes`.

| Integração                       | Estado                                                   | Variáveis (nomes)                                                      | Contrato                               |
| -------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------- |
| Obsidian (MoneyEngine Brain)     | conectada                                                | `MONEYENGINE_BRAIN_PATH`                                               | `packages/memory`                      |
| GitHub                           | parcial (repo privado; CI definido, ainda não executado) | —                                                                      | git + gh                               |
| OpenBot                          | parcial (adaptador pronto; app fechado no teste)         | `OPENBOT_CLI_PATH`                                                     | `AgentExecutor`                        |
| Hotmart                          | pendente                                                 | `HOTMART_CLIENT_ID`, `HOTMART_CLIENT_SECRET`, `HOTMART_WEBHOOK_HOTTOK` | `CheckoutProvider`, `DeliveryProvider` |
| Supabase/Postgres                | pendente                                                 | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`       | `docs/data-model.md`                   |
| Cloudflare                       | pendente                                                 | `CLOUDFLARE_API_TOKEN`                                                 | `docs/commerce.md`                     |
| n8n                              | pendente (opcional)                                      | `N8N_BASE_URL`                                                         | CLI/HTTP                               |
| Meta Ads, Google Ads, TikTok Ads | pendentes                                                | `*_ACCESS_TOKEN`, `GOOGLE_ADS_DEVELOPER_TOKEN`                         | `AdsReader`, `AdsWriter`               |
| Analytics                        | pendente                                                 | —                                                                      | `docs/commerce.md`                     |
| E-mail                           | pendente                                                 | `EMAIL_PROVIDER_API_KEY`                                               | `EmailSender`                          |
| Redes sociais                    | pendente                                                 | —                                                                      | a definir                              |

## OpenBot

Interface real verificada no CLI instalado (`resources/cli/openbot-cli.mjs` dentro da pasta do app):

- `list [--json]`, `run <agente> <tarefa|-> [--wait] [--timeout 30m] [--id <chave>] [--json]`, `status <agente> <deliveryId>`.
- Códigos de saída: 0 concluído, 1 falhou/recusou, 2 uso incorreto, 3 aguarda uma pessoa, 4 tempo esgotado (o trabalho continua), 5 OpenBot inacessível ou agente não encontrado.
- Só agentes com "Local scripts" ligado aparecem.

`OpenBotExecutor` envia a tarefa por stdin (não aparece na lista de processos), usa `--id` para idempotência e mapeia os códigos para `done | failed | needs_person | timed_out | unreachable`. Teste com CLI simulado que imita essa interface: aprovado. Teste com o app real: o OpenBot estava fechado (código 5).

Os agentes que já existem no OpenBot desta máquina pertencem a outros projetos e não são usados.

## Regras para conectar qualquer integração

1. Aprovação do Luis (cria conta? custa? publica?).
2. Credencial só no `.env` local / gerenciador de senhas.
3. Adaptador implementando o contrato, com testes que não chamam o serviço real.
4. Teste em ambiente de teste/sandbox quando houver.
5. Atualizar `INTEGRATIONS`, este documento e a nota no cofre.
