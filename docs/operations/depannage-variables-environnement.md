# Dépannage — variable d'environnement manquante

Ce document décrit comment diagnostiquer et corriger un déploiement dont le
conteneur redémarre en boucle car une variable d'environnement requise est
absente. Il complète `docs/operations/deployments.md` et `AGENTS.md`.

## Symptôme

- Le déploiement passe en `live` côté Coolify, mais l'application n'est pas
  accessible (HTTP 404 Traefik, ou avertissement de certificat HSTS dans le
  navigateur).
- Le conteneur de l'application est en état `Restarting (1)` en boucle :
  ```bash
  docker ps -a --filter "name=<uuid>" --format '{{.Names}} {{.Status}}'
  # => <uuid>-<timestamp> Restarting (1) X seconds ago
  ```
- Les journaux du conteneur (Coolify → application → Logs, ou
  `docker logs <container>`) affichent un message du type :
  ```
  Erreur (planification) : DATABASE_URL ou NEON_DATABASE_URL manquante —
  la planification exige Neon.
  Renseignez-la dans .env (voir .env.example) ou lancez avec --no-db en mode ponctuel.
  ```

## Cause

L'application exige une variable d'environnement (ici `DATABASE_URL` ou
`NEON_DATABASE_URL`) qui n'a pas été renseignée dans le projet EFLEX. Sans
elle, le processus principal sort immédiatement avec un code d'erreur, ce qui
provoque le redémarrage en boucle du conteneur par Coolify. Tant que
l'application n'est pas en ligne, Traefik ne peut pas provisionner le
certificat Let's Encrypt et renvoie une 404.

## Diagnostic

1. Récupérer l'UUID Coolify de l'application :
   ```bash
   source .env.prod
   TOKEN=$(grep '^COOLIFY_API_TOKEN=' .env.prod | cut -d= -f2-)
   URL=$(grep '^COOLIFY_API_URL=' .env.prod | cut -d= -f2-)
   curl -sS -H "Authorization: Bearer $TOKEN" "$URL/applications" \
     | python3 -c "import sys,json; [print(a['uuid'], a['name']) for a in json.load(sys.stdin) if 'motcle' in a['name'].lower()]"
   ```
2. Lire les journaux :
   ```bash
   curl -sS -H "Authorization: Bearer $TOKEN" \
     "$URL/applications/<uuid>/logs" | python3 -m json.tool
   ```
3. Vérifier l'état du conteneur :
   ```bash
   docker ps -a --filter "name=<uuid>" --format '{{.Names}} {{.Status}}'
   ```

## Correction

### Option A — Variable Neon existante

1. Portail EFLEX → Tableau de bord → projet concerné → **Paramètres**.
2. Section **Variables d'environnement**.
3. Ajouter :
   - **Nom** : `DATABASE_URL` (ou `NEON_DATABASE_URL`, selon ce qu'exige
     l'application — voir son `.env.example`).
   - **Valeur** : la chaîne de connexion Neon
     (`postgresql://user:pass@host/db?sslmode=require`).
4. Enregistrer.
5. Cliquer sur **Redéployer**.

### Option B — Base PostgreSQL managée par EFLEX

Si aucune base Neon n'existe :

1. Portail EFLEX → projet → **Paramètres** → section **Bases de données**.
2. **Créer une base PostgreSQL managée**.
3. EFLEX crée la base via Coolify et injecte automatiquement `DATABASE_URL`.
4. **Redéployer**.

### Option C — Mode ponctuel sans base

Si le code le supporte (voir `.env.example` du dépôt), lancer avec `--no-db`.
Cette option n'est pas gérée par le portail EFLEX ; elle sert uniquement de
contournement local.

## Vérification

1. Attendre que le conteneur passe de `Restarting` à `Up` :
   ```bash
   docker ps --filter "name=<uuid>" --format '{{.Names}} {{.Status}}'
   ```
2. Vérifier que l'URL répond (HTTP 200) :
   ```bash
   curl -sS -I https://<sous-domaine>.eflex.app/
   ```
3. Confirmer la provision du certificat HTTPS (plus d'avertissement HSTS dans
   le navigateur).

## Points d'attention

- Les variables sont chiffrées au repos (AES-256-GCM, AAD
  `projectId:clé`) ; elles ne sont jamais renvoyées par une route `GET`.
- Le worker est idempotent : un redéploiement après correction relance un build
  complet.
- Si la variable est ajoutée mais que le conteneur redémarre encore, vérifier
  que le **nom** de la variable correspond exactement à celui attendu par le
  code (voir `.env.example` du dépôt). Un nom erroné (`DATABASE_UR` au lieu de
  `DATABASE_URL`) laisse la variable absente.

## Cas réel

- Projet : `otheloo-news-engine` (UUID Coolify `a12kffsphl1acs5hyt3l5krh`).
- Symptôme : conteneur en boucle avec
  `DATABASE_URL ou NEON_DATABASE_URL manquante`.
- Cause : aucune variable d'environnement configurée pour le projet.
- Résolution : ajout de `DATABASE_URL` (option A ou B) puis redéploiement.
- DNS associé : le sous-domaine pointait vers une mauvaise IP (`72.61.90.216`)
  ; corrigé en supprimant l'enregistrement A statique dans Cloudflare pour
  laisser le wildcard `*.eflex.app` s'appliquer (voir
  `docs/operations/migration-domaines-sans-coupure.md`).
