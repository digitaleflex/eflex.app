# Facawa — migration vers Coolify lesaint (suivi)

Date démarrage : 2026-12-01. Repo : `https://github.com/fri25/facawa.git`.

## 1. Inventaire source (ancien VPS, fait automatiquement)

- Commit déployé : `0bdfea6ecc7912555148ba2fe8189220e7e79b2f` (`/home/fantome/facawa`, `git status` propre à vérifier avant bascule finale)
- Conteneurs : `fecawa` (healthy, `facawa-fecawa`, port interne 3000), `fecawa-adminer` (port 8080)
- Volume : `facawa_fecawa_data` -> SQLite (`fecawa.db` 45 Ko + WAL ~4 Mo), total ~4,1 Mo
- Config non-secret : `DOMAIN=fecawa.com`, `PORT=3000`, `NODE_ENV=production`, `APP_URL=https://fecawa.com`, `DB_FILE=data/fecawa.db`
- Clés d'env (32, voir `env-keys.txt`) : FEDAPAY_*, MONEROO_*, FECAWAY_GATE_SECRET, CLOUDFLARE_IP_RANGES, etc.
- Particularités Traefik à reproduire côté Coolify : allowlist Cloudflare (`fecawa-cfonly`), header gate (`fecawa-gate`), routeur webhook FedaPay dédié hors Cloudflare (priorité 100)

## 2. Backup + transfert (fait automatiquement)

- Ancien : `/home/fantome/migration/facawa/facawa-data-20261201-1643.tar.gz` (34 Ko), `.env.example.ref`, `env-keys.txt`
- Lesaint : `/home/lesaint/migration/facawa/` (tar + `env-keys.txt`) + `.env.source` (`chmod 600`, 4 132 octets) — **ne jamais committer ces fichiers**
- Vérifié : Facawa absent de lesaint avant migration (pas de conteneur/volume `fecawa`/`facawa`)

## 3. Création app Coolify (script semi-auto sur lesaint, token jamais partagé)

Script prêt : `/home/lesaint/migration/facawa/create-app.sh` (syntaxe vérifiée).
Sur lesaint, avec TON token (Coolify UI -> Keys -> API Tokens) :

```bash
export COOLIFY_TOKEN="ton-token-ici"
bash /home/lesaint/migration/facawa/create-app.sh
# Choisir server_uuid / project_uuid / destination_uuid quand demandé
unset COOLIFY_TOKEN
```

Le script crée l'app (Dockerfile, port 3000, domaine temporaire), pousse les 32 vars
depuis `.env.source`, ajoute le stockage `/app/data`.

Alternative 100% UI : créer l'app à la main (mêmes paramètres), le script ne sert alors plus.

1. `https://coolify.eflex.app/` -> projet dédié (ex. `clients`) -> New -> Public Repository : `https://github.com/fri25/facawa.git`, branche `main` (vérifier que `0bdfea6` y est)
2. Build Pack : Dockerfile, port `3000`
3. Variables d'environnement : recopier depuis `/home/lesaint/migration/facawa/.env.source` (toutes les clés de `env-keys.txt`)
4. Volume persistant : `/app/data`
5. Domaine : **temporaire Coolify d'abord** (pas `fecawa.com` tout de suite)
6. Règles proxy à recréer : allowlist Cloudflare + header gate + route webhook `/api/webhook/fedapay` hors allowlist (voir compose source, section `fecawa-cfonly`/`fecawa-gate`)

## 4. Restore + tests (après premier déploiement OK)

```bash
# Sur lesaint, une fois le volume Coolify connu (VOLUME=<nom>) :
sudo tar -xzf /home/lesaint/migration/facawa/facawa-data-20261201-1643.tar.gz -C /var/lib/docker/volumes/<VOLUME>/_data/
# Redémarrer l'app via Coolify, puis tester : santé, login, parcours critique, webhook FedaPay (montant 0/test)
```

## 5. Bascule DNS (après validation)

- `fecawa.com` (A) -> `169.58.240.214`, vérifier TLS Coolify Proxy, rodage 24-72h, puis `docker compose stop` sur l'ancien (garder volumes 1-2 semaines).

## État actuel

- [x] Inventaire + backup + transfert
- [ ] App créée dans Coolify (action UI manquante)
- [ ] Restore DB + tests
- [ ] Bascule DNS + rodage + arrêt ancien
