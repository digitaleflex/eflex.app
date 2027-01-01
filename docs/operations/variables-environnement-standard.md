# Standard — Gestion des variables d'environnement (E-FLEX)

Ce document définit la convention et la procédure standard pour gérer les
variables d'environnement de tout projet déployé par E-FLEX. Il s'applique
à tous les projets (portail, moteurs, crawlers, applications clientes).

## 1. Source de vérité

- **Le portail E-FLEX est la source de vérité.** Toute variable d'un projet
  est saisie dans le portail (projet → Paramètres → Variables d'environnement).
- Coolify ne fait que recevoir et injecter les variables transmises par le
  worker E-FLEX. Ne jamais modifier une variable directement dans l'interface
  Coolify sauf diagnostic ponctuel.
- Pour un service externe (moteur, crawler, script), la valeur canonique
  est celle du portail. Le service externe copie la valeur ; il ne la
  génère jamais.

## 2. Convention de nommage

- Noms en `SCREAMING_SNAKE_CASE`.
- Pas d'espace autour du `=`, pas de guillemets, pas de `export`, pas de
  commentaire en fin de ligne.
- Une variable = une clé. Pas de doublon pour la même clé dans Coolify.
- Clés sensibles (API keys, tokens, mots de passe) : ne jamais committer,
  ne jamais transmettre par e-mail non chiffré.

## 3. Chiffrement et stockage

- Les variables sont chiffrées au repos en AES-256-GCM (AAD `projectId:key`).
- La clé maître `ENV_ENCRYPTION_KEY` vit hors base et hors image Docker.
- Rotation possible via `ENV_ENCRYPTION_KEY_PREVIOUS` + script de migration.
- Aucune route `GET` ne renvoie une valeur en clair.

## 4. Procédure de rotation d'une clé

1. Identifier tous les consommateurs de la clé (portail, moteur, crawler,
   Otheloo, scripts).
2. Générer la nouvelle clé.
3. Mettre à jour dans le portail E-FLEX (projet → Paramètres → Variables).
4. Mettre à jour chaque consommateur externe (copier la nouvelle valeur).
5. Redéployer le projet E-FLEX (le worker réinjecte les variables).
6. Redémarrer chaque service externe.
7. Vérifier les logs : plus de 401/403, premiers 200.
8. Vérifier l'absence de doublon dans Coolify (script d'audit).
9. Supprimer l'ancienne clé des consommateurs externes.

## 5. Nettoyage des doublons dans Coolify

Un doublon (même clé, deux entrées) peut provoquer l'injection de la
mauvaise valeur dans le conteneur. Procédure :

1. Lancer le script d'audit : `pnpm exec tsx scripts/audit-env-vars.ts <uuid>`.
2. Identifier les doublons (même clé, uuid différent).
3. Supprimer le doublon via l'API Coolify :
   `DELETE /applications/{uuid}/envs/{env_uuid}`.
4. Redéployer le projet.
5. Relancer l'audit pour confirmer.

## 6. Vérification post-déploiement

Après tout changement de variable ou redéploiement :
- `GET /health` (ou équivalent) répond 200.
- Les logs ne montrent pas d'erreur d'authentification (401/403).
- Les brouillons / offres / articles attendus sont créés.
- Le script d'audit ne remonte aucune anomalie.

## 7. Transmission des secrets

- Ne jamais transmettre par e-mail non chiffré.
- Privilégier un gestionnaire de secrets (Bitwarden, 1Password, Vault).
- Si transmission par messagerie instantanée, désactiver la sauvegarde
  cloud (iCloud / Google Drive) avant l'envoi.
- Supprimer le message après réception.

## 8. Garde-fou automatique

Le worker vérifie avant chaque déploiement, via l'API Coolify, l'absence de
doublon de variables d'environnement (même clé, même scope
production/preview). Si un doublon est détecté, il est supprimé
automatiquement (la première entrée est conservée) et l'action est
journalisée dans les logs du déploiement. Ce garde-fou est best-effort :
une erreur de l'API Coolify ne bloque pas le déploiement.

Le script `scripts/audit-env-vars.ts` et la page admin `/admin/env-integrity`
permettent de contrôler l'état de tous les projets.

## Références

- `portail/src/lib/crypto.ts` — chiffrement AES-256-GCM.
- `portail/src/lib/coolify.ts` — `setEnvironmentVariable`.
- `scripts/audit-env-vars.ts` — script d'audit.
- `docs/operations/depannage-variables-environnement.md` — dépannage.
