# MoneyEngine: relatório da Etapa 02 (fundação e arquitetura)

Data: 2026-12-13. Executor: Claude Code. Repositório local `MoneyEngine` (branch `main`). **Nada desta etapa foi commitado ou enviado ao GitHub.**

## 1. Estrutura criada

```
MoneyEngine/
├── README.md  CLAUDE.md  AGENTS.md  ARCHITECTURE.md  DECISIONS.md  SECURITY.md
├── ROADMAP.md  CHECKPOINT.md  CHANGELOG.md  ETAPA_02_REPORT.md
├── package.json  package-lock.json  tsconfig.json  tsconfig.build.json  biome.json  .env.example  .gitignore
├── .claude/        settings.json (sem caminhos pessoais), skills/moneyengine-brain/SKILL.md
├── .github/workflows/ci.yml
├── configs/operation.json
├── agents/<12 ids>/agent.json  + README.md
├── workflows/<10 ids>/workflow.json
├── packages/
│   ├── shared/        src (errors, validate, redact, fs-safe, ids, config, logger) + test
│   ├── memory/        src (frontmatter, note-types, vault) + test (fixture, worker de concorrência)
│   ├── core/          src (types, agents, queue, runner, workflows) + test
│   ├── finance/       src (ledger, ledger-store, budget) + test
│   ├── integrations/  src (contracts, registry, openbot) + test (CLI OpenBot simulado)
│   └── cli/           src (main, support) + test
├── products/_template/  product.json, README.md, src/, sales-page/, delivery/, docs/
├── apps/command-center/README.md   (planejada, sem código de propósito)
├── docs/   task-protocol, memory-integration, data-model, finance, commerce, integrations, product-factory
└── tests/structure.test.ts
```

Locais e ignorados: `.env`, `.claude/settings.local.json`, `data/`, `logs/`, `node_modules/`, `dist/`.

A árvore de referência não foi copiada: sem apps vazias, sem agentes duplicados (definição única em JSON), sem configs repetidas.

## 2. Arquitetura implementada

Pacote único Node.js/TypeScript com módulos internos e dependências em camadas (`shared` ← `memory`/`finance`/`core` ← `integrations` ← `cli`). Dados separados por dono: Git (código e configuração), MoneyEngine Brain (conhecimento operacional), banco SQLite local (tarefas, aprovações, eventos, ledger), com migração planejada para Postgres/Supabase. Detalhes em `ARCHITECTURE.md`; 13 decisões justificadas em `DECISIONS.md`.

## 3. Tecnologias selecionadas

| Tecnologia | Situação | Justificativa |
|---|---|---|
| Node.js 24 + TypeScript 7 (estrito) | em uso | Node roda TypeScript direto; nada para compilar em desenvolvimento |
| `node:sqlite` | em uso | fila e ledger transacionais sem servidor e sem conta |
| `node:test` | em uso | test runner embutido |
| Biome 2.6 | em uso | lint e formatação numa ferramenta |
| Obsidian (MoneyEngine Brain) | em uso | memória operacional legível por pessoas e agentes |
| Claude Code | em uso | hook, skill e permissões do projeto |
| GitHub + Actions | parcial | repositório existe; CI definido, ainda não executado |
| OpenBot | parcial | adaptador da CLI real pronto; app estava fechado |
| Hotmart, Supabase/Postgres, Cloudflare, n8n, Meta/Google/TikTok Ads, e-mail | planejados | contratos e documentação; nenhuma conta criada |
| Next.js, React, Tailwind, shadcn/ui | adiados | entram com a primeira interface real |
| Python | não usado | sem necessidade atual |

Dependências instaladas: só de desenvolvimento (`typescript`, `@types/node`, `@biomejs/biome`). Nenhuma dependência de produção. Nada pago.

## 4. Arquivos criados e alterados

- **Alterados (versionados):** `README.md` (reescrito), `CLAUDE.md` (princípios, sem caminho pessoal), `.gitignore`, `.claude/settings.json` (caminhos pessoais removidos; hook via `$CLAUDE_PROJECT_DIR`), `.claude/skills/moneyengine-brain/SKILL.md` (usa a CLI).
- **Novos:** 94 entradas no `git status`, listadas na seção 1.
- **Locais:** `.env` (caminhos desta máquina, sem segredos) e `.claude/settings.local.json` (pastas liberadas, bloqueio de escrita no AI Brain, leitura do cofre). A configuração efetiva do Claude Code ficou igual ou mais restritiva que antes.
- **No cofre MoneyEngine Brain:** `.brain/me-brain.mjs` (lock + escrita atômica; cópia anterior guardada fora do cofre), `ROADMAP.md`, `MASTER_CONTEXT.md`, `CHECKPOINT.md`, notas novas: decisão "Arquitetura da fundacao (Etapa 02)", aprendizado "Biome 2 formata Markdown e quebra frontmatter", erro "Comando dentro do cofre mudou a pasta de trabalho".

## 5. Integração com o Obsidian

Camada `packages/memory` com: ler, buscar com filtros, `recall` (decisões, aprendizados, erros, experimentos, estratégias vencedoras e fracassadas válidos), estado e fase, criar notas pelos templates, atualizar propriedades e seções, registrar checkpoint. Caminho só via `MONEYENGINE_BRAIN_PATH`.

Proteção para vários agentes: lock por nota (recuperado se abandonado), escrita atômica, releitura dentro do lock, hash otimista, nunca sobrescreve, área de escrita por agente, pastas protegidas e bloqueio de segredos. O script do cofre adota o mesmo protocolo; teste com 12 escritas simultâneas (6 de cada lado) na mesma nota terminou sem perda. Detalhes em `docs/memory-integration.md`.

## 6. Agentes definidos

12 definições validadas por código, todas com status `not_configured`: orchestrator, offer-hunter, market-researcher, product-developer, designer, copywriter, creative-producer, traffic-manager, organic-growth, customer-success, financial-analyst, auditor. Cada uma com objetivo, responsabilidades, entradas, saídas, ferramentas, dependências, permissões (tipos de tarefa, delegação, áreas de escrita, concorrência, ações que exigem aprovação), limitações, critérios de conclusão, protocolo de comunicação, regras de memória e KPIs (metas `null` até haver dados). Prompts completos e skills ficaram para a Etapa 03, como pedido.

## 7. Workflows preparados

10 workflows validados (agente e tipo compatíveis, dependências só para etapas anteriores, parâmetros declarados): offer-mining (2 etapas), market-validation (5), product-development (4), funnel-creation (5), creative-production (5), campaign-management (5), organic-growth (4), sales (4), customer-support (3), financial-analysis (4). Etapas de publicar, gastar ou criar conta nascem aguardando aprovação. Nenhum workflow foi executado com agentes reais.

Mecanismos da fila: fila, delegação, execução paralela, dependências, reexecução segura (lease + idempotência), limite de tentativas com espera crescente, recuperação após falhas, logs e histórico, cancelamento em cascata, pausa da operação, aprovação humana, limites anti-loop. Ver `docs/task-protocol.md`.

## 8. Testes executados

| Teste pedido | Como | Resultado |
|---|---|---|
| Instalação de dependências | `npm install` + `npm ls` | **passou** (3 dependências de desenvolvimento) |
| Build | `tsc -p tsconfig.build.json` + execução de `dist/.../main.js --version` | **passou** |
| Lint | `biome check .` | **passou** |
| Verificação de tipos | `tsc --noEmit` | **passou** |
| Testes unitários | `node --test` | **passou: 62 de 62**, 0 falhas, 21 suítes |
| Validação das configurações | testes de `parseLimits`, agentes, workflows; `me doctor --strict` | **passou** |
| Leitura e escrita no Obsidian | testes com cofre temporário + CLI no cofre real (notas e checkpoint desta etapa) | **passou** |
| Recuperação de contexto | `me status`, `brain context`, `brain recall` no cofre real | **passou** |
| Validação de templates | template de produto (`products new`, duplicado e slug reservado recusados) e templates do cofre | **passou** |
| Proteção de arquivos sensíveis | `.gitignore`, `.env.example` sem valores, varredura de segredos e caminhos pessoais em tudo que iria para o GitHub | **passou** |
| Tratamento de falhas | tentativas, falha definitiva, erro não-retentável, tempo limite, bloqueio em cascata | **passou** |
| Recuperação de tarefas | lease vencido devolvido à fila; worker antigo impedido de concluir; fila persiste após reinício | **passou** |
| Integridade da estrutura | `tests/structure.test.ts` | **passou** |
| Concorrência cofre (CLI + script) | 12 escritas simultâneas numa cópia do cofre | **passou** |
| Script do cofre após mudança | `me-brain.mjs validar` | **passou** |
| OpenBot real | `integrations status --probe` | **não executado com sucesso**: OpenBot fechado (código 5). Adaptador testado com CLI simulado: passou |
| CI no GitHub Actions | — | **não executado** (depende de push autorizado) |

## 9. Problemas encontrados

1. Erro de tipo em `vault.ts` (`includes` em tupla constante).
2. Expectativas erradas em dois testes de fila (retorno de `ownerOfTaskType`; título curto).
3. O teste de vazamento acusou segredos falsos escritos em testes e caminhos pessoais em `CLAUDE.md`, `.claude/settings.json` e `SKILL.md`.
4. O agente organic-growth não participava de nenhum workflow.
5. Lint: operador vírgula e atribuição dentro de expressão na CLI e na fila; configuração do Biome desatualizada.
6. Biome 2.6 formatou Markdown e inseriu linha em branco no frontmatter do `SKILL.md`.
7. Link `agente` nas notas usava o id (`[[offer-hunter]]`), que não aponta para o perfil (`Offer Hunter`).
8. `cd` no shell mudou a pasta de trabalho da sessão para dentro do cofre.
9. Import com caminho `C:/` no ESM do Windows exige `file:///`.
10. Verificador do teste de concorrência procurava valores sem aspas (o script grava entre aspas): falso alarme.

## 10. Correções aplicadas

1. Conversão de tipo explícita.
2. Testes corrigidos.
3. Segredos falsos montados em tempo de execução; caminhos pessoais movidos para `.env` e `.claude/settings.local.json`; hook usa `$CLAUDE_PROJECT_DIR`.
4. Workflow `organic-growth` criado.
5. Código reescrito sem esses padrões; `biome migrate`.
6. `.md` excluído do Biome; frontmatter restaurado; aprendizado registrado no cofre.
7. `VaultActor.name`; a CLI usa o nome do agente no link e no histórico do checkpoint; notas corrigidas.
8. Caminhos absolutos; erro registrado no cofre.
9. Uso de `file:///` no script de teste.
10. Conferido no arquivo: as 12 escritas estavam lá.

## 11. Limitações atuais

- Nenhum agente executa sozinho: não há executor real registrado, então tarefas ficam na fila.
- SQLite local atende uma máquina; várias máquinas exigem Postgres.
- Busca do cofre por palavras (sem semântica); edições manuais no Obsidian não usam lock (o hash otimista detecta e recusa sobrescrever).
- Moedas não são convertidas entre si.
- `node:sqlite` é marcado como experimental pelo Node 24 (funcionou sem aviso na versão instalada).
- Pacote único: se um módulo precisar de deploy próprio, vira workspace.

## 12. Pendências

- Revisão e autorização de commit/push (Luis).
- Escolha do primeiro executor e aprovação da Etapa 03 (Luis).
- Teste do OpenBot com o app aberto.
- Primeira execução do CI após push.
- Cópia do backup do cofre fora do disco (decisão do Luis, vem da Etapa 01).

## 13. Dependências externas

| Dependência | Para quê | Situação |
|---|---|---|
| Conta Hotmart (Luis) | checkout, área de membros | não criada; proibido nesta etapa |
| Conta Supabase | banco oficial | não criada |
| Conta Cloudflare | páginas e webhooks | não criada |
| Contas de anúncios | tráfego | não criadas |
| Provedor de e-mail | transacional e marketing | não escolhido |
| OpenBot aberto com "Local scripts" | executor opcional | depende do Luis |
| Push para o GitHub | rodar CI | depende de autorização |

## 14. Próximos passos recomendados

1. Revisar este relatório, `README.md` e `DECISIONS.md`; autorizar o commit (sugestão: branch própria e PR para a `main`).
2. Decidir o executor: começar por sessões do Claude Code usando a CLI (custo zero adicional) e avaliar o OpenBot depois.
3. Etapa 03: Orchestrator, Offer Hunter e Market Researcher, com subagentes e skills gerados a partir de `agents/<id>/agent.json`, e um agendador simples para `runOnce`.
4. Primeiro ciclo real `offer-mining` → `market-validation`, com decisão registrada no cofre.

## 15. Status real do projeto

- **Pronto e testado:** memória com escrita concorrente segura, fila com aprovação humana e proteções anti-loop, runner, workflows, modelo financeiro, contratos de integração, adaptador OpenBot (com CLI simulado), template de produto, CLI, proteções de segurança e documentação.
- **Definido, não executado:** 12 agentes, 10 workflows, CI.
- **Pendente:** todas as integrações comerciais, páginas de vendas, checkout, entrega, área de membros, tráfego, central web.
- **Operação comercial:** não iniciada. Zero agentes ativos, zero ofertas mineradas, zero produtos, zero vendas, zero gasto.

Observação sobre o AI Brain pessoal: nenhum comando desta sessão escreveu nele. A comparação com o retrato inicial mostrou só arquivos de estado do app Obsidian (`.obsidian/graph.json`, `.obsidian/workspace.json`) e um canvas vazio que passou de 0 para 2 bytes, todos gravados entre 01:13 e 01:14. Hipótese: o cofre foi aberto no Obsidian nesse horário.
