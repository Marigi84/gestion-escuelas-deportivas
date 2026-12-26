#!/usr/bin/env bash
# Crea bases de prueba desde cero como en producción y corre las pruebas SQL de la base.
# Uso: PGHOST=... PGPORT=... PGUSER=<administrador> PGPASSWORD=... backend/scripts/probar-base.sh
# Falla (código distinto de 0) si una migración falla o si alguna prueba da MAL.
set -euo pipefail
R="$(cd "$(dirname "$0")/.." && pwd)"
MIG="$R/db/migraciones"
DEMO="$R/db/datos-prueba/V100__datos_ficticios.sql"
PRU="$R/db/pruebas"
CLAVE_OWNER="prueba-owner-$RANDOM"
CLAVE_APP="prueba-app-$RANDOM"
fallas=0

preparar() { # $1 = con datos ficticios (si|no)
  psql -q -d postgres -c "drop database if exists gestion_prueba" -c "drop role if exists gestion_app" -c "drop role if exists gestion_owner" -c "create database gestion_prueba"
  psql -q -d gestion_prueba -v ON_ERROR_STOP=1 -v base=gestion_prueba -v clave_owner="$CLAVE_OWNER" -v clave_app="$CLAVE_APP" -f "$R/scripts/crear-usuarios.sql"
  local archivos
  archivos="$(cd "$MIG" && ls V*.sql | sort -V | sed "s|^|$MIG/|")"
  [ "$1" = si ] && archivos="$archivos"$'\n'"$DEMO"
  archivos="$archivos"$'\n'"$(ls "$MIG"/R__*.sql)" # Las repetibles van al final, como en Flyway
  for f in $archivos; do
    PGUSER=gestion_owner PGPASSWORD="$CLAVE_OWNER" psql -q -d gestion_prueba -v ON_ERROR_STOP=1 --single-transaction -f "$f"
  done
}

correr() { # $1 = archivo de pruebas
  local salida mal
  salida="$(psql -q -A -t -d gestion_prueba -f "$PRU/$1" 2>&1)"
  echo "$salida" | grep -E '^[0-9]+\|(OK|MAL)' || true
  mal="$(echo "$salida" | tail -n 1 | cut -d'|' -f2)"
  echo "$1: $(echo "$salida" | tail -n 1 | cut -d'|' -f1) OK, ${mal:-?} MAL"
  if [ "${mal:-1}" != "0" ]; then fallas=$((fallas + 1)); fi
}

preparar_restaurada() { # Lo que las comprobaciones de una base restaurada esperan de Flyway
  PGUSER=gestion_owner PGPASSWORD="$CLAVE_OWNER" psql -q -d gestion_prueba -v ON_ERROR_STOP=1 \
    -c "create table flyway_schema_history (success boolean not null)" -c "insert into flyway_schema_history values (true)"
}

echo "== Restricciones (base vacía) =="
preparar no
correr pruebas-restricciones.sql

for p in pruebas-seguridad.sql pruebas-anonimizacion.sql; do
  echo "== $p (con datos ficticios) =="
  preparar si
  correr "$p"
done

# Tienen que servir con datos y también en producción recién publicada: sin escuelas y con el superadministrador.
echo "== pruebas-restauracion.sql (con datos ficticios) =="
preparar si
preparar_restaurada
correr pruebas-restauracion.sql
echo "== pruebas-restauracion.sql (producción sin escuelas) =="
preparar no
preparar_restaurada
psql -q -d gestion_prueba -v ON_ERROR_STOP=1 -c "insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena) values ('super@ejemplo.test', true, 'activo', true, 'sin-contrasena', 0, false)"
correr pruebas-restauracion.sql

psql -q -d postgres -c "drop database if exists gestion_prueba" -c "drop role if exists gestion_app" -c "drop role if exists gestion_owner"
if [ "$fallas" -ne 0 ]; then echo "Fallaron $fallas archivos de pruebas"; exit 1; fi
echo "Todas las pruebas de la base pasaron"
