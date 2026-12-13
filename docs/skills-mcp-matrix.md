# Matriz de skills, MCPs e ferramentas por agente

Situação em 2026-12-13 (Etapa 04). A fonte da verdade não é este arquivo:

| O quê | Fonte | Como ver |
|---|---|---|
| Catálogo de ferramentas (55), com situação, custo, licença, ambientes e evidência de teste | `configs/tools.json` | `npm run me -- tools list [--agent ID]`, `tools show <id>` |
| Matriz de capacidades (o que cada agente pode usar já e o que está pendente) | gerada do catálogo | `npm run me -- tools matrix`; nota "Matriz de Capacidades" no cofre (`tools publish`) |
| Skills e MCPs de cada agente | `agents/<id>/agent.json` (`skills`, `skillLibrary`, `runtime.mcpServers`) | `npm run me -- agents show <id>` |
| Origem e licença das skills de terceiros | `configs/vendored-skills.json` + `SOURCE.md` em cada skill | — |

Regra: ferramenta só é `gratuita_funcional` com teste aprovado, data e evidência (`validateCatalog` recusa o contrário).

## Skills e MCPs por agente

Todos pré-carregam `moneyengine-brain` e `moneyengine-tasks`. A skill de papel também é pré-carregada; a biblioteca é sob demanda (ferramenta `Skill` no Claude Code; pasta de skills no OpenBot).

| Agente | Skill de papel | Biblioteca sob demanda | MCP |
|---|---|---|---|
| Auditor | `moneyengine-quality-audit` | security-audit, web-design-guidelines, seo-audit, moneyengine-compliance | playwright, context7 |
| Copywriter | `moneyengine-offer-copy` | copywriting, copy-editing, cro, marketing-psychology, offers, emails, ab-testing, product-marketing, moneyengine-compliance | - |
| Creative Producer | `moneyengine-creative-studio` | ad-creative, social, frontend-design, moneyengine-compliance | playwright |
| Customer Success | `moneyengine-support` | onboarding, churn-prevention, emails, customer-research | - |
| Designer | `moneyengine-design-system` | frontend-design, web-design-guidelines, ui-ux-pro-max, cro, moneyengine-compliance | playwright, context7 |
| Financial Analyst | `moneyengine-unit-economics` | pricing | - |
| Market Researcher | `moneyengine-research` | customer-research, competitor-profiling, pricing, offers, product-marketing | playwright |
| Offer Hunter | `moneyengine-research` | customer-research, competitor-profiling, offers, pricing | playwright |
| Orchestrator | `moneyengine-orchestration` | moneyengine-compliance | - |
| Organic Growth | `moneyengine-organic` | seo-audit, ai-seo, schema, content-strategy, social, launch, lead-magnets, emails, moneyengine-creative-studio | - |
| Product Developer | `moneyengine-product-stack` | react-best-practices, composition-patterns, supabase-postgres-best-practices, frontend-design, security-audit, moneyengine-compliance | playwright, context7 |
| Traffic Manager | `moneyengine-paid-traffic` | ads, ad-creative, conversion-tracking, analytics, attribution, ab-testing | - |

MCP só para quem navega ou consulta documentação. Quem não tem MCP usa os comandos `me` (mais baratos em contexto).

## Comandos locais da Etapa 04

| Comando | Para quê | Dependência |
|---|---|---|
| `me research sources / hn / appstore / reviews` | pesquisa em APIs públicas oficiais, com fonte e data; cache local de 24h com a data da coleta original (`--fresh` para ignorar) | nenhuma (fetch) |
| `me browse <url>` | ler página pública, capturar tela; para em captcha | playwright-core + Edge |
| `me creative formats / render / narrate / video` | criativos sem rosto: HTML → PNG, voz pt-BR, vídeo com legendas | Edge, FFmpeg, voz do Windows |
| `me audit a11y / deps / code` | acessibilidade (axe-core), dependências (npm audit), Semgrep sem telemetria | axe-core, uvx |
| `me finance unit / ads / utm` | lucro por venda, leitura de mídia, UTM padronizada | nenhuma |
| `me tools list / show / matrix / publish` | catálogo e matriz; publica as bibliotecas no cofre | nenhuma |

## Antes de instalar algo novo

1. Procurar no catálogo (`me tools list`) e no cofre (`me brain recall`) se já existe ou foi rejeitado.
2. Verificar licença, scripts de instalação (`npm view <pkg> scripts`), permissões, telemetria, custo e para onde envia dados.
3. Versão fixa (devDependency `--save-exact`, `@x.y.z` no MCP, commit fixo para skills).
4. Teste real com evidência em `data/evidence/`; só então `gratuita_funcional` no `configs/tools.json`.
5. `npm run me -- tools publish` e registro da decisão no cofre.
