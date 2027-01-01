# Dépannage eflex-cli

## Erreurs courantes

| Erreur | Cause | Solution |
|--------|-------|----------|
| `API 401: Non authentifié` | Non configuré | Exécutez `eflex configure` |
| `API 403: Forbidden` | Token invalide ou expiré | Rénovez votre token npm et reconfigurez |
| `Commande introuvable` | Non installé | `npm install -g eflex-cli` |
| `Erreur réseau` | Portal inaccessible | Vérifiez `EFEX_BASE_URL` et votre connexion |
| `Détection échoue` | Dépôt non détectable | Ajoutez `eflex.json`, `Dockerfile` ou `docker-compose.yml` |
| `Render échoue` | Plan multi-services | Coolify 4.6 refuse les multi-services ; utilisez un seul service |

---

## Problèmes OS-spécifiques

### Windows

- Nécessite **Node.js ≥ 20** et **PowerShell 7+** pour les codes ANSI
- L'invite de commande `cmd.exe` ne supporte pas les couleurs ANSI
- Utilisez **WSL** pour un support complet

### macOS

- Support complet des codes ANSI
- Vérifiez la compatibilité de Node.js

### Linux

- Support complet
- Les couleurs fonctionnent nativement

---

## Gestion du token npm

### Token 2FA-bypass (déconseillé)

- **Risque** : Perte de capacité publication d'ici janvier 2027
- **Solution** : Migrez vers un token standard (2FA bypass décoché)
- **Échéance** : Janvier 2027 (déjà en cours avec tokens créés après juillet 2026)

### Token standard (recommandé)

- **Avantage** : Compatible avec toutes les versions npm
- **Durée** : Peut être défini avec expiration (30/90 jours) ou jamais
- **Stockage** : Gestionnaire de mots de passe recommandé

---

## Réinitialisation complète

Pour réinitialiser la configuration :

```bash
rm ~/.config/eflex/config.json
eflex configure
```

Cela supprimera toute configuration sauvegardée et vous reviendra à l'état initial de configuration.

---

## Aide supplémentaire

- **Documentation en ligne** : https://docs.eflex.app/eflex-cli
- **Dépôt source** : https://github.com/digitaleflex/eflex.app
- **Issues** : Signalez les bugs ou les fonctionnalités