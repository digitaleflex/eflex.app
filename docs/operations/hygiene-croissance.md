# Hygiène de croissance (disque, DB, rétention)

Issue : #353.

## Ce qui est automatisé (worker)

- **Purge données éphémères** (`startRetentionMaintenance`, `lib/retention.ts`, toutes les 6 h) :
  - `Event` > 24 h (bus temps réel, déjà consommé)
  - `WebhookDelivery` > 30 j
  - `RateLimit` expirés
  - `Session` expirées
  - `Verification` expirées
- **Journaux de build** (`startBuildLogRetentionMaintenance`, #348) : `Deployment.logsSummary` purgé après 30 j.
- **Alerte capacité** (`runCapacityAlert`) : notifie les admins (`infrastructure.capacity`) quand disque/inodes/base dépassent les seuils.

## Seuils (configurables par env)

| Mesure | Alerte | Critique | Variable |
|---|---:|---:|---|
| Disque (FS) | 80 % | 90 % | `CAPACITY_DISK_WARNING_PERCENT` / `CAPACITY_DISK_DANGER_PERCENT` |
| Inodes | 80 % | 90 % | `CAPACITY_INODES_WARNING_PERCENT` / `CAPACITY_INODES_DANGER_PERCENT` |
| Base PostgreSQL | 1024 Mo | 2048 Mo | `CAPACITY_DB_WARNING_MB` / `CAPACITY_DB_DANGER_MB` |

Point de montage sondé : `CAPACITY_PATH` (défaut `/`).

## Prune Docker (à planifier côté VPS, pas dans le worker)

À documenter/exécuter sur le VPS (avec prudence, jamais `--volumes` sans inventaire) :

```bash
# Images dangling uniquement (sûr)
docker image prune -f
# Conteneurs arrêtés / réseaux inutilisés (selon politique)
docker system df
```

Ne pas lancer `docker system prune -a --volumes` en production sans sauvegarde vérifiée des volumes nommés.

## Beszel (métriques)

Beszel est déployé comme outil d’exploitation (`docs/operations/outils-supervision.md`). La rétention des métriques est gérée par Beszel lui-même (configuration de l’instance). Politique recommandée : conserver 30 jours de métriques détaillées, vérifier la taille du volume Beszel lors de la revue capacité.

## Vérification

- Tuile « Capacité » : `/admin/infrastructure` (seuils visibles, état par métrique).
- Alerte test : abaisser temporairement un seuil via env sur un environnement de test, vérifier la notification `infrastructure.capacity` (dédupliquée par métrique/niveau/jour).
