# Configuration de la plateforme — variables d'environnement

> Document interne. Liste consolidée des variables d'environnement lues par le portail et le worker. Sources : `portail/.env.example`, `AGENTS.md`, `config/domains.sh` et le code de `portail/src/lib`. Les valeurs par défaut sont celles du dépôt au moment de la rédaction ; vérifier le code si un doute persiste.

Les variables se répartissent en : plateforme (portail, auth, e-mail, chiffrement), intégrations (Coolify, GitHub, paiement, erreur), drapeaux et limites (flags), supervision et sécurité.

## 1. Plateforme et runtime

| Variable | Rôle | Défaut / notes |
|---|---|---|
| `DATABASE_URL` | PostgreSQL du portail (Prisma) | obligatoire |
| `REDIS_URL` | Redis / BullMQ pour les tâches asynchrones | obligatoire |
| `DEPLOYMENT_TIMEOUT_MINUTES` | Délai maximal d'un déploiement avant échec automatique | `30` (dev) ; prod recommandé `90` |
| `PORTAL_PORT` | Port d'écoute du portail | `3000` |
| `BETTER_AUTH_SECRET` | Secret de signature des sessions Better Auth | 32 octets base64 ; obligatoire |
| `BETTER_AUTH_URL` | URL publique du portail (origine) | obligatoire |
| `ADMIN_EMAILS` | Adresses recevant le rôle `admin` à l'inscription | séparées par des virgules |
| `MAINTENANCE_MODE` | Active la page de maintenance (HTTP 503) | `false` |
| `MAINTENANCE_MESSAGE` | Message affiché en maintenance | vide |
| `STATUS_ENGINE_URL` | URL du moteur Axiom sondée par `/api/status` | vide = non surveillé |
| `APP_VERSION` | SHA/version envoyé avec les erreurs | facultatif |
| `TRUSTED_PROXY_HOPS` | Nombre de proxys de confiance pour `getClientIp` | `1` |

## 2. Stockage objet (MinIO / S3)

| Variable | Rôle | Défaut / notes |
|---|---|---|
| `MINIO_ENDPOINT` | URL du service S3-compatible | dev : `http://localhost:9000` |
| `MINIO_ACCESS_KEY` | Clé d'accès | dev : `minioadmin` |
| `MINIO_SECRET_KEY` | Clé secrète | dev : `minioadmin` |
| `MINIO_BUCKET` | Nom du bucket | dev : `eflex-dev` |

## 3. Coolify (runtime de déploiement)

| Variable | Rôle | Notes |
|---|---|---|
| `COOLIFY_API_URL` | URL de l'API Coolify (`…/api/v1`) | obligatoire |
| `COOLIFY_API_TOKEN` | Jeton API Coolify (read, write, deploy, delete, read:sensitive) | obligatoire |
| `COOLIFY_SERVER_UUID` | Serveur cible | facultatif si un seul serveur |
| `COOLIFY_PROJECT_UUID` | Projet Coolify cible | facultatif (créé si absent) |
| `COOLIFY_ENVIRONMENT_NAME` | Environnement Coolify | `production` |
| `COOLIFY_DESTINATION_UUID` | Réseau Docker si plusieurs | facultatif |
| `COOLIFY_APPS_DOMAIN` | Domaine parent des applications (`*.apps.exemple.fr`) | facultatif |
| `COOLIFY_BACKUP_S3_STORAGE_UUID` | Stockage S3 Coolify pour la copie hors site des bases | facultatif |
| `COOLIFY_PROJECT_NAME` / `COOLIFY_ENVIRONMENT` | Nom du projet/environnement Coolify | défauts `Eflex` / `production` |

## 4. Authentification et e-mail

| Variable | Rôle | Notes |
|---|---|---|
| `RESEND_API_KEY` | Envoi d'e-mails transactionnels (Resend) | vide = aucun envoi, liens en log |
| `EMAIL_FROM` | Expéditeur des e-mails | `Eflex <noreply@eflex.app>` |
| `RESEND_WEBHOOK_SECRET` | Signature Svix des webhooks Resend (`whsec_…`) | facultatif |
| `ENV_ENCRYPTION_KEY` | Clé AES-256-GCM des variables d'environnement (32 octets base64) | obligatoire en prod |
| `ENV_ENCRYPTION_KEY_PREVIOUS` | Ancienne clé pendant une rotation | facultatif |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | OAuth GitHub (App OAuth) | facultatif |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | OAuth Google | facultatif |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Clé publique Cloudflare Turnstile (inlinée au build) | facultatif |
| `TURNSTILE_SECRET_KEY` | Clé secrète Turnstile (serveur) | facultatif |

## 5. GitHub et webhooks

| Variable | Rôle | Notes |
|---|---|---|
| `GITHUB_TOKEN` | Relève la limite de requêtes de l'analyse des dépôts (60 → 5 000/h) | jeton sans droit suffit |
| `GITHUB_APP_ID` / `GITHUB_APP_PRIVATE_KEY` / `GITHUB_WEBHOOK_SECRET` | GitHub App (dépôts privés, webhooks push) | facultatif en dev |
| `GITHUB_APP_SLUG` / `GITHUB_APP_CLIENT_ID` / `GITHUB_APP_CLIENT_SECRET` | Identifiants OAuth de l'App (renvoyés par le manifest) | facultatif |

## 6. Paiement en ligne

| Variable | Rôle | Notes |
|---|---|---|
| `KKIAPAY_PUBLIC_KEY` / `KKIAPAY_PRIVATE_KEY` / `KKIAPAY_SECRET_KEY` | Clés Kkiapay | facultatif |
| `KKIAPAY_SANDBOX` | Mode sandbox Kkiapay | `true` |
| `KKIAPAY_WEBHOOK_SECRET` | Secret de webhook Kkiapay | facultatif |
| `FEDAPAY_SECRET_KEY` | Clé secrète FedaPay | facultatif |
| `FEDAPAY_SANDBOX` | Mode sandbox FedaPay | `true` |
| `FEDAPAY_WEBHOOK_SECRET` | Secret de webhook FedaPay (`wh_…`) | facultatif |

## 7. Suivi d'erreurs

| Variable | Rôle | Notes |
|---|---|---|
| `SENTRY_DSN` | DSN compatible Sentry (Bugsink/GlitchTip) | inerte si vide |
| `ERROR_TRACKING_DSN` | Alias de `SENTRY_DSN` | facultatif |
| `ADMIN_2FA_ENFORCE_AFTER` | Enforcement de la 2FA admin (`never`, date ISO, vide = immédiat) | facultatif |
| `CSP_ENFORCE` | Passe la CSP de Report-Only à appliquée (`1`/`true`) | facultatif |

## 8. Drapeaux et limites

| Variable | Rôle | Notes |
|---|---|---|
| `EFLEX_MULTI_APP` | Multi-applications par projet (1..10) | désactivé par défaut (`0`) |
| `EFLEX_PERSISTENT_VOLUMES` | Création des stockages Coolify pour les volumes persistants | désactivé par défaut ; depuis le lot #6 priorités 1-2, les chemins sont validés (`isSafeMountPath`) et les droits du jeton Coolify sont vérifiés (`checkStorageAccess`) avant création |
| `EFLEX_BACKUP_OFFSITE_CMD` | Commande de copie hors site des sauvegardes du portail | facultatif |
| `DATABASE_BACKUP_MAX_AGE_HOURS` | Âge maximal de la dernière réussite de sauvegarde d'une base client avant alerte | défaut `26` |
| `APP_LIMIT_MAX_MEMORY_MB` | Plafond global de mémoire par application (`app-config`) | défaut `2048` |
| `APP_LIMIT_MAX_CPUS` | Plafond global de CPU par application (`app-config`) | défaut `2` |

## 9. Supervision et sécurité

| Variable | Rôle | Notes |
|---|---|---|
| `OPS_PRIVATE_NETWORK` | Réseau privé pour les outils de supervision (`tailscale`) | facultatif |
| `OPS_ALLOWED_IPS` | Adresses/plages autorisées avant mot de passe | facultatif |
| `OPS_ROOT_DOMAIN` | Domaine dédié aux outils de supervision | facultatif |
| `OPS_CERT_RESOLVER` | Résolveur de certificat Traefik pour les outils | défaut `letsencrypt` |
| `TRAEFIK_METRICS_URL` | URL des métriques Prometheus Traefik (alerte anti-abus) | facultatif |
| `TRAEFIK_METRICS_AUTH_HEADER` | En-tête d'authentification des métriques Traefik | facultatif |
| `TRAEFIK_ABUSE_5XX_THRESHOLD` | Seuil d'alerte sur les 5xx | défaut `30` |
| `TRAEFIK_ABUSE_429_THRESHOLD` | Seuil d'alerte sur les 429 | défaut `60` |

## Règles

- Aucune valeur sensible ne doit être commitée : `.env`, `.env.prod` sont ignorés ; seuls `.env.example` et `.env.prod.example` sont suivis.
- Les variables de la plateforme ne sont **pas** celles des applications clientes : ces dernières se gèrent par projet (`POST /api/projects/[id]/env-vars`), chiffrées avec `ENV_ENCRYPTION_KEY`.
- La liste exhaustive reste le code (`portail/src/lib/*`) et `.env.example` ; ce document est une synthèse à maintenir à jour.
