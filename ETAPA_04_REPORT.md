# Etapa 04: equipar a equipe com skills, MCPs e ferramentas

Data: 2026-12-13. Executor: Claude Code (Opus 5.5) neste repositório. Nada foi commitado, publicado, comprado ou contratado. Nenhuma conta foi criada.

## Resumo

| Item | Resultado |
|---|---|
| Skills próprias novas | 11 (`moneyengine-research`, `-creative-studio`, `-paid-traffic`, `-unit-economics`, `-support`, `-organic`, `-quality-audit`, `-orchestration`, `-product-stack`, `-design-system`, `-offer-copy`), mais as 3 da Etapa 03 |
| Skills de terceiros | 32 copiadas com commit fixo, licença e `SOURCE.md` (Anthropic, Vercel, Supabase, Cloudflare, ui-ux-pro-max, marketingskills). Linhas de parceiros pagos removidas |
| MCPs | 2 no `.mcp.json` com teste real: Playwright (`@playwright/mcp@0.0.87`, Edge isolado) e Context7 (HTTP) |
| Comandos novos | `me research`, `me browse`, `me creative`, `me audit`, `me tools`, `me finance unit/ads/utm` |
| Dependências novas | `playwright-core@1.66.0` e `axe-core@4.14.1` (devDependencies exatas, sem scripts de instalação, `npm audit` = 0). Semgrep 1.189.0 via `uvx` (sem instalar global) |
| Catálogo | `configs/tools.json`: 55 ferramentas (20 gratuitas e funcionais, 2 gratuitas com limitações, 20 dependem de conta, API ou pagamento, 4 pendentes, 9 rejeitadas) com custo, licença, ambientes e evidência |
| Cofre (MoneyEngine Brain) | 6 notas geradas: Biblioteca de Ferramentas, Matriz de Capacidades, Fontes de Pesquisa, Biblioteca de Formatos, Metodologias de Copy, Referências de Design |
| Agentes | 12 com skill de papel, biblioteca sob demanda (ferramenta `Skill`) e MCP só onde precisa |
| Testes | `npm run check`: 129/129, lint, tipos e build. 12 testes práticos com os agentes reais (subagentes do Claude Code) |

## Auditoria inicial (antes de instalar)

- O estado da Etapa 03 conferia: 12 agentes, cofre acessível, fila vazia, `doctor` ok.
- O CHECKPOINT dizia "nada commitado das Etapas 02 e 03", mas o commit `82a1be4` existe. Corrigido.
- OpenBot 0.72, lido só do diretório do programa (nunca `AppData\Roaming`, onde ficam tokens):
  - O provedor ChatGPT/Codex lê só `.agents/skills`; o Claude lê `.claude/skills`.
  - MCP só se liga pela interface do app (catálogo ou "custom MCP"); o app não lê `.mcp.json`.
  - O catálogo de plugins tem Context7 e um plugin do Obsidian.
- Na máquina já havia Edge, FFmpeg 9.0.2, Python 3.12, uv, gh logado e voz pt-BR do Windows. Faltavam ImageMagick, Semgrep, Gitleaks, Docker e Chrome.

## O que cada agente recebeu

Ver [docs/skills-mcp-matrix.md](docs/skills-mcp-matrix.md) (skills e MCP por agente) e `npm run me -- tools matrix` (pronto × pendente).

## Integração com o OpenBot

- `me openbot setup` agora copia para o workspace de cada agente as skills comuns, a de papel e as da biblioteca, nas pastas `.claude/skills` **e** `.agents/skills`. Assim funciona com ChatGPT (escolha atual do Luis) e com Claude. Na geração deste relatório foram 213 arquivos em `data/openbot/`.
- `CRIAR-AGENTES.md` ganhou:
  - coluna de modelo ChatGPT;
  - "Local scripts" sempre ligado;
  - proibição de Ultra e Max;
  - seção de MCPs: Context7 pelo catálogo; Playwright como STDIO `npx -y @playwright/mcp@0.0.87 --browser msedge --headless --isolated`, liberado só para os 6 agentes que navegam.
- **Não verificado no OpenBot real:** o app estava fechado no fim da etapa e `openbot install --apply` exige autorização. As skills foram geradas e copiadas, mas o uso delas por um agente do OpenBot não foi comprovado.
- **Rejeitado:** o plugin Obsidian do catálogo, porque escreveria no cofre sem o lock, a escrita atômica e a guarda de segredos do `me brain`.

## Testes práticos dos 12 agentes

Executados como subagentes reais do Claude Code (definições geradas de `agents/<id>/`, com a guarda de ferramentas ativa). O executor `me run --executor claude-code` não rodou porque falta `CLAUDE_CLI_PATH` no `.env`, e o OpenBot estava fechado. Nada foi gravado no cofre nem na fila durante os testes.

| Agente | Dados | Resultado | Achado |
|---|---|---|---|
| Orchestrator | real (matriz) | plano de delegação a partir de `tools matrix` | a matriz não mostrava os tipos de tarefa de cada agente (resolvido em 2026-12-13, Etapa 05) |
| Offer Hunter | real | 3 oportunidades com fonte e nota de 0 a 30 (HN, App Store, Gumroad via busca) | Gumroad renderiza via JS e o WebFetch não lê preço; a guarda bloqueia pipe (correto) |
| Market Researcher | real | preços de 4 concorrentes, 2 dores trianguladas, CAC máximo hipotético; recomendação "pesquisar mais" | o feed de avaliações da Apple é intermitente (Organizze trouxe 50, Mobills veio vazio) |
| Product Developer | real | `audit deps` 0, `audit code` 0; resumo de RLS do Supabase com fonte | **4 defeitos no meu código**, corrigidos (ver abaixo) |
| Designer | simulado (produto de teste) | paleta e fontes OFL; criativo; hero com **0 violações** de acessibilidade (23 regras ok) | escopo de escrita sem pasta de rascunho → `data/creative` liberado |
| Copywriter | simulado | proposta, headlines, objeções, bump/upsell hipotéticos, checklist de conformidade (no relatório do agente) | a guarda bloqueou a escrita fora de `products/` (correto; o teste pedia outra pasta) |
| Creative Producer | simulado | 4 PNG (2 ângulos com hipótese), narração de 21 s, MP4 1080x1920 de 21 s + SRT | mesma barreira de escrita, resolvida com `data/creative` |
| Traffic Manager | simulado | CAC máximo R$ 26,73 conferido à mão; A = manter, B = cortar; Bid Cap explicado corretamente | `finance ads` dizia "observar" para B com gasto de 11× o CAC máximo → regra corrigida; UTM com `---` → corrigido |
| Organic Growth | real | 8 dúvidas reais com fonte (Quora, Microsoft Q&A, Comunidade Google); calendário de 2 semanas | Reddit bloqueado para a busca; calendário vai para o cofre (escrita no repositório fora do escopo, correto) |
| Customer Success | simulado | 6/6 categorias, 5/6 escalonamentos | o "erro" era meu: o cenário não dizia a compatibilidade, e o agente escalou corretamente. Gabarito separado em `scenarios.expected.json` |
| Financial Analyst | simulado | conferiu `finance unit` à mão, centavo a centavo; equilíbrio em 3 cenários; "viável, condicionado"; política em rascunho bloqueia gasto | os exemplos de `max-cac` nas skills omitiam custos variáveis e superestimavam o CAC → corrigido |
| Auditor | real | aprovado com ressalvas | Semgrep não pegava injeção de comando → regra local; rótulo de formato no criativo; 5 ajustes de conformidade na biblioteca de copy, todos aplicados |

### Defeitos encontrados pelos agentes e corrigidos

1. `me creative video`: legenda `.srt` gravada por cima do vídeo quando `--out` não terminava em `.mp4`. Agora exige `.mp4`.
2. `--images "a.png,"`: o item vazio virava a raiz do repositório. Agora itens vazios são descartados e o arquivo precisa existir.
3. **SSRF:** uma URL vinda de conteúdo externo podia levar o navegador a `localhost`, à rede interna ou a `169.254.169.254`. `assertHttpUrl` agora bloqueia esses endereços.
4. Junção ou link simbólico dentro do repositório apontando para fora passava em `insideRoot`. Agora o caminho real é comparado.
5. `readAdSet`: corta quando o CPA passa do máximo e o gasto passa de 3 CACs máximos, mesmo com amostra pequena.
6. `withUtm`: hífens repetidos colapsados.
7. Semgrep: `p/nodejsscan` e a regra local `configs/semgrep/moneyengine.yml` (injeção via `child_process`). No controle positivo foram 9 achados, incluindo as 2 injeções; em `packages/`, 0 achados depois de revisar 3 falsos positivos marcados com `nosemgrep` e justificativa.

Cada correção tem teste.

## Redundâncias eliminadas

- `playwright-cli`: skill e CLI removidas; repetiam o MCP Playwright e o `me browse`.
- ESLint e Vitest: não instalados (o projeto já usa biome e `node:test`).
- ImageMagick e Pillow: dispensados (Playwright gera o PNG; FFmpeg monta o vídeo).
- MCP só para 6 agentes; os outros usam comandos `me`, que gastam menos contexto.

## Segurança

- Nenhum script de terceiros executado sem leitura. Os pacotes npm foram conferidos com `npm view` (sem `postinstall`).
- MCP Playwright com `--isolated` (perfil temporário) e sem login.
- `me browse` não baixa arquivos, para em captcha e bloqueia endereço interno.
- Saídas restritas ao repositório.
- Semgrep com `--metrics off`.
- Context7 recebe só o nome da biblioteca e a pergunta.
- Teste de vazamento de segredos estendido às skills de terceiros: 21 alertas, todos falsos positivos revisados um a um. A exceção é exata por arquivo e trecho (`configs/secret-scan-allowlist.json`), sem desligar a guarda.
- Guarda dos agentes comprovada nos testes: bloqueou pipe, `cd`, encadeamento e escrita fora do escopo. Nenhum agente tentou contornar.
- Permissão alterada: só `data/creative` (ignorada pelo git) foi acrescentada ao escopo de escrita de Designer e Creative Producer.

## O que ficou pendente (e por quê)

| Pendência | Motivo | Quem decide |
|---|---|---|
| Criar os agentes faltantes no OpenBot, `openbot install --apply`, ligar os MCPs no app | escreve nos workspaces do OpenBot e mexe na configuração do app | Luis |
| `CLAUDE_CLI_PATH` no `.env` | arquivo de segredos, fora do meu acesso | Luis |
| GitHub MCP, Firecrawl, APIs de Meta, TikTok, Product Hunt, Reddit e Trends | exigem conta ou chave | Luis |
| ElevenLabs, geração de imagem/vídeo por IA, Semrush etc. | pagos | Luis |
| Gitleaks (instalação global via winget), Lighthouse como comando, Dependabot (só após push) | instalação global ou push | Luis |
| Remotion | gratuito até 3 pessoas, mas sem necessidade concreta agora | depois |
| `microkit.design` | domínio inexistente; aguardando a URL certa | Luis |
| Evidências em `data/evidence/` e `data/creative/` | ficam locais (pasta ignorada pelo git) | — |

## Arquivos

- **Novos:**
  - `packages/toolkit/` (browser, sources, creative, audit, catalog + testes)
  - `packages/cli/src/tools.ts`
  - `packages/finance/src/metrics.ts` + teste
  - `configs/tools.json`, `configs/vendored-skills.json`, `configs/secret-scan-allowlist.json`, `configs/semgrep/moneyengine.yml`
  - `.mcp.json`
  - `assets/creative-templates/oferta-simples.html`
  - `docs/library/` (2 notas)
  - `agents/customer-success/scenarios*.json`
  - 11 skills próprias e 32 de terceiros em `.claude/skills/`
  - este relatório
- **Alterados:**
  - os 12 `agents/<id>/agent.json` e os `.claude/agents/*.md` gerados
  - `packages/core/src/{agents,agent-files}.ts`, `packages/integrations/src/{openbot-setup,claude-code}.ts`, `packages/memory/src/vault.ts` (`writeGeneratedNote`), `packages/shared/src/fs-safe.ts` (comentários), `packages/cli/src/main.ts`, `packages/finance/src/index.ts`
  - `biome.json`, `package.json` (0.4.0), `package-lock.json`, testes existentes
  - docs: `docs/openbot.md`, `docs/skills-mcp-matrix.md`, `README.md`, `CLAUDE.md`, `AGENTS.md`, `ROADMAP.md`, `CHECKPOINT.md`, `DECISIONS.md`, `CHANGELOG.md`
- **Cofre:** 6 notas geradas e o checkpoint da sessão.
