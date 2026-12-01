# Sauvegardes et restauration — ressources clients

> Portée : ressources des projets clients gérées ou hébergées par E-FLEX.
> La base PostgreSQL du portail lui-même est traitée dans [`backups.md`](./backups.md).
>
> **Règle de lecture :** une sauvegarde réussie n’est pas une restauration prouvée.
> Un volume présent n’est pas une sauvegarde. Un rollback applicatif ne restaure ni la base,
> ni les volumes, ni les variables d’environnement.

## 1. Matrice de garanties

Légende :

- **Garanti** : couvert par un mécanisme automatique EFLEX/Coolify, avec prérequis satisfaits et vérifiés.
- **Conditionnel** : mécanisme existant, mais la garantie dépend de prérequis, de la configuration, ou d’un test de restauration.
- **Non garanti** : aucun parcours intégré EFLEX ne garantit la sauvegarde ou la restauration.

| Ressource | Sauvegarde intégrée EFLEX | Restauration intégrée EFLEX | Niveau | Prérequis | Limites |
|---|---|---|---|---|---|
| **PostgreSQL managée** | Oui, si le moteur est supporté par l’instance Coolify | Oui, restauration assistée depuis une sauvegarde Coolify | **Conditionnel** | Base provisionnée par E-FLEX, planification active, Coolify opérationnel, jeton Coolify avec permissions requises (`read:sensitive`, `delete`, `deploy` pour sauvegarder/restaurer). Copie hors serveur seulement si `COOLIFY_BACKUP_S3_STORAGE_UUID` est configuré et effectif. | Pas de PITR/WAL : perte possible des données depuis la dernière sauvegarde réussie. La restauration assistée remplace la base cible ; elle n’est pas un test isolé. Une sauvegarde sans restauration testée n’est pas une garantie. |
| **Redis managée** | Non | Non | **Non garanti** | Aucun parcours intégré EFLEX. Si Redis contient des données durables : activer la persistance du moteur (AOF/RDB), définir une sauvegarde dédiée, tester la restauration. | Coolify ne fournit pas de sauvegarde/restauration Redis intégrée à ce parcours. Par défaut, traiter Redis comme cache/file éphémère. |
| **Volumes / fichiers applicatifs** | Non | Non | **Non garanti** | Inventaire des volumes persistants, politique de sauvegarde hors serveur, chiffrement, rétention, RPO/RTO, procédure de restauration testée. | Aucun mécanisme EFLEX ne sauvegarde ou restaure automatiquement les volumes/fichiers clients. Un volume monté n’est pas une sauvegarde. |
| **Fichiers applicatifs dans l’image/dépôt** | Hors périmètre (source Git/image) | Redéploiement possible | **Conditionnel** | Code versionné dans Git, image reconstruisible, artefacts de build reproductibles. | Ne couvre pas les fichiers générés à l’exécution ou stockés dans un volume. Un redéploiement ne restaure pas les données. |
| **Variables d’environnement** | Partiellement (stockées chiffrées en base portail) | Réapplication au déploiement | **Conditionnel** | `ENV_ENCRYPTION_KEY` disponible, base portail sauvegardée, accès à l’historique/configuration du projet. | Pas de snapshot versionné complet garanti comme produit de backup dédié. Perte de la clé de chiffrement = valeurs irrécupérables. Le rollback applicatif ne restaure pas automatiquement une ancienne valeur d’environnement. |
| **Domaine / DNS** | Non (configuration déclarative) | Reconfiguration manuelle/assistée | **Conditionnel** | Configuration DNS chez le fournisseur, enregistrements documentés, certificats TLS gérés par la plateforme. | Aucun backup EFLEX du DNS externe. La restauration dépend du fournisseur DNS et de la propagation. |
| **Application (runtime/conteneur)** | Hors périmètre données | Redéploiement / rollback applicatif | **Conditionnel** | Image/build disponible, configuration Coolify intacte, secrets/env présents, dépendances externes disponibles. | Un rollback applicatif ne restaure pas la base, les volumes, les fichiers persistants ni les variables d’environnement. Vérifier la compatibilité schéma/données avant rollback. |

> **Autres bases managées :** MySQL, MariaDB et MongoDB peuvent bénéficier du parcours intégré
> quand l’instance Coolify et l’adaptateur le supportent effectivement. Les considérer comme
> **conditionnels** tant que la sauvegarde, la copie hors serveur et la restauration n’ont pas été
> vérifiées sur l’instance cible. ClickHouse, SQLite, Dragonfly, KeyDB et moteurs sans adaptateur
> sont **non garantis** par un parcours intégré EFLEX.

## 2. Ce qui est automatique (bases managées supportées)

Applicable aux bases avec parcours intégré EFLEX/Coolify (actuellement PostgreSQL, MySQL, MariaDB,
MongoDB selon les capacités réelles de l’instance).

| Étape | Qui | Détail |
|---|---|---|
| Planification | E-FLEX | À la création d’une base supportée, puis à la passe de surveillance (au plus 2 min après démarrage, puis toutes les 6 h). Idempotent : reprend une planification Coolify existante. |
| Exécution | Coolify | Sauvegarde planifiée selon `DATABASE_BACKUP_FREQUENCY` (défaut : chaque jour à 02:00 UTC), avec l’outil natif du moteur. |
| Copie hors serveur | Coolify | Seulement si `COOLIFY_BACKUP_S3_STORAGE_UUID` est renseignée. L’UI distingue la planification S3 et, par exécution réussie, la copie hors serveur confirmée quand l’information est disponible. |
| Affichage | E-FLEX | Paramètres → base → « Sauvegardes et restauration » : état, dernière sauvegarde réussie, historique, actions, statut de copie hors serveur, preuve de restauration consignée. |
| Restauration assistée | E-FLEX + Coolify | Historique → « Restaurer » sur une sauvegarde réussie (confirmation `RESTAURER`, rôles autorisés, base démarrée). Coolify restaure depuis le fichier serveur ou la copie S3 si disponible. Suivi en direct ; issue consignée. Action auditée. |
| Alerte | E-FLEX | Notification `database.backup_failed` aux propriétaires et administrateurs en cas d’échec ou d’absence de réussite depuis `DATABASE_BACKUP_MAX_AGE_HOURS`. Une alerte par base et par jour au plus. |

**Distinction importante :**

- **Sauvegarde réussie** = une exécution de sauvegarde a abouti.
- **Copie hors serveur** = copie S3 effective/configurée selon l’instance ; à vérifier.
- **Restauration consignée** = une restauration assistée a été effectuée et son issue enregistrée.
  Ce n’est **pas** un substitut à un test régulier de restauration en environnement isolé.

## 3. Configurer la copie hors serveur (à faire une fois)

Sans cette étape, les sauvegardes restent **sur le même serveur que la base** :
une panne de disque peut emporter la base et ses sauvegardes.

1. Créer un compartiment compatible S3 (Backblaze B2, Cloudflare R2, Hetzner Object Storage,
   Scaleway…), avec une clé d’accès limitée à ce compartiment.
2. Dans Coolify : **Storages → S3 Storages → Add**, renseigner point d’accès, région,
   compartiment et clés, puis **Validate Connection**.
3. Copier l’UUID du stockage dans `.env.prod` : `COOLIFY_BACKUP_S3_STORAGE_UUID=…`
4. Redéployer le portail (`bash scripts/deploy-prod.sh`).
5. Vérifier dans le portail et dans Coolify que la planification est bien à jour et que les
   exécutions réussies ont une copie hors serveur confirmée.

Le jeton `COOLIFY_API_TOKEN` doit avoir la permission **deploy** pour « Sauvegarder maintenant »
et « Restaurer », en plus de `read:sensitive` et `delete`.

## 4. Variables

| Variable | Défaut | Rôle |
|---|---|---|
| `COOLIFY_BACKUP_S3_STORAGE_UUID` | vide | Stockage S3 Coolify pour la copie hors serveur |
| `DATABASE_BACKUP_FREQUENCY` | `0 2 * * *` | Cron (5 champs) ou `hourly`/`daily`/`weekly`/`monthly`/`yearly`. Valeur invalide = défaut. |
| `DATABASE_BACKUP_RETENTION_LOCAL` | `3` | Sauvegardes gardées sur le serveur (1 à 90) |
| `DATABASE_BACKUP_RETENTION_S3` | `14` | Sauvegardes gardées dans S3 (1 à 365) |
| `DATABASE_BACKUP_MAX_AGE_HOURS` | `26` | Âge maximal de la dernière réussite avant alerte |

Ces réglages s’appliquent aux **nouvelles** planifications.

## 5. Test de restauration

> **Une sauvegarde jamais restaurée n’est pas une garantie.**
> Les restaurations assistées en production sont consignées, mais la validation de restaurabilité
> doit inclure un test régulier en environnement isolé.

### 5.1 PostgreSQL managée — vérification de dump (environnement isolé)

Le script `scripts/verify-db-backup.sh` restaure un dump PostgreSQL dans un conteneur Docker
**jetable et sans réseau**. Il ne touche jamais la base de production.

```bash
# Sur le serveur de la base, ou après téléchargement depuis S3 :
ls -t /data/coolify/backups/databases/*/*/ | head
bash scripts/verify-db-backup.sh /chemin/vers/sauvegarde.dmp 16
```

- Indiquer la même version majeure que la base d’origine (`16` par défaut).
- Code de sortie `0` = fichier restauré et au moins une table présente.
- Code de sortie `1` = restauration impossible ou fichier invalide.
- Le script accepte un dump au format `custom` (`pg_dump -Fc`) et tente un repli SQL texte.

**Validation à exécuter (pas exécutée dans cet environnement CI/agent) :**

1. Identifier une sauvegarde PostgreSQL récente (Coolify ou S3).
2. Télécharger/copier le fichier sur une machine avec Docker.
3. Exécuter `bash scripts/verify-db-backup.sh <fichier> <version-majeure>`.
4. Vérifier le code de sortie `0`, le nombre de tables/lignes et la durée.
5. Consigner la preuve : date, projet/base, fichier ou identifiant de sauvegarde, version,
   résultat, opérateur, et emplacement de la trace (ticket/journal d’exploitation).
6. Ne jamais restaurer ce test dans la base de production.

### 5.2 PostgreSQL managée — restauration assistée Coolify (production)

Procédure à utiliser lors d’un incident réel, ou lors d’un exercice contrôlé avec approbation :

1. **Ne rien supprimer.** Si l’application écrit des données incohérentes, l’arrêter
   (Paramètres → Disponibilité → Arrêter).
2. Lancer **« Sauvegarder maintenant »** si possible : l’état actuel reste récupérable.
3. Identifier la sauvegarde à restaurer. En cas de doute, vérifier le fichier d’abord avec
   `scripts/verify-db-backup.sh` (§5.1).
4. Dans l’historique, cliquer **« Restaurer »** et saisir `RESTAURER`.
5. Suivre l’état jusqu’à la fin. La base doit être démarrée.
6. Redémarrer l’application, vérifier les parcours critiques, puis informer le client en indiquant
   l’heure de la sauvegarde utilisée (données écrites depuis cette heure perdues).
7. Consigner l’issue : sauvegarde source, heure, opérateur, résultat, contrôles effectués.

Si E-FLEX est indisponible : utiliser Coolify → base → **Import Backups**.

**Validation à exécuter :** un exercice de restauration assistée doit être réalisé sur un
environnement de test/staging ou pendant une fenêtre contrôlée approuvée. Ne pas l’exécuter en
production sans plan de retour arrière et sauvegarde fraîche.

### 5.3 Autres moteurs managés supportés (MySQL/MariaDB/MongoDB)

Quand le parcours intégré est disponible :

1. Vérifier que la planification, la copie hors serveur et l’historique sont visibles dans E-FLEX.
2. Tester une restauration dans un environnement jetable de **même version majeure**, avec les
   outils natifs du moteur (`mysql`/`mariadb`, `mongorestore`, etc.) ou le flux Coolify/import.
3. Vérifier l’intégrité applicative (tables/collections clés, requêtes de lecture, connexion app).
4. Consigner la preuve avec les mêmes champs qu’au §5.1.

**Validation à exécuter :** à réaliser par moteur et par instance avant de considérer la
restauration comme prouvée.

### 5.4 Redis, volumes, fichiers, env, domaine, application

| Ressource | Test de restauration recommandé | Validation à exécuter |
|---|---|---|
| Redis managée | Si données durables : restaurer un snapshot AOF/RDB dans une instance jetable de même version ; vérifier les clés critiques. | Définir si Redis est éphémère ou durable. Si durable, exécuter un test de restauration dédié et documenter le résultat. |
| Volumes / fichiers | Restaurer la copie hors serveur dans un volume/environnement isolé ; vérifier permissions, chemins, intégrité et démarrage applicatif. | Inventorier les volumes persistants, effectuer une restauration de test, consigner RPO/RTO observés. |
| Fichiers applicatifs (Git/image) | Redéployer depuis le commit/image cible dans un environnement de test. | Vérifier que le build est reproductible et que les artefacts requis sont disponibles. |
| Variables d’environnement | Exporter/contrôler la configuration, puis vérifier qu’un redéploiement recharge les valeurs attendues. Tester la procédure de rotation/récupération de `ENV_ENCRYPTION_KEY` hors production. | Vérifier l’accès à `ENV_ENCRYPTION_KEY`, la présence des variables critiques et la procédure de récupération documentée. |
| Domaine / DNS | Recréer les enregistrements dans une zone de test ou valider un runbook de bascule DNS/TLS. | Documenter les enregistrements requis, le fournisseur DNS, les TTL et la procédure de rétablissement TLS. |
| Application | Redéployer/rollback sur un environnement de test avec la base/volumes compatibles. | Vérifier que le rollback applicatif n’est pas utilisé comme substitut de restauration de données. |

## 6. Checklist de vérification périodique

À exécuter au minimum mensuellement, et après tout changement d’infrastructure, de stockage S3,
de version majeure de base, ou d’incident.

| Contrôle | Fréquence | Preuve attendue | Statut |
|---|---|---|---|
| Dernière sauvegarde réussie visible pour chaque base supportée | Hebdo | Capture/log E-FLEX, date de dernière réussite | Validation à exécuter |
| Copie hors serveur confirmée (S3) pour les bases critiques | Hebdo | Exécution avec copie S3 confirmée ou contrôle Coolify/S3 | Validation à exécuter |
| Test de restauration PostgreSQL isolé (`verify-db-backup.sh`) | Mensuel | Journal/ticket avec date, fichier, version, résultat, opérateur | Validation à exécuter |
| Test de restauration assistée Coolify (staging/fenêtre contrôlée) | Trimestriel | Rapport d’exercice, heure de sauvegarde, RPO observé, incidents | Validation à exécuter |
| Revue des bases Redis/volumes/fichiers pour données durables | Mensuel | Inventaire à jour, propriétaire, politique, dernière vérification | Validation à exécuter |
| Vérification de la présence et de l’accès à `ENV_ENCRYPTION_KEY` | Mensuel | Contrôle coffre/secrets, procédure de récupération documentée | Validation à exécuter |
| Vérification DNS/domaine/certificat pour services critiques | Mensuel | Enregistrements documentés, validité TLS, procédure de bascule | Validation à exécuter |
| Revue des alertes `database.backup_failed` et runbook incident | Hebdo | Absence d’alerte non traitée ou ticket de résolution | Validation à exécuter |

> Les lignes « Validation à exécuter » doivent être remplacées par une preuve datée lors de
> l’exécution réelle (ticket, journal d’exploitation, rapport d’incident ou note interne).

## 7. Restaurer en cas d’incident

1. **Qualifier le périmètre.** Identifier ce qui est perdu/corrompu : base, volume, fichiers,
   variables, domaine, application. Ne pas confondre rollback applicatif et restauration de données.
2. **Préserver l’état actuel.** Ne rien supprimer. Si possible, faire une sauvegarde immédiate de
   l’état courant, même abîmé.
3. **Choisir la source de restauration.** Sauvegarde Coolify/S3, snapshot volume, export, Git/image,
   ou configuration DNS documentée.
4. **Tester si le risque est élevé.** En cas de doute, vérifier la sauvegarde dans un environnement
   isolé avant restauration en production.
5. **Restaurer.** Suivre la procédure du type de ressource (§5).
6. **Valider.** Vérifier connexion applicative, parcours critiques, intégrité des données, TLS/DNS
   si concerné.
7. **Communiquer.** Indiquer l’heure de la sauvegarde/restauration utilisée et la perte de données
   estimée (RPO observé).
8. **Consigner.** Date, ressource, cause, sauvegarde utilisée, durée, résultat, actions préventives.

## 8. Limites connues

- Pas de PITR/WAL pour le parcours intégré : perte possible des données depuis la dernière
  sauvegarde réussie.
- La restauration assistée remplace la base cible ; pas de restauration « à côté » dans l’UI.
- Copie hors serveur effective seulement avec S3 correctement configuré et vérifié.
- Redis, volumes/fichiers, DNS externe et secrets hors base ne sont pas couverts par une
  sauvegarde intégrée EFLEX complète.
- Supprimer une base/projet peut impacter les ressources côté hébergement ; vérifier la rétention
  externe avant suppression.
- Le support multi-moteurs dépend de Coolify et des outils natifs ; la restaurabilité doit être
  validée par moteur, version et instance.

## 9. Références

- [`backups.md`](./backups.md) — sauvegarde/restauration de la base du portail.
- [`verify-db-backup.sh`](../../scripts/verify-db-backup.sh) — vérification de restaurabilité PostgreSQL en conteneur jetable.
- [`volumes.md`](./volumes.md) — politique volumes/fichiers.
- [Layer 11 — Backup & Recovery](../architecture/eflex/layers/11-backup-recovery.md) — architecture cible et priorités.
- [ADR-0013](../adr/0013-data-plane-managed-databases-coolify-first.md) — stratégie data plane / bases managées.
