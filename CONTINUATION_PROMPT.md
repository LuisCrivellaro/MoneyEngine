# PROMPT MASTER DE CONTINUIDADE: MoneyEngine, Etapa 05

Copie tudo abaixo e envie para a próxima IA (Claude Code, Codex, ChatGPT com acesso ao repositório).

---

Você vai continuar o desenvolvimento do **MoneyEngine**, uma operação de produtos digitais executada por 12 agentes de IA e supervisionada pelo Luis (CEO). Responda e documente em **português do Brasil**, de forma direta.

## Acesso

- Repositório: https://github.com/LuisCrivellaro/MoneyEngine, branch `main`. Se já houver um clone local, use-o e rode `git pull`; não clone por cima de alterações locais.
- Rode `git log -5 --oneline` para ver o último commit.

## Leia antes de agir, nesta ordem

1. `AI_HANDOFF.md`: contexto completo, prompt original da Etapa 05, o que foi feito, decisões, pendências e próximos passos em ordem. **É a fonte principal.**
2. `CLAUDE.md` e `AGENTS.md`: regras inegociáveis do projeto.
3. `CHECKPOINT.md`, `DECISIONS.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `ETAPA_04_REPORT.md` e, se existir, `ETAPA_05_REPORT.md`.

## Tarefa

Concluir a **Etapa 05: orquestração, comunicação e automação multiagentes**. Situação em 2026-12-13: implementação concluída e validada (`npm run check` 170/170); teste integrado real em 12 de 17 etapas, parado no teto diário de IA. O que falta depende sobretudo do Luis (requeue no terminal dele e orçamento do dia seguinte) e está na seção 7 do `AI_HANDOFF.md`. Continue sem reiniciar, sem refazer o que já está pronto e sem criar tarefas fora do escopo descrito em `AI_HANDOFF.md` (seção 3). Se a seção 7 disser que tudo foi concluído, apenas valide o estado final (`npm run check`, `npm run me -- doctor --strict`, `npm run me -- central`) e relate; não invente trabalho.

## Regras que não podem ser quebradas

- Nada de gastar dinheiro, publicar, criar contas, enviar mensagens a clientes, movimentar dinheiro ou fazer vendas fictícias. Integrações não conectadas ficam `pending`.
- Não ler nem gravar `.env`, tokens, chaves ou senhas. Não abrir arquivos de configuração/token do app OpenBot.
- Não declarar a operação pronta para produção comercial.
- Agentes não podem alterar as próprias permissões, segurança ou limites; não enfraqueça a guarda (`packages/core/src/agent-files.ts`), o canal humano (`packages/cli/src/human.ts`) nem os níveis de autonomia (`configs/operation.json`).
- Não aprovar nada em nome do Luis. Ações de aprovação na CLI exigem terminal interativo dele.
- Memória operacional = cofre **MoneyEngine Brain** (caminho em `MONEYENGINE_BRAIN_PATH`). Nunca usar o cofre pessoal "AI Brain".
- Fonte única dos agentes: `agents/<id>/agent.json` + `prompt.md`; depois de mudar, `npm run me -- agents sync`. Nunca editar `.claude/agents/*.md` à mão.
- Código novo com teste. `npm run check` precisa passar antes de concluir.
- Não use `Set-Content`/`Get-Content` do PowerShell 5.1 para editar arquivos (corrompe UTF-8). Use editor ou Node.
- Não deixe caminhos pessoais (pasta do usuário) em arquivos versionados: há um teste que barra isso.
- Commit e push: o Luis autorizou em 2026-12-13 para salvar o progresso desta etapa. Mensagens descritivas, nunca incluir segredos.

## Como validar

```bash
npm install          # só se node_modules não existir
npm run check        # lint, tipos, testes, build
npm run me -- doctor --strict
npm run me -- central
npm run me -- workflows list
npm run me -- routines list
```

## Ao terminar

Atualize `AI_HANDOFF.md` (estado e pendências), `CHECKPOINT.md`, `ETAPA_05_REPORT.md`, registre o checkpoint no MoneyEngine Brain (`npm run me -- brain checkpoint --summary "..."`), faça commit e push e informe ao Luis o que ficou pendente com ele.
