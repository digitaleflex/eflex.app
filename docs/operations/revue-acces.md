# Revue trimestrielle des accès administrateur

Issue : [#354](https://github.com/digitaleflex/eflex.app/issues/354).

## Objectif

Vérifier chaque trimestre que les accès à la console d'administration EFLEX
restent justifiés, nominatifs et protégés :

- rôles plateforme (`super_admin`, `exploitation`, `support`, `finance`) et
  comptes standards ;
- double authentification (2FA) activée sur chaque administrateur actif ;
- dernières connexions connues (sessions) ;
- installations GitHub et PAT existants ;
- comptes suspendus, en particulier ceux qui conserveraient un rôle admin.

La revue est **en lecture seule** sur la base : elle ne modifie aucun accès.
Les corrections passent par les écrans d'administration, jamais par le script.

## Fréquence

- **Chaque trimestre** (janvier, avril, juillet, octobre), ou immédiatement
  après un départ, une suspension ou un incident de sécurité.
- Le rapport est conservé avec la trace de validation (voir « Traçabilité »).

## Qui exécute et qui valide

- **Exécution** : un super administrateur ou le responsable sécurité.
- **Validation** : le responsable sécurité et, en son absence, le CTO. Une
  revue n'est close qu'une fois signée par ces rôles.
- Les écarts sont traités par un super administrateur ; toute action sensible
  est auditée dans le journal d'administration.

## Procédure

### 1. Générer le rapport

Depuis `portail/`, avec l'accès base en lecture :

```bash
cd portail
DATABASE_URL='postgres://…' pnpm exec tsx scripts/access-review.ts --out /tmp/revue-acces.md
```

Si `tsx` n'est pas résolu depuis `portail/`, lancer le script depuis la
racine du dépôt : `pnpm exec tsx portail/scripts/access-review.ts`.

Sans `--out`, le rapport Markdown est imprimé sur la sortie standard. Le script
n'affiche jamais la valeur d'un jeton, d'un mot de passe ou d'un code de
secours : uniquement des identifiants (e-mail, login GitHub, portées).

### 2. Lire la synthèse et les points d'attention

Le rapport signale automatiquement :

- une **2FA manquante** sur un administrateur actif ;
- une **session ancienne ou inconnue** (plus de 90 jours, ou jamais connecté) ;
- un **rôle admin conservé sur un compte suspendu** ;
- un **PAT GitHub ancien** (plus de 90 jours sans mise à jour) ;
- un **e-mail non vérifié** sur un administrateur actif ;
- l'**absence de super administrateur actif**.

### 3. Décider de chaque écart

| Écart | Action attendue |
| --- | --- |
| 2FA manquante | Demander l'activation immédiate ; à défaut, retirer l'accès admin. |
| Compte inactif > 90 j | Confirmer le besoin métier, sinon offboarder. |
| Rôle admin sur compte suspendu | Offboarder pour retirer le rôle. |
| PAT GitHub ancien | Vérifier l'usage ; révoquer s'il n'est plus nécessaire. |
| E-mail non vérifié | Corriger l'adresse ou retirer l'accès. |
| Aucun super admin actif | Recréer un accès de secours avant toute autre action. |

Tout écart accepté (sans correction) doit être justifié par écrit dans le
rapport archivé.

### 4. Offboarder un administrateur

Dans `/admin/users` → compte concerné → **Désactiver l'accès admin** :

- saisir l'adresse e-mail du compte pour confirmer ;
- indiquer un motif (journalisé dans l'audit).

Effet : le rôle admin est retiré, le compte est suspendu et toutes ses sessions
sont fermées immédiatement. **Le compte et ses données sont conservés** (aucune
suppression en cascade). L'action est refusée pour soi-même et pour le dernier
administrateur actif.

Si l'accès doit être rétabli plus tard, un super administrateur réattribue le
rôle puis réactive le compte depuis le même écran.

### 5. Archiver et signer

- Enregistrer le rapport Markdown avec la date et l'identité de l'exécutant.
- Ajouter la décision par écart (corrigé / accepté avec justification).
- Faire signer par le responsable sécurité et le CTO.
- Conserver les rapports avec les journaux d'audit, sans secrets.

## Traçabilité

- Les actions d'administration (changement de rôle, suspension, offboarding,
  impersonation) sont dans le journal d'audit (`/admin/audit`).
- Le rapport trimestriel daté est la pièce de revue ; il ne contient aucun
  secret par construction.
- Une revue sans écart est archivée comme les autres (« aucun écart détecté »).

## Ce qui reste humain

Le script automatise la collecte, pas la décision. Restent à faire par une
personne :

- confirmer que chaque accès admin est encore nécessaire ;
- vérifier en production que la 2FA est effectivement activée pour tous les
  admins (le rapport lit `User.twoFactorEnabled`, pas l'appareil TOTP) ;
- archiver et signer le rapport ;
- traiter les écarts acceptés.
