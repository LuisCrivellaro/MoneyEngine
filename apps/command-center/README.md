# Command Center (web)

**Desde a Etapa 08 existe uma versão web**, servida pelo servidor de vendas em `/admin/` (código em `packages/sales/src/admin.ts`). Esta pasta não tem código: o painel mora no pacote de vendas porque lê o mesmo banco transacional e usa as mesmas regras de sessão. A CLI (`npm run me -- …`) continua sendo o canal principal para aprovar, pausar e decidir.

Ambiente atual: **TESTE**, no seu computador (`127.0.0.1`). Nenhum número vem de venda real.

## Como abrir

```bash
npm run me -- sales serve          # http://127.0.0.1:4180/admin/
npm run me -- sales admin-token    # token de entrada (aparece uma vez; o anterior deixa de valer)
```

## Módulos (12)

| Módulo | Caminho | O que mostra ou faz |
|---|---|---|
| Dashboard | `/admin/` | Produtos publicados, vendas com acesso ativo, receita bruta, taxas e reembolsos, custos, lucro operacional |
| Produtos | `/admin/produtos` | Catálogo, ofertas, preços, funil, bloqueios para publicar |
| Vendas | `/admin/vendas` | Pedidos e eventos recebidos (duplicados e fora de ordem marcados) |
| Clientes | `/admin/clientes` | Clientes (e-mail mascarado na lista), acessos, liberação manual com motivo |
| Marketing | `/admin/marketing` | Funil por evento próprio, UTMs, carrinhos |
| E-mails | `/admin/emails` | Outbox: preparados e bloqueados por falta de consentimento (envio desligado) |
| Atendimento | `/admin/atendimento` | Tickets, escalonamentos, notas |
| Entregas e falhas | `/admin/entregas` | Entregas, falhas e botão de reprocessar |
| Financeiro | `/admin/financeiro` | Bruta, taxas, reembolsos, chargebacks, líquida, valores em garantia |
| Agentes | `/admin/agentes` | Fila, execuções e custo de IA do dia (lidos da fila do MoneyEngine) |
| Configurações | `/admin/configuracoes` | Integrações (todas `pending`), ambiente, política financeira |
| Auditoria | `/admin/auditoria` | Quem fez o quê: liberações, reprocessamentos, entradas no painel |

Ações que mudam dados (liberar acesso, reprocessar, nota de atendimento, sair) usam POST com token CSRF. Liberações, reprocessamentos, downloads e entradas no painel (inclusive as que falharam) ficam no log de auditoria. Aprovar gastos, publicar ou mexer em dinheiro **não** existe no painel: continua só na CLI, pelo canal humano (`requireHuman`).

## Segurança

Sessão em cookie `HttpOnly` e `SameSite=Strict`, token guardado só em hash, comparação em tempo constante, limite de tentativas de entrada, CSRF em todo POST, conferência de origem. Detalhes em [docs/sales.md](../../docs/sales.md#segurança).

## Integrações (Etapa 09)

O módulo **Integrações** mostra cada integração com finalidade, status (os 8 da Etapa 09), autenticação, última sincronização, último teste, variáveis exigidas (só o nome e se está definida), permissões, dependências, erros, como testar e como reconectar. O botão "Testar conexão" faz a chamada real ao provedor e registra o resultado; nada aparece como conectado sem esse registro. Alertas e filas (e-mails e conversões) ficam no topo.

## Antes de pôr na internet

HTTPS obrigatório, hospedagem decidida pelo Luis, token novo gerado no servidor e, se houver mais de uma pessoa usando, contas individuais em vez de token único.
