# Servidor de vendas da Calda em produção: um contêiner Node 24, sem dependências de produção,
# dados (SQLite, segredo de sessão, backups) num disco persistente montado em /data.
# Guia: docs/lancamento/hospedagem.md. Nada aqui contém credencial: tudo entra pelos segredos da hospedagem.
FROM node:24.15.0-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production \
    MONEYENGINE_ENV=production \
    MONEYENGINE_SKIP_DOTENV=1 \
    MONEYENGINE_DATA_DIR=/data \
    MONEYENGINE_LOG_DIR=/data/logs \
    SALES_HOST=0.0.0.0 \
    PORT=8080

# Só o necessário para vender a Calda (lista fechada no .dockerignore).
COPY package.json ./
COPY configs ./configs
COPY packages ./packages
COPY products/b01-confeitaria ./products/b01-confeitaria

# Build de PRODUÇÃO do app: falha enquanto src/config.producao.ts tiver PENDENTE ou a chave de teste.
COPY deploy/docker-entrypoint.sh /usr/local/bin/moneyengine-entrypoint
RUN chmod 0755 /usr/local/bin/moneyengine-entrypoint \
 && node packages/cli/src/main.ts products build b01-confeitaria --env producao

# Começa como root só para acertar o dono do disco; o servidor roda como "node" (entrypoint).
# Sem VOLUME: o disco persistente é montado em /data pelo painel da hospedagem.
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/saude').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/local/bin/moneyengine-entrypoint"]
CMD ["node", "packages/cli/src/main.ts", "sales", "serve", "--env", "producao"]
