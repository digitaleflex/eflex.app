#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# Sauvegarde chiffrée d'acme.json (certificats Let's Encrypt de Traefik)
# ═══════════════════════════════════════════════════════════════════════════
# acme.json contient les certificats ET leurs clés privées. Sans lui, une
# perte du serveur impose une réémission massive (rate limits Let's Encrypt)
# et une coupure TLS généralisée le temps de la re-émission.
#
# - Copie le fichier, vérifie que c'est du JSON valide et non vide.
# - Chiffre (openssl AES-256-CBC + PBKDF2) avec la phrase de séquestre
#   (scripts/key-escrow.sh : jamais en clair sur disque).
# - Archive datée dans le dossier de sauvegarde du portail : la copie hors
#   site existante (EFLEX_BACKUP_OFFSITE_CMD) l'emporte automatiquement.
# - Rétention : 30 archives (préfixe traefik-acme- uniquement).
# - Statut : acme-backup.status (succès, fichier, empreinte — aucun secret).
#
# Variables (toutes facultatives) :
#   TRAEFIK_ACME_FILE           acme.json source (déf. /traefik/acme.json)
#   EFLEX_BACKUP_DIR            dossier de sauvegarde (déf. /home/fantome/backups/eflex)
#   EFLEX_ESCROW_PASSPHRASE_FILE
#                             phrase de séquestre (déf. /root/.eflex-escrow-passphrase)
#   EFLEX_ACME_KEEP             archives conservées (déf. 30)
#
# Usage :
#   sudo bash scripts/backup-traefik-acme.sh
#   TRAEFIK_ACME_FILE=/tmp/fixture-acme.json EFLEX_BACKUP_DIR=/tmp/bak \
#     EFLEX_ESCROW_PASSPHRASE_FILE=/tmp/fixtures/passphrase \
#     bash scripts/backup-traefik-acme.sh
# ═══════════════════════════════════════════════════════════════════════════
set -Eeuo pipefail
umask 077

ACME_FILE="${TRAEFIK_ACME_FILE:-/traefik/acme.json}"
BACKUP_DIR="${EFLEX_BACKUP_DIR:-/home/fantome/backups/eflex}"
PASSPHRASE_FILE="${EFLEX_ESCROW_PASSPHRASE_FILE:-/root/.eflex-escrow-passphrase}"
KEEP="${EFLEX_ACME_KEEP:-30}"

PREFIX="traefik-acme-"
ARCHIVE="${PREFIX}$(date +%Y%m%d).json.enc"
LOG="$BACKUP_DIR/acme-backup.log"
STATUS="$BACKUP_DIR/acme-backup.status"
TMP=""

log() {
  local line
  line="$(date '+%Y-%m-%d %H:%M:%S') $*"
  printf '%s\n' "$line"
  printf '%s\n' "$line" >>"$LOG"
}

fail() {
  log "[ERREUR] $*"
  exit 1
}

cleanup() {
  if [ -n "$TMP" ]; then
    rm -f -- "$TMP"
  fi
  return 0
}
trap cleanup EXIT

require_tools() {
  local tool
  for tool in openssl jq sha256sum stat date find sort; do
    command -v "$tool" >/dev/null 2>&1 || fail "outil requis introuvable : $tool"
  done
}

prepare() {
  [ -r "$ACME_FILE" ] || fail "acme.json illisible : $ACME_FILE (droits ? Traefik actif ?)"
  [ -r "$PASSPHRASE_FILE" ] || fail "phrase de séquestre illisible : $PASSPHRASE_FILE (scripts/key-escrow.sh init)"
  install -d -m 700 -- "$BACKUP_DIR" || fail "dossier inaccessible : $BACKUP_DIR"
  chmod 700 -- "$BACKUP_DIR" 2>/dev/null || true
  touch "$LOG" "$STATUS"
  chmod 600 "$LOG" "$STATUS"
}

dump_and_verify() {
  local size keys
  # JSON valide et non vide : un acme.json corrompu ne doit jamais écraser la veille.
  jq -e . "$ACME_FILE" >/dev/null 2>&1 || fail "acme.json n'est pas du JSON valide"
  keys="$(jq -r 'keys | length' "$ACME_FILE" 2>/dev/null || echo 0)"
  if [ "$keys" -eq 0 ]; then
    fail "acme.json vide (0 entrée) : refus de sauvegarder du vide"
  fi
  size="$(stat -c %s "$ACME_FILE")"
  if [ "$size" -lt 100 ]; then
    fail "acme.json suspect (${size} octets)"
  fi

  TMP="$(mktemp "$BACKUP_DIR/.acme-XXXXXX")"
  chmod 600 "$TMP"
  openssl enc -aes-256-cbc -pbkdf2 -iter 600000 \
    -pass "file:$PASSPHRASE_FILE" -in "$ACME_FILE" -out "$TMP" 2>/dev/null \
    || fail "chiffrement impossible"

  # Preuve de déchiffrabilité immédiate (avec la phrase du serveur).
  local probe
  probe="$(openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
    -pass "file:$PASSPHRASE_FILE" -in "$TMP" 2>/dev/null | jq -e . >/dev/null 2>&1 && echo ok || echo ko)"
  [ "$probe" = "ok" ] || fail "l'archive chiffrée ne se déchiffre pas en JSON valide"

  mv -f -- "$TMP" "$BACKUP_DIR/$ARCHIVE"
  TMP=""
  chmod 600 "$BACKUP_DIR/$ARCHIVE"
  log "archive : $ARCHIVE (${keys} entrée(s), $(numfmt --to=iec --suffix=B "$size" 2>/dev/null || echo "$size octets") en clair)"
}

prune() {
  local -a files=()
  local file removed=0
  while IFS= read -r -d '' file; do
    files+=("$file")
  done < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${PREFIX}*" -print0 2>/dev/null)
  local total="${#files[@]}"
  if [ "$total" -le "$KEEP" ]; then
    log "rétention ${PREFIX}* : ${total}/${KEEP}, rien à supprimer"
    return 0
  fi
  while IFS= read -r file; do
    if [ "$removed" -ge $((total - KEEP)) ]; then
      break
    fi
    rm -f -- "$file"
    log "rétention ${PREFIX}* : suppression de $(basename "$file")"
    removed=$((removed + 1))
  done < <(printf '%s\n' "${files[@]}" | LC_ALL=C sort)
  log "rétention ${PREFIX}* : ${KEEP} conservées, ${removed} supprimée(s)"
}

write_status() {
  {
    printf 'success_at=%s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
    printf 'file=%s\n' "$ARCHIVE"
    printf 'sha256=%s\n' "$(sha256sum -- "$BACKUP_DIR/$ARCHIVE" | awk '{print $1}')"
    printf 'size=%s\n' "$(stat -c %s "$BACKUP_DIR/$ARCHIVE")"
  } >"$STATUS"
  chmod 600 "$STATUS"
}

require_tools
prepare
dump_and_verify
prune
write_status
log "=== fin sauvegarde acme.json : OK ($ARCHIVE) ==="
