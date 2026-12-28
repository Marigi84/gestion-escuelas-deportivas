#!/usr/bin/env bash
# Levanta una base PostgreSQL 16 para las pruebas de punta a punta contra el backend REAL (#39):
# crea los usuarios, aplica las migraciones y los datos ficticios (V100 en adelante), como gestion_owner.
# Es lo mismo que hace `docker compose up -d` (compose.yaml), pero sin Flyway ni SeaweedFS y en otro
# puerto, para no pisar el entorno de desarrollo.
#
#   frontend/app/e2e/preparar-base-real.sh          # crea (o recrea) el contenedor y la base
#   docker rm -f gestion-e2e-base                   # la apaga y la borra
#
# Variables: IMAGEN_POSTGRES (por defecto postgres:16; si Docker Hub limita las descargas, usar
# mirror.gcr.io/library/postgres:16), CONTENEDOR_BASE y BASE_E2E_PUERTO (por defecto 55432).
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/../../.." && pwd)"
BACKEND="$RAIZ/backend"
IMAGEN="${IMAGEN_POSTGRES:-postgres:16}"
CONTENEDOR="${CONTENEDOR_BASE:-gestion-e2e-base}"
PUERTO="${BASE_E2E_PUERTO:-55432}"
CLAVE_ADMIN="e2e-admin"
CLAVE_OWNER="e2e-owner"
CLAVE_APP="e2e-app"

docker rm -f "$CONTENEDOR" > /dev/null 2>&1 || true
docker run -d --name "$CONTENEDOR" -e POSTGRES_PASSWORD="$CLAVE_ADMIN" -e POSTGRES_DB=gestion -e TZ=UTC \
  -p "127.0.0.1:$PUERTO:5432" "$IMAGEN" > /dev/null

# El contenedor reinicia el servidor una vez al terminar de crear la base: se espera a que responda por red.
for _ in $(seq 1 60); do
  if docker exec "$CONTENEDOR" pg_isready -q -h 127.0.0.1 -U postgres -d gestion 2> /dev/null; then break; fi
  sleep 1
done
sleep 2
docker exec "$CONTENEDOR" pg_isready -h 127.0.0.1 -U postgres -d gestion > /dev/null

docker cp "$BACKEND/scripts/crear-usuarios.sql" "$CONTENEDOR:/tmp/crear-usuarios.sql"
docker exec "$CONTENEDOR" psql -q -v ON_ERROR_STOP=1 -U postgres -d gestion \
  -v base=gestion -v clave_owner="$CLAVE_OWNER" -v clave_app="$CLAVE_APP" -f /tmp/crear-usuarios.sql

archivos="$(cd "$BACKEND/db/migraciones" && ls V*.sql | sort -V | sed "s|^|$BACKEND/db/migraciones/|")"
archivos="$archivos"$'\n'"$(ls "$BACKEND"/db/datos-prueba/V*.sql | sort -V)"$'\n'"$(ls "$BACKEND"/db/migraciones/R__*.sql)"
for archivo in $archivos; do
  docker cp "$archivo" "$CONTENEDOR:/tmp/migracion.sql"
  docker exec -e PGPASSWORD="$CLAVE_OWNER" "$CONTENEDOR" psql -q -v ON_ERROR_STOP=1 --single-transaction \
    -h 127.0.0.1 -U gestion_owner -d gestion -f /tmp/migracion.sql
  echo "aplicada $(basename "$archivo")"
done

cat <<TEXTO

Base lista en el contenedor "$CONTENEDOR" (puerto $PUERTO). Para el backend:

  cd backend
  ENTORNO=local PORT=3000 DATABASE_URL=postgresql://gestion_app:$CLAVE_APP@localhost:$PUERTO/gestion npm run dev

TEXTO
