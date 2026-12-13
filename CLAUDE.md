# MoneyEngine: instruções do projeto

Operação de produtos digitais executada por agentes de IA. Visão geral no [README.md](README.md).

## Memória do projeto: MoneyEngine Brain
- Cofre Obsidian exclusivo: `C:\Users\Pichau\MoneyEngine Brain` (já liberado em `.claude/settings.json`).
- **Neste projeto, a memória operacional é o MoneyEngine Brain, não o AI Brain.** Não registrar checkpoints, decisões ou aprendizados do MoneyEngine no cofre pessoal "AI Brain" e não importar nada de lá (decisão do Luis em 2026-12-13). Isso vale acima da instrução global de registrar no AI Brain.
- O hook de início de sessão deste projeto mostra o estado do cofre (`me-brain.mjs status`).
- Para usar o cofre, siga a skill `moneyengine-brain` (`.claude/skills/moneyengine-brain/SKILL.md`).

## Regras
- Gasto, publicação, criação de contas, mensagens a clientes e movimentação de dinheiro: só com aprovação explícita do Luis.
- Nunca commitar ou gravar no cofre senhas, tokens ou chaves. Segredos ficam em `.env` local (ignorado pelo Git) ou no gerenciador de senhas.
- Commit e push só com autorização.
- Português do Brasil.
