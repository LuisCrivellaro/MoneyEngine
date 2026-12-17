# Homologação dos 12 agentes e do executor · 17/12/2026

Rodada `run_0mxrt53j0f5081e9d8f1a`, workflow versionado [homologacao-12-2](../../workflows/homologacao-12-2/workflow.json), aberto pelo Orchestrator na **fila real** (`data/moneyengine.db`) com `npm run me -- workflows plan homologacao-12-2 --param produto=b01-confeitaria --by orchestrator`. A fila recusou antes `tasks add` "em nome do Luis" fora de terminal interativo (PERMISSION_DENIED), como esperado.

## Mecanismos de execução (não equivalentes)

| Mecanismo | Usado nesta rodada? | Prova |
|---|---|---|
| Agente nativo do Claude Code invocado pelo executor da fila (`me run --executor claude-code` → `claude -p --agent <id>` com as regras de ferramenta do papel) | **Sim, 13 tarefas** | Uso registrado na fila por tarefa (custo, turnos); `me report --since 2026-12-17` |
| Subagente nativo chamado pela sessão do Claude Code (ferramenta Agent) | Sim, 1 auditoria de código, fora da fila | Ver [auditoria.md](auditoria.md) |
| OpenBot (`me run --executor openbot`) | **Não executou** | App aberto durante a verificação (`openbot status` respondeu) e fechado pela janela às 14h03 (`main_window_closed`, `requested` no log do OpenBot); a tentativa devolveu "OpenBot fechado ou inacessível. Nada foi executado." |
| Codex | Não | Só como provedor dos agentes do OpenBot |
| Workflow executado por script | Não (o ensaio `ensaio.ts` da 12.1 não foi usado) | — |
| Tarefa feita diretamente pelo Claude Code desta sessão | Sim: testes e correção da restauração, medição das mídias com ffprobe, gravação do procedimento do Customer Success, documentos | Diff da sessão |
| Execução simulada | Não | — |

## Ambiente do executor (fato, 17/12/2026)

- Claude Code 2.1.347 instalado no app desktop, **login confirmado** (`auth status`: `loggedIn: true`, método claude.ai, assinatura Pro). Sem chave de API: custo marginal zero; o "custo informado" é a estimativa do próprio Claude Code, usada pelos tetos da fila (US$ 1 por tarefa, US$ 5 por dia).
- `CLAUDE_CLI_PATH` não está no `.env` desta máquina; foi passado só no processo. Ação humana: gravar no `.env`.
- OpenBot instalado (versão não conferida nesta sessão), CLI em `resources/cli/openbot-cli.mjs`; 12 agentes do MoneyEngine existem no app, todos no provedor **Codex** (Codex CLI logado com ChatGPT, sem chave de API). Só 3 têm o nome esperado ("MoneyEngine Auditor", "MoneyEngine Customer Success", "MoneyEngine Product Developer"); os outros 9 foram criados sem o prefixo "MoneyEngine " e não são encontrados por `me openbot status`. `me openbot install --apply` instalou `AGENTS.md` e skills nos 3 encontrados. O mesmo app tem agentes de outro projeto, que não foram tocados.

## Evidência por agente

| # | Agente | Tarefa | Status | Custo informado (US$) | Entrega verificada | Limite encontrado |
|---|---|---|---|---|---|---|
| 1 | Orchestrator | tsk_0mxrt53j2676495d40c67 (plano) | Concluída | 0,26 | Plano com o que se perdeu na troca de máquina, refazer e bloqueios | Citou "OpenBot não instalado" e "sem login": fatos da outra máquina, não desta |
| 2 | Offer Hunter | tsk_0mxrt53jzb742d897612d | Concluída (parcial) | 0,35 | Retriagem B01: 61 → 57 (soma conferida pelo Auditor) | Não conseguiu rodar `me intel score` nem gravar nota; usou o CAC de R$ 32,79 antes de a tabela financeira terminar (M2) |
| 3 | Market Researcher | tsk_0mxrt53jwc3a2c85cb6ea | Concluída (parcial) | 0,50 | 9 fontes datadas (App Store, Hotmart, iFood, Asaas) | Páginas da Hotmart não carregaram preço; nota no cofre criada sem corpo |
| 4 | Financial Analyst | tsk_0mxrt53jla542de16df54 | Concluída | 0,27 | Tabela 4 preços × 2 impostos; conferida por script independente ([financeiro.md](financeiro.md)) | ROAS arredondado ao mais próximo, não para cima (baixo) |
| 5 | Product Developer | tsk_0mxrt53jh5dcf867c52bf | Concluída | 0,77 | Achou a falha da restauração que reativava licença cancelada; rodou os testes (13/13) | — |
| 6 | Designer | tsk_0mxrt53jpbf8a6e1724b7 | Concluída (parcial) | 0,29 | Não há valor errado nas peças; 2 ajustes de texto; exemplo do bolo inexistente | — |
| 7 | Copywriter | tsk_0mxrt53js8f387b185e42 | Concluída | 0,27 | Texto da fórmula com imposto; achou R$ 77,92 × 7.793 centavos | Sem escrita no repositório para o texto proposto |
| 8 | Creative Producer | tsk_0mxrt53k2499848790029 | Concluída (parcial) | 0,34 | Inventário e classificação | **`ffprobe` bloqueado pela guarda do papel**: dimensões não medidas pelo agente (medidas depois pela sessão) |
| 9 | Traffic Manager | tsk_0mxrt53k6297550730600 | Concluída | 0,37 (2 execuções) | CPA máximo, ROAS mínimo e regras de pausa por preço; orçamento R$ 0 | A 2ª execução foi uma tarefa **antiga da Etapa 05** (tsk_0mxliv2w4e603be759004, especificação de campanha desativada, sem gasto) que estava pronta na fila e entrou no lote filtrado só por agente. Corrigido: `me run --run <runId>` |
| 10 | Organic Growth | tsk_0mxrt53kab9a20f960ae7 | Concluída | 0,33 | Experimento de 21 dias sem mídia e roteiro de 10 perguntas | Nota no cofre só com metadados |
| 11 | Customer Success | tsk_0mxrt53jd0bf356cc233f | Concluída | 0,04 | Procedimento de troca de celular (10 respostas, 8 decisões) gravado em `products/b01-confeitaria/suporte/troca-de-celular.md` | Sem escrita no repositório |
| 12 | Auditor | tsk_0mxrt53ke64a646ab4923 | Concluída (parcial) | 0,82 | 0 crítico, 0 alto, 4 médios, 5 baixos; 4 recálculos manuais conferem | Teto de US$ 1 por tarefa impediu auditar 2 das 10 entregas |
| 13 | Orchestrator | tsk_0mxrt53kiab3f52938a5d (consolidação) | ver [ETAPA_12_2_REPORT.md](../../ETAPA_12_2_REPORT.md) | — | — | — |

## Capacidades reais × catálogo

O catálogo (`configs/tools.json`) diz o que existe na máquina; a guarda de cada papel decide o que o agente consegue usar. Diferenças comprovadas nesta rodada:

| Capacidade | Catálogo | Na prática, pelo agente |
|---|---|---|
| FFmpeg/ffprobe | gratuita e funcional | Bloqueado para o Creative Producer |
| Gravar corpo de nota no cofre (`brain new --body-stdin`) | existe desde 79f7fc8 | Market Researcher, Organic Growth e Auditor criaram notas só com metadados |
| `me intel score` | gratuita e funcional | Offer Hunter não conseguiu rodar |
| Escrita no repositório | só papéis com `Edit` | Customer Success e Copywriter entregam texto no resultado; alguém com escrita precisa aplicar |
| WebSearch/WebFetch | gratuita e funcional | Funcionou para o Market Researcher (9 fontes) |
| `me finance` | gratuita e funcional | Funcionou (Financial Analyst, Traffic Manager) |
| GitHub CLI | pendente (depende da máquina) | Nesta máquina: gh 2.103.3 instalado e autenticado; Git atende sem ele |
