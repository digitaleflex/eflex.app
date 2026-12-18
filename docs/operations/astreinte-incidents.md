# Astreinte, niveaux d'incident et runbooks (EFLEX portail)

> Issue #349. Objectif : savoir qui réagit, en combien de temps, et quoi faire. La supervision constate ; ce document définit la réponse.

## Niveaux d'incident

| Niveau | Définition | Exemples | Prise en charge cible | Mise à jour statut |
|---|---|---|---:|---:|
| **Critique** | Service inutilisable pour la plupart des clients ou risque de perte de données | Portail down, Coolify/API down, base portail inaccessible, TLS expiré sur domaine principal, disque plein bloquant | **15 min** (accusé) / mitigation **1 h** | toutes les 30 min |
| **Majeur** | Fonction clé dégradée, contournement possible | Déploiements bloqués, webhooks en erreur, délivrabilité mail dégradée, certificat client expiré | **1 h** / mitigation **4 h** | toutes les 2 h |
| **Mineur** | Impact limité, pas d'urgence | alerte capacité warning, job de purge en échec, lenteur non bloquante | **1 jour ouvré** | à la résolution |

Les délais sont des **objectifs internes best effort** (pas un SLA contractuel tant qu'un contrat ne l'énonce pas). Hors fenêtre d'astreinte annoncée, le délai court à la reprise.

## Chaîne d'alerte / escalade

1. **Détection** : `/admin/infrastructure` (tuile Capacité, sources), `/status`, notifications in-app (`infrastructure.capacity`, `site_monitor.*`, `security.abuse_spike`), healthcheck (`scripts/healthcheck.sh` + timer systemd), alertes webhook/e-mail du healthcheck.
2. **Astreinte** (à nommer / tenir à jour) :
   - Primaire : responsable exploitation (reçoit l'alerte webhook/e-mail).
   - Escalade : responsable technique/produit si non accusé en 15 min (critique) ou 60 min (majeur).
   - Contact secours : propriétaire plateforme.
3. **Canal** : webhook d'alerte (`ALERT_WEBHOOK_URL`) + e-mail (`ALERT_EMAIL`) configurés dans `.env.prod` ; notifications admin dans le portail.
4. **Règle** : toute alerte critique = accusé (même si mitigation différée). Toute action prod est tracée (audit / note d'incident).

> À compléter (obligatoire avant mise en prod) : noms, téléphones, canal d'appel, calendrier d'astreinte. Ne pas stocker de secrets dans ce fichier.

## SLA public

- **Statut actuel** : best effort. Aucun SLA contractuel publié.
- Disponibilité cible interne (non contractuelle) : voir `docs/operations/slo.md`.
- Les incidents publics sont publiés sur `/status` quand ils sont confirmés.

## Runbook 1 — TLS / certificat en erreur (domaine principal ou client)

**Détection** : alerte `site_monitor.tls_expiring` / sonde TLS en échec ; navigateur "certificat invalide/expiré" ; `scripts/healthcheck.sh` signale TLS.

**Actions (READ d'abord)**
1. Identifier le domaine impacté (`/admin/infrastructure` → certificats, ou `/status`).
2. Vérifier l'expiration réelle : `echo | openssl s_client -servername <domaine> -connect <domaine>:443 2>/dev/null | openssl x509 -noout -dates`.
3. Vérifier le DNS pointe toujours vers le bon host : `dig +short <domaine>`.
4. Vérifier Traefik/Coolify : `docker ps` (traefik up), logs traefik `docker logs --tail 200 <traefik>`.
5. Si acme.json perdu/corrompu : suivre `docs/operations/sequestre-cles.md` §5 (restauration archive). **Ne pas** supprimer acme.json sans sauvegarde.

**Escalade** : si rate limit Let's Encrypt ou perte acme.json sans archive → responsable infra, communiquer impact. Ne pas boucler les redémarrages.

## Runbook 2 — Disque plein

**Détection** : notification `infrastructure.capacity` (danger), tuile Capacité rouge, erreurs "No space left on device", builds/DB en échec.

**Actions**
1. Confirmer : `df -h` et `df -i` (inodes aussi).
2. Identifier le consommateur (READ) : `docker system df`, `du -sh /var/lib/docker/* | sort -h | tail`.
3. Nettoyage sûr : `docker image prune -f` (images dangling). Purger vieux logs applicatifs selon politique.
4. **Interdit sans validation** : `docker system prune -a --volumes` (peut supprimer des volumes de données).
5. Si DB pleine : vérifier taille (`/admin/infrastructure`), archiver/purger selon politique ; ne pas DROP de table.
6. Après récupération : vérifier déploiements et healthcheck.

**Escalade** : si volume de données client en cause ou inode plein sans source évidente → responsable infra avant toute suppression.

## Runbook 3 — Coolify / API down

**Détection** : `/admin/infrastructure` source Coolify rouge, déploiements en échec "hébergement indisponible", `scripts/healthcheck.sh`/sonde Coolify en erreur.

**Actions**
1. Vérifier l'API : `curl -sS -o /dev/null -w "%{http_code}" $COOLIFY_API_URL/health` (ou endpoint configuré).
2. Vérifier les conteneurs Coolify : `docker ps --filter name=coolify` / `docker compose ps` dans le dossier Coolify.
3. Lire les logs : `docker logs --tail 200 <container-coolify>` (READ).
4. Redémarrage contrôlé (RESTART, après confirmation) : redémarrer le service Coolify selon son mode d'installation ; puis vérifier `/health`.
5. Vérifier que les apps client tournent toujours (un Coolify down ne doit pas arrêter les conteneurs déjà lancés).

**Escalade** : si corruption DB Coolify ou mise à jour en cause → suivre `docs/operations/mise-a-jour-coolify.md` (snapshot + rollback). Ne pas "réinstaller" à chaud.

## Post-incident (obligatoire)

- Horodatage début/fin, impact, cause racine, actions.
- Créer/mettre à jour l'incident sur `/status` (admin) si impact client.
- Ajouter un test/garde-fou pour éviter la récidive (issue ou runbook mis à jour).
