# 03 — Plan de migration (par app)

Pour chaque app, suivre le même cycle. Ne passer à l'app suivante qu'après validation.

## Cycle

1. Backup source (ancien) : dump DB (`mysqldump` / `pg_dump` / copie SQLite à froid), note volumes, copie `.env` en lieu sûr (jamais commité).
2. Créer l'app dans Coolify lesaint : connecter le repo/branche, choisir type (Dockerfile / Nixpacks / Compose), serveur lesaint.
3. Injecter les variables d'environnement dans Coolify (référence `.env.example`, pas de secret dans Git).
4. Restaurer données : DB (restore dump) + volumes (storage/uploads/SQLite/backups selon app).
5. Tests internes : URL Coolify temporaire ou domaine de test, santé, login, parcours critique, logs, jobs.
6. Bascule DNS : pointer le domaine (ou sous-domaine de test d'abord) vers `169.58.240.214`, vérifier TLS Coolify Proxy.
7. Rodage : 24-72h minimum, monitoring (Uptime Kuma/Dozzle/Beszel).
8. Arrêt ancien : `docker compose stop` sur l'ancien, garder volumes 1-2 semaines avant suppression.

## Ordre

1. Artifacts Coolify (recréation directe, faible friction).
2. Facawa (attention webhook FedaPay + règles Traefik).
3. AJEPEC puis Salmete (Laravel : DB + storage + workers).
4. Marvet360 (décision blue/green avant).
5. WordPress : hors scope actuel.

## Rollback

- Re-pointer DNS vers ancien (`72.61.90.216`), redémarrer ancien compose, vérifier. Garder l'ancien allumé jusqu'à validation finale lesaint.
