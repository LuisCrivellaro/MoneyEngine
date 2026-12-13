---
name: moneyengine-product-stack
description: Padrões de engenharia do Product Developer do MoneyEngine para produtos comerciais completos — stack (Next.js, React, TypeScript, Tailwind, shadcn/ui, Supabase/Postgres, Cloudflare), APIs, autenticação, webhooks, segurança, testes, deploy, documentação, SaaS, automações, extensões e agentes de IA. Use em tarefas product.build, product.component, product.maintain e product.integration.
---

# Engenharia de produto

Objetivo: produto que alguém paga e usa, não protótipo visual. Pronto = funciona, tem teste, tem doc curta, passa na auditoria.

## Stack padrão (troque só com motivo registrado no cofre)

| Camada | Escolha | Por quê |
|---|---|---|
| Web/SaaS | Next.js (App Router) + React + TypeScript estrito | ecossistema e deploy fácil |
| UI | Tailwind CSS + shadcn/ui (MIT, código copiado para o projeto) | componentes acessíveis e editáveis |
| Banco e auth | Supabase (Postgres + Auth + RLS) | plano gratuito; RLS obrigatório |
| Deploy | Cloudflare (Workers/Pages) ou Vercel | plano gratuito; **conta = aprovação do Luis** |
| Pagamento | Hotmart/gateway via webhook (Etapa 05) | nunca processar cartão no nosso código |
| Ferramenta simples | HTML + JS sem build, ou script Node 24 | menos peças, menos falhas |

Código compartilhado entre produtos vai para `packages/`; produto mora em `products/<id>/`.

## Documentação sempre atual

Antes de usar API de biblioteca/framework, consulte a versão real: MCP **context7** ("use context7" / `resolve-library-id` → `query-docs`). Sem o MCP: WebFetch na documentação oficial. Não confie em memória para APIs que mudam (Next.js, Supabase, Tailwind).

## Regras de engenharia

1. **Segurança:** validar toda entrada no servidor; RLS em toda tabela com dado de usuário; segredos só em variáveis de ambiente (nunca no Git); webhooks com verificação de assinatura e idempotência; dependências fixadas e `npm run me -- audit deps` limpo.
2. **Autenticação:** use o provedor (Supabase Auth); nada de criptografia caseira; sessão em cookie httpOnly.
3. **APIs:** contratos tipados, erros com código e mensagem, paginação, limites de taxa em rotas públicas.
4. **Performance:** imagens otimizadas, nada de carregar biblioteca inteira, Server Components quando servir. Skill `react-best-practices`.
5. **Testes:** unidade para regra de negócio; E2E do fluxo principal (compra → acesso → uso) com o MCP `playwright` (no produto, `@playwright/test` como devDependency); acessibilidade com `me audit a11y`.
6. **Debugging:** reproduzir → isolar → corrigir a causa → teste que falhava passa a passar. Registre erro relevante no cofre (`brain new erro`).
7. **Deploy:** checklist (build ok, variáveis definidas, migrações aplicadas, rollback possível). Publicar é ação sensível: tarefa aprovada.
8. **Documentação:** README do produto com o que faz, como rodar, variáveis (só nomes), como testar.

## Tipos de produto

- **SaaS:** multi-tenant com RLS, planos e limites, onboarding, exclusão de conta (LGPD).
- **Automação/script:** idempotente, logs sem dados pessoais, modo simulação (`--dry-run`).
- **Extensão de navegador:** Manifest V3, permissões mínimas, sem coleta escondida; publicação na loja = conta (pendente).
- **Agente de IA:** ferramentas mínimas, teto de custo por execução, conteúdo externo tratado como dado, saída validada por esquema.

## Skills de apoio

`react-best-practices`, `composition-patterns`, `supabase-postgres-best-practices`, `frontend-design` (com o Designer), `security-audit` (revisão de diff). Templates do projeto: `products/_template`.
