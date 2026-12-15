# Mise à jour de Coolify : snapshot, recette et retour arrière

> Issue #352. Coolify est l'hyperviseur de production (ADR-0012) : sa mise à jour ne se fait jamais « au clic » sans sauvegarde, sans fenêtre et sans recette. Ce document est la procédure à suivre. Voir aussi [`deployments.md`](deployments.md), [`deployment-rollback.md`](deployment-rollback.md) et [`../architecture/coolify-api-capacites.md`](../architecture/coolify-api-capacites.md).

## Pré-requis

- **Version connue** : `GET /version` sur l'API Coolify (ou `/admin/coolify` → onglet Capacités dans le portail, qui affiche la version détectée). Noter la version de départ.
- **Notes de version lues** : https://github.com/coollabsio/coolify/releases (changements d'API, migrations internes, variables retirées).
- **Sauvegardes fraîches** :
  - base de données de Coolify (PostgreSQL du compose Coolify) ;
  - fichiers de configuration de l'instance (`/data/coolify`, `.env`, clés) ;
  - snapshot du VPS si l'hébergeur le permet (le plus rapide à restaurer) ;
  - `ENV_ENCRYPTION_KEY` et `acme.json` du portail déjà séquestrés ailleurs (voir [`sequestre-cles.md`](sequestre-cles.md)).
- **Fenêtre de maintenance** : annoncée aux clients. Côté portail, activer la maintenance depuis `/admin/infrastructure` (réglage en base) ou `MAINTENANCE_MODE=true` sur le conteneur (prioritaire, non désactivable depuis l'interface). Les webhooks continuent d'arriver mais les nouveaux déploiements sont bloqués.

## Procédure de mise à jour

1. **Enregistrer l'état de départ** :
   ```bash
   curl -s "$COOLIFY_API_URL/version"          # version actuelle
   docker compose -f <compose coolify> ps       # services Coolify
   ```
2. **Sauvegarder** (section ci-dessus) et vérifier que la sauvegarde est lisible, pas seulement créée.
3. **Mettre à jour Coolify** selon son mode d'installation (script d'installation officiel ou `docker compose pull && docker compose up -d`). Ne jamais modifier l'API E-FLEX dans la même fenêtre.
4. **Vérifier la version** :
   ```bash
   curl -s "$COOLIFY_API_URL/version"          # doit renvoyer la version attendue
   ```
5. **Vérifier l'instance E-FLEX** : `/admin/coolify` (santé serveur, proxy) et `/admin/infrastructure` (version affichée, composants). Les erreurs de lecture de l'API sont visibles dans les journaux du worker (`[coolify]`).

## Recette post-mise à jour (obligatoire)

Sur un projet de test, dans cet ordre :

1. **Nixpacks** : déployer une application simple → `live`, TLS valide.
2. **Dockerfile** : déployer une application avec son propre `Dockerfile` → `live`.
3. **Compose** : déployer un dépôt fournissant `docker-compose.yml` → `live` (application `dockercompose`).
4. **Base managée** : créer une PostgreSQL, vérifier l'injection de `DATABASE_URL`, une sauvegarde puis une restauration.
5. **Retour arrière applicatif** : `POST /applications/{uuid}/rollback` depuis `/admin/coolify` si l'option est disponible.
6. **Nettoyage** : supprimer les ressources de test, vérifier qu'aucune application orpheline ne reste (`/admin/coolify` → orphelines).

Si un point échoue : ne pas continuer, passer au retour arrière.

## Retour arrière

1. Restaurer le snapshot du VPS **ou** la base Coolify + `/data/coolify` sauvegardés.
2. Redémarrer Coolify sur l'image précédente (`docker compose up -d` avec le tag d'avant).
3. Vérifier `GET /version` et `/admin/coolify`.
4. Vérifier un déploiement de test et le portail (`/api/health`).
5. Annoncer la fin de la maintenance.

Le portail E-FLEX, lui, se rend à une version précédente avec `bash scripts/deploy-prod.sh` (retour arrière automatique documenté dans [`deployment-rollback.md`](deployment-rollback.md)).

## Après la mise à jour

- Mettre à jour la référence de version dans [`../architecture/coolify-api-capacites.md`](../architecture/coolify-api-capacites.md) et, si le contrat client change, `portail/src/lib/coolify.ts` (documenté en tête de fichier).
- Si la version cible change le comportement d'API utilisé par le portail, ouvrir une issue de contrat et tester avec les fixtures de `coolify.test.ts`.
- Archiver : version départ → version cible, date, incidents, durée de maintenance, décisions.

## Critère d'acceptation (issue)

Montée de version rejouée sans incident sur une instance de recette, recette complète passée, documentation à jour.
