# Référence des commandes eflex-cli

## `eflex detect <chemin>`

Analyse un répertoire et génère un BuildPlan JSON.

```bash
eflex detect ./mon-repo
```

**Détails :**
- Utilise le détecteur officiel `packages/detector`
- Détecte le framework (Next.js, Nuxt, Docker, Laravel, Python, etc.)
- Produit un `BuildPlan` JSON
- Aucun fichier n'est écrit sur le disque sans votre validation

---

## `eflex render <chemin>`

Génère un fichier `docker-compose.yaml` à partir du BuildPlan.

```bash
eflex render ./mon-repo
```

**Détails :**
- Utilise le renderer officiel `packages/renderer`
- Génère un fichier docker-compose complet
- Compatible Coolify 4.6+/5.x
- Refuse les plans multi-services (un service par projet)

---

## `eflex ls`

Liste tous vos projets sur le portail E-FLEX.

```bash
eflex ls
```

**Détails :**
- Nécessite une configuration préalable (`eflex configure`)
- Affiche le nom, le framework et le statut de chaque projet
- Affiche le résumé billing si organisation définie
- Nécessite une authentification Better Auth valide

---

## `eflex status <id-deployment>`

Affiche l'état détaillé d'un déploiement.

```bash
eflex status deploy-12345abc
```

**Détails :**
- Affiche le statut (queued, analyzing, provisioning, building, deploying, live, failed, cancelled)
- Affiche les dates de début et de fin
- Affiche les erreurs le cas échéant
- Affiche la validité TLS (`🔒 TLS: Valide/Non valide`)
- Affiche l'expiration du certificat

---

## `eflex logs <id-deployment>`

Affiche les logs d'un déploiement (premières 100 lignes).

```bash
eflex logs deploy-12345abc
```

**Détails :**
- Affiche les 100 premières lignes des logs
- Colore les lignes contenant ERROR/WARN
- Affiche le total de lignes si > 100
- Masque les secrets détectés

---

## `eflex configure`

Configure le CLI avec votre portail et votre token.

```bash
eflex configure
```

**Détails :**
- Interface interactive en ligne de commande
- Sauvegarde la configuration dans `~/.config/eflex/config.json`
- Vous demande le Base URL du portal
- Vous demande votre token Better Auth
- Vous demande l'organisation par défaut

---

## `eflex whoami`

Affiche les informations de votre compte utilisateur connecté.

```bash
eflex whoami
```

**Détails :**
- Affiche si vous êtes authentifié ou non
- Affiche votre organisation si définie
- Affiche votre rôle (invité, admin, etc.)
- Affiche votre User ID

---

## `eflex help`

Affiche cette aide.

```bash
eflex help
```

**Détails :**
- Liste toutes les commandes disponibles
- Affiche les options globales (`--json`, `--dry-run`)
- Donne des exemples d'utilisation