#!/bin/bash
# ==============================================================================
# Script d'invalidation et de gestion du cache DNS pour ORQELYA
# Gère l'enregistrement A de orqelya.eflex.app via l'API Cloudflare
# ==============================================================================
set -euo pipefail

# Charger les variables depuis .env.prod s'il existe (extraction propre pour eviter les caracteres speciaux)
ENV_FILE="/home/lesaint/eflex/.env.prod"
if [[ -f "$ENV_FILE" ]]; then
  CLOUDFLARE_TOKEN=$(grep -E '^CLOUDFLARE_DNS_API_TOKEN=' "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
  ZONE_NAME=$(grep -E '^PORTAL_DOMAIN=' "$ENV_FILE" | cut -d'=' -f2- | tr -d '"' || true)
fi

CLOUDFLARE_TOKEN="${CLOUDFLARE_DNS_API_TOKEN:-${CLOUDFLARE_TOKEN:-}}"
ZONE_NAME="${PORTAL_DOMAIN:-${ZONE_NAME:-eflex.app}}"
DOMAIN="orqelya.${ZONE_NAME}"
TARGET_IP="169.58.240.214"
TTL=1

if [[ -z "$CLOUDFLARE_TOKEN" ]]; then
  echo "ERREUR: CLOUDFLARE_DNS_API_TOKEN non défini dans $ENV_FILE"
  exit 1
fi

# Récupérer l'ID de la zone
get_zone_id() {
  curl -s -X GET "https://api.cloudflare.com/client/v4/zones?name=${ZONE_NAME}" \
    -H "Authorization: Bearer ${CLOUDFLARE_TOKEN}" \
    -H "Content-Type: application/json" | \
    python3 -c "import json,sys; d=json.load(sys.stdin); print(d['result'][0]['id'] if d.get('success') and d.get('result') else '')"
}

# Récupérer l'ID de l'enregistrement DNS existant
get_record_id() {
  local zone_id="$1"
  curl -s -X GET "https://api.cloudflare.com/client/v4/zones/${zone_id}/dns_records?name=${DOMAIN}&type=A" \
    -H "Authorization: Bearer ${CLOUDFLARE_TOKEN}" \
    -H "Content-Type: application/json" | \
    python3 -c "import json,sys; d=json.load(sys.stdin); print(d['result'][0]['id'] if d.get('success') and d.get('result') else '')"
}

# Récupérer l'IP actuelle dans Cloudflare
get_current_ip() {
  local zone_id="$1"
  local record_id="$2"
  curl -s -X GET "https://api.cloudflare.com/client/v4/zones/${zone_id}/dns_records/${record_id}" \
    -H "Authorization: Bearer ${CLOUDFLARE_TOKEN}" \
    -H "Content-Type: application/json" | \
    python3 -c "import json,sys; d=json.load(sys.stdin); print(d['result']['content'] if d.get('success') and d.get('result') else 'UNKNOWN')"
}

# Mettre à jour l'enregistrement DNS
update_dns() {
  local zone_id="$1"
  local record_id="$2"
  echo "Mise à jour de ${DOMAIN} vers ${TARGET_IP} (TTL=${TTL}s)..."
  curl -s -X PATCH "https://api.cloudflare.com/client/v4/zones/${zone_id}/dns_records/${record_id}" \
    -H "Authorization: Bearer ${CLOUDFLARE_TOKEN}" \
    -H "Content-Type: application/json" \
    --data "{\"type\":\"A\",\"name\":\"${DOMAIN}\",\"content\":\"${TARGET_IP}\",\"ttl\":${TTL},\"proxied\":false}" | \
    python3 -c "import json,sys; d=json.load(sys.stdin); print('SUCCES' if d.get('success') else 'ECHEC: ' + str(d.get('errors')))"
}

# Vérifier la résolution DNS locale
check_local_dns() {
  echo "=== Verification DNS locale ==="
  local resolved
  resolved=$(dig "${DOMAIN}" A +short 2>/dev/null | head -1 || echo "ECHEC")
  echo "  DNS local resout ${DOMAIN} vers: ${resolved}"
  if [[ "${resolved}" == "${TARGET_IP}" ]]; then
    echo "  OK: IP correcte"
  else
    echo "  ATTENTION: IP differente de ${TARGET_IP} (propagation en cours ou cache)"
  fi
}

# Vérifier via Cloudflare (1.1.1.1)
check_cloudflare_dns() {
  echo "=== Verification via Cloudflare 1.1.1.1 ==="
  local resolved
  resolved=$(dig @1.1.1.1 "${DOMAIN}" A +short 2>/dev/null | head -1 || echo "ECHEC")
  echo "  Cloudflare resout ${DOMAIN} vers: ${resolved}"
  if [[ "${resolved}" == "${TARGET_IP}" ]]; then
    echo "  OK: IP correcte"
  else
    echo "  ATTENTION: IP differente de ${TARGET_IP}"
  fi
}

# Tester l'accessibilite HTTPS
check_https() {
  echo "=== Test HTTPS ==="
  local code
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "https://${DOMAIN}/" 2>/dev/null || echo "000")
  echo "  Code HTTP: ${code}"
  if [[ "${code}" == "200" ]]; then
    echo "  OK: Site accessible en HTTPS"
  else
    echo "  ECHEC: Site non accessible (code ${code})"
  fi
}

# Vérifier le certificat TLS
check_tls() {
  echo "=== Verification certificat TLS ==="
  local cert_info
  cert_info=$(echo | openssl s_client -connect "${DOMAIN}:443" -servername "${DOMAIN}" 2>/dev/null | openssl x509 -noout -subject -dates 2>/dev/null || echo "ECHEC")
  echo "  ${cert_info}"
}

# ==============================================================================
# Menu principal
# ==============================================================================
case "${1:-status}" in
  status)
    echo "=== Statut DNS pour ${DOMAIN} ==="
    ZONE_ID=$(get_zone_id)
    if [[ -z "${ZONE_ID}" ]]; then
      echo "ECHEC: Impossible de trouver la zone ${ZONE_NAME}"
      exit 1
    fi
    RECORD_ID=$(get_record_id "${ZONE_ID}")
    if [[ -z "${RECORD_ID}" ]]; then
      echo "ECHEC: Aucun enregistrement A trouvé pour ${DOMAIN}"
      exit 1
    fi
    CURRENT_IP=$(get_current_ip "${ZONE_ID}" "${RECORD_ID}")
    echo "  Enregistrement: ${DOMAIN} A ${CURRENT_IP} (TTL: 1s, proxied: false)"
    echo "  IP cible attendue: ${TARGET_IP}"
    if [[ "${CURRENT_IP}" == "${TARGET_IP}" ]]; then
      echo "  Statut: OK - IP correcte"
    else
      echo "  Statut: MISE A JOUR REQUISE"
    fi
    echo ""
    check_local_dns
    echo ""
    check_cloudflare_dns
    echo ""
    check_https
    echo ""
    check_tls
    ;;
  update|fix)
    echo "=== Mise a jour DNS pour ${DOMAIN} ==="
    ZONE_ID=$(get_zone_id)
    if [[ -z "${ZONE_ID}" ]]; then
      echo "ECHEC: Impossible de trouver la zone ${ZONE_NAME}"
      exit 1
    fi
    RECORD_ID=$(get_record_id "${ZONE_ID}")
    if [[ -z "${RECORD_ID}" ]]; then
      echo "ECHEC: Aucun enregistrement A trouvé pour ${DOMAIN}"
      exit 1
    fi
    update_dns "${ZONE_ID}" "${RECORD_ID}"
    echo ""
    check_cloudflare_dns
    ;;
  flush)
    echo "=== Vidage cache DNS local ==="
    if command -v systemd-resolve &>/dev/null; then
      sudo systemd-resolve --flush-caches 2>/dev/null || true
      echo "Cache systemd-resolve vide"
    elif command -v resolvectl &>/dev/null; then
      sudo resolvectl flush-caches 2>/dev/null || true
      echo "Cache resolvectl vide"
    elif command -v dscacheutil &>/dev/null; then
      sudo dscacheutil -flushcache 2>/dev/null || true
      echo "Cache MacOS vide"
    else
      echo "Aucun outil de vidage cache trouve (ce script tourne sur le serveur)"
    fi
    ;;
  *)
    echo "Usage: $0 {status|update|fix|flush}"
    echo "  status  - Verifie l'etat du DNS, HTTPS et TLS"
    echo "  update  - Met a jour l'enregistrement A vers l'IP cible"
    echo "  fix     - Alias de update"
    echo "  flush   - Vide le cache DNS local (serveur uniquement)"
    exit 1
    ;;
esac
