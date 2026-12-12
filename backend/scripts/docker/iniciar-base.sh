#!/bin/bash
# Se ejecuta UNA sola vez, cuando el contenedor de PostgreSQL crea la base desde cero
# (la imagen oficial lo corre desde /docker-entrypoint-initdb.d/). Crea los usuarios gestion_owner
# y gestion_app con el mismo script que se usa en cualquier servidor: ../crear-usuarios.sql.
# Las contraseñas llegan por variables de entorno (ver .env.example); no se escriben acá.
set -euo pipefail

: "${DB_OWNER_PASSWORD:?Falta DB_OWNER_PASSWORD}"
: "${DB_APP_PASSWORD:?Falta DB_APP_PASSWORD}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v base="$POSTGRES_DB" \
  -v clave_owner="$DB_OWNER_PASSWORD" \
  -v clave_app="$DB_APP_PASSWORD" \
  -f /scripts/crear-usuarios.sql
