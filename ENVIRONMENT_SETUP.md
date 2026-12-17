# Instalação reproduzível do MoneyEngine

Vale para qualquer colaborador autorizado, em qualquer computador ou conta do Claude. Nenhuma credencial, banco ou dado de cliente viaja pelo Git.

## 1. Pré-requisitos

| Item | Versão verificada (15/12 na máquina A; 17/12 na máquina B) | Obrigatório |
|---|---|---|
| Node.js | 24.22.1 (A) e 24.15.0 (B) (`engines: >=24`) | sim |
| npm | o que acompanha o Node 24 | sim |
| Git | qualquer recente | sim |
| Microsoft Edge ou Chromium | Edge estável (ou `MONEYENGINE_BROWSER_PATH`) | para e2e, criativos e auditoria a11y |
| FFmpeg | 9.0.2 | para vídeos e verificação de mídia |
| uv/uvx | atual | para Semgrep (`me audit code`) |
| GitHub CLI (`gh`) | ausente (A); 2.103.3 autenticado (B) | opcional: o Git convencional atende clone, commit e push |
| Claude Code CLI | 2.1.314 sem login (A); 2.1.347 com login (B) | para `me run --executor claude-code`; exige login do titular e `CLAUDE_CLI_PATH` no `.env` quando o executável não está em `~/.local/bin` (no app desktop do Windows ele fica em `%APPDATA%\Claude\claude-code\<versão>\...\claude.exe`) |
| OpenBot | não instalado (A); instalado com 12 agentes, 9 com nome fora do padrão (B) | opcional, ver [docs/openbot.md](docs/openbot.md); precisa estar aberto para executar |

## 2. Clonar e instalar

```bash
git clone https://github.com/LuisCrivellaro/MoneyEngine.git
cd MoneyEngine
git switch continuidade/homologacao-calda   # quando publicada
npm ci
npm run setup
```

Quebras de linha: o `.gitattributes` força LF em todos os arquivos de texto. Sem ele, o Git para Windows (`core.autocrlf=true`) converte para CRLF no checkout e o `npm run lint` falha (281 erros num clone limpo em 17/12/2026). Se você clonou antes desse arquivo existir, o mais seguro é fazer um clone novo.

`npm run setup` executa, em ordem:

1. `brain:install` — cria `data/MoneyEngine Brain` (ignorado pelo Git) a partir de `resources/brain`, dos 19 modelos gerados por código e dos 12 perfis derivados de `agents/`. Só instala em pasta nova; nunca sobrescreve.
2. `brain:validate` — confere regras, modelos, perfis, contexto e checkpoint.
3. `me agents sync --check` — confirma que `.claude/agents/` está em dia com `agents/`.
4. `me doctor --strict` — ambiente, banco SQLite e configuração.

Se você já tem um cofre Obsidian do MoneyEngine, defina `MONEYENGINE_BRAIN_PATH` no `.env` local **antes** do setup. O cofre externo tem precedência e não é alterado; instalação, exportação e restauração automáticas ficam desativadas para ele.

## 3. Credenciais

Copie `.env.example` para `.env` e preencha só o que for usar. O `.env`, `data/`, bancos `*.sqlite`/`*.db`, pacotes `*.me-brain.json`, `.obsidian/` e certificados são ignorados. Configuração pessoal do Claude Code vai em `.claude/settings.local.json` (ignorado). Nunca cole credenciais em chat, issue ou nota do cofre.

Claude Code: o titular executa `claude auth login` no próprio terminal. `npm run me -- integrations check claude-code` informa apenas instalado, com ou sem login; a invocação real só é comprovada quando uma tarefa da fila é concluída pelo executor.

## 4. Levar a memória para outro computador

Memória operacional única: a cópia em `data/MoneyEngine Brain` (ou o cofre externo configurado). A base versionada em `resources/brain` serve apenas para instalação.

```bash
npm run brain:export                                    # base + notas da base sem alteração
npm run brain:export -- --include "13 - Collective Memory/Aprendizados/Nota.md"
```

- Notas novas só saem com `--include` explícito.
- Notas da base editadas localmente (ex.: CHECKPOINT) também exigem `--include`, como sinal de revisão.
- O pacote é recusado se tiver e-mail, CPF, cartão, telefone, caminho pessoal, chave, token, imagem embutida ou HTML ativo; se regras, modelos ou perfis divergirem da revisão; ou se passar de 512 KiB por nota, 1000 notas ou 8 MiB.
- O arquivo é `data/transfers/brain-<hash>.me-brain.json`; o nome confere o conteúdo.

No destino, numa pasta de dados **nova**:

```bash
npm run brain:restore -- --file "caminho/brain-<hash>.me-brain.json"
```

Para testar sem tocar na instalação normal, defina só no processo de teste `MONEYENGINE_DATA_DIR=<pasta nova>` e `MONEYENGINE_SKIP_DOTENV=1`. Junções, atalhos e vínculos físicos são recusados. Não copie `data/` inteiro nem `.env` entre contas.

## 5. Verificar

```bash
npm run me -- status
npm run me -- brain recall "Calda"
npm run check
ME_E2E_TEMP=1 npm run e2e:calda
ME_E2E_TEMP=1 npm run e2e:sales
```

No Windows (PowerShell), use `npm.cmd` e defina `$env:ME_E2E_TEMP='1'` antes do e2e. O Windows pode pedir permissão para criar a junção temporária e abrir o Edge.

## 6. Executar a fila

```bash
npm run me -- run --executor claude-code --agent financial-analyst --run <runId> --limit 1
```

Use `--run` para executar só as tarefas de uma rodada de workflow; sem ele, qualquer tarefa pronta do agente entra (em 17/12 uma tarefa antiga da Etapa 05 entrou assim). Tetos de custo em `configs/operation.json` → `execution`.

## 7. O que não se transfere

Bancos de fila, vendas, ledger e marketing (`data/*.sqlite`), logs, credenciais, sessões do Claude Code e do OpenBot, e a configuração do OpenBot gerada em `data/openbot` (regere com `npm run me -- openbot setup`).
