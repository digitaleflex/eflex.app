# 05 — Copie complète ancien -> lesaint (2026-12-01)

Objectif : tout copier vers `/home/lesaint/migration/full/`, puis gérer app par app
sans toucher au reste. Services sources NON arrêtés (copie à chaud, lecture seule).

## Contenu copié

| Origine (ancien) | Destination (lesaint) | Taille | Notes |
|---|---|---|---|
| `/home/fantome/AJEPEC/` (sans node_modules) | `full/AJEPEC/` | ~258 Mo | `.env` inclus (600 préservé) |
| `/home/fantome/Salmete/` (sans node_modules) | `full/Salmete/` | ~21 Mo | idem |
| `/home/fantome/facawa/` (sans node_modules) | `full/facawa/` | ~13 Mo | idem |
| `/home/fantome/marvet360/` (sans node_modules/.next) | `full/marvet360/` | ~3,8 Mo utiles | DB = Neon externe, pas de dump local |
| `/home/fantome/WPOpsX/` | `full/WPOpsX/` | — | backup, WP hors scope migration |
| `/home/fantome/traefik/` | `full/_traefik-ancien/` | — | référence (acme.json sensible, jamais commité) |
| Dumps SQL | `full/_db/` | ~15 Mo | ajepec, salmete (mysqldump), mecanotic, brenn (mariadb-dump) |
| Volumes fichiers | `full/_volumes/` | ~1,2 Go | app-storage x2, uploads WP x2 (800+95 Mo), backups marvet360, redis (vide) |
| Volumes DB (`*_mysql-data`, `mecanotic/mariadb`) | `full/_volumes/` (AJEPEC/Salmete seulement) | ~115 Mo | **Copie à chaud : non fiable seule. Restauration = dumps `_db/`** |

## Règles

- Restauration DB : **toujours via les dumps `_db/`**, jamais via les tar `mysql-data` (incohérence possible à chaud).
- Secrets : restent dans les fichiers copiés (600), jamais affichés ni commités.
- Ancien VPS : rien arrêté, rien supprimé. Chaque app sera migrée puis validée une par une.
- Ordre : Facawa (en cours) -> artifacts Coolify -> AJEPEC -> Salmete -> Marvet360 -> WP (hors scope pour l'instant).
