#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# Séquestre de la clé de chiffrement des variables (ENV_ENCRYPTION_KEY)
# ═══════════════════════════════════════════════════════════════════════════
# La clé vit dans `.env.prod` (jamais commité). Si elle est perdue, toutes les
# variables d'environnement chiffrées de tous les projets sont illisibles
# définitivement. Ce script organise le séquestre sans jamais afficher la clé :
#
#   init    génère la phrase de séquestre (affichée UNE fois, à sceller sur
#           papier en 2 lieux) et prépare le fichier de travail.
#   seal    chiffre la clé live vers le coffre (2 copies indépendantes).
#   verify  contrôle d'intégrité SANS déchiffrement (empreintes + présence).
#   drill   exercice annuel : déchiffre une copie et compare à la clé live.
#
# Chiffrement : openssl AES-256-CBC + PBKDF2 (600 000 itérations). Seules des
# empreintes SHA-256 sont consignées dans l'inventaire (irréversibles).
#
# Variables (toutes facultatives) :
#   EFLEX_ENV_FILE            .env.prod (déf. <repo>/.env.prod)
#   EFLEX_ESCROW_DIR          coffre (déf. /home/fantome/backups/eflex/escrow)
#   EFLEX_ESCROW_PASSPHRASE_FILE
#                             fichier 600 contenant la phrase de séquestre
#                             (déf. /root/.eflex-escrow-passphrase)
#
# Usage :
#   sudo bash scripts/key-escrow.sh init
#   sudo bash scripts/key-escrow.sh seal
#   sudo bash scripts/key-escrow.sh verify
#   sudo bash scripts/key-escrow.sh drill   # exercice annuel, avec la phrase scellée
# ═══════════════════════════════════════════════════════════════════════════
set -Eeuo pipefail
umask 077

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${EFLEX_ENV_FILE:-$REPO_DIR/.env.prod}"
ESCROW_DIR="${EFLEX_ESCROW_DIR:-/home/fantome/backups/eflex/escrow}"
PASSPHRASE_FILE="${EFLEX_ESCROW_PASSPHRASE_FILE:-/root/.eflex-escrow-passphrase}"
INVENTORY="$ESCROW_DIR/escrow.inventory"
COPY_A="$ESCROW_DIR/env-encryption-key.a.enc"
COPY_B="$ESCROW_DIR/env-encryption-key.b.enc"

log() {
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

fail() {
  log "[ERREUR] $*"
  exit 1
}

require_tools() {
  local tool
  for tool in openssl sha256sum date; do
    command -v "$tool" >/dev/null 2>&1 || fail "outil requis introuvable : $tool"
  done
}

# Lit une variable dans un fichier .env sans l'exporter ni afficher sa valeur.
read_env_var() {
  local key="$1" file="${2:-$ENV_FILE}" line=""
  [ -r "$file" ] || return 0
  line="$(grep -E "^[[:space:]]*${key}=" "$file" 2>/dev/null | tail -n1)" || return 0
  local val="${line#*=}"
  val="${val%$'\r'}"
  if [[ "$val" =~ ^\"(.*)\"$ ]]; then
    val="${BASH_REMATCH[1]}"
  elif [[ "$val" =~ ^\'(.*)\'$ ]]; then
    val="${BASH_REMATCH[1]}"
  fi
  printf '%s' "$val"
}

fingerprint() {
  # Empreinte SHA-256 d'une valeur lue sur stdin. Irréversible : consignable.
  sha256sum | awk '{print $1}'
}

read_live_key() {
  local key
  key="$(read_env_var ENV_ENCRYPTION_KEY)"
  [ -n "$key" ] || fail "ENV_ENCRYPTION_KEY absente ou illisible dans $ENV_FILE"
  printf '%s' "$key"
}

read_passphrase() {
  [ -r "$PASSPHRASE_FILE" ] || fail "phrase de séquestre illisible : $PASSPHRASE_FILE (lancez 'init' puis scellez-la)"
  local pass
  pass="$(cat -- "$PASSPHRASE_FILE")"
  [ -n "$pass" ] || fail "phrase de séquestre vide : $PASSPHRASE_FILE"
  printf '%s' "$pass"
}

encrypt_copy() {
  local dest="$1"
  # La clé live transite par stdin uniquement, jamais en argv ni en clair sur disque.
  read_live_key | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 \
    -pass "file:$PASSPHRASE_FILE" -out "$dest" 2>/dev/null \
    || fail "chiffrement impossible vers $dest"
  chmod 600 "$dest"
}

cmd_init() {
  if [ -e "$PASSPHRASE_FILE" ]; then
    fail "le fichier existe déjà : $PASSPHRASE_FILE (ne jamais le régénérer sans resceller)"
  fi
  install -d -m 700 -- "$(dirname "$PASSPHRASE_FILE")" 2>/dev/null || true
  openssl rand -base64 32 >"$PASSPHRASE_FILE" || fail "génération impossible"
  chmod 600 "$PASSPHRASE_FILE"
  install -d -m 700 -- "$ESCROW_DIR" || fail "coffre inaccessible : $ESCROW_DIR"
  log "phrase de séquestre générée dans $PASSPHRASE_FILE (600)."
  log "==== À SCELLER MAINTENANT (affiché une seule fois) ===="
  cat -- "$PASSPHRASE_FILE"
  log "======================================================="
  log "Recopiez-la sur papier en 2 enveloppes scellées, 2 lieux distincts."
  log "Ne la commitez jamais, ne la photographiez pas."
}

cmd_seal() {
  local live fp tmp_a tmp_b
  live="$(read_live_key)"
  fp="$(printf '%s' "$live" | fingerprint)"
  live=""
  install -d -m 700 -- "$ESCROW_DIR" || fail "coffre inaccessible : $ESCROW_DIR"
  read_passphrase >/dev/null
  tmp_a="$ESCROW_DIR/.seal-a.tmp"
  tmp_b="$ESCROW_DIR/.seal-b.tmp"
  read_live_key | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 \
    -pass "file:$PASSPHRASE_FILE" -out "$tmp_a" 2>/dev/null || fail "chiffrement copie A impossible"
  read_live_key | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 \
    -pass "file:$PASSPHRASE_FILE" -out "$tmp_b" 2>/dev/null || fail "chiffrement copie B impossible"
  chmod 600 "$tmp_a" "$tmp_b"
  mv -f -- "$tmp_a" "$COPY_A"
  mv -f -- "$tmp_b" "$COPY_B"
  {
    printf 'sealed_at=%s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
    printf 'key_fingerprint_sha256=%s\n' "$fp"
    printf 'copy_a=%s\n' "$(basename "$COPY_A")"
    printf 'copy_b=%s\n' "$(basename "$COPY_B")"
    printf 'copy_a_sha256=%s\n' "$(sha256sum -- "$COPY_A" | awk '{print $1}')"
    printf 'copy_b_sha256=%s\n' "$(sha256sum -- "$COPY_B" | awk '{print $1}')"
  } >"$INVENTORY"
  chmod 600 "$INVENTORY"
  log "séquestre scellé : 2 copies indépendantes + inventaire (empreintes seules)."
  log "Vérifiez avec : bash scripts/key-escrow.sh verify"
}

cmd_verify() {
  [ -r "$INVENTORY" ] || fail "inventaire introuvable : $INVENTORY (lancez 'seal')"
  [ -r "$COPY_A" ] || fail "copie A manquante : $COPY_A"
  [ -r "$COPY_B" ] || fail "copie B manquante : $COPY_B"
  local live fp recorded
  live="$(read_live_key)"
  fp="$(printf '%s' "$live" | fingerprint)"
  live=""
  recorded="$(grep -E '^key_fingerprint_sha256=' "$INVENTORY" | cut -d= -f2)"
  [ "$fp" = "$recorded" ] || fail "DÉRIVE : la clé live ne correspond plus au séquestre (rotation non rescellée ?)"
  log "clé live conforme au séquestre (empreinte $fp)."
  log "copies présentes : $(basename "$COPY_A"), $(basename "$COPY_B")."
  log "Prochain exercice complet : bash scripts/key-escrow.sh drill"
}

cmd_drill() {
  [ -r "$COPY_A" ] || fail "copie A manquante : $COPY_A"
  local decrypted live
  decrypted="$(openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
    -pass "file:$PASSPHRASE_FILE" -in "$COPY_A" 2>/dev/null)" \
    || fail "déchiffrement impossible : mauvaise phrase ou copie corrompue"
  live="$(read_live_key)"
  if [ "$decrypted" = "$live" ]; then
    log "EXERCICE RÉUSSI : la copie scellée restaure exactement la clé live."
  else
    fail "EXERCICE ÉCHOUÉ : la copie scellée ne correspond pas à la clé live"
  fi
  decrypted=""; live=""
  log "Rappelez-vous de resceller si l'enveloppe papier a été ouverte."
}

require_tools
case "${1:-}" in
  init) cmd_init ;;
  seal) cmd_seal ;;
  verify) cmd_verify ;;
  drill) cmd_drill ;;
  *) fail "usage : bash scripts/key-escrow.sh {init|seal|verify|drill}" ;;
esac
