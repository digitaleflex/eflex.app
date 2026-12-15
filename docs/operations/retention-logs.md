# Rétention des journaux (build, exécution, portail)

> Issue #348. Objectif : pouvoir diagnostiquer un incident de plus de deux semaines, sans jamais exposer un secret au repos ni à l'écran. Ce document fixe la politique et l'état réel tant que la centralisation n'est pas déployée.

## Sources de journaux

| Source | Où ils vivent | Rétention actuelle |
|---|---|---|
| Build et déploiement d'une application | Coolify (stockage de l'instance) + `Deployment.logs` du portail pour les étapes E-FLEX | dépend de Coolify, non garantie |
| Exécution d'un conteneur | Docker/Coolify, consultable en direct via Dozzle (`logs.<racine>`) | temps réel + rotation Docker |
| Portail (worker, webhooks, CSP) | `docker compose logs portail` (journald/Docker) | rotation Docker par défaut |
| Événements applicatifs (`Event`) | base PostgreSQL du portail | purge automatique (`event-bus.ts`) |
| Audit (`AuditLog`) | base PostgreSQL | **jamais purgé automatiquement** |
| Mesure d'audience | base PostgreSQL | rétention par projet, configurable et purgeable |

## Politique cible

- **30 jours consultables** pour les journaux de build et d'exécution d'un projet.
- **90 jours** pour les journaux d'audit et de sécurité (Coolify, webhooks, CSP enforce).
- Suppression ensuite, sauf demande de conservation pour un incident ouvert.
- **Aucun secret au repos en clair** : les journaux copiés hors de Coolify sont chiffrés côté stockage, et restent masqués en lecture par `maskAndRedactSecrets` (les valeurs d'environnement, jetons et clés ne sont jamais affichés, même à l'admin).

## Mise en oeuvre (quand l'infrastructure le permet)

1. Configurer un **log drain** Coolify (ou un collecteur Loki/S3) vers un stockage chiffré dédié.
2. Ajouter la consultation depuis la page projet avec la même règle de masquage que les journaux en direct (`/api/projects/[id]/deployments/[deploymentId]/logs`).
3. Définir la durée, la volumétrie et le coût, puis les consigner ici.
4. Tester : journaux de plus de 15 jours retrouvés pour un projet, secrets toujours masqués, suppression vérifiée.

## Garde-fous

- Toute lecture passe par une vérification d'appartenance (organisation du projet) et un masquage des secrets.
- Ne jamais archiver les variables d'environnement ni les en-têtes d'authentification.
- La suppression des journaux est une action d'exploitation tracée, jamais silencieuse.

## État actuel (honnête)

Dozzle ne donne que le temps réel ; Coolify conserve ses journaux sans politique affichée. La centralisation et la consultation à 30 jours **restent à déployer** : ce document fixe la politique à appliquer et les critères de recette, pas une preuve de fonctionnement.
