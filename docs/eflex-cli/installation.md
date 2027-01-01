# Installation de eflex-cli

## Installation globale (recommandée)

```bash
npm install -g eflex-cli
```

## Vérification

```bash
eflex --help
# Doit afficher l'aide de la CLI
```

## Première configuration

```bash
eflex configure
```

Cette commande interactive va vous demander :
- **Base URL** du portail (défaut : `https://eflex.app`)
- **Token Better Auth** (obtenez-le depuis votre compte npm)
- **Organisation par défaut** (optionnel)

Les identifiants sont sauvegardés dans `~/.config/eflex/config.json`.

## Après configuration

Les commandes suivantes fonctionnent sans passer de variables d'environnement :

```bash
eflex ls                    # Liste vos projets
eflex whoami                # Affiche votre compte
eflex detect ./mon-repo     # Analyse un dépôt
eflex render ./mon-repo     # Génère docker-compose
```

---

## Dépannage d'installation

| Problème | Solution |
|----------|----------|
| `command not found: eflex` | Réinstallez : `npm install -g eflex-cli` |
| Erreur de permission | Utilisez `sudo` ou configurez les permissions npm |
| `API 401: Non authentifié` | Exécutez `eflex configure` premièrement |
| Détection échoue | Vérifiez que le répertoire contient des fichiers détectables (`eflex.json`, `Dockerfile`, `docker-compose.yml`) |