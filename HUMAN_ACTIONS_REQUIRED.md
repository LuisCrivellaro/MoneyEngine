# Ações humanas necessárias · 17/12/2026 (Etapa 12.2)

Lista única. Só entra o que os agentes **não** conseguem fazer sozinhos. Custos: só os confirmados em fonte oficial com data; o resto fica como "conferir na página oficial". Nenhum item autoriza publicação ou gasto por si só. Responsável padrão: titular (Luis). Detalhes técnicos em [ETAPA_12_2_REPORT.md](ETAPA_12_2_REPORT.md).

Verificação geral: `npm run me -- integrations status` mostra o estado ao vivo de cada integração.

**Atualização 18/12/2026 (preparação do lançamento, branch `lancamento/calda`):** a ordem completa até a primeira venda está em [docs/lancamento/homologacao.md](docs/lancamento/homologacao.md) (12 passos). Novos: hospedagem recomendada (C2), proposta de política financeira com valores (A8) e chave de licença de produção (A12).

## A. Decisões dos proprietários

| # | Decisão exata | Por quê | Prioridade | Depende de | Resultado esperado e como verificar |
|---|---|---|---|---|---|
| A1 | **Memória oficial.** Aprovar o cofre original desta máquina (`MoneyEngine Brain`, 127 notas, histórico até a Etapa 10) como fonte única e autorizar a cópia das 19 notas reconstruídas que faltam no cofre (Etapas 06 a 12.1). Comando, só adiciona e nunca sobrescreve: `npm run me -- brain merge-base --apply` (ver seção E). Depois, decidir como a memória viaja entre computadores: (a) pacote `brain:export` também a partir do cofre externo, ou (b) espelho não sensível versionado no Git | A cópia foi bloqueada pela proteção do Claude Code por alterar o cofre original sem seu OK. Na outra máquina o cofre faltava e foi reconstruído | Alta | — | Cofre com 146 notas; `npm run brain:validate` OK; decisão registrada em DECISIONS.md |
| A2 | **Executor operacional.** Hoje o comprovado é o Claude Code headless (`me run --executor claude-code`): 13/13 tarefas reais em 17/12, com tetos de custo. O OpenBot é a preferência, mas ainda não executou nenhuma tarefa da fila. Decidir se segue com o Claude Code até o OpenBot ser provado (itens C6 e C7) | Confiabilidade comprovada × preferência | Alta | C6, C7 | Decisão em DECISIONS.md |
| A3 | **Preço de teste.** Recomendação: R$ 49 pagamento único, só com aquisição orgânica, testando reação a R$ 39 e R$ 97 nas entrevistas ([financeiro.md](docs/etapa12-2/financeiro.md)) | Com CAC de R$ 35, R$ 29 a R$ 49 perdem dinheiro por venda paga | Alta | B2 | Preço registrado em DECISIONS.md e em `products/b01-confeitaria/comercial.md` |
| A4 | **Oferta.** Confirmar o que a compra inclui (licença vitalícia? atualizações? por quanto tempo?) | Termos e página dependem disso | Alta | A3 | Seção "Oferta" do `comercial.md` sem PENDENTE |
| A5 | **Suporte.** Canal e endereço de suporte (`SUPPORT_EMAIL` está vazio em `products/b01-confeitaria/src/config.ts`), prazo de resposta e quem responde | O app e o e-mail de entrega citam o suporte | Alta | C4 | `SUPPORT_EMAIL` preenchido; decisões D3 e D4 de [troca-de-celular.md](products/b01-confeitaria/suporte/troca-de-celular.md) resolvidas |
| A6 | **Garantia e reembolso.** Prazo (o CDC garante 7 dias na compra a distância; a Hotmart tem regra própria) e o que acontece com a licença | Reembolso revoga a licença (testado) | Alta | B5 | Termos sem PENDENTE |
| A7 | **Aparelhos e licença.** (1) Limite de aparelhos: hoje **não existe limite técnico** (testado: o mesmo código ativa em 5 aparelhos); limitar exige ativação online com registro. (2) A licença deve viajar no backup (A08, hoje viaja)? (3) Aceitar que um código cancelado funcione sem internet até o app abrir online, ou criar prazo máximo offline? (4) Reemissão de licença na troca de aparelho | Política comercial, não técnica | Média | A4 | Decisões D1, D2, D5 e D6 de [troca-de-celular.md](products/b01-confeitaria/suporte/troca-de-celular.md) registradas |
| A8 | **Orçamento e política financeira.** Aprovar `configs/finance-policy.json` (hoje rascunho, bloqueia todo gasto). Proposta com valores em [politica-financeira.md](docs/lancamento/politica-financeira.md): mídia R$ 0, prejuízo máximo R$ 200, reserva R$ 100, orçamento inicial R$ 70 (domínio + 1º mês de hospedagem) | Sem política aprovada, `finance check-spend` bloqueia | Média | B2 | `npm run me -- finance policy show` mostra aprovada |
| A9 | **Materiais.** Revisar no painel (`npm run me -- sales serve` → `/admin/anuncios`) e aprovar ativo por ativo; aplicar ou não os 2 ajustes de texto da fórmula ([marketing.md](docs/etapa12-2/marketing.md)); conferir a licença comercial da voz do Windows usada em v1 a v3 | Nada publica sem aprovação individual | Média | A3 | Status dos ativos no painel |
| A10 | **Experimento de validação.** Aprovar ou ajustar metas e prazo do plano de 21 dias sem mídia paga ([validacao-comercial.md](docs/etapa12-2/validacao-comercial.md)); autorizar ou não perfil, página de espera e entrevistas | As metas são hipóteses dos agentes (achado M4 do Auditor) | Alta | A3, B6 | Plano aprovado em DECISIONS.md |
| A11 | **Entrega parcial na fila.** Hoje, tarefa que o agente declara parcial conta como concluída e libera as seguintes (agora marcada como parcial em todos os relatórios). Decidir se ela deve parar a rodada até revisão | Rigor × fluidez; achado alto da reauditoria de 18/12 | Média | — | Decisão em DECISIONS.md |
| A12 | **Chave de licença de produção.** No seu PC, uma vez: `npm run me -- products license keygen b01-confeitaria --env producao`. A chave pública vai em `products/b01-confeitaria/src/config.producao.ts` (com o e-mail de suporte); a privada vai no gerenciador de senhas e no segredo `LICENSE_PRIVATE_KEY_B01_CONFEITARIA` da hospedagem. Nunca por chat | Sem ela a Calda de produção não ativa licença | Alta | A5, C2 | `npm run me -- products build b01-confeitaria --env producao` passa |

## B. Contabilidade e conformidade

| # | Ação exata | Prioridade | Custo | Resultado esperado e como verificar |
|---|---|---|---|---|
| B1 | Definir quem é o fornecedor (CPF ou CNPJ) que vende na Hotmart e emite nota | Alta | — | Campo "fornecedor" dos termos preenchido |
| B2 | Enquadramento tributário e alíquota efetiva sobre a venda de licença de software (6% e 15,5% são hipóteses; a diferença muda o CAC máximo em até R$ 9,26 por venda) | Alta | Contador: referência de R$ 159/mês da Etapa 06, **não cotada** | Alíquota registrada; recalcular com `npm run me -- finance max-cac` |
| B3 | Obrigações fiscais: nota por venda, quem emite, imposto sobre bruto ou líquido, estorno em reembolso e chargeback | Alta | — | Respostas anexadas à política financeira |
| B4 | Revisar termos de uso da Calda (`products/b01-confeitaria`) | Alta | Conferir | Termos sem PENDENTE |
| B5 | Revisar política de privacidade e retenção (o servidor guarda e-mail de compra e estado da licença; o app guarda tudo no aparelho) | Alta | Conferir | Política publicada só após aprovação |
| B6 | Bases legais para lista de espera e entrevistas (consentimento, descadastro) | Média | — | Texto de consentimento aprovado |

## C. Contas e integrações

| # | Plataforma | Link oficial | Ação exata | Custo | Variáveis no `.env` local | Como verificar |
|---|---|---|---|---|---|---|
| C1 | Hotmart | https://developers.hotmart.com/docs/pt-BR/ | Confirmar elegibilidade de software/licença digital; criar produto **privado**; webhook 2.0 com hottok | 9,9% + R$ 2,49 por venda aprovada (FATO, [taxa-hotmart](https://hotmart.com/pt-br/taxa-hotmart), 17/12/2026); conferir o prazo padrão de repasse na conta | `HOTMART_WEBHOOK_HOTTOK` | `npm run me -- integrations check hotmart` com evento de teste |
| C2 | Hospedagem HTTPS. **Nova recomendação (18/12, D-048): Railway Hobby**, contêiner com disco persistente; alternativa Fly.io. A recomendação anterior (Cloudflare Workers + D1) exigia reescrever o banco | https://railway.com/ | Criar conta com 2FA; seguir [hospedagem.md](docs/lancamento/hospedagem.md) (deploy do GitHub, disco em `/data`, variáveis, domínio, backups) | US$ 5/mês com US$ 5 de uso incluso (FATO, página oficial, 18/12/2026); câmbio e IOF na fatura | No painel da hospedagem, não no `.env`: `SALES_PUBLIC_URL`, `HOTMART_WEBHOOK_HOTTOK`, `LICENSE_PRIVATE_KEY_B01_CONFEITARIA`, `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM`, `SALES_CLIENT_IP_HEADER`, e `SALES_PRODUCTION_APPROVED=sim` só na homologação | `npm run me -- integrations check cloudflare` (nome histórico) mostra `/saude` com `environment: producao` |
| C3 | Domínio | https://registro.br/ | Registrar ou indicar domínio e apontar DNS | Conferir no registrador | — | DNS resolvendo para a hospedagem |
| C4 | E-mail transacional (Resend) | https://resend.com/ | Criar conta, verificar domínio (SPF, DKIM, DMARC), chave "sending_access". Em produção o servidor envia sozinho a cada minuto, só com `email.enabled: true` em `configs/integrations.json` (ligar é autorização sua) | Grátis: 3.000/mês, 100/dia (FATO, 13/12/2026) | `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM` | E-mail de teste a destinatário autorizado |
| C5 | Claude Code (executor) | https://docs.claude.com/en/docs/claude-code | **Resolvido em 18/12/2026:** o MoneyEngine acha sozinho o Claude Code do app desktop (versão mais nova em `%APPDATA%\Claude\claude-code`). Não grave `CLAUDE_CLI_PATH` com essa pasta: ela muda a cada atualização. Só manter o login ativo | Plano Pro atual | — | `npm run me -- integrations check claude-code` mostra PASSOU |
| C6 | OpenBot: nomes | — (app local) | Renomear no app 9 agentes para o padrão do MoneyEngine: "Orchestrator" → "MoneyEngine Orchestrator", e o mesmo para Offer Hunter, Market Researcher, Financial Analyst, Designer, Copywriter, Creative Producer, Traffic Manager e Organic Growth. Depois rodar `npm run me -- openbot install --apply` | R$ 0 | `OPENBOT_CLI_PATH` (já configurado) | `npm run me -- openbot status` mostra 12 "ok" |
| C7 | OpenBot: prova | — | Deixar o app aberto e pedir ao Claude Code a prova: `npm run me -- run --executor openbot --agent customer-success --limit 1` numa tarefa simples. Confirmar antes que os agentes usam a conta ChatGPT (Codex logado com ChatGPT nesta máquina) e que o modo é "Ask first" | Plano ChatGPT atual | — | Tarefa concluída pela fila com executor `openbot` |
| C8 | Meta Business, Pixel e CAPI (opcional, depois de C2) | https://business.facebook.com/ | Só quando houver página no ar e consentimento | — | `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN` | `integrations check meta-pixel` |

Não pedidos por não serem necessários ao primeiro lançamento: Supabase, n8n, Cloudflare R2, WhatsApp, GA4, Google e TikTok Ads.

## D. Autorizações finais

| # | Autorização | Comando ou ação | Pré-requisito |
|---|---|---|---|
| D1 | Publicar a branch no GitHub | `git push -u origin lancamento/calda` (branch nova; o CI roda nela e confirma o conserto do teste que falhava no Linux) | Revisar o commit local da preparação do lançamento |
| D2 | Publicar o produto (hospedagem) | Deploy pelo painel após C2 ([hospedagem.md](docs/lancamento/hospedagem.md)) | A3 a A8, A12, B1 a B5, C1 a C4 |
| D3 | Ativar o checkout | Tornar o produto Hotmart público | D2 e homologação externa do ciclo completo |
| D4 | Lançamento experimental | Aprovar o plano A10 e o início | D3 |
| D5 | Orçamento de publicidade | Valor por escrito, dentro da política A8 | Dados de conversão orgânica |
| D6 | Rotinas recorrentes | Ligar itens de `configs/routines.json` | A2 e C7 |

## E. Comando da cópia da memória (item A1)

No seu terminal, na pasta do projeto: `npm run me -- brain merge-base` lista o que seria copiado (em 17/12/2026: 19 notas). Para copiar: `npm run me -- brain merge-base --apply`. O comando só roda no terminal interativo do titular, recusa executores de agente, não altera nenhuma nota existente (comparação sem diferenciar maiúsculas) e passa cada nota pelo mesmo filtro de dado sensível dos pacotes de transferência.
