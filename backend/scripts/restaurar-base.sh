#!/usr/bin/env bash
# Restaura una copia de respaldar-base.sh en una base NUEVA y la comprueba (docs/05-arquitectura/respaldos.md).
#
# Uso (con un usuario administrador del servidor de destino):
#   PGHOST=... PGUSER=<administrador> PGPASSWORD=... DB_OWNER_PASSWORD=... DB_APP_PASSWORD=... \
#     backend/scripts/restaurar-base.sh <copia.tar.age> <archivo con la clave privada> [base de destino]
#
# La base de destino (gestion_restaurada si no se indica) no puede existir: nunca pisa una base en uso.
# Falla (código distinto de 0) si falta alguna fila o si alguna comprobación de seguridad da MAL.
set -euo pipefail
umask 077
R="$(cd "$(dirname "$0")/.." && pwd)"
COPIA="${1:?Falta la copia}"
CLAVE="${2:?Falta el archivo con la clave privada}"
BASE="${3:-gestion_restaurada}"
: "${DB_OWNER_PASSWORD:?Falta DB_OWNER_PASSWORD}"
: "${DB_APP_PASSWORD:?Falta DB_APP_PASSWORD}"
ADMIN_DB="${PGDATABASE:-postgres}"
unset PGDATABASE

trabajo="$(mktemp -d)"
trap 'rm -rf "$trabajo"' EXIT
inicio=$SECONDS

age --decrypt --identity "$CLAVE" "$COPIA" | tar -C "$trabajo" -xf - base.dump filas.txt

psql -X -q -d "$ADMIN_DB" -v ON_ERROR_STOP=1 -v base="$BASE" <<'SQL'
create database :"base";
SQL
# Los usuarios son del servidor, no de la base: si ya están, solo se prepara la base.
if [ "$(psql -X -d "$ADMIN_DB" -tAc "select count(*) from pg_roles where rolname = 'gestion_app'")" = 0 ]; then
  psql -X -q -d "$BASE" -v ON_ERROR_STOP=1 -v base="$BASE" \
    -v clave_owner="$DB_OWNER_PASSWORD" -v clave_app="$DB_APP_PASSWORD" -f "$R/scripts/crear-usuarios.sql"
else
  psql -X -q -d "$BASE" -v ON_ERROR_STOP=1 -v base="$BASE" <<'SQL'
alter database :"base" owner to gestion_owner;
alter schema public owner to gestion_owner;
revoke create on schema public from public;
revoke all on database :"base" from public;
grant connect on database :"base" to gestion_app;
SQL
fi

# Neon agrega permisos por defecto para sus propios usuarios, que en otro servidor no existen.
pg_restore --list "$trabajo/base.dump" | grep -vE 'DEFAULT ACL .* (cloud_admin|neon_superuser)$' > "$trabajo/indice.txt"
pg_restore --exit-on-error --single-transaction --no-owner --role=gestion_owner \
  --use-list="$trabajo/indice.txt" --dbname="$BASE" "$trabajo/base.dump"
# La copia no trae las estadísticas: sin ellas, las consultas que recorren toda la escuela (abrir el mes) son muy lentas.
psql -X -q -d "$BASE" -v ON_ERROR_STOP=1 -c analyze

# Mismas tablas y misma cantidad de filas que al sacar la copia
psql -X -q -A -t -F ' ' -d "$BASE" -v ON_ERROR_STOP=1 -o "$trabajo/filas-restauradas.txt" <<'SQL'
select format('select %L, count(*) from %I', tablename, tablename)
from pg_tables where schemaname = 'public' order by tablename \gexec
SQL
if ! diff "$trabajo/filas.txt" "$trabajo/filas-restauradas.txt" >&2; then
  echo "La base restaurada no tiene las mismas filas que la copia." >&2; exit 1
fi

resultado="$(psql -X -q -A -t -d "$BASE" -v ON_ERROR_STOP=1 -f "$R/db/pruebas/pruebas-restauracion.sql")"
echo "$resultado" | grep -E '^[0-9]+\|' >&2
total="$(echo "$resultado" | tail -n 1)"

echo "tablas=$(wc -l < "$trabajo/filas.txt")"
echo "filas=$(awk '{s += $2} END {print s}' "$trabajo/filas.txt")"
echo "comprobaciones_ok=${total%%|*}"
echo "comprobaciones_mal=${total##*|}"
echo "segundos=$((SECONDS - inicio))"
[ "${total##*|}" = 0 ]
