# Hospedagem do servidor de vendas da Calda

Proposta de 18/12/2026 (D-048). **Nada foi contratado.** Criar a conta, pagar, apontar o domínio e ligar produção dependem do Luis.

## O que precisa ficar no ar

Um único processo Node 24 (`me sales serve --env producao`) com um banco SQLite. Ele atende cinco coisas:
- a página de vendas;
- o webhook da Hotmart;
- a área do cliente;
- o Command Center;
- o próprio app da Calda em `/apps/b01-confeitaria/`, com a lista de revogação.

Os dados ficam em `/data`, que precisa ser um **disco persistente**. Lá ficam:
- o banco `sales-producao.sqlite`;
- o segredo de sessão;
- o hash do token do Command Center;
- os backups.

## Comparação (preços consultados em 18/12/2026 nas páginas oficiais; conferir ao contratar)

| Opção | Custo mensal estimado | A favor | Contra |
|---|---|---|---|
| **Railway Hobby** (recomendada) | US$ 5 (o plano inclui US$ 5 de uso; um servidor pequeno cabe nisso: HIPÓTESE até ver a primeira fatura) | Tudo pelo painel: deploy do GitHub com o Dockerfile, disco, variáveis, domínio com HTTPS e backup agendado (diário guardado 6 dias, semanal 27 dias) | Sem região no Brasil até onde vimos (conferir no painel; latência maior, aceitável para webhook e área do cliente); alguns segundos fora do ar a cada nova versão (disco único) |
| Fly.io | cerca de US$ 2 a 3 (máquina shared-cpu-1x 256 MB mais disco a US$ 0,15/GB) | Região São Paulo (`gru`); cópia diária do disco (5 dias por padrão, até 60) | Tudo pela linha de comando (`fly`); cobrança por uso |
| Servidor virtual (Hetzner CX23 ou similar) | cerca de € 5,50 a 6 sem impostos | Controle total | Atualização do sistema, HTTPS e backup ficam por nossa conta: manutenção que não compensa no lançamento |
| Cloudflare Workers + D1 | R$ 0 no plano grátis | Sem servidor para manter | Exige reescrever o acesso ao banco (o SQLite do código é síncrono e o D1 é assíncrono) e o uso de arquivos: migração grande e arriscada antes da primeira venda. Fica para depois, se o volume justificar |
| Túnel da Cloudflare a partir do PC | R$ 0 | Usa o código como está | As vendas param quando o PC desliga. Serve só para o teste de compra |

Custos que aparecem em qualquer opção:
- domínio `.com.br` no registro.br: cerca de R$ 40 por ano (A CONFERIR);
- cartão internacional: IOF e câmbio sobre os valores em dólar (A CONFERIR na fatura).

**Por que Railway:**
- roda o código que já está testado, sem migração;
- o Luis opera tudo pelo painel, sem linha de comando;
- custo fixo previsível;
- backup do disco com poucos cliques.

A Fly.io é a alternativa se a latência ou o preço pesarem mais. O mesmo Dockerfile serve nas duas.

## Arquivos

- `Dockerfile`:
  - imagem Node 24.15.0 sem dependências de produção;
  - faz o build de **produção** do app;
  - roda como o usuário `node`.
- `deploy/docker-entrypoint.sh`: acerta o dono de `/data`, porque o disco chega montado como root, e rebaixa o processo para `node`.
- `.dockerignore`: lista fechada. Só entram:
  - `package.json`;
  - `configs/`;
  - `packages/`;
  - `products/b01-confeitaria/`, sem testes, `dist` nem marketing.

  Nunca entram `.env`, `data/`, chaves ou o cofre.
- `products/b01-confeitaria/src/config.producao.ts`:
  - chave **pública** de produção e e-mail de suporte;
  - o build recusa o arquivo enquanto houver PENDENTE, chave de teste ou e-mail vazio.

## Variáveis de ambiente (painel da hospedagem)

| Variável | Valor | Segredo? |
|---|---|---|
| `SALES_PRODUCTION_APPROVED` | `sim`, só depois da homologação. Sem ela o servidor não sobe | não |
| `SALES_PUBLIC_URL` | `https://loja.seudominio.com.br` (só o endereço) | não |
| `HOTMART_WEBHOOK_HOTTOK` | o "hottok" do webhook da Hotmart | **sim** |
| `LICENSE_PRIVATE_KEY_B01_CONFEITARIA` | o campo `privateKey` de `data/keys/b01-confeitaria-producao.json` | **sim** |
| `EMAIL_PROVIDER_API_KEY` | chave "sending_access" do Resend | **sim** |
| `EMAIL_FROM` | `Calda <acesso@seudominio.com.br>` | não |
| `SALES_CLIENT_IP_HEADER` | `x-real-ip` na Railway; `fly-client-ip` na Fly.io | não |
| `RAILWAY_RUN_UID` | **não usar**: o entrypoint já resolve a permissão do disco | não |

`PORT`, `SALES_HOST`, `MONEYENGINE_DATA_DIR` e `MONEYENGINE_ENV` já vêm no Dockerfile.

`SALES_CLIENT_IP_HEADER` serve para o limite de tentativas valer por visitante: sem ele, todo mundo chega com o IP do proxy. Usar só o cabeçalho que a própria hospedagem grava, nunca `x-forwarded-for`, que o visitante consegue forjar.

E-mails automáticos: só saem com `email.enabled: true` em `configs/integrations.json` **e** a chave do Resend presente. Com isso, o servidor esvazia a fila a cada minuto, respeitando o limite diário e a `Idempotency-Key`.

## Passo a passo na Railway (quando o Luis autorizar)

1. **Chave de licença de produção** (no PC do Luis, uma vez só):
   ```powershell
   npm run me -- products license keygen b01-confeitaria --env producao
   ```
   - A chave pública vai em `src/config.producao.ts`, junto com o e-mail de suporte.
   - A privada vai no gerenciador de senhas e no segredo `LICENSE_PRIVATE_KEY_B01_CONFEITARIA`. Nunca por chat.
   - O comando não sobrescreve uma chave existente: trocar a chave invalida as licenças vendidas.
2. Commit do `config.producao.ts` preenchido. Só tem chave pública e e-mail, nada secreto.
3. Na Railway: New Project > Deploy from GitHub repo > este repositório. A Railway encontra o `Dockerfile`.
4. No serviço:
   - Settings > Volumes: criar o disco montado em `/data`;
   - Variables: preencher a tabela acima, **sem** `SALES_PRODUCTION_APPROVED` por enquanto.
5. Sem a aprovação, o servidor recusa subir e diz o que falta. Para homologar a hospedagem:
   - pôr `SALES_PRODUCTION_APPROVED=sim` só durante a homologação;
   - nos logs, as linhas `AINDA NÃO VENDE` listam o que impede vender.
6. Settings > Networking:
   - "Custom Domain" com o domínio;
   - no registro.br, criar o registro CNAME (e o TXT de verificação) que a Railway mostrar;
   - o HTTPS sai sozinho.
7. Backups: ativar Daily e Weekly no serviço.
8. Token do Command Center: no terminal do serviço (Railway CLI `railway ssh`), rodar:
   ```sh
   moneyengine-entrypoint node packages/cli/src/main.ts sales admin-token
   ```
   O token aparece uma vez; guardar no gerenciador de senhas.
9. Conferir no PC:
   ```powershell
   npm run me -- integrations check cloudflare
   ```
   O nome é histórico. O comando consulta `https://<domínio>/saude`.

Na Fly.io, os passos são equivalentes:
- `fly launch` com região `gru`;
- `fly volumes create data --size 1`;
- `[mounts] destination = "/data"`;
- `fly secrets set ...` para os segredos;
- `SALES_CLIENT_IP_HEADER=fly-client-ip`;
- `fly certs add <domínio>`.

## Operação

- **Backup manual** (antes de cada nova versão):
  ```sh
  moneyengine-entrypoint node packages/cli/src/main.ts sales backup --env producao
  ```
  Ele grava em `/data/backups` e não substitui o backup do disco da hospedagem: os dois ficam no mesmo lugar. Cópia externa cifrada: HUMAN_ACTIONS.
- **Situação:**
  ```sh
  moneyengine-entrypoint node packages/cli/src/main.ts sales status --env producao
  ```
- **Voltar uma versão:** em Deployments, "Redeploy" da versão anterior. O banco não volta junto. Se uma versão estragar dados, restaurar o backup do disco.
- **Parar de vender na hora:**
  - remover `SALES_PRODUCTION_APPROVED`: o servidor não volta a subir;
  - **ou** desativar o produto na Hotmart.

  Pausar o servidor não cancela compras que a Hotmart já aceitou. Elas chegam de novo quando o webhook voltar, porque a Hotmart tenta de novo.
- **Uma instância só.** SQLite num disco único não aceita réplicas. Para escalar, a migração é outra decisão.

## O que foi testado e o que não foi

- **Testado aqui** (Windows, Node 24.15.0):
  - uma cópia exata do que o Dockerfile copia, com build de produção;
  - recusa sem aprovação, sem HTTPS ou sem hottok;
  - servidor em modo produção:
    - compra aprovada, licença assinada com a chave de produção e conferida com a chave pública;
    - link de acesso absoluto e 3 e-mails na fila;
    - compra repetida ignorada;
    - reembolso revogando a licença em `/apps/b01-confeitaria/revoked.json`;
  - HSTS, webhook com token errado (401) e parada com SIGTERM.

  Testes automatizados: `packages/cli/test/sales-prod.test.ts` e `packages/sales/test/server.test.ts`.
- **Não testado:**
  - o `docker build` em si (não há Docker nesta máquina);
  - o entrypoint em Linux;
  - a hospedagem real, o domínio, a Hotmart real e o Resend real.

  O primeiro deploy é o teste desses itens (plano de homologação, passos 4 a 6).
