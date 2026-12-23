#!/usr/bin/env bash
# Vérifie le proxy Traefik de production et le portail.
#
# Garde-fou : les routeurs Coolify et EFLEX référencent les entrypoints
# `web` (:80) et `websecure` (:443). Renommer ces entrypoints (`http`/`https`)
# casse TOUS les sites derrière Traefik (404 partout), sans arrêter les
# conteneurs : docker ps reste vert, seul le proxy répond 404.
#
# Usage : scripts/check-proxy-entrypoints.sh
# Sortie 0 si tout va bien, 1 sinon. Ne modifie rien.
set -euo pipefail

PROXY_CONTAINER="${PROXY_CONTAINER:-coolify-proxy}"
HEALTH_URL="${HEALTH_URL:-https://eflex.app/api/health}"
failed=0

error() { printf 'ERREUR: %s\n' "$*" >&2; failed=1; }

if ! docker inspect "$PROXY_CONTAINER" >/dev/null 2>&1; then
  error "conteneur $PROXY_CONTAINER introuvable"
else
  cmd="$(docker inspect "$PROXY_CONTAINER" --format '{{json .Config.Cmd}}')"
  for ep in web websecure; do
    if ! grep -q -- "entrypoints\.$ep\.address" <<<"$cmd"; then
      error "entrypoint Traefik « $ep » absent de $PROXY_CONTAINER"
    fi
  done
  for ep in http https; do
    if grep -q -- "entrypoints\.$ep\.address" <<<"$cmd"; then
      error "entrypoint « $ep » présent : les routeurs attendent web/websecure"
    fi
  done
  if ! docker ps --filter "name=$PROXY_CONTAINER" --filter health=healthy --format '{{.Names}}' | grep -qx "$PROXY_CONTAINER"; then
    error "$PROXY_CONTAINER n'est pas healthy"
  fi
fi

code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$HEALTH_URL" || echo 000)"
if [ "$code" != "200" ]; then
  error "$HEALTH_URL répond $code au lieu de 200"
fi

if [ "$failed" -eq 0 ]; then
  echo "OK: proxy Traefik (web/websecure) et $HEALTH_URL répondent correctement."
fi
exit "$failed"
