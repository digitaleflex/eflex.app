# eflex-cli

**E-FLEX CLI** - Interface en ligne de commande complète pour interagir avec la plateforme E-FLEX.

> 🎯 **Statut** : Package publié sur npm `eflex-cli@1.0.0` | **Version** : 1.0.0

---

## 📦 Installation

```bash
# Installation globale (recommandée)
npm install -g eflex-cli

# Ou avec pnpm
pnpm add -g eflex-cli
```

---

## ⚙️ Configuration initiale

La première utilisation nécessite une configuration :

```bash
eflex configure
```

Cette commande interactive va vous demander :
- **Base URL** du portail (défaut : `https://eflex.app`)
- **Token Better Auth** (obtenez-le depuis votre compte)
- **Organisation par défaut** (optionnel)

Les identifiants sont sauvegardés dans `~/.config/eflex/config.json`.

---

## 🛠 Commandes disponibles

### `eflex detect <chemin>`
Analyse un répertoire et génère un BuildPlan JSON.

```bash
eflex detect ./mon-repo
```

### `eflex render <chemin>`
Génère un fichier `docker-compose.yaml` à partir du BuildPlan.

```bash
eflex render ./mon-repo
```

### `eflex ls`
Liste tous vos projets sur le portail E-FLEX.

```bash
eflex ls
```

### `eflex status <id-deployment>`
Affiche l'état détaillé d'un déploiement.

```bash
eflex status deploy-12345abc
```

### `eflex logs <id-deployment>`
Affiche les logs d'un déploiement (premières 100 lignes).

```bash
eflex logs deploy-12345abc
```

### `eflex whoami`
Affiche les informations de votre compte utilisateur connecté.

```bash
eflex whoami
```

### `eflex help`
Affiche cette aide.

```bash
eflex help
```

---

## 🌿 Options globales

| Option | Description |
|--------|-------------|
| `--json` | Sortie au format JSON (pour les pipelines CI) |
| `--dry-run` | Mode simulation (détecte sans déployer) |

---

## 💡 Exemples d'utilisation

```bash
# Première configuration
eflex configure

# Détecter un repository
eflex detect ./mon-site

# Générer le docker-compose
eflex render ./mon-site

# Voir l'état d'un déploiement
eflex status deploy-abc123

# Voir les logs
eflex logs deploy-abc123

# Lister vos projets
eflex ls

# Compte utilisateur
eflex whoami

# Aide
eflex help
```

---

## 📁 Fichier de configuration

Par défaut, la CLI lit et sauvegarde la configuration dans :

```
~/.config/eflex/config.json
```

Contenu typique :

```json
{
  "baseUrl": "https://eflex.app",
  "token": "votre-token-better-auth",
  "organization": "mon-organisation"
}
```

Pour utiliser une configuration personnalisée, définissez la variable d'environnement :

```bash
export EFEX_CONFIG_DIR=/chemin/vers/config
```

---

## 🔧 Dépannage

### Commande introuvable après installation ?

```bash
# Vérifiez l'installation
which eflex

# Ou réinstallez
npm install -g eflex-cli
```

### Erreur d'authentification ?

```bash
# Réconfigurez
eflex configure

# Ou supprimez le fichier de config
rm ~/.config/eflex/config.json
```

### Problèmes de réseau ?

Vérifiez que `EFEX_BASE_URL` est accessible et que votre token est valide.

---

## 📚 En savoir plus

- **Documentation E-FLEX** : https://eflex.app/docs
- **Documentation CLI** : ./docs/eflex-cli/installation.md (centralisée)
- **Repository GitHub** : [https://github.com/digitaleflex/eflex.app](https://github.com/digitaleflex/eflex.app)
- **Issues** : Signalez les bugs ou les fonctionnalités

---

## 📄 License

MIT - Voir le fichier `LICENSE` pour plus de détails.