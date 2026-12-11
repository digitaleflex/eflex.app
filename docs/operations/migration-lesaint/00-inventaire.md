# 00 — Inventaire (ancien -> lesaint)

Date : 2026-12-01. Source : `docker ps`, `docker compose ls`, `docker volume ls`, `ls /home/fantome`, `git remote -v`, lecture compose.

## Ancien VPS (ce serveur)

### E-FLEX
- Compose `eflex` : `/home/fantome/eflex/docker-compose.prod.yml` (portail, docs, postgres, redis)
- Compose `eflex-staging` : `/home/fantome/eflex/docker-compose.staging.yml`
- Volumes : `eflex_eflex_postgres_data`, `eflex_eflex_redis_data`, `eflex-staging-postgres-data`
- Traefik standalone : `traefik` (`/home/fantome/traefik/docker-compose.yml`), réseau `proxy`

### Apps manuelles (hors WordPress)
- AJEPEC `/home/fantome/AJEPEC` — repo `git@github.com:fri25/AJEPEC.git` — Laravel, compose `ajepec` (app, web, mysql, queue, scheduler). Volumes `ajepec_mysql-data`, `ajepec_app-storage`.
- Salmete `/home/fantome/Salmete` — repo `https://github.com/fri25/Salmete.git` — Laravel, compose `salmete` (app, queue, scheduler, mysql). Volumes `salmete_mysql-data`, `salmete_app-storage`.
- Facawa `/home/fantome/facawa` — repo `https://github.com/fri25/facawa.git` — Node/Express, service `fecawa`, volume `facawa_fecawa_data` (SQLite). Labels Traefik custom (Cloudflare allowlist + gate + webhook dédié).
- Marvet360 `/home/fantome/marvet360` — repo `git@github.com:rootmarvet/marvert360.git` — Next.js blue/green (`web-blue`, `web-green`, `migrate`, `redis`, `webhook`). Volumes `marvet360_*`.

### WordPress (mis de côté pour l'instant)
- `brennmaterial-express`, `mecanotic` sous `/home/fantome/WPOpsX/wordpress/...` + MariaDB/MySQL + Redis dédiés.

### Apps "artifacts" (ancien Coolify)
- Composes sous `/artifacts/...` (ex. `4gd71ovr...`, `785ptpq...`, `9vppy8...`, etc.), conteneurs à noms hash. A traiter via Coolify, pas à copier à la main.

## Lesaint (déjà en place au 2026-11-25)
- E-FLEX prod (`/home/lesaint/eflex/docker-compose.prod.yml`) : `eflex-portail`, `eflex-docs`, `eflex-postgres`, `eflex-redis`
- Coolify : `coolify`, `coolify-db`, `coolify-redis`, `coolify-proxy` (Traefik v3.7 sur 80/443), source `/data/coolify/source`
- Build fleet : `eflex-build-fleet-postgres`
- Ops : `beszel`, `beszel-agent`, `dozzle`, `uptime-kuma`, `coming-soon` sous `/home/lesaint/ops`
- Volumes : `eflex_eflex_postgres_data`, `eflex_eflex_redis_data`, `coolify-db`, `coolify-redis`, etc. Réseaux : `proxy`, `eflex_eflex-internal`, `coolify`.
- DNS : `eflex.app`, `coolify.eflex.app`, `docs.eflex.app`, `uptime.eflex.app`, `logs.eflex.app` et le wildcard `*.eflex.app` -> `169.58.240.214` (ancien `72.61.90.216` retiré ; vérifié le 2026-12-11, aucun enregistrement ne pointe vers l'ancienne IP).

## A vérifier avant chaque migration
- Repo + branche exacte déployée (`git rev-parse HEAD`, `git status`)
- `.env` source (sans copier les secrets en clair dans la doc)
- Dumps DB + taille volumes : `docker compose exec -T mysql mysqldump ...`, `docker volume inspect`
- Domaine + labels Traefik actuels (pour recréer côté Coolify)
