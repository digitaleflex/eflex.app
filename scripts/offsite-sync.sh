#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# Copie hors site des sauvegardes Eflex vers un second serveur
# ═══════════════════════════════════════════════════════════════════════════
# À brancher sur EFLEX_BACKUP_OFFSITE_CMD (backup-db.sh) ou via un timer.
# - Copie rsync des archives (jamais de --delete global : une archive
#   d'incident locale ne doit pas disparaître sur le distant).
# - Vérification par empreinte SHA-256 de la dernière quotidienne : la
#   copie est prouvée identique, pas seulement « rsync a réussi ».
# - Rétention distante limitée aux préfixes que NOUS produisons.
#
# Variables :
#   EFLEX_BACKUP_DIR     source (déf. /home/fantome/backups/eflex)
#   EFLEX_OFFSITE_DEST   destination : user@hote:/chemin/ (SSH) ou /chemin local
#                        (déf. vide = refus explicite)
#   EFLEX_OFFSITE_SSH_KEY  clé SSH dédiée sans passphrase (ex. /root/.ssh/eflex-backup)
#   EFLEX_OFFSITE_KEEP   archives distantes conservées par préfixe (déf. 14)
#
# Usage :
#   EFLEX_OFFSITE_DEST=backup@vps2:/srv/eflex-backups/ \
#   EFLEX_OFFSITE_SSH_KEY=/root/.ssh/eflex-backup \
#     bash scripts/offsite-sync.sh
#   # Test local (destination sans « hote: ») :
#   EFLEX_OFFSITE_DEST=/tmp/copie EFLEX_BACKUP_DIR=/tmp/src bash scripts/offsite-sync.sh
# ═══════════════════════════════════════════════════════════════════════════
set -Eeuo pipefail
umask 077

SRC_DIR="${EFLEX_BACKUP_DIR:-/home/fantome/backups/eflex}"
DEST="${EFLEX_OFFSITE_DEST:-}"
SSH_KEY="${EFLEX_OFFSITE_SSH_KEY:-}"
KEEP="${EFLEX_OFFSITE_KEEP:-14}"
DAILY_PREFIX="eflex-db-daily-"

log() {
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

fail() {
  log "[ERREUR] $*"
  exit 1
}

[ -n "$DEST" ] || fail "EFLEX_OFFSITE_DEST non défini (user@hote:/chemin ou /chemin local)"
[ -d "$SRC_DIR" ] || fail "dossier source introuvable : $SRC_DIR"
command -v rsync >/dev/null 2>&1 || fail "rsync introuvable"

if [[ "$DEST" == *:* ]]; then
  REMOTE=1
  DEST_HOST="${DEST%%:*}"
  DEST_PATH="${DEST#*:}"
  SSH_OPTS=(-o BatchMode=yes -o StrictHostKeyChecking=accept-new)
  [ -n "$SSH_KEY" ] && SSH_OPTS+=(-i "$SSH_KEY")
  remote() { ssh "${SSH_OPTS[@]}" "$DEST_HOST" "$@"; }
  RSYNC_RSH="ssh ${SSH_OPTS[*]}"
else
  REMOTE=0
  DEST_PATH="$DEST"
  RSYNC_RSH=""
  remote() { bash -c "$*"; }
fi

[ -n "$DEST_PATH" ] || fail "chemin distant vide"
if [ "$REMOTE" -eq 0 ]; then
  mkdir -p -- "$DEST_PATH"
else
  remote "mkdir -p -- '$DEST_PATH'" || fail "impossible de joindre $DEST_HOST (clé SSH, droit d'écriture ?)"
fi

# 1. Copie incrémentale des archives et preuves de statut (sans --delete).
ARCHIVES=()
while IFS= read -r -d '' f; do ARCHIVES+=("$f"); done < <(find "$SRC_DIR" -maxdepth 2 -type f \
  \( -name 'eflex-db-*.dump.gz' -o -name 'traefik-acme-*.json.enc' -o -name '*.status' \) -print0)
[ "${#ARCHIVES[@]}" -gt 0 ] || fail "aucune archive à copier dans $SRC_DIR (lancez d'abord une sauvegarde)"

log "copie de ${#ARCHIVES[@]} fichier(s) vers $DEST"
# shellcheck disable=SC2054 # virgule = syntaxe rsync pour --chmod
RSYNC=(rsync -a --partial --chmod=F600,D700)
[ "$REMOTE" -eq 1 ] && RSYNC+=(-e "$RSYNC_RSH")
"${RSYNC[@]}" "${ARCHIVES[@]}" "$DEST" || fail "rsync a échoué"

# 2. Preuve : la dernière quotidienne doit avoir la même empreinte des deux côtés.
LATEST="$(find "$SRC_DIR" -maxdepth 1 -type f -name "${DAILY_PREFIX}*" | LC_ALL=C sort | tail -n1)"
if [ -n "$LATEST" ]; then
  NAME="$(basename "$LATEST")"
  LOCAL_SUM="$(sha256sum -- "$LATEST" | awk '{print $1}')"
  if [ "$REMOTE" -eq 1 ]; then
    REMOTE_SUM="$(remote "sha256sum -- '$DEST_PATH/$NAME'" | awk '{print $1}')" || fail "empreinte distante illisible"
  else
    REMOTE_SUM="$(sha256sum -- "$DEST_PATH/$NAME" | awk '{print $1}')"
  fi
  [ "$LOCAL_SUM" = "$REMOTE_SUM" ] || fail "empreinte distante différente pour $NAME (copie incomplète)"
  log "vérifié : $NAME identique (sha256 ${LOCAL_SUM:0:12}…)"
else
  log "aucune quotidienne à vérifier (première sauvegarde pas encore faite ?)"
fi

# 3. Rétention distante limitée aux préfixes que nous produisons.
prune_prefix() {
  local prefix="$1" keep="$2" count
  if [ "$REMOTE" -eq 1 ]; then
    count="$(remote "find '$DEST_PATH' -maxdepth 1 -type f -name '${prefix}*' 2>/dev/null | wc -l")"
  else
    count="$(find "$DEST_PATH" -maxdepth 1 -type f -name "${prefix}*" 2>/dev/null | wc -l)"
  fi
  if [ "$count" -le "$keep" ]; then
    log "rétention distante ${prefix}* : ${count}/${keep}"
    return 0
  fi
  local to_remove=$((count - keep))
  if [ "$REMOTE" -eq 1 ]; then
    remote "find '$DEST_PATH' -maxdepth 1 -type f -name '${prefix}*' | LC_ALL=C sort | head -n $to_remove | xargs -r rm -f --"
  else
    find "$DEST_PATH" -maxdepth 1 -type f -name "${prefix}*" | LC_ALL=C sort | head -n "$to_remove" | xargs -r rm -f --
  fi
  log "rétention distante ${prefix}* : ${to_remove} supprimée(s), ${keep} conservée(s)"
}

prune_prefix "eflex-db-daily-" "$KEEP"
prune_prefix "eflex-db-weekly-" "$((KEEP / 3 > 0 ? KEEP / 3 : 1))"
prune_prefix "traefik-acme-" "$KEEP"

log "=== copie hors site : OK ($DEST) ==="
