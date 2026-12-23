# Purge des traces suspectes dans les résumés de journaux de déploiement

Issue : [#282](https://github.com/digitaleflex/eflex.app/issues/282) (Sécurité P0).

## Objectif

Neutraliser en base les résumés `Deployment.logsSummary` qui contiennent une
trace suspecte historique (blob base64/hex long isolé, jeton `Bearer`, clé
privée, `api_key=…`, etc.), sans jamais révéler la valeur. La détection
reprend les mêmes motifs haute-confiance que la redaction applicative
(`redactPossibleSecrets` de `portail/src/lib/log-lines.ts`).

## Rappels de sécurité

- **Ne jamais reproduire la valeur suspecte** dans une issue, un commit, un
  test, une capture ou un log.
- Le script n'affiche que des compteurs et des identifiants (`deploymentId`,
  `projectId`), jamais le contenu.
- Exécuter en **dry-run d'abord**, puis en `--apply` sous supervision, avec
  journalisation (voir « Traçabilité »).

## Prérequis

- `DATABASE_URL` de production (et `DATABASE_DIRECT_URL` si utilisé par Prisma).
- Accès au dépôt depuis la racine, avec les dépendances installées (`pnpm install`).
- Une sauvegarde récente de la base (Layer 11) avant toute écriture.

## Procédure

### 1. Audit (lecture seule)

```bash
cd /home/lesaint/eflex
DATABASE_URL='postgres://…' pnpm exec tsx portail/scripts/purge-suspicious-log-summaries.ts
```

Sortie attendue : compteur de résumés non vides, de résumés déjà purgés, de
résumés avec trace suspecte, et répartition par `projectId`.

### 2. Classification interne

Pour chaque `projectId` signalé, un opérateur documente en environnement
contrôlé si la trace est **sensible**, **non sensible** ou **indéterminée**.
La règle par défaut : en cas de doute, traiter comme **sensible** (purge).

### 3. Purge (écriture, idempotente)

```bash
DATABASE_URL='postgres://…' pnpm exec tsx portail/scripts/purge-suspicious-log-summaries.ts --apply
```

Effet par résumé concerné :
- les motifs suspects sont remplacés par `[SECRET_REDACTED]` ;
- un marqueur `[LOG-SUMMARY-PURGED] <date>` est ajouté en fin de résumé ;
- un résumé déjà marqué est ignoré (re-jeu sûr).

### 4. Vérification

Relancer l'étape 1 : le compteur « trace suspecte » doit retomber à 0 pour les
résumés déjà traités. Vérifier l'audit et, si besoin, la rotation de secrets
uniquement sur preuve d'exposition réelle (hors périmètre de ce runbook).

## Rollback

Le résumé est un champ de texte : avant purge, exporter les lignes concernées
dans un fichier local chiffré (jamais commité) ou s'appuyer sur la sauvegarde
préalable. La purge ne touche pas les journaux Coolify bruts (relus à la volée
et sanitisés à l'affichage) ni les autres champs du déploiement.

## Traçabilité

- Consigner la date, l'opérateur, le nombre de résumés purgés et la
  classification retenue (audit interne).
- Le marqueur daté dans le champ permet d'identifier les résumés modifiés.
