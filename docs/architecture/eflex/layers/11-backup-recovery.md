# Layer 11 — Backup & Recovery

## Rôle

Protéger la capacité de récupérer les données E-FLEX et les données des clients après erreur humaine, défaillance logicielle, perte de volume ou perte de serveur.

## Règles de vérité

- **Sauvegarde ≠ restauration testée.** Une exécution réussie ne prouve pas qu’une restauration aboutira.
- **Volume ≠ sauvegarde.** Un volume persistant ou un snapshot local non vérifié n’est pas une garantie de récupération.
- **Rollback applicatif ≠ restauration de données.** Revenir à une version d’application ne restaure ni la base, ni les volumes, ni les fichiers persistants, ni les variables d’environnement.

## État actuel — ne pas confondre deux périmètres

### Sauvegarde du portail E-FLEX

Le dépôt contient `scripts/backup-db.sh`, `scripts/restore-test.sh` et `scripts/healthcheck.sh`, documentés dans [docs/operations/backups.md](../../../operations/backups.md). Ils concernent principalement le PostgreSQL du portail.

- `backup.status` distingue **sauvegarde locale réussie** et **copie hors site** (`skipped`/`ok`/`error`) ; le succès global n’est consigné que si la copie requise a réussi ou n’est pas configurée.
- `restore-test.status` consigne une **preuve de restauration testée en environnement isolé**.
- `healthcheck.sh` peut vérifier la fraîcheur/présence de ces preuves (`EFLEX_BACKUP_HEALTHCHECK`).
- Copie hors site effective et exécution régulière des tests de restauration restent **à configurer et à prouver** opérationnellement.

### Sauvegarde des données clientes

Le détail opérationnel et la matrice complète sont dans [client-database-backups.md](../../../operations/client-database-backups.md).

| Ressource | Sauvegarde intégrée EFLEX | Restauration intégrée EFLEX | Niveau | Prérequis principaux |
|---|---|---|---|---|
| PostgreSQL managée | Oui (Coolify/adaptateur, selon instance) | Oui, assistée (Coolify/import) | Conditionnel | Planification active, Coolify opérationnel, permissions jeton, S3 pour hors site, test de restauration régulier |
| Redis managée | Non | Non | Non garanti | Traiter comme éphémère par défaut ; si durable : persistance + sauvegarde dédiée + test |
| Volumes / fichiers applicatifs | Non | Non | Non garanti | Inventaire, copie hors serveur, chiffrement, rétention, procédure testée |
| Fichiers applicatifs (Git/image) | Hors périmètre données | Redéploiement possible | Conditionnel | Source versionnée, build reproductible ; ne couvre pas les données runtime |
| Variables d’environnement | Partiel (chiffrées en base portail) | Réapplication au déploiement | Conditionnel | `ENV_ENCRYPTION_KEY` disponible, sauvegarde portail, procédure de récupération |
| Domaine / DNS | Non | Reconfiguration manuelle/assistée | Conditionnel | DNS externe documenté, procédure TLS/bascule |
| Application (runtime) | Hors périmètre données | Redéploiement / rollback applicatif | Conditionnel | Image/config disponibles ; ne restaure pas DB/volumes/env/fichiers persistants |

**Bases managées supportées** (parcours intégré, selon capacités Coolify/outils natifs) : PostgreSQL, MySQL, MariaDB, MongoDB. **Sans parcours intégré EFLEX** : Redis, Dragonfly, KeyDB, ClickHouse, SQLite et moteurs sans adaptateur/capacité.

Limites à ne pas masquer :
- **Copie hors site** : optionnelle, uniquement si `COOLIFY_BACKUP_S3_STORAGE_UUID` est configuré et effectif ; à vérifier.
- **Redis / magasins en mémoire** : pas de sauvegarde/restauration intégrée ; données durables hors garantie EFLEX sans stratégie dédiée testée.
- **Volumes/fichiers clients** : pas de sauvegarde/restauration automatisée intégrée.
- **Preuve de restauration régulière** : les restaurations assistées sont consignées, mais ne remplacent pas un test régulier en environnement isolé.
- **RPO** : pas de WAL/PITR ; perte possible des données écrites depuis la dernière sauvegarde réussie.

Ne pas annoncer de sauvegardes clientes garanties au-delà de ce périmètre et sans copie hors site/test de restauration effectif.

## Architecture cible

- Scheduler : crée les jobs selon la politique du projet.
- Backup Adapter : utilise un mécanisme adapté au moteur.
- Snapshot / Dump : produit un artefact cohérent.
- Encryption : protège l'archive et les clés.
- Off-site Storage : stocke hors du serveur source.
- Integrity Check : valide présence, taille, checksum et lecture.
- Restore Runner : restaure dans un environnement isolé.
- Recovery Report : garde le résultat et les horodatages.

## Politiques par ressource

Chaque base, volume ou service doit avoir une politique explicite :
- fréquence ;
- rétention ;
- destination ;
- chiffrement ;
- RPO visé ;
- procédure de restauration ;
- dernier backup réussi ;
- dernier restore test réussi.

## Flux de sauvegarde

Identifier la ressource → produire un dump/snapshot cohérent → (chiffrer/copier hors site si configuré) → vérifier l'intégrité → enregistrer le résultat → appliquer la rétention → alerter en cas d'échec.

```mermaid
flowchart LR
    R[Ressource] --> D[Dump/snapshot cohérent]
    D --> E[Chiffrement]
    E --> O[Copie hors site S3/équivalent]
    O --> V[Vérification intégrité]
    V --> S[Statut historisé]
    V -->|échec| A[Alerte]
```

## Flux de restauration

Sélectionner la sauvegarde → vérifier sa compatibilité/intégrité → restaurer (assisté en production via Coolify, ou en environnement isolé pour vérification) → valider les données et l'application → obtenir l'approbation opérateur/client si nécessaire → contrôler le service → consigner le résultat.

```mermaid
sequenceDiagram
    participant O as Opérateur
    participant CP as Control Plane
    participant B as Stockage backup
    participant T as Cible (isolée/prod)

    O->>CP: Demande restauration
    CP->>B: Sélectionne sauvegarde + vérifie intégrité
    CP->>T: Restaure (assistée/isolée)
    CP->>T: Valide données + service
    CP-->>O: Résultat (preuve de restauration)
    Note over O,T: Production: approbation explicite avant bascule
```

Une tâche réussie ou un fichier présent ne constitue pas une preuve de restauration.

## RPO / RTO cibles (portail EFLEX)

Cibles à valider par des tests de restauration archivés (pas des promesses tant que la copie hors site et les drills ne sont pas prouvés) :

| Ressource | RPO cible | RTO cible | Preuve attendue |
|---|---:|---:|---|
| Base PostgreSQL du portail | ≤ 24 h (dump quotidien) ; 0 perte au-delà du dernier dump réussi (pas de PITR/WAL) | ≤ 30 min (restauration + redémarrage portail) | `backup.status` local frais, copie hors site `ok`, `restore-test.status` < 35 j |
| `acme.json` Traefik | ≤ 24 h | ≤ 30 min (restauration fichier + reload Traefik) | archive `traefik-acme-*.json.enc` déchiffrable + `acme-backup.status` frais |
| `ENV_ENCRYPTION_KEY` (séquestre) | 0 (clé stable, copie scellée) | ≤ 2 h (procédure séquestre + redéploiement) | `key-escrow.sh verify` OK + drill annuel archivé |
| Bases clientes PostgreSQL managées | ≤ 24 h (selon planification) | selon taille ; à mesurer par moteur | sauvegarde Coolify `success`, copie S3 vérifiée, test de restauration isolé archivé |
| Volumes/fichiers clients, Redis durable | non garanti (cible à définir par ressource) | non garanti | politique explicite + test de restauration avant toute promesse |

Ces cibles deviennent des engagements uniquement quand les preuves correspondantes sont vertes sur 30 jours (`/admin/infrastructure`).

## Priorités

1. Vérifier et externaliser la sauvegarde du PostgreSQL du portail (copie hors site effective, contrôle des preuves, tests de restauration réguliers archivés) ; vérifier les clés et la procédure de reconstruction.
2. Généraliser la copie hors site vérifiée et la preuve de restauration régulière en environnement isolé pour les bases clientes supportées.
3. Mettre en œuvre des mécanismes de sauvegarde/restauration pour volumes/fichiers (et données Redis durables si concernées) là où l’infrastructure le permet ; sinon maintenir une stratégie opérationnelle explicite, testée et traçable.
4. Renforcer les garde-fous de suppression de projets/volumes/bases (vérifications, confirmations, procédures de sauvegarde préalable).

## Critères d'acceptation

- Copies hors site indépendantes du serveur source pour les données promises.
- Aucun secret de sauvegarde dans les logs.
- Tests de restauration documentés et réguliers.
- Le rapport distingue « sauvegarde réussie » et « restauration testée ».
- Une panne ou un échec produit une alerte exploitable.
- Les RPO/RTO publiés sont cohérents avec la fréquence et les tests mesurés.
