# 01 — Stratégie Coolify-first

Principe : **Coolify sur lesaint gère**. On ne garde plus de Traefik manuel, ni de `docker compose up` manuel en prod après migration.

## Règles simples

1. Une app = une app Coolify sur lesaint (même serveur Coolify, projet/environnement dédié).
2. Type de déploiement préféré dans l'ordre :
   - Repo Git + Dockerfile (le plus simple à opérer)
   - Repo Git + Nixpacks (si pas de Dockerfile)
   - Docker Compose porté par Coolify (seulement si multi-services indispensable : Laravel + queue/scheduler, etc.)
3. Domaines/TLS : gérés par Coolify Proxy. Supprimer les labels Traefik manuels conflictuels (`traefik.enable`, routeurs custom, certresolver manuel) avant import, sauf besoin validé (ex. webhook dédié Facawa à recréer proprement dans Coolify).
4. Config : tout en variables d'environnement Coolify. Pas de secret en dur dans le repo. `.env.example` reste la référence.
5. Base de données : choix explicite par app
   - Option A (simple) : DB managée Coolify (backup Coolify)
   - Option B : service `mysql` dans le Compose Coolify (si besoin spécifique)
   - Dans les deux cas : dump source avant, restore testé, pas de copie de volume à chaud.
6. Volumes persistants : déclarés dans Coolify, documentés (storage Laravel, SQLite Facawa, backups/logs Marvet360). Rappel : volume != backup.
7. Workers : queue/scheduler en services séparés si Compose, sinon process Coolify dédié. Jamais 2 schedulers actifs en même temps (cf. incident blue/green Marvet360).

## Ce qu'on ne fait plus après migration

- Pas de `docker compose up -d` manuel sur lesaint pour ces apps (sauf debug ponctuel).
- Pas de Traefik standalone pour ces domaines (Coolify Proxy fait foi).
- Pas de copie de conteneurs/images à la main (on rebuild depuis Git).

## Ordre suggéré

1. Apps artifacts déjà Coolify-compatibles -> recréer/rattacher dans Coolify lesaint.
2. Facawa (Node simple, mais Traefik custom à refaire proprement).
3. AJEPEC / Salmete (Laravel multi-services, DB + storage).
4. Marvet360 en dernier (blue/green custom -> décider : modèle Coolify standard vs garder le pattern).
5. WordPress : hors scope pour l'instant.
