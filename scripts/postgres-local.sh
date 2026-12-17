#!/usr/bin/env bash
# Instancia de desarrollo opcional, independiente de los servicios del sistema.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
base="${XDG_DATA_HOME:-$HOME/.local/share}/libreria"
datos="$base/postgres"
puerto=55432

if [[ ${1:-} == stop ]]; then
  pg_ctl -D "$datos" stop
  exit
fi

if [[ ! -f "$datos/PG_VERSION" ]]; then
  if [[ -e .env ]]; then
    echo 'Ya existe .env. Usá la conexión configurada o guardá el archivo antes de crear otra.' >&2
    exit 1
  fi
  mkdir -p "$base/portadas"
  initdb -D "$datos" --encoding=UTF8 --locale=C.UTF-8 --auth-local=peer --auth-host=scram-sha-256
  cat >> "$datos/postgresql.conf" <<CONFIG
listen_addresses = '127.0.0.1'
port = $puerto
unix_socket_directories = '$base'
CONFIG
fi
if ! pg_ctl -D "$datos" status > /dev/null; then
  pg_ctl -D "$datos" -l "$base/postgres.log" start
fi
if [[ ! -f .env ]]; then
  export PGHOST="$base" PGPORT="$puerto" PGUSER="$(id -un)"
  clave="$(openssl rand -hex 24)"
  printf "CREATE ROLE libreria LOGIN PASSWORD '%s';\n" "$clave" | psql -X -v ON_ERROR_STOP=1 -d postgres
  createdb --owner=libreria libreria
  cat > .env <<CONFIG
DATABASE_URL=postgres://libreria:$clave@127.0.0.1:$puerto/libreria?sslmode=disable
PORTADAS_DIR="$base/portadas"
DBMATE_NO_DUMP_SCHEMA=true
CONFIG
fi
