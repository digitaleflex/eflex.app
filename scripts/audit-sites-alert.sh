#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# AUDIT DES SITES + ALERTE E-MAIL
# ═══════════════════════════════════════════════════════════════════════════
# Lance scripts/audit-sites.sh, conserve le rapport dans un journal local et,
# en cas de problème, envoie le rapport par e-mail via Resend
# (RESEND_API_KEY / EMAIL_FROM / ADMIN_EMAILS de .env.prod).
#
# Prévu pour une exécution planifiée (cron hebdomadaire). Sans problème, aucune
# alerte n'est envoyée. Code retour = celui de l'audit.
#
# Usage : bash scripts/audit-sites-alert.sh
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)

# Charge .env.prod sans l'exécuter, sans écraser l'environnement existant.
load_env() {
  [ -f "$ROOT_DIR/.env.prod" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|\#*) continue;; esac
    key=${line%%=*}
    case "$key" in [A-Za-z_][A-Za-z0-9_]*) ;; *) continue;; esac
    val=${line#*=}
    case "$val" in
      \"*\") val=${val#\"}; val=${val%\"} ;;
      \'*\') val=${val#\'}; val=${val%\'} ;;
    esac
    [ -n "${!key+x}" ] || export "$key=$val"
  done < "$ROOT_DIR/.env.prod"
}

log_dir="${XDG_STATE_HOME:-$HOME/.local/state}/eflex"
mkdir -p "$log_dir"
log_file="$log_dir/audit-sites.log"

# Capture du rapport (codes couleur compris) et du code retour.
report=$(bash "$ROOT_DIR/scripts/audit-sites.sh" 2>&1)
status=$?

{
  printf '===== %s (exit=%s) =====\n' "$(date -Is)" "$status"
  printf '%s\n\n' "$report"
} >> "$log_file"
tail -n 4000 "$log_file" > "$log_file.tmp" && mv "$log_file.tmp" "$log_file"

if [ "$status" -eq 0 ]; then
  exit 0
fi

load_env
if [ -z "${RESEND_API_KEY:-}" ] || [ -z "${EMAIL_FROM:-}" ] || [ -z "${ADMIN_EMAILS:-}" ]; then
  echo "Audit en échec mais alerte e-mail impossible (RESEND_API_KEY, EMAIL_FROM ou ADMIN_EMAILS absent)." >&2
  exit "$status"
fi
if ! command -v jq >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
  echo "Audit en échec mais jq/curl absent : pas d'alerte e-mail." >&2
  exit "$status"
fi

# Rapport lisible (sans séquences ANSI).
plain=$(printf '%s' "$report" | sed -e 's/\x1b\[[0-9;]*m//g')
to_json=$(printf '%s' "$ADMIN_EMAILS" | tr ', ' '\n\n' | sed '/^$/d' \
  | jq -R . | jq -s .)
payload=$(jq -n \
  --arg from "$EMAIL_FROM" \
  --arg subject "[EFLEX] Audit des sites : problème détecté sur $(hostname -f 2>/dev/null || hostname)" \
  --arg text "$plain" \
  --argjson to "$to_json" \
  '{from: $from, to: $to, subject: $subject, text: $text}')

http=$(curl -sS -m 30 -o /dev/null -w '%{http_code}' \
  -X POST https://api.resend.com/emails \
  -H "Authorization: Bearer $RESEND_API_KEY" \
  -H 'Content-Type: application/json' \
  --data "$payload" 2>/dev/null)
if [ "$http" != "200" ] && [ "$http" != "201" ]; then
  echo "Échec de l'envoi de l'alerte e-mail (HTTP $http)." >&2
fi
exit "$status"
