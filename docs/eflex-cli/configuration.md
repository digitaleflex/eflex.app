# Configuration de eflex-cli

## Fichier de configuration

Par défaut, la CLI lit et sauvegarde la configuration dans :

```
~/.config/eflex/config.json
```

### Contenu typique

```json
{
  "baseUrl": "https://eflex.app",
  "token": "votre-token-better-auth",
  "organization": "mon-organisation"
}
```

---

## Personnalisation

Pour utiliser une configuration personnalisée, définissez la variable d'environnement :

```bash
export EFEX_CONFIG_DIR=/chemin/vers/config
```

La CLI lira alors la configuration depuis ce répertoire personnalisé.

---

## Options globales

| Option | Description | Exemple |
|--------|-------------|---------|
| `--json` | Sortie au format JSON (pour les pipelines CI) | `eflex ls --json` |
| `--dry-run` | Mode simulation (détecte sans déployer) | `eflex detect --dry-run .` |

---

## Authentification Better Auth

Le token Better Auth est obtenu via votre compte npm/e-flex :

1. Allez sur https://www.npmjs.com/settings/votre-username/tokens
2. Créez un token (sans 2FA bypass pour éviter les restrictions npm v12)
3. Utilisez-le lors de la configuration `eflex configure`
4. Le token est sauvegardé localement et utilisé pour toutes les requêtes API

---

## Dépannage de configuration

| Problème | Solution |
|----------|----------|
| `API 401: Non authentifié` | Réexécutez `eflex configure` |
| `API 403: Forbidden` | Vérifiez que votre token a les permissions nécessaires |
| Commande introuvable | Vérifiez l'installation : `npm install -g eflex-cli` |
| Erreur réseau | Vérifiez que `EFEX_BASE_URL` est accessible |
| `Token expired` | Générez un nouveau token sur dashboard npm et réconfigurez | 