#!/usr/bin/env bash
# Copia lógica de la base, cifrada (RNF-23, docs/05-arquitectura/respaldos.md).
#
# Uso (conexión directa como gestion_owner, sin el pooler de Neon):
#   PGHOST=... PGDATABASE=gestion PGUSER=gestion_owner PGPASSWORD=... CLAVE_PUBLICA=age1... \
#     backend/scripts/respaldar-base.sh <carpeta de salida>
#
# Deja en la carpeta gestion-AAAA-MM-DDTHHMMZ.tar.age y escribe esa ruta en la salida estándar.
# Adentro van la copia (pg_dump) y la cantidad de filas de cada tabla, tomadas en el mismo instante,
# para comprobar después que la restauración trajo todo. Sin cifrar no queda nada en el disco.
set -euo pipefail
umask 077
: "${PGDATABASE:?Falta PGDATABASE}"
: "${CLAVE_PUBLICA:?Falta CLAVE_PUBLICA (la clave pública de age)}"
SALIDA="${1:?Falta la carpeta de salida}"

trabajo="$(mktemp -d)"
trap 'rm -rf "$trabajo"' EXIT
export COPIA="$trabajo/base.dump"

# La transacción fija un instante; pg_dump y el conteo leen los dos ese mismo instante.
psql -X -q -A -t -F ' ' -v ON_ERROR_STOP=1 -o "$trabajo/filas.txt" <<'SQL'
begin isolation level repeatable read read only;
select pg_export_snapshot() as instante \gset
\setenv INSTANTE :instante
\! pg_dump --format=custom --no-owner --snapshot="$INSTANTE" --file="$COPIA"
\if :SHELL_ERROR
  \warn 'pg_dump falló'
  select 1/0;
\endif
select format('select %L, count(*) from %I', tablename, tablename)
from pg_tables where schemaname = 'public' order by tablename \gexec
commit;
SQL

pg_restore --list "$COPIA" > /dev/null
[ -s "$trabajo/filas.txt" ] || { echo "La base no tiene tablas: no se guarda la copia." >&2; exit 1; }

mkdir -p "$SALIDA"
archivo="$SALIDA/gestion-$(date -u +%Y-%m-%dT%H%MZ).tar.age"
tar -C "$trabajo" -cf - base.dump filas.txt | age --encrypt --recipient "$CLAVE_PUBLICA" --output "$archivo"
echo "$archivo"
