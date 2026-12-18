# Séquestre des clés et sauvegarde des certificats

> Périmètre : `ENV_ENCRYPTION_KEY` (variables chiffrées de tous les projets) et `/traefik/acme.json` (certificats + clés privées Let's Encrypt). Sans la clé, les variables restaurées restent illisibles ; sans `acme.json`, réémission massive avec rate limits.
>
> Scripts : `scripts/key-escrow.sh`, `scripts/backup-traefik-acme.sh`. Unités : `docs/operations/systemd/eflex-acme-backup.{service,timer}`. Inventaire : `<backup-dir>/escrow/escrow.inventory` (empreintes SHA-256 seules, aucun secret). Statut acme : `<backup-dir>/acme-backup.status`.

## 1. Cérémonie initiale (une fois, 30 min, à 2 si possible)

```bash
# 1. Génère la phrase de séquestre (affichée UNE fois).
sudo bash scripts/key-escrow.sh init
# 2. La recopier sur papier en 2 enveloppes scellées, 2 lieux distincts.
#    Ne jamais la commiter, photographier ou envoyer par messagerie.
# 3. Sceller la clé live (2 copies chiffrées indépendantes + inventaire).
sudo bash scripts/key-escrow.sh seal
# 4. Contrôle immédiat.
sudo bash scripts/key-escrow.sh verify
# 5. Activer la sauvegarde acme quotidienne.
sudo install -m 644 docs/operations/systemd/eflex-acme-backup.service \
  docs/operations/systemd/eflex-acme-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now eflex-acme-backup.timer
sudo systemctl start eflex-acme-backup.service
journalctl -u eflex-acme-backup.service -n 20 --no-pager
```

Vérifications : `escrow/escrow.inventory` présent (600), `acme-backup.status` frais, archive `traefik-acme-*.json.enc` déchiffrable (le script le prouve à chaque exécution).

## 2. Contrôles courants (sans ouvrir les enveloppes)

```bash
sudo bash scripts/key-escrow.sh verify   # clé live == séquestre ?
cat /home/fantome/backups/eflex/acme-backup.status
```

Mensuel : `verify` + fraîcheur `acme-backup.status` (< 48 h) + `gzip -t` sur une archive hors site (la copie hors site du dossier de sauvegarde emporte `traefik-acme-*.json.enc` automatiquement).

## 3. Exercice annuel (drill, obligatoire)

```bash
sudo bash scripts/key-escrow.sh drill
```

Le drill déchiffre une copie scellée et la compare à la clé live. En cas de `DÉRIVE` ou d'échec : resceller immédiatement (`seal`), chercher la cause (rotation oubliée ? enveloppe abîmée ?), consigner date + résultat dans l'inventaire papier. Archiver la sortie pour l'issue de suivi.

## 4. Perte de `ENV_ENCRYPTION_KEY` (`.env.prod` perdu)

1. Ne pas redémarrer le portail dans le vide : sans la clé, les variables restent illisibles.
2. Restaurer `.env.prod` depuis le séquestre : ouvrir UNE enveloppe, `drill` pour valider, renseigner la clé, `verify`.
3. Resceller (nouvelle phrase via `init` si l'enveloppe a circulé).
4. Si aucun séquestre : variables perdues définitivement → prévenir les clients, leur faire ressaisir (formulaire variables manquantes). Le reste (comptes, projets, déploiements) se restaure depuis les sauvegardes DB.

## 5. Perte d'`acme.json` (disque Traefik perdu)

1. Restaurer depuis la dernière archive : déchiffrer avec la phrase de séquestre, poser le fichier (`600`, propriétaire root), redémarrer Traefik, `curl -v https://eflex.app` + 1 domaine client.
2. Sans archive : Traefik réémet à la demande, mais surveiller les rate limits Let's Encrypt (erreurs `too many certificates`) et étaler si besoin.
3. Consigner : heure, archive utilisée, domaines revalidés.

## 6. Calendrier

| Quoi | Fréquence | Preuve |
|---|---|---|
| Backup acme chiffré | quotidien 04:15 (timer) | `acme-backup.status` |
| `key-escrow.sh verify` | mensuel | sortie archivée |
| Drill complet | annuel | sortie archivée + inventaire papier |
| Rescellement | à chaque rotation de clé ou ouverture d'enveloppe | nouvel inventaire |

## 7. Règles de sécurité

- Aucun secret dans les logs, les statuts, le dépôt, les captures d'écran.
- La phrase de séquestre ne vit que : fichier 600 root, 2 enveloppes papier. Nulle part ailleurs.
- Toute ouverture d'enveloppe = rescellement + entrée datée.
- En cas de départ d'une personne ayant eu accès : rotation de la phrase + rescellement.

## 8. Preuve de restauration simulée (acceptation #342)

À exécuter sur un environnement isolé (jamais en prod), puis archiver la sortie (date, opérateur, résultat) :

1. **Clé** : `sudo bash scripts/key-escrow.sh drill` → `DRILL OK` (ou restauration depuis enveloppe puis `verify`).
2. **acme.json** : déchiffrer la dernière archive `traefik-acme-*.json.enc` avec la phrase de séquestre, vérifier que le JSON est lisible (`jq '.acme // .[keys[0]] | keys | length' < fichier`), ne pas l'installer en prod.
3. **Portail** : `bash scripts/restore-test.sh` sur la dernière sauvegarde → `restore-test.status` `status=success`.
4. Archiver les sorties (sans secrets) dans le dossier de preuves opérationnelles et référencer la date dans l'issue de suivi.

Critère : les 3 étapes passent le même jour, preuves archivées.
