# Continuité d'activité et plan de reprise (PCA/PRA)

> Document interne. Définit les objectifs de reprise et les procédures d'urgence pour la plateforme E-FLEX. À valider et à tester régulièrement.

## 1. Objectifs

| Indicateur | Cible interne (non contractuelle) | Périmètre |
|---|---|---|
| RTO (temps de rétablissement) | 4 h pour le portail et l'API ; 24 h pour une application cliente | portail, worker, Coolify |
| RPO (perte de données acceptable) | 24 h pour la base du portail ; selon sauvegarde pour les bases clientes | PostgreSQL portail, bases clientes |
| Délai d'accusé (incident critique) | 15 min | voir `astreinte-incidents.md` |

Aucun SLA contractuel n'est publié à ce jour (`astreinte-incidents.md`).

## 2. Inventaire des actifs critiques

- Base PostgreSQL du portail (`DATABASE_URL`) + Redis (`REDIS_URL`).
- Clés et secrets : `ENV_ENCRYPTION_KEY`, `BETTER_AUTH_SECRET`, certificats TLS (`acme.json`), clés SSH/deploy Coolify, clé privée GitHub App.
- Données Coolify : `/data/coolify/` (proxy, applications, bases).
- Code et configuration : dépôt Git + `.env.prod` (hors Git, à sauvegarder séparément, chiffré).

## 3. Sauvegardes et preuves

- Portail : `scripts/backup-db.sh`, `scripts/restore-test.sh`, `scripts/healthcheck.sh` ; statuts `backup.status` / `restore-test.status` ; copie hors site via `EFLEX_BACKUP_OFFSITE_CMD`. Voir `backups.md`.
- Bases clientes : planification Coolify + restauration assistée, alerte `database.backup_failed` au-delà de `DATABASE_BACKUP_MAX_AGE_HOURS`. Voir `client-database-backups.md`.
- Volumes/fichiers clients : pas de sauvegarde automatisée intégrée ; politique et inventaire à mettre en œuvre (matrice des capacités).
- Clés et certificats : `sequestre-cles.md`.

## 4. Scénarios de reprise

### 4.1 Perte de la base du portail
1. Arrêter le portail (`docker compose … stop portail`).
2. Restaurer depuis la dernière sauvegarde vérifiée (`scripts/restore-test.sh` comme modèle).
3. Rejouer les migrations Prisma si nécessaire.
4. Redémarrer et vérifier `/api/health`, `/admin/infrastructure`.

### 4.2 Perte du serveur / VPS
1. Provisionner un nouveau serveur, installer Docker + Coolify.
2. Restaurer `/data/coolify/` et les certificats depuis le séquestre.
3. Restaurer la base du portail et Redis.
4. Reconfigurer DNS (wildcard) et vérifier TLS.
5. Redéployer le portail (`deploy.sh`).

### 4.3 Perte des clés de chiffrement
1. Sans `ENV_ENCRYPTION_KEY`, les variables d'environnement des projets sont illisibles : rotation impossible sans la clé précédente.
2. Procédure de séquestre (`sequestre-cles.md`) ; en l'absence, recréer les variables manuellement par projet.
3. Ne jamais réutiliser une clé compromise ; documenter dans `secrets-rotation.md`.

### 4.4 Incident de sécurité (compromission)
1. Révoquer les sessions et les jetons concernés (`admin` → révocation globale).
2. Rotation des secrets (Coolify, GitHub App, Resend, paiement).
3. Audit des journaux (`/admin/audit`, `/admin/live`) et notification aux clients impactés.
4. Post-mortem et ajout d'un garde-fou.

## 5. Exercice de crise

- Au moins un exercice de restauration par trimestre, archivé (date, durée réelle, écart au RTO/RPO, actions correctives).
- Test de restauration des bases clientes dans un environnement isolé (`client-database-backups.md`).
- Vérification annuelle du séquestre des clés.

## 6. Références

- `backups.md`, `client-database-backups.md`, `volumes.md`, `sequestre-cles.md`, `secrets-rotation.md`, `astreinte-incidents.md`, `runbook.md` (moteur Axiom, historique).