# Ações humanas necessárias · 15/12/2026

Somente o que depende do titular (Luis) ou de colaborador autorizado. Tudo o que os agentes conseguem fazer sem autenticação externa já foi feito ou está registrado como pendência técnica no [ETAPA_12_1_REPORT.md](ETAPA_12_1_REPORT.md). Custos: só os lidos em fonte oficial com data; o resto é "conferir na página oficial" (não inventamos preço). Nenhuma ação abaixo autoriza publicação ou gasto por si só.

## A. Obrigatórias para o primeiro lançamento

| # | Plataforma | Link oficial | Ação exata | Motivo | Custo | Prioridade | Depende de | Resultado esperado |
|---|---|---|---|---|---|---|---|---|
| 1 | Claude Code (este computador) | https://docs.claude.com/en/docs/claude-code | No seu terminal: `claude auth login`. Depois `npm run me -- integrations check claude-code` | Executor headless da fila. Hoje: instalado (2.1.314), **sem login** | Plano atual; sem API paga. Teto de US$ 1/tarefa e US$ 5/dia em `configs/operation.json` | Alta | — | Diagnóstico "login confirmado". A invocação ainda precisa ser comprovada por tarefa concluída pela fila |
| 2 | MoneyEngine Brain | — | Decidir: (a) aceitar a memória reconstruída em `data/MoneyEngine Brain` como memória oficial, ou (b) indicar onde está o cofre original e definir `MONEYENGINE_BRAIN_PATH` no `.env` local | O cofre original não foi encontrado nos locais autorizados | R$ 0 | Alta | — | Uma única memória operacional |
| 3 | Decisão comercial | — | Confirmar titular/fornecedor, preço (hipótese atual R$ 49, pagamento único), garantia, suporte, termos, privacidade e retenção | Exigido no checklist de liberação; hoje são hipóteses | — | Alta | 2 | Decisão registrada em `DECISIONS.md` e no cofre |
| 4 | Hotmart | https://developers.hotmart.com/docs/pt-BR/ | Confirmar elegibilidade da Calda; criar produto **privado**; configurar webhook 2.0 e gerar o hottok; preencher `HOTMART_WEBHOOK_HOTTOK` no `.env` local | Integração obrigatória "Não conectado" | Taxa por venda lida na Etapa 06 (13/12/2026): 9,9% + R$ 2,49. Reconfirmar | Alta | 3 | `me integrations check hotmart` passa com evento de teste |
| 5 | Hospedagem HTTPS (Cloudflare ou equivalente) | https://dash.cloudflare.com/ | Escolher o backend persistente; apontar domínio; informar `SALES_PUBLIC_URL` | Entrega e licenças exigem HTTPS e armazenamento persistente | Conferir plano na página oficial | Alta | 3 | `/saude` responde `ok` em https |
| 6 | Domínio | registrador de sua escolha | Registrar ou indicar domínio; configurar DNS | Entrega, e-mail e página | Conferir no registrador | Alta | 5 | DNS resolvendo para a hospedagem |
| 7 | E-mail transacional (Resend ou Brevo) | https://resend.com/ · https://www.brevo.com/ | Criar conta, verificar domínio (SPF, DKIM, DMARC), preencher `EMAIL_PROVIDER_API_KEY` e `EMAIL_FROM` | Envio do acesso ao comprador | Conferir plano gratuito na página oficial | Alta | 6 | E-mail de teste a destinatário autorizado entregue |
| 8 | Contabilidade | — | Validar enquadramento tributário (6% vs 15,5% muda a margem em 9,5 pontos), reservas e política financeira (`configs/finance-policy.json`) | Política está em rascunho; todo gasto bloqueado | Referência da Etapa 06: R$ 159/mês (não cotado) | Alta | 3 | Política aprovada pelo titular |
| 9 | Revisão final | — | Revisar criativos no painel (`/admin/anuncios`), aprovar ativos individualmente e aprovar expressamente a Etapa 13 | Nada é publicado sem decisão separada | — | Alta | 1–8 | Parecer GO registrado |

## B. Opcionais ou futuras

| # | Plataforma | Link oficial | Ação | Motivo | Prioridade |
|---|---|---|---|---|---|
| 10 | GitHub | https://github.com/LuisCrivellaro/MoneyEngine | Revisar e publicar a branch `continuidade/homologacao-calda` | Versionamento remoto | Média |
| 11 | Meta Business / Pixel + CAPI | https://business.facebook.com/ | Pixel, CAPI e consentimento; só depois da página no ar | Medição de conversão | Média |
| 12 | Meta Ads | https://www.facebook.com/business/ads | Conta de anúncios e token de leitura (`META_ADS_*`) | Só após CAC real medido no orgânico | Baixa |
| 13 | GA4 | https://analytics.google.com/ | Propriedade e `GA4_MEASUREMENT_ID`/`GA4_API_SECRET` | Analytics | Baixa |
| 14 | OpenBot | ver [docs/openbot.md](docs/openbot.md) | Instalar o app, criar os 12 agentes conforme `data/openbot/CRIAR-AGENTES.md` (gerado por `npm run me -- openbot setup`), modo **Ask first**, definir `OPENBOT_CLI_PATH` | Orquestração prioritária; hoje não instalado | Média |
| 15 | GitHub CLI | https://cli.github.com/ | Instalar `gh` neste computador | Opcional para recursos da CLI. Git funciona sem esse binário | Baixa |
| 16 | Supabase | https://supabase.com/ | Só se o backend escolhido exigir | Futuro | Baixa |
| 17 | Discord / LockIn Bot | — | Não localizados nem autorizados. Indicar se devem entrar | — | Baixa |
