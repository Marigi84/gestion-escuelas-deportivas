#!/usr/bin/env bash
# Comprueba que la aplicación y la API responden (#146). Lo corre vigilancia.yml.
#   APP y API: direcciones a comprobar. CON_BASE=si: además, que la API llegue a la base.
# Reintenta antes de avisar, para que un corte de segundos no mande un mail.
set -uo pipefail

: "${APP:?Falta APP}" "${API:?Falta API}"
INTENTOS=${INTENTOS:-4}
ESPERA=${ESPERA:-30}
fallas=0

# comprobar <nombre> <dirección> <texto que tiene que traer>
comprobar() {
  local intento cuerpo motivo
  for intento in $(seq 1 "$INTENTOS"); do
    if ! cuerpo=$(curl -fsS --max-time 20 "$2" 2>&1); then
      motivo=$cuerpo
    elif [[ $cuerpo != *"$3"* ]]; then
      motivo="respondió otra cosa"
    else
      echo "- $1: responde." | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
      return
    fi
    [ "$intento" = "$INTENTOS" ] || sleep "$ESPERA"
  done
  echo "::error::$1 no responde ($2): $motivo"
  echo "- **$1: no responde.**" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
  fallas=$((fallas + 1))
}

comprobar "La aplicación" "$APP" '<title>SportGestor</title>'
# Esta ruta no usa la base: consultarla cada 15 minutos la mantendría despierta y gastaría las horas gratis de Neon.
comprobar "La API" "$API/csrf" '"token"'
[ "${CON_BASE:-no}" = si ] && comprobar "La base, a través de la API" "$API/salud" '"UP"'

if [ "$fallas" != 0 ]; then
  echo "::error::Qué hacer: docs/05-arquitectura/incidentes.md"
  exit 1
fi
