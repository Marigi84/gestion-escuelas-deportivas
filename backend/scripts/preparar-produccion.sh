#!/usr/bin/env bash
# Deja lista la base de producción después de las migraciones (#50). Se puede repetir sin problema.
#   1. Frena la publicación si la base tiene los datos ficticios: sus contraseñas son públicas.
#   2. Crea el superadministrador, si todavía no hay ninguno, sin contraseña: la elige con "Olvidé mi contraseña".
#
# Uso: PGHOST=... PGDATABASE=gestion PGUSER=gestion_owner PGPASSWORD=... SUPERADMIN_MAIL=... \
#        backend/scripts/preparar-produccion.sh
# SUPERADMIN_MAIL es un secreto: el registro de GitHub Actions es público. Nunca se imprime.
set -euo pipefail
: "${SUPERADMIN_MAIL:?Falta SUPERADMIN_MAIL}"

if [ "$(psql -qAtX -c "select count(*) from flyway_schema_history where version = '100'")" != "0" ]; then
  echo "::error::La base tiene los datos ficticios (V100). Producción necesita una base limpia (ver docs/05-arquitectura/publicacion.md)."
  exit 1
fi

# El valor guardado como contraseña no es un hash de BCrypt: con él no se puede ingresar.
creado=$(psql -qAtX -v ON_ERROR_STOP=1 -v mail="$SUPERADMIN_MAIL" <<'SQL'
insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena)
  select trim(:'mail'), true, 'activo', true, 'sin-contrasena', 0, false
  where not exists (select 1 from usuario where es_superadmin)
  returning 'si';
SQL
)
if [ "$creado" = "si" ]; then
  echo "Superadministrador creado. Tiene que elegir su contraseña con \"Olvidé mi contraseña\"."
else
  echo "Ya había un superadministrador: no se toca nada."
fi
