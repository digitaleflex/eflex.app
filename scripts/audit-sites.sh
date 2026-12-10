#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# AUDIT DES SITES DÉPLOYÉS EFLEX
# ═══════════════════════════════════════════════════════════════════════════
# Vérifie, sans rien modifier :
#   1. DNS     : tous les enregistrements A de la zone pointent vers le serveur
#                actuel (l'apex EFLEX_ROOT_DOMAIN sert de référence). Aucun
#                sous-domaine ne doit garder une ancienne IP.
#   2. Coolify : chaque application déployée est en marche.
#   3. HTTPS   : chaque domaine répond (2xx/3xx) avec un certificat Let's
#                Encrypt valide et non expirant sous 14 jours.
#
# Un enregistrement A vers une autre IP est une ERREUR : le wildcard
# *.EFLEX_ROOT_DOMAIN doit suffire, les exceptions manuelles sont la cause des
# pannes silencieuses (ancien serveur, certificat impossible à renouveler).
#
# Variables lues dans l'environnement (ou dans .env.prod s'il existe) :
#   CLOUDFLARE_DNS_API_TOKEN  (optionnel : sans lui, l'audit DNS est ignoré)
#   COOLIFY_API_URL, COOLIFY_API_TOKEN (optionnel : sans eux, l'audit des apps
#                                       et HTTPS est ignoré)
#
# Usage : bash scripts/audit-sites.sh
# Code retour : 0 si tout va bien, 1 si au moins un problème est détecté.
# ═══════════════════════════════════════════════════════════════════════════
set -uo pipefail

ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
# shellcheck source=../config/domains.sh
set -a; . "$ROOT_DIR/config/domains.sh"; set +a

# Charge .env.prod sans l'exécuter (valeurs entre guillemets retirées) et sans
# écraser une variable déjà définie.
if [ -f "$ROOT_DIR/.env.prod" ]; then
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
fi

problems=0
warnings=0
ok()   { printf '  \033[32mOK\033[0m    %s\n' "$*"; }
warn() { printf '  \033[33mATTN\033[0m  %s\n' "$*"; warnings=$((warnings+1)); }
bad()  { printf '  \033[31mERREUR\033[0m %s\n' "$*"; problems=$((problems+1)); }
section() { printf '\n\033[1m%s\033[0m\n' "$*"; }

need() { command -v "$1" >/dev/null 2>&1; }

# IP du serveur actuel : l'apex est la référence (pas d'IP codée en dur).
expected_ip=$(getent ahostsv4 "$EFLEX_ROOT_DOMAIN" 2>/dev/null | awk 'NR==1{print $1}')
[ -n "$expected_ip" ] || expected_ip=$(dig +short "$EFLEX_ROOT_DOMAIN" A 2>/dev/null | head -1)
if [ -z "$expected_ip" ]; then
  echo "Impossible de résoudre $EFLEX_ROOT_DOMAIN : audit interrompu." >&2
  exit 1
fi

# ── 1. DNS ────────────────────────────────────────────────────────────────
section "DNS (zone $EFLEX_ROOT_DOMAIN, serveur attendu $expected_ip)"
if [ -n "${CLOUDFLARE_DNS_API_TOKEN:-}" ] && need jq && need curl; then
  zone_id=$(curl -sS -m 15 -H "Authorization: Bearer $CLOUDFLARE_DNS_API_TOKEN" \
    "https://api.cloudflare.com/client/v4/zones?name=$EFLEX_ROOT_DOMAIN" \
    | jq -r '.result[0].id // empty')
  if [ -z "$zone_id" ]; then
    bad "zone $EFLEX_ROOT_DOMAIN introuvable via l'API Cloudflare (jeton invalide ?)"
  else
    records=$(curl -sS -m 20 -H "Authorization: Bearer $CLOUDFLARE_DNS_API_TOKEN" \
      "https://api.cloudflare.com/client/v4/zones/$zone_id/dns_records?type=A&per_page=200")
    count=0
    while IFS=$'\t' read -r name content; do
      [ -n "$name" ] || continue
      count=$((count+1))
      if [ "$content" = "$expected_ip" ]; then
        ok "$name -> $content"
      else
        bad "$name -> $content (devrait être $expected_ip ; supprimer l'exception, le wildcard suffit)"
      fi
    done < <(printf '%s' "$records" | jq -r '.result[] | [.name, .content] | @tsv')
    [ "$count" -gt 0 ] || warn "aucun enregistrement A trouvé (wildcard absent ?)"
  fi
else
  warn "audit DNS ignoré (CLOUDFLARE_DNS_API_TOKEN absent)"
fi

# ── 2. Applications Coolify + 3. HTTPS/TLS ────────────────────────────────
section "Applications Coolify et HTTPS"
if [ -n "${COOLIFY_API_URL:-}" ] && [ -n "${COOLIFY_API_TOKEN:-}" ] && need jq && need curl; then
  apps=$(curl -sS -m 30 -H "Authorization: Bearer $COOLIFY_API_TOKEN" \
    "$COOLIFY_API_URL/applications" 2>/dev/null)
  if [ -z "$apps" ] || ! printf '%s' "$apps" | jq -e . >/dev/null 2>&1; then
    bad "API Coolify injoignable ($COOLIFY_API_URL)"
  else
    while IFS=$'\t' read -r name status fqdn; do
      [ -n "$name" ] || continue
      case "$status" in
        running*) ok "$name : conteneur $status" ;;
        *)        bad "$name : conteneur $status" ;;
      esac
      # Un fqdn peut contenir plusieurs domaines séparés par des virgules.
      # here-string et non pipe : le pipe consommerait le stdin de la boucle
      # extérieure (lue depuis la liste des applications).
      while IFS= read -r url; do
        [ -n "$url" ] || continue
        host=${url#https://}; host=${host#http://}; host=${host%%/*}
        [ -n "$host" ] || continue
        code=$(curl -sS -m 12 -o /dev/null -w '%{http_code}' "https://$host/" 2>/dev/null)
        case "$code" in
          2*|3*) ok "$host : HTTP $code" ;;
          *)     bad "$host : HTTP ${code:-injoignable}" ;;
        esac
        if need openssl && need timeout; then
          cert=$(echo | timeout 10 openssl s_client -connect "$host:443" -servername "$host" 2>/dev/null \
            | openssl x509 -noout -issuer -enddate 2>/dev/null)
          issuer=$(printf '%s' "$cert" | sed -n 's/^issuer=//p')
          enddate=$(printf '%s' "$cert" | sed -n 's/^notAfter=//p')
          if [ -z "$cert" ]; then
            bad "$host : aucun certificat TLS lisible"
          else
            case "$issuer" in
              *"Let's Encrypt"*) ;;
              *) bad "$host : certificat non Let's Encrypt ($issuer)" ;;
            esac
            if [ -n "$enddate" ]; then
              days=$(( ( $(date -d "$enddate" +%s) - $(date +%s) ) / 86400 ))
              if [ "$days" -lt 14 ]; then
                bad "$host : certificat expire dans $days jour(s)"
              else
                ok "$host : certificat valide ($days jours)"
              fi
            fi
          fi
        fi
      done <<< "$(printf '%s' "$fqdn" | tr ',' '\n')"
    done < <(printf '%s' "$apps" | jq -r '.[] | [.name, (.status // "-"), (.fqdn // "")] | @tsv')
  fi
else
  warn "audit Coolify/HTTPS ignoré (COOLIFY_API_URL ou COOLIFY_API_TOKEN absent)"
fi

# ── Résumé ───────────────────────────────────────────────────────────────
section "Résumé"
if [ "$problems" -eq 0 ]; then
  echo "  Aucun problème détecté${warnings:+ ($warnings avertissement(s))}."
  exit 0
fi
echo "  $problems problème(s) détecté(s), $warnings avertissement(s)."
exit 1
