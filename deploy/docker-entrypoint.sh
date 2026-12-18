#!/bin/sh
# O disco persistente chega montado como root (Railway e Fly.io). Acerta o dono de /data e
# roda o servidor como o usuário sem privilégio "node" (setpriv vem no util-linux do Debian).
set -eu
if [ "$(id -u)" = "0" ]; then
  mkdir -p "${MONEYENGINE_DATA_DIR:-/data}"
  chown -R node:node "${MONEYENGINE_DATA_DIR:-/data}"
  exec setpriv --reuid=node --regid=node --init-groups "$@"
fi
exec "$@"
