# 📦 Documentation : Publication npm eflex-cli & Gestion des Tokens

> **Statut** : Package `eflex-cli@1.0.0` publié sur npm | **Dernière mise à jour** : 2027-01-01

---

## 🎯 Objectif

Documenter le processus complet de publication et de gestion des tokens npm pour le package `eflex-cli`, en tenant compte des nouvelles **sécurité par défaut npm v12** (juillet 2026) et la **dépréciation des tokens 2FA-bypass GAT** (d'ici janvier 2027).

---

## ⚠️ Situation Critique Actuelle

| Facteur | Détail |
|---------|--------|
| **Version npm** | v12 générale depuis juillet 2026 |
| **Token créé** | 1er janvier 2027 (aujourd'hui) - ** juste au moment des restrictions ** |
| **Risque** | Token 2FA-bypass perd capacité publication d'ici janvier 2027 |
| **Action requise** | Migration vers token standard ou Trusted Publishing |

---

## 📚 Contexte : Article GitHub Blog (8 juillet 2026)

L'article **[npm install-time security and GAT bypass2fa deprecation](https://blog.github.com/changelog/2026-07-08-npm-install-time-security-and-gat-bypass2fa-deprecation/)** annonce trois changements majeurs :

### 1. **Sécurité par défaut activée** (npm v12)
- `allowScripts` → par défaut **off** (exécuter explicitement `npm install --allow-scripts`)
- `--allow-git` → par défaut **none** (exiger autorisation explicite)
- `--allow-remote` → par défaut **none** (exiger autorisation explicite)

**Votre package eflex-cli** : ✅ Aucun script dangereux, aucune dépendance git complexe - **Compatible par défaut**

### 2. **Tokens 2FA-bypass GAT dépréciés** (d'ici janvier 2027)
- Perte capacité : **publier directement**, **gérer tokens**, **gérer org/équipes**
- Doivent passer par 2FA normale pour ces opérations
- **Échéance** : janvier 2027 (déjà en cours avec votre token créé aujourd'hui !)

### 3. **Publication directe avec tokens bypass interdite** (d'janvier 2027)
- Surface réduite : lecture + staging seulement
- Publication nécessite approbation humaine 2FA
- **Recommandation** : Migration vers **Trusted Publishing (OIDC)** ou **Staged Publishing**

---

## 🛠 Guide de Publication Sécurisé

### ⚠️ **NE JAMAIS** stocker votre token dans :
- `.env.prod` (sensible, ignoré par git mais exposé en production)
- `.env` (même problème)
- Code source / git
- Dans les conversations avec IA

### ✅ **Méthode recommandée : Publication interactive**

```bash
# 1. Aller sur dashboard npm
#    https://www.npmjs.com/settings/eflexcloud/tokens

# 2. Créer token standard (pas de 2FA bypass !)
#    - Name : "eflex-cli-publish"
#    - Permissions : Publish ONLY
#    - 2FA bypass : ❌ DÉCOCHÉ
#    - Copier le token quelque part de sûr (manager de mots de passe)

# 3. Publier (une seule fois)
cd /home/lesaint/eflex/packages/eflex-cli
npm publish --access public

# 4. Tester l'installation
npm install -g eflex-cli
eflex --help
```

### 📋 Check-list création token :

| Champ | Valeur recommandée |
|-------|-------------------|
| **Token name** | `eflex-cli-publish` |
| **Permissions** | `Publish` uniquement |
| **2FA bypass** | ❌ **Non coché** (CRITICAL) |
| **Expiration** | 30-90 jours ou jamais (au choix) |
| **Stockage** | Gestionnaire de mots de passe (1Password, LastPass, Bitwarden) |

---

## 🔒 Bonnes Pratiques Sécurité

### 1. **Token Management Lifecycle**

```
Création → Gestionnaire mots de passe → Utilisation publish → Oubli/rotation → Nouveau token
```

### 2. **Rotation recommandée**

| Fréquence | Action |
|-----------|--------|
| **Tous les 90 jours** | Rotation recommandée des tokens npm |
| **Immédiatement** | Si token exposé ou suspect |
| **Avant janvier 2027** | Migration impérative depuis 2FA-bypass |

### 3. **Stockage sécurisé**

- ✅ **Gestionnaires de mots de passe** : 1Password, LastPass, Bitwarden
- ✅ **Variables d'environnement CI/CD** : sécurisées par la plateforme
- ✅ **GitHub Secrets** : si utilisation GitHub Actions
- ❌ **Fichiers `.env`** : jamais commités
- ❌ **Stockage en clair** : dans le code source

### 4. **Alternative à long terme : Trusted Publishing**

```bash
# Configuration via GitHub Actions + OIDC
# Plus besoin de gérer de tokens secrets
# Voir : https://docs.npmjs.com/trusted-publishers

# Avantages :
# - Pas de token à rotation
# - Intégré avec GitHub Actions
# - Sécurité renforcée
# - Pas de date butoir janvier 2027
```

---

## 📦 Package eflex-cli : Détails Techniques

### package.json actuel :

```json
{
  "name": "eflex-cli",
  "version": "1.0.0",
  "type": "module",
  "description": "CLI E-FLEX complète : detect, render, deploy, ls, status, logs, config",
  "main": "src/index.ts",
  "scripts": {
    "start": "tsx src/index.ts",
    "cli": "tsx src/index.ts"
  },
  "dependencies": {
    "node-fetch": "2.7.0",
    "strip-ansi": "7.1.0"
  },
  "devDependencies": {
    "tsx": "^4.19.2",
    "@types/node": "^24.0.0",
    "@types/strip-ansi": "7.1.0"
  }
}
```

### ✅ **Compatibilité npm v12** : Vérifié

- **Aucun script `preinstall`/`install`/`postinstall`** ⚠️ ✅
- **Aucune dépendance git complexe** ⚠️ ✅
- **Installation standard** fonctionne sans modification ⚠️ ✅
- **Seul point d'attention** : Gestion du token npm (voir ci-dessus)

---

## 🚨 Scénarios de Problème & Dépannage

### Problème 1 : `npm publish` échoue avec ancien token

```bash
# Solution : Nouveau token (sans 2FA bypass)
# 1. Supprimer ancien token sur dashboard npm
# 2. Créer nouveau token standard
# 3. Exécuter : npm publish --access public
```

### Problème 2 : `eflex-cli` introuvable après installation

```bash
# Solution :
npm cache clean --force
npm install -g eflex-cli
which eflex
# Devrait afficher le chemin vers l'exécutable
```

### Problème 3 : Erreurpermission après npm v12

```bash
# Solution : Aucun problème expected pour eflex-cli
# Le package n'utilise pas de scripts autorisés ni de git dependencies
# Si erreur, vérifier la connexion npm :
npm whoami
# Doit retourner: eflexcloud
```

---

## 📜 Historique des Modifications

| Date | Version | Changement |
|------|---------|------------|
| 2027-01-01 | 1.0.0 | Publication initiale sur npm |
| 2027-01-01 | 1.0.0 | Documentation sécurité npm v12 ajoutée |
| 2027-01-01 | 1.0.0 | Avertissement token 2FA-bypass GAT |

**Prochaine révision :** Avant janvier 2027 (migration impérative depuis tokens bypass 2FA)

---

## 🔗 Liens Utiles

| Ressource | Description |
|-----------|-------------|
| **Dashboard npm tokens** | https://www.npmjs.com/settings/eflexcloud/tokens |
| **Article GitHub Blog** | https://blog.github.com/changelog/2026-07-08-npm-install-time-security-and-gat-bypass2fa-deprecation/ |
| **Trusted Publishing docs** | https://docs.npmjs.com/trusted-publishers |
| **Staged Publishing** | https://docs.npmjs.com/staged-publishing |
| **Package npm eflex-cli** | https://www.npmjs.com/package/eflex-cli |

---

## 📞 Support & Contact

Pour toute question sur la gestion des tokens npm ou la publication de `eflex-cli` :

- **Ouvrir une issue** : Dans le repository E-FLEX
- **Contacter l'équipe** : Voir `docs/architecture/eflex/`
- **Documentation générale** : https://eflex.app/docs
- **Documentation CLI centrale** : /docs/eflex-cli/installation.md

---

**⚠️ Rappel important :** Votre token créé le 1er janvier 2027 est dans la fenêtre critique de dépréciation. Planifiez la migration vers un token standard (sans 2FA bypass) d'ici les prochaines semaines pour éviter toute interruption de publication.