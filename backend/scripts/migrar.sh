#!/usr/bin/env bash
# Aplica las migraciones de db/migraciones con Flyway (ADR-016), conectándose como gestion_owner.
# Usa la imagen oficial de Flyway, así que solo hace falta Docker.
#
# Uso:
#   FLYWAY_URL=jdbc:postgresql://localhost:5432/gestion FLYWAY_USER=gestion_owner FLYWAY_PASSWORD=... \
#     backend/scripts/migrar.sh [--con-datos-prueba]
#
# --con-datos-prueba también carga los datos ficticios (V100). Nunca se usa en producción.
# En Neon, la dirección es la conexión DIRECTA (sin "-pooler") y termina en ?sslmode=require.
set -euo pipefail
R="$(cd "$(dirname "$0")/.." && pwd)"
: "${FLYWAY_URL:?Falta FLYWAY_URL}"
: "${FLYWAY_USER:?Falta FLYWAY_USER}"
: "${FLYWAY_PASSWORD:?Falta FLYWAY_PASSWORD}"
IMAGEN="${IMAGEN_FLYWAY:-flyway/flyway:12}"

ubicaciones="filesystem:/flyway/db/migraciones"
fuera_de_orden=false
if [ "${1:-}" = "--con-datos-prueba" ]; then
  ubicaciones="$ubicaciones,filesystem:/flyway/db/datos-prueba"
  # Los datos ficticios (V100) ya están aplicados cuando llega una migración nueva (V10, V11...): sin esto
  # Flyway la rechaza por tener un número menor. En producción, sin V100, el orden sigue siendo estricto.
  fuera_de_orden=true
fi

docker run --rm --network host \
  -v "$R/db:/flyway/db:ro" \
  -e FLYWAY_URL -e FLYWAY_USER -e FLYWAY_PASSWORD \
  -e FLYWAY_LOCATIONS="$ubicaciones" \
  -e FLYWAY_OUT_OF_ORDER="$fuera_de_orden" \
  -e FLYWAY_VALIDATE_MIGRATION_NAMING=true \
  "$IMAGEN" migrate
