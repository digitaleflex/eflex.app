#!/usr/bin/env bash
# Garde-fou du proxy Traefik de production : détecte un renommage des
# entrypoints (http/https au lieu de web/websecure) et restaure la config de
# référence, puis recrée le proxy. Journalise dans LOG et envoie un e-mail
# (Resend) en cas d'alerte ou de réparation, au plus une fois par heure.
#
# Prérequis : copie de référence /data/coolify/proxy/docker-compose.yml.good
# (et dynamic/coolify.yaml.good), accès sudo -n à Docker et à /data/coolify,
# et les variables RESEND_API_KEY / EMAIL_FROM / ADMIN_EMAILS de .env.prod.
# Usage : scripts/guard-proxy.sh [--test-mail] ; cron toutes les 5 min.
set -uo pipefail

PROXY_CONTAINER="${PROXY_CONTAINER:-coolify-proxy}"
HEALTH_URL="${HEALTH_URL:-https://eflex.app/api/health}"
COMPOSE="${COMPOSE:-/data/coolify/proxy/docker-compose.yml}"
DYNAMIC="${DYNAMIC:-/data/coolify/proxy/dynamic/coolify.yaml}"
GOLDEN_COMPOSE="${GOLDEN_COMPOSE:-$COMPOSE.good}"
GOLDEN_DYNAMIC="${GOLDEN_DYNAMIC:-$DYNAMIC.good}"
LOG="${LOG:-/var/log/eflex-proxy-guard.log}"
ENV_FILE="${ENV_FILE:-/home/lesaint/eflex/.env.prod}"
MAIL_STATE="${MAIL_STATE:-/tmp/eflex-proxy-guard.mail}"
MAIL_INTERVAL="${MAIL_INTERVAL:-3600}"
ALERT_EMAIL="${ALERT_EMAIL:-}"

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*" >>"$LOG"; }

env_value() {
  [ -r "$ENV_FILE" ] || return 0
  grep -m1 -E "^$1=" "$ENV_FILE" 2>/dev/null | cut -d= -f2- \
    | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}

send_mail() {
  local force=0 subject body now last=0 to key from admins
  if [ "${1:-}" = "--force" ]; then force=1; shift; fi
  subject="$1" body="$2"
  now="$(date +%s)"
  [ -f "$MAIL_STATE" ] && last="$(cat "$MAIL_STATE" 2>/dev/null || echo 0)"
  case "$last" in ''|*[!0-9]*) last=0 ;; esac
  if [ "$force" -eq 0 ] && [ $((now - last)) -lt "$MAIL_INTERVAL" ]; then
    return 0
  fi
  key="$(env_value RESEND_API_KEY)"
  from="$(env_value EMAIL_FROM)"
  admins="$(env_value ADMIN_EMAILS)"
  to="${ALERT_EMAIL:-$admins}"
  to="${to%%,*}"
  [ -n "$key" ] && [ -n "$from" ] && [ -n "$to" ] || return 0
  if jq -n --arg from "$from" --arg to "$to" --arg subject "$subject" --arg text "$body" \
      '{from:$from,to:[$to],subject:$subject,text:$text}' \
    | curl -fsS --max-time 20 -X POST https://api.resend.com/emails \
        -H "Authorization: Bearer $key" \
        -H 'Content-Type: application/json' \
        --data @- >/dev/null; then
    printf '%s\n' "$now" >"$MAIL_STATE"
  fi
}

alert() {
  log "$*"
  send_mail "E-FLEX proxy : alerte" "$*"
}

if [ "${1:-}" = "--test-mail" ]; then
  send_mail --force "E-FLEX proxy : test d'alerte" \
    "Test du garde-fou proxy sur $(hostname), $(date -u +%FT%TZ). Si vous recevez ce message, les alertes e-mail fonctionnent."
  exit $?
fi

# Un seul garde à la fois.
exec 9>/tmp/eflex-proxy-guard.lock
flock -n 9 || exit 0

cmd="$(docker inspect "$PROXY_CONTAINER" --format '{{json .Config.Cmd}}' 2>/dev/null)" || {
  alert "ALERTE: conteneur $PROXY_CONTAINER introuvable"
  exit 1
}

bad=0
grep -q -- 'entrypoints\.web\.address' <<<"$cmd" || bad=1
grep -q -- 'entrypoints\.websecure\.address' <<<"$cmd" || bad=1
grep -q -- 'entrypoints\.http\.address' <<<"$cmd" && bad=1
grep -q -- 'entrypoints\.https\.address' <<<"$cmd" && bad=1

if [ "$bad" -ne 0 ]; then
  alert "RÉPARATION: entrypoints Traefik invalides (attendu web/websecure)"
  if [ ! -r "$GOLDEN_COMPOSE" ]; then
    alert "ALERTE: copie de référence absente: $GOLDEN_COMPOSE"
    exit 1
  fi
  sudo -n cp "$GOLDEN_COMPOSE" "$COMPOSE" || { alert "ALERTE: copie de $COMPOSE impossible"; exit 1; }
  if [ -r "$GOLDEN_DYNAMIC" ]; then
    sudo -n cp "$GOLDEN_DYNAMIC" "$DYNAMIC" || alert "ALERTE: copie de $DYNAMIC impossible"
  fi
  sudo -n docker compose -f "$COMPOSE" up -d >>"$LOG" 2>&1 || { alert "ALERTE: recréation du proxy échouée"; exit 1; }
  sleep 8
  alert "RÉPARATION: proxy recréé"
fi

code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$HEALTH_URL" || echo 000)"
if [ "$code" != "200" ]; then
  alert "ALERTE: $HEALTH_URL répond $code (proxy non réparé automatiquement)"
  exit 1
fi

exit 0
