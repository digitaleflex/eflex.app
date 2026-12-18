# Rétention des journaux (build, exécution, portail)

> Issue #348. Objectif : diagnostiquer un incident récent sans exposer de secret au repos ni à l'écran.

## Politique

| Source | Contenu | Rétention | Masquage |
|---|---|---:|---|
| Journaux de build/déploiement (E-FLEX) | `Deployment.logsSummary` (texte masqué) | **30 jours** consultables, puis purge automatique | `maskAndRedactSecrets` avant écriture ; redaction haute confiance en base (`purge-suspicious-log-summaries.ts`) |
| Journaux de build Coolify (source brute) | côté Coolify | selon la rétention de l’instance Coolify (non garantie par EFLEX) | masqués à l’affichage par l’API E-FLEX |
| Journaux d’exécution (runtime) | streamés depuis Coolify / Docker (Dozzle = temps réel) | **temps réel** (pas d’archive EFLEX à ce stade) | masqués à l’affichage (`maskAndRedactSecrets`) |
| Événements applicatifs (`Event`) | base PostgreSQL | purge automatique (`event-bus.ts`) | données applicatives, pas de secrets |
| Audit (`AuditLog`) | base PostgreSQL | jamais purgé automatiquement | pas de secret |
| Webhooks / portail | journald/Docker du VPS | rotation Docker/journald du serveur | ne pas journaliser de secret |

## Mécanisme en place (build)

- Le worker persiste les journaux de build masqués dans `Deployment.logsSummary` (taille max configurable : `DEPLOYMENT_LOG_MAX_CHARS`, défaut 262144 caractères).
- L’endpoint `GET /api/projects/[id]/deployments/[deploymentId]/logs` diffuse les journaux en direct depuis Coolify quand disponibles, sinon retombe sur `logsSummary` stocké (donc consultable après coup).
- La maintenance `startBuildLogRetentionMaintenance()` (worker, toutes les 6 h) purge le contenu des journaux de déploiements de plus de 30 jours (`[journaux expirés — rétention 30 jours]`), sans supprimer l’enregistrement du déploiement.
- Toute lecture est soumise à la vérification d’appartenance organisation/projet et au masquage des secrets.

## Garde-fous

- Aucun secret en clair volontairement stocké : les valeurs d’environnement projet sont masquées avant persistance/affichage.
- `portail/scripts/purge-suspicious-log-summaries.ts` permet un audit/purge ciblé des traces suspectes historiques (dry-run par défaut).
- La suppression par rétention est automatique et bornée (30 jours) ; pas de suppression silencieuse avant échéance.

## Limites / suite

- **Runtime non archivé** : les journaux d’exécution ne sont pas centralisés sur 30 jours (Dozzle = temps réel, Coolify = rétention instance). Pour la cible « 30 jours runtime consultables », brancher un log drain Coolify/Loki/S3 chiffré et une vue projet lisant cette source avec le même masquage.
- **Chiffrement au repos** : dépend du chiffrement disque/DB du VPS (infra). Les secrets restent masqués applicativement ; ne pas stocker de valeur brute.
- **Volumétrie** : surveiller la taille de la table `Deployment` (logs). Réduire `DEPLOYMENT_LOG_MAX_CHARS` si nécessaire.
