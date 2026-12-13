# Matriz de skills, MCPs e ferramentas por agente

Situação em 2026-12-13 (Etapa 03). **Nada foi instalado nesta etapa** além das três skills do projeto. A instalação em massa é da Etapa 04 e cada item pago exige aprovação do Luis.

Legenda de situação: **ok** = disponível e usado; **catálogo** = existe no catálogo de plugins do OpenBot, não instalado; **conta** = exige conta ou credencial (Etapa 05+); **pago** = tem custo.

## Comum a todos

| Item | Tipo | Situação |
|---|---|---|
| `moneyengine-brain` | skill do projeto | ok |
| `moneyengine-tasks` | skill do projeto | ok |
| `moneyengine-compliance` | skill do projeto | ok (agentes que escrevem, publicam, desenvolvem ou auditam) |
| CLI `me` (fila, cofre, finanças, relatório) | ferramenta local | ok |
| Read, Grep, Glob | Claude Code | ok |

## Por agente

| Agente | Já tem | Falta | Alternativa gratuita | Dependências | Prioridade (Etapa 04) |
|---|---|---|---|---|---|
| Orchestrator | CLI `me`, relatório | painel web, notificação ao Luis | `me report --save` no cofre; rotina do OpenBot | OpenBot aberto | alta: rotina diária no OpenBot |
| Offer Hunter | WebSearch, WebFetch | busca e raspagem robustas (Firecrawl, Exa, Tavily, Apify: **catálogo**, planos gratuitos limitados); Meta Ad Library API (**conta**) | páginas públicas: Meta Ads Library, TikTok Creative Center, Google Trends, Product Hunt, Reddit, Hacker News | nenhuma | alta: 1 ferramenta de busca/raspagem com plano gratuito |
| Market Researcher | WebSearch, WebFetch | SEO e volume de busca (Ahrefs, Semrush: **catálogo, pago**) | Google Trends, Keyword Planner (conta Google), avaliações públicas | Offer Hunter | média |
| Product Developer | Bash restrito, Edit/Write em `products/`, `packages/`, testes | GitHub MCP (opcional), Supabase, Vercel/Cloudflare (**catálogo, conta**), Stripe (**catálogo, conta**) | Node 24, SQLite, git e gh já instalados | aprovação do produto | alta: Cloudflare/Supabase quando houver produto aprovado |
| Designer | Edit/Write em `products/`, `docs/` | skill de frontend (ex.: `frontend-design`), bibliotecas de UI, Figma e Canva (**catálogo**; Canva também como conector pessoal do Luis, não ligado ao projeto) | HTML/CSS, fontes livres (Google Fonts), ícones livres | copy aprovada | alta: skill de frontend + biblioteca de componentes |
| Copywriter | Write em `products/`, `docs/`; skill de conformidade | revisão de estilo humano (skills de escrita disponíveis na conta: avaliar) | revisão do Auditor | pesquisa de público | média |
| Creative Producer | biblioteca de 100 ângulos, Write | geração de imagem e vídeo (Runway, ElevenLabs: **catálogo, pago**; Canva: **catálogo**) | roteiros + especificações; ferramentas livres de edição | copy, produto | alta: 1 gerador de imagem com plano gratuito |
| Traffic Manager | `me finance max-cac`, WebSearch | Meta Ads MCP (**catálogo, conta**); Google/TikTok Ads (**conta**) | planos e análise com dados exportados pelo Luis | política financeira aprovada | média (só leitura de métricas primeiro) |
| Organic Growth | WebSearch, WebFetch, Write | agendamento e e-mail (Beehiiv, Resend: **catálogo, conta**) | calendário no cofre; publicação manual aprovada | produto | média |
| Customer Success | leitura de base de respostas, CLI | canal de atendimento e e-mail (**conta**) | base de respostas no repositório | produto e termos | baixa até haver vendas |
| Financial Analyst | ledger, política, CAC, reconciliação | relatórios da Hotmart e do gateway (**conta**); PostHog (**catálogo**) | export CSV/JSON manual das plataformas | Hotmart (Etapa 05) | média |
| Auditor | Bash restrito (`npm test`, `npm run`, git leitura), WebFetch | scanner de dependências e segurança | `npm audit` (sem instalar), revisão manual | entregas dos outros | média |

## Observações

- Plugins do catálogo do OpenBot foram apenas listados (pasta `resources/plugin-catalog` da instalação); nenhum foi avaliado em uso.
- Conectores pessoais da conta Claude do Luis (ex.: Canva, Notion) não fazem parte do projeto e não foram usados.
- Antes de instalar qualquer MCP: verificar licença, permissões pedidas, custo e se envia dados para fora; registrar a decisão no cofre.
