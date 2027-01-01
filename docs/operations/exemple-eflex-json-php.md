# Exemple de `eflex.json` pour un projet PHP (Laravel)

À placer à la **racine du dépôt** du projet (ex. `2vivien/VeriVote`). EFLEX le détecte en priorité
sur Railpack/Nixpacks et utilise les commandes indiquées.

```json
{
  "version": "1",
  "framework": "laravel",
  "build": {
    "install": "composer install --no-dev --optimize-autoloader",
    "build": "php artisan config:cache && php artisan route:cache && php artisan view:cache"
  },
  "start": "php artisan serve --host=0.0.0.0 --port=$PORT",
  "port": 8000
}
```

## Variantes

- **PHP sans framework** (site statique ou script) :
  ```json
  { "version": "1", "framework": "php", "port": 80 }
  ```
- **Laravel avec queue worker** : ajouter un service dans un `docker-compose.yml` à la racine
  plutôt qu'un `eflex.json` seul (voir `docs/operations/deployments.md`).

## Pourquoi ce fichier aide

Sans `eflex.json` ni `Dockerfile`, EFLEX utilise Railpack, qui n'a pas toujours `composer`
disponible dans l'étape de build. Un `eflex.json` force les bonnes commandes et le bon runtime.

## Variables à définir dans le portail EFLEX

Pour un projet Laravel typique :
- `APP_KEY` (générer via `php artisan key:generate --show`)
- `APP_ENV=production`
- `APP_DEBUG=false`
- `DB_*` ou `DATABASE_URL` (si base managée)
- `MONGODB_URI` (pour capemploi et projets Mongo)

---

# Brouillon d'e-mail aux auteurs

**Objet :** Configuration requise pour redéployer votre application sur EFLEX

Bonjour,

Votre application hébergée sur EFLEX rencontre un échec de déploiement. Pour corriger :

1. **Ajoutez un fichier `eflex.json` à la racine de votre dépôt** (voir l'exemple ci-dessus pour PHP/Laravel, ou adaptez pour votre stack).
   - Alternative : fournissez un `Dockerfile` à la racine — EFLEX le détecte et l'utilise en priorité.

2. **Vérifiez vos variables d'environnement** dans le portail EFLEX (Paramètres du projet → Variables) :
   - `MONGODB_URI` pour les projets MongoDB (capemploi),
   - `APP_KEY`, `DATABASE_URL`, etc. pour Laravel.

3. **Redéployez** depuis le portail EFLEX (bouton « Redéployer ») ou poussez un commit sur la branche de production.

Si vous avez besoin d'aide, répondez à cet e-mail.

Cordialement,
L'équipe EFLEX
EOF
echo done