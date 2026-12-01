# 02 — Adaptations par app (hors WordPress)

## AJEPEC — `git@github.com:fri25/AJEPEC.git`
- Stack : Laravel (PHP-FPM `app` + `web` Nginx), MySQL 8.4, queue/scheduler, volume `app-storage` + `mysql-data`, Traefik labels (`ajepecsudomse.org`).
- Friction Coolify : Compose multi-services, labels Traefik manuels, DB + workers à modéliser.
- Adaptation : enlever labels Traefik manuels, laisser Coolify gérer domaine/TLS. DB : managée Coolify ou service mysql du Compose (choisir une). Workers en services séparés. Dump MySQL + copie storage obligatoires.
- Effort : moyen.

## Salmete — `https://github.com/fri25/Salmete.git`
- Stack : Laravel 13 / PHP 8.4 (Apache `app`), MySQL 8.4, queue/scheduler, volume `app-storage`, labels Traefik (`salmete.com` + www->apex).
- Friction Coolify : idem AJEPEC (multi-services + proxy + DB + storage).
- Adaptation : même recette que AJEPEC. Redirection www->apex à recréer côté Coolify.
- Effort : moyen.

## Facawa — `https://github.com/fri25/facawa.git`
- Stack : Node/Express (`fecawa`), SQLite (`fecawa_data`), réseau `proxy`, Traefik très custom (ipwhitelist Cloudflare, header gate, routeur webhook FedaPay prioritaire sans Cloudflare).
- Friction Coolify : routage/sécurité custom à reproduire, sinon webhook cassé (déjà vu : 403 + mauvaise URL).
- Adaptation : déploiement Git simple, mais recréer proprement les règles : route principale protégée + route `/api/webhook/fedapay` hors allowlist Cloudflare. Volume SQLite persisté.
- Effort : moyen/élevé (routage).

## Marvet360 — `git@github.com:rootmarvet/marvert360.git`
- Stack : Next.js, blue/green (`web-blue`/`web-green`), `migrate` one-shot, `redis`, `webhook`, volumes backups/logs, labels Traefik (`marvet360.net`, certresolver DNS).
- Friction Coolify : pattern blue/green manuel incompatible avec le modèle Coolify (déploiement/rollback natifs différents). Webhook GitHub custom.
- Adaptation : décision requise — (A) simplifier vers déploiement Coolify standard (recommandé), ou (B) garder le pattern custom hors Coolify (contre la stratégie). Redis : service dédié ou managé. Migrations en étape déploiement Coolify.
- Effort : élevé.

## Apps artifacts (ancien Coolify)
- Nature : builds Coolify, composes `/artifacts/...`. Compatibilité native.
- Adaptation : recréer dans Coolify lesaint depuis les mêmes repos (retrouver URL/branche/domaine/env/volumes dans l'ancien Coolify avant arrêt). Pas de copie de conteneurs.
- Effort : faible/moyen par app, mais inventaire requis (nom, repo, domaine, volumes).
